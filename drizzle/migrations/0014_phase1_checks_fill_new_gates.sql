DO $do$
DECLARE d text:=pg_get_functiondef('public.run_workflow_integrity_tests()'::regprocedure); before text;
BEGIN
before:=d;
d:=replace(d,$a$ result:=public.advance_lead(lid,'5.3','Transient test fixture',true);$a$,$a$ UPDATE public.leads SET contract_signed_at='2026-11-01' WHERE id=lid;
 result:=public.advance_lead(lid,'5.3','Transient test fixture',true);$a$);
d:=replace(d,$a$ result:=public.advance_lead(lid,'7.2');$a$,$a$ INSERT INTO public.insurance_claims(lead_id,depreciation_released_at) VALUES(lid,'2026-11-20') ON CONFLICT(lead_id) DO UPDATE SET depreciation_released_at=excluded.depreciation_released_at;
 result:=public.advance_lead(lid,'7.2');$a$);
d:=replace(d,$a$ result:=public.advance_lead(lid,'7.3');$a$,$a$ INSERT INTO public.payments(invoice_id,lead_id,amount,kind,received_at) SELECT id,lid,amount+deductible_amount,'other',current_date FROM public.invoices WHERE lead_id=lid AND is_primary;
 result:=public.advance_lead(lid,'7.3');$a$);
IF d=before THEN RAISE EXCEPTION 'no replacements applied'; END IF;
EXECUTE d;
END $do$;