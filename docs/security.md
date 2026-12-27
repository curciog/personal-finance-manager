# Security

The security decisions of the API, as the code has them.

## Sessions

| Token | Lifetime | Where it lives |
|---|---|---|
| Access token: JWT signed with HS256 | 15 minutes, plus 60 seconds of tolerance for clocks that differ | Sent as `Authorization: Bearer`. The web app keeps it in memory |
| Refresh token: 32 random bytes | 7 days | Cookie `__Secure-refresh_token` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth`). The database stores only its SHA-256 hash |

**Rotation.** Each refresh revokes the token used and issues another one for the same session, valid for 7 more days. A session therefore lasts as long as it is renewed at least every 7 days; it has no maximum age.

**A session ends on:**

- logout;
- password change, which ends every session of the user and starts a new one for the device that asked;
- a new login in the same browser, which ends the session of the cookie it sends;
- the reuse of a refresh token already used, taken as a sign of theft;
- 7 days without a refresh.

**The database is checked on every request.** A JWT alone stays valid until it expires, so a logout or a password change would take up to 15 minutes to have effect. The access token carries its session id (`sid`), and the API refuses it with 401 once that session has no refresh token that is neither revoked nor expired. The answer is not cached.

Expired refresh tokens are deleted every day at 3 in the morning.

**Signing key.** `JWT_SECRET` must have at least 32 bytes. The API does not start with the value of `.env.example`.

## Attempt limits

| What is counted | Limit | Window |
|---|---|---|
| Failed logins of one email from one address | 5 | 15 minutes |
| Failed logins from one address, with any email | 30 | 15 minutes |
| Registrations from one address, whatever their outcome | 10 | 1 hour |
| Wrong current passwords of one user, when changing it | 5 | 15 minutes |

Over a limit, the API answers 429 with `Retry-After`. The window slides: each attempt stops counting once it is as old as the window. An IPv4 address counts alone; IPv6 addresses count by their `/64` network.

The limits are set under `app.rate-limit` in [`application.yaml`](../backend/src/main/resources/application.yaml). Behind a proxy, set `TRUSTED_PROXIES` as the [README](../README.md) describes, or every client counts as one.

**Accepted risks:**

- There is no lock on the account itself, so that nobody can lock someone else out.
- The counts live in memory and start over when the API restarts.
- Someone with many IPv6 networks can try more.
- Each count holds at most 10,000 keys. Beyond that, some are dropped.

## Access rules

- Only registration, login, refresh and logout are open (`POST /api/v1/auth/...`), besides `/error`, which Spring uses to render errors. Everything else requires a valid access token.
- Each user sees and changes only their own data. The user comes from the token, never from the request.
- What belongs to someone else is answered as if it did not exist: 404 for an account, category or transaction, and an empty page when a list is filtered by one. A transaction cannot point to another user's account or category; the database enforces this too.
- Requests to `/api/v1/auth/**` sent by a browser for a page of another origin are refused with 403, going by `Sec-Fetch-Site` or, without it, `Origin`.
- Spring's CSRF protection is off: the data endpoints authenticate with a header that a browser never adds by itself, and the one cookie is limited by `SameSite=Strict` and the origin check.

## Input validation

A request that breaks a rule gets 400, mostly with the field and the message in `errors`.

**Registration**

| Field | Rule |
|---|---|
| `name` | Required, up to 100 characters |
| `email` | Required, a valid address, up to 254 characters. Compared in lower case. One already registered gets 409 |
| `password` | See below |

**Password**

- 8 to 72 characters and at most 72 bytes in UTF-8, as BCrypt ignores the rest. An accented letter takes 2 bytes.
- Not the email, nor one of about 3,300 common passwords, in any case.
- A new password must differ from the current one.
- No rules on which kinds of characters to use.
- At login, a password over 72 bytes is answered as a wrong one.

**Account**

| Field | Rule |
|---|---|
| `name` | Required, up to 100 characters |
| `description` | Optional, up to 255 characters |
| `type` | `CHECKING`, `SAVINGS`, `CASH`, `INVESTMENT` or `OTHER` |
| `initialBalance` | Up to 17 integer digits and 2 decimals, may be negative. Optional when creating (zero), required when updating |

**Category**

| Field | Rule |
|---|---|
| `name` | Required, up to 60 characters, unique per user and type in any case (409) |
| `type` | `INCOME` or `EXPENSE`. It cannot be changed |
| `color` | `#RRGGBB` |
| `icon` | Up to 50 characters: lower case letters, digits and `_` |

**Transaction**

| Field | Rule |
|---|---|
| `accountId`, `categoryId` | Required, owned by the user and active (409). An update may keep the ones it already has, even inactive |
| `description` | Required, up to 150 characters |
| `amount` | At least 0.01, up to 17 integer digits and 2 decimals |
| `transactionDate` | Required, not before 1900-01-01 |
| `notes` | Optional, up to 500 characters |

The type of a transaction is the type of its category. When listing, `size` goes from 1 to 100, `page` starts at 0 and `from` cannot be after `to`.

## Dependency updates

Dependabot opens pull requests every week for Maven, npm and GitHub Actions ([`dependabot.yml`](../.github/dependabot.yml)). Minor and patch updates come grouped, one pull request per ecosystem; major ones come one by one. TypeScript only moves along with Angular. Security alerts and security update pull requests are also enabled in the repository settings, and do not wait for the weekly run.

Time to fix a vulnerability, from the alert:

| Severity | Deadline |
|---|---|
| Critical or high | 7 days |
| Others | 30 days |
