# Migration history

The hosted project contains four original migrations created before SQL migration files were tracked in this repository:

- `20261228104935_create_admin_auth_and_audit`
- `20261228105032_atr_admin_foundation`
- `20261228105415_atr_admin_bootstrap_token`
- `20261228105523_secure_admin_bootstrap_rpc`

Their version/name records exist in Supabase migration history, but their original SQL files were not present in the Git repository when this audit began. They have not been reconstructed from guesswork.

The migrations added during the audit are mirrored here:

- `20261228154343_secure_rls_event_trigger_and_index_admin_foreign_keys.sql`
- `20261228154839_persist_contact_rate_limits_and_prune_submission_events.sql`

**Do not run `supabase db reset` against this repository yet.** First reconstruct and review the four historical migrations or establish a verified schema baseline. New schema changes must be added as timestamped SQL files, applied to the project, and committed together.
