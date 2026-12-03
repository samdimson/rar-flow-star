INSERT INTO public.app_settings(key,value) VALUES('commission','{"m1_flat":500,"m2_share":0.5,"owner_accounts_receive_payouts":false}'::jsonb) ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.milestone_payouts ADD COLUMN tier_rate numeric, ADD COLUMN net_snapshot numeric, ADD COLUMN eligible_at timestamptz, ADD COLUMN kind text NOT NULL DEFAULT 'milestone', ADD COLUMN payment_reference text, ADD COLUMN paid_by uuid;
ALTER TABLE public.milestone_payouts ADD CONSTRAINT milestone_payouts_kind_check CHECK (kind IN ('milestone','clawback'));
ALTER TABLE public.milestone_payouts DROP CONSTRAINT milestone_payouts_status_check;
ALTER TABLE public.milestone_payouts ADD CONSTRAINT milestone_payouts_status_check CHECK (status IN ('pending','paid','clawback','void'));
ALTER TABLE public.milestone_payouts DROP CONSTRAINT milestone_payouts_milestone_check;
ALTER TABLE public.milestone_payouts ADD CONSTRAINT milestone_payouts_milestone_check CHECK (milestone IN (0,1,2,3));
ALTER TABLE public.milestone_payouts DROP CONSTRAINT milestone_payouts_lead_id_milestone_key;
ALTER TABLE public.milestone_payouts ADD CONSTRAINT milestone_payouts_lead_milestone_kind_key UNIQUE (lead_id, milestone, kind);
CREATE INDEX IF NOT EXISTS milestone_payouts_rep_idx ON public.milestone_payouts(rep_id, created_at DESC);
UPDATE public.milestone_payouts SET eligible_at=created_at WHERE eligible_at IS NULL;

CREATE OR REPLACE FUNCTION public.task_rank(p_code text) RETURNS integer LANGUAGE sql STABLE SET search_path=public AS $$ SELECT stage_id*1000+sort_order FROM public.pipeline_tasks WHERE code=p_code $$;
GRANT EXECUTE ON FUNCTION public.task_rank(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_rep_tier_rate(_rep_id uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT coalesce((SELECT t.rate FROM public.commission_tiers t WHERE (SELECT count(*) FROM public.leads l WHERE l.assigned_rep_id=_rep_id AND l.status='won') BETWEEN t.min_closed AND coalesce(t.max_closed,999999) ORDER BY t.min_closed LIMIT 1),(SELECT rate FROM public.commission_tiers ORDER BY min_closed LIMIT 1)) $$;

CREATE OR REPLACE FUNCTION public.get_rep_commission(rep_id uuid) RETURNS TABLE(lifetime_closed bigint, tier_label text, tier_rate numeric, next_tier_label text, next_tier_min integer, total_net numeric, commission_amount numeric, milestone_1_payout numeric, milestone_2_payout numeric, milestone_3_payout numeric) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE _closed bigint; _rate numeric; _label text; _next_label text; _next_min int; _net numeric; _commission numeric;
BEGIN
IF NOT (rep_id=auth.uid() OR public.can_manage() OR public.can_view_finance()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
SELECT count(*) INTO _closed FROM public.leads l WHERE l.assigned_rep_id=rep_id AND l.status='won';
SELECT t.rate,t.label INTO _rate,_label FROM public.commission_tiers t WHERE _closed BETWEEN t.min_closed AND coalesce(t.max_closed,999999) ORDER BY t.min_closed LIMIT 1;
IF _rate IS NULL THEN SELECT t.rate,t.label INTO _rate,_label FROM public.commission_tiers t ORDER BY t.min_closed LIMIT 1; END IF;
SELECT t.label,t.min_closed INTO _next_label,_next_min FROM public.commission_tiers t WHERE t.min_closed>_closed ORDER BY t.min_closed LIMIT 1;
SELECT coalesce(sum(coalesce(l.net_amount,0)),0) INTO _net FROM public.leads l WHERE l.assigned_rep_id=rep_id AND l.status='won';
_commission:=_net*coalesce(_rate,0);
SELECT coalesce(sum(amount) FILTER (WHERE milestone=1),0),coalesce(sum(amount) FILTER (WHERE milestone=2),0),coalesce(sum(amount) FILTER (WHERE milestone=3),0) INTO milestone_1_payout,milestone_2_payout,milestone_3_payout FROM public.milestone_payouts mp WHERE mp.rep_id=get_rep_commission.rep_id AND mp.status IN ('pending','paid');
RETURN QUERY SELECT _closed,_label,_rate,_next_label,_next_min,_net,_commission,milestone_1_payout,milestone_2_payout,milestone_3_payout;
END $$;

CREATE OR REPLACE FUNCTION public.refresh_lead_payouts(p_lead_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; cfg jsonb; rate numeric; net numeric; commission numeric; m1 numeric; m2 numeric; m3 numeric; rk int; rcv numeric; reached1 boolean; reached2 boolean; reached3 boolean; note text; elig1 timestamptz; m1flat numeric; share numeric; other numeric;
BEGIN
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
IF NOT FOUND OR l.assigned_rep_id IS NULL OR l.status='lost' THEN RETURN; END IF;
SELECT value INTO cfg FROM public.app_settings WHERE key='commission';
cfg:=coalesce(cfg,'{}'::jsonb); m1flat:=coalesce((cfg->>'m1_flat')::numeric,500); share:=coalesce((cfg->>'m2_share')::numeric,0.5);
IF public.has_role(l.assigned_rep_id,'owner_manager') AND NOT coalesce((cfg->>'owner_accounts_receive_payouts')::boolean,false) THEN RETURN; END IF;
rk:=public.task_rank(l.task_code);
SELECT rcv_amount INTO rcv FROM public.insurance_claims WHERE lead_id=l.id;
reached2:=rk>=public.task_rank('4.1') AND (coalesce(rcv,0)>0 OR rk>=public.task_rank('5.1'));
reached1:=rk>=public.task_rank('5.2');
reached3:=rk>=public.task_rank('6.5');
rate:=public.get_rep_tier_rate(l.assigned_rep_id); net:=coalesce(l.net_amount,0); commission:=round(net*coalesce(rate,0),2);
note:=CASE WHEN net<=0 THEN 'Provisional: net amount not set yet' END;
elig1:=CASE WHEN l.rescission_ends_at IS NOT NULL THEN ((l.rescission_ends_at+1)+time '00:00') AT TIME ZONE 'America/Chicago' END;
m1:=CASE WHEN net<=0 THEN m1flat ELSE least(m1flat,commission) END;
SELECT coalesce(sum(amount),0) INTO other FROM public.milestone_payouts WHERE lead_id=l.id AND kind='milestone' AND milestone=2 AND status='paid';
m2:=CASE WHEN EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l.id AND kind='milestone' AND milestone=2 AND status='paid') THEN other ELSE round(commission*share,2) END;
IF EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l.id AND kind='milestone' AND milestone=1 AND status='paid') THEN SELECT amount INTO m1 FROM public.milestone_payouts WHERE lead_id=l.id AND kind='milestone' AND milestone=1 AND status='paid'; END IF;
m3:=greatest(commission-m1-m2,0);
-- milestone 1
IF reached1 THEN
 INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,triggered_by_task,notes,tier_rate,net_snapshot,eligible_at) VALUES(l.id,l.assigned_rep_id,1,'milestone',m1,'5.2',note,rate,net,elig1)
 ON CONFLICT (lead_id,milestone,kind) DO UPDATE SET amount=excluded.amount,tier_rate=excluded.tier_rate,net_snapshot=excluded.net_snapshot,eligible_at=excluded.eligible_at,rep_id=excluded.rep_id,notes=excluded.notes,status='pending' WHERE milestone_payouts.status IN ('pending','void');
ELSE UPDATE public.milestone_payouts SET status='void',notes=coalesce(notes||' | ','')||'Voided: lead moved before 5.2' WHERE lead_id=l.id AND kind='milestone' AND milestone=1 AND status='pending'; END IF;
IF reached2 THEN
 INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,triggered_by_task,notes,tier_rate,net_snapshot,eligible_at) VALUES(l.id,l.assigned_rep_id,2,'milestone',m2,CASE WHEN coalesce(rcv,0)>0 THEN '4.1' ELSE '5.1' END,note,rate,net,now())
 ON CONFLICT (lead_id,milestone,kind) DO UPDATE SET amount=excluded.amount,tier_rate=excluded.tier_rate,net_snapshot=excluded.net_snapshot,rep_id=excluded.rep_id,notes=excluded.notes,status='pending' WHERE milestone_payouts.status IN ('pending','void');
ELSE UPDATE public.milestone_payouts SET status='void',notes=coalesce(notes||' | ','')||'Voided: lead moved before 4.1' WHERE lead_id=l.id AND kind='milestone' AND milestone=2 AND status='pending'; END IF;
IF reached3 THEN
 INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,triggered_by_task,notes,tier_rate,net_snapshot,eligible_at) VALUES(l.id,l.assigned_rep_id,3,'milestone',m3,'6.5',CASE WHEN commission-m1-m2<0 THEN 'Shortfall: commission below earlier milestones; M3 floored at $0' ELSE note END,rate,net,now())
 ON CONFLICT (lead_id,milestone,kind) DO UPDATE SET amount=excluded.amount,tier_rate=excluded.tier_rate,net_snapshot=excluded.net_snapshot,rep_id=excluded.rep_id,notes=excluded.notes,status='pending' WHERE milestone_payouts.status IN ('pending','void');
ELSE UPDATE public.milestone_payouts SET status='void',notes=coalesce(notes||' | ','')||'Voided: lead moved before 6.5' WHERE lead_id=l.id AND kind='milestone' AND milestone=3 AND status='pending'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.refresh_lead_payouts(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.clawback_lead_payouts(p_lead_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
UPDATE public.milestone_payouts SET status='void',notes=coalesce(notes||' | ','')||'Voided: '||p_reason WHERE lead_id=p_lead_id AND kind='milestone' AND status='pending';
INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,triggered_by_task,notes,tier_rate,net_snapshot,eligible_at,status)
SELECT lead_id,rep_id,milestone,'clawback',-amount,triggered_by_task,'Clawback: '||p_reason,tier_rate,net_snapshot,now(),'pending' FROM public.milestone_payouts WHERE lead_id=p_lead_id AND kind='milestone' AND status='paid'
ON CONFLICT (lead_id,milestone,kind) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.clawback_lead_payouts(uuid,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_lead_payouts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE other_id uuid;
BEGIN
IF NEW.status='lost' AND OLD.status IS DISTINCT FROM 'lost' THEN
 IF public.task_rank(NEW.task_code)>=public.task_rank('4.1') THEN PERFORM public.clawback_lead_payouts(NEW.id,'lead cancelled at '||NEW.task_code); END IF;
 RETURN NEW;
END IF;
PERFORM public.refresh_lead_payouts(NEW.id);
IF NEW.status='won' AND OLD.status IS DISTINCT FROM 'won' AND NEW.assigned_rep_id IS NOT NULL THEN
 FOR other_id IN SELECT DISTINCT lead_id FROM public.milestone_payouts WHERE rep_id=NEW.assigned_rep_id AND status='pending' AND lead_id<>NEW.id LOOP PERFORM public.refresh_lead_payouts(other_id); END LOOP;
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_lead_payouts() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS leads_milestone_payouts ON public.leads;
DROP TRIGGER IF EXISTS leads_milestone_clawback ON public.leads;
DROP TRIGGER IF EXISTS leads_recalc_pending_milestones ON public.leads;
CREATE TRIGGER leads_payouts AFTER UPDATE OF task_code, status, net_amount, assigned_rep_id, rescission_ends_at ON public.leads FOR EACH ROW EXECUTE FUNCTION public.handle_lead_payouts();
CREATE OR REPLACE FUNCTION public.handle_claim_payouts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NEW.rcv_amount IS DISTINCT FROM OLD.rcv_amount THEN PERFORM public.refresh_lead_payouts(NEW.lead_id); END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_claim_payouts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER insurance_claims_payouts AFTER UPDATE OF rcv_amount ON public.insurance_claims FOR EACH ROW EXECUTE FUNCTION public.handle_claim_payouts();

CREATE OR REPLACE FUNCTION public.mark_payout_paid(p_id uuid, p_reference text) RETURNS public.milestone_payouts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.milestone_payouts; l public.leads; actor uuid:=auth.uid();
BEGIN
IF actor IS NULL OR NOT (public.can_manage() OR public.has_role(actor,'office_admin')) THEN RAISE EXCEPTION 'Only owners, admins or office admins can record payouts' USING ERRCODE='42501'; END IF;
SELECT * INTO p FROM public.milestone_payouts WHERE id=p_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Payout not found'; END IF;
IF p.status<>'pending' THEN RAISE EXCEPTION 'Only pending payouts can be marked paid'; END IF;
IF p.eligible_at IS NULL OR p.eligible_at>now() THEN RAISE EXCEPTION 'This payout is not payable until %', coalesce(to_char(p.eligible_at AT TIME ZONE 'America/Chicago','FMMonth FMDD, YYYY'),'the cancellation window ends'); END IF;
SELECT * INTO l FROM public.leads WHERE id=p.lead_id;
IF l.status='lost' AND p.kind='milestone' THEN RAISE EXCEPTION 'Payouts on cancelled jobs cannot be paid'; END IF;
UPDATE public.milestone_payouts SET status='paid',paid_at=now(),paid_by=actor,payment_reference=nullif(trim(p_reference),'') WHERE id=p_id RETURNING * INTO p;
INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,after_data) VALUES(actor,'milestone_payouts',p.id,'payout_paid','M'||p.milestone||' '||p.kind||' $'||p.amount||' marked paid for '||l.lead_number,jsonb_build_object('amount',p.amount,'reference',p.payment_reference));
RETURN p;
END $$;
REVOKE ALL ON FUNCTION public.mark_payout_paid(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_payout_paid(uuid,text) TO authenticated;

DROP POLICY IF EXISTS "Reps read own payouts, managers read all" ON public.milestone_payouts;
CREATE POLICY "Reps read own payouts, finance read all" ON public.milestone_payouts FOR SELECT TO authenticated USING (rep_id=(select auth.uid()) OR public.can_view_finance());

REVOKE INSERT, UPDATE, DELETE ON public.commissions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.commission_rules FROM authenticated;
COMMENT ON TABLE public.commissions IS 'DEPRECATED: replaced by milestone_payouts (read-only history)';
COMMENT ON TABLE public.commission_rules IS 'DEPRECATED: replaced by app_settings.commission and commission_tiers';