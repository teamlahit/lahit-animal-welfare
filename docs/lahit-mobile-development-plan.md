# LAHIT Connect architecture and development plan

Build one Android-first app with volunteer and staff workspaces. The public website continues to take reports. The website, web admin, and mobile app use the same Next.js backend on Vercel and the same production MongoDB database. A rescue keeps one case ID from submission through closure.

**The first release is ready when an admin or co-admin can see an open report submitted on the website or app, any active volunteer can view it and post a progress update, and staff can close it. Cases are shared work; they are not assigned to individual volunteers.** Publishing, adoption, nearby rescue discovery, and offline submission have their own release phases.

## 1. System architecture

```mermaid
flowchart TB
    Public["Public website"] --> Web["Existing Next.js routes"]
    Staff["Web admin and volunteer portal"] --> Web
    App["Expo app on Android or iOS"] --> Mobile["Versioned mobile API on Vercel"]
    Web --> Server["Shared services and permission checks"]
    Mobile --> Server
    Server --> Mongo["Existing MongoDB"]
    Server --> Cloud["Cloudinary media access"]
    App -->|"Authorized upload"| Cloud
    Mongo -->|"Notification outbox"| Worker["Notification delivery worker"]
    Worker --> Expo["Expo Push"]
```

| Layer | Decision |
| --- | --- |
| Mobile | React Native, Expo, TypeScript, Expo Router, TanStack Query for server state, and Expo SecureStore for session secrets. Use native camera/gallery and location capabilities and the installed maps app for directions. |
| Backend | Use the existing Vercel project. Add `/api/mobile/v1/` handlers inside Next.js. The handlers authenticate and validate requests, then call shared server functions. Existing browser routes keep their URLs and call those same functions as each workflow moves over. |
| Data | Keep Mongoose and the existing collections. Extend rescue reports and add small collections for activity, sessions, uploads and notifications. Mobile communicates through HTTPS. |
| Repository | Keep the Next.js app at the repository root. Add `mobile/` with its own dependency lockfile and EAS configuration. Put shared server logic in `lib/services/` and the mobile boundary contract in `contracts/mobile-v1/`. Generate or validate mobile API types against the contract in CI. The mobile build uses the API contract, with server modules and Mongoose confined to Next.js. |
| Build and distribution | Vercel builds Next.js. EAS builds the phone binary. Deploy the backend before distributing a mobile build that needs its new capabilities. |

### What exists today

| Area | Verified in the checkout at `43e5a4e` | Required work |
| --- | --- | --- |
| Identity | NextAuth credentials use bcrypt and browser JWT sessions. There are admin, editor, and volunteer roles. The current staff guard accepts admins and editors. | Reuse users and passwords. Add revocable mobile sessions and shared permission checks for dispatch actions. |
| Volunteer onboarding | The site accepts applications. Admin approval creates or finds a volunteer account and sends a password setup link. The candidate portal has a rescue report view. | Reuse invite and reset links, make approval and resend safe to repeat, add volunteer access controls, and let active volunteers contribute to any open case. |
| Rescue intake | `RescueReport` holds contact details, free-text location, one image, and status. The web admin can update status and delete reports. | Use a shared open/closed workflow, record case activity, add optional GPS and compatible legacy reads, and protect writes from retries or stale edits. |
| Website content | `Rescue` holds public rescue stories. `Blog` holds posts and drafts. Listings, adoption inquiries, media, stats, and settings have separate routes. | Port these workflows in the parity phase using the existing models and publication rules. |
| Image handling | Cloudinary integration exists. Its direct-upload signing endpoint uses the staff guard. Rescue intake currently sends an encoded photo through Next.js. | Implement scoped private evidence uploads, maintain legacy image rendering, and confirm deployed Cloudinary permissions. |

Vercel plan, deployed commit, MongoDB topology and backup coverage, production mail, and Cloudinary account capabilities are unverified. Phase 0 confirms them using deployment settings and staging checks.

## 2. App navigation and access

| Workspace | Pilot navigation | Primary actions |
| --- | --- | --- |
| Volunteer | Open Cases, Chat, Report, Profile | Browse all open cases, choose which rescue to help with, post a note/photo update, submit a report, and see reports they submitted. No claim or assignment is required. |
| Admin and co-admin | Inbox, Chat, Report, Manage, Profile | Review all open cases, post updates, close cases, and manage volunteers or access according to capability. |
| Shared | Sign-in, case details, notifications | Open setup/reset in the browser, navigate from a notification to a case or chat, refresh, and sign out. Every write action is checked by the API. |

Chat is a common area for all active app users. The first REST-backed version has a team-wide channel and a staff-only coordination channel; the app polls for new messages. Case conversations and WebSockets can follow. Keep the database/API as the source of truth, and block reporter phone numbers and email addresses from chat messages.

Give each case detail a clear primary action: volunteers can add a field update while a case is open; staff can close it. The report form asks for animal type, what happened, landmark or optional GPS pin, contact information, and optional evidence. Show the update timeline, when the case was last updated, and whether a submission or upload is pending. Allow manual location entry and photo selection when location or camera permission is denied. Keep unfinished inputs available after a network error during the current session.

### Authorization matrix

| Action | Admin | Co-admin (`editor`) | Volunteer |
| --- | --- | --- | --- |
| View open cases | Yes | Staff inbox access | All open cases |
| Close an open case | Yes | With `cases:dispatch` | No |
| See reporter phone and precise coordinates | Yes | With `cases:dispatch` | Active volunteers may see the reporter’s phone and location while the case is open so they can coordinate help. Hide reporter contact details from volunteers after closure. |
| Post progress notes or attach evidence to an open case | Yes | With `cases:dispatch` | Any active volunteer; record the author in activity. |
| Approve, invite, or deactivate volunteers | Yes | With `volunteers:manage` | No. |
| Draft and publish public content | Parity phase | Follow current content permissions and separately gate publish if LAHIT requests it. | No. |

Enforce access in server queries and field projection on both clients. A deep link or case ID never grants access. Active volunteers may read open cases and add progress; they cannot close cases. Closed cases are read-only to volunteers. Co-admin permissions are capability-based and checked by the server, not inferred from hidden buttons. A reporter sees their own submission and a safe status summary. A previously issued signed media URL expires within its configured lifetime.

### Authentication and onboarding

1. Extract the existing bcrypt credential check. Preserve browser sessions. Mobile login uses the same accounts and applies a pilot allowlist before general rollout.
2. Issue a short-lived access token tied to a mobile session and rotate a hashed refresh token on each successful refresh. Set initial targets of 10 minutes for access and 30 days absolute for the session. Keep the access token in memory and the refresh token in SecureStore. Serialize refresh calls on-device. If the refresh response is lost or a token is reused, revoke the affected session where applicable and ask the user to sign in again.
3. Read active status, role, and session revocation on protected requests. Revoke mobile sessions on password reset and deactivation. Let admins revoke an individual device. Share active-user checks with protected browser routes as they adopt the service layer.
4. Retain the application, approval, and email setup flow. Make account creation and approvals idempotent. Track approval and invite delivery separately so a mail failure can be retried without creating accounts or silently undoing approval. Browser reset links use the current environment. Mobile sign-in follows the existing setup step.
5. Use generic login failure responses, server-side rate limits, and per-device logout. Clear private query data, media links, and local drafts on logout or account switch.

## 3. Rescue domain and data

The pilot workflow is intentionally simple: a report is open until an admin or authorized co-admin closes it. Any active volunteer can choose to help and add updates; no assignment, exclusive claim, offer, or acceptance is needed. Preserve legacy status values when reading existing cases, but do not require volunteers to transition among them.

| Action | Allowed transition and effect |
| --- | --- |
| Create report | Create an open case. Use the same service for public web, candidate web, and mobile submissions. Authenticated ownership comes from the account ID. |
| Help with a case | Any active volunteer can open an open case and add a progress note, photo, or milestone. Record the actor and timestamp; multiple volunteers may contribute. |
| Close case | Admin or co-admin with `cases:dispatch` closes the case and records who closed it and when. Volunteers cannot close cases. |
| Link duplicate (optional staff tool) | If retained for the pilot, staff links a duplicate to a canonical case with a reason. This does not assign or restrict the canonical case. |
| Remove from inbox | Use reversible archive for mobile cleanup. Review the current web delete action and permission rules before rollout. Keep intentional hard deletion a separately authorized data-management operation. |

| Collection | Proposed fields and indexes |
| --- | --- |
| `RescueReport` (existing) | Add `source`, optional `submittedByUserId`, optional GeoJSON point, `duplicateOf`, optional archive date, and revision number. Do not add an exclusive volunteer assignment. Add indexes for status/date and owner/date, plus a geospatial index when nearby cases ship. |
| `CaseActivity` | Case ID, actor ID, event type, server timestamp, optional reason or note and attachment IDs. Index by case, timestamp, and ID. |
| `User`, `Volunteer` (existing) | Add account activation/deactivation controls and link an approved volunteer application to its user ID. Keep existing role values. |
| `MobileSession`, `DeviceRegistration` | User ID, session or installation ID, token hash or push token, last-seen, expiry and revocation fields. Unique installation mapping and indexed expiry. Device tokens are server-only. |
| `CaseUpload` | Owner, intended case or draft submission ID, provider asset ID, upload state, type, size, and expiry. Link to a case after successful verification. |
| `IdempotencyRecord`, `NotificationOutbox` | Unique keys by actor and operation, or event and recipient. Store request fingerprint and resulting record ID for retries. Track delivery attempts, next retry time, and provider receipt. Use eventual expiry for short-lived records. |

Store a revision with every case write and check the expected revision before a mutation. Write the case, activity, and any notification intent in one MongoDB transaction. Exercise transactions against staging topology before building write features. If the active deployment only supports single-document writes, decide in Phase 0 between enabling a transaction-capable deployment or embedding the case and event write together. Apply indexes ahead of enabling mobile traffic. Treat missing legacy revisions as zero during migration. Migrate the candidate web portal to the same ownership query before the pilot. Leave ambiguous legacy ownership with staff, since a public form accepts a reporter email supplied by the submitter. Keep the original report available in the staff inbox and let staff link it to a verified account where appropriate.

## 4. API contract

The production base is `https://lahitanimalwelfaregroup.com/api/mobile/v1/`. Use JSON with UTC ISO timestamps and string IDs. Render in the device’s locale. Return explicit staff, volunteer, and reporter shapes with `allowedActions`. Paginate by an opaque cursor using a date and ID tie-breaker. Start with 25 items per page and an upper limit of 100. Allow additive changes in v1.

| Method and route | Inputs and result |
| --- | --- |
| `POST auth/login`, `POST auth/refresh`, `POST auth/logout`, `GET me` | Credentials or refresh token for session operations. Return token metadata and roles/capabilities. |
| `GET reports` | Requests the open-case inbox or the signed-in volunteer’s submitted reports. Supports status and page cursor. No assignment view. |
| `POST reports` | Animal type, description, landmark, optional coordinates and verified asset IDs. Requires an idempotency key. Returns the created open case and revision. |
| `GET reports/{id}`, `GET reports/{id}/activity` | Scoped detail and paginated activity. Active volunteers can read open cases. |
| `POST reports/{id}/actions` | Staff-only close (and optional duplicate link), with expected revision and any required reason. Returns the revised case. |
| `POST reports/{id}/updates` | Any active volunteer or authorized staff can post to an open case. Include expected revision, note or milestone, and verified asset IDs; require an idempotency key. |
| `GET volunteers`, `POST volunteers/{id}/actions` | List applications or volunteer records and approve, resend invite, deactivate, or restore according to capability. No assignee lookup is required. |
| `GET chat/threads`, `GET chat/threads/{id}/messages`, `POST chat/threads/{id}/messages` | Team channel for active app users and staff-only channel for admins/editors. Messages persist over HTTPS, retry keys are idempotent, and reporter email/phone are rejected. Case chat and WebSockets remain future work. |
| `POST uploads/sign`, `POST uploads/complete` | Reserve a scoped upload and verify the resulting asset. A successful completion returns a server-owned asset ID. |
| `PUT devices/{installationId}`, `DELETE devices/{installationId}`, `GET notifications`, `PATCH notifications/{id}` | Register or remove the signed-in device and retrieve or mark read the user’s notification records. |

Use `401` for expired or invalid credentials, `403` for a disallowed action, `404` for an inaccessible case, `409` for stale revisions or reuse of an idempotency key with different input, `422` for field errors, and `429` with retry guidance. Return a stable error code, user-safe message, field errors where relevant, and request ID. A retry of the same known request returns its original result. During a stale update, reload the case and retain unsent notes for review. Set private responses to `no-store`.

### Photos, notifications, and poor connectivity

- **Photos.** Compress to a pilot target of 1–2 MB per image, enforce server limits, and strip location metadata where possible. Use direct signed Cloudinary uploads with a unique asset ID and allowed purpose. Store rescue evidence under authenticated delivery. Verify the provider asset on completion and issue short-lived delivery URLs only after case access checks. Make upload completion repeatable and clean up orphan assets. Keep existing intake photo compatibility while verifying how older assets are delivered. Publish a separately approved copy when a story uses rescue evidence.
- **Notifications.** Persist new open cases, case updates, and staff closures in the outbox. Dispatch after commit and use a retry worker for pending items. Confirm Vercel plan limits and choose a scheduler or managed queue that meets the retry interval needed for the pilot. Store tickets and check receipts, retry transient failures with backoff, and retire devices that the provider reports as unregistered. Send generic push text with a notification identifier. The app reloads the case under its current permissions.
- **Connectivity.** In the pilot, preserve in-progress input in memory, show pending and failed states, and retry uploads and report posts with the same identifiers. Refresh on foreground and after writes. In the offline phase, add an authenticated per-user queue for new reports and evidence, persist it with appropriate local data protection, and replay on reconnect. Clear local pending data on account switch or logout.

## 5. Build phases and acceptance

Estimates are for one developer focused on the build. The Android pilot total is **15–22 developer days**, excluding stakeholder feedback and availability. Later phases are additive and estimated separately.

| Phase | Estimate | Work and deliverables | Exit gate |
| --- | --- | --- | --- |
| **0. Prove infrastructure** | 2–3 days | Record the deployed Vercel commit and plan, MongoDB topology, Cloudinary private media support, backup/restore, and mail setup. Create an isolated staging deployment and seed one admin, two volunteers, and public/legacy reports. Confirm editor permissions, signing ownership, and supported Android versions. | A physical Android device reaches staging HTTPS. A staging write, upload, and test invite succeed, and the environment uses its own database and credentials. |
| **1. Identity and app shell** | 3–4 days | Set up Expo and EAS, API contract, auth/session service, role routing, common screens, and loading/error states. Implement admin inbox and volunteer case reads. Retain working website login and recovery. | Both roles sign in with seeded accounts. Login, refresh, logout, revocation, invite/reset links, and unauthorized data checks pass. A signed Android development build loads real staging data. |
| **2. Shared rescue workflow** | 6–9 days | **2A** Add case services, revision checks, and activity. Migrate web close actions. **2B** Add the shared open-case list and volunteer progress updates. **2C** Add GPS/landmark reporting, private attachments, duplicate linking if retained, and volunteer approvals. | Submit a website case, view and update it as a volunteer, then close it as staff from either surface. Repeat with an app-submitted case. Check retries, simultaneous updates, data permissions, and legacy web intake. |
| **3. Android pilot** | 4–6 days | Add notification inbox, push registration and retries, audit and service metrics. Add REST-first team and case chat with polling while open; defer WebSockets. Run device, deployment and rollback QA. Distribute a signed EAS APK to 1–2 admins and 3–5 volunteers, then triage issues from real workflows. | Rescues complete end to end on multiple phones. Chat history persists and thread access matches role/case permissions. No unresolved data-loss, authorization, or blocker issues. Admins can complete the same work from the web during a pause. |
| **4. Admin parity** | 5–9 additional days | Add adoption inquiry status and listing edits, separate story and blog draft/publish flows, media picker, stats, and approved profile/settings actions. Share existing publication checks and public cache refresh. | Mobile publication and adoption changes appear on the existing website as expected. Drafts stay private and web/mobile updates show the same record. |
| **5. Field expansion** | 6–10 additional days | Add availability, nearby previews, volunteer participation signals if needed, announcements and events/feeding drives. Add durable offline report drafts and an upload queue last, with restart and reconnect tests. | Nearby volunteers see coarse previews. Offline drafts survive restarts, upload once, and show clear progress. Staff can reconcile updates from the web. |
| **6. iOS and broader release** | 3–5 additional days for packaging and QA | Confirm LAHIT-owned release accounts, check iOS permissions and push, run the core flows on an iPhone, distribute through TestFlight, and prepare the release track. | iPhone completes the core rescue flow against staging. Signing, support ownership and store material are ready. Store review time is separate. |

### Phase 2 implementation plan

Phase 2 changes case data and adds writes to the app and website. Work only against the isolated mobile staging database until the final acceptance gate. Keep existing website intake and staff access working throughout the rollout. Keep the current Phase 1 UI edits intact while making these changes.

Do the tasks in order. Each task is complete only when its deliverable and exit check are satisfied.

| ID | Task | Deliverable and exit check | Depends on |
| --- | --- | --- | --- |
| P2-00 | Confirm staging safety and baseline | Record the app/API branch and deployment, confirm staging uses its own database and media scope, identify the current report model and web inbox actions, and preserve the existing Phase 1 working-tree edits. No production record is used for implementation or QA. | Phase 1 staging |
| P2-01 | Lock the workflow and API contract | Specify open/closed display states, staff close actions, volunteer update rules, activity events, idempotency, role permissions, and stable API errors. Update `contracts/mobile-v1/openapi.yaml`; keep legacy statuses readable. No assignment or accept/decline transitions. | P2-00 |
| P2-02 | Add compatible case and activity data | Extend rescue reports additively with revision, optional duplicate link, and optional coordinates. Add indexed case activity records. Treat old reports with no revision as revision zero; do not delete or rewrite legacy reports. | P2-01 |
| P2-03 | Build shared case services | Implement one server-side service for report creation, volunteer/staff progress updates, staff closure, and any retained duplicate link. Check role, case state, and expected revision; record each successful mutation in activity. Keep browser and mobile sessions intact. | P2-02 |
| P2-04 | Make writes safe to retry and conflict-aware | Add idempotency for report submission and progress updates. Make revision conflicts return `409` with the current safe case version; ensure a repeated request cannot create a second report or activity entry. | P2-03 |
| P2-05 | Add scoped mobile write APIs | Implement and document report actions, updates, activity, report creation, and volunteer-application routes. Active volunteers can read open cases, see reporter contact details while those cases are open, and post updates; volunteers can only view their own submitted-report history. Hide reporter contact details from volunteers after closure. | P2-03, P2-04 |
| P2-06 | Migrate web inbox actions | Route existing web status changes through the shared service. Show the open/closed state and activity timeline. Existing report intake, staff access, and legacy statuses continue to work. | P2-03 |
| P2-07 | Add shared open-case volunteer access | Let active volunteers browse open cases without claiming or accepting them. Enforce open-case scope and staff-only closure on the server. | P2-05, P2-06 |
| P2-08 | Add progress notes and milestones | Let any active volunteer or authorized staff member add a note, photo, or operational milestone to an open case. Show author and timestamp; retain unsent text when a request fails or conflicts. | P2-05, P2-07 |
| P2-09 | Add staff close actions in the app | Let admins and co-admins with `cases:dispatch` close an open case from detail. Show the closure in the activity timeline and verify the same state in the web inbox. | P2-05, P2-06 |
| P2-10 | Add mobile rescue reporting | Build the report form for animal type, description, landmark, contact details, and optional location. Manual landmark entry remains available when location permission is denied. A submitted report appears once in the web inbox with the same case ID. | P2-05 |
| P2-11 | Add private photo evidence uploads | Implement signed, purpose-scoped Cloudinary uploads for report evidence and case updates, then verify completion server-side before attaching assets. Enforce file limits, show upload progress/failure, and preserve existing legacy image display. | P2-00, P2-05, P2-08, P2-10 |
| P2-12 | Add duplicate linking and volunteer administration | Allow staff to link a duplicate to a canonical case with a reason while preserving the original record. Add eligible-volunteer/application listing and safe approve, resend-invite, deactivate, and restore actions; mail failure must be retryable without duplicate accounts. | P2-03, P2-05, P2-06 |
| P2-13 | Run staging end-to-end and regression gate | Complete both directions: website report → volunteer opens and updates on phone → staff closes on web; and phone report → volunteer update → staff closes in app. Check duplicate links if retained, private fields, stale/concurrent updates, retry behavior, invite failure/retry, and legacy reports. | P2-07–P2-12 |

#### Implementation checkpoint — 6 December 2026

The Phase 2 implementation is in the local `mobile-staging-pending-publish` checkout and has not been deployed. The case data model, shared workflow service, retry/conflict handling, scoped mobile report/action/activity APIs, report form, duplicate linking, volunteer management, private evidence upload flow, and one-tap GPS capture are implemented locally. The mobile project now depends on `expo-image-picker` and `expo-location`. The API contract documents the upload routes, access scope, and idempotent writes.

**Workflow correction — 7 December 2026:** LAHIT confirmed that cases are not assigned. Volunteers choose from open cases and can add progress updates; admins or authorized co-admins close cases. The assignment, offer, accept/decline, and assigned-case work described in the 6 December checkpoint is a prototype assumption that conflicts with this workflow. Replace it before release and do not use assignment-based flows as acceptance criteria.

#### Implementation checkpoint — 7 December 2026

The local app and API now use shared open cases: active volunteers can browse and update any open case, see the reporter phone while it is open, and lose access to that contact after closure. Admins and co-admins with `cases:dispatch` can close it; the mobile UI no longer shows assignment or accept/decline actions. The app has a REST-polled team chat and a staff-only channel, with API checks blocking phone numbers and email addresses in chat. A staging-only E2E script covers the mobile report/update/close lifecycle, role restrictions, contact visibility, and chat permissions.

Mobile TypeScript, targeted ESLint, and E2E script syntax checks pass locally. The E2E script has not passed yet: this workspace cannot resolve the staging MongoDB host, there is no local MongoDB service, and the staging hostname is also unreachable from this executor. Do not ask LAHIT to test this build until the staging E2E and the web-inbox regression both pass. Cloudinary upload acceptance and a deployed-backend check also remain open.

After the photo/GPS addition, mobile TypeScript, Android bundle export, targeted ESLint, OpenAPI YAML parse, `git diff --check`, and the full Next.js production build using Webpack all pass. Turbopack could not run in this executor because its CSS worker attempted to bind a port; the Webpack build completed successfully. The build also includes the earlier fix for CommonJS default-export interop in the existing NextAuth provider and route imports. The staging API hostname could not be resolved from this executor, so no staging end-to-end result has been recorded.

P2-11 is implemented locally but is not operational until the isolated staging Vercel project has a dedicated Cloudinary scope configured. The server requires `LAHIT_MOBILE_STAGING=1`, `LAHIT_MOBILE_UPLOADS_ENABLED=1`, `LAHIT_MOBILE_CLOUDINARY_CLOUD_NAME`, `LAHIT_MOBILE_CLOUDINARY_API_KEY`, and `LAHIT_MOBILE_CLOUDINARY_API_SECRET`. Keep uploads disabled until these values point to a separate staging media scope; never reuse production credentials. The report form still allows manual landmark and coordinate entry if location permission is denied. Keep P2-11 acceptance and the final P2-13 staging gate open; do not treat Phase 2 as complete or ready for deployment.

#### Build order and release gate

The critical path is **P2-00 → P2-01 → P2-02 → P2-03 → P2-05**, then the web and mobile flows can proceed against the same service. Complete P2-13 on synthetic staging data before enabling mobile writes for anyone beyond the test accounts. Do not ship a mobile build that depends on a write route before its compatible backend deployment is available.

Phase 2 is done only when both end-to-end directions pass, the web inbox still handles old reports, role-based field restrictions hold, and repeated or conflicting requests do not create duplicate work or lose a volunteer’s unsent note. Push notifications, durable offline queues, publishing/content management, adoption, and nearby discovery remain in later phases.

### First implementation milestone

Create an Android development build with mobile login and a live case screen. Use a seeded open report from the staged website, open and update it as a volunteer, and close it as staff. Verify the same case ID and activity on both the phone and web inbox. This exercises the real authentication, API, database, and update flow before building the rest of the screens.

## 6. Verification, rollout, and operations

| Environment | Services and data | Who uses it |
| --- | --- | --- |
| Local | Local Next.js and a development database. Expo served from the laptop. Use a LAN address for eligible development requests. | Developer. |
| Staging | Stable HTTPS Vercel deployment, separate MongoDB database and user, separate media scope, test mail recipients, and staging signing secrets. Configure the device to use the staging URL with application-level access controls. Use a dedicated staging deployment when standard preview protection interferes with native clients. | Developer and named QA testers using synthetic records. |
| Production | Existing Vercel project and MongoDB, production Cloudinary and mail, and production app credentials. Start with a server-controlled allowlist. | Approved LAHIT staff and volunteers. |

Use **Expo Go** for early UI previews on the Realme. Use an **EAS Android development build** for production-like auth, camera/location, and remote push. Release the pilot as a signed APK through EAS internal distribution. Android Studio is optional for emulator testing or local Android builds.

**CI and QA.** Run existing Next.js lint and build, mobile type checking and lint, and API contract checks. Add targeted integration checks for role and case scope, invite failure/retry, concurrent volunteer updates, close permissions, duplicate linking if retained, and idempotent submission. Exercise public report and admin website regressions with seeded old records. On Android test denied permissions, slow upload, app restart, session expiry, and push from the background or terminated state.

**Deployment order.** Verify backups first. Deploy additive indexes and schema support, then compatible web routes and the API, then the staging and production APKs. Run a staging rehearsal before production. Keep version compatibility for installed apps. To pause the pilot, disable new mobile sign-ins or writes through a server flag while retaining audit data and web dispatch. Leave additive fields readable during rollback and coordinate any database recovery separately.

**Operating the pilot.** Use request IDs and redacted logs. Track API errors, oldest notification waiting for delivery, failed uploads, and report-to-closure time. Review a sample of volunteer updates and case closures with LAHIT after the first week of use. Agree on retention for contact data and evidence before onboarding, and keep account signing, Vercel, database, and Cloudinary access with the designated project owners. Confirm any plan upgrades for backups, push retries, and build quotas in Phase 0.

## References

- [Shared LAHIT app discussion](https://chatgpt.com/share/6b1472f3-f9dc-83e8-9953-5dc50b49a654)
- [Expo Android development on a physical device](https://docs.expo.dev/get-started/set-up-your-environment/?device=physical&mode=development-build&platform=android)
- [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [Expo push notification delivery and receipts](https://docs.expo.dev/push-notifications/sending-notifications/)
- [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Vercel environments](https://vercel.com/docs/deployments/environments)
- [Vercel scheduled job limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
- [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)
- [Cloudinary media access controls](https://cloudinary.com/documentation/control_access_to_media)
