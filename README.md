# Step AI

Helps people with Type 2 Diabetes follow the exercise program their physiotherapist prescribes, and helps clinicians see how it is going.

> **Not ready for real patients.** Use synthetic data only. Exercise content, safety wording and privacy arrangements all need review by qualified people first. See [docs/release.md](docs/release.md).

| Folder                 | What it is                                     |
| ---------------------- | ---------------------------------------------- |
| `apps/api`             | The API: NestJS, PostgreSQL and Prisma         |
| `apps/clinician-web`   | The clinician website: Next.js                 |
| `apps/patient-mobile`  | The patient app for Android and iOS: Expo      |
| `packages/contracts`   | API types and client, generated from the API   |
| `docs/architecture.md` | How it fits together, and the rules to keep    |
| `docs/release.md`      | What is checked, what is missing, known limits |
| `docs/deployment.md`   | How to run it on servers                       |

## Set up

You need Node.js 24, pnpm and Docker.

```sh
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env
cp apps/clinician-web/.env.example apps/clinician-web/.env.local
cp apps/patient-mobile/.env.example apps/patient-mobile/.env.local
```

Set `BETTER_AUTH_SECRET` in `apps/api/.env` to the output of `openssl rand -base64 32`. Then create the tables and synthetic people:

```sh
pnpm db:migrate
pnpm db:seed
```

`db:seed` prints the accounts and a new random password. It refuses to run in production.

For a demonstration, use `pnpm db:demo` on an empty database instead. It adds made-up patients with a few weeks of progress, and exercises restated from public NHS and American College of Sports Medicine material (sources in `apps/api/src/seed/demo-exercises.ts`). No clinician has reviewed them, and the exercise screens say so. Run it again before a later demonstration to fill in the days since. [docs/prototype-features.md](docs/prototype-features.md) says which features are partly simulated. It needs `ALLOW_PLACEHOLDER_CONTENT=true`, which must never be on for real patients.

## Run

Start each in its own terminal:

```sh
pnpm --filter @step-ai/api dev               # http://localhost:4000, API docs at /api/docs
pnpm --filter @step-ai/clinician-web dev     # http://localhost:3000
pnpm --filter @step-ai/patient-mobile start  # then press a for Android or i for iOS
```

`docker compose` runs both PostgreSQL and the storage for exercise photos and videos. In the synthetic data, Clinician A may approve exercises and Clinician B may not.

Clinicians must set up an authenticator app the first time they sign in. Patients only need a password. New clinicians join from a link that the clinical lead creates on the Team page, and patients from a code on their own page.

To try the whole path, sign in to the website as a clinician, add a patient, create an invitation code and publish a program for today. Then open the patient app, choose "I have an invitation code" and do the session. It appears on the patient's page on the website.

### On a real phone

Encrypted storage and reminders need the app's own build, not Expo Go. Phone and computer must be on the same Wi-Fi. Set `EXPO_PUBLIC_API_URL` to `http://<your computer's Wi-Fi address>:4000`.

- **iPhone:** needs Xcode, CocoaPods and an Apple ID. Add an `ios.bundleIdentifier` of your own to `app.json`, without committing it. Then run `npx expo run:ios --device` in `apps/patient-mobile`.
- **Android:** run the "Android test build" workflow on GitHub, download `step-ai-android-test` from it, and install the APK on the phone. Then run `pnpm --filter @step-ai/patient-mobile start` and enter the address it shows.

For a demonstration away from your computer, run the same workflow with the `https://` address of an online Step AI. `step-ai-android-demo` then needs no computer and works on any network. See [An online demo](docs/deployment.md#an-online-demo) for the address.

## Check

```sh
pnpm lint && pnpm format:check && pnpm typecheck
pnpm test
```

API tests need the PostgreSQL server from `docker compose`. They create and remove their own databases, and use the file storage from `docker compose` too. Set `TEST_DATABASE_URL` to use another server.

The website test runs against a freshly seeded database, with the API and website running:

```sh
SEED_PASSWORD=<password from db:seed> pnpm --filter @step-ai/clinician-web test:e2e
```

The website test also checks accessibility rules and small screens on each page.

## Manage accounts

`pnpm accounts` lists commands to add or turn off staff, choose who approves exercises, reset a lost sign-in, and export a patient's data. Build the API first with `pnpm --filter @step-ai/api build`.

## Change the database or API

- **Database:** edit `apps/api/prisma/schema.prisma`, then run `pnpm --filter @step-ai/api db:migrate:dev --name <what-changed>`. If the API must delete from a table, also allow it in `prisma/runtime-role.sql`.
- **API:** run `pnpm contracts:generate` after changing a route and commit the result. CI fails if it is out of date.
