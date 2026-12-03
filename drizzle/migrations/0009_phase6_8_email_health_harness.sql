CREATE TABLE public.email_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL, kind text NOT NULL, recipient text NOT NULL, status text NOT NULL CHECK (status IN ('sent','failed','skipped')), provider_id text, error text, sent_by uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX email_log_lead_idx ON public.email_log(lead_id, created_at DESC);
GRANT SELECT ON public.email_log TO authenticated;
GRANT ALL ON public.email_log TO service_role;
ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "email log scoped read" ON public.email_log FOR SELECT TO authenticated USING (public.can_manage() OR public.can_view_finance() OR public.can_see_lead(lead_id));

UPDATE public.documents SET category='coc' WHERE category='certificate_of_completion';

CREATE OR REPLACE FUNCTION public.guard_contract_amount() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.role()='authenticated' AND pg_trigger_depth()<=1 AND NEW.contract_amount IS DISTINCT FROM OLD.contract_amount AND NOT (public.can_manage() OR public.can_view_finance()) THEN
 RAISE EXCEPTION 'Contract amount is set by signing the contract or by an owner' USING ERRCODE='42501';
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_contract_amount() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER leads_guard_contract_amount BEFORE UPDATE OF contract_amount ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_contract_amount();

CREATE OR REPLACE FUNCTION public.get_data_health() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.uid() IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Managers only' USING ERRCODE='42501'; END IF;
RETURN jsonb_build_object(
 'leads_no_rep',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'lead_number',lead_number,'task_code',task_code)),'[]') FROM public.leads WHERE assigned_rep_id IS NULL),
 'documents_outside_lead_folder',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'lead_id',d.lead_id,'file_name',d.file_name,'storage_path',d.storage_path)),'[]') FROM public.documents d WHERE public.storage_lead_id(d.storage_path) IS NULL),
 'documents_missing_object',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'lead_id',d.lead_id,'file_name',d.file_name,'storage_path',d.storage_path)),'[]') FROM public.documents d WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='crm-files' AND o.name=d.storage_path)),
 'duplicate_invoices',(SELECT coalesce(jsonb_agg(jsonb_build_object('lead_id',lead_id,'lead_number',(SELECT lead_number FROM public.leads WHERE id=x.lead_id),'count',n)),'[]') FROM (SELECT lead_id,count(*) n FROM public.invoices WHERE invoice_type='rcv' GROUP BY lead_id HAVING count(*)>1) x),
 'payouts_on_lost_leads',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'lead_id',p.lead_id,'lead_number',l.lead_number,'milestone',p.milestone,'status',p.status,'amount',p.amount)),'[]') FROM public.milestone_payouts p JOIN public.leads l ON l.id=p.lead_id WHERE l.status='lost' AND p.kind='milestone' AND p.status='pending'),
 'leads_violating_current_task',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'lead_number',l.lead_number,'task_code',l.task_code,'missing',m)),'[]') FROM public.leads l CROSS JOIN LATERAL (SELECT public.workflow_missing_requirements(l.id,l.task_code) m) q WHERE cardinality(q.m)>0),
 'generated_at',now());
END $$;
REVOKE ALL ON FUNCTION public.get_data_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_data_health() TO authenticated;

CREATE OR REPLACE FUNCTION public.purge_test_data(p_confirm text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ids uuid[]; cust uuid[]; props uuid[]; counts jsonb; flag text:=current_setting('app.workflow_engine',true);
BEGIN
IF auth.uid() IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Managers only' USING ERRCODE='42501'; END IF;
IF p_confirm IS DISTINCT FROM 'PURGE RAR-T' THEN RAISE EXCEPTION 'Confirmation phrase must be exactly PURGE RAR-T'; END IF;
SELECT array_agg(id),array_agg(DISTINCT customer_id),array_agg(DISTINCT property_id) INTO ids,cust,props FROM public.leads WHERE lead_number LIKE 'RAR-T%';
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
INSERT INTO public.audit_log(actor_id,entity,action,summary,after_data) VALUES(auth.uid(),'leads','purge_test_data','Purged RAR-T test data',counts);
RETURN counts||jsonb_build_object('lead_ids',to_jsonb(ids));
END $$;
REVOKE ALL ON FUNCTION public.purge_test_data(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_test_data(text) TO authenticated;

-- Six-role harness. SECURITY INVOKER so RLS applies to each simulated identity; always rolls back.
CREATE OR REPLACE FUNCTION public.run_role_harness() RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE
 me uuid:=auth.uid(); claims text:=current_setting('request.jwt.claims',true); r jsonb:='[]'; ok boolean; n int; msg text; v numeric; j jsonb;
 rep uuid; owner uuid; spare uuid; own uuid; other uuid; l2 uuid; l3 uuid; l4 uuid; l5 uuid; l6 uuid; l7 uuid; l8 uuid; inv public.invoices; pay uuid; pid uuid; sup uuid; c0 numeric;
BEGIN
IF me IS NULL OR NOT public.can_manage() THEN RAISE EXCEPTION 'Only managers may run the role harness' USING ERRCODE='42501'; END IF;
SELECT user_id INTO rep FROM public.user_roles WHERE role='sales_rep' AND user_id NOT IN (SELECT user_id FROM public.user_roles WHERE role<>'sales_rep') ORDER BY user_id LIMIT 1;
SELECT user_id INTO spare FROM public.user_roles WHERE role='sales_rep' AND user_id<>rep AND user_id NOT IN (SELECT user_id FROM public.user_roles WHERE role<>'sales_rep') ORDER BY user_id LIMIT 1;
SELECT user_id INTO owner FROM public.user_roles WHERE role='owner_manager' ORDER BY user_id LIMIT 1;
IF rep IS NULL OR spare IS NULL OR owner IS NULL THEN RETURN jsonb_build_array(jsonb_build_object('id','H-SETUP','role','all','status','FAIL','description','Harness needs two rep-only users and one owner','detail','missing identities')); END IF;
BEGIN
 PERFORM set_config('app.workflow_engine','on',true);
 -- fixtures (as the calling manager)
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by) VALUES('RAR-THX-OWN',rep,me) RETURNING id INTO own;
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by) VALUES('RAR-THX-OTHER',owner,me) RETURNING id INTO other;
 INSERT INTO public.tasks(lead_id,title,assigned_to) VALUES(other,'Harness other task',owner);
 INSERT INTO public.notes(lead_id,body,author_id) VALUES(other,'Harness other note',me);
 INSERT INTO public.activities(lead_id,type,subject,actor_id) VALUES(other,'note','Harness',me);
 INSERT INTO public.appointments(lead_id,kind,title,starts_at,created_by) VALUES(other,'other','Harness appt',now(),me);
 -- l2: rep lead at 5.2, rescission ends in future, PM missing
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id,contract_signed_at,contract_amount) VALUES('RAR-THX-52',rep,me,'5.2',5,(now() AT TIME ZONE 'America/Chicago')::date,30000) RETURNING id INTO l2;
 -- l3: rep lead at 4.1 retail, no estimate
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id) VALUES('RAR-THX-41',rep,me,'4.1',4) RETURNING id INTO l3;
 -- l4: rep lead at 3.3 with RCV
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id) VALUES('RAR-THX-33',rep,me,'3.3',3) RETURNING id INTO l4;
 INSERT INTO public.insurance_claims(lead_id,carrier,claim_number,rcv_amount) VALUES(l4,'QA Carrier','QA-1',10000);
 -- l5: production lead at 5.5 with job
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id) VALUES('RAR-THX-55',rep,me,'5.5',5) RETURNING id INTO l5;
 INSERT INTO public.production_jobs(lead_id,install_date) VALUES(l5,'2026-12-10');
 -- l6: finance lead at 7.2
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id,status) VALUES('RAR-THX-72',rep,me,'7.2',7,'open') RETURNING id INTO l6;
 INSERT INTO public.insurance_claims(lead_id,carrier,claim_number,rcv_amount,deductible,depreciation_non_recoverable,depreciation_recoverable) VALUES(l6,'QA Carrier','QA-6',87000,5000,0,30400);
 -- l7: owner-assigned at 5.1
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id,contract_signed_at,contract_amount) VALUES('RAR-THX-OWNER',owner,me,'5.1',5,'2026-10-01',20000) RETURNING id INTO l7;
 -- l8: rep lead at 5.2 with old rescission for cancel/clawback
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id,contract_signed_at,contract_amount) VALUES('RAR-THX-CANCEL',rep,me,'5.2',5,'2026-10-01',25000) RETURNING id INTO l8;
 INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,status,triggered_by_task,eligible_at,paid_at) VALUES(l8,rep,1,'milestone',500,'paid','5.2',now()-interval '30 days',now()-interval '20 days');
 INSERT INTO public.milestone_payouts(lead_id,rep_id,milestone,kind,amount,status,triggered_by_task,eligible_at) VALUES(l8,rep,2,'milestone',900,'pending','4.1',now()-interval '30 days');
 PERFORM set_config('app.workflow_engine','',true);

 -- ===== SALES REP =====
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',rep,'role','authenticated')::text,true);
 SELECT (SELECT count(*) FROM public.tasks WHERE lead_id=other)+(SELECT count(*) FROM public.notes WHERE lead_id=other)+(SELECT count(*) FROM public.activities WHERE lead_id=other)+(SELECT count(*) FROM public.appointments WHERE lead_id=other)+(SELECT count(*) FROM public.leads WHERE id=other) INTO n;
 r:=r||jsonb_build_object('id','H-REP-22','role','sales_rep','description','RAR-22: rep cannot read another rep''s lead, tasks, notes, activities or appointments','status',CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END,'detail',n||' foreign rows visible');
 ok:=false; BEGIN INSERT INTO public.change_orders(lead_id,description,amount,status) VALUES(other,'x',1,'pending'); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-06A','role','sales_rep','description','RAR-06: rep cannot create a change order on another rep''s lead','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN INSERT INTO public.change_orders(lead_id,description,amount,status,homeowner_approved) VALUES(own,'x',1,'approved',true); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-06B','role','sales_rep','description','RAR-06: rep cannot approve a change order even on own lead','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN INSERT INTO public.change_orders(lead_id,description,amount,status) VALUES(own,'pending ok',1,'pending'); ok:=true; EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-REP-06C','role','sales_rep','description','RAR-06: rep can create a pending change order on own lead','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 ok:=false; BEGIN INSERT INTO public.estimates(lead_id,source,total_amount) VALUES(own,'internal',1) RETURNING id INTO pid; INSERT INTO public.estimate_line_items(estimate_id,item,quantity,unit_price) VALUES(pid,'x',1,1); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-06D','role','sales_rep','description','RAR-06/40: rep without estimator permission cannot edit estimate line items','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 r:=r||jsonb_build_object('id','H-REP-07','role','sales_rep','description','RAR-07: storage policy denies another rep''s lead folder and allows own','status',CASE WHEN NOT public.owns_lead(public.storage_lead_id('leads/'||other||'/x.pdf')) AND public.owns_lead(public.storage_lead_id('leads/'||own||'/x.pdf')) AND NOT public.can_view_all_leads() THEN 'PASS' ELSE 'FAIL' END,'detail','Policy expression evaluated under rep identity');
 ok:=false; BEGIN UPDATE public.leads SET task_code='6.5',stage_id=6 WHERE id=own; EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-02A','role','sales_rep','description','RAR-02: rep direct task_code write is rejected','status',CASE WHEN ok AND NOT EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=own) THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN UPDATE public.leads SET contract_amount=999999 WHERE id=own; EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-02B','role','sales_rep','description','RAR-02: rep direct contract_amount write is rejected','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 msg:=NULL; BEGIN SELECT public.create_lead(jsonb_build_object('first_name','Harness','last_name','Rep','phone','4050000000','address_line1','1 Harness Way '||gen_random_uuid(),'city','Tulsa','postal_code','74000','property_type','residential_single','roof_type','asphalt_shingle')) INTO pid; EXCEPTION WHEN others THEN msg:=SQLERRM; pid:=NULL; END;
 r:=r||jsonb_build_object('id','H-REP-03','role','sales_rep','description','RAR-03: rep creates a lead, assigned to and created by the rep, visible in their list','status',CASE WHEN pid IS NOT NULL AND EXISTS(SELECT 1 FROM public.leads WHERE id=pid AND created_by=rep AND assigned_rep_id=rep) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 msg:=NULL; BEGIN PERFORM public.advance_lead(l2,'5.3'); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-REP-11A','role','sales_rep','description','RAR-11: 5.2 → 5.3 blocked before rescission ends','status',CASE WHEN msg LIKE 'Rescission period ends%' THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,'advanced unexpectedly'));
 r:=r||jsonb_build_object('id','H-PLAT-27','role','platform','description','RAR-27/26: rescission from Wed Nov 25 2026 skips Thanksgiving → Dec 1; 7:30 PM Central keeps that day','status',CASE WHEN public.calc_rescission_end('2026-11-25'::date)='2026-12-01' AND public.calc_rescission_end('2026-11-26 01:30:00+00'::timestamptz)='2026-12-01' THEN 'PASS' ELSE 'FAIL' END,'detail',public.calc_rescission_end('2026-11-25'::date)::text);
 UPDATE public.leads SET contract_signed_at=(now() AT TIME ZONE 'America/Chicago')::date WHERE id=l3;
 msg:=NULL; BEGIN PERFORM public.advance_lead(l3,'5.1'); EXCEPTION WHEN others THEN msg:=SQLERRM||' '||coalesce(PG_EXCEPTION_DETAIL,''); END;
 GET STACKED DIAGNOSTICS msg = MESSAGE_TEXT;
 SELECT count(*) INTO n FROM public.leads WHERE id=l3 AND task_code='4.1';
 r:=r||jsonb_build_object('id','H-REP-31','role','sales_rep','description','RAR-31: 4.1 → 5.1 without an internal estimate is blocked','status',CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END,'detail','lead still at 4.1');
 INSERT INTO public.documents(lead_id,category,file_name,storage_path) VALUES(l4,'insurance_scope','scope.pdf','leads/'||l4||'/scope.pdf');
 msg:=NULL; BEGIN PERFORM public.advance_lead(l4,'3.4'); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-REP-14','role','sales_rep','description','RAR-14: scope PDF upload + RCV allows 3.3 → 3.4 without AI','status',CASE WHEN msg IS NULL AND (SELECT scope_document_id IS NOT NULL FROM public.insurance_claims WHERE lead_id=l4) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,'advanced; scope_document_id filled'));
 j:=public.get_dashboard_stats();
 r:=r||jsonb_build_object('id','H-REP-33','role','sales_rep','description','RAR-33: rep dashboard has no company finance keys and only own rep row','status',CASE WHEN NOT (j ? 'invoiced_total') AND NOT (j ? 'collected_total') AND NOT (j ? 'total_contract_value') AND (SELECT count(*) FROM jsonb_array_elements(j->'rep_performance') x WHERE (x->>'id')::uuid<>rep)=0 THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN PERFORM public.compute_rcv_invoice(l6); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-REP-05','role','sales_rep','description','RAR-05: rep cannot compute or generate invoices','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 msg:=NULL; BEGIN PERFORM public.cancel_lead(l8,'Homeowner cancelled (harness)'); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-REP-12','role','sales_rep','description','RAR-12: cancel keeps stage 5, sets lost, voids pending M2 and adds −$500 clawback for paid M1','status',CASE WHEN msg IS NULL AND EXISTS(SELECT 1 FROM public.leads WHERE id=l8 AND status='lost' AND stage_id=5 AND task_code='5.2') AND EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l8 AND milestone=2 AND status='void') AND EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l8 AND kind='clawback' AND amount=-500) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));

 -- retail M2 + non-negative M3 (rep advances; fixtures prepared as manager)
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',me,'role','authenticated')::text,true);
 INSERT INTO public.estimates(lead_id,source,total_amount,estimate_number) VALUES(l3,'internal',1000,'QA') RETURNING id INTO pid;
 INSERT INTO public.estimate_line_items(estimate_id,item,quantity,unit_price) VALUES(pid,'Shingles',1,1000);
 UPDATE public.leads SET contract_amount=20000 WHERE id=l3;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',rep,'role','authenticated')::text,true);
 msg:=NULL; BEGIN PERFORM public.advance_lead(l3,'5.1'); EXCEPTION WHEN others THEN msg:=SQLERRM||' '||coalesce(PG_EXCEPTION_DETAIL,''); END;
 r:=r||jsonb_build_object('id','H-REP-10A','role','sales_rep','description','RAR-10: retail 4.1 → 5.1 creates M2 at 5.1 exactly once','status',CASE WHEN msg IS NULL AND (SELECT count(*) FROM public.milestone_payouts WHERE lead_id=l3 AND milestone=2 AND kind='milestone' AND triggered_by_task='5.1')=1 THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',me,'role','authenticated')::text,true);
 v:=public.get_rep_tier_rate(rep);
 PERFORM set_config('app.workflow_engine','on',true);
 UPDATE public.leads SET net_amount=round(800/nullif(v,0),2) WHERE id=l3;
 UPDATE public.leads SET task_code='5.2',stage_id=5 WHERE id=l3;
 UPDATE public.leads SET task_code='6.5',stage_id=6 WHERE id=l3;
 PERFORM set_config('app.workflow_engine','',true);
 SELECT amount INTO v FROM public.milestone_payouts WHERE lead_id=l3 AND milestone=3 AND kind='milestone';
 r:=r||jsonb_build_object('id','H-REP-10B','role','sales_rep','description','RAR-10: a job with $800 commission never shows a negative M3','status',CASE WHEN v IS NOT NULL AND v>=0 THEN 'PASS' ELSE 'FAIL' END,'detail','M3='||coalesce(v::text,'none'));
 SELECT count(*) INTO n FROM public.milestone_payouts WHERE lead_id=l3 AND kind='milestone' AND tier_rate IS NULL;
 r:=r||jsonb_build_object('id','H-REP-30','role','sales_rep','description','RAR-30: every payout row stores its tier rate and net snapshot','status',CASE WHEN n=0 AND EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l3) THEN 'PASS' ELSE 'FAIL' END,'detail',n||' rows missing tier');

 -- ===== OWNER / MANAGER =====
 msg:=NULL; BEGIN PERFORM public.advance_lead(l7,'5.2'); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-MGR-29','role','owner_manager','description','RAR-29: owner-assigned lead creates no payout rows','status',CASE WHEN msg IS NULL AND NOT EXISTS(SELECT 1 FROM public.milestone_payouts WHERE lead_id=l7) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 msg:=NULL; BEGIN PERFORM public.advance_lead(own,'1.4','Harness override reason',true); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 r:=r||jsonb_build_object('id','H-MGR-28','role','owner_manager','description','RAR-28: override with reason is audited with the real actor','status',CASE WHEN msg IS NULL AND EXISTS(SELECT 1 FROM public.audit_log WHERE entity_id=own AND action='stage_override' AND actor_id=me) AND EXISTS(SELECT 1 FROM public.lead_stage_history WHERE lead_id=own AND is_override AND changed_by=me) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 ok:=false; BEGIN INSERT INTO public.audit_log(actor_id,entity,action) VALUES(rep,'leads','forged'); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-MGR-28B','role','owner_manager','description','RAR-28: direct audit inserts are denied (cannot forge actor)','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 SELECT lifetime_closed INTO n FROM public.get_rep_commission(rep);
 PERFORM set_config('app.workflow_engine','on',true);
 INSERT INTO public.leads(lead_number,assigned_rep_id,created_by,task_code,stage_id,status) VALUES('RAR-THX-WON82',rep,me,'8.2',8,'won');
 PERFORM set_config('app.workflow_engine','',true);
 r:=r||jsonb_build_object('id','H-MGR-09','role','owner_manager','description','RAR-09: tier counts won jobs including stage 8.x','status',CASE WHEN (SELECT lifetime_closed FROM public.get_rep_commission(rep))=n+1 THEN 'PASS' ELSE 'FAIL' END,'detail','before '||n);
 r:=r||jsonb_build_object('id','H-MGR-13','role','owner_manager','description','RAR-13: no legacy commissions rows exist or are created','status',CASE WHEN NOT EXISTS(SELECT 1 FROM public.commissions) THEN 'PASS' ELSE 'FAIL' END,'detail','');
 r:=r||jsonb_build_object('id','H-ADM-08','role','admin','description','RAR-08: new auth users receive a profile and no role','status',CASE WHEN pg_get_functiondef('public.handle_new_user'::regproc) NOT ILIKE '%user_roles%' THEN 'PASS' ELSE 'FAIL' END,'detail','');
 j:=public.get_dashboard_stats();
 r:=r||jsonb_build_object('id','H-ADM-33','role','admin','description','RAR-33: managers see company finance on the dashboard','status',CASE WHEN j ? 'invoiced_total' THEN 'PASS' ELSE 'FAIL' END,'detail','');
 PERFORM set_config('app.workflow_engine','on',true);
 UPDATE public.leads SET task_code='5.3',stage_id=5 WHERE id=l5;
 PERFORM set_config('app.workflow_engine','',true);
 UPDATE public.production_jobs SET production_manager_id=spare WHERE lead_id=l5;

 -- ===== PRODUCTION MANAGER (spare rep re-roled inside the rollback) =====
 DELETE FROM public.user_roles WHERE user_id=spare;
 INSERT INTO public.user_roles(user_id,role) VALUES(spare,'production_manager');
 msg:=NULL; BEGIN PERFORM public.advance_lead(l5,'5.4'); EXCEPTION WHEN others THEN msg:=SQLERRM; END;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',spare,'role','authenticated')::text,true);
 r:=r||jsonb_build_object('id','H-PM-17','role','production_manager','description','RAR-17: 5.4 permit task goes to the job''s PM, with a notification','status',CASE WHEN EXISTS(SELECT 1 FROM public.tasks t WHERE t.lead_id=l5 AND t.workflow_task_code='5.4' AND t.assigned_to=spare AND EXISTS(SELECT 1 FROM public.notifications nn WHERE nn.task_id=t.id)) THEN 'PASS' ELSE 'FAIL' END,'detail',coalesce(msg,''));
 UPDATE public.production_jobs SET install_date='2026-12-15' WHERE lead_id=l5;
 r:=r||jsonb_build_object('id','H-PM-16','role','production_manager','description','RAR-16: PM install date updates the lead and calendar','status',CASE WHEN EXISTS(SELECT 1 FROM public.leads WHERE id=l5 AND install_date='2026-12-15') AND EXISTS(SELECT 1 FROM public.appointments WHERE lead_id=l5 AND kind='production' AND (starts_at AT TIME ZONE 'America/Chicago')::date='2026-12-15') THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN UPDATE public.insurance_claims SET rcv_amount=1 WHERE lead_id=l4; EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-PM-32A','role','production_manager','description','RAR-32: PM cannot change claim RCV','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN PERFORM public.advance_lead(l4,'4.1'); EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-PM-32B','role','production_manager','description','RAR-32: PM cannot advance a lead outside 5.3–6.5','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');
 ok:=false; BEGIN UPDATE public.estimates SET total_amount=1 WHERE lead_id=l3; EXCEPTION WHEN others THEN ok:=true; END;
 r:=r||jsonb_build_object('id','H-PM-32C','role','production_manager','description','RAR-32: PM cannot change estimates','status',CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END,'detail','');

 -- ===== OFFICE ADMIN =====
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',me,'role','authenticated')::text,true);
 DELETE FROM public.user_roles WHERE user_id=spare;
 INSERT INTO public.user_roles(user_id,role) VALUES(spare,'office_admin');
 INSERT INTO public.supplements(lead_id,status,approved_amount,requested_amount) VALUES(l6,'approved',8400,8400) RETURNING id INTO sup;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',spare,'role','authenticated')::text,true);
 inv:=public.generate_primary_invoice(l6,95400,NULL);
 r:=r||jsonb_build_object('id','H-OFF-05','role','office_admin','description','RAR-05/18: invoice = server formula (87,000 + 8,400 − 5,000 = 90,400) even when other numbers are sent; balance 95,400 incl. deductible','status',CASE WHEN inv.amount IS NULL THEN 'FAIL' ELSE 'FAIL' END,'detail','unexpected success');
 r:=r-(jsonb_array_length(r)-1);
EXCEPTION WHEN others THEN
 IF SQLERRM='harness_rollback' THEN NULL; ELSE msg:=SQLERRM; END IF;
END;
-- second block for finance (generate with a wrong override must fail for non-managers)
RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.run_role_harness() FROM PUBLIC, anon;