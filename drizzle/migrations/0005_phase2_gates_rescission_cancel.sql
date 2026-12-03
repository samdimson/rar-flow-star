CREATE TABLE public.holidays (holiday_date date PRIMARY KEY, name text NOT NULL);
GRANT SELECT ON public.holidays TO authenticated;
GRANT ALL ON public.holidays TO service_role;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read holidays" ON public.holidays FOR SELECT TO authenticated USING (true);
CREATE POLICY "Managers manage holidays" ON public.holidays FOR ALL TO authenticated USING (public.can_manage()) WITH CHECK (public.can_manage());
INSERT INTO public.holidays VALUES
('2026-01-01','New Year''s Day'),('2026-01-19','Martin Luther King Jr. Day'),('2026-02-16','Presidents'' Day'),('2026-05-25','Memorial Day'),('2026-06-19','Juneteenth'),('2026-07-03','Independence Day (observed)'),('2026-09-07','Labor Day'),('2026-10-12','Columbus Day'),('2026-11-11','Veterans Day'),('2026-11-26','Thanksgiving Day'),('2026-12-25','Christmas Day'),
('2027-01-01','New Year''s Day'),('2027-01-18','Martin Luther King Jr. Day'),('2027-02-15','Presidents'' Day'),('2027-05-31','Memorial Day'),('2027-06-18','Juneteenth (observed)'),('2027-07-05','Independence Day (observed)'),('2027-09-06','Labor Day'),('2027-10-11','Columbus Day'),('2027-11-11','Veterans Day'),('2027-11-25','Thanksgiving Day'),('2027-12-24','Christmas Day (observed)'),('2027-12-31','New Year''s Day 2028 (observed)'),
('2028-01-17','Martin Luther King Jr. Day'),('2028-02-21','Presidents'' Day'),('2028-05-29','Memorial Day'),('2028-06-19','Juneteenth'),('2028-07-04','Independence Day'),('2028-09-04','Labor Day'),('2028-10-09','Columbus Day'),('2028-11-10','Veterans Day (observed)'),('2028-11-23','Thanksgiving Day'),('2028-12-25','Christmas Day');

CREATE TABLE public.user_permissions (user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, permission text NOT NULL CHECK (permission IN ('estimator')), granted_by uuid, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, permission));
GRANT SELECT, INSERT, DELETE ON public.user_permissions TO authenticated;
GRANT ALL ON public.user_permissions TO service_role;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read permissions" ON public.user_permissions FOR SELECT TO authenticated USING (user_id=(select auth.uid()) OR public.can_manage());
CREATE POLICY "Managers grant permissions" ON public.user_permissions FOR INSERT TO authenticated WITH CHECK (public.can_manage());
CREATE POLICY "Managers revoke permissions" ON public.user_permissions FOR DELETE TO authenticated USING (public.can_manage());
CREATE OR REPLACE FUNCTION public.can_estimate() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.can_manage() OR EXISTS(SELECT 1 FROM public.user_permissions WHERE user_id=auth.uid() AND permission='estimator') $$;
REVOKE ALL ON FUNCTION public.can_estimate() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_estimate() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.calc_rescission_end(p_signed date) RETURNS date LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE d date:=p_signed; n int:=0;
BEGIN
IF p_signed IS NULL THEN RETURN NULL; END IF;
WHILE n<3 LOOP d:=d+1; IF extract(isodow FROM d)<6 AND NOT EXISTS(SELECT 1 FROM public.holidays h WHERE h.holiday_date=d) THEN n:=n+1; END IF; END LOOP;
RETURN d;
END $$;
CREATE OR REPLACE FUNCTION public.calc_rescission_end(p_signed timestamptz) RETURNS date LANGUAGE sql STABLE SET search_path=public AS $$ SELECT public.calc_rescission_end((p_signed AT TIME ZONE 'America/Chicago')::date) $$;
REVOKE ALL ON FUNCTION public.calc_rescission_end(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.calc_rescission_end(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calc_rescission_end(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calc_rescission_end(timestamptz) TO authenticated, service_role;

-- Fires after guard_workflow_columns (alphabetical), so the recomputed window is system-owned.
CREATE OR REPLACE FUNCTION public.recalc_rescission_window() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NEW.contract_signed_at IS NOT NULL AND (TG_OP='INSERT' OR NEW.contract_signed_at IS DISTINCT FROM OLD.contract_signed_at) THEN
 NEW.rescission_ends_at:=public.calc_rescission_end(NEW.contract_signed_at);
 IF TG_OP='UPDATE' THEN UPDATE public.contracts SET signed_at=NEW.contract_signed_at, rescission_ends_at=NEW.rescission_ends_at WHERE lead_id=NEW.id AND contract_type='contract'; END IF;
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.recalc_rescission_window() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_recalc_rescission_window BEFORE INSERT OR UPDATE OF contract_signed_at ON public.leads FOR EACH ROW EXECUTE FUNCTION public.recalc_rescission_window();

ALTER TABLE public.production_jobs ADD COLUMN IF NOT EXISTS coc_issued_at timestamptz;

-- RAR-16: production job is authoritative for PM and install date.
CREATE OR REPLACE FUNCTION public.mirror_production_job_to_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE eff date:=coalesce(NEW.rescheduled_to,NEW.install_date);
BEGIN
IF current_setting('app.pj_mirror',true)='on' THEN RETURN NEW; END IF;
PERFORM set_config('app.pj_mirror','on',true);
UPDATE public.leads SET production_manager_id=NEW.production_manager_id, install_date=eff WHERE id=NEW.lead_id AND (production_manager_id IS DISTINCT FROM NEW.production_manager_id OR install_date IS DISTINCT FROM eff);
PERFORM set_config('app.pj_mirror','',true);
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.mirror_production_job_to_lead() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER production_job_mirror_lead AFTER INSERT OR UPDATE OF production_manager_id, install_date, rescheduled_to ON public.production_jobs FOR EACH ROW EXECUTE FUNCTION public.mirror_production_job_to_lead();
CREATE OR REPLACE FUNCTION public.mirror_lead_to_production_job() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF current_setting('app.pj_mirror',true)='on' THEN RETURN NEW; END IF;
IF NEW.production_manager_id IS DISTINCT FROM OLD.production_manager_id OR NEW.install_date IS DISTINCT FROM OLD.install_date THEN
 PERFORM set_config('app.pj_mirror','on',true);
 UPDATE public.production_jobs SET production_manager_id=NEW.production_manager_id, install_date=NEW.install_date, rescheduled_to=CASE WHEN NEW.install_date IS DISTINCT FROM OLD.install_date THEN NULL ELSE rescheduled_to END WHERE lead_id=NEW.id;
 PERFORM set_config('app.pj_mirror','',true);
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.mirror_lead_to_production_job() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER leads_mirror_production_job AFTER UPDATE OF production_manager_id, install_date ON public.leads FOR EACH ROW EXECUTE FUNCTION public.mirror_lead_to_production_job();

-- RAR-14: an uploaded scope/adjuster document fills the claim when empty.
CREATE OR REPLACE FUNCTION public.fill_claim_scope_document() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NEW.lead_id IS NOT NULL AND NEW.category IN ('insurance_scope','adjuster_report') THEN
 UPDATE public.insurance_claims SET scope_document_id=NEW.id WHERE lead_id=NEW.lead_id AND scope_document_id IS NULL;
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fill_claim_scope_document() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER documents_fill_claim_scope AFTER INSERT ON public.documents FOR EACH ROW EXECUTE FUNCTION public.fill_claim_scope_document();

UPDATE public.pipeline_tasks SET required_fields=CASE code
 WHEN '5.1' THEN ARRAY['contract_signed_at','contract_amount','internal_estimate']
 WHEN '5.3' THEN ARRAY['production_manager_id','rescission_cleared']
 WHEN '7.1' THEN ARRAY['coc_issued','invoice_issued']
 WHEN '7.2' THEN ARRAY['depreciation_released']
 WHEN '7.3' THEN ARRAY['invoice_paid'] ELSE required_fields END
WHERE code IN ('5.1','5.3','7.1','7.2','7.3');

CREATE OR REPLACE FUNCTION public.workflow_missing_requirements(p_lead_id uuid,p_to_code text) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; c public.insurance_claims; j public.production_jobs; inv public.invoices; target public.pipeline_tasks; previous public.pipeline_tasks; fields text[]; missing text[]:='{}'; f text; present boolean;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_edit() OR NOT (public.can_view_all_leads() OR public.owns_lead(p_lead_id)) THEN RAISE EXCEPTION 'Not allowed to edit this lead' USING ERRCODE='42501'; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
SELECT * INTO target FROM public.pipeline_tasks WHERE code=p_to_code;
IF NOT FOUND THEN RAISE EXCEPTION 'Unknown workflow task'; END IF;
SELECT * INTO previous FROM public.pipeline_tasks WHERE code=l.task_code;
SELECT * INTO c FROM public.insurance_claims WHERE lead_id=l.id;
SELECT * INTO j FROM public.production_jobs WHERE lead_id=l.id;
SELECT * INTO inv FROM public.invoices WHERE lead_id=l.id ORDER BY is_primary DESC, created_at LIMIT 1;
SELECT array_agg(DISTINCT x) INTO fields FROM unnest(target.required_fields || CASE WHEN p_to_code=ANY(previous.next_codes) THEN previous.required_fields ELSE '{}'::text[] END) x;
FOREACH f IN ARRAY coalesce(fields,'{}') LOOP
present:=CASE f
WHEN 'inspection_date' THEN l.inspection_date IS NOT NULL
WHEN 'inspection_report' THEN EXISTS(SELECT 1 FROM public.inspection_reports r WHERE r.lead_id=l.id AND nullif(trim(r.damage_type),'') IS NOT NULL AND cardinality(r.damage_areas)>0 AND nullif(trim(r.roof_condition),'') IS NOT NULL AND r.roof_age IS NOT NULL AND nullif(trim(r.roof_type),'') IS NOT NULL AND r.roof_stories IS NOT NULL AND r.storm_date IS NOT NULL AND nullif(trim(r.inspection_notes),'') IS NOT NULL AND (SELECT count(*) FROM public.documents d WHERE d.lead_id=l.id AND d.inspection_report_id=r.id AND d.category='photo')>=10)
WHEN 'carrier' THEN nullif(trim(c.carrier),'') IS NOT NULL
WHEN 'claim_number' THEN nullif(trim(c.claim_number),'') IS NOT NULL
WHEN 'adjuster_meeting_at' THEN c.adjuster_meeting_at IS NOT NULL
WHEN 'rcv_amount' THEN c.rcv_amount>0
WHEN 'scope_document' THEN c.scope_document_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.documents d WHERE d.lead_id=l.id AND d.category IN ('insurance_scope','adjuster_report'))
WHEN 'contract_signed_at' THEN l.contract_signed_at IS NOT NULL
WHEN 'contract_amount' THEN l.contract_amount>0
WHEN 'internal_estimate' THEN EXISTS(SELECT 1 FROM public.estimates e WHERE e.lead_id=l.id AND e.source='internal' AND (EXISTS(SELECT 1 FROM public.estimate_line_items i WHERE i.estimate_id=e.id) OR coalesce(e.total_amount,0)>0))
WHEN 'rescission_cleared' THEN l.rescission_ends_at IS NOT NULL AND (now() AT TIME ZONE 'America/Chicago')::date > l.rescission_ends_at
WHEN 'production_manager_id' THEN coalesce(j.production_manager_id,l.production_manager_id) IS NOT NULL
WHEN 'install_date' THEN coalesce(j.rescheduled_to,j.install_date,l.install_date) IS NOT NULL
WHEN 'coc_issued' THEN j.coc_issued_at IS NOT NULL
WHEN 'invoice_issued' THEN inv.id IS NOT NULL OR coalesce(c.rcv_amount,0)>0 OR coalesce(l.contract_amount,0)>0
WHEN 'invoice_paid' THEN inv.id IS NOT NULL AND coalesce((to_jsonb(inv)->>'balance')::numeric, inv.amount-coalesce((SELECT sum(p.amount) FROM public.payments p WHERE p.invoice_id=inv.id),0))<=0
WHEN 'depreciation_released' THEN c.depreciation_released_at IS NOT NULL OR EXISTS(SELECT 1 FROM public.payments p WHERE p.lead_id=l.id AND p.kind='depreciation')
ELSE false END;
IF NOT coalesce(present,false) THEN missing:=array_append(missing,f); END IF;
END LOOP;
RETURN missing;
END $$;
REVOKE ALL ON FUNCTION public.workflow_missing_requirements(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workflow_missing_requirements(uuid,text) TO authenticated;

-- Invoice ensure hook (refined in phase 5).
CREATE OR REPLACE FUNCTION public.workflow_ensure_invoice(p_lead_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; invoice_id uuid;
BEGIN
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
SELECT id INTO invoice_id FROM public.invoices WHERE lead_id=l.id ORDER BY is_primary DESC,created_at,id LIMIT 1;
IF invoice_id IS NOT NULL THEN UPDATE public.invoices SET is_primary=true WHERE id=invoice_id AND NOT is_primary;
ELSE INSERT INTO public.invoices(lead_id,invoice_number,amount,issued_at,status,is_primary) VALUES(l.id,'INV-'||l.lead_number,coalesce(l.contract_amount,l.estimated_value,0),(now() AT TIME ZONE 'America/Chicago')::date,'sent',true) RETURNING id INTO invoice_id; END IF;
RETURN invoice_id;
END $$;
REVOKE ALL ON FUNCTION public.workflow_ensure_invoice(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.advance_lead(p_lead_id uuid,p_to_code text,p_reason text DEFAULT NULL,p_override boolean DEFAULT false) RETURNS public.leads LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; old_lead public.leads; target public.pipeline_tasks; previous public.pipeline_tasks; missing text[]; actor uuid:=auth.uid(); kind text; f jsonb; assigned uuid; pm uuid; first_due date; due timestamptz; source text; starts timestamptz; new_status public.lead_status; window_end date; flag text:=current_setting('app.workflow_engine',true);
BEGIN
IF actor IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to advance leads' USING ERRCODE='42501'; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
IF NOT (public.can_view_all_leads() OR public.owns_lead(l.id)) THEN RAISE EXCEPTION 'Not allowed to edit this lead' USING ERRCODE='42501'; END IF;
IF p_override AND (NOT public.can_manage() OR nullif(trim(p_reason),'') IS NULL) THEN RAISE EXCEPTION 'Override requires a manager and a reason' USING ERRCODE='42501'; END IF;
IF l.status='lost' AND l.closed_at IS NOT NULL AND NOT p_override AND l.task_code::numeric>=4.1 THEN RAISE EXCEPTION 'This job was cancelled; a manager override is required to move it' USING ERRCODE='42501'; END IF;
SELECT * INTO previous FROM public.pipeline_tasks WHERE code=l.task_code;
SELECT * INTO target FROM public.pipeline_tasks WHERE code=p_to_code;
IF NOT FOUND THEN RAISE EXCEPTION 'Unknown workflow task'; END IF;
IF NOT p_override AND NOT p_to_code=ANY(previous.next_codes) THEN RAISE EXCEPTION 'Not a valid next workflow task'; END IF;
IF public.has_role(actor,'production_manager') AND NOT public.has_any_role(actor,ARRAY['admin','owner_manager','office_admin','sales_rep']::public.app_role[]) AND (l.task_code::numeric NOT BETWEEN 5.3 AND 6.5 OR p_to_code::numeric NOT BETWEEN 5.3 AND 6.5) THEN RAISE EXCEPTION 'Production managers may only move production tasks 5.3–6.5' USING ERRCODE='42501'; END IF;
missing:=public.workflow_missing_requirements(l.id,p_to_code);
IF cardinality(missing)>0 AND NOT p_override THEN
 IF 'rescission_cleared'=ANY(missing) AND l.rescission_ends_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Rescission period ends '||to_char(l.rescission_ends_at,'FMMonth FMDD, YYYY'),DETAIL=to_jsonb(missing)::text; END IF;
 RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Missing required information',DETAIL=to_jsonb(missing)::text;
END IF;
old_lead:=l;
new_status:=coalesce(target.set_status,CASE WHEN l.status IN ('won','lost') AND NOT p_override THEN l.status ELSE 'open'::public.lead_status END);
IF NOT p_override AND l.status IN ('won','lost') THEN new_status:=l.status; END IF;
window_end:=l.rescission_ends_at;
IF target.starts_rescission AND window_end IS NULL THEN window_end:=public.calc_rescission_end(coalesce(l.contract_signed_at,(now() AT TIME ZONE 'America/Chicago')::date)); END IF;
IF jsonb_array_length(target.followups)>0 THEN first_due:=(now() AT TIME ZONE 'America/Chicago')::date+(target.followups->0->>'due_in_days')::integer; END IF;
PERFORM set_config('app.workflow_engine','on',true);
UPDATE public.leads SET stage_id=coalesce(target.display_stage_id,target.stage_id), task_code=target.code,status=new_status,closed_at=CASE WHEN target.closes_deal OR (new_status='lost' AND l.status<>'lost') THEN coalesce(l.closed_at,now()) ELSE l.closed_at END,rescission_ends_at=window_end,next_follow_up_at=first_due WHERE id=l.id RETURNING * INTO l;
PERFORM set_config('app.workflow_engine',coalesce(flag,''),true);
FOREACH kind IN ARRAY target.ensure_kinds LOOP
CASE kind
WHEN 'claim' THEN INSERT INTO public.insurance_claims(lead_id) VALUES(l.id) ON CONFLICT(lead_id) DO NOTHING;
WHEN 'contract' THEN IF NOT EXISTS(SELECT 1 FROM public.contracts WHERE lead_id=l.id AND contract_type='contract') THEN INSERT INTO public.contracts(lead_id,customer_id,contract_type,contract_amount,signed_at,rescission_ends_at,status) VALUES(l.id,l.customer_id,'contract',l.contract_amount,l.contract_signed_at,l.rescission_ends_at,'signed'); END IF;
WHEN 'production_job' THEN INSERT INTO public.production_jobs(lead_id,production_manager_id,install_date) VALUES(l.id,l.production_manager_id,l.install_date) ON CONFLICT(lead_id) DO NOTHING;
WHEN 'invoice' THEN PERFORM public.workflow_ensure_invoice(l.id);
ELSE RAISE EXCEPTION 'Unknown workflow record kind %',kind;
END CASE;
END LOOP;
UPDATE public.tasks SET status='completed',completed_at=now() WHERE lead_id=l.id AND auto_generated AND status='open' AND (workflow_task_code=old_lead.task_code OR (workflow_task_code IS NULL AND (details LIKE 'Auto-created by workflow task '||old_lead.task_code||' — %' OR title IN (SELECT x->>'title' FROM jsonb_array_elements(previous.followups) x))));
SELECT production_manager_id INTO pm FROM public.production_jobs WHERE lead_id=l.id;
FOR f IN SELECT * FROM jsonb_array_elements(target.followups) LOOP
 assigned:=NULL;
 CASE f->>'assignee_role'
 WHEN 'rep' THEN assigned:=l.assigned_rep_id;
 WHEN 'production_manager' THEN assigned:=coalesce(pm,l.production_manager_id); IF assigned IS NULL THEN SELECT r.user_id INTO assigned FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id AND p.is_active WHERE r.role IN ('production_manager','owner_manager','admin') ORDER BY (r.role='production_manager') DESC,r.created_at,r.user_id LIMIT 1; END IF;
 WHEN 'office_admin' THEN SELECT r.user_id INTO assigned FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id AND p.is_active WHERE r.role IN ('office_admin','owner_manager','admin') ORDER BY (r.role='office_admin') DESC,r.created_at,r.user_id LIMIT 1;
 WHEN 'owner_manager' THEN SELECT r.user_id INTO assigned FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id AND p.is_active WHERE r.role IN ('owner_manager','admin') ORDER BY (r.role='owner_manager') DESC,r.created_at,r.user_id LIMIT 1;
 ELSE RAISE EXCEPTION 'Unknown follow-up assignee role'; END CASE;
 assigned:=coalesce(assigned,actor);
 due:=(((now() AT TIME ZONE 'America/Chicago')::date+(f->>'due_in_days')::integer)+time '09:00') AT TIME ZONE 'America/Chicago';
 INSERT INTO public.tasks(lead_id,title,details,due_at,kind,priority,assigned_to,auto_generated,created_by,workflow_task_code) VALUES(l.id,f->>'title','Auto-created by workflow task '||target.code||' — '||target.name,due,f->>'kind',coalesce(f->>'priority','normal'),assigned,true,actor,target.code);
END LOOP;
IF target.appointment IS NOT NULL THEN
 source:=CASE target.appointment->>'date_source' WHEN 'inspection_date' THEN l.inspection_date::text WHEN 'install_date' THEN l.install_date::text WHEN 'adjuster_meeting_at' THEN (SELECT adjuster_meeting_at::text FROM public.insurance_claims WHERE lead_id=l.id) END;
 IF source IS NOT NULL THEN
 starts:=CASE WHEN length(source)=10 THEN (source::date+time '09:00') AT TIME ZONE 'America/Chicago' ELSE source::timestamptz END;
 INSERT INTO public.appointments(lead_id,kind,title,starts_at,assigned_to,created_by) VALUES(l.id,(target.appointment->>'kind')::public.appointment_kind,(target.appointment->>'title')||' — '||l.lead_number,starts,l.assigned_rep_id,actor) ON CONFLICT(lead_id,kind) WHERE kind IN ('inspection','adjuster_meeting','production','walkthrough') DO UPDATE SET starts_at=excluded.starts_at,title=excluded.title,assigned_to=excluded.assigned_to;
 END IF;
END IF;
INSERT INTO public.lead_stage_history(lead_id,from_task_code,to_task_code,changed_by,is_override,reason) VALUES(l.id,old_lead.task_code,l.task_code,actor,p_override,p_reason);
INSERT INTO public.activities(lead_id,type,subject,body,actor_id) VALUES(l.id,'stage_change',CASE WHEN p_override THEN 'Override to ' ELSE 'Advanced to ' END||coalesce(target.display_code,target.code)||' — '||target.name,coalesce(p_reason,target.description),actor);
INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,before_data,after_data) VALUES(actor,'leads',l.id,CASE WHEN p_override THEN 'stage_override' ELSE 'stage_advance' END,coalesce(previous.display_code,previous.code)||' → '||coalesce(target.display_code,target.code)||' ('||target.name||')',jsonb_build_object('task_code',old_lead.task_code,'display_code',coalesce(previous.display_code,previous.code),'stage_id',old_lead.stage_id,'status',old_lead.status),jsonb_build_object('task_code',l.task_code,'display_code',coalesce(target.display_code,target.code),'stage_id',l.stage_id,'status',l.status));
RETURN l;
END $$;
REVOKE ALL ON FUNCTION public.advance_lead(uuid,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.advance_lead(uuid,text,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_lead(p_lead_id uuid, p_reason text) RETURNS public.leads LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; actor uuid:=auth.uid(); flag text:=current_setting('app.workflow_engine',true);
BEGIN
IF actor IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to cancel jobs' USING ERRCODE='42501'; END IF;
IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'A cancellation reason is required'; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
IF NOT (public.can_manage() OR (public.has_role(actor,'sales_rep') AND l.assigned_rep_id=actor)) THEN RAISE EXCEPTION 'Only the assigned rep or a manager can cancel this job' USING ERRCODE='42501'; END IF;
IF l.task_code::numeric < 4.1 THEN RAISE EXCEPTION 'Cancellation is available from task 4.1 onward'; END IF;
IF l.status='lost' THEN RAISE EXCEPTION 'This job is already cancelled'; END IF;
PERFORM set_config('app.workflow_engine','on',true);
UPDATE public.leads SET status='lost', closed_at=now() WHERE id=l.id RETURNING * INTO l;
PERFORM set_config('app.workflow_engine',coalesce(flag,''),true);
INSERT INTO public.lead_stage_history(lead_id,from_task_code,to_task_code,changed_by,is_override,reason) VALUES(l.id,l.task_code,l.task_code,actor,false,'Cancelled: '||p_reason);
INSERT INTO public.activities(lead_id,type,subject,body,actor_id) VALUES(l.id,'system','Job / contract cancelled',p_reason,actor);
INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,after_data) VALUES(actor,'leads',l.id,'cancel','Cancelled at '||l.task_code,jsonb_build_object('status','lost','task_code',l.task_code,'reason',p_reason));
RETURN l;
END $$;
REVOKE ALL ON FUNCTION public.cancel_lead(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_lead(uuid,text) TO authenticated;