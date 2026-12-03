DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef('public.create_lead(jsonb)'::regprocedure) INTO definition;
definition:=replace(definition,'IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=rep AND is_active) THEN RAISE EXCEPTION ''Select an active representative''; END IF;','IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=rep AND is_active) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=rep AND role IN (''sales_rep'',''owner_manager'',''admin'')) THEN RAISE EXCEPTION ''Select an active sales representative, owner or admin''; END IF;'); EXECUTE definition; END $$;
CREATE OR REPLACE FUNCTION public.run_intake_integrity_tests() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid:=auth.uid(); token text:=gen_random_uuid()::text; payload jsonb; lead_id uuid; l public.leads; result jsonb:='[]'; rejected boolean; ok boolean; before_customers bigint; before_properties bigint; before_leads bigint;
BEGIN
IF actor IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Only managers may test intake' USING ERRCODE='42501'; END IF;
BEGIN
payload:=jsonb_build_object('first_name','RAR-T Intake','last_name',token,'phone','4050000000','email','','address_line1','  RAR-T  QA '||token||'  ','city','Oklahoma City','state','OK','postal_code','73101','property_type','residential_single','roof_type','asphalt_shingle','source','other','assigned_rep_id',actor::text);
lead_id:=public.create_lead(payload);
UPDATE public.leads SET lead_number='RAR-TQA-INTAKE-'||token WHERE id=lead_id;
SELECT * INTO l FROM public.leads WHERE id=lead_id;
ok:=l.created_by=actor AND l.assigned_rep_id=actor AND l.task_code='1.1' AND l.customer_id IS NOT NULL AND l.property_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.tasks t JOIN public.notifications n ON n.task_id=t.id AND n.user_id=actor WHERE t.lead_id=l.id AND t.workflow_task_code='1.1' AND t.created_by=actor) AND EXISTS(SELECT 1 FROM public.lead_stage_history h WHERE h.lead_id=l.id AND h.changed_by=actor) AND EXISTS(SELECT 1 FROM public.audit_log a WHERE a.entity_id=l.id AND a.actor_id=actor);
result:=result||jsonb_build_array(jsonb_build_object('id','T-P1-INTAKE','description','Transactional intake creates parents, caller-stamped history and assigned first task','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','All generated rows are rolled back before return'));
SELECT count(*) INTO before_customers FROM public.customers; SELECT count(*) INTO before_properties FROM public.properties; SELECT count(*) INTO before_leads FROM public.leads;
payload:=jsonb_set(jsonb_set(payload,'{address_line1}',to_jsonb('RAR-T invalid '||token)),'{roof_type}','"invalid_roof_type"');
rejected:=false;
BEGIN PERFORM public.create_lead(payload); EXCEPTION WHEN invalid_text_representation THEN rejected:=true; END;
ok:=rejected AND before_customers=(SELECT count(*) FROM public.customers) AND before_properties=(SELECT count(*) FROM public.properties) AND before_leads=(SELECT count(*) FROM public.leads);
result:=result||jsonb_build_array(jsonb_build_object('id','T-P1-INTAKE-ROLLBACK','description','Failed intake leaves no orphan customer, property or lead','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','Invalid roof enum rejected; all three table counts unchanged'));
RAISE EXCEPTION 'Rollback intake fixtures' USING ERRCODE='ZX001';
EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
WHEN OTHERS THEN result:=result||jsonb_build_array(jsonb_build_object('id','T-P1-INTAKE-HARNESS','description','Transactional intake regression','status','FAIL','detail',SQLERRM));
END;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.run_intake_integrity_tests() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.run_intake_integrity_tests() TO authenticated;