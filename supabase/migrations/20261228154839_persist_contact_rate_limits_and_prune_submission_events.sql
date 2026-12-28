CREATE TABLE IF NOT EXISTS public.atr_contact_message_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.atr_contact_message_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.atr_contact_message_events FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS atr_contact_message_fingerprint_created_idx
  ON public.atr_contact_message_events (fingerprint, created_at DESC);
CREATE INDEX IF NOT EXISTS atr_contact_message_created_idx
  ON public.atr_contact_message_events (created_at);

CREATE OR REPLACE FUNCTION public.atr_check_contact_message(p_fingerprint text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  recent_count integer;
BEGIN
  IF p_fingerprint IS NULL OR p_fingerprint !~ '^[0-9a-f]{64}$' THEN
    RETURN 'invalid';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_fingerprint));

  DELETE FROM public.atr_contact_message_events
  WHERE created_at < now() - interval '24 hours';

  SELECT count(*) INTO recent_count
  FROM public.atr_contact_message_events
  WHERE fingerprint = p_fingerprint
    AND created_at > now() - interval '10 minutes';

  IF recent_count >= 5 THEN
    RETURN 'rate_limited';
  END IF;

  INSERT INTO public.atr_contact_message_events (fingerprint)
  VALUES (p_fingerprint);

  RETURN 'allowed';
END;
$function$;

REVOKE ALL ON FUNCTION public.atr_check_contact_message(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atr_check_contact_message(text) TO service_role;

CREATE INDEX IF NOT EXISTS atr_submission_created_idx
  ON public.atr_station_submission_events (created_at);
CREATE INDEX IF NOT EXISTS atr_altcha_expires_idx
  ON public.atr_used_altcha_challenges (expires_at);

CREATE OR REPLACE FUNCTION public.atr_check_station_submission(p_fingerprint text, p_station_key text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  recent_count integer;
BEGIN
  IF length(p_fingerprint) <> 64 OR length(p_station_key) <> 64 THEN
    RETURN 'invalid';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_fingerprint));

  DELETE FROM public.atr_station_submission_events
  WHERE created_at < now() - interval '48 hours';

  IF EXISTS (
    SELECT 1
    FROM public.atr_station_submission_events
    WHERE station_key = p_station_key
      AND created_at > now() - interval '24 hours'
  ) THEN
    RETURN 'duplicate';
  END IF;

  SELECT count(*) INTO recent_count
  FROM public.atr_station_submission_events
  WHERE fingerprint = p_fingerprint
    AND created_at > now() - interval '1 hour';

  IF recent_count >= 3 THEN
    RETURN 'rate_limited';
  END IF;

  INSERT INTO public.atr_station_submission_events (fingerprint, station_key)
  VALUES (p_fingerprint, p_station_key);

  RETURN 'allowed';
END;
$function$;

REVOKE ALL ON FUNCTION public.atr_check_station_submission(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atr_check_station_submission(text, text) TO service_role;
