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

Better Auth runs inside the API at `/api/v1/auth`. There is no open registration.

- **Website:** an HTTP-only cookie. The website forwards `/api/v1` to the API, so the browser only talks to one site.
- **Patient app:** a signed bearer token, kept in the phone's keychain or keystore.

## Audit log

`audit_logs` records who signed in, who opened or listed patient records, and refused attempts. A database trigger rejects updates and deletes. Entries hold ids only, never names or clinical details. A read of patient data fails if its audit entry cannot be written.

## Errors and logs

Every API error outside the sign-in routes has the shape `{ error: { code, message, requestId } }`. Clients translate `code`. Logs hold the method, path, status and request id, and never headers, bodies or query strings.

## Not decided yet

- **Hosting.** The load balancer must set the header named in `CLIENT_IP_HEADER` itself and discard any value the caller sent, or sign-in limits can be avoided.
- **Database roles.** In production, the API should connect as a role that does not own the tables, so that it cannot remove the audit trigger.
- **App store identifiers** for Android and iOS.
- **Password reset.** It needs a way to reach people, which depends on the invitation channel.
