CREATE OR REPLACE FUNCTION public.is_production_only() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role(auth.uid(),'production_manager') AND NOT public.has_any_role(auth.uid(),ARRAY['admin','owner_manager','office_admin','sales_rep']::public.app_role[]) $$;
REVOKE ALL ON FUNCTION public.is_production_only() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_production_only() TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.can_see_lead(_lead_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.can_view_all_leads() OR public.owns_lead(_lead_id) $$;
REVOKE ALL ON FUNCTION public.can_see_lead(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_lead(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "activities readable" ON public.activities;
DROP POLICY IF EXISTS "activities writable" ON public.activities;
CREATE POLICY "activities scoped read" ON public.activities FOR SELECT TO authenticated USING (public.can_see_lead(lead_id) OR (lead_id IS NULL AND public.can_view_all_leads()) OR public.owns_customer(customer_id));
CREATE POLICY "activities scoped insert" ON public.activities FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "activities scoped update" ON public.activities FOR UPDATE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id)) WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "activities scoped delete" ON public.activities FOR DELETE TO authenticated USING (public.can_manage());

DROP POLICY IF EXISTS "appointments readable" ON public.appointments;
DROP POLICY IF EXISTS "appointments writable" ON public.appointments;
CREATE POLICY "appointments scoped read" ON public.appointments FOR SELECT TO authenticated USING (public.can_view_all_leads() OR public.owns_lead(lead_id) OR assigned_to=(select auth.uid()) OR (lead_id IS NULL AND created_by=(select auth.uid())));
CREATE POLICY "appointments scoped insert" ON public.appointments FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid()))));
CREATE POLICY "appointments scoped update" ON public.appointments FOR UPDATE TO authenticated USING (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid())))) WITH CHECK (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid()))));
CREATE POLICY "appointments scoped delete" ON public.appointments FOR DELETE TO authenticated USING (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid()))));

DROP POLICY IF EXISTS "notes readable" ON public.notes;
DROP POLICY IF EXISTS "notes writable" ON public.notes;
CREATE POLICY "notes scoped read" ON public.notes FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
CREATE POLICY "notes scoped insert" ON public.notes FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "notes scoped update" ON public.notes FOR UPDATE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id)) WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "notes scoped delete" ON public.notes FOR DELETE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id));

DROP POLICY IF EXISTS "tasks readable" ON public.tasks;
DROP POLICY IF EXISTS "tasks writable" ON public.tasks;
CREATE POLICY "tasks scoped read" ON public.tasks FOR SELECT TO authenticated USING (public.can_view_all_leads() OR public.owns_lead(lead_id) OR assigned_to=(select auth.uid()) OR (lead_id IS NULL AND created_by=(select auth.uid())));
CREATE POLICY "tasks scoped insert" ON public.tasks FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid()))));
CREATE POLICY "tasks scoped update" ON public.tasks FOR UPDATE TO authenticated USING (public.can_edit() AND (public.can_see_lead(lead_id) OR assigned_to=(select auth.uid()) OR (lead_id IS NULL AND created_by=(select auth.uid())))) WITH CHECK (public.can_edit());
CREATE POLICY "tasks scoped delete" ON public.tasks FOR DELETE TO authenticated USING (public.can_edit() AND (public.can_see_lead(lead_id) OR (lead_id IS NULL AND created_by=(select auth.uid()))));

DROP POLICY IF EXISTS "contacts readable" ON public.contacts;
DROP POLICY IF EXISTS "contacts writable" ON public.contacts;
CREATE POLICY "contacts scoped read" ON public.contacts FOR SELECT TO authenticated USING (public.can_view_all_leads() OR public.owns_customer(customer_id));
CREATE POLICY "contacts scoped insert" ON public.contacts FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND (public.can_view_all_leads() OR public.owns_customer(customer_id)));
CREATE POLICY "contacts scoped update" ON public.contacts FOR UPDATE TO authenticated USING (public.can_edit() AND (public.can_view_all_leads() OR public.owns_customer(customer_id))) WITH CHECK (public.can_edit() AND (public.can_view_all_leads() OR public.owns_customer(customer_id)));
CREATE POLICY "contacts scoped delete" ON public.contacts FOR DELETE TO authenticated USING (public.can_edit() AND (public.can_view_all_leads() OR public.owns_customer(customer_id)));

DROP POLICY IF EXISTS "change orders readable" ON public.change_orders;
DROP POLICY IF EXISTS "change orders writable" ON public.change_orders;
CREATE POLICY "change orders scoped read" ON public.change_orders FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
CREATE POLICY "change orders scoped insert" ON public.change_orders FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "change orders scoped update" ON public.change_orders FOR UPDATE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id)) WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "change orders scoped delete" ON public.change_orders FOR DELETE TO authenticated USING (public.can_manage());
CREATE OR REPLACE FUNCTION public.guard_change_order_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.role()='authenticated' AND NOT public.can_manage() AND current_setting('app.system_change_order',true) IS DISTINCT FROM 'on' THEN
 IF (NEW.homeowner_approved AND (TG_OP='INSERT' OR NOT OLD.homeowner_approved)) OR (NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'approved')) THEN
  RAISE EXCEPTION 'Only an owner or admin can approve change orders' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='approved' AND (NEW.amount IS DISTINCT FROM OLD.amount) THEN RAISE EXCEPTION 'Approved change orders can only be changed by a manager' USING ERRCODE='42501'; END IF;
END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_change_order_approval() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER change_orders_guard_approval BEFORE INSERT OR UPDATE ON public.change_orders FOR EACH ROW EXECUTE FUNCTION public.guard_change_order_approval();

DROP POLICY IF EXISTS "Editors manage supplements" ON public.supplements;
DROP POLICY IF EXISTS "Team can view supplements" ON public.supplements;
CREATE POLICY "supplements scoped read" ON public.supplements FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
CREATE POLICY "supplements scoped insert" ON public.supplements FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "supplements scoped update" ON public.supplements FOR UPDATE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id)) WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "supplements scoped delete" ON public.supplements FOR DELETE TO authenticated USING (public.can_manage());

DROP POLICY IF EXISTS "Authenticated can view estimate line items" ON public.estimate_line_items;
DROP POLICY IF EXISTS "Editors can manage estimate line items" ON public.estimate_line_items;
CREATE POLICY "estimate items scoped read" ON public.estimate_line_items FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.estimates e WHERE e.id=estimate_id AND public.can_see_lead(e.lead_id)));
CREATE POLICY "estimate items estimator insert" ON public.estimate_line_items FOR INSERT TO authenticated WITH CHECK (public.can_estimate() AND EXISTS(SELECT 1 FROM public.estimates e WHERE e.id=estimate_id AND public.can_see_lead(e.lead_id)));
CREATE POLICY "estimate items estimator update" ON public.estimate_line_items FOR UPDATE TO authenticated USING (public.can_estimate() AND EXISTS(SELECT 1 FROM public.estimates e WHERE e.id=estimate_id AND public.can_see_lead(e.lead_id))) WITH CHECK (public.can_estimate());
CREATE POLICY "estimate items estimator delete" ON public.estimate_line_items FOR DELETE TO authenticated USING (public.can_estimate() AND EXISTS(SELECT 1 FROM public.estimates e WHERE e.id=estimate_id AND public.can_see_lead(e.lead_id)));

DROP POLICY IF EXISTS "stage history insert" ON public.lead_stage_history;
DROP POLICY IF EXISTS "stage history readable" ON public.lead_stage_history;
CREATE POLICY "stage history scoped read" ON public.lead_stage_history FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
DROP POLICY IF EXISTS "audit insert" ON public.audit_log;

DROP POLICY IF EXISTS "Editors can create appointment notifications" ON public.appointment_notifications;
DROP POLICY IF EXISTS "Editors can update appointment notifications" ON public.appointment_notifications;
DROP POLICY IF EXISTS "Staff can view appointment notifications" ON public.appointment_notifications;
CREATE POLICY "appointment notices scoped read" ON public.appointment_notifications FOR SELECT TO authenticated USING (public.can_see_lead(lead_id));
CREATE POLICY "appointment notices scoped insert" ON public.appointment_notifications FOR INSERT TO authenticated WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));
CREATE POLICY "appointment notices scoped update" ON public.appointment_notifications FOR UPDATE TO authenticated USING (public.can_edit() AND public.can_see_lead(lead_id)) WITH CHECK (public.can_edit() AND public.can_see_lead(lead_id));

-- RAR-07 storage scoped to leads/{lead_id}/...
CREATE OR REPLACE FUNCTION public.storage_lead_id(p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN split_part(p_name,'/',1)='leads' AND split_part(p_name,'/',2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN split_part(p_name,'/',2)::uuid END $$;
GRANT EXECUTE ON FUNCTION public.storage_lead_id(text) TO authenticated, service_role;
DROP POLICY IF EXISTS "crm files readable by team" ON storage.objects;
DROP POLICY IF EXISTS "crm files updatable by team" ON storage.objects;
DROP POLICY IF EXISTS "crm files uploadable by team" ON storage.objects;
DROP POLICY IF EXISTS "crm files deletable by managers" ON storage.objects;
CREATE POLICY "crm files scoped read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='crm-files' AND (public.can_view_all_leads() OR public.owns_lead(public.storage_lead_id(name))));
CREATE POLICY "crm files scoped upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='crm-files' AND public.can_edit() AND (public.can_view_all_leads() OR public.owns_lead(public.storage_lead_id(name))));
CREATE POLICY "crm files manager update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='crm-files' AND public.can_manage()) WITH CHECK (bucket_id='crm-files' AND public.can_manage());
CREATE POLICY "crm files manager delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='crm-files' AND public.can_manage());

-- RAR-08 invite-only: profile only, no role.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
INSERT INTO public.profiles (id, full_name, email) VALUES (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email) ON CONFLICT (id) DO NOTHING;
RETURN new;
END $$;

-- RAR-32 production manager money guards.
CREATE OR REPLACE FUNCTION public.guard_pm_money_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.role()='authenticated' AND public.is_production_only() THEN
 IF TG_TABLE_NAME='insurance_claims' AND ROW(NEW.rcv_amount,NEW.acv_amount,NEW.deductible,NEW.depreciation_amount,NEW.depreciation_recoverable,NEW.depreciation_non_recoverable) IS DISTINCT FROM ROW(OLD.rcv_amount,OLD.acv_amount,OLD.deductible,OLD.depreciation_amount,OLD.depreciation_recoverable,OLD.depreciation_non_recoverable) THEN RAISE EXCEPTION 'Production managers cannot change claim amounts' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='leads' AND ROW(NEW.contract_amount,NEW.estimated_value) IS DISTINCT FROM ROW(OLD.contract_amount,OLD.estimated_value) THEN RAISE EXCEPTION 'Production managers cannot change contract amounts' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='estimates' THEN RAISE EXCEPTION 'Production managers cannot change estimates' USING ERRCODE='42501'; END IF;
END IF;
RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION public.guard_pm_money_fields() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER insurance_claims_guard_pm BEFORE UPDATE ON public.insurance_claims FOR EACH ROW EXECUTE FUNCTION public.guard_pm_money_fields();
CREATE TRIGGER leads_guard_pm BEFORE UPDATE OF contract_amount, estimated_value ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_pm_money_fields();
CREATE TRIGGER estimates_guard_pm BEFORE INSERT OR UPDATE OR DELETE ON public.estimates FOR EACH ROW EXECUTE FUNCTION public.guard_pm_money_fields();

CREATE OR REPLACE VIEW public.leads_public WITH (security_invoker=true) AS
SELECT l.id,l.lead_number,l.customer_id,l.property_id,l.source,l.status,l.stage_id,l.task_code,l.assigned_rep_id,l.production_manager_id,l.inspection_date,l.contract_signed_at,l.rescission_ends_at,l.install_date,l.closed_at,l.next_follow_up_at,l.created_at,l.updated_at,
 CASE WHEN public.can_view_finance() OR l.assigned_rep_id=auth.uid() THEN l.contract_amount END AS contract_amount,
 CASE WHEN public.can_view_finance() OR l.assigned_rep_id=auth.uid() THEN l.net_amount END AS net_amount,
 CASE WHEN public.can_view_finance() OR l.assigned_rep_id=auth.uid() THEN l.overhead_amount END AS overhead_amount
FROM public.leads l;
GRANT SELECT ON public.leads_public TO authenticated;

CREATE OR REPLACE FUNCTION public.get_dashboard_stats() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE fin boolean:=public.can_view_finance(); allv boolean:=public.can_view_all_leads(); me uuid:=auth.uid(); result jsonb;
BEGIN
IF me IS NULL OR NOT public.has_any_role(me,ARRAY['admin','owner_manager','sales_rep','production_manager','office_admin','viewer']::public.app_role[]) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
result:=jsonb_build_object(
 'total_leads',(SELECT count(*) FROM public.leads),
 'new_leads_30d',(SELECT count(*) FROM public.leads WHERE created_at>now()-interval '30 days'),
 'contacted_30d',(SELECT count(*) FROM public.leads WHERE created_at>now()-interval '30 days' AND task_code<>'1.1'),
 'won_count',(SELECT count(*) FROM public.leads WHERE status='won'),
 'task_counts',(SELECT coalesce(jsonb_object_agg(task_code,c),'{}'::jsonb) FROM (SELECT task_code,count(*) c FROM public.leads GROUP BY task_code) t),
 'stage_counts',(SELECT coalesce(jsonb_agg(jsonb_build_object('stage_id',stage_id,'count',c) || CASE WHEN fin THEN jsonb_build_object('value',v) ELSE '{}'::jsonb END ORDER BY stage_id),'[]'::jsonb) FROM (SELECT stage_id,count(*) c,coalesce(sum(coalesce(contract_amount,estimated_value,0)),0) v FROM public.leads GROUP BY stage_id) s),
 'rep_performance',(SELECT coalesce(jsonb_agg(r ORDER BY (r->>'won')::int DESC),'[]'::jsonb) FROM (
   SELECT jsonb_build_object('id',p.id,'name',coalesce(nullif(p.full_name,''),p.email,'Unnamed'),'leads',count(l.id),'inspections',count(l.id) FILTER (WHERE l.stage_id>=2),'sold',count(l.id) FILTER (WHERE l.stage_id>=5),'won',count(l.id) FILTER (WHERE l.status='won'))
   || CASE WHEN fin OR p.id=me THEN jsonb_build_object('revenue',coalesce(sum(l.contract_amount) FILTER (WHERE l.status='won'),0)) ELSE '{}'::jsonb END AS r
   FROM public.profiles p JOIN public.leads l ON l.assigned_rep_id=p.id WHERE allv OR p.id=me GROUP BY p.id,p.full_name,p.email) x));
IF fin THEN result:=result||jsonb_build_object('total_contract_value',(SELECT coalesce(sum(coalesce(contract_amount,estimated_value,0)),0) FROM public.leads WHERE status='won'),'invoiced_total',(SELECT coalesce(sum(amount),0) FROM public.invoices),'collected_total',(SELECT coalesce(sum(amount),0) FROM public.payments)); END IF;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats() TO authenticated;

UPDATE public.pipeline_tasks SET followups=followups||jsonb_build_array(jsonb_build_object('title','Internal estimate needed','due_in_days',2,'kind','estimate','priority','high','assignee_role','owner_manager')) WHERE code='4.1' AND NOT followups @> '[{"title":"Internal estimate needed"}]';