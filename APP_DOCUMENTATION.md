# YatraPulse — Application Documentation

> **Update after the security-hardening work:** Parts of this document below describe the earlier baseline. The code now includes fail-closed admin checks, post/board ownership checks, a staged database migration, private-by-default new boards, rate-limit middleware and removal of the unscoped board cache. These changes have not been tested against Supabase and the migration has not been applied. See `SECURITY_PROGRESS.md` for the current state and remaining issues. Existing public boards are unchanged.

**Document date:** 4 December 2026  
**Status:** Prototype / work in progress  
**Based on:** The project files currently in the workspace, not a live end-to-end test.

> **Important:** The app has a substantial amount of interface and API code, but it is not yet a complete or production-ready platform. Several earlier responses overstated what had been finished. The limitations and security issues below are important and should be addressed before real users are invited.

## 1. What the app is for

YatraPulse is intended to help people discover hotels, homestays, cafes, restaurants and bars in Nepal, and connect with those businesses directly. It combines a searchable map and place listings with a feed of business updates.

Its intended audiences are:

- **Tourists:** Find nearby places, practical amenities and local updates.
- **Locals:** Discover food, hospitality and events in an area.
- **Businesses:** Create or claim a listing and share updates with prospective customers.
- **Operator:** Import listings and review ownership claims and reports.

It is a **discovery and social-content app**, not a booking, payment or delivery platform. A WhatsApp or phone button connects a user to a business directly; it does not complete a reservation or transaction inside the app.

## 2. Current status at a glance

| Area | What is in the code | Current qualification |
|---|---|---|
| Nearby discovery | Search location, GPS, filters, list and map | Needs a working database and API; request errors can look like empty results. |
| Distance filter | 100 m, 250 m, 500 m, 1 km, 5 km, 15 km | Straight-line geographic distance, not walking or road distance. |
| Pagination | UI and API accept pagination arguments | **Broken:** SQL ignores them and always limits results to 50. |
| Place pages | Place information, contact links and recent posts | Depends on API and data; no end-to-end validation yet. |
| Posts and Live Pulse | Posting form and nearby-post feed | Ownership is not enforced by the API; no automatic expiration or real-time subscription. |
| Saved boards | Create boards, save a place, view boards | Board ownership authorization and privacy need fixes; offline support is partial. |
| Shared boards | Public-board API and page exist | No share button in the saved-board UI; boards default to public. |
| Business claims | Request form, pending record and approval endpoint | Approval is not safely restricted if the admin ID is missing; no admin interface. |
| Reports | Visitors can submit an issue | No report-review interface; public submissions need abuse controls. |
| Sign-in | Email/password and Google forms | Requires Supabase configuration, OAuth configuration and profile creation; not tested end-to-end. |
| Listing import | JSON batch importer | Must be adapted and tested against real data; reruns can overwrite claimed ownership. |

## 3. How a visitor discovers places

### 3.1 Discovery home page: `/`

The home page offers a feed and map. A visitor can browse without signing in, provided the backend and database are working.

**Choose a starting point:**

- The page initially uses **Lakeside, Pokhara** as its starting location.
- Preset locations also include **Thamel, Kathmandu; Jhamsikhel, Lalitpur; and Sauraha, Chitwan**.
- **Near Me** asks the browser for the device's location. Permission and browser support are required.
- A text search calls OpenStreetMap's **Nominatim** service and uses the first returned location.

**Choose a radius:**

- Within **100 metres**, **250 metres**, **500 metres**, **1 kilometre**, **5 kilometres**, or **15 kilometres**.
- The default is **5 km**.
- The calculation uses PostGIS geographic distance from the selected coordinates. It is not a route or a walking-time estimate. Device GPS accuracy and listing-coordinate accuracy affect short-distance results.

**Filter by type:**

- All, cafes, restaurants, hotels, homestays, and rooftop / bars.
- The database also accepts a `street_food` category and the business form offers it, but the discovery category selector does not currently provide a dedicated Street Food option.

**Filter by amenities:**

- Fast Wi-Fi, power backup, mountain view, veg / vegan, hot shower, and bag storage.
- Multiple selected tags are matched together: places must contain all selected tags.
- **Mismatch:** The business onboarding form offers fast Wi-Fi, power backup, mountain view, veg / vegan, live music and pet friendly, but not hot shower or bag storage. Those two discovery filters only work for records containing the corresponding tags from another source, such as an import.

**Browse results:**

- Place cards show available information such as name, category, location, approximate distance and tags, with relevant contact and directions links.
- The **Directions** link on place cards opens Google Maps using the place coordinates. YatraPulse does not calculate turn-by-turn directions.
- The map uses MapLibre GL with the OpenFreeMap map style. Clicking a place marker opens a small preview with a link to its place page.
- Users can switch the discovery interface's feed/map display modes. The code includes loading skeletons and an empty state with a reset-filters action.

**Limitations:** Geolocation denial has no useful error message. Location search uses an external service and its usage and privacy requirements must be reviewed. Some failed API requests are shown as an empty result rather than an actionable error. The map shows the places currently loaded by the feed rather than a separate comprehensive map search.

### 3.2 Pagination and loading more

The frontend requests 20 places and includes a **Load More Places** button when the API reports more results. The backend forwards `limit` and `offset` to the database function.

**However, this is not working correctly:** `get_nearby_places` declares `page_limit` and `page_offset` but currently uses `LIMIT 50` and no `OFFSET`. For example, it can return 50 rows when 20 were requested, and the API's `hasMore` check can incorrectly hide Load More. This requires a database-function fix and tests; deployments with an earlier function signature may also need an explicit migration.

### 3.3 Live Pulse

The **Live Pulse** tab requests recent posts from places near the chosen coordinates and radius. The backend first retrieves nearby place IDs, then fetches up to 30 posts in newest-first order.

This is a regular fetch, **not** a real-time subscription or an automatically refreshing feed. It only considers the nearby places returned by the current database function, which is capped at 50. Category and amenity selections are not passed to the Pulse endpoint. There is currently no 24-hour status expiry.

## 4. Place profile: `/places/[slug]`

A place profile can show:

- Name, category, price tier, city, neighbourhood and address.
- Description, amenity tags and cover image when available.
- WhatsApp and phone actions if those numbers are present.
- Up to 20 recent posts, including their type, text, event date and image URLs.
- A **Claim Business** form when the listing is marked unclaimed.
- A **Report or suggest an edit** form.
- A post-creation form.

WhatsApp links remove non-digit characters from the stored number. Correct international formatting still depends on the data entered.

**Important authorization issue:** The post form is displayed on every place page, and the backend currently checks that the author is signed in but **does not check that they own the place**. This must be fixed before treating posts as trustworthy business communications.

## 5. Accounts and authentication: `/login`

The UI supports:

- Email/password sign-up and sign-in through Supabase Auth.
- Google OAuth through Supabase Auth, if the provider and redirects are configured.
- A sign-up message asking users to check their email; actual confirmation behaviour depends on Supabase settings.

For protected API requests, the browser obtains a Supabase access token and sends it as `Authorization: Bearer <token>`. The backend uses Supabase `auth.getUser(token)` to identify the user.

**Missing:** A complete account-management experience such as sign-out, password reset and profile management. The schema also references `profiles` for owners, authors, boards and claims, but the supplied SQL contains no trigger or other automatic process to create a profile when a user signs up. Without a corresponding profile, foreign-key inserts can fail. Auth and all account-dependent flows require end-to-end testing.

## 6. Business onboarding: `/business/new`

The form allows an authenticated user to submit a new business with:

- Name, category, city and neighbourhood.
- Latitude and longitude, entered manually or populated using device GPS.
- Description, price tier, amenity tags, WhatsApp and phone.

The backend generates a slug, stores a geographic point, assigns the authenticated user as `owner_id` and creates a place record. The schema defaults `is_claimed` to false; the create endpoint does not override that default, so a newly created owner-associated listing may still appear unclaimed. This needs a clear ownership/verification policy and correction.

The form starts with Pokhara/Lakeside coordinates and location values. A business outside that area must change them; accidental default locations are possible. There is no map-pin placement tool, ownership verification for new listings, duplicate prevention workflow or robust field validation yet.

## 7. Business posts and images

The post form offers four types: **update, special, event and vibe**. It accepts a caption, an optional event date for events and an optional image. After successful submission the page requests a refresh.

The browser-side image helper attempts to compress an uploaded image to WebP, targeting about **0.15 MB** and a maximum dimension of 1,280 pixels, then uploads it to a Supabase Storage bucket called `media` and uses its public URL. The exact resulting size is not independently guaranteed by the application code. A bucket and appropriate secure upload/read policies must be configured and tested; neither bucket creation nor storage policies are defined in `schema.sql`.

**Not implemented:** 24-hour stories, expiry, post editing/deletion, comments, reactions, follower notifications and a verified-owner-only posting rule.

## 8. Saved Trip Boards

### 8.1 Saving and viewing

A signed-in visitor can use the **Save** button on a discovery card. The current implementation fetches the user's boards and saves to the **first returned board**, or attempts to create `My Nepal Favorites` if none exists. There is no board picker on the card. If not signed in, the visitor is sent to `/login`.

The `/saved` page lets a user create a named board and view their saved boards and linked places. It does not currently provide a full board-editing experience, removal of places, deletion, a privacy toggle or a share button. Saved-button state is held in the page's memory; it is not restored from the server when the page reloads.

### 8.2 Public boards

The code includes `/board/[id]` and a corresponding API endpoint for viewing a board whose `is_public` field is true. A public board page lists places and may show phone or WhatsApp actions.

**Privacy:** The database and API currently default new boards to **public**, including boards created from the UI. The interface does not clearly offer a privacy choice. The database policy for reading list items currently permits all list items, including items belonging to private lists. This needs to be fixed and tested before private boards can be considered private.

**Authorization:** The API that adds items to a board checks that a user is authenticated but does **not** verify that the board belongs to them. The backend uses a service-role database client, so its queries must enforce authorization themselves.

### 8.3 Offline behaviour

The saved page stores the latest successful board response in browser `localStorage` and tries to read it if an exception occurs. This is **not a complete offline mode**: there is no service worker or offline application shell, it is not guaranteed to work on HTTP errors or without a session, the cached API response does not include phone numbers or full addresses, and the cache is not separated by user account. It should not be relied on for travel or sensitive private information.

## 9. Claims and reports

### 9.1 Claiming an existing place

A signed-in user can request a claim for an unclaimed listing by providing a phone/WhatsApp number and choosing owner or manager. The backend records a `pending` claim request. Supplying a phone number **does not automatically verify it**; verification would need a human or a separate verification process.

An approval endpoint exists and attempts to mark the request approved and set the listing's owner, claimed and verified fields. There is no admin dashboard, queue viewer, rejection flow, notification system or implemented WhatsApp verification.

**Critical security warning:** The admin endpoint rejects non-admin users only when `ADMIN_USER_ID` is set. If it is unset, **any authenticated user can call it**. Additionally, the two database updates are not atomic, errors from the claim-status update are ignored, and the endpoint does not safely handle already-processed claims or competing claims. The earlier statement that admin access was fully protected was incorrect.

### 9.2 Reporting a place

A visitor can send one of these reasons with optional details:

- Wrong map location.
- Permanently closed.
- Wrong phone / WhatsApp.
- Duplicate or spam.

The API stores a report for review. Reports do not automatically modify place information. There is no report-review interface, and the form needs better network/error feedback and submission-abuse protection.

## 10. Data model

The SQL file defines:

| Table | Purpose |
|---|---|
| `profiles` | User profile linked to Supabase Auth; role is consumer or business. |
| `places` | Business/listing information, owner, geographic location, tags, contact and claim/verification state. |
| `posts` | Place updates, specials, events and vibe posts with captions and media URLs. |
| `saved_lists` | Named user boards, with a public/private flag. |
| `saved_list_items` | Links between boards and places. |
| `claim_requests` | Ownership claims with contact details and pending/approved/rejected status. |
| `place_reports` | User-submitted listing issues with open/resolved status. |

PostGIS provides geographic distance calculations; spatial and tag indexes are defined. Row-level security is enabled on these tables, but enabling RLS alone does not make the system secure. Some policies need correction, and the backend's service-role access bypasses RLS and therefore needs explicit authorization on every protected operation.

The schema is a setup script, not a complete set of tested migrations. `CREATE TABLE IF NOT EXISTS` does not add newly introduced columns to an already-existing table, and changing a function's argument signature may leave an older overload. Existing databases need a careful, tested migration.

## 11. Backend API reference

All paths below are defined in `backend/src/index.ts`. Protected endpoints expect a valid bearer token. “Protected” means authentication is checked; it does **not** mean all necessary authorization checks are currently present.

| Method and path | Access | Purpose and notes |
|---|---|---|
| `GET /health` | Public | Returns a simple status and timestamp; does not prove database connectivity. |
| `GET /api/places/nearby` | Public | Accepts `lat`, `lng`, `radius` in metres, optional `category`, comma-separated `tags`, `limit`, `offset`; returns places and `hasMore`. Pagination is currently broken in SQL. |
| `GET /api/posts/nearby` | Public | Uses coordinates and radius to return recent posts from nearby places; capped as described above. |
| `GET /api/places/:slug` | Public | Returns a place and up to 20 recent posts. |
| `POST /api/places` | Authenticated | Creates a listing; the authenticated ID is used as owner. |
| `POST /api/posts` | Authenticated | Creates a post; **missing check that author owns the place**. |
| `GET /api/lists` | Authenticated | Returns the current user's boards and selected place information. |
| `POST /api/lists` | Authenticated | Creates a board; defaults to public. |
| `POST /api/lists/:id/items` | Authenticated | Adds a place to a board; **missing board ownership check**. |
| `GET /api/boards/:id` | Public | Returns a board only when marked public. |
| `POST /api/places/:id/claim` | Authenticated | Submits or updates the user's pending claim for an unclaimed place. |
| `POST /api/places/:id/report` | Public | Submits a report. |
| `POST /api/admin/claims/:claimId/approve` | Authenticated | Intended admin approval; **fails open if `ADMIN_USER_ID` is unset** and needs transactional safeguards. |

**Correction about spam protection:** `express-rate-limit` is installed and imported, but the current backend file does **not** apply a limiter middleware. My earlier statement that API rate limiting was active was incorrect. Inputs, request sizes and error handling also need a systematic review.

## 12. Technology and external dependencies

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS and Lucide icons.
- **Map:** MapLibre GL and an externally hosted OpenFreeMap style/tiles.
- **Location lookup:** OpenStreetMap Nominatim.
- **Backend:** Separate Node.js / Express / TypeScript API.
- **Database:** Supabase PostgreSQL with PostGIS.
- **Authentication and image storage:** Supabase Auth and Storage.
- **Client-side compression:** `browser-image-compression`.

The architecture was selected with a low-cost/free-tier goal, but **$0/month cannot be guaranteed**: service limits, availability, traffic, usage policies and provider terms can change. External map/search services and Supabase need an operational and usage-policy review.

The browser code currently falls back to `http://localhost:4000` for the API. That points to the visitor's own device, not a remote server, when used in a hosted or sandbox preview; a proper browser-accessible API URL or same-origin proxy is required. The workspace preview currently lacks configured Supabase credentials and real data.

## 13. Importing place data

`backend/src/seed.ts` reads a JSON array, maps fields such as name, category, city, latitude and longitude, and upserts in batches of 200 based on slug. Imported records are marked unclaimed, with no owner.

**Do not run it blindly on live data:** fallback slugs depend on array position, and an upsert matching an existing slug writes `owner_id: null` and `is_claimed: false`, potentially undoing an existing claim. It also lacks comprehensive validation and logs batch failures while continuing. It needs stable source IDs, dry-run validation, safe conflict handling and testing with sample records before real import.

## 14. What has not been built

The following are ideas or gaps, not completed features:

- Walking-route distance or time, or configurable custom radius beyond the provided options.
- True working pagination, robust map result pagination and comprehensive Pulse coverage.
- 24-hour expiring stories, automatic post expiry or real-time push updates.
- A full offline/PWA experience and account-isolated offline storage.
- QR table-tent generation.
- Nepali-language interface and a translation framework.
- NPR price ranges or currency conversion; the code supports only budget/mid/luxury tiers.
- Board privacy controls, sharing UI and reliable saved-state synchronisation.
- Admin dashboards for claims and reports, automated verification, rejection and notifications.
- Place editing, duplicate resolution and a fully verified business-management workflow.
- Likes, comments, follows and user-generated social features.
- Booking, delivery, in-app payments or in-app turn-by-turn navigation.
- Actual seeding of the user's real listings and in-person business onboarding.

## 15. Recommended next steps, in priority order

1. **Secure authorization first:** Make admin access fail closed; check place ownership for posts and board ownership for changes; correct RLS for list items; review all service-role endpoints.
2. **Repair the core data flows:** Add a tested profile-creation mechanism, correct new-listing claim state, and fix the SQL pagination/migration and Live Pulse coverage.
3. **Protect data and privacy:** Default boards to private or provide an explicit privacy choice; isolate or remove offline cache; add input validation, working rate limits and safe report handling; prevent destructive seed reruns.
4. **Test against a real test Supabase project:** Exercise sign-up, listing creation, search, filters, posting, saving, public/private boards, claims, reports, storage permissions and failure states. Test as different users and unauthenticated visitors.
5. **Improve user experience:** Add clear errors, GPS permission feedback, board selection and sharing controls, empty/loading/offline states, accessible labels and responsive-device testing.
6. **Add growth features one at a time:** Expiring updates, QR materials, Nepali language, richer amenities and safe import/onboarding, based on the user's priorities.

## 16. Verification and scope of this document

This document was prepared by inspecting the workspace code. The frontend production build passed after the short-distance options were added, and the app preview served the home page. These checks **do not** establish that database operations, authentication, storage, security, pagination or complete user journeys work. No live Supabase end-to-end test was performed while preparing this document, and no application code was modified for it.
