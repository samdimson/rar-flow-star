UPDATE public.production_jobs SET coc_issued_at=(coc_signed_at+time '09:00') AT TIME ZONE 'America/Chicago' WHERE coc_issued_at IS NULL AND coc_signed_at IS NOT NULL;
CREATE OR REPLACE FUNCTION public.notify_task_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NEW.assigned_to IS NOT NULL THEN
 INSERT INTO public.notifications(user_id,task_id,lead_id,message) VALUES(NEW.assigned_to,NEW.id,NEW.lead_id,'New task: '||NEW.title||' — due '||coalesce(to_char(NEW.due_at AT TIME ZONE 'America/Chicago','Mon DD, YYYY'),'no due date'));
END IF;
RETURN NEW;
END $$;