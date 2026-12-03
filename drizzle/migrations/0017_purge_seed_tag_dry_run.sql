ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS test_seed_tag text;
COMMENT ON COLUMN public.leads.test_seed_tag IS 'Set only by test-data seeders; purge_test_data only touches tagged RAR-T leads';
UPDATE public.leads SET test_seed_tag='seeder' WHERE lead_number LIKE 'RAR-T%' AND test_seed_tag IS NULL;

CREATE OR REPLACE FUNCTION public.guard_test_seed_tag()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
IF NEW.test_seed_tag IS DISTINCT FROM (CASE WHEN TG_OP='UPDATE' THEN OLD.test_seed_tag ELSE NULL END)
   AND auth.role()='authenticated' AND NOT public.can_manage() THEN
  RAISE EXCEPTION 'Only managers can tag test data' USING ERRCODE='42501';
END IF;
RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS guard_test_seed_tag ON public.leads;
CREATE TRIGGER guard_test_seed_tag BEFORE INSERT OR UPDATE OF test_seed_tag ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_test_seed_tag();

CREATE OR REPLACE FUNCTION public.purge_test_data_dry_run()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ids uuid[];
BEGIN
IF auth.uid() IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Managers only' USING ERRCODE='42501'; END IF;
SELECT coalesce(array_agg(id),'{}') INTO ids FROM public.leads WHERE lead_number LIKE 'RAR-T%' AND test_seed_tag IS NOT NULL;
RETURN jsonb_build_object('dry_run',true,'leads',cardinality(ids),
 'untagged_rar_t_leads_skipped',(SELECT count(*) FROM public.leads WHERE lead_number LIKE 'RAR-T%' AND test_seed_tag IS NULL),
 'documents',(SELECT count(*) FROM public.documents WHERE lead_id=ANY(ids)),
 'payments',(SELECT count(*) FROM public.payments WHERE lead_id=ANY(ids)),
 'invoices',(SELECT count(*) FROM public.invoices WHERE lead_id=ANY(ids)),
 'payouts',(SELECT count(*) FROM public.milestone_payouts WHERE lead_id=ANY(ids)),
 'tasks',(SELECT count(*) FROM public.tasks WHERE lead_id=ANY(ids)),
 'appointments',(SELECT count(*) FROM public.appointments WHERE lead_id=ANY(ids)),
 'notifications',(SELECT count(*) FROM public.notifications WHERE lead_id=ANY(ids)),
 'email_log',(SELECT count(*) FROM public.email_log WHERE lead_id=ANY(ids)));
END $function$;
REVOKE EXECUTE ON FUNCTION public.purge_test_data_dry_run() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.purge_test_data_dry_run() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.purge_test_data(p_confirm text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; cust uuid[]; props uuid[]; counts jsonb; flag text:=current_setting('app.workflow_engine',true);
BEGIN
IF auth.uid() IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Managers only' USING ERRCODE='42501'; END IF;
IF p_confirm IS DISTINCT FROM 'PURGE RAR-T' THEN RAISE EXCEPTION 'Confirmation phrase must be exactly PURGE RAR-T'; END IF;
SELECT array_agg(id),array_agg(DISTINCT customer_id),array_agg(DISTINCT property_id) INTO ids,cust,props FROM public.leads WHERE lead_number LIKE 'RAR-T%' AND test_seed_tag IS NOT NULL;
ids:=coalesce(ids,'{}');
counts:=jsonb_build_object('leads',cardinality(ids),'documents',(SELECT count(*) FROM public.documents WHERE lead_id=ANY(ids)),'payments',(SELECT count(*) FROM public.payments WHERE lead_id=ANY(ids)),'invoices',(SELECT count(*) FROM public.invoices WHERE lead_id=ANY(ids)),'payouts',(SELECT count(*) FROM public.milestone_payouts WHERE lead_id=ANY(ids)),'tasks',(SELECT count(*) FROM public.tasks WHERE lead_id=ANY(ids)),'appointments',(SELECT count(*) FROM public.appointments WHERE lead_id=ANY(ids)));
DELETE FROM public.payments WHERE lead_id=ANY(ids);
DELETE FROM public.milestone_payouts WHERE lead_id=ANY(ids);
DELETE FROM public.notifications WHERE lead_id=ANY(ids);
PERFORM set_config('app.workflow_engine','on',true);
DELETE FROM public.leads WHERE id=ANY(ids);
PERFORM set_config('app.workflow_engine',coalesce(flag,''),true);
DELETE FROM public.customers c WHERE c.id=ANY(cust) AND NOT EXISTS(SELECT 1 FROM public.leads l WHERE l.customer_id=c.id);
DELETE FROM public.properties p WHERE p.id=ANY(props) AND NOT EXISTS(SELECT 1 FROM public.leads l WHERE l.property_id=p.id) AND NOT EXISTS(SELECT 1 FROM public.customers c WHERE c.property_id=p.id);
INSERT INTO public.audit_log(actor_id,entity,action,summary,after_data) VALUES(auth.uid(),'leads','purge_test_data','Purged tagged RAR-T test data',counts);
RETURN counts||jsonb_build_object('lead_ids',to_jsonb(ids));
END $function$;