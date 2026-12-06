# LAHIT Connect architecture and development plan

Build one Android-first app with volunteer and admin workspaces. The public website continues to take reports. The website, web admin, and mobile app use the same Next.js backend on Vercel and the same production MongoDB database. A rescue keeps one case ID from submission through resolution.

**The first release is ready when an admin can assign a report submitted on the website, a volunteer can accept it and send an update from an Android phone, and either admin surface can resolve it.** Publishing, adoption, nearby rescue discovery, and offline submission have their own release phases.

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
| Volunteer onboarding | The site accepts applications. Admin approval creates or finds a volunteer account and sends a password setup link. The candidate portal has a rescue report view. | Reuse invite and reset links, make approval and resend safe to repeat, add assigned work and account deactivation. |
| Rescue intake | `RescueReport` holds contact details, free-text location, one image, and status. The web admin can update status and delete reports. | Add assignment, history, duplicate linkage, optional GPS, compatible legacy reads, and conflict protection on both surfaces. |
| Website content | `Rescue` holds public rescue stories. `Blog` holds posts and drafts. Listings, adoption inquiries, media, stats, and settings have separate routes. | Port these workflows in the parity phase using the existing models and publication rules. |
| Image handling | Cloudinary integration exists. Its direct-upload signing endpoint uses the staff guard. Rescue intake currently sends an encoded photo through Next.js. | Implement scoped private evidence uploads, maintain legacy image rendering, and confirm deployed Cloudinary permissions. |

Vercel plan, deployed commit, MongoDB topology and backup coverage, production mail, and Cloudinary account capabilities are unverified. Phase 0 confirms them using deployment settings and staging checks.

## 2. App navigation and access

| Workspace | Pilot navigation | Primary actions |
| --- | --- | --- |
| Volunteer | Home, My Cases, Report, Profile | See offered and accepted assignments, accept or decline, open directions, post a note/photo, submit a report, check report history. |
| Admin | Overview, Rescue Inbox, Volunteers, Profile | Find unassigned or new cases, triage and assign, reassign, add notes, link duplicates, close cases, approve volunteers, resend invitations. |
| Shared | Sign-in, notification inbox, case details | Open setup/reset in the browser, navigate from push to a case, refresh, and sign out. The detail screen shows actions granted by the API. |

Give each case detail a single primary action based on the current state. The report form asks for animal type, what happened, landmark or optional GPS pin, contact information, and optional evidence. Show who has the case, when it was updated, and whether a submission or upload is pending. Allow manual location entry and photo selection when location or camera permission is denied. Keep unfinished inputs available after a network error during the current session.

### Authorization matrix

| Action | Admin | Editor, proposed pilot default | Volunteer |
| --- | --- | --- | --- |
| Open rescue inbox and triage | Yes | Existing web access. Mobile dispatch requires an explicit capability. | Own reports and active assignments only. |
| Assign, reassign, resolve, dismiss, link duplicates | Yes | Mobile access with dispatch capability. Preserve existing lawful web access during compatibility rollout. | Accept or decline an offer made to that account. Admin closes the case. |
| See reporter phone and precise coordinates | Yes | With dispatch capability on mobile. | While assigned and accepted, when needed to act. |
| Write treatment notes or attach evidence | Yes | With dispatch capability on mobile. | Accepted active assignments only. |
| Approve, invite, or deactivate volunteers | Yes | Preserve existing web access during compatibility rollout. Mobile access requires volunteer-management capability. | No. |
| Draft and publish public content | Parity phase | Follow current content permissions and separately gate publish if LAHIT requests it. | No. |

Enforce resource access in server queries and field projection on both clients. A deep link or case ID never grants access. Volunteers who decline, are reassigned, or lose access get a limited historical summary with contact, precise location, and evidence removed. A reporter sees their own submission and a safe status summary. Notes and evidence from other workers stay staff/assignee-scoped. A previously issued signed media URL expires within its configured lifetime.

### Authentication and onboarding

1. Extract the existing bcrypt credential check. Preserve browser sessions. Mobile login uses the same accounts and applies a pilot allowlist before general rollout.
2. Issue a short-lived access token tied to a mobile session and rotate a hashed refresh token on each successful refresh. Set initial targets of 10 minutes for access and 30 days absolute for the session. Keep the access token in memory and the refresh token in SecureStore. Serialize refresh calls on-device. If the refresh response is lost or a token is reused, revoke the affected session where applicable and ask the user to sign in again.
3. Read active status, role, and session revocation on protected requests. Revoke mobile sessions on password reset and deactivation. Let admins revoke an individual device. Share active-user checks with protected browser routes as they adopt the service layer.
4. Retain the application, approval, and email setup flow. Make account creation and approvals idempotent. Track approval and invite delivery separately so a mail failure can be retried without creating accounts or silently undoing approval. Browser reset links use the current environment. Mobile sign-in follows the existing setup step.
5. Use generic login failure responses, server-side rate limits, and per-device logout. Clear private query data, media links, and local drafts on logout or account switch.

## 3. Rescue domain and data

Case status and dispatch status answer separate questions. Existing case values stay readable. Assigning a new case moves it to reviewing. Accepting an assignment updates dispatch status and leaves the case in reviewing until an admin closes it.

| Action | Allowed transition and effect |
| --- | --- |
| Create report | Create a `new` case. Use the same service for public web, candidate web, and mobile submissions. Authenticated ownership comes from the account ID. |
| Review or assign | `new` to `reviewing`. Assign one eligible volunteer and create a fresh assignment ID with `offered` status. Reassigning ends the previous offer or assignment. |
| Respond to offer | Only the offered volunteer can accept or decline the current assignment ID. A decline returns the case to the unassigned queue and preserves the response in activity. |
| Record progress | Accepted volunteer or staff adds a note, photo, or progress milestone such as on scene or in care. Keep operational milestones in activity. |
| Resolve or dismiss | Staff closes a new, reviewing, or legacy dispatched case as permitted by the existing state rules. End any active assignment and record the closure. Direct resolution remains supported. |
| Link duplicate | Staff supplies a canonical case and a reason. Preserve the duplicate record, end any current assignment, and prevent self-links or chains. Keep historical duplicate records without a canonical link readable. |
| Remove from inbox | Use reversible archive for mobile cleanup. Review the current web delete action and permission rules before rollout. Keep intentional hard deletion a separately authorized data-management operation. |

| Collection | Proposed fields and indexes |
| --- | --- |
| `RescueReport` (existing) | Add `source`, optional `submittedByUserId`, optional GeoJSON point, current `assignment` with ID and volunteer user ID, `duplicateOf`, optional archive date, and revision number. Add compound indexes for status/date, assignee/state/date, and owner/date. Add a geospatial index when nearby cases ship. |
| `CaseActivity` | Case ID, actor ID, event type, server timestamp, optional reason or note and attachment IDs. Index by case, timestamp, and ID. |
| `User`, `Volunteer` (existing) | Add account activation/deactivation controls and link an approved volunteer application to its user ID. Keep existing role values. |
| `MobileSession`, `DeviceRegistration` | User ID, session or installation ID, token hash or push token, last-seen, expiry and revocation fields. Unique installation mapping and indexed expiry. Device tokens are server-only. |
| `CaseUpload` | Owner, intended case or draft submission ID, provider asset ID, upload state, type, size, and expiry. Link to a case after successful verification. |
| `IdempotencyRecord`, `NotificationOutbox` | Unique keys by actor and operation, or event and recipient. Store request fingerprint and resulting record ID for retries. Track delivery attempts, next retry time, and provider receipt. Use eventual expiry for short-lived records. |

Store a revision with every case write. Check expected revision and active assignment ID before a mutation. Write the case, activity, and any notification intent in one MongoDB transaction. Exercise transactions against staging topology before building write features. If the active deployment only supports single-document writes, decide in Phase 0 between enabling a transaction-capable deployment or embedding the case and event write together. Apply indexes ahead of enabling mobile traffic. Treat missing legacy revisions as zero during migration. Migrate the candidate web portal to the same ownership query before the pilot. Leave ambiguous legacy ownership with staff, since a public form accepts a reporter email supplied by the submitter. Keep the original report available in the staff inbox and let staff link it to a verified account where appropriate.

## 4. API contract

The production base is `https://lahitanimalwelfaregroup.com/api/mobile/v1/`. Use JSON with UTC ISO timestamps and string IDs. Render in the device’s locale. Return explicit staff, assignee, and reporter shapes with `allowedActions`. Paginate by an opaque cursor using a date and ID tie-breaker. Start with 25 items per page and an upper limit of 100. Allow additive changes in v1.

| Method and route | Inputs and result |
| --- | --- |
| `POST auth/login`, `POST auth/refresh`, `POST auth/logout`, `GET me` | Credentials or refresh token for session operations. Return token metadata and roles/capabilities. |
| `GET reports` | Requests a scoped inbox, assignments, or submissions view. Supports status, page cursor, and staff date filters. |
| `POST reports` | Animal type, description, landmark, optional coordinates and verified asset IDs. Requires an idempotency key. Returns the created case and revision. |
| `GET reports/{id}`, `GET reports/{id}/activity` | Scoped detail and paginated activity. |
| `POST reports/{id}/actions` | Action, expected revision, and relevant fields such as volunteer ID, assignment ID, canonical case ID or reason. Returns the revised case. |
| `POST reports/{id}/updates` | Expected revision, note or progress milestone, and verified asset IDs. Requires an idempotency key. |
| `GET volunteers`, `POST volunteers/{id}/actions` | List eligible assignees or applications. Approve, resend invite, deactivate and restore according to capability. |
| `POST uploads/sign`, `POST uploads/complete` | Reserve a scoped upload and verify the resulting asset. A successful completion returns a server-owned asset ID. |
| `PUT devices/{installationId}`, `DELETE devices/{installationId}`, `GET notifications`, `PATCH notifications/{id}` | Register or remove the signed-in device and retrieve or mark read the user’s notification records. |

Use `401` for expired or invalid credentials, `403` for a disallowed action, `404` for an inaccessible case, `409` for stale revisions or reuse of an idempotency key with different input, `422` for field errors, and `429` with retry guidance. Return a stable error code, user-safe message, field errors where relevant, and request ID. A retry of the same known request returns its original result. During a stale update, reload the case and retain unsent notes for review. Set private responses to `no-store`.

### Photos, notifications, and poor connectivity

- **Photos.** Compress to a pilot target of 1–2 MB per image, enforce server limits, and strip location metadata where possible. Use direct signed Cloudinary uploads with a unique asset ID and allowed purpose. Store rescue evidence under authenticated delivery. Verify the provider asset on completion and issue short-lived delivery URLs only after case access checks. Make upload completion repeatable and clean up orphan assets. Keep existing intake photo compatibility while verifying how older assets are delivered. Publish a separately approved copy when a story uses rescue evidence.
- **Notifications.** Persist assignment, reassign, and selected status events in the outbox. Dispatch after commit and use a retry worker for pending items. Confirm Vercel plan limits and choose a scheduler or managed queue that meets the retry interval needed for the pilot. Store tickets and check receipts, retry transient failures with backoff, and retire devices that the provider reports as unregistered. Send generic push text with a notification identifier. The app reloads the case under its current permissions. In-app assignment visibility works even when push is disabled.
- **Connectivity.** In the pilot, preserve in-progress input in memory, show pending and failed states, and retry uploads and report posts with the same identifiers. Refresh on foreground and after writes. In the offline phase, add an authenticated per-user queue for new reports and evidence, persist it with appropriate local data protection, and replay on reconnect. Keep assignment transitions online so responders work from current ownership. Clear local pending data on account switch or logout.

## 5. Build phases and acceptance

Estimates are for one developer focused on the build. The Android pilot total is **15–22 developer days**, excluding stakeholder feedback and availability. Later phases are additive and estimated separately.

| Phase | Estimate | Work and deliverables | Exit gate |
| --- | --- | --- | --- |
| **0. Prove infrastructure** | 2–3 days | Record the deployed Vercel commit and plan, MongoDB topology, Cloudinary private media support, backup/restore, and mail setup. Create an isolated staging deployment and seed one admin, two volunteers, and public/legacy reports. Confirm editor permissions, signing ownership, and supported Android versions. | A physical Android device reaches staging HTTPS. A staging write, upload, and test invite succeed, and the environment uses its own database and credentials. |
| **1. Identity and app shell** | 3–4 days | Set up Expo and EAS, API contract, auth/session service, role routing, common screens, and loading/error states. Implement admin inbox and volunteer case reads. Retain working website login and recovery. | Both roles sign in with seeded accounts. Login, refresh, logout, revocation, invite/reset links, and unauthorized data checks pass. A signed Android development build loads real staging data. |
| **2. Shared rescue workflow** | 6–9 days | **2A** Add case services, revision checks and activity. Migrate web admin status actions and add assignment. **2B** Add mobile inbox, offers, response, and treatment notes. **2C** Add GPS/landmark reporting, private attachments, duplicate linking, and volunteer approvals. | Submit a website case, assign on web, accept and update on Android, then resolve on either surface. Reverse the dispatch direction and repeat. Check retries, simultaneous changes, duplicates, data permissions, and legacy web intake. |
| **3. Android pilot** | 4–6 days | Add notification inbox, push registration and retries, audit and service metrics. Run device, deployment and rollback QA. Distribute a signed EAS APK to 1–2 admins and 3–5 volunteers, then triage issues from real workflows. | Rescues complete end to end on multiple phones. No unresolved data-loss, authorization, or blocker issues. Admins can complete the same work from the web during a pause. |
| **4. Admin parity** | 5–9 additional days | Add adoption inquiry status and listing edits, separate story and blog draft/publish flows, media picker, stats, and approved profile/settings actions. Share existing publication checks and public cache refresh. | Mobile publication and adoption changes appear on the existing website as expected. Drafts stay private and web/mobile updates show the same record. |
| **5. Field expansion** | 6–10 additional days | Add availability, nearby previews, assignment requests, announcements and events/feeding drives. Add durable offline report drafts and an upload queue last, with restart and reconnect tests. | Nearby volunteers see coarse previews. Offline drafts survive restarts, upload once, and show clear progress. Staff can reconcile requests from the web. |
| **6. iOS and broader release** | 3–5 additional days for packaging and QA | Confirm LAHIT-owned release accounts, check iOS permissions and push, run the core flows on an iPhone, distribute through TestFlight, and prepare the release track. | iPhone completes the core rescue flow against staging. Signing, support ownership and store material are ready. Store review time is separate. |

### Phase 2 implementation plan

Phase 2 changes case data and adds writes to the app and website. Work only against the isolated mobile staging database until the final acceptance gate. Keep existing website intake and staff access working throughout the rollout. Keep the current Phase 1 UI edits intact while making these changes.

Do the tasks in order. Each task is complete only when its deliverable and exit check are satisfied.

| ID | Task | Deliverable and exit check | Depends on |
| --- | --- | --- | --- |
| P2-00 | Confirm staging safety and baseline | Record the app/API branch and deployment, confirm staging uses its own database and media scope, identify the current report model and web inbox actions, and preserve the existing Phase 1 working-tree edits. No production record is used for implementation or QA. | Phase 1 staging |
| P2-01 | Lock the workflow and API contract | Specify allowed case-status and assignment transitions, action names, required revision and assignment IDs, activity event types, idempotency behavior, role permissions, and stable API error shapes. Update `contracts/mobile-v1/openapi.yaml`; keep legacy statuses readable. | P2-00 |
| P2-02 | Add compatible case and activity data | Extend rescue reports additively with revision, assignment, duplicate link, and optional coordinates. Add indexed case activity records. Treat old reports with no revision as revision zero; do not delete or rewrite legacy reports. | P2-01 |
| P2-03 | Build shared case services | Implement one server-side service for report creation, assignment/reassignment, volunteer response, progress updates, resolve/dismiss, and duplicate linking. Check permissions and expected revision; record each successful mutation in activity. Keep browser and mobile sessions intact. | P2-02 |
| P2-04 | Make writes safe to retry and conflict-aware | Add idempotency for report submission and progress updates. Make revision conflicts return `409` with the current safe case version; ensure a repeated request cannot create a second report, assignment, or activity entry. | P2-03 |
| P2-05 | Add scoped mobile write APIs | Implement and document report actions, updates, activity, report creation, and eligible-volunteer/application routes. Project only fields the current role may see; volunteers cannot retrieve other volunteers’ reports, reporter contact details, or private evidence. | P2-03, P2-04 |
| P2-06 | Migrate web inbox actions | Route existing web status changes through the shared service. Add assign/reassign controls and show the current volunteer and case activity. Existing report intake, staff access, and legacy statuses continue to work. | P2-03 |
| P2-07 | Add volunteer offer and response flow | Add the mobile offered/assigned case views and accept/decline actions. Bind responses to the active assignment ID so an old offer or reassigned case cannot be accepted. Refresh the case and activity after a response. | P2-05, P2-06 |
| P2-08 | Add progress notes and milestones | Let an accepted volunteer or authorized staff member add a note or operational milestone. Show author and timestamp in case activity; retain unsent text when a request fails or conflicts. | P2-05, P2-07 |
| P2-09 | Add admin actions in the app | Let an authorized admin assign/reassign, resolve, or dismiss from case detail. Keep the primary action state-based and require a reason where the workflow requires one. Verify the same update appears in the web inbox. | P2-05, P2-06 |
| P2-10 | Add mobile rescue reporting | Build the report form for animal type, description, landmark, contact details, and optional location. Manual landmark entry remains available when location permission is denied. A submitted report appears once in the web inbox with the same case ID. | P2-05 |
| P2-11 | Add private photo evidence uploads | Implement signed, purpose-scoped Cloudinary uploads for report evidence and case updates, then verify completion server-side before attaching assets. Enforce file limits, show upload progress/failure, and preserve existing legacy image display. | P2-00, P2-05, P2-08, P2-10 |
| P2-12 | Add duplicate linking and volunteer administration | Allow staff to link a duplicate to a canonical case with a reason while preserving the original record. Add eligible-volunteer/application listing and safe approve, resend-invite, deactivate, and restore actions; mail failure must be retryable without duplicate accounts. | P2-03, P2-05, P2-06 |
| P2-13 | Run staging end-to-end and regression gate | Complete both directions: website report → web assignment → phone accept/update → resolve on web; and phone report → web assignment → phone accept/update → resolve in app. Check duplicate links, private fields, stale/concurrent actions, retry behavior, invite failure/retry, and legacy reports. | P2-07–P2-12 |

#### Implementation checkpoint — 6 December 2026

The Phase 2 implementation is in the local `mobile-staging-pending-publish` checkout and has not been deployed. The case data model, shared workflow service, retry/conflict handling, scoped mobile report/action/activity APIs, web assignment/status flow, phone accept/decline/update flow, report form, duplicate linking, volunteer management, private evidence upload flow, and one-tap GPS capture are implemented locally. The mobile project now depends on `expo-image-picker` and `expo-location`. The volunteer case list separates assigned cases from the volunteer's own reports. The API contract documents the upload routes, access scope, and idempotent writes.

After the photo/GPS addition, mobile TypeScript, Android bundle export, targeted ESLint, OpenAPI YAML parse, `git diff --check`, and the full Next.js production build using Webpack all pass. Turbopack could not run in this executor because its CSS worker attempted to bind a port; the Webpack build completed successfully. The build also includes the earlier fix for CommonJS default-export interop in the existing NextAuth provider and route imports. The staging API hostname could not be resolved from this executor, so no staging end-to-end result has been recorded.

P2-11 is implemented locally but is not operational until the isolated staging Vercel project has a dedicated Cloudinary scope configured. The server requires `LAHIT_MOBILE_STAGING=1`, `LAHIT_MOBILE_UPLOADS_ENABLED=1`, `LAHIT_MOBILE_CLOUDINARY_CLOUD_NAME`, `LAHIT_MOBILE_CLOUDINARY_API_KEY`, and `LAHIT_MOBILE_CLOUDINARY_API_SECRET`. Keep uploads disabled until these values point to a separate staging media scope; never reuse production credentials. The report form still allows manual landmark and coordinate entry if location permission is denied. Keep P2-11 acceptance and the final P2-13 staging gate open; do not treat Phase 2 as complete or ready for deployment.

#### Build order and release gate

The critical path is **P2-00 → P2-01 → P2-02 → P2-03 → P2-05**, then the web and mobile flows can proceed against the same service. Complete P2-13 on synthetic staging data before enabling mobile writes for anyone beyond the test accounts. Do not ship a mobile build that depends on a write route before its compatible backend deployment is available.

Phase 2 is done only when both end-to-end directions pass, the web inbox still handles old reports, role-based field restrictions hold, and repeated or conflicting requests do not create duplicate work or lose a volunteer’s unsent note. Push notifications, durable offline queues, publishing/content management, adoption, and nearby discovery remain in later phases.

### First implementation milestone

Create an Android development build with mobile login and a live case screen. Use a seeded report from the staged website, assign it in the web inbox, accept it on the phone, and verify the same case ID and activity in the web inbox. This exercises the real authentication, API, database, and update flow before building the rest of the screens.

## 6. Verification, rollout, and operations

| Environment | Services and data | Who uses it |
| --- | --- | --- |
| Local | Local Next.js and a development database. Expo served from the laptop. Use a LAN address for eligible development requests. | Developer. |
| Staging | Stable HTTPS Vercel deployment, separate MongoDB database and user, separate media scope, test mail recipients, and staging signing secrets. Configure the device to use the staging URL with application-level access controls. Use a dedicated staging deployment when standard preview protection interferes with native clients. | Developer and named QA testers using synthetic records. |
| Production | Existing Vercel project and MongoDB, production Cloudinary and mail, and production app credentials. Start with a server-controlled allowlist. | Approved LAHIT staff and volunteers. |

Use **Expo Go** for early UI previews on the Realme. Use an **EAS Android development build** for production-like auth, camera/location, and remote push. Release the pilot as a signed APK through EAS internal distribution. Android Studio is optional for emulator testing or local Android builds.

**CI and QA.** Run existing Next.js lint and build, mobile type checking and lint, and API contract checks. Add targeted integration checks for role and case scope, invite failure/retry, concurrent assignment, stale accept, duplicate linking, and idempotent submission. Exercise public report and admin website regressions with seeded old records. On Android test denied permissions, slow upload, app restart, session expiry, and push from the background or terminated state.

**Deployment order.** Verify backups first. Deploy additive indexes and schema support, then compatible web routes and the API, then the staging and production APKs. Run a staging rehearsal before production. Keep version compatibility for installed apps. To pause the pilot, disable new mobile sign-ins or writes through a server flag while retaining audit data and web dispatch. Leave additive fields readable during rollback and coordinate any database recovery separately.

**Operating the pilot.** Use request IDs and redacted logs. Track API errors, oldest notification waiting for delivery, failed uploads, and report-to-assignment time. Review a sample of real case handoffs with LAHIT after the first week of use. Agree on retention for contact data and evidence before onboarding, and keep account signing, Vercel, database, and Cloudinary access with the designated project owners. Confirm any plan upgrades for backups, push retries, and build quotas in Phase 0.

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
