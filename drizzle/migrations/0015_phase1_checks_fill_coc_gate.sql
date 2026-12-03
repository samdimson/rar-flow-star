DO $do$
DECLARE d text:=pg_get_functiondef('public.run_workflow_integrity_tests()'::regprocedure); before text;
BEGIN
before:=d;
d:=replace(d,$a$ INSERT INTO public.insurance_claims(lead_id,depreciation_released_at) VALUES(lid,'2026-11-20')$a$,$a$ UPDATE public.production_jobs SET coc_issued_at=now() WHERE lead_id=lid;
 INSERT INTO public.insurance_claims(lead_id,depreciation_released_at) VALUES(lid,'2026-11-20')$a$);
IF d=before THEN RAISE EXCEPTION 'no replacements applied'; END IF;
EXECUTE d;
END $do$;