CREATE OR REPLACE FUNCTION public.workflow_missing_requirements(p_lead_id uuid, p_to_code text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
WHEN 'rescission_cleared' THEN coalesce(l.rescission_ends_at, public.calc_rescission_end(l.contract_signed_at)) IS NOT NULL AND (now() AT TIME ZONE 'America/Chicago')::date > coalesce(l.rescission_ends_at, public.calc_rescission_end(l.contract_signed_at))
WHEN 'production_manager_id' THEN coalesce(j.production_manager_id,l.production_manager_id) IS NOT NULL
WHEN 'install_date' THEN coalesce(j.rescheduled_to,j.install_date,l.install_date) IS NOT NULL
WHEN 'coc_issued' THEN j.coc_issued_at IS NOT NULL
WHEN 'invoice_issued' THEN inv.id IS NOT NULL OR coalesce(c.rcv_amount,0)>0 OR coalesce(l.contract_amount,0)>0
WHEN 'invoice_paid' THEN inv.id IS NOT NULL AND coalesce((to_jsonb(inv)->>'balance')::numeric, inv.amount-coalesce((SELECT sum(p.amount) FROM public.payments p WHERE p.invoice_id=inv.id),0))<=0
WHEN 'depreciation_released' THEN c.depreciation_released_at IS NOT NULL OR EXISTS(SELECT 1 FROM public.payments p WHERE p.lead_id=l.id AND p.kind='depreciation')
ELSE false END;
IF NOT coalesce(present,false) THEN missing:=array_append(missing,f); END IF;
END LOOP;
-- A missing cancellation date must surface as a satisfiable requirement, never an un-clearable block.
IF 'rescission_cleared'=ANY(missing) AND l.rescission_ends_at IS NULL AND l.contract_signed_at IS NULL AND NOT 'contract_signed_at'=ANY(missing) THEN missing:=array_append(missing,'contract_signed_at'); END IF;
RETURN missing;
END $function$;

CREATE OR REPLACE FUNCTION public.recalc_rescission_window()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
IF NEW.contract_signed_at IS NOT NULL AND (TG_OP='INSERT' OR NEW.contract_signed_at IS DISTINCT FROM OLD.contract_signed_at OR NEW.rescission_ends_at IS NULL) THEN
 NEW.rescission_ends_at:=public.calc_rescission_end(NEW.contract_signed_at);
 IF TG_OP='UPDATE' THEN UPDATE public.contracts SET signed_at=NEW.contract_signed_at, rescission_ends_at=NEW.rescission_ends_at WHERE lead_id=NEW.id AND contract_type='contract'; END IF;
END IF;
RETURN NEW;
END $function$;