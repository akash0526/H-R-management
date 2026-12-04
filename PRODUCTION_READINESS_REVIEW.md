# Production-readiness review — YatraPulse

**Reviewed:** 4 December 2026  
**Verdict:** Not production-ready. The code is a prototype with promising building blocks, but several data-integrity and user-flow defects are confirmed, and critical security controls and database migrations have not been tested against a real Supabase project.

## Scope and evidence

I reviewed the project-owned frontend pages, components, client libraries, backend source, SQL schema and migration, package/configuration files and the existing tests. I did not review the full contents of third-party dependencies, assess a deployed Supabase project or execute the SQL in PostgreSQL. The live database state, its grants, Storage policies, any additional RLS policies and real credentials were not available for inspection.

Checks run during this review:

- `backend`: `npm test` — TypeScript build and **2 mock-based test cases passed**.
- `frontend`: `npm run build` — production build passed.
- `npm audit --omit=dev` — backend reported **0** findings; frontend reported **2 affected dependency entries**, `next` and `postcss`. `postcss` was reported high, `next` moderate as a dependency path. These are registry audit results, **not proof that the application is exploitable**; verify the advisories, installed dependency path, exposure and safe upgrade. The audit suggested a Next.js major upgrade, which needs compatibility testing.
- No application source or database was changed during this review.

Build success proves compilation, not real authentication, privacy, correct data or production security. Tests use a mocked Supabase client, not real JWTs, database queries, concurrent transactions or RLS.

## P0 — Blockers before real users

### 1. Test and safely apply database security changes

**Evidence:** `schema.sql:165–240`, `migrations/001_security_hardening.sql`, `backend/src/index.ts:217–260,312–345,458–483`.

- The current code contains owner checks for posts and saved-board changes, and a fail-closed admin ID check. The migration restricts previously permissive direct-client policies and adds a transactional claim-approval function. **None of these database changes have been verified against a live Supabase project.**
- A service-role key bypasses RLS; every backend action must enforce access explicitly. Test anonymous users, two different authenticated users, an owner and an admin both through Express and directly through Supabase's API. Review *all* existing database policies and function grants; an extra permissive policy can undo the intended restriction.
- Verify that only the service role can execute `approve_claim`, that the admin ID is configured safely, and that approval and competing requests behave correctly under concurrency. Check the boundary between the API's ownership check and write for race conditions.
- The schema is not a reliable incremental migration system. `CREATE TABLE IF NOT EXISTS` will not add missing columns to old tables; policies are not generally rerunnable; an old `get_nearby_places` signature might remain as an overload. Test migrations both from empty and from each prior schema version, with backup and rollback plans.
- The SQL is security-sensitive and unexecuted here; treat the migration as **proposed**, not verified. Existing public boards are not converted to private.

**Done when:** A reproducible staging database passes RLS, grant, authorization and concurrency tests and the reviewed migration is applied without unintended data loss.

### 2. Repair pagination and location results

**Evidence:** `schema.sql:104–163`, `backend/src/index.ts:30–65`, `frontend/src/app/page.tsx:82–120,156–173,576–585`.

- The RPC declares `page_limit` and `page_offset` but **always applies `LIMIT 50` and no `OFFSET`**. The API checks whether the length equals the requested 20, so Load More can disappear with more data available. Map markers depend on those same loaded results.
- Implement bounded pagination, stable ordering with a unique tie-breaker, correct `hasMore` semantics (e.g. fetch one extra row), input validation, and safe migration of old function signatures. Test first/last pages, ties, filters and data changes; offset pagination can shift results when data changes.
- The Pulse endpoint also considers only the limited set of nearby places before selecting up to 30 posts. Decide and test whether the feed needs pagination and how it finds posts across all matching places.
- Since database functions can potentially be called directly through Supabase, review RPC execution grants and enforce resource bounds at the database boundary as well as the API.

### 3. Prevent seed imports from damaging business ownership

**Evidence:** `backend/src/seed.ts:26–59`.

The importer upserts on slug and writes `owner_id: null` and `is_claimed: false`. Re-importing an existing slug can clear an established owner's access. Fallback slugs are based on array positions and can change when the input order changes; failures are logged but the script continues to announce completion.

**Do not run it against real data yet.** Introduce stable external source IDs, validation and duplicate handling, dry runs, error summaries/non-zero exits and a merge policy that never overwrites ownership, claims or manually curated fields. Test re-import and recovery using representative source records and data the user has rights to use.

### 4. Secure image storage and content

**Evidence:** `frontend/src/lib/uploadImage.ts`, `frontend/src/components/CreatePostForm.tsx`, `backend/src/index.ts:217–260`.

Uploads go directly from the browser to a `media` bucket. The repository does not define that bucket or its Storage RLS policies. Client-side image conversion and file size targeting are not security controls: a malicious client can bypass them. Post requests also accept arbitrary media URLs.

Define and test Storage permissions, ownership-scoped paths, allowed MIME types/size and safe handling of file contents and public URLs. Prevent unauthorized uploads and storage exhaustion; consider cleanup of abandoned files and a content-reporting process. If no safe solution is ready, disable uploads for launch.

### 5. Validate API inputs and reduce abuse

**Evidence:** `backend/src/index.ts:19–21,30–43,152–180,217–225,372–390,431–451`.

- Validate types, lengths, UUIDs, category/role/tag enumerations, finite coordinate ranges and limits for radius, page size and offset. Normalize phone numbers and validate event timestamps and media URLs. At present most endpoints check only for the presence of fields.
- Avoid returning raw database error messages; distinguish bad input, authorization failure, not-found and internal error, with safe server-side logging.
- Basic rate limiters now exist, but they are in-memory, per process and IP-dependent. Configure the correct trusted-proxy behavior for the actual hosting environment; shared networks can be unfairly limited and multiple instances do not share counters. Test limits and abuse controls on both Express and direct Supabase access. CAPTCHA or other measures should be considered proportionately.
- Set a restrictive CORS origin instead of the current wildcard fallback. CORS is not authorization. Validate all required configuration and fail clearly in production rather than silently using placeholders.

### 6. Verify account provisioning and data privacy

**Evidence:** `migrations/001_security_hardening.sql:5–18,20–34`, `frontend/src/app/login/page.tsx`, `frontend/src/app/saved/page.tsx`.

- Test sign-up, email confirmation, Google sign-in, session expiry, profile-trigger/backfill and sign-out against real Auth. The UI currently has no visible sign-out or password-reset flow.
- New boards now default to private, but existing ones may remain public. The current UI cannot publish/unpublish a board or share it; confirm privacy expectations before exposing real data.
- The formerly unsafe board cache is removed when a user visits the Saved page; copies on other browsers/devices persist until cleared or that page is visited. There is no current full offline mode.
- Audit what information is exposed by direct Supabase public SELECT policies: `places` and `profiles` allow public reads, and the place API uses `select('*')`. Restrict returned fields as appropriate, including internal identifiers and metadata; do not assume API filtering alone protects direct database access.
- Add a privacy notice and consent/retention/deletion processes appropriate to location, accounts, business contact details and submitted claim phone numbers. Seek suitable legal advice; compliance cannot be determined from code alone.

### 7. Complete the ownership and moderation process

**Evidence:** `backend/src/index.ts:152–215,372–487`; `frontend/src/components/ClaimPlaceButton.tsx`, `ReportPlaceButton.tsx`.

Any authenticated account can create a new self-managed listing. The code marks it claimed but not verified; there is no proof that the creator represents a real business, duplicate control or moderation of posts. Claim requests collect a number but do not verify it automatically. The approval endpoint has no operator UI, rejection process or notification, and reports have no review interface.

Establish a practical workflow for verifying claims and business identity, reviewing reports, correcting or removing listings, handling disputes and abuse, and recording moderation decisions. If those flows cannot be staffed, hide or restrict the related features rather than promise verification that does not happen.

## P1 — Core product functionality before a public launch

### 8. Finish and test discovery UX

**Evidence:** `frontend/src/app/page.tsx`, `frontend/src/components/MapView.tsx`.

- Distinguish API failure from “no places found”; show retry. Prevent older in-flight requests from replacing newer results after rapid filter/location changes. Handle repeated Load More taps, loading/error states and deduplication.
- Explain GPS denial/unavailability and location-search failures. Ensure a custom search selection displays correctly: the controlled preset dropdown only contains presets and an optional GPS item, not the arbitrary search label.
- Make the list and map behavior clear, test resizing/showing a hidden MapLibre map, markers after filters change, touch controls and errors when map tiles fail. Map markers currently represent loaded list results, not every possible nearby place.
- Display sub-kilometre distances in metres: current `(distance_meters / 1000).toFixed(1)` can round short distances to `0.0 km`.
- Align the business form's amenity tags with discovery filters; `hot_shower` and `bag_storage` are filter options but cannot be selected in onboarding. Street food exists in the business form but not the discovery category selector.

### 9. Finish saved boards and sharing

**Evidence:** `frontend/src/app/page.tsx:182–231`, `frontend/src/app/saved/page.tsx`, `frontend/src/app/board/[id]/page.tsx`.

- The Save button automatically selects the first returned board and only remembers the result in local component state. It does not display already-saved items after reload, offer a board choice or let users remove a place. It can fail silently and may attempt to create a board after a failed list fetch.
- Implement explicit privacy controls, user-confirmed sharing and share/copy links if public boards are in launch scope. Handle logged-out, failed, loading and empty states. Support editing/removing/deleting as appropriate for the selected product scope.

### 10. Complete business-facing flows

**Evidence:** `frontend/src/app/business/new/page.tsx`, `frontend/src/app/places/[slug]/page.tsx`, `frontend/src/components/CreatePostForm.tsx`.

- The onboarding form defaults to Pokhara/Lakeside and coordinates there; this can accidentally put businesses in the wrong place. Require intentional location selection/confirmation, validate on server and offer a map picker where feasible. Add meaningful duplicate checks and a path to edit errors.
- The post form currently appears to all visitors, even though the backend restricts posting to owners. Hide or explain it for non-owners, and test the owner flow. Prevent posting while an image is still uploading; verify time-zone handling for events.
- Review contact links, WhatsApp country codes and map directions using real data. Avoid claiming all listings are verified when they are not.

### 11. Deal with dependency findings and reproducible builds

**Evidence:** package files and the audit results above.

Triage the frontend's npm audit findings, inspect dependency paths and advisories, choose patched versions or a justified mitigation, then run regression tests. Do not assume the suggested major-version upgrade can be applied without work. Establish a compatible Node version and reproducible lockfile installs. The backend audit reported no production-dependency advisories at review time, which is not a guarantee of security.

### 12. Build a real test suite

The two current tests simulate Supabase and check a small selection of route outcomes. They do not prove the query filters are correct: the fake builder ignores `.eq()` parameters. There are no database integration, frontend interaction or browser end-to-end tests in the project.

Add automated tests for:

1. Auth and account lifecycle, using actual test users.
2. Cross-user access to boards, posts, claims, reports and storage, both through the backend and directly through Supabase, including invalid/expired tokens.
3. Concurrent claims, authorization changes, data preservation and migrations from older schemas.
4. Location, radius, categories, tags, pagination, map, save/share, claims, reports, and post upload, including no results and failures.
5. Small mobile screens, slow/offline connections, browser compatibility and accessibility (keyboard, labels, screen readers and contrast).

## P2 — Operational readiness and product choices

### 13. Reliability, operations and release safety

- Configure separate development/staging/production environments and secret management; do not put the Supabase service-role key in browser code. The default frontend API URL points to `localhost`, which is the visitor's device in a remote browser; use a correctly configured accessible URL or same-origin proxy.
- `/health` only returns a process status and does not check the database. Add appropriate readiness checks, structured logs, error monitoring and alerting without collecting unnecessary personal data.
- Establish tested backups and restore procedures, a safe migration/rollback process and a response plan for account abuse, compromised keys or bad imports. Specify who handles reports and support.
- Assess cold starts, resource usage, database indexing and performance with realistic test data. Review limits and service policies for Supabase, OpenFreeMap and Nominatim; **$0/month is a target, not a guarantee**. Never rely on prohibited keep-alive behavior or undocumented quotas.

### 14. Content quality and launch scope

- Obtain and validate listing data rights and freshness, coordinate accuracy, contact consent and duplicate status. Choose an initial area and enough current listings/business participation to make discovery useful.
- Decide the minimum language, accessibility, support and moderation standard for the audience. Nepali translation, better local amenities, 24-hour expiring statuses, QR materials and offline boards may be valuable, but are **not inherently required** to run a safe limited MVP if they are not advertised as available.
- The current Live Pulse is a fetched list, not live streaming and has no expiry. Label it accurately or implement and test the promised behavior. There is no booking, delivery or payment functionality, consistent with the product's scope.

## Recommended order of work

1. **Database and security foundation:** Staging database, reviewed migrations, permissions, storage and tests using real roles.
2. **Protect real data:** Fix importer and ownership/claim workflows, input validation and abuse controls.
3. **Core correctness:** Pagination, location/filter behavior, errors and saved-board privacy/selection.
4. **End-to-end quality:** Auth, posting, upload, claims, reports and mobile/accessibility tests with realistic data.
5. **Operational readiness and controlled pilot:** Backups, monitoring, content moderation, provider limits and a small initial business/user group.

A controlled pilot should begin only after the relevant P0 blockers are closed and the team has a way to support participants. No audit can guarantee perfection; release requires evidence and ongoing monitoring, not just a successful build.
