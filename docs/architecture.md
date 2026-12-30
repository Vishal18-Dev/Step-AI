# Architecture

One API serves a clinician website and a patient app.

## Access rules

Access is decided by the API alone. Neither client is trusted to hide anything.

1. **Every route declares who may call it** with `@AllowRoles`, `@AllowAnySignedIn` or `@Public`. The API does not start if one is missing (`AccessPolicyCheck`).
2. **Role is not enough for patient data.** `PatientAccessService` decides which patients a person can reach: patients reach themselves, clinicians reach patients with an open assignment, and administrators reach none. Every patient-specific query must use it.
3. **Out of reach looks like missing.** Both return 404, so nobody can test whether a record exists.
4. **Role, deactivation and assignments are read on every request**, so a change applies at once to people already signed in.
5. **Staff need an authenticator app** before any route beyond `GET /me` works for them.

## Sign-in

Better Auth runs inside the API at `/api/v1/auth`. There is no open registration: the clinical lead invites clinicians, and clinicians invite patients.

- **Website:** an HTTP-only cookie. The website forwards `/api/v1` to the API, so the browser only talks to one site. The API refuses changes that arrive with a cookie from any other site.
- **Patient app:** a signed bearer token, kept in the phone's keychain or keystore.

## Invitations

A clinician creates a patient, then an invitation code to hand over. The code is random, works once, expires after 7 days, and stops working when a new one is made. Only a keyed hash of it is stored, so it can be shown only when it is created. Expired, used, replaced and made-up codes all fail with the same answer.

Two other kinds of code work the same way, and one kind can't be used as another:

- **Staff invitation**, 7 days. The clinical lead sends it as a link, with the code after the `#` so that it never reaches a server's logs. The new clinician chooses an email and password, then sets up an authenticator app.
- **Password reset**, 24 hours. A clinician creates it for their own patient, and the lead for a clinician. Using it signs the person out everywhere. The authenticator app stays, unless the lead says it was lost too.

Nobody ever sees someone else's password, but whoever holds a code can use it. So each one is written to the audit log, with who created it.

**Leads are managed only by command** (`pnpm accounts`). A lead can't make another lead, or reset or lock out one, so nobody signed in can give themselves or others more access. In the code, the lead is whoever may approve exercises.

A clinician can correct their patient's name and timezone. A new timezone applies from then on, and recorded days keep their dates.

## Programs and sessions

1. **Published means locked.** Changing a program publishes a new version. Database triggers reject edits to a published version, its sessions and its exercises, and to approved exercise text.
2. **A new version names the one it replaces.** If a colleague published in the meantime, it is refused rather than silently replacing theirs. Every earlier version stays readable.
3. **A session belongs to the version it was started with**, even if a newer one is published before it is finished. The newer version then starts the next day.
4. **Nothing is assumed about dosage.** A field the clinician leaves empty is stored empty, and is left out of what people see.
5. **Only the patient can record a session.** Opening a screen, leaving it or letting time pass records nothing. A session counts as finished only when every exercise has an answer and the patient submits it.
6. **Answers are added, never edited.** The last one received counts. Submitting locks the session.
7. **Repeating a request is harmless.** The app creates the ids, so a retry after a lost reply cannot record something twice. One planned session can be started once per day, and a snack once for each of its times that day.
8. **A day is the patient's own calendar day**, from the timezone on their profile.

| Answers given | Status              |
| ------------- | ------------------- |
| All done      | Completed           |
| All skipped   | Skipped             |
| Anything else | Partially completed |

An **exercise snack** is a short prescribed session that can be done several times a day. It is recorded like any other and shown apart from sessions.

A past day follows the version that was assigned then, so changing a program never rewrites progress. **Missed is worked out, never stored.** A planned session with no record counts as missed once its day has ended. `MISSED_AFTER_DAYS` in `session-status.ts` is the one place to allow more time. Patients can still record an earlier day from Progress. The session then takes its real status, and clinicians see the day it was recorded. Nothing counts as missed from before the patient had an account. The patient app says "Not recorded" instead of missed.

**Clinicians see counts, never a score.** What is good enough is for them to judge.

**Timers only show time.** They record nothing, also when they reach zero. Stopping early records the unanswered exercises as skipped, but only after the patient confirms it.

The one placeholder exercise has had no clinical review, and can be prescribed only where `ALLOW_PLACEHOLDER_CONTENT` is on. Keep that off for real patients.

## Privacy notice, discomfort and safety wording

The privacy notice and everything the app says about discomfort live in `apps/api/src/wording/wording.ts`. Each part of the safety text names the published guidance it restates. **Both are drafts.** The clinical lead must review the safety text, and a privacy reviewer the notice. Until `isReviewed` is set, the app marks them as drafts, and the API does not start unless `ALLOW_PLACEHOLDER_CONTENT` is on.

- **A patient accepts the privacy notice before seeing any exercise.** The version and time are stored. A new version asks everyone again.
- **A discomfort report is passed on, never judged.** The app shows the approved wording, stores the words the patient chose, and gives no advice of its own. The same text and emergency number are shown whatever they choose. It says that nobody is alerted right away, because clinicians see reports only when they use the website. Marking a report as reviewed stores who did it first, and when.

## Questions, follow-ups and measures

These are prototypes, and parts of them are simulated. [prototype-features.md](prototype-features.md) says which parts, and the rules they follow.

## Without a connection

The patient app works the same with and without a connection.

- **Everything a patient records is stored on the phone first, then sent.** Changes go out one at a time, in order, until the server confirms each one. The app tries again every 30 seconds while it is open, and whenever it is opened. It does not send anything while it is closed.
- **Sending twice counts once.** Each change has an id made on the phone. It also carries the time the patient did it, and the server stores its own time of receipt beside that.
- **The server's record wins a conflict, and nothing is overwritten.** If a session was already started on another phone, the answers from this one are not added. The app names what was left out and keeps saying so until the patient has read it. A discomfort report is still sent, without the session.
- **The patient can always tell the difference** between saved on this phone, sent, and not accepted. A discomfort report that is still waiting says that the clinician cannot see it.
- **The phone keeps** the next 14 days, the program, the last weeks viewed, and the privacy and safety wording. Photos and videos need a connection.
- **The copies are encrypted** (SQLCipher), with a key in the phone's keychain or keystore. Signing out deletes them. Changes that were not sent yet stay, and only the same patient's next sign-in sends them.

Encryption needs a development build. In Expo Go and in a browser, nothing is kept after the app closes.

## Reminders

The phone schedules reminders itself, from the 14 days it keeps. No server or push service is involved.

- **Off until the patient turns them on.** They choose sessions, snacks or both, the time, and the hours outside which no reminder ever comes. These choices stay on that phone.
- **The plan is rebuilt whenever something changes:** the program, an answer, a setting, or opening the app. What was already recorded gets no reminder. Signing out removes them all.
- **The text says nothing about health,** because it shows on a locked screen.
- **They run out.** An iPhone keeps 64 at most, so the app sets the next 60. Someone who does not open the app for two weeks, or sooner with many snacks, stops getting them. Reaching those patients needs push notifications from the server, and so the app store accounts.
- Android may deliver them some minutes late, because the app does not ask for exact alarms.

## Exercise library

One library serves the clinic. It holds what patients read, never a patient's own dosage.

1. **A clinician writes a draft and sends it for approval.** Editing a draft withdraws it from approval.
2. **Approving needs its own permission,** `can_approve_exercises`, held by the clinical lead. It is not part of the clinician role. An approver may approve their own draft, and the exercise shows who wrote it and who approved it.
3. **An approval names the exact revision the approver saw.** If the draft changed in the meantime, it is refused.
4. **Changing an approved exercise starts a new draft.** The approved wording stays in use until the change is approved, and existing programs keep the wording they were published with.
5. **Only the newest approved version can go into a program.** Retired exercises can't.

Photos and videos live in a private S3-compatible bucket, never in the database. The browser uploads straight to it with a signed link that fixes the type and size and can't overwrite a file. The API then checks what arrived before an exercise can use it. Viewing links last an hour.

## Audit log

`audit_logs` records who signed in, who opened or changed patient records, and refused attempts. A database trigger rejects updates and deletes. In production the API connects with a role that doesn't own the tables (`prisma/runtime-role.sql`), so it can't remove the triggers. The API tests run with that role too. Entries hold ids only, never names or clinical details. A read of patient data fails if its audit entry cannot be written.

## Errors and logs

Every API error outside the sign-in routes has the shape `{ error: { code, message, requestId } }`. Clients translate `code`. Logs hold the method, path, status and request id, and never headers, bodies or query strings.

## Not decided yet

- **Hosting.** `deployment.md` says what it must offer.
- **Deleting a patient's records.** The triggers refuse it. It needs a decision on what must be kept, and for how long.
- **Review of the wording.** The privacy notice exists only in English. Patients take back their agreement through the contact person, because the app has no button for it.
- **First sign-in.** It asks for nothing beyond the privacy notice, because nothing in Step AI uses more. A readiness questionnaire would be the clinical lead's choice.
- **Unused uploads** are not cleaned up yet.
- **App store identifiers** for Android and iOS.
- **Resetting a password by email.** It needs an email service. Until then the clinic hands over a code.
