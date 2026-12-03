DO $$ DECLARE definition text; BEGIN
SELECT pg_get_functiondef('public.advance_lead(uuid,text,text,boolean)'::regprocedure) INTO definition;
definition:=replace(definition,'kind text;','ensure_kind text;');
definition:=replace(definition,'FOREACH kind IN ARRAY','FOREACH ensure_kind IN ARRAY');
definition:=replace(definition,'CASE kind','CASE ensure_kind');
definition:=replace(definition,'''Unknown workflow record kind %'',kind','''Unknown workflow record kind %'',ensure_kind');
EXECUTE definition;
END $$;
UPDATE public.pipeline_tasks SET name='Schedule Inspection',description='Rep actively trying to reach homeowner' WHERE code='1.2';
UPDATE public.pipeline_tasks SET name='Nurture — Follow-up',description='Homeowner declined for now; bi-weekly follow-up' WHERE code='1.4';
UPDATE public.pipeline_tasks SET name='Conduct Inspection',description='Photos and damage documented' WHERE code='2.1';