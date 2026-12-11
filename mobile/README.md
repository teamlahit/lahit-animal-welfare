# LAHIT Connect local setup

The starter checks that the phone can reach the Next.js mobile API. See the [development plan](../docs/lahit-mobile-development-plan.md) for the rescue workflow and phase gates.

## Start the isolated backend

Run from the repository root with Node 22 and Docker Compose.

```bash
docker compose -f compose.mobile-local.yml up -d --wait
read -rs -p 'Local fixture password (at least 12 characters): ' LAHIT_MOBILE_LOCAL_PASSWORD
printf '\n'
LAHIT_MOBILE_LOCAL_PASSWORD="$LAHIT_MOBILE_LOCAL_PASSWORD" node scripts/mobile-local.mjs seed
unset LAHIT_MOBILE_LOCAL_PASSWORD
node scripts/mobile-local.mjs dev
```

The database listens on loopback port 27028 and uses a local-only data volume. The seed runs in a MongoDB transaction and creates synthetic fixtures for a pilot admin, two approved volunteers, and new and legacy rescue reports. The backend runs on port 3100 with a separate Next.js build directory and binds to the development LAN for testing from an Android device. Use a trusted network. Its launcher overrides the website database, email, and Cloudinary settings. It issues a fresh development session secret on each start, so web sign-in expires when you restart it.

Check the HTTP route with `curl -fsS http://localhost:3100/api/mobile/v1/health/`. The route checks API reachability. A successful seed separately verifies the MongoDB write and replica set transaction path.

## Open the app

```bash
cd mobile
cp .env.example .env.local
npm install
npm run typecheck
```

In `.env.local`, replace `127.0.0.1` with the laptop’s LAN address before running `npm start -- --go` and scanning the QR code from Expo Go on a physical phone. Use the same Wi-Fi network. If the device blocks local HTTP, use the HTTPS staging address. Tap **Check connection** to verify the phone receives the v1 API response.

For an EAS development build, link the app inside the LAHIT-owned Expo account, put the resulting EAS project ID in `extra.eas.projectId` in the app config if prompted, and set `EXPO_PUBLIC_API_BASE_URL` in the EAS development environment. Run `npx eas-cli build --platform android --profile development` and then `npm start -- --dev-client` for Metro. The preview and production profiles use separate package identifiers. Confirm the organization-owned production identifier before the first store submission.

## Vercel staging

The existing `lahit-animal-welfare` project is on Hobby. It deploys `teamlahit/lahit-animal-welfare` from `main`. The production deployment checked in Phase 0 was `43e5a4e`. Preview is behind Vercel Standard Protection, and the production and Preview scopes currently share the database, NextAuth, SMTP, and Cloudinary entries.

Use a dedicated project named `lahit-mobile-staging` and deploy the `mobile-staging` branch. The local Git remote points to the personal repository, so use the verified deployment repository when publishing that branch. The build guard stops the same branch from building in the existing Vercel project unless staging is explicitly enabled and the database and URL checks pass.

| Variable | Dedicated staging value |
| --- | --- |
| `LAHIT_MOBILE_STAGING` | `1` |
| `MONGODB_URI` | Transaction-capable MongoDB URI with an explicit `lahit_mobile_staging` database and a user scoped to it |
| `NEXTAUTH_SECRET` | A new staging secret |
| `NEXTAUTH_URL`, `NEXT_PUBLIC_SITE_URL` | The same staging HTTPS origin, such as the dedicated project's production alias |
| Mail and Cloudinary | Configure separate credentials and a controlled test inbox for provider checks |

Copy `.env.mobile-staging.example` to `.env.mobile-staging` in the repository root and privately fill in the staging database URI and a one-time seed password. Do not put either value in chat or commit the file. Run the staging seed command below to create `admin@lahit-mobile.test`, two volunteer accounts, and clearly marked synthetic public/legacy rescue cases. All three accounts use the supplied seed password on first creation; rerunning the command does not reset existing passwords.

```bash
node --env-file=.env.mobile-staging scripts/mobile-staging-seed.mjs
```

Then verify a MongoDB transaction, an authenticated image upload and delivery, and receipt of a test invitation. The local seed script is pinned to loopback. For the phone check, set `EXPO_PUBLIC_API_BASE_URL` in the EAS preview environment to the dedicated staging HTTPS origin plus `/api/mobile/v1/`. Tap **Check connection** on a physical Android device. The mobile client only needs that public API base URL.

### Verify staging

With the staging-only variables loaded from `.env.mobile-staging`, run these from the repository root:

```bash
node --env-file=.env.mobile-staging scripts/mobile-staging-check.mjs db
node --env-file=.env.mobile-staging scripts/mobile-staging-check.mjs api
```

The database check inserts a temporary marker inside a transaction, reads it, rolls the transaction back, and checks that nothing persisted. The API check expects the versioned health response from the staging HTTPS origin. These checks complement the physical-device, media, and test-mail checks.

## Phase 1 mobile sign-in

The app signs in through the mobile API using the existing LAHIT account credentials. For the three staging fixtures, use `admin@lahit-mobile.test`, `volunteer-one@lahit-mobile.test`, or `volunteer-two@lahit-mobile.test` with the password supplied through `LAHIT_MOBILE_STAGING_SEED_PASSWORD` when those accounts were first created. Rerunning the seed does not reset their passwords.

After deploying the Phase 1 seed update, rerun the seed script once to assign the synthetic legacy case to Volunteer One. This updates only the two fixed synthetic report IDs and does not reset any account password. The admin sees both synthetic reports; Volunteer One sees the assigned case; Volunteer Two has no assigned cases. The mobile list and detail screens are read-only in this phase. Password setup and reset continue through the existing website pages.
