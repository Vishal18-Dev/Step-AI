# Step AI

Helps people with Type 2 Diabetes follow the exercise program their physiotherapist prescribes, and helps clinicians see how it is going.

> **Not ready for real patients.** Use synthetic data only. Exercise content, safety wording and privacy arrangements all need review by qualified people first.

| Folder                 | What it is                                   |
| ---------------------- | -------------------------------------------- |
| `apps/api`             | The API: NestJS, PostgreSQL and Prisma       |
| `apps/clinician-web`   | The clinician website: Next.js               |
| `apps/patient-mobile`  | The patient app for Android and iOS: Expo    |
| `packages/contracts`   | API types and client, generated from the API |
| `docs/architecture.md` | How it fits together, and the rules to keep  |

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

## Run

Start each in its own terminal:

```sh
pnpm --filter @step-ai/api dev               # http://localhost:4000, API docs at /api/docs
pnpm --filter @step-ai/clinician-web dev     # http://localhost:3000
pnpm --filter @step-ai/patient-mobile start  # then press a for Android or i for iOS
```

`docker compose` runs both PostgreSQL and the storage for exercise photos and videos. In the synthetic data, Clinician A may approve exercises and Clinician B may not.

Clinicians must set up an authenticator app the first time they sign in. Patients only need a password.

To try the whole path, sign in to the website as a clinician, add a patient, create an invitation code and publish a program for today. Then open the patient app, choose "I have an invitation code" and do the session. It appears on the patient's page on the website.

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

## Change the database or API

- **Database:** edit `apps/api/prisma/schema.prisma`, then run `pnpm --filter @step-ai/api db:migrate:dev --name <what-changed>`.
- **API:** run `pnpm contracts:generate` after changing a route and commit the result. CI fails if it is out of date.
