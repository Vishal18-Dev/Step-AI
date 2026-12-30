# Deployment

How to run Step AI on servers. Read [release.md](release.md) first: it lists what must be settled before a real patient uses it.

For real patients no hosting company has been chosen, so this guide names what is needed and not where to click. For demonstrations with made-up people, see [An online demo](#an-online-demo).

## What runs where

```
phones and browsers ── HTTPS ──> load balancer ──> website (port 3000) ──> API (port 4000) ──> PostgreSQL
                    └─ HTTPS ──> file storage for exercise photos and videos
```

- **Only the website and the file storage face the internet.** The website forwards `/api/v1` to the API. The patient app can use the website's address too, so the API and the database can stay on a private network.
- **Two container images**, `api` and `website`, built from the `Dockerfile`. They hold no settings.
- **PostgreSQL 17**, with encryption at rest and point-in-time recovery turned on.
- **S3-compatible file storage** with encryption at rest.

Keep separate development, staging and production environments, with their own databases, buckets and secrets. Never copy real patient data out of production.

## Settings

Keep secrets in the host's secret store, never in the repository or an image.

| API setting                            | Value                                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | The limited role made below, with TLS (`?sslmode=verify-full`)                                                                           |
| `BETTER_AUTH_SECRET`                   | **Secret.** `openssl rand -base64 32`. Different in each environment                                                                     |
| `WEB_ORIGIN`                           | The website's public address, such as `https://clinic.example`                                                                           |
| `MEDIA_ENDPOINT`, `MEDIA_REGION`       | The file storage. Phones and browsers must be able to reach this address                                                                 |
| `MEDIA_BUCKET`                         | A private bucket                                                                                                                         |
| `MEDIA_ACCESS_KEY`, `MEDIA_SECRET_KEY` | **Secret.** A key that can read and write only that bucket                                                                               |
| `CLIENT_IP_HEADER`                     | The header with the caller's address. See below                                                                                          |
| `PRIVACY_CONTACT`                      | Name and phone number for the privacy notice. The API refuses to start without it. Not secret, but keep it out of this public repository |
| `ALLOW_PLACEHOLDER_CONTENT`            | Leave out in production. The API then refuses to start with unreviewed wording                                                           |
| `CORS_ORIGINS`                         | Leave out                                                                                                                                |
| `LOG_LEVEL`                            | `info`                                                                                                                                   |

The website needs one setting, `API_URL`: the API's private address.

**Keep a copy of `BETTER_AUTH_SECRET` apart from the database backups.** Without it, a restored database works, but every authenticator app and unused code stops working. Changing it has the same effect.

### Load balancer

- Ends HTTPS, redirects HTTP to HTTPS, and sends `Strict-Transport-Security`.
- **Replaces** the header named in `CLIENT_IP_HEADER` with the real caller's address. If it keeps or adds to what the caller sent, sign-in limits can be avoided.

### File storage

- Block all public access.
- Allow browser uploads from the website: CORS with origin `WEB_ORIGIN`, method `PUT` and header `content-type`.
- Turn on versioning, so that a deleted file can be brought back.

## First release

Build the images and push them to your registry, named after the commit so that you can go back:

```sh
docker build --target api -t <registry>/step-ai-api:<commit> .
docker build --target website -t <registry>/step-ai-website:<commit> .
```

Create the tables, as the database's owner:

```sh
docker run --rm -e DATABASE_URL="$OWNER_DATABASE_URL" <registry>/step-ai-api:<commit> npx prisma migrate deploy
```

Make the role that the API uses. It cannot switch off the triggers that protect history, or change the audit log:

```sh
psql "$OWNER_DATABASE_URL" -c "CREATE ROLE stepai_api LOGIN"
psql "$OWNER_DATABASE_URL" -c "\password stepai_api"
psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -v role=stepai_api -f apps/api/prisma/runtime-role.sql
```

Start the API, then the website. Both are ready when `https://<website>/api/v1/health` answers `{"status":"ok"}`.

Add the clinical lead, inside a running API container:

```sh
node dist/accounts/main.js invite-clinician --name "<name>" --approver
```

It prints a link once. Send it only to them. They choose their own email and password, then set up an authenticator app. From then on they invite the other clinicians on the website's Team page. Never run the seed command: it makes synthetic people, and refuses to run in production.

## Later releases

1. Merge only when every check on GitHub passes.
2. Release to staging and try the main path: add a patient, publish a program, do a session, see it on the website.
3. Take a backup.
4. Run the migrations, **then `runtime-role.sql` again**. Without it, the API cannot use new tables.
5. Replace the API, then the website.
6. Watch the health check and the errors for an hour.

**To go back,** start the previous images. Migrations are not undone, so each one must also work with the release before it: add first, remove in a later release. Phones update late, so the API must keep accepting what older versions of the app send.

## Staff accounts

The clinical lead invites, resets and locks out clinicians on the website's Team page. The rest needs a command.

Run these inside a running API container, as `node dist/accounts/main.js <command>`. Each one is written to the audit log.

| Command                                    | When                                                        |
| ------------------------------------------ | ----------------------------------------------------------- |
| `invite-clinician --name <n> [--approver]` | The first clinical lead joins, or another one               |
| `set-approver <email> yes\|no`             | The clinical lead changes                                   |
| `transfer-patients <from> <to>`            | Before someone leaves                                       |
| `deactivate <email>`, `reactivate <email>` | Someone leaves, or a phone or account may be in wrong hands |
| `reset-sign-in <email>`                    | The clinical lead lost their password or authenticator app  |
| `export-patient <patient id>`              | A patient asks for their data. The output is sensitive      |

**Check who is asking before `reset-sign-in`**, for example by calling the number the clinic already has.

## Backups

Use the database host's automatic backups with point-in-time recovery. Also keep a daily copy somewhere else, encrypted, that the API's own credentials cannot reach:

```sh
pg_dump "$OWNER_DATABASE_URL" --format=custom --no-owner --no-privileges --file=step-ai.dump
```

To restore, make an empty database and then:

```sh
pg_restore --dbname="$RESTORED_DATABASE_URL" --exit-on-error --single-transaction --no-owner --no-privileges step-ai.dump
psql "$RESTORED_DATABASE_URL" -v ON_ERROR_STOP=1 -v role=stepai_api -f apps/api/prisma/runtime-role.sql
```

Point `DATABASE_URL` at it and restart the API. Before you let people in, check that the row counts look right and that this gives 11, the number of triggers that protect history:

```sql
SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O';
```

**Rehearse this in staging before the first release, and twice a year.** Write down how long it took. Anything recorded after the backup is lost, except what phones had not sent yet.

## Watching it

- **Health:** call `/api/v1/health` every minute, and alert someone after three failures. It also checks the database.
- **Errors:** alert on a rise in answers with status 500 and above. Logs are JSON lines on standard output, without names, addresses or clinical details.
- **Space:** alert before the database disk is 80% full.
- **Updates:** CI fails on known high-severity problems in the packages used in production. Rebuild the images monthly to get system updates.

Logs help find faults. The `audit_logs` table answers who did what.

## Access review

Every three months, and when someone leaves, the clinic checks who can still sign in and who can reach the servers, the database, the storage and the secrets:

```sql
SELECT u.name, u.email, u.role, u.deactivated_at, c.can_approve_exercises
FROM users u LEFT JOIN clinician_profiles c ON c.user_id = u.id
WHERE u.role <> 'patient' ORDER BY u.name;
```

## If something goes wrong

This is a starting point. The clinic must name the people, and a privacy reviewer must say who has to be told and how soon.

1. **Contain it.** Deactivate the account. If a secret leaked, replace it. If the servers are affected, take the website offline. Phones keep working and send their records later.
2. **Keep the evidence.** Copy the logs and take a backup before you change anything else.
3. **Find out what was reached,** from `audit_logs`: `actor_user_id`, `action`, `target_id` and `occurred_at`.
4. **Tell** the clinical lead and the privacy contact the same day.
5. **Write down** what happened, what was reached and what changes.

To sign everyone out at once: `DELETE FROM auth_sessions;`, as the database's owner.

## Patient app

The app needs a developer account with Apple and with Google, and an identifier for each (`ios.bundleIdentifier` and `android.package` in `apps/patient-mobile/app.json`). The clinic chooses both, and they cannot change after the first release.

1. Set `EXPO_PUBLIC_API_URL` to the website's `https` address. It is built into the app.
2. Build with [EAS Build](https://docs.expo.dev/build/introduction/), or on your own computer with `npx expo prebuild` and Xcode or Android Studio.
3. Try it on real phones, following the list in [release.md](release.md), before sending it to the stores.
4. Raise `version` for each release.

Apple asks about encryption, because the app encrypts what it stores. Google and Apple both ask what health data is collected. The clinic must answer these itself.

## An online demo

For showing Step AI with made-up people only. It is not a place for real patient data: the free plans have no backups to rely on, and nobody has reviewed them for that use.

- **[Neon](https://neon.com)** holds the database and the exercise pictures, in Singapore (`aws-ap-southeast-1`).
- **[Vercel](https://vercel.com)** runs two projects from this repository, `apps/api` and `apps/clinician-web`. Each folder's `vercel.json` says how to build it. The free plan is for personal or non-commercial use only.

Both go to sleep when nobody uses them, so the first screen can be slow. Open the website a minute before a demonstration.

1. In Neon, make a project and a private bucket. Create the tables and the API's role as in [First release](#first-release), using Neon's direct address (the one without `-pooler`).
2. In Vercel, make a project for each folder, with that folder as its root directory.
3. Give the API project the [settings](#settings) above, with these differences:
   - `DATABASE_URL`: the API's role, at Neon's pooled address (with `-pooler`).
   - `ALLOW_PLACEHOLDER_CONTENT`: `true`. Without it the API refuses to start, because nothing has been clinically reviewed.
   - `NODEJS_HELPERS`: `0`, so that Vercel leaves requests for the API to read.
4. Give the website project `API_URL`: the API project's public address.
5. Deploy both. The website's `/api/v1/health` answers `{"status":"ok"}` when they work together.
