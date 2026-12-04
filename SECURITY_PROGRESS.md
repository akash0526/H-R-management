# Security hardening — progress and remaining work

## Scope and status

This is a first local hardening pass, not a production-readiness declaration. No remote database or service settings were changed. Backend and frontend builds pass; isolated backend API tests pass with a mocked Supabase client. Database permissions, SQL, OAuth, Storage and end-to-end flows have not been tested against Supabase.

## Changes made

- Admin approval now denies access if `ADMIN_USER_ID` is missing or mismatched. It calls a service-role-only SQL function designed to lock the listing and atomically approve a pending claim. Errors produce a failure instead of claiming success.
- Posting requires a backend check that the authenticated user owns the place. Adding an item to a board requires an owner check. The new SQL migration removes the old direct-client write policies for places, posts, profiles and saved lists so clients cannot bypass the backend's checks through those policies.
- New boards default to private in the API and database schema. Existing boards are not changed. The migration restricts direct board-item reads to public boards or their owner.
- The old unscoped localStorage board cache is removed on visiting the saved page; no offline support is claimed. Other browsers/devices will retain their copies until that page is visited or local storage is cleared.
- A profile-creation trigger and existing-user backfill are included in the SQL migration. Newly created business records are marked claimed but remain unverified.
- Global in-memory rate limits, a stricter report limit and a JSON body size limit were added. Limits are per process and must be reviewed for multi-instance hosting and proxy configuration. They are not a complete anti-abuse system.
- The Node 20 backend's Supabase client is configured with a WebSocket transport: without it the current Supabase dependency can fail at startup on Node 20.
- `backend/tests/security.test.cjs` covers authentication rejection, post and board owner checks, default board privacy, fail-closed admin behavior and report rate limiting using mock Supabase responses. Run with `npm test` in `backend`.

## Database migration

`migrations/001_security_hardening.sql` targets an existing database that already has the relevant tables from `schema.sql`; test on a backup/staging project before using it. A new schema incorporates the same hardening. It has not been executed in this workspace. The migration removes the explicitly named policies from this project's schema; separately created policies must be audited because additional permissive policies can still grant access. Review function execution grants, storage policies, triggers and RLS using real anonymous/authenticated/service-role sessions. The backend approval endpoint needs the new SQL function to work.

## Still high priority

1. Test the migration and concurrency against a real staging database; test unauthorized direct REST access and profile creation, including existing users. Fix any deployment/schema differences.
2. Fix pagination (`get_nearby_places` currently ignores limit/offset), protect pagination and geographic input validation, and resolve Live Pulse's 50-place cap.
3. Repair the seed import so re-imports cannot clear existing ownership or claim status. Avoid running it on real listings until then.
4. Audit all backend write paths, body validation, authorization and races; control public report spam and safely configure Supabase Storage. Admin approval has no admin UI or independent proof of ownership.
5. Audit existing public boards and privacy expectations. New boards have no UI to opt into sharing, so they remain private unless set through the API.
6. Handle user-facing errors, logged-out states and saved-board feedback. Offline mode is disabled until a secure design is implemented.
7. Test authentication, OAuth, GPS, image upload, all journeys, network failures, mobile UX and accessibility. Protect secrets and verify the service-role key never reaches a browser.

Builds and mocks cannot prove actual security or correctness. Do not invite real users or treat the app as production-ready until these checks are complete.
