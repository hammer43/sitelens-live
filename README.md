# SiteLens Live

Built at Supabase Builder Day Toronto (10 Dec 2026).

Look at a job on site and its tickets pop up. Spot a defect, snap it, and the ticket appears on the board instantly.

- **Glasses view:** your phone camera stands in for AI glasses. Pick (or scan the QR tag of) the job you're looking at and its open tickets roll up over the camera view. Report a defect and the current frame is attached as evidence.
- **Board:** every ticket by status, updated live.

## Supabase

- **Database:** `assets` and `tickets` tables with row-level security
- **Storage:** defect photos in the `photos` bucket
- **Realtime:** the board and the glasses update the moment a ticket changes

## Run it

1. Run `schema.sql` in the Supabase SQL editor.
2. Put your project URL and publishable key in `config.js`.
3. Serve the folder (GitHub Pages works as is).
