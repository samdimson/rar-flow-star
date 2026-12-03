DO $do$
DECLARE d text:=pg_get_functiondef('public.advance_lead(uuid,text,text,boolean)'::regprocedure);
BEGIN
d:=replace(d,'actor uuid:=auth.uid(); kind text;','actor uuid:=auth.uid(); wf_kind text;');
d:=replace(d,'FOREACH kind IN ARRAY','FOREACH wf_kind IN ARRAY');
d:=replace(d,E'CASE kind\n','CASE wf_kind'||E'\n');
d:=replace(d,'record kind %'',kind;','record kind %'',wf_kind;');
IF position('wf_kind' in d)=0 OR position('CASE wf_kind' in d)=0 THEN RAISE EXCEPTION 'advance_lead rewrite did not apply'; END IF;
EXECUTE d;
END $do$;