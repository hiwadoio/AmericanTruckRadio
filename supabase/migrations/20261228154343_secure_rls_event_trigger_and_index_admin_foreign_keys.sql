REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS atr_admin_audit_log_actor_id_idx
  ON public.atr_admin_audit_log (actor_id);

CREATE INDEX IF NOT EXISTS atr_admin_audit_log_created_at_idx
  ON public.atr_admin_audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS atr_admin_users_created_by_idx
  ON public.atr_admin_users (created_by);
