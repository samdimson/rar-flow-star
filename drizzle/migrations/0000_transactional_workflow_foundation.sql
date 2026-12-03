ALTER TABLE public.pipeline_tasks ADD COLUMN next_codes text[] NOT NULL DEFAULT '{}', ADD COLUMN ensure_kinds text[] NOT NULL DEFAULT '{}', ADD COLUMN set_status public.lead_status, ADD COLUMN closes_deal boolean NOT NULL DEFAULT false, ADD COLUMN terminal boolean NOT NULL DEFAULT false, ADD COLUMN starts_rescission boolean NOT NULL DEFAULT false, ADD COLUMN display_stage_id integer, ADD COLUMN display_code text, ADD COLUMN hidden boolean NOT NULL DEFAULT false, ADD COLUMN followups jsonb NOT NULL DEFAULT '[]', ADD COLUMN appointment jsonb;
ALTER TABLE public.tasks ADD COLUMN workflow_task_code text;
CREATE INDEX tasks_workflow_open_idx ON public.tasks (lead_id, workflow_task_code) WHERE auto_generated AND status='open';
ALTER TABLE public.invoices ADD COLUMN is_primary boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX invoices_one_primary_idx ON public.invoices(lead_id) WHERE is_primary;
CREATE UNIQUE INDEX appointments_workflow_kind_idx ON public.appointments(lead_id,kind) WHERE kind IN ('inspection','adjuster_meeting','production','walkthrough');
WITH catalog(code,next_codes,required_fields,ensure_kinds,title,days,kind,priority) AS (VALUES
('1.1',ARRAY['1.2','1.3','1.4'],ARRAY[]::text[],ARRAY[]::text[],'Make first contact attempt',1,'contact','high'),
('1.2',ARRAY['1.3','1.4'],ARRAY[]::text[],ARRAY[]::text[],'Next contact attempt',1,'contact','high'),
('1.3',ARRAY['2.1'],ARRAY['inspection_date'],ARRAY[]::text[],'Confirm inspection with homeowner',1,'inspection','normal'),
('1.4',ARRAY['1.2','1.3'],ARRAY[]::text[],ARRAY[]::text[],'Bi-weekly nurture follow-up',14,'nurture','normal'),
('2.1',ARRAY['2.2','2.3'],ARRAY['inspection_date','inspection_report'],ARRAY[]::text[],'Review damage and qualify claim',1,'review','high'),
('2.2',ARRAY[]::text[],ARRAY[]::text[],ARRAY[]::text[],'6-month re-inspection follow-up',180,'nurture','normal'),
('2.3',ARRAY['3.1','4.1'],ARRAY[]::text[],ARRAY['claim'],'File insurance claim with carrier',2,'claim','high'),
('3.1',ARRAY['3.2'],ARRAY['carrier','claim_number'],ARRAY['claim'],'Follow up on adjuster assignment',7,'claim','normal'),
('3.2',ARRAY['3.3'],ARRAY['adjuster_meeting_at'],ARRAY[]::text[],'Confirm adjuster meeting with homeowner',1,'claim','normal'),
('3.3',ARRAY['3.4'],ARRAY[]::text[],ARRAY[]::text[],'Request adjuster scope and estimate',3,'claim','normal'),
('3.4',ARRAY['4.1','3.5'],ARRAY['rcv_amount','scope_document'],ARRAY[]::text[],'Build Xactimate estimate from scope',2,'estimate','normal'),
('3.5',ARRAY['3.6','3.4','4.1'],ARRAY[]::text[],ARRAY[]::text[],'Weekly supplement / appeal follow-up',7,'supplement','high'),
('3.6',ARRAY['3.4'],ARRAY[]::text[],ARRAY[]::text[],'Attend reinspection with 2nd adjuster',7,'claim','normal'),
('4.1',ARRAY['4.2','5.1'],ARRAY[]::text[],ARRAY[]::text[],'Complete and review estimate',3,'estimate','normal'),
('4.2',ARRAY['5.1','4.1'],ARRAY[]::text[],ARRAY[]::text[],'Weekly scope-gap supplement follow-up',7,'supplement','normal'),
('5.1',ARRAY['5.2'],ARRAY['contract_signed_at','contract_amount'],ARRAY['contract'],'Confirm rescission period cleared',3,'rescission','high'),
('5.2',ARRAY['5.3'],ARRAY[]::text[],ARRAY[]::text[],'Rescission window ends — create job',3,'rescission','high'),
('5.3',ARRAY['5.4'],ARRAY['production_manager_id'],ARRAY['production_job'],'Submit permit application',2,'permit','high'),
('5.4',ARRAY['5.5'],ARRAY[]::text[],ARRAY['production_job'],'Check permit approval status',5,'permit','normal'),
('5.5',ARRAY['5.6'],ARRAY[]::text[],ARRAY['production_job'],'Confirm material delivery date',3,'materials','normal'),
('5.6',ARRAY['6.1'],ARRAY['install_date'],ARRAY['production_job'],'Notify homeowner of install date',1,'production','normal'),
('6.1',ARRAY['6.2','6.3','6.4'],ARRAY[]::text[],ARRAY['production_job'],'Upload daily production photos',1,'photos','high'),
('6.2',ARRAY['6.1'],ARRAY[]::text[],ARRAY[]::text[],'Reschedule install and notify homeowner',2,'production','high'),
('6.3',ARRAY['6.1','6.4'],ARRAY[]::text[],ARRAY[]::text[],'Get homeowner approval and submit supplement',2,'change_order','high'),
('6.4',ARRAY['6.5'],ARRAY[]::text[],ARRAY[]::text[],'Schedule homeowner walkthrough',2,'qc','normal'),
('6.5',ARRAY['7.1'],ARRAY[]::text[],ARRAY[]::text[],'Submit COC and invoice to carrier',2,'closeout','high'),
('7.1',ARRAY['7.2'],ARRAY[]::text[],ARRAY['invoice'],'Weekly depreciation release follow-up',7,'depreciation','high'),
('7.2',ARRAY['7.3'],ARRAY[]::text[],ARRAY['invoice'],'Reconcile job costing',3,'finance','normal'),
('7.3',ARRAY['8.1'],ARRAY[]::text[],ARRAY[]::text[],'Register manufacturer warranty',3,'warranty','normal'),
('8.1',ARRAY['8.2'],ARRAY[]::text[],ARRAY[]::text[],'Send review and referral request',7,'review','normal'),
('8.2',ARRAY['8.3'],ARRAY[]::text[],ARRAY[]::text[],'Move to long-term customer database',7,'retention','normal'),
('8.3',ARRAY[]::text[],ARRAY[]::text[],ARRAY[]::text[],'Annual customer check-in',365,'retention','normal'))
UPDATE public.pipeline_tasks t SET next_codes=c.next_codes, required_fields=c.required_fields, ensure_kinds=c.ensure_kinds, terminal=cardinality(c.next_codes)=0, is_terminal=cardinality(c.next_codes)=0, closes_deal=c.code='7.3', starts_rescission=c.code IN ('5.1','5.2'), hidden=c.code='3.5', display_stage_id=CASE WHEN c.code='1.3' THEN 2 END, display_code=CASE c.code WHEN '1.3' THEN '2.0' WHEN '1.4' THEN '1.3' WHEN '3.6' THEN '3.5' END, set_status=CASE WHEN c.code='2.2' THEN 'lost'::public.lead_status WHEN c.code='1.4' THEN 'nurture'::public.lead_status WHEN c.code IN ('7.3','8.1','8.2','8.3') THEN 'won'::public.lead_status END, followups=jsonb_build_array(jsonb_build_object('title',c.title,'due_in_days',c.days,'kind',c.kind,'priority',c.priority,'assignee_role',CASE WHEN c.kind='finance' THEN 'owner_manager' WHEN c.code IN ('7.1','7.2') THEN 'office_admin' WHEN c.code::numeric BETWEEN 5.3 AND 6.5 THEN 'production_manager' ELSE 'rep' END)), appointment=CASE c.code WHEN '1.3' THEN '{"kind":"inspection","title":"Roof inspection","date_source":"inspection_date"}'::jsonb WHEN '3.2' THEN '{"kind":"adjuster_meeting","title":"Adjuster meeting","date_source":"adjuster_meeting_at"}'::jsonb WHEN '5.6' THEN '{"kind":"production","title":"Roof installation","date_source":"install_date"}'::jsonb END FROM catalog c WHERE t.code=c.code;
ALTER TABLE public.pipeline_tasks ADD CONSTRAINT workflow_terminal_consistent CHECK (terminal=(cardinality(next_codes)=0));

CREATE OR REPLACE FUNCTION public.workflow_missing_requirements(p_lead_id uuid,p_to_code text) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; c public.insurance_claims; target public.pipeline_tasks; previous public.pipeline_tasks; fields text[]; missing text[]:='{}'; f text; present boolean;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_edit() OR NOT (public.can_view_all_leads() OR public.owns_lead(p_lead_id)) THEN RAISE EXCEPTION 'Not allowed to edit this lead' USING ERRCODE='42501'; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
SELECT * INTO target FROM public.pipeline_tasks WHERE code=p_to_code;
IF NOT FOUND THEN RAISE EXCEPTION 'Unknown workflow task'; END IF;
SELECT * INTO previous FROM public.pipeline_tasks WHERE code=l.task_code;
SELECT * INTO c FROM public.insurance_claims WHERE lead_id=l.id;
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
WHEN 'production_manager_id' THEN l.production_manager_id IS NOT NULL
WHEN 'install_date' THEN l.install_date IS NOT NULL
ELSE false END;
IF NOT coalesce(present,false) THEN missing:=array_append(missing,f); END IF;
END LOOP;
RETURN missing;
END $$;
REVOKE ALL ON FUNCTION public.workflow_missing_requirements(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workflow_missing_requirements(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_workflow_columns() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
IF TG_OP='INSERT' THEN
 IF NEW.task_code<>'1.1' OR NEW.stage_id<>1 OR NEW.status<>'open' OR NEW.closed_at IS NOT NULL OR NEW.rescission_ends_at IS NOT NULL THEN
  IF current_setting('app.workflow_engine',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'Create leads at intake and use advance_lead for workflow changes' USING ERRCODE='42501'; END IF;
 END IF;
 IF auth.role()='authenticated' AND NEW.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Lead creator must be the caller' USING ERRCODE='42501'; END IF;
ELSIF ROW(NEW.task_code,NEW.stage_id,NEW.status,NEW.closed_at,NEW.rescission_ends_at) IS DISTINCT FROM ROW(OLD.task_code,OLD.stage_id,OLD.status,OLD.closed_at,OLD.rescission_ends_at) AND current_setting('app.workflow_engine',true) IS DISTINCT FROM 'on' THEN
 RAISE EXCEPTION 'Use advance_lead for workflow changes' USING ERRCODE='42501';
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_workflow_columns BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_workflow_columns();
REVOKE ALL ON FUNCTION public.guard_workflow_columns() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.advance_lead(p_lead_id uuid,p_to_code text,p_reason text DEFAULT NULL,p_override boolean DEFAULT false) RETURNS public.leads LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.leads; old_lead public.leads; target public.pipeline_tasks; previous public.pipeline_tasks; missing text[]; actor uuid:=auth.uid(); kind text; f jsonb; assigned uuid; pm uuid; first_due date; due timestamptz; source text; starts timestamptz; new_status public.lead_status; window_end date; days integer:=0; flag text:=current_setting('app.workflow_engine',true); invoice_id uuid;
BEGIN
IF actor IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to advance leads' USING ERRCODE='42501'; END IF;
SELECT * INTO l FROM public.leads WHERE id=p_lead_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
IF NOT (public.can_view_all_leads() OR public.owns_lead(l.id)) THEN RAISE EXCEPTION 'Not allowed to edit this lead' USING ERRCODE='42501'; END IF;
IF p_override AND (NOT public.can_manage() OR nullif(trim(p_reason),'') IS NULL) THEN RAISE EXCEPTION 'Override requires a manager and a reason' USING ERRCODE='42501'; END IF;
SELECT * INTO previous FROM public.pipeline_tasks WHERE code=l.task_code;
SELECT * INTO target FROM public.pipeline_tasks WHERE code=p_to_code;
IF NOT FOUND THEN RAISE EXCEPTION 'Unknown workflow task'; END IF;
IF NOT p_override AND NOT p_to_code=ANY(previous.next_codes) THEN RAISE EXCEPTION 'Not a valid next workflow task'; END IF;
IF public.has_role(actor,'production_manager') AND NOT public.has_any_role(actor,ARRAY['admin','owner_manager','office_admin','sales_rep']::public.app_role[]) AND (l.task_code::numeric NOT BETWEEN 5.3 AND 6.5 OR p_to_code::numeric NOT BETWEEN 5.3 AND 6.5) THEN RAISE EXCEPTION 'Production managers may only move production tasks 5.3–6.5' USING ERRCODE='42501'; END IF;
missing:=public.workflow_missing_requirements(l.id,p_to_code);
IF cardinality(missing)>0 AND NOT p_override THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Missing required information',DETAIL=to_jsonb(missing)::text; END IF;
old_lead:=l;
new_status:=coalesce(target.set_status,CASE WHEN l.status IN ('won','lost') AND NOT p_override THEN l.status ELSE 'open'::public.lead_status END);
IF NOT p_override AND l.status IN ('won','lost') THEN new_status:=l.status; END IF;
window_end:=l.rescission_ends_at;
IF target.starts_rescission AND window_end IS NULL THEN
 window_end:=coalesce(l.contract_signed_at,(now() AT TIME ZONE 'America/Chicago')::date);
 WHILE days<3 LOOP window_end:=window_end+1; IF extract(isodow FROM window_end)<6 THEN days:=days+1; END IF; END LOOP;
END IF;
IF jsonb_array_length(target.followups)>0 THEN first_due:=(now() AT TIME ZONE 'America/Chicago')::date+(target.followups->0->>'due_in_days')::integer; END IF;
PERFORM set_config('app.workflow_engine','on',true);
UPDATE public.leads SET stage_id=coalesce(target.display_stage_id,target.stage_id), task_code=target.code,status=new_status,closed_at=CASE WHEN target.closes_deal OR (new_status='lost' AND l.status<>'lost') THEN coalesce(l.closed_at,now()) ELSE l.closed_at END,rescission_ends_at=window_end,next_follow_up_at=first_due WHERE id=l.id RETURNING * INTO l;
PERFORM set_config('app.workflow_engine',coalesce(flag,''),true);
FOREACH kind IN ARRAY target.ensure_kinds LOOP
CASE kind
WHEN 'claim' THEN INSERT INTO public.insurance_claims(lead_id) VALUES(l.id) ON CONFLICT(lead_id) DO NOTHING;
WHEN 'contract' THEN IF NOT EXISTS(SELECT 1 FROM public.contracts WHERE lead_id=l.id AND contract_type='contract') THEN INSERT INTO public.contracts(lead_id,customer_id,contract_type,contract_amount,signed_at,rescission_ends_at,status) VALUES(l.id,l.customer_id,'contract',l.contract_amount,l.contract_signed_at,l.rescission_ends_at,'signed'); END IF;
WHEN 'production_job' THEN INSERT INTO public.production_jobs(lead_id,production_manager_id,install_date) VALUES(l.id,l.production_manager_id,l.install_date) ON CONFLICT(lead_id) DO NOTHING;
WHEN 'invoice' THEN
 SELECT id INTO invoice_id FROM public.invoices WHERE lead_id=l.id ORDER BY is_primary DESC,created_at,id LIMIT 1;
 IF invoice_id IS NOT NULL THEN UPDATE public.invoices SET is_primary=true WHERE id=invoice_id AND NOT is_primary;
 ELSE INSERT INTO public.invoices(lead_id,invoice_number,amount,issued_at,status,is_primary) VALUES(l.id,'INV-'||l.lead_number,coalesce(l.contract_amount,l.estimated_value,0),(now() AT TIME ZONE 'America/Chicago')::date,'issued',true); END IF;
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

CREATE OR REPLACE FUNCTION public.log_audit(p_entity text,p_entity_id uuid,p_action text,p_summary text DEFAULT NULL,p_before jsonb DEFAULT NULL,p_after jsonb DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result uuid; permitted boolean:=false; parent uuid;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to write audit' USING ERRCODE='42501'; END IF;
IF p_action IN ('stage_advance','stage_override') THEN RAISE EXCEPTION 'Workflow audit is written by advance_lead' USING ERRCODE='42501'; END IF;
IF public.can_manage() THEN permitted:=true;
ELSIF p_entity='leads' THEN permitted:=public.can_view_all_leads() OR public.owns_lead(p_entity_id);
ELSIF p_entity IN ('insurance_claims','production_jobs','contracts','estimates','invoices','payments','documents','tasks','appointments','notes','supplements','change_orders') THEN
 EXECUTE format('SELECT lead_id FROM public.%I WHERE id=$1',p_entity) INTO parent USING p_entity_id;
 permitted:=parent IS NOT NULL AND (public.can_view_all_leads() OR public.owns_lead(parent));
ELSIF p_entity='customers' THEN permitted:=public.can_view_all_leads() OR public.owns_customer(p_entity_id);
ELSIF p_entity='properties' THEN permitted:=public.can_view_all_leads() OR public.owns_property(p_entity_id);
END IF;
IF NOT coalesce(permitted,false) THEN RAISE EXCEPTION 'Not allowed to audit this record' USING ERRCODE='42501'; END IF;
INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,before_data,after_data) VALUES(auth.uid(),p_entity,p_entity_id,p_action,p_summary,p_before,p_after) RETURNING id INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.log_audit(text,uuid,text,text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.log_audit(text,uuid,text,text,jsonb,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.log_activity(p_lead_id uuid,p_type public.activity_type,p_subject text,p_body text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result uuid;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_edit() OR NOT (public.can_view_all_leads() OR public.owns_lead(p_lead_id)) THEN RAISE EXCEPTION 'Not allowed to write lead activity' USING ERRCODE='42501'; END IF;
IF p_type='stage_change' THEN RAISE EXCEPTION 'Workflow activity is written by advance_lead' USING ERRCODE='42501'; END IF;
INSERT INTO public.activities(lead_id,type,subject,body,actor_id) VALUES(p_lead_id,p_type,p_subject,p_body,auth.uid()) RETURNING id INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.log_activity(uuid,public.activity_type,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.log_activity(uuid,public.activity_type,text,text) TO authenticated;
REVOKE INSERT ON public.audit_log,public.lead_stage_history,public.activities FROM authenticated,anon,PUBLIC;

CREATE OR REPLACE FUNCTION public.create_lead(payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid:=auth.uid(); prop uuid; cust uuid; result public.leads; rep uuid; address text; zip text; active text; first_task jsonb;
BEGIN
IF actor IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to create leads' USING ERRCODE='42501'; END IF;
address:=regexp_replace(trim(payload->>'address_line1'),'\s+',' ','g'); zip:=trim(payload->>'postal_code');
IF nullif(address,'') IS NULL OR nullif(zip,'') IS NULL OR nullif(trim(payload->>'first_name'),'') IS NULL OR nullif(trim(payload->>'last_name'),'') IS NULL OR nullif(trim(payload->>'phone'),'') IS NULL OR nullif(trim(payload->>'city'),'') IS NULL OR nullif(trim(payload->>'property_type'),'') IS NULL OR nullif(trim(payload->>'roof_type'),'') IS NULL THEN RAISE EXCEPTION 'Complete the required customer and property fields'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(lower(address)||'|'||zip,0));
SELECT id INTO prop FROM public.properties WHERE lower(regexp_replace(trim(address_line1),'\s+',' ','g'))=lower(address) AND trim(postal_code)=zip LIMIT 1;
IF prop IS NOT NULL THEN SELECT lead_number INTO active FROM public.leads WHERE property_id=prop AND status NOT IN ('lost','won') LIMIT 1; IF active IS NOT NULL AND NOT public.can_manage() THEN RAISE EXCEPTION 'This address already has an active lead (%); ask a manager',active; END IF; END IF;
rep:=coalesce(nullif(payload->>'assigned_rep_id','')::uuid,actor);
IF NOT public.can_manage() AND NOT public.has_role(actor,'office_admin') AND rep<>actor THEN RAISE EXCEPTION 'You may only assign your own new leads' USING ERRCODE='42501'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=rep AND is_active) THEN RAISE EXCEPTION 'Select an active representative'; END IF;
IF prop IS NULL THEN INSERT INTO public.properties(address_line1,city,state,postal_code,property_type,roof_type,roof_age) VALUES(address,trim(payload->>'city'),coalesce(nullif(trim(payload->>'state'),''),'OK'),zip,(payload->>'property_type')::public.property_type,(payload->>'roof_type')::public.roof_type,nullif(payload->>'roof_age','')::integer) RETURNING id INTO prop; END IF;
INSERT INTO public.customers(first_name,last_name,phone,email,property_id) VALUES(trim(payload->>'first_name'),trim(payload->>'last_name'),trim(payload->>'phone'),nullif(trim(payload->>'email'),''),prop) RETURNING id INTO cust;
INSERT INTO public.leads(customer_id,property_id,source,assigned_rep_id,estimated_value,storm_date,notes,created_by) VALUES(cust,prop,coalesce(nullif(payload->>'source',''),'other')::public.lead_source,rep,coalesce(nullif(payload->>'estimated_value','')::numeric,0),nullif(payload->>'storm_date','')::date,nullif(payload->>'notes',''),actor) RETURNING * INTO result;
IF nullif(payload->>'carrier','') IS NOT NULL OR nullif(payload->>'policy_number','') IS NOT NULL THEN INSERT INTO public.insurance_claims(lead_id,carrier,policy_number,date_of_loss) VALUES(result.id,nullif(payload->>'carrier',''),nullif(payload->>'policy_number',''),result.storm_date); END IF;
SELECT followups->0 INTO first_task FROM public.pipeline_tasks WHERE code='1.1';
INSERT INTO public.tasks(lead_id,title,due_at,kind,priority,assigned_to,auto_generated,created_by,workflow_task_code) VALUES(result.id,first_task->>'title',(((now() AT TIME ZONE 'America/Chicago')::date+(first_task->>'due_in_days')::integer)+time '09:00') AT TIME ZONE 'America/Chicago',first_task->>'kind',first_task->>'priority',rep,true,actor,'1.1');
INSERT INTO public.lead_stage_history(lead_id,to_task_code,changed_by) VALUES(result.id,'1.1',actor);
INSERT INTO public.activities(lead_id,type,subject,actor_id) VALUES(result.id,'system','Lead created',actor);
INSERT INTO public.audit_log(actor_id,entity,entity_id,action,summary,after_data) VALUES(actor,'leads',result.id,'create','Lead '||result.lead_number||' created',jsonb_build_object('task_code','1.1','stage_id',1,'assigned_rep_id',rep));
RETURN result.id;
END $$;
REVOKE ALL ON FUNCTION public.create_lead(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_lead(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_workflow_appointment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE lid uuid; l public.leads; k public.appointment_kind; starts timestamptz; label text;
BEGIN
IF auth.role() IS DISTINCT FROM 'service_role' AND (auth.uid() IS NULL OR NOT public.can_edit()) THEN RAISE EXCEPTION 'Not allowed to schedule appointments' USING ERRCODE='42501'; END IF;
IF TG_TABLE_NAME='leads' THEN
 lid:=NEW.id;
 IF NEW.inspection_date IS DISTINCT FROM OLD.inspection_date AND NEW.inspection_date IS NOT NULL THEN k:='inspection'; starts:=(NEW.inspection_date+time '09:00') AT TIME ZONE 'America/Chicago'; label:='Roof inspection'; END IF;
 IF NEW.install_date IS DISTINCT FROM OLD.install_date AND NEW.install_date IS NOT NULL THEN
  INSERT INTO public.appointments(lead_id,kind,title,starts_at,assigned_to,created_by) VALUES(NEW.id,'production','Roof installation — '||NEW.lead_number,(NEW.install_date+time '09:00') AT TIME ZONE 'America/Chicago',NEW.assigned_rep_id,auth.uid()) ON CONFLICT(lead_id,kind) WHERE kind IN ('inspection','adjuster_meeting','production','walkthrough') DO UPDATE SET starts_at=excluded.starts_at;
 END IF;
ELSE lid:=NEW.lead_id; IF NEW.adjuster_meeting_at IS NOT NULL THEN k:='adjuster_meeting'; starts:=NEW.adjuster_meeting_at; label:='Adjuster meeting'; END IF;
END IF;
IF k IS NOT NULL THEN SELECT * INTO l FROM public.leads WHERE id=lid;
 IF auth.role() IS DISTINCT FROM 'service_role' AND NOT (public.can_view_all_leads() OR public.owns_lead(lid)) THEN RAISE EXCEPTION 'Not allowed to schedule this lead' USING ERRCODE='42501'; END IF;
 INSERT INTO public.appointments(lead_id,kind,title,starts_at,assigned_to,created_by) VALUES(lid,k,label||' — '||l.lead_number,starts,l.assigned_rep_id,auth.uid()) ON CONFLICT(lead_id,kind) WHERE kind IN ('inspection','adjuster_meeting','production','walkthrough') DO UPDATE SET starts_at=excluded.starts_at;
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER sync_lead_workflow_appointment AFTER UPDATE OF inspection_date,install_date ON public.leads FOR EACH ROW EXECUTE FUNCTION public.sync_workflow_appointment();
CREATE TRIGGER sync_claim_workflow_appointment AFTER INSERT OR UPDATE OF adjuster_meeting_at ON public.insurance_claims FOR EACH ROW EXECUTE FUNCTION public.sync_workflow_appointment();
REVOKE ALL ON FUNCTION public.sync_workflow_appointment() FROM PUBLIC,anon,authenticated;
COMMENT ON COLUMN public.invoices.is_primary IS 'Phase 1 ensures one primary invoice; Phase 5 adds server-computed receivables and historical primary backfill.';
COMMENT ON COLUMN public.tasks.workflow_task_code IS 'Workflow task that created this automatic follow-up; existing tasks are matched by their original title/details without rewriting history.';