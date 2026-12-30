# Release readiness

**Step AI is ready to demonstrate with made-up people. It is not ready for real patients.** This page says what has been checked, what is missing, and who has to settle it. It makes no claim that Step AI meets any law or medical device rule. Qualified people must judge that.

## Before a real patient uses it

### The clinical lead

- [ ] Review the safety text and discomfort choices in `apps/api/src/wording/wording.ts`, and the emergency number, 112.
- [ ] Write and approve the real exercises. Only a placeholder exists.
- [ ] Decide how often discomfort reports are read, and by whom when the clinician is away. Nobody is alerted when one arrives.
- [ ] Review the [prototype features](prototype-features.md) before switching them on for patients: the words that open the safety screen (`apps/api/src/questions/urgent-words.ts`), every ready answer, the measures, and the strength check.
- [ ] Decide how often patients' questions are read and answered. Nobody is alerted when one arrives.
- [ ] Confirm that asking patients nothing about their readiness to exercise is right for the clinic.

### A privacy reviewer

- [ ] Review the privacy notice. It does not yet mention questions, strength checks or measurements.
- [ ] Say which laws and approvals apply, including where the data may be stored.
- [ ] Confirm that patient data is not used for research. That is the working assumption, and the notice promises it. If it changes, patients must be asked separately first.
- [ ] **Decide how long records are kept and how they are deleted.** See the limits below.
- [ ] Complete the incident steps in [deployment.md](deployment.md): who is told, and how soon.

### The clinic

- [ ] Choose the hosting, and who looks after it.
- [ ] Open the Apple and Google developer accounts, and choose the app identifiers.
- [ ] Ask an independent tester to check security.
- [ ] Try it with a few patients and clinicians, including people who use large text or a screen reader.

### Whoever releases it

- [ ] Follow [deployment.md](deployment.md) in staging, including a restore from a backup.
- [ ] Set `PRIVACY_CONTACT` to the clinic's contact person. It is a private setting, because this repository is public.
- [ ] Set `isReviewed` for both texts once they are approved. Until then, the API refuses to start in production.
- [ ] Go through the phone list below on at least one iPhone and one Android phone.

## Try on real phones

The app has been tested with automated tests and in a browser, but **never on a phone**. These parts need one:

- [ ] Sign in, close the app fully, and open it again. You are still signed in.
- [ ] Turn on airplane mode, do a session, close the app, open it and reconnect. The session arrives once.
- [ ] Turn on reminders. One arrives at the chosen time, with the phone locked. None arrives after signing out.
- [ ] The emergency button opens the phone's dialer with 112. Do not place the call.
- [ ] Play an exercise video, with sound and with the phone on silent.
- [ ] Use the largest text size, then TalkBack and VoiceOver, for a whole session.

## What the automatic checks cover

They run on every pull request.

| Requirement                                                   | Checked in                                               |
| ------------------------------------------------------------- | -------------------------------------------------------- |
| A patient can't reach another patient's data                  | `patient-isolation`, `first-slice`, `patient-screens`    |
| A clinician can't reach patients who aren't theirs            | `patient-isolation`, `adherence`, `accounts`             |
| Codes work once, expire, and can't be used by others          | `account-codes`, `first-slice`                           |
| A patient can't change what is prescribed                     | `first-slice`, and database triggers                     |
| Earlier program versions are kept                             | `first-slice`, `patient-screens`                         |
| Nothing is completed without the patient saying so            | `first-slice`, app `session`                             |
| Partial, skipped and interrupted sessions                     | `first-slice`, app `session`                             |
| Working offline never duplicates or overwrites                | `first-slice`, app `offline`                             |
| Reminders respect the patient's choices                       | app `reminders`                                          |
| Symptoms open the safety screen, never an answer              | `questions`, app `support-features`                      |
| Only the clinical lead approves ready answers                 | `questions`                                              |
| Sensitive actions are in the audit log, which can't be edited | `foundation`, `patient-isolation`, `sign-in`, `accounts` |
| The API can't switch off those protections                    | `foundation`                                             |
| Website accessibility (WCAG A and AA rules) and small screens | website `first-slice`, `clinician-sign-in`               |
| The server images start from an empty database                | CI job `images`                                          |

API tests are in `apps/api/test`, app tests in `apps/patient-mobile/test`, and website tests in `apps/clinician-web/e2e`.

Checked by hand on 25 December 2026, with synthetic data:

- The patient app's main screens passed the same accessibility rules in a browser.
- A backup was restored into an empty database. Every table had the same number of rows, all 11 triggers were in place, and the API ran on it with its limited role.

Automatic rules find only some accessibility problems. Trying it with people is still needed.

## Known limits

**Data**

- **A patient's records can't be deleted.** History is protected on purpose, so deleting needs a decision on what must be kept. Once there is one, it can be built.
- Correcting covers the patient's name and timezone. A wrong session record stays, because history is never rewritten.
- Exporting a patient's data and moving patients to another clinician are commands for whoever runs the server, not screens.
- Uploaded photos and videos that no exercise uses are not cleaned up.

**Signing in**

- Someone who forgets their password needs a code from the clinic, so they can't get back in while it is closed. The clinical lead's own code comes from whoever runs the server.
- Step AI sends no email or text messages, so email addresses are not checked. A clinician sees a patient's address when they create a reset code.
- Nobody can change the email they sign in with.

**Patient app**

- Reminders come from the phone. They stop when the app isn't opened for about two weeks, or sooner with many snacks.
- Records are sent only while the app is open.
- Videos and photos need a connection.

**Everywhere**

- English only.
- One clinic. Serving several, kept apart from each other, needs changes to the database.
- A clinician sees a discomfort report only when they look at the website.
