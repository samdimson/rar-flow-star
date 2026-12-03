ALTER TABLE public.invoices ADD COLUMN invoice_type text NOT NULL DEFAULT 'rcv', ADD COLUMN balance numeric, ADD COLUMN paid_at timestamptz, ADD COLUMN deductible_amount numeric NOT NULL DEFAULT 0, ADD COLUMN computed jsonb, ADD COLUMN storage_path text;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_type_check CHECK (invoice_type IN ('rcv','supplement','other'));
CREATE UNIQUE INDEX invoices_lead_number_key ON public.invoices(lead_id, invoice_number);
UPDATE public.invoices i SET is_primary=true WHERE i.id=(SELECT x.id FROM public.invoices x WHERE x.lead_id=i.lead_id ORDER BY x.created_at,x.id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM public.invoices y WHERE y.lead_id=i.lead_id AND y.is_primary);
UPDATE public.invoices i SET balance=i.amount+i.deductible_amount-coalesce((SELECT sum(p.amount) FROM public.payments p WHERE p.invoice_id=i.id),0), paid_at=CASE WHEN i.status='paid' THEN i.updated_at END WHERE balance IS NULL;
ALTER TABLE public.payments ADD COLUMN notes text;
INSERT INTO public.app_settings(key,value) VALUES('invoice','{"formula":"carrier_due = rcv + approved supplements - deductible - non-recoverable depreciation; balance = carrier_due + deductible - payments","deductible_separate_line":true}'::jsonb) ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.compute_rcv_invoice_internal(p_lead_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.insurance_claims; supp numeric; rcv_total numeric; ded numeric; nonrec numeric; rec numeric; due numeric; inv uuid; paid numeric;
BEGIN
SELECT * INTO c FROM public.insurance_claims WHERE lead_id=p_lead_id;
SELECT coalesce(sum(approved_amount),0) INTO supp FROM public.supplements WHERE lead_id=p_lead_id AND status IN ('approved','partial');
rcv_total:=coalesce(c.rcv_amount,0)+supp; ded:=coalesce(c.deductible,0); nonrec:=coalesce(c.depreciation_non_recoverable,0); rec:=coalesce(c.depreciation_recoverable,greatest(coalesce(c.depreciation_amount,0)-nonrec,0));
due:=round(rcv_total-ded-nonrec,2);
SELECT id INTO inv FROM public.invoices WHERE lead_id=p_lead_id AND is_primary;
SELECT coalesce(sum(amount),0) INTO paid FROM public.payments WHERE invoice_id=inv;
RETURN jsonb_build_object('rcv_amount',coalesce(c.rcv_amount,0),'supplements_approved',supp,'rcv_total',rcv_total,'deductible',ded,'depreciation_recoverable',rec,'depreciation_non_recoverable',nonrec,'carrier_due',due,'invoice_amount',due,'payments',paid,'balance',round(due+ded-paid,2));
END $$;
REVOKE ALL ON FUNCTION public.compute_rcv_invoice_internal(uuid) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.compute_rcv_invoice(p_lead_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.uid() IS NULL OR NOT public.can_view_finance() THEN RAISE EXCEPTION 'Finance access required' USING ERRCODE='42501'; END IF;
RETURN public.compute_rcv_invoice_internal(p_lead_id);
END $$;
REVOKE ALL ON FUNCTION public.compute_rcv_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_rcv_invoice(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_primary_invoice_internal(p_lead_id uuid, p_amount numeric, p_computed jsonb) RETURNS public.invoices LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; inv public.invoices; num text;
BEGIN
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
SELECT * INTO inv FROM public.invoices WHERE lead_id=p_lead_id AND is_primary FOR UPDATE;
IF NOT FOUND THEN
 SELECT * INTO inv FROM public.invoices WHERE lead_id=p_lead_id ORDER BY created_at,id LIMIT 1 FOR UPDATE;
 IF FOUND THEN UPDATE public.invoices SET is_primary=true WHERE id=inv.id RETURNING * INTO inv; END IF;
END IF;
IF inv.id IS NULL THEN
 num:='INV-'||l.lead_number;
 INSERT INTO public.invoices(lead_id,invoice_number,amount,deductible_amount,issued_at,due_at,status,is_primary,invoice_type,computed) VALUES(l.id,num,p_amount,coalesce((p_computed->>'deductible')::numeric,0),(now() AT TIME ZONE 'America/Chicago')::date,(now() AT TIME ZONE 'America/Chicago')::date+30,'sent',true,'rcv',p_computed) RETURNING * INTO inv;
ELSE
 UPDATE public.invoices SET amount=p_amount,deductible_amount=coalesce((p_computed->>'deductible')::numeric,deductible_amount),computed=p_computed,invoice_type='rcv' WHERE id=inv.id RETURNING * INTO inv;
END IF;
PERFORM public.recompute_invoice_balance(inv.id);
SELECT * INTO inv FROM public.invoices WHERE id=inv.id;
RETURN inv;
END $$;
REVOKE ALL ON FUNCTION public.upsert_primary_invoice_internal(uuid,numeric,jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.recompute_invoice_balance(p_invoice_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.invoices; paid numeric; bal numeric; st text; l public.leads; office uuid;
BEGIN
SELECT * INTO inv FROM public.invoices WHERE id=p_invoice_id FOR UPDATE;
IF NOT FOUND THEN RETURN; END IF;
SELECT coalesce(sum(amount),0) INTO paid FROM public.payments WHERE invoice_id=inv.id;
bal:=round(coalesce(inv.amount,0)+coalesce(inv.deductible_amount,0)-paid,2);
st:=CASE WHEN bal<=0 AND (inv.amount>0 OR paid>0) THEN 'paid' WHEN paid>0 THEN 'partially_paid' WHEN inv.status IN ('draft','void') THEN inv.status ELSE 'sent' END;
UPDATE public.invoices SET balance=bal,status=st,paid_at=CASE WHEN st='paid' THEN coalesce(paid_at,now()) ELSE NULL END,notes=CASE WHEN bal<0 AND coalesce(notes,'') NOT LIKE '%OVERPAID%' THEN coalesce(notes||' | ','')||'OVERPAID by $'||(-bal) ELSE notes END WHERE id=inv.id;
IF st='paid' AND inv.status<>'paid' AND inv.is_primary THEN
 SELECT * INTO l FROM public.leads WHERE id=inv.lead_id;
 IF l.task_code IN ('7.1','7.2') AND NOT EXISTS(SELECT 1 FROM public.tasks WHERE lead_id=l.id AND title='Ready to close — advance to 7.3' AND status='open') THEN
  SELECT r.user_id INTO office FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id AND p.is_active WHERE r.role IN ('office_admin','owner_manager','admin') ORDER BY (r.role='office_admin') DESC,r.created_at LIMIT 1;
  INSERT INTO public.tasks(lead_id,title,details,due_at,kind,priority,assigned_to,auto_generated,created_by) VALUES(l.id,'Ready to close — advance to 7.3','Primary invoice paid in full',now()+interval '1 day','finance','high',office,true,auth.uid());
 END IF;
END IF;
END $$;
REVOKE ALL ON FUNCTION public.recompute_invoice_balance(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.generate_primary_invoice(p_lead_id uuid, p_override_amount numeric DEFAULT NULL, p_reason text DEFAULT NULL) RETURNS public.invoices LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE comp jsonb; amt numeric; inv public.invoices;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_view_finance() THEN RAISE EXCEPTION 'Finance access required' USING ERRCODE='42501'; END IF;
comp:=public.compute_rcv_invoice_internal(p_lead_id);
amt:=(comp->>'invoice_amount')::numeric;
IF p_override_amount IS NOT NULL AND p_override_amount<>amt THEN
 IF NOT public.can_manage() OR nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'Only an owner or admin can override the computed amount, with a reason' USING ERRCODE='42501'; END IF;
 comp:=comp||jsonb_build_object('override_amount',p_override_amount,'override_reason',p_reason);
 INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,before_data,after_data) VALUES(auth.uid(),'invoices',p_lead_id,'invoice_override','Invoice amount overridden: '||p_reason,jsonb_build_object('computed',amt),jsonb_build_object('override',p_override_amount));
 amt:=p_override_amount;
END IF;
inv:=public.upsert_primary_invoice_internal(p_lead_id,amt,comp);
RETURN inv;
END $$;
REVOKE ALL ON FUNCTION public.generate_primary_invoice(uuid,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_primary_invoice(uuid,numeric,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.workflow_ensure_invoice(p_lead_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE comp jsonb; inv public.invoices; l public.leads; amt numeric;
BEGIN
SELECT * INTO inv FROM public.invoices WHERE lead_id=p_lead_id AND is_primary;
IF FOUND THEN RETURN inv.id; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
comp:=public.compute_rcv_invoice_internal(p_lead_id);
amt:=CASE WHEN (comp->>'rcv_total')::numeric>0 THEN (comp->>'invoice_amount')::numeric ELSE coalesce(l.contract_amount,0) END;
IF (comp->>'rcv_total')::numeric<=0 THEN comp:=comp||jsonb_build_object('deductible',0,'retail',true); END IF;
inv:=public.upsert_primary_invoice_internal(p_lead_id,amt,comp);
RETURN inv.id;
END $$;
REVOKE ALL ON FUNCTION public.workflow_ensure_invoice(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_payment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv_lead uuid;
BEGIN
IF NEW.invoice_id IS NULL THEN RAISE EXCEPTION 'Payments must be applied to an invoice'; END IF;
SELECT lead_id INTO inv_lead FROM public.invoices WHERE id=NEW.invoice_id;
IF inv_lead IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
IF NEW.lead_id IS NULL THEN NEW.lead_id:=inv_lead; ELSIF NEW.lead_id<>inv_lead THEN RAISE EXCEPTION 'Payment lead must match the invoice lead'; END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_payment() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER payments_validate BEFORE INSERT OR UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.validate_payment();
CREATE OR REPLACE FUNCTION public.after_payment_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF TG_OP IN ('UPDATE','DELETE') THEN PERFORM public.recompute_invoice_balance(OLD.invoice_id); END IF;
IF TG_OP IN ('INSERT','UPDATE') THEN
 PERFORM public.recompute_invoice_balance(NEW.invoice_id);
 IF NEW.kind='depreciation' THEN UPDATE public.insurance_claims SET depreciation_released_at=coalesce(depreciation_released_at,NEW.received_at,(now() AT TIME ZONE 'America/Chicago')::date) WHERE lead_id=NEW.lead_id AND depreciation_released_at IS NULL; END IF;
END IF;
RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.after_payment_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER payments_recompute AFTER INSERT OR UPDATE OR DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.after_payment_change();
CREATE OR REPLACE FUNCTION public.after_invoice_amount_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF ROW(NEW.amount,NEW.deductible_amount) IS DISTINCT FROM ROW(OLD.amount,OLD.deductible_amount) THEN PERFORM public.recompute_invoice_balance(NEW.id); END IF;
RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.after_invoice_amount_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER invoices_recompute_balance AFTER UPDATE OF amount, deductible_amount ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.after_invoice_amount_change();

CREATE TABLE public.supplement_applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), supplement_id uuid NOT NULL UNIQUE REFERENCES public.supplements(id) ON DELETE CASCADE, lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE, amount numeric NOT NULL, change_order_id uuid REFERENCES public.change_orders(id) ON DELETE SET NULL, applied_at timestamptz NOT NULL DEFAULT now(), applied_by uuid);
CREATE INDEX supplement_applications_lead_idx ON public.supplement_applications(lead_id);
CREATE INDEX supplement_applications_co_idx ON public.supplement_applications(change_order_id);
GRANT SELECT ON public.supplement_applications TO authenticated;
GRANT ALL ON public.supplement_applications TO service_role;
ALTER TABLE public.supplement_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "supplement applications scoped read" ON public.supplement_applications FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
CREATE OR REPLACE FUNCTION public.apply_supplement_once() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE co uuid; inv uuid;
BEGIN
IF NEW.status IN ('approved','partial') AND coalesce(NEW.approved_amount,0)>0 AND NOT EXISTS(SELECT 1 FROM public.supplement_applications WHERE supplement_id=NEW.id) THEN
 PERFORM set_config('app.system_change_order','on',true);
 INSERT INTO public.change_orders(lead_id,production_job_id,description,amount,homeowner_approved,supplement_submitted,status) VALUES(NEW.lead_id,(SELECT id FROM public.production_jobs WHERE lead_id=NEW.lead_id),'Approved supplement #'||coalesce(NEW.supplement_number::text,'?'),NEW.approved_amount,true,true,'approved') RETURNING id INTO co;
 PERFORM set_config('app.system_change_order','',true);
 INSERT INTO public.supplement_applications(supplement_id,lead_id,amount,change_order_id,applied_by) VALUES(NEW.id,NEW.lead_id,NEW.approved_amount,co,auth.uid());
 SELECT id INTO inv FROM public.invoices WHERE lead_id=NEW.lead_id AND is_primary;
 IF inv IS NOT NULL THEN PERFORM public.upsert_primary_invoice_internal(NEW.lead_id,(public.compute_rcv_invoice_internal(NEW.lead_id)->>'invoice_amount')::numeric,public.compute_rcv_invoice_internal(NEW.lead_id)); END IF;
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.apply_supplement_once() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER supplements_apply_once AFTER INSERT OR UPDATE OF status, approved_amount ON public.supplements FOR EACH ROW EXECUTE FUNCTION public.apply_supplement_once();