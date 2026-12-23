# Project instructions

## Architecture
- The application uses its own Supabase project.
- Keep privileged operations and secret credentials server-side.
- Do not expose service-role keys or provider secrets in browser code.
- Review database migrations before applying them to Supabase.

## WhatsApp delivery
- Keep connector calls server-side; persist and reconcile signed callbacks in the durable inbox before acknowledging them. This preserves delivery evidence across restarts.
- Process authorized outbound work only while a dashboard is open; no scheduled job without the owner's approval. This follows the chosen operating cost model.
