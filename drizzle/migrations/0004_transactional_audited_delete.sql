CREATE OR REPLACE FUNCTION public.delete_crm_record(p_table text,p_id uuid,p_summary text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE removed uuid;
BEGIN
IF auth.uid() IS NULL OR NOT public.can_edit() THEN RAISE EXCEPTION 'Not allowed to delete records' USING ERRCODE='42501'; END IF;
IF p_table NOT IN ('leads','customers','properties','insurance_claims','production_jobs','contracts','estimates','invoices','payments','documents','tasks','appointments','notes','supplements','change_orders','commission_rules','material_prices') THEN RAISE EXCEPTION 'Unsupported record type'; END IF;
PERFORM public.log_audit(p_table,p_id,'delete',p_summary,NULL,NULL);
EXECUTE format('DELETE FROM public.%I WHERE id=$1 RETURNING id',p_table) INTO removed USING p_id;
IF removed IS NULL THEN RAISE EXCEPTION 'Record not found or deletion not permitted' USING ERRCODE='42501'; END IF;
RETURN removed;
END $$;
REVOKE ALL ON FUNCTION public.delete_crm_record(text,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_crm_record(text,uuid,text) TO authenticated;
DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef('public.run_intake_integrity_tests()'::regprocedure) INTO definition;
definition:=replace(definition,'RAISE EXCEPTION ''Rollback intake fixtures'' USING ERRCODE=''ZX001'';','PERFORM public.delete_crm_record(''leads'',lead_id,''Transient delete regression'');
ok:=NOT EXISTS(SELECT 1 FROM public.leads WHERE id=lead_id) AND EXISTS(SELECT 1 FROM public.audit_log WHERE entity_id=lead_id AND action=''delete'' AND actor_id=actor);
result:=result||jsonb_build_array(jsonb_build_object(''id'',''T-P1-DELETE'',''description'',''Delete and caller-stamped audit commit or roll back together'',''status'',CASE WHEN ok THEN ''PASS'' ELSE ''FAIL'' END,''detail'',''Deleted a temporary fixture inside the rollback-only test''));
RAISE EXCEPTION ''Rollback intake fixtures'' USING ERRCODE=''ZX001'';'); EXECUTE definition;
END $$;