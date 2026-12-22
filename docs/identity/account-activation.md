# Authentication and account activation

[Identity documentation](README.md)

Firebase authenticates users; PostgreSQL stores application identity, account status, roles and permissions. The Firebase UID identifies the account, while a signed Firebase ID token proves authentication. The Fastify authentication hook verifies the Bearer token and exposes the decoded principal.

| Account status | Meaning |
| --- | --- |
| `PENDING` | Provisioned but not activated. |
| `ACTIVE` | Eligible to exercise assigned permissions. |
| `SUSPENDED` | Access restricted. |
| `DEACTIVATED` | Account no longer eligible for access. |

Activation requires a verified Firebase email matching the stored identity. Setting a password is not equivalent to verifying an email. After verification, the client obtains a fresh ID token and calls `POST /api/identity/activate`. The conditional database update transitions a matching pending identity to active; repeat activation of an already active matching account is idempotent. Suspended and deactivated accounts are not activated by this path.

`GET /api/identity/me` resolves the active identity and returns its roles and permissions. Frontend activation integration is still outstanding; the first administrator was activated using Firebase REST requests and curl.


## Activation sequence

1. Receive the invitation and set a password using the Firebase setup link.
2. Sign in using the Firebase client SDK or REST API.
3. Verify the email address and refresh the ID token.
4. Send a Bearer token to `POST /api/identity/activate` (no body).
5. Call `GET /api/identity/me` to confirm the active identity.

The backend takes UID and verified email from the decoded principal, not arbitrary client input. Activation is a conditional update matching UID, email and pending status; it does not reset the original activation timestamp on repeated requests. The first administrator returned HTTP 200 for both endpoints. Normal user onboarding and negative activation tests remain outstanding.

See [Authorization](authorization.md) for permission enforcement after activation.
