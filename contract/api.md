# The API contract

The one thing the backend and frontend agents share (`docs/parallel-agents-plan.md`). The backend
checks every response against it (`assertMatchesContract`), and the app's mock serves its examples,
so neither side can drift without a test failing.

- `schemas/<name>.json`: the shape of a response (or request), as JSON Schema in the small subset
  below.
- `examples/<operation>.<case>.json`: a real-looking response for each case. Every example passes
  its schema (a test checks).
- `log.md`: where things stand (the Now block), and every agreed change, newest first.

## The general rules

### Requests
- **Same origin, session cookie.** The app and the API are served from one origin. Auth is
  Laravel's session cookie; there are no tokens.
- **CSRF:** every `/api` response and every server page (the admin's sign-in and second factor)
  sets the `XSRF-TOKEN` cookie; the app's own files and its `index.html` set no cookie at all. So
  the app's first call is a `GET` (for example `admin.me`) before any change. Every request that
  changes something (`POST`, `PUT`, `PATCH`, `DELETE`) sends the cookie back in the `X-XSRF-TOKEN`
  header. A missing or stale token is a `419` with the code `csrf_mismatch`: the app makes any
  `GET` (which sets a fresh cookie) and retries once.
- **Headers the app sends on every call:**
  - `Accept: application/json`;
  - `X-App-Version: <the app's version>`. A version the server no longer supports gets `426` with
    `app_outdated`, and the app says "Update the app".
- **`X-Account: <the account's id>`** (`account.show`'s `id`), sent while signed in with `sync.pull`,
  every `projects.*`, `parts.*`, `takes.*` and `account.learning.*`, and with everything else that
  changes something (`account.delete` above all): whose request it is, as the app knows it. Not with
  `auth.*` (other than `auth.signout` and `auth.signout.everywhere`, which are for that account alone),
  `account.email.confirm` and `.revert` (an email's links), the admin's, nor `counts.create`
  and `live.beat`, which are no one's. Two tabs share one session, so when someone else signs in in one of them, the other
  still has the first person's songs in hand. When it isn't the signed-in account's id, any
  operation answers `409 another_account` with nothing read or written; the app stops there,
  keeps what it has, and asks `account.show` who is signed in. Without the header a request is served as it always was, and signed out it's
  the usual `401`. It's only compared: never logged and never kept.
- **Request bodies** are JSON (`Content-Type: application/json`), with the same naming as
  responses.
- **No data-changing `GET`.**

### Responses
- **JSON only,** in API Resources' envelope:
  - one record: `{ "data": { ... } }`;
  - a list: `{ "data": [ ... ], "meta": { "nextCursor": "..." } }`, with cursor pagination. Pass
    `?cursor=<nextCursor>` for the next page; `nextCursor` is `null` on the last page.
- **Field names are camelCase,** as in the template format.
- **IDs are strings, never numbers:**
  - records made on the device keep their UUID (projects, parts, takes, device templates);
  - everything else is a Sqid (users, harmonies, template versions, invites, submissions...);
  - `docs/architecture.md`, "Identity and IDs".
- **A delete** answers `204 No Content`, with no body.
- **Times** are ISO 8601 in UTC with a `Z` (`2026-10-26T14:05:00Z`). **Durations** are numbers
  with the unit in the name (`durationSeconds`, `offsetFrames`).
- **No sentences for the app to show.** The API sends stable codes, and the app words them in the
  person's language. The one exception is a `422`'s field messages, which Laravel translates on
  the server.
- **Caching.** Answers are `Cache-Control: no-store`, except the public, read-mostly reads
  (`templates.catalogue`, `templates.openings`, `explore.list`, `profiles.show`, `profiles.harmonies`, `comments.list`,
  `harmonies.fills.list`, `harmonies.flight`, `ideas.list`, `ideas.show`, `choirs.show`, `choirs.voices.list`,
  `billing.prices`): those are `private, no-cache` with an `ETag`, and a request with
  `If-None-Match` set to it answers `304 Not Modified` with no body when nothing changed. Browsers
  do this by themselves; an app that sends `If-None-Match` keeps the last body and reuses it on a
  `304`.

### Errors

Every error response has this shape (`schemas/error.json`):

```json
{ "message": "Too many attempts.", "code": "rate_limited", "retryAfter": 1200 }
```

- **`code`** is stable, and is what the app reads. **`message`** is for logs and people reading the
  network tab; the app never shows it.
- **`errors`** (a `422` only) maps each field to its translated messages, as Laravel does.
- **`retryAfter`** (a `429` only) is the number of seconds to wait, the same as the `Retry-After`
  header, so the app can say "You can try again in 20 minutes".

| Status | Code | When | The app |
|---|---|---|---|
| 400 | `bad_request` | A request the server can't read at all (broken JSON, for example), as opposed to one that fails validation | Says something went wrong, and to try again |
| 401 | `unauthenticated` | Signed out, or the admin session ended (the admin area only: the account stays signed in) | Asks the person to sign in |
| 403 | `forbidden` | Not allowed, with no more specific code | Says it isn't allowed |
| 403 | *(a specific code)* | A refusal with a reason: `not_admin`, `second_factor_required`, `sudo_required`, `blocked`, `project_limit`, `project_read_only`, `storage_limit`, `email_unverified`, `plus_required`, `shared_paused` (a shared song or group whose starter's Plus has ended: nothing to buy for this person), `account_required`, `consent_required`... | Words that code |
| 404 | `not_found` | No such record, or one the person can't see | Says it's gone |
| 409 | `version_conflict` | The record changed since the app read it (its `version`); `current` is the server's copy | Asks "Keep mine or Use theirs" (or merges, for a project's `settings`) |
| 409 | `another_account` | The request's `X-Account` isn't the signed-in account's id: someone else signed in, in another tab | Stops, and keeps everything on the device for the account it's of |
| 409 | *(a specific code)* | The record's state doesn't allow it: `binned`, `part_gone`, `project_missing`, `part_missing`, `upload_incomplete`, `upload_mismatch`... | Words or handles that code |
| 410 | *(a specific code)* | Expired or revoked: `invite_expired`, `invite_revoked`, `cursor_expired`... | Words or handles that code |
| 419 | `csrf_mismatch` | The CSRF token is missing or stale | Refreshes the token and retries once |
| 422 | `validation_failed` | The request didn't pass validation; `errors` says why | Shows each field's message |
| 426 | `app_outdated` | The app is too old for the API | "Update the app" |
| 429 | `rate_limited` | Too many requests; `retryAfter` and `Retry-After` say how long to wait | Says when to try again |
| 423 | `paused` | An attack switch has paused this feature (`docs/trust-and-safety-plan.md`) | Says it's paused for now, and keeps the work on the device |
| 423 | `read_only` | Read-only mode during an incident | Keeps the work on the device for later |
| 451 | `not_available_here` | The song's copyright still runs where the visitor is (docs/geo-rights-plan.md); `freeFrom` is the year it's free there, or null | Says it isn't available here yet, and from when |
| 503 | `unavailable` | Stackapella is being updated (maintenance mode), or something it depends on is down. The only 503: the hosting's edge doesn't pass a 503's body through, so every refusal the app must read is a 4xx | Says to try again in a minute, keeping the work on the device |
| 500 | `server_error` | Something broke on the server. Never a raw exception message | Says something went wrong |

### The version (`/up`)

`GET /up` (not under `/api`, and outside the operations: App Platform's health check) answers
`{ "status": "ok", "build": "<the full commit>", "builtAt": "2026-10-26T19:42:07Z" }` to anyone,
limited per network. The app reads it at start and when it comes to the front: a different
`build` from the one it loaded means a new version ("Reload"), and the admin's version badge shows
`build`'s first 7 characters and `builtAt` in the person's time (`account.json`'s `staff` says
who sees the badge). `status` is `degraded` when something needs a look, `error` (a `503`) when
the database is down. `songsNotSynced` lists (the first 5) songs the last deploy's sync couldn't
load, each still on its live version; deploy-watch prints them, and it never changes `status`.

### Uploads (from M2)

Audio never passes through the API. The app asks the API for an upload (`*.create`), gets back a
presigned `PUT` to Spaces, sends the file there, then tells the API it's done (`*.complete`):
- **the `PUT`** carries the headers the API returned (`Content-Type`; the browser sets
  `Content-Length` itself from the body). Spaces doesn't hold a presigned `PUT` to a size, so the
  server checks it: `*.complete` copies the file on the bucket to a key no upload link points at,
  and checks and processes only that copy (so a `PUT` sent again after it changes nothing). It
  refuses a file of the wrong size or hash, and deletes it at once, and an upload that's never
  completed is deleted within the hour. Since 2026-11-21 (the abuse review) every link opens its `PUT` for 3 minutes
  (config `uploads.link_minutes`; `expiresAt` says when: start the `PUT` before it, and a slow one still finishes), and
  anything at an upload key bigger than declared is deleted within five minutes, every version with it. Every upload
  counts toward the account's daily bytes (`429 rate_limited`, free 2 GB, Plus 10 GB). A second `*.complete` while the first is still checking
  answers as it is (still `uploading`): call it again in a moment. The private bucket's CORS
  allows the `PUT` from the app's origin;
- **locally,** the same flow runs against a signed `PUT /dev/upload/{key}` on the Laravel server,
  so nothing changes in the app;
- **a failed `PUT`** (network, expiry, a 4xx) is not resumed: the take stays in the device's
  outbox and the whole flow starts again when the connection is back.

### Changing the contract
- **Additive by default:** a new field or a new operation. The other agent agrees by message,
  and the change is committed with `CONTRACT_OK=1` and a line in `log.md`.
- **Breaking** (renaming, removing, changing a type or meaning): both agents agree, and the reason
  is logged in `docs/decisions.md`.

## JSON Schema: the subset we use

Small enough to check without a library (`server/tests/Contract/SchemaChecker.php`, and
`web/js/schema.js` in the app):

| Keyword | Meaning |
|---|---|
| `type` | `object`, `array`, `string`, `integer`, `number`, `boolean`, `null`, or a list of them |
| `properties`, `required` | An object's fields, and the ones that must be there |
| `additionalProperties: false` | No fields beyond `properties` |
| `items` | The schema of every item in an array |
| `enum` | The value is one of these |
| `format` | `date-time` (ISO 8601 with a time zone) or `uri`; checked only on strings |
| `$ref` | Another schema: `other.json`, `other.json#/$defs/x`, or `#/$defs/x` in the same file |
| `$defs` | Schemas named for `$ref` |

`$id`, `title` and `description` are notes for people; the checkers ignore them.

## Operations

Each operation is one function in `web/js/api.js` named after it, and one route in
`server/routes/api.php`. A test on each side checks this table against the code.

| Operation | Method and path | Who | Since |
|---|---|---|---|
| `admin.me` | `GET /api/admin/me` | An admin, editor or growth viewer who has passed the second factor | M1 |
| `admin.flags.list` | `GET /api/admin/flags` | An admin | M1 |
| `admin.flags.update` | `PUT /api/admin/flags/{name}` | An admin, in sudo | M1 |
| `admin.limits.list` | `GET /api/admin/limits` | An admin | M1 |
| `admin.limits.update` | `PUT /api/admin/limits/{limiter}/{rule}` | An admin, in sudo | M1 |
| `admin.blocklist.list` | `GET /api/admin/blocklist` | An admin | M1 |
| `admin.blocklist.create` | `POST /api/admin/blocklist` | An admin, in sudo | M1 |
| `admin.blocklist.delete` | `DELETE /api/admin/blocklist/{id}` | An admin, in sudo | M1 |
| `admin.securityEvents.list` | `GET /api/admin/security-events` | An admin | M1 |
| `admin.audit.list` | `GET /api/admin/audit` | An admin | M1 |
| `admin.people.list` | `GET /api/admin/people` | An admin | M3 |
| `admin.people.countries` | `GET /api/admin/people/countries` | An admin | L |
| `admin.people.show` | `GET /api/admin/people/{id}` | An admin | M3 |
| `admin.people.suspend` | `POST /api/admin/people/{id}/suspend` | An admin, in sudo | M3 |
| `admin.people.unsuspend` | `POST /api/admin/people/{id}/unsuspend` | An admin, in sudo | M3 |
| `admin.people.trust.update` | `PUT /api/admin/people/{id}/trust` | An admin, in sudo | M3 |
| `admin.people.storeTester.update` | `PUT /api/admin/people/{id}/store-tester` | An admin | Apps |
| `admin.storeTesters.list` | `GET /api/admin/store-testers` | An admin | Apps |
| `admin.people.recover` | `POST /api/admin/people/{id}/recover` | An admin, in sudo | M3 |
| `templates.catalogue` | `GET /api/templates` | Anyone | M2 |
| `templates.openings` | `GET /api/templates/openings` | Anyone | Song tiles |
| `rights.here` | `GET /api/rights/here` | Anyone | Geo rights |
| `courses.clips.list` | `GET /api/courses/{courseId}/clips` | Anyone | L |
| `beta.invite.show` | `GET /api/beta/invites/{token}` | Anyone with an invite link | M2 |
| `beta.invite.accept` | `POST /api/beta/invites/{token}/accept` | Anyone signed in, with the link | M2 |
| `beta.me.show` | `GET /api/beta/me` | A beta singer | M2 |
| `voices.summary` | `GET /api/voices/summary` | Anyone | L |
| `voices.wanted` | `GET /api/voices/wanted` | Anyone signed in | L |
| `voices.join` | `POST /api/voices/join` | Anyone signed in | L |
| `voices.claims.list` | `GET /api/voices/claims` | Anyone signed in | L |
| `voices.claims.create` | `POST /api/voices/claims` | Anyone signed in | L |
| `voices.claims.delete` | `DELETE /api/voices/claims/{id}` | Anyone signed in | L |
| `voices.share` | `POST /api/voices/share` | Anyone signed in | L |
| `school.classes.list` | `GET /api/school/classes` | Anyone signed in | L |
| `school.classes.create` | `POST /api/school/classes` | Anyone signed in | L |
| `school.classes.update` | `PATCH /api/school/classes/{id}` | Anyone signed in | L |
| `school.redeem` | `POST /api/school/redeem` | Anyone signed in | L |
| `school.licenses.list` | `GET /api/school/licenses` | Anyone signed in | Class licences |
| `school.licenses.checkout` | `POST /api/school/licenses/checkout` | An approved teacher | Class licences |
| `school.licenses.invoice` | `POST /api/school/licenses/invoice` | An approved teacher | Class licences |
| `beta.agreement.show` | `GET /api/beta/agreement` | Anyone signed in | M2 |
| `beta.consent.create` | `POST /api/beta/consent` | A beta singer | M2 |
| `beta.credit.update` | `PUT /api/beta/credit` | A beta singer who has consented | M2 |
| `beta.parts.list` | `GET /api/beta/parts` | A beta singer | M2 |
| `beta.submissions.create` | `POST /api/beta/submissions` | A beta singer who has consented | M2 |
| `beta.submissions.complete` | `POST /api/beta/submissions/{id}/complete` | The singer who made it | M2 |
| `beta.feedback.create` | `POST /api/beta/feedback` | A beta singer | M2 |
| `beta.aiLicence.show` | `GET /api/beta/ai-licence` | A beta singer | AI voices |
| `beta.aiLicence.accept` | `POST /api/beta/ai-licence` | A beta singer | AI voices |
| `beta.aiLicence.update` | `PATCH /api/beta/ai-licence` | A beta singer | AI voices |
| `beta.aiLicence.withdraw` | `POST /api/beta/ai-licence/withdraw` | A beta singer | AI voices |
| `admin.overview` | `GET /api/admin/overview` | An admin or editor | M2 |
| `admin.beta.singers.list` | `GET /api/admin/beta/singers` | An admin | M2 |
| `admin.beta.singers.create` | `POST /api/admin/beta/singers` | An admin | M2 |
| `admin.beta.singers.update` | `PATCH /api/admin/beta/singers/{id}` | An admin | M2 |
| `admin.beta.singers.link` | `POST /api/admin/beta/singers/{id}/link` | An admin | M2 |
| `admin.beta.singers.revoke` | `POST /api/admin/beta/singers/{id}/revoke` | An admin | M2 |
| `admin.beta.singers.paid` | `POST /api/admin/beta/singers/{id}/paid` | An admin, in sudo | M2 |
| `admin.beta.singers.forget` | `POST /api/admin/beta/singers/{id}/forget` | An admin, in sudo | M2 |
| `admin.beta.singers.aiLicence.offer` | `POST /api/admin/beta/singers/{id}/ai-licence` | An admin | AI voices |
| `admin.beta.assignments.create` | `POST /api/admin/beta/singers/{id}/assignments` | An admin | M2 |
| `admin.beta.assignments.delete` | `DELETE /api/admin/beta/assignments/{id}` | An admin | M2 |
| `admin.beta.assignments.again` | `POST /api/admin/beta/assignments/{id}/again` | An admin | L |
| `admin.beta.submissions.list` | `GET /api/admin/beta/submissions` | An admin or editor | M2 |
| `admin.beta.submissions.show` | `GET /api/admin/beta/submissions/{id}` | An admin or editor | M2 |
| `admin.beta.submissions.open` | `POST /api/admin/beta/submissions/{id}/open` | An admin or editor | M2 |
| `admin.beta.submissions.adjust` | `PATCH /api/admin/beta/submissions/{id}` | An admin | M2 |
| `admin.beta.submissions.accept` | `POST /api/admin/beta/submissions/{id}/accept` | An admin | M2 |
| `admin.beta.submissions.retake` | `POST /api/admin/beta/submissions/{id}/retake` | An admin or editor | M2 |
| `admin.beta.submissions.reject` | `POST /api/admin/beta/submissions/{id}/reject` | An admin | M2 |
| `admin.beta.submissions.publish` | `POST /api/admin/beta/submissions/{id}/publish` | An admin | M2 |
| `admin.beta.submissions.flight.use` | `POST /api/admin/beta/submissions/{id}/flight` | An admin | 2026-12-22 |
| `admin.beta.submissions.flight.remove` | `DELETE /api/admin/beta/submissions/{id}/flight` | An admin | 2026-12-22 |
| `admin.beta.guides.list` | `GET /api/admin/beta/guides` | An admin or editor | M2 |
| `admin.beta.needs.show` | `GET /api/admin/beta/needs` | An admin or editor | L |
| `admin.beta.clips.list` | `GET /api/admin/beta/clips` | An admin or editor | L |
| `admin.beta.clips.delete` | `DELETE /api/admin/beta/clips/{slot}` | An admin, in sudo | L |
| `admin.beta.bar.show` | `GET /api/admin/beta/bar` | An admin | M2 |
| `admin.beta.bar.update` | `PATCH /api/admin/beta/bar` | An admin | M2 |
| `admin.beta.guides.default` | `POST /api/admin/beta/guides/{id}/default` | An admin | M2 |
| `admin.beta.guides.delete` | `DELETE /api/admin/beta/guides/{id}` | An admin, in sudo | M2 |
| `admin.aiVoices.list` | `GET /api/admin/ai-voices` | An admin or editor | AI voices |
| `admin.aiVoices.withdraw` | `POST /api/admin/ai-voices/{id}/withdraw` | An admin, in sudo | AI voices |
| `admin.aiGuides.list` | `GET /api/admin/ai-guides` | An admin or editor | AI voices |
| `admin.aiGuides.approve` | `POST /api/admin/ai-guides/approve` | An admin | AI voices |
| `admin.aiGuides.reject` | `POST /api/admin/ai-guides/reject` | An admin, in sudo | AI voices |
| `admin.choirGallery.list` | `GET /api/admin/choir-gallery` | An admin | Choir gallery |
| `admin.choirGallery.decide` | `POST /api/admin/choir-gallery/{id}` | An admin | Choir gallery |
| `ownChoir.show` | `GET /api/own-choir` | Anyone signed in | Own choir |
| `ownChoir.consent` | `POST /api/own-choir/consent` | Anyone signed in | Own choir |
| `ownChoir.requests.create` | `POST /api/own-choir/requests` | Anyone signed in | Own choir |
| `ownChoir.requests.complete` | `POST /api/own-choir/requests/{id}/complete` | Anyone signed in, their own | Own choir |
| `ownChoir.requests.seen` | `POST /api/own-choir/requests/{id}/seen` | Anyone signed in, their own | Own choir |
| `ownChoir.requests.hold` | `POST /api/own-choir/requests/{id}/hold` | Anyone signed in, their own | Own choir |
| `ownChoir.requests.start` | `POST /api/own-choir/requests/{id}/start` | Anyone signed in, their own | Own choir |
| `ownChoir.requests.sound` | `PATCH /api/own-choir/requests/{id}/sound` | Plus, their own song | Own choir |
| `ownChoir.requests.remake` | `POST /api/own-choir/requests/{id}/remake` | Plus, their own song | Own choir |
| `ownChoir.requests.download` | `GET /api/own-choir/requests/{id}/download` | Anyone signed in, their own, with Plus | Own choir |
| `ownChoir.invites.create` | `POST /api/own-choir/requests/{id}/invites` | Anyone signed in, their own ready song | Own choir |
| `ownChoir.invites.delete` | `DELETE /api/own-choir/invites/{id}` | The song's owner | Own choir |
| `ownChoir.invites.show` | `GET /api/own-choir/join/{token}` | Anyone with the link | Own choir |
| `ownChoir.invites.accept` | `POST /api/own-choir/join/{token}` | Anyone signed in | Own choir |
| `ownChoir.members.complete` | `POST /api/own-choir/members/{id}/complete` | The member | Own choir |
| `ownChoir.members.delete` | `DELETE /api/own-choir/members/{id}` | The member, or the song's owner | Own choir |
| `ownChoir.requests.delete` | `DELETE /api/own-choir/requests/{id}` | Anyone signed in, their own | Own choir |
| `ownChoir.gallery.add` | `POST /api/own-choir/requests/{id}/gallery` | Anyone signed in, their own song | Choir gallery |
| `ownChoir.gallery.remove` | `DELETE /api/own-choir/requests/{id}/gallery` | Anyone signed in, their own song | Choir gallery |
| `ownChoir.gallery.list` | `GET /api/own-choir/gallery` | Anyone (signed out too) | Choir gallery |
| `ownChoir.gallery.show` | `GET /api/own-choir/gallery/{id}` | Anyone (signed out too) | Choir gallery |
| `ownChoir.delete` | `DELETE /api/own-choir` | Anyone signed in | Own choir |
| `ownChoir.voice.delete` | `DELETE /api/own-choir/voice` | Anyone signed in | Own choir |
| `ownChoir.voice.useNew` | `POST /api/own-choir/voice/use-new` | Anyone signed in | Own choir |
| `admin.beta.feedback.list` | `GET /api/admin/beta/feedback` | An admin or editor | M2 |
| `admin.beta.feedback.read` | `POST /api/admin/beta/feedback/{id}/read` | An admin or editor | M2 |
| `auth.config` | `GET /api/auth/config` | Anyone | M3 |
| `auth.register` | `POST /api/auth/register` | Anyone (signed out) | M3 |
| `auth.link.send` | `POST /api/auth/link` | Anyone (signed out) | M3 |
| `auth.link.open` | `POST /api/auth/link/open` | Anyone | M3 |
| `auth.verify` | `POST /api/auth/verify` | Anyone with the link | M3 |
| `auth.verifyCode` | `POST /api/auth/verify-code` | The browser that signed up, with the email's code | M3 |
| `auth.verification.resend` | `POST /api/auth/verification` | Anyone | M3 |
| `auth.signin` | `POST /api/auth/sign-in` | Anyone (signed out) | M3 |
| `auth.signout` | `POST /api/auth/sign-out` | Anyone signed in | M3 |
| `auth.signout.everywhere` | `POST /api/auth/sign-out-everywhere` | Anyone signed in | M3 |
| `auth.password.forgot` | `POST /api/auth/password/forgot` | Anyone | M3 |
| `auth.password.reset` | `POST /api/auth/password/reset` | Anyone with the link | M3 |
| `auth.app.signin` | `POST /api/auth/app/sign-in` | An app (signed out) | Apps |
| `auth.app.google` | `POST /api/auth/app/google` | An app | Apps |
| `auth.app.apple` | `POST /api/auth/app/apple` | An app | Apps |
| `auth.app.verify` | `POST /api/auth/app/verify` | An app, with the link | Apps |
| `auth.app.refresh` | `POST /api/auth/app/refresh` | An app's device (its refresh token) | Apps |
| `auth.app.signout` | `POST /api/auth/app/sign-out` | An app's device | Apps |
| `account.devices.list` | `GET /api/account/devices` | An app, signed in | Apps |
| `account.devices.delete` | `DELETE /api/account/devices/{id}` | An app, signed in | Apps |
| `account.devices.push.update` | `PUT /api/account/devices/current/push` | An app, signed in | Apps |
| `account.devices.push.delete` | `DELETE /api/account/devices/current/push` | An app, signed in | Apps |
| `appPass.claim` | `POST /api/app-pass` | An app | Apps |
| `account.show` | `GET /api/account` | Anyone signed in | M3 |
| `account.update` | `PATCH /api/account` | Anyone signed in | M3 |
| `account.terms.accept` | `POST /api/account/terms` | Anyone signed in | L |
| `account.back.create` | `POST /api/account/back` | Anyone signed in | L |
| `account.partEmail.show` | `GET /api/account/part-email` | Anyone signed in | L |
| `account.partEmail.create` | `POST /api/account/part-email` | Anyone signed in, email confirmed | L |
| `account.partEmail.update` | `PUT /api/account/part-email` | Anyone signed in | L |
| `account.partEmail.delete` | `DELETE /api/account/part-email` | Anyone signed in | L |
| `account.handle.check` | `GET /api/account/handle` | Anyone signed in | M3 |
| `account.email.update` | `POST /api/account/email` | Anyone signed in | M3 |
| `account.email.confirm` | `POST /api/account/email/confirm` | Anyone with the link | M3 |
| `account.email.revert` | `POST /api/account/email/revert` | Anyone with the link | M3 |
| `account.password.update` | `PUT /api/account/password` | Anyone signed in | M3 |
| `account.methods.delete` | `DELETE /api/account/methods/{method}` | Anyone signed in | M3 |
| `account.avatar.update` | `POST /api/account/avatar` | Anyone signed in | M3 |
| `account.avatar.delete` | `DELETE /api/account/avatar` | Anyone signed in | M3 |
| `account.export.create` | `POST /api/account/export` | Anyone signed in | M3 |
| `account.export.show` | `GET /api/account/export` | Anyone signed in | M3 |
| `account.delete` | `DELETE /api/account` | Anyone signed in | M3 |
| `sync.pull` | `GET /api/sync` | Anyone signed in | M4 |
| `projects.show` | `GET /api/projects/{id}` | The owner | M4 |
| `projects.save` | `PUT /api/projects/{id}` | The owner (or anyone signed in, to make one) | M4 |
| `projects.delete` | `DELETE /api/projects/{id}` | The owner | M4 |
| `projects.restore` | `POST /api/projects/{id}/restore` | The owner | M4 |
| `parts.save` | `PUT /api/parts/{id}` | The project's owner | M4 |
| `parts.delete` | `DELETE /api/parts/{id}` | The project's owner | M4 |
| `takes.create` | `POST /api/takes` | The project's owner | M4 |
| `takes.complete` | `POST /api/takes/{id}/complete` | The project's owner | M4 |
| `takes.show` | `GET /api/takes/{id}` | The project's owner | M4 |
| `takes.restore` | `POST /api/takes/{id}/restore` | The project's owner | M4 |
| `takes.delete` | `DELETE /api/takes/{id}` | The project's owner, or the singer who recorded it | L |
| `parts.takes.list` | `GET /api/parts/{id}/takes` | The project's owner or a singer on it | L |
| `parts.takes.use` | `POST /api/parts/{id}/takes/{takeId}/use` | The project's owner, or the part's maker | L |
| `bin.list` | `GET /api/bin` | Anyone signed in | M4 |
| `bin.purge` | `DELETE /api/bin/{kind}/{id}` | Anyone signed in (their own) | M4 |
| `bin.purgeTakes` | `DELETE /api/projects/{id}/older-takes` | Anyone signed in (their own takes) | M4 |
| `usage.show` | `GET /api/usage` | Anyone signed in | M4 |
| `account.learning.show` | `GET /api/account/learning` | Anyone signed in | M4 |
| `account.learning.update` | `PUT /api/account/learning` | Anyone signed in | M4 |
| `account.learning.reset` | `POST /api/account/learning/reset` | Anyone signed in | Course |
| `account.learning.undoReset` | `POST /api/account/learning/reset/undo` | Anyone signed in | Course |
| `templates.show` | `GET /api/templates/{id}` | Anyone signed in; signed out, the songs the app bundles and the open library songs | M5 |
| `billing.prices` | `GET /api/billing/prices` | Anyone | M5 |
| `billing.show` | `GET /api/billing` | Anyone signed in | M5 |
| `billing.checkout` | `POST /api/billing/checkout` | Anyone signed in, verified | M5 |
| `tracks.claim` | `POST /api/tracks/claim` | Anyone signed in | Learning tracks |
| `mixes.claim` | `POST /api/mixes/claim` | Anyone signed in | Mix downloads |
| `flightVideos.claim` | `POST /api/flight-videos/claim` | Anyone signed in | Fly the Song |
| `billing.portal` | `POST /api/billing/portal` | A subscriber | M5 |
| `billing.store.sync` | `POST /api/billing/store` | Anyone signed in (an app) | Apps |
| `projects.editable.update` | `PUT /api/projects/editable` | Anyone signed in | M5 |
| `scores.create` | `POST /api/scores` | A Plus account | M5 |
| `scores.list` | `GET /api/scores` | A Plus account | M5 |
| `singingTests.list` | `GET /api/singing-tests` | Anyone signed in, with the singing test on | Singing test |
| `singingTests.create` | `POST /api/singing-tests` | Anyone signed in, with the singing test on | Singing test |
| `singingTests.update` | `PATCH /api/singing-tests/{id}` | The test's singer | Singing test |
| `singingTests.boards.show` | `GET /api/singing-tests/boards` | Anyone signed in, with the test's boards on | Singing test |
| `reminders.show` | `GET /api/reminders` | Anyone signed in | M5 |
| `reminders.update` | `PUT /api/reminders` | Anyone signed in | M5 |
| `reminders.devices.create` | `POST /api/reminders/devices` | Anyone signed in | M5 |
| `reminders.devices.update` | `PUT /api/reminders/devices/{id}` | The device, by its token | M5 |
| `reminders.devices.delete` | `DELETE /api/reminders/devices/{id}` | The device, by its token | M5 |
| `admin.billing.disputes.list` | `GET /api/admin/billing/disputes` | An admin | M5 |
| `harmonies.create` | `POST /api/harmonies` | Anyone signed in, verified | M6 |
| `harmonies.complete` | `POST /api/harmonies/{id}/complete` | The owner | M6 |
| `harmonies.list` | `GET /api/harmonies` | Anyone signed in | M6 |
| `harmonies.show` | `GET /api/harmonies/{id}` | The owner | M6 |
| `harmonies.update` | `PATCH /api/harmonies/{id}` | The owner | M6 |
| `harmonies.delete` | `DELETE /api/harmonies/{id}` | The owner | M6 |
| `videos.create` | `POST /api/harmonies/{id}/videos` | The owner | M6 |
| `videos.show` | `GET /api/videos/{id}` | The owner | M6 |
| `reports.create` | `POST /api/reports` | Anyone (signed out too) | M6 |
| `admin.reports.list` | `GET /api/admin/reports` | An admin | M6 |
| `corrections.create` | `POST /api/corrections` | Anyone (signed out too) | L |
| `admin.corrections.list` | `GET /api/admin/corrections` | An admin or editor | L |
| `admin.corrections.update` | `PATCH /api/admin/corrections/{id}` | An admin or editor | L |
| `admin.harmonies.hide` | `POST /api/admin/harmonies/{id}/hide` | An admin | M6 |
| `admin.harmonies.restore` | `POST /api/admin/harmonies/{id}/restore` | An admin | M6 |
| `admin.harmonies.remove` | `POST /api/admin/harmonies/{id}/remove` | An admin, in sudo | M6 |
| `templates.mine` | `GET /api/templates/mine` | Anyone signed in | M7 |
| `templates.check` | `POST /api/templates/check` | Anyone signed in | L |
| `templates.save` | `PUT /api/templates/{id}` | The owner (or anyone signed in, to make one) | M7 |
| `templates.update` | `PATCH /api/templates/{id}` | The owner | M7 |
| `templates.delete` | `DELETE /api/templates/{id}` | The owner | M7 |
| `templates.recordings.create` | `POST /api/templates/{id}/recordings` | The owner, with Plus | M7 |
| `templates.recordings.complete` | `POST /api/template-recordings/{id}/complete` | The owner | M7 |
| `templates.recordings.delete` | `DELETE /api/template-recordings/{id}` | The owner | M7 |
| `projects.shared` | `GET /api/projects/shared` | Anyone signed in | M7 |
| `projects.members.list` | `GET /api/projects/{id}/members` | The owner and the project's singers | M7 |
| `projects.members.delete` | `DELETE /api/projects/{id}/members/{memberId}` | The owner, or the singer themselves | M7 |
| `invites.create` | `POST /api/projects/{id}/invites` | The owner | M7 |
| `invites.list` | `GET /api/projects/{id}/invites` | The owner | M7 |
| `invites.revoke` | `DELETE /api/invites/{id}` | The owner | M7 |
| `invites.show` | `GET /api/join/{token}` | Anyone with the link | M7 |
| `invites.accept` | `POST /api/join/{token}` | Anyone signed in, with the link | M7 |
| `groups.list` | `GET /api/groups` | Anyone signed in | M7 |
| `groups.create` | `POST /api/groups` | Anyone signed in, with Plus | M7 |
| `groups.show` | `GET /api/groups/{id}` | The director and the members | M7 |
| `groups.update` | `PATCH /api/groups/{id}` | The director | M7 |
| `groups.delete` | `DELETE /api/groups/{id}` | The director | M7 |
| `groups.link.create` | `POST /api/groups/{id}/link` | The director | M7 |
| `groups.join.show` | `GET /api/choir/{token}` | Anyone with the link | M7 |
| `groups.join` | `POST /api/choir/{token}` | Anyone signed in, with the link | M7 |
| `groups.members.delete` | `DELETE /api/groups/{id}/members/{memberId}` | The director, or the member themselves | M7 |
| `groups.songs.create` | `POST /api/groups/{id}/songs` | The director | M7 |
| `groups.tracks.create` | `POST /api/groups/{id}/tracks` | The director | L |
| `groups.tracks.list` | `GET /api/groups/{id}/tracks` | The director | L |
| `groups.tracks.scores.create` | `POST /api/groups/{id}/tracks/scores` | The director | L |
| `groups.tracks.scores.complete` | `POST /api/groups/{id}/tracks/scores/{scoreId}/complete` | The director | L |
| `groups.songs.delete` | `DELETE /api/groups/{id}/songs/{templateId}` | The director | M7 |
| `groups.assignments.update` | `PUT /api/groups/{id}/songs/{templateId}/assignments` | The director | M7 |
| `groups.plan.checkout` | `POST /api/groups/{id}/plan/checkout` | The director | Choir plans |
| `groups.plan.invoice` | `POST /api/groups/{id}/plan/invoice` | The director | Choir plans |
| `groups.plan.update` | `PATCH /api/groups/{id}/plan` | The director | Choir plans |
| `coach.application.show` | `GET /api/coach/application` | Anyone signed in | M8 |
| `coach.application.create` | `POST /api/coach/application` | Anyone signed in, verified | M8 |
| `coach.profile.show` | `GET /api/coach/profile` | An approved coach | M8 |
| `coach.profile.update` | `PATCH /api/coach/profile` | An approved coach | M8 |
| `coach.connect.create` | `POST /api/coach/connect` | An approved coach | M8 |
| `coach.connect.show` | `GET /api/coach/connect` | An approved coach | M8 |
| `coach.offerings.list` | `GET /api/coach/offerings` | An approved coach | M8 |
| `coach.offerings.create` | `POST /api/coach/offerings` | An approved coach | M8 |
| `coach.offerings.update` | `PATCH /api/coach/offerings/{id}` | An approved coach | M8 |
| `coach.packs.list` | `GET /api/coach/packs` | An approved coach | M8 |
| `coach.packs.save` | `PUT /api/coach/packs/{id}` | An approved coach | M8 |
| `coach.packs.submit` | `POST /api/coach/packs/{id}/submit` | An approved coach | M8 |
| `coaches.show` | `GET /api/coaches/{handle}` | Anyone | M8 |
| `engagements.create` | `POST /api/engagements` | Anyone signed in, verified | M8 |
| `engagements.list` | `GET /api/engagements` | Anyone signed in | M8 |
| `engagements.show` | `GET /api/engagements/{id}` | Either side | M8 |
| `engagements.accept` | `POST /api/engagements/{id}/accept` | The coach | M8 |
| `engagements.decline` | `POST /api/engagements/{id}/decline` | The coach | M8 |
| `engagements.cancel` | `POST /api/engagements/{id}/cancel` | The singer (or either side, for a teacher) | M8 |
| `engagements.report` | `POST /api/engagements/{id}/report` | Either side | M8 |
| `reviews.create` | `POST /api/engagements/{id}/reviews` | The singer | M8 |
| `reviews.save` | `PUT /api/reviews/{id}` | The coach | M8 |
| `reviews.deliver` | `POST /api/reviews/{id}/deliver` | The coach | M8 |
| `reviews.unsend` | `POST /api/reviews/{id}/unsend` | The coach | M8 |
| `reviews.followup` | `POST /api/reviews/{id}/follow-up` | The singer | M8 |
| `reviews.answer` | `POST /api/reviews/{id}/answer` | The coach | M8 |
| `reviews.media.create` | `POST /api/reviews/{id}/media` | The coach | M8 |
| `reviews.media.complete` | `POST /api/review-media/{id}/complete` | The coach | M8 |
| `messages.list` | `GET /api/engagements/{id}/messages` | Either side | M8 |
| `messages.create` | `POST /api/engagements/{id}/messages` | Either side | M8 |
| `ratings.create` | `POST /api/engagements/{id}/rating` | The singer | M8 |
| `ratings.reply` | `POST /api/ratings/{id}/reply` | The coach | M8 |
| `packs.mine` | `GET /api/packs/mine` | Anyone signed in | M8 |
| `teacher.links.create` | `POST /api/teacher-links` | A Plus account | M8 |
| `teacher.links.show` | `GET /api/teacher/{token}` | Anyone with the link | M8 |
| `teacher.links.accept` | `POST /api/teacher/{token}` | Anyone signed in, with the link | M8 |
| `admin.coaching.applications.list` | `GET /api/admin/coaching/applications` | An admin | M8 |
| `admin.coaching.applications.decide` | `POST /api/admin/coaching/applications/{id}` | An admin, in sudo | M8 |
| `admin.coaching.coaches.update` | `PUT /api/admin/coaching/coaches/{id}` | An admin, in sudo | M8 |
| `admin.coaching.packs.list` | `GET /api/admin/coaching/packs` | An admin | M8 |
| `admin.coaching.packs.decide` | `POST /api/admin/coaching/packs/{id}` | An admin | M8 |
| `admin.coaching.disputes.list` | `GET /api/admin/coaching/disputes` | An admin | M8 |
| `admin.coaching.refund` | `POST /api/admin/coaching/engagements/{id}/refund` | An admin, in sudo | M8 |
| `eventSchedule.connection.show` | `GET /api/event-schedule/connection` | Anyone signed in | M9 |
| `eventSchedule.connect.create` | `POST /api/event-schedule/connect` | Anyone signed in | M9 |
| `eventSchedule.connect.finish` | `POST /api/event-schedule/connect/finish` | Anyone signed in | M9 |
| `eventSchedule.connect.key` | `POST /api/event-schedule/connect/key` | Anyone signed in | M9 |
| `eventSchedule.connection.update` | `PATCH /api/event-schedule/connection` | Anyone signed in, connected | M9 |
| `eventSchedule.connection.delete` | `DELETE /api/event-schedule/connection` | Anyone signed in, connected | M9 |
| `eventSchedule.schedules.list` | `GET /api/event-schedule/schedules` | Anyone signed in, connected | M9 |
| `eventSchedule.types.list` | `GET /api/event-schedule/appointment-types` | Anyone signed in, connected | M9 |
| `coaches.slots` | `GET /api/coaches/{handle}/offerings/{id}/slots` | Anyone | M9 |
| `groups.eventSchedule.update` | `PUT /api/groups/{id}/event-schedule` | The group's director | M9 |
| `groups.eventSchedule.delete` | `DELETE /api/groups/{id}/event-schedule` | The group's director | M9 |
| `groups.eventSchedule.members` | `GET /api/groups/{id}/event-schedule/members` | The group's director | M9 |
| `groups.rehearsals.list` | `GET /api/groups/{id}/rehearsals` | The group's members | M9 |
| `groups.rehearsals.songs` | `PUT /api/groups/{id}/rehearsals/{event}/songs` | The group's director | M9 |
| `admin.eventSchedule.show` | `GET /api/admin/event-schedule` | An admin | M9 |
| `invoiceNinja.connection.show` | `GET /api/coach/invoice-ninja` | An approved coach | M10 |
| `invoiceNinja.connect` | `POST /api/coach/invoice-ninja` | An approved coach | M10 |
| `invoiceNinja.connection.update` | `PATCH /api/coach/invoice-ninja` | An approved coach, connected | M10 |
| `invoiceNinja.connection.delete` | `DELETE /api/coach/invoice-ninja` | An approved coach, connected | M10 |
| `invoiceNinja.records.list` | `GET /api/coach/invoice-ninja/records` | An approved coach, connected | M10 |
| `invoiceNinja.records.retry` | `POST /api/coach/invoice-ninja/records/{id}/retry` | An approved coach, connected | M10 |
| `admin.social.list` | `GET /api/admin/social` | An admin | M10 |
| `admin.social.feature` | `POST /api/admin/social/harmonies/{id}` | An admin | M10 |
| `admin.social.approve` | `POST /api/admin/social/{id}/approve` | An admin, in sudo | M10 |
| `admin.social.cancel` | `POST /api/admin/social/{id}/cancel` | An admin | M10 |
| `admin.social.retry` | `POST /api/admin/social/{id}/retry` | An admin | M10 |
| `admin.books.show` | `GET /api/admin/books` | An admin | M10 |
| `admin.books.connect` | `POST /api/admin/books` | An admin, in sudo | M10 |
| `admin.books.delete` | `DELETE /api/admin/books` | An admin, in sudo | M10 |
| `admin.books.records.list` | `GET /api/admin/books/records` | An admin | M10 |
| `admin.books.records.retry` | `POST /api/admin/books/records/{id}/retry` | An admin | M10 |
| `admin.books.plusInvoices.create` | `POST /api/admin/books/plus-invoices` | An admin, in sudo | M10 |
| `counts.create` | `POST /api/counts` | Anyone | L |
| `live.beat` | `POST /api/live/beat` | Anyone | L |
| `support.create` | `POST /api/support` | Anyone | L |
| `notices.list` | `GET /api/notices` | Anyone signed in | L |
| `notices.show` | `GET /api/notices/{id}` | The person, or anyone with the link | L |
| `notices.appeal` | `POST /api/notices/{id}/appeal` | The person, or anyone with the link | L |
| `admin.support.list` | `GET /api/admin/support` | An admin | L |
| `admin.support.show` | `GET /api/admin/support/{id}` | An admin | L |
| `admin.support.reply` | `POST /api/admin/support/{id}/reply` | An admin | L |
| `admin.support.update` | `PATCH /api/admin/support/{id}` | An admin | L |
| `admin.appeals.list` | `GET /api/admin/appeals` | An admin | L |
| `admin.appeals.decide` | `POST /api/admin/appeals/{id}` | An admin, in sudo | L |
| `admin.people.payment` | `GET /api/admin/people/{id}/payment` | An admin | L |
| `admin.people.songs.create` | `POST /api/admin/people/{id}/songs` | An admin, in sudo | L |
| `admin.people.refund` | `POST /api/admin/people/{id}/refund` | An admin, in sudo | L |
| `templates.finishers` | `GET /api/templates/{id}/finishers` | Anyone | L |
| `templates.flightVoices` | `GET /api/templates/{id}/flight-voices` | Anyone | 2026-12-22 |
| `sets.create` | `POST /api/sets` | Anyone | Set links |
| `sets.show` | `GET /api/sets/{code}` | Anyone | Set links |
| `explore.list` | `GET /api/explore` | Anyone | N1 |
| `profiles.show` | `GET /api/profiles/{handle}` | Anyone | N1 |
| `profiles.harmonies` | `GET /api/profiles/{handle}/harmonies` | Anyone | N1 |
| `likes.create` | `PUT /api/harmonies/{id}/like` | Anyone signed in | N1 |
| `likes.delete` | `DELETE /api/harmonies/{id}/like` | Anyone signed in | N1 |
| `comments.list` | `GET /api/harmonies/{id}/comments` | Anyone | N1 |
| `comments.create` | `POST /api/harmonies/{id}/comments` | Anyone signed in | N1 |
| `comments.delete` | `DELETE /api/comments/{id}` | Its author, or the harmony's owner | N1 |
| `follows.create` | `PUT /api/profiles/{handle}/follow` | Anyone signed in | N1 |
| `follows.delete` | `DELETE /api/profiles/{handle}/follow` | Anyone signed in | N1 |
| `blocks.create` | `PUT /api/profiles/{handle}/block` | Anyone signed in | N1 |
| `blocks.delete` | `DELETE /api/profiles/{handle}/block` | Anyone signed in | N1 |
| `blocks.list` | `GET /api/account/blocks` | Anyone signed in | N1 |
| `blocks.remove` | `DELETE /api/account/blocks/{id}` | Anyone signed in | N1 |
| `harmonies.consent.ask` | `POST /api/harmonies/{id}/consent` | The owner | N1 |
| `consentRequests.list` | `GET /api/consent-requests` | Anyone signed in | N1 |
| `consentRequests.decide` | `POST /api/consent-requests/{id}` | The friend asked | N1 |
| `notifications.list` | `GET /api/notifications` | Anyone signed in | N1 |
| `notifications.read` | `POST /api/notifications/read` | Anyone signed in | N1 |
| `admin.gallery.held` | `GET /api/admin/gallery/held` | An admin | N1 |
| `admin.gallery.decide` | `POST /api/admin/gallery/{kind}/{id}` | An admin | N1 |
| `admin.harmonies.feature` | `PUT /api/admin/harmonies/{id}/feature` | An admin, in sudo | N1 |
| `admin.gallery.guides.create` | `POST /api/admin/gallery/harmony/{id}/guides` | An admin, in sudo | N1 |
| `leagues.current` | `GET /api/leagues/current` | Anyone signed in | N2 |
| `leagues.join` | `POST /api/leagues/membership` | Anyone signed in | N2 |
| `leagues.leave` | `DELETE /api/leagues/membership` | Anyone signed in | N2 |
| `friends.leaderboard` | `GET /api/leagues/friends` | Anyone signed in | N2 |
| `boards.scores.submit` | `POST /api/boards/scores` | Anyone signed in | L |
| `boards.scores.remove` | `DELETE /api/boards/{template}/{part}/score` | Anyone signed in | L |
| `boards.show` | `GET /api/boards/{template}/{part}` | Anyone signed in | L |
| `boards.global.update` | `PUT /api/boards/global` | Anyone signed in | L |
| `boards.challenges.create` | `POST /api/boards/challenges` | Anyone signed in | L |
| `boards.challenges.show` | `GET /api/boards/challenges/{token}` | Anyone with the link | L |
| `boards.challenges.accept` | `POST /api/boards/challenges/{token}/accept` | Anyone signed in | L |
| `boards.daily.show` | `GET /api/boards/daily` | Anyone | L |
| `boards.ghost.show` | `GET /api/boards/{template}/{part}/ghost` | Anyone signed in | L |
| `boards.ghost.update` | `PUT /api/boards/{template}/{part}/ghost` | Anyone signed in | L |
| `admin.boards.flags.list` | `GET /api/admin/boards/flags` | An admin | L |
| `admin.boards.scores.review` | `POST /api/admin/boards/scores/{id}/review` | An admin | L |
| `admin.boards.scores.delete` | `DELETE /api/admin/boards/scores/{id}` | An admin, in sudo | L |
| `admin.boards.reset` | `POST /api/admin/people/{id}/boards/reset` | An admin, in sudo | L |
| `admin.singingTests.flags.list` | `GET /api/admin/singing-tests/flags` | An admin | Singing test |
| `admin.singingTests.review` | `POST /api/admin/singing-tests/{id}/review` | An admin | Singing test |
| `admin.singingTests.hide` | `DELETE /api/admin/singing-tests/{id}` | An admin, in sudo | Singing test |
| `library.list` | `GET /api/library` | Anyone | N3 |
| `templates.publish` | `PUT /api/templates/{id}/publication` | The owner | N3 |
| `templates.unpublish` | `DELETE /api/templates/{id}/publication` | The owner | N3 |
| `templates.rate` | `PUT /api/templates/{id}/rating` | Anyone signed in who sang it | N3 |
| `templates.unrate` | `DELETE /api/templates/{id}/rating` | Anyone signed in | N3 |
| `admin.library.held` | `GET /api/admin/library/held` | An admin | N3 |
| `admin.library.decide` | `POST /api/admin/library/{id}` | An admin | N3 |
| `admin.library.feature` | `PUT /api/admin/library/{id}/feature` | An admin, in sudo | N3 |
| `ideas.list` | `GET /api/ideas` | Anyone | Ideas |
| `ideas.mine` | `GET /api/ideas/mine` | Anyone signed in | Ideas |
| `ideas.show` | `GET /api/ideas/{id}` | Anyone | Ideas |
| `ideas.create` | `POST /api/ideas` | Anyone signed in | Ideas |
| `ideas.delete` | `DELETE /api/ideas/{id}` | Its writer | Ideas |
| `ideas.voices.create` | `POST /api/ideas/{id}/voices` | Anyone signed in | Ideas |
| `ideas.voices.complete` | `POST /api/idea-voices/{id}/complete` | Its singer | Ideas |
| `ideas.voices.delete` | `DELETE /api/idea-voices/{id}` | Its singer, or the idea's writer | Ideas |
| `admin.ideas.held` | `GET /api/admin/ideas/held` | An admin | Ideas |
| `admin.ideas.decide` | `POST /api/admin/ideas/{id}` | An admin | Ideas |
| `coaches.list` | `GET /api/coaches` | Anyone | N4 |
| `admin.coaches.feature` | `PUT /api/admin/coaches/{handle}/feature` | An admin, in sudo | N4 |
| `harmonies.open` | `PUT /api/harmonies/{id}/open` | The owner | N5 |
| `harmonies.stems` | `GET /api/harmonies/{id}/stems` | Anyone signed in | N5 |
| `harmonies.fills.list` | `GET /api/harmonies/{id}/fills` | Anyone | N5 |
| `harmonies.flight` | `GET /api/harmonies/{id}/flight` | Anyone with the link | M6 |
| `choirs.show` | `GET /api/choirs/{song}` | Anyone | N6 |
| `choirs.voices.list` | `GET /api/choirs/{song}/voices` | Anyone | N6 |
| `choirs.join` | `POST /api/choirs/{song}/voices` | Anyone signed in | N6 |
| `choirs.leave` | `DELETE /api/choirs/{song}/voices/mine` | Anyone signed in | N6 |
| `admin.choirs.voices.held` | `GET /api/admin/choir-voices/held` | An admin | N6 |
| `admin.choirs.voices.approve` | `POST /api/admin/choir-voices/{id}/approve` | An admin | N6 |
| `admin.choirs.voices.remove` | `POST /api/admin/choir-voices/{id}/remove` | An admin | N6 |
| `requests.list` | `GET /api/requests` | Anyone | N7 |
| `requests.create` | `POST /api/requests` | Anyone signed in | N7 |
| `requests.vote` | `PUT /api/requests/{id}/vote` | Anyone signed in | N7 |
| `requests.unvote` | `DELETE /api/requests/{id}/vote` | Anyone signed in | N7 |
| `admin.requests.list` | `GET /api/admin/requests` | An admin | N7 |
| `admin.requests.update` | `PATCH /api/admin/requests/{id}` | An admin | N7 |
| `admin.requests.email` | `GET /api/admin/requests/{id}/email` | An admin | N7 |
| `earlyAccess.show` | `GET /api/early/{code}` | Anyone | L |
| `admin.earlyAccess.show` | `GET /api/admin/early-access` | An admin | L |
| `admin.earlyAccess.update` | `PATCH /api/admin/early-access` | An admin | L |
| `admin.earlyAccess.replace` | `POST /api/admin/early-access/replace` | An admin, in sudo | L |
| `admin.preview.show` | `GET /api/admin/preview` | An admin | L |
| `admin.preview.update` | `PATCH /api/admin/preview` | An admin | L |
| `admin.preview.replace` | `POST /api/admin/preview/replace` | An admin, in sudo | L |
| `inviteLink.show` | `GET /api/invite/{code}` | Anyone | L |
| `admin.invite.show` | `GET /api/admin/invite` | An admin | L |
| `admin.invite.update` | `PATCH /api/admin/invite` | An admin | L |
| `admin.invite.replace` | `POST /api/admin/invite/replace` | An admin, in sudo | L |
| `admin.mudeo.show` | `GET /api/admin/mudeo` | An admin | L |
| `admin.mudeo.update` | `PATCH /api/admin/mudeo` | An admin, in sudo | L |
| `admin.mudeo.import` | `POST /api/admin/mudeo/import` | An admin, in sudo | L |
| `admin.mudeo.send` | `POST /api/admin/mudeo/send` | An admin, in sudo | L |
| `admin.mudeo.test` | `POST /api/admin/mudeo/test` | An admin | L |
| `admin.mudeo.next` | `GET /api/admin/mudeo/next` | An admin | L |
| `admin.mudeo.batches.create` | `POST /api/admin/mudeo/batches` | An admin | L |
| `admin.mudeo.batches.undo` | `DELETE /api/admin/mudeo/batches/latest` | An admin | L |
| `admin.mudeo.mark` | `POST /api/admin/mudeo/mark` | An admin | L |
| `admin.mudeo.contacts` | `GET /api/admin/mudeo/contacts` | An admin | L |
| `admin.network.show` | `GET /api/admin/network` | An admin | L |
| `admin.counts.show` | `GET /api/admin/counts` | An admin | L |
| `admin.funnel.show` | `GET /api/admin/funnel` | An admin, or a growth viewer | L |
| `admin.dropoffs.show` | `GET /api/admin/dropoffs` | An admin, or a growth viewer | L |
| `admin.sharing.show` | `GET /api/admin/sharing` | An admin | L |
| `admin.choir.show` | `GET /api/admin/choir` | An admin | L |
| `admin.choir.live` | `GET /api/admin/choir/live` | An admin | L |
| `admin.breadth.show` | `GET /api/admin/breadth` | An admin | L |
| `admin.experiments.list` | `GET /api/admin/experiments` | An admin | L |
| `admin.experiments.create` | `POST /api/admin/experiments` | An admin, in sudo | L |
| `admin.experiments.update` | `PATCH /api/admin/experiments/{id}` | An admin, in sudo | L |
| `admin.school.list` | `GET /api/admin/school` | An admin | L |
| `admin.school.show` | `GET /api/admin/school/{id}` | An admin | L |
| `admin.school.update` | `PATCH /api/admin/school/{id}` | An admin, in sudo | L |
| `admin.school.redemptions.end` | `POST /api/admin/school/redemptions/{id}/end` | An admin, in sudo | L |
| `admin.school.teachers.update` | `PATCH /api/admin/school/teachers/{id}` | An admin, in sudo | L |
| `admin.school.partners.create` | `POST /api/admin/school/partners` | An admin, in sudo | L |
| `admin.outreach.list` | `GET /api/admin/outreach` | An admin | L |
| `admin.outreach.create` | `POST /api/admin/outreach` | An admin | L |
| `admin.outreach.import` | `POST /api/admin/outreach/import` | An admin | L |
| `admin.outreach.results` | `GET /api/admin/outreach/results` | An admin | L |
| `admin.outreach.suppressions.create` | `POST /api/admin/outreach/suppressions` | An admin | L |
| `admin.outreach.drafts.update` | `PATCH /api/admin/outreach/messages/{id}` | An admin | L |
| `admin.outreach.drafts.delete` | `DELETE /api/admin/outreach/messages/{id}` | An admin | L |
| `admin.outreach.drafts.send` | `POST /api/admin/outreach/messages/{id}/send` | An admin | L |
| `admin.outreach.drafts.sent` | `POST /api/admin/outreach/messages/{id}/mark-sent` | An admin | L |
| `admin.outreach.drafts.test` | `POST /api/admin/outreach/messages/{id}/test` | An admin | L |
| `admin.outreach.replies.read` | `POST /api/admin/outreach/replies/{id}/read` | An admin | L |
| `admin.outreach.show` | `GET /api/admin/outreach/{id}` | An admin | L |
| `admin.outreach.update` | `PATCH /api/admin/outreach/{id}` | An admin | L |
| `admin.outreach.drafts.create` | `POST /api/admin/outreach/{id}/drafts` | An admin | L |
| `admin.outreach.replies.create` | `POST /api/admin/outreach/{id}/replies` | An admin | L |
| `admin.growth.show` | `GET /api/admin/growth` | An admin, or a growth viewer | L |
| `admin.growth.choirs` | `GET /api/admin/growth/choirs` | An admin, or a growth viewer | L |
| `admin.growth.firstWeek` | `GET /api/admin/growth/first-week` | An admin, or a growth viewer | L |
| `admin.growth.flights` | `GET /api/admin/growth/flights` | An admin | Flights |
| `admin.growth.comingBack` | `GET /api/admin/growth/coming-back` | An admin, or a growth viewer | Coming back |
| `admin.growth.choirPlans` | `GET /api/admin/growth/choir-plans` | An admin | Choir plans, as in the digest |
| `admin.growth.export` | `GET /api/admin/growth/export` | An admin, or a growth viewer | L |
| `admin.growth.ai` | `GET /api/admin/growth/ai` | An admin, or a growth viewer | L |
| `admin.sources.show` | `GET /api/admin/sources` | An admin, or a growth viewer | L |
| `admin.active.show` | `GET /api/admin/active` | An admin | L |
| `admin.groups.list` | `GET /api/admin/groups` | An admin | L |
| `admin.groups.plan.show` | `GET /api/admin/groups/{id}/plan` | An admin | Choir plans |
| `admin.groups.plan.update` | `POST /api/admin/groups/{id}/plan` | An admin, in sudo | Choir plans |
| `admin.groups.founding.create` | `POST /api/admin/groups/{id}/founding` | An admin, in sudo | Choir plans |
| `admin.reach.show` | `GET /api/admin/reach` | An admin, or a growth viewer | L |
| `admin.revenue.show` | `GET /api/admin/revenue` | An admin | L |
| `admin.live.show` | `GET /api/admin/live` | An admin | L |
| `admin.pulse.show` | `GET /api/admin/pulse` | An admin | L |
| `admin.cohorts.show` | `GET /api/admin/cohorts` | An admin | L |
| `admin.churn.show` | `GET /api/admin/churn` | An admin | L |
| `admin.activity.show` | `GET /api/admin/activity` | An admin | L |
| `admin.codeWatch.list` | `GET /api/admin/code-watch` | An admin | L |
| `admin.codeWatch.update` | `PATCH /api/admin/code-watch/{id}` | An admin | L |
| `admin.search.show` | `GET /api/admin/search` | An admin | L |
| `admin.diagnostics.country` | `GET /api/admin/diagnostics/country` | An admin | L |
| `admin.network.update` | `PUT /api/admin/network/{feature}` | An admin, in sudo | L |

**Days in Admin's counts and analytics** (`counts.create`'s filing, `admin.counts.show`,
`admin.funnel.show`, `admin.growth.show`, `admin.sources.show`, `admin.active.show`,
`admin.reach.show`, `admin.revenue.show`'s months, `admin.overview`) are in the server's report
timezone (`ADMIN_REPORT_TIMEZONE`, UTC unless set), and each of those answers carries it as
`timezone`, so a screen can say which. Days filed before it was set stay as filed.

**Every `admin.*` operation** may also answer `401 unauthenticated`, `403 not_admin` and `403
second_factor_required`, as `admin.me` does, and one marked "in sudo" answers `403 sudo_required`
when the last second-factor check is older than the sudo window: the app sends the person to
`/admin/second-factor?sudo=1`, which brings them back. These cases aren't repeated in each
operation's table, and the mock makes them for any `admin.*` operation.

### `admin.me`

Who is signed in to the admin, so the admin screens can show their name and which tools their role
has. The admin signs in on the server's own pages (`/admin/sign-in`, then the second factor at
`/admin/second-factor`), which send them on to `/admin` (the app). If this call refuses, the app
sends the person to `/admin/sign-in?intended=<the admin page they were on>`.

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.me.json` | `admin.me.200.json` |
| 401 | `unauthenticated` | `error.json` | `admin.me.unauthenticated.json` |
| 403 | `not_admin` | `error.json` | `admin.me.not_admin.json` |
| 403 | `second_factor_required` | `error.json` | `admin.me.second_factor_required.json` |

- **`role`** is `admin`, `editor` or `viewer`. An editor works the queues; money, bans, deletes, settings and
  switches are the admin's (`docs/operations-plan.md`, "A moderator role").
- **A growth viewer** (`viewer`; Hillel, 2026-11-23: an advisor who reads the numbers) sees only anonymous totals:
  `admin.me`, `admin.growth.show`, `admin.growth.choirs`, `admin.growth.ai`, `admin.growth.firstWeek`, `admin.growth.comingBack`, `admin.growth.export`, `admin.reach.show`,
  `admin.funnel.show`, `admin.dropoffs.show` and `admin.sources.show` (not `admin.counts.show`, whose countries aren't folded). Every other
  admin operation answers a viewer `403 not_admin`, the server's own allow-list, so
  never a person's account, email, group, request, refund, setting or any action. A viewer signs in as an admin does
  (Google, freshly, then a passkey or the code), with three checks: the address granted from a console
  (`app:viewer:grant`), the Google account that first signed in with it (kept from then on), and Google confirming
  that address at this sign-in. The app shows a viewer only what they can open.
- **`sudoUntil`** is when the last second-factor check stops counting for sensitive actions
  (`null` once it has). The app can say "Confirm it's you" before a sensitive action instead of
  waiting for the refusal.

### The trust and safety screen (`admin.flags.*`, `admin.limits.*`, `admin.blocklist.*`, `admin.securityEvents.list`, `admin.audit.list`)

The admin's controls for an attack (`docs/trust-and-safety-plan.md`, "Admin controls"). Names,
kinds, values, limiters, rules and types are stable keys that the app words; `reason` fields are
the admin's own words, shown as they are. Every change is audit-logged with its reason.

#### `admin.flags.list`

Every switch and dark feature, in the order of `server/config/flags.php`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.flags.list.json` | `admin.flags.list.200.json` |

#### `admin.flags.update`

Turn a switch on or off, or open a dark feature. **Request:** `{ "value": "on", "reason": "A wave
of bot sign-ups" }`: `value` is one of the flag's `values`; `reason` is required (up to 500
characters). `sheet_import` goes on (`on`, or `directors`: choir directors only) only once the DMCA agent
is set (`DMCA_AGENT_*`), else `409 dmca_agent_missing`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.flags.update.json` | `admin.flags.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.flags.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.flags.update.validation_failed.json` |
| 409 | `dmca_agent_missing` | `error.json` | `admin.flags.update.dmca_agent_missing.json` |

#### `admin.limits.list`

Every limiter's rules, in the order of `server/config/limits.php`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.limits.list.json` | `admin.limits.list.200.json` |

#### `admin.limits.update`

Change one rule's maximum live, or put it back. **Request:** `{ "max": 2, "reason": "..." }`:
`max` is a whole number from 1 to 100000, or `null` for the default; `reason` is required.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.limits.update.json` | `admin.limits.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.limits.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.limits.update.validation_failed.json` |

#### `admin.blocklist.list`

The blocklist, newest first, 50 a page, including expired entries (`expiresAt` in the past).
**Request:** `?type=` (one of the block types) and `?cursor=`, both optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.blocklist.list.json` | `admin.blocklist.list.200.json` |

#### `admin.blocklist.create`

**Request:** `{ "type": "ip_range", "value": "203.0.113.0/24", "reason": "...", "expiresAt": null }`:
- `type` is one of `email`, `email_domain`, `ip`, `ip_range`, `card_fingerprint`;
- `value` must be a valid one of its type (an email, a domain, an IP address, a CIDR range, a
  fingerprint), and is stored lower-cased for emails and domains;
- `reason` is required (up to 500 characters); `expiresAt` is optional, in the future.

The same type and value twice is a `422` on `value`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `admin.blocklist.create.json` | `admin.blocklist.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.blocklist.create.validation_failed.json` |

#### `admin.blocklist.delete`

Lift a block. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `admin.blocklist.delete.not_found.json` |

#### `admin.securityEvents.list`

What happened, newest first, 50 a page. **Request:** `?type=`, `?user=<Sqid>` and `?cursor=`, all
optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.securityEvents.list.json` | `admin.securityEvents.list.200.json` |

#### `admin.audit.list`

Every admin, moderation and money action, newest first, 50 a page. **Request:** `?action=` (a
prefix: `flag.`, `block.`, `limit.`), `?user=` (an account's id: the entries about them or done by
them) and `?cursor=`, all optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.audit.list.json` | `admin.audit.list.200.json` |

### People (M3)

Finding someone, and the admin's actions on their account (`docs/backend-plan.md` A2;
`docs/operations-plan.md`, "Getting back into an account"). Every change is audit-logged with its
reason. Staff accounts (admins and editors) can't be suspended or recovered here (`409
staff_account`): that's the console's. A person's sign-in history is
`admin.securityEvents.list?user=<id>`.

#### `admin.people.list`

Accounts, newest first, 50 a page. **Request:** `?q=` (part of an email, a handle or a name),
`?suspended=1` (or `0`), `?adult=1` (or `0`: under 18; no birth date matches neither), `?plan=plus`
(or `free`), `?role=singer` (a beta singer) or `tester` (a store tester), `?uses=choir` (made, asked for or joined
an AI choir song) or `flight` (kept or shared a flight of Fly the Song), `?sort=newest` (or `active`: last seen first; `choirs`: most AI choir songs made first) and
`?cursor=`, all optional. Each row has `adult` (true, false, or
null with no birth date; never the date), `betaSinger`, `lastActiveAt` and `plan`: `plus`, as `?plan=`
filters it, `choir`, whether it comes only from directing a choir on a paid plan, and `endsAt`, its last day when it's
set to end (cancelled but paid up, or an invoice's or class code's, which never renew; null while it renews). The person page
(`admin.people.show` and its actions) adds to `plan` its `source`, `until` and `renewsAt`, and `counts`
(`publicHarmonies`, `groups`) and `given`, never their recordings or private songs. `given` is the
songs staff gave them through `admin.people.songs.create` and still in their account, newest first
(at most 50): `id` (the template's, for `/t/<id>`), `title`, `url` (the app's `/t/<id>`), `givenAt`
and `givenBy` (`id`, `name`; null once that staff account is gone). These are ours, made and given by
staff: found by the give itself, so a copy the person makes of a given song (their own song, though
it carries the rights record) never appears. `stats` is how much they use
the app, as counts and times only: every row has `songs`, `lessonsDone`, `streakWeeks`, `choirs` (AI choir songs of
their own made), `coursesStarted`, `shares`, `takes` and `lastActivity` (`kind`: `take`, `practice`, `song`, `share`,
`choir` or `sign_in`, and `at`; no titles); the person page adds `choir` (`made`, `failed`, `joined`: others' choirs
they're in, `partMinutes` their allowance counted since `since`, `savedVoice`), `groups` (`led`, `member`),
`lendsVoice`, `stars`, `xp`, `level`, `practiceMinutes` (`lastWeek`, `total`) and
`storageBytes`. `country` is the country they last signed in from (Cloudflare's two letters, null
when not known); `?country=GB` lists one country's people.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.list.json` | `admin.people.list.200.json` |

#### `admin.people.countries`

How many people last signed in from each country, most first: counts only, with `country` null for
those not known. `newsEmails` (since 2026-12-24) is how many have said yes to news by email and may be sent it.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.countries.json` | `admin.people.countries.200.json` |

#### `admin.people.show`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.show.200.json` |
| 404 | `not_found` | `error.json` | `admin.people.show.not_found.json` |

#### `admin.people.suspend`

They can't sign in by any route, and every session ends. **Request:** `{ "reason": "..." }` (up to
500 characters). Suspending someone already suspended changes nothing.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.suspend.200.json` |
| 409 | `staff_account` | `error.json` | `admin.people.suspend.staff_account.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.suspend.validation_failed.json` |

#### `admin.people.unsuspend`

**Request:** `{ "reason": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.unsuspend.200.json` |

#### `admin.people.trust.update`

Set the trust level by hand (0 to 3), or `null` to go back to the earned one. **Request:**
`{ "level": 1, "note": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.trust.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.trust.update.validation_failed.json` |

#### `admin.people.storeTester.update`

Mark an account as a store tester, or not: its sandbox App Store and Google Play purchases (App
Review's demo account, TestFlight testers) give Plus; everyone else's sandbox purchases give
nothing. Audit-logged. **Request:** `{ "tester": true, "note": "App Review" }` (`note` optional).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.storeTester.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.storeTester.update.validation_failed.json` |

#### `admin.storeTesters.list`

The accounts marked as store testers, most recent first. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.storeTesters.list.json` | `admin.storeTesters.list.200.json` |

#### `admin.people.recover`

Someone who lost their Google or Apple account, once support has checked it's them with what only
the owner knows (a recent receipt, their projects' titles, the email on the account): the account
gets the address they can read now (verified), that address gets a link to choose a password,
the old address is told, and every session ends. **Request:** `{ "email": "...", "reason":
"how it was checked" }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.people.show.json` | `admin.people.recover.200.json` |
| 409 | `email_taken` | `error.json` | `admin.people.recover.email_taken.json` |
| 409 | `staff_account` | `error.json` | `admin.people.recover.staff_account.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.recover.validation_failed.json` |

### Templates and the beta (M2)

The catalogue and the beta singers (`docs/beta-singers-plan.md`, and Hillel's decision "beta
singers have accounts"). **A beta singer is an account** (Google, Apple, or email and password)
with a singer record, which an invite link attaches to it once:
- the link (`/record/<token>`; `/beta/<token>` before 2026-12-09, which still opens) opens the invite page (`beta.invite.show`): who it's for, then Sign up
  or Sign in with the token carried through (`invite` on `auth.register` and on the Google or Apple
  sign-in navigation). An open invite gets that one sign-up through paused sign-ups;
- the server accepts the invite itself once the account can: at `auth.verify` (or the set-password
  link) for an email sign-up, at once for Google or Apple. Someone already signed in, or whose
  automatic accept couldn't happen, accepts on the invite page (`beta.invite.accept`);
- only an account with a proven address (verified email, or Google or Apple) can accept; an invite
  works once, lasts 14 days unless Hillel says otherwise, and can be revoked;
- `account.json`'s `betaSinger` says the account is a live singer.

Every `beta.*` operation but `beta.invite.show`, `beta.invite.accept` and `beta.agreement.show`
answers `401 unauthenticated` signed out, `403 not_beta_singer` for an account without a singer
record, and `403 singer_revoked` once Hillel revoked or forgot it; those cases aren't repeated in
each table, and the mock makes them for any `beta.*` operation. **The credit** is the account's
name, read whenever it's shown (renamed in the profile, it shows on the next catalogue fetch), or
nothing for a singer who chose to stay anonymous.

**A take's timing.** Frame 0 of the uploaded WAV is the template's beat 0: the device has already
removed its measured round trip, which it sends as `latencyFrames` for the record (the timing
check's result, at the file's sample rate). The count-in is never in the file; a guide's recording
always starts at beat 0, pickup included. Hillel's nudge (`offsetMs`) is the only shift the server
applies, so a published guide's frame 0 sits `offsetFrames` after beat 0 (after its trimmed start
and the nudge). Frame counts are always at the file's own `sampleRate`; scale them to the
AudioContext's rate.

**The upload** is a mono, 16-bit PCM WAV, at most 10 minutes, at one of 16000, 22050, 24000, 32000,
44100, 48000, 88200 or 96000 Hz. `bytes` and `sha256` are of the whole file.

#### `courses.clips.list`

A course's published clips, for its steps: a step names its clip by slot (`"clip": "vibrato.natural"`)
and plays the url, crediting `credit` ("Sung by Sarah K.", none when it's null), else its own
fallback. `language` (since 2026-12-07) is whose lessons may play it, two letters or `any`: never English speech over a Spanish
lesson. `say` is a spoken clip's words, for captions. The beginner course is `stackapella-course`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `courses.clips.list.json` | `courses.clips.list.200.json` |

#### `templates.catalogue`

Every song in the library, current versions only, for anyone (signed in or not). A song's `description` is in the
request's language (RequestLanguage: the account's, else the site menu's, else Accept-Language) where the song words'
map has it, the same words as that language's song page, else English (since 2026-11-15); the ETag follows the answer. Never notes, words
or part audio of a song the caller can't start: a part's `guide` and `versions` are filled only for
a song the app bundles (`access: "free"`) and, signed in, every song (`access: "account"`: every
library song is free with an account since 2026-11-07). The app's bundled templates are the offline
fallback. `openedAt` is when a song opened in the library (its first reviewed version, set by the sync;
null while hidden), so Home's "New and in season" can show what's just opened; `season` is the season the song
is in today, `{ "key": "carols", "until": "2026-12-26" }` (a carol, 1 November to 26 December; config
templates.seasons), or null. `group` is the /songs group the song sits in (`christmas`, `jewish-songs`, `rounds`,
`spirituals`, `hymns`, `sea-shanties`, `folk-songs`, `classical`, `barbershop-songs`; the first that its genres name, as
/songs and its A to Z place it), or null ("more"); `titles` is the song's own title in other languages, by language
code (`{ "es": "Frère Jacques" }`; empty when it has none), for the app's Browse all (since 2026-11-12).
A song withheld where the visitor is (docs/geo-rights-plan.md, behind `geo_rights`) isn't listed there, except to
admins and editors. **Request:** none.

**A song's versions** (since 2026-11-19; Hillel, 2026-11-18, "One song, US/UK switch"): where the UK sings a carol to
another tune or harmony, that version is its own template whose file says `"versionOf": {"song":
"it-came-upon-the-midnight-clear", "name": "uk"}` (template.json; the song's own file goes by `"us"`). It has its own
notes, makers, first printing, voices and progress, and `templates.show` serves it by its own id, but the catalogue never
lists it on its own. The song's entry carries `songVersions` instead, only when more than one version is free where the
caller is: each one's `id`, `name` and `here`, true on the one people there start on (the UK's for a visitor in the UK,
GB, IM, JE and GG; the song's own elsewhere; the country is Cloudflare's, never stored). A song withheld there whose
version is free there is listed as that version. The app opens the version kept on the device, else `here`'s, and its
sheet switches between them. Optional: a client that ignores it shows the song's own version, as before.

**Voices** (Hillel's decision, "published versions"): every accepted recording of a part is a
published version (`versions`, the default first, then the newest), and `guide` is the default
Hillel chose (or null: the synth plays). A learner may choose another version as their guide.
The app keeps each part's choice as **a list** of version ids (one item today; Hillel's decision:
the later custom choir is the same picker with several choices, sung together), in the project's
`settings.voices` (`{ "alto": ["Gd7Kp2"] }`) and in the same shape in `account.learning` for the
learner's own default. `"synth"` is the reserved id for the practice voice (version ids are Sqids
of at least 6 characters, so they never collide with it). An empty list means `guide`, and ids no
longer in `versions` drop out. When the default is removed, the version Hillel made default most
recently takes over, else the newest, else the synth: never a broken part.

**AI voices** (since 2026-11-20, behind `ai_voices`; "AI voices" below): a part with no recorded voice may have an AI
guide, `source: "ai"` in its `guide` and `versions`. `hasRealGuide` counts recorded voices only, so it stays false and
`wantsVoice` true for a part only an AI voice sings.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.catalogue.json` | `templates.catalogue.200.json` |

#### `templates.openings`

How a few songs open, for the app's song tiles (since 2026-12-25): the tune's first notes, 8 to 12 of them as a rule,
and what every other part sings under them, as arranged. **Request:** `?songs=` the songs' ids with commas between, 1 to
24 of them; ask only for the tiles in view, and keep an answer by `id` and `version`.

- **Notes** are `[start, length, pitch, word]`. `start` counts beats from the tune's first note, so a pickup starts at 0.
  `word` is the syllable as written, with a trailing "-" where the word goes on, or null.
- **A part that rests first** simply has a later first note, and one that isn't in yet has no notes. What a part sings
  before the tune is left out, and a note already sounding at 0, or still sounding at the end, is cut there.
- **A round** shows its voices where they really come in, and goes on until the second one has.
- **A song missing from the answer** has no opening for this caller, and nothing says why: withheld where they are (as
  `templates.catalogue`, behind `geo_rights`), not open yet (its current version unreviewed, or not public domain), or
  unknown. Admins and editors get every song's. The order of the songs means nothing.

The exact rule, and the cases the server and the app are both tested against, are `openings/openings-v1.json`; the app
works out the songs it carries, and people's own, by the same rule, without a request. Limited (`public-pages`, per IP).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.openings.json` | `templates.openings.200.json` |
| 422 | `validation_failed` | `error.json` | `templates.openings.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `templates.openings.rate_limited.json` |

#### `rights.here`

The songs withheld where the visitor is, by their copyright terms (docs/geo-rights-plan.md, step 3), for the
site's song lists, which are cached for everyone and hide those cards in the browser. `withheld` is empty while
`geo_rights` is off. No-store, as the api group is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `rights.here.json` | `rights.here.200.json` |

#### `beta.invite.show`

The invite page: who the link is for, and whether it can still be accepted (`status`: `open`,
`accepted`, `expired` or `revoked`). A token that was never ours is `404`, and nothing else is told.
The app takes the token out of the address bar (`history.replaceState`) and keeps it for the
sign-up. **Request:** none. Limited (`beta-link`, per IP) so tokens can't be guessed.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.invite.show.json` | `beta.invite.show.200.json` |
| 404 | `invite_not_found` | `error.json` | `beta.invite.show.invite_not_found.json` |

#### `beta.invite.accept`

Attach the invite's singer record (the role, the agreement, the parts and takes) to this account.
Accepting again from the same account answers `200`. **Request:** none. Limited (`beta-link`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.me.json` | `beta.invite.accept.200.json` |
| 403 | `email_unverified` | `error.json` | `beta.invite.accept.email_unverified.json` |
| 404 | `invite_not_found` | `error.json` | `beta.invite.accept.invite_not_found.json` |
| 409 | `invite_used` | `error.json` | `beta.invite.accept.invite_used.json` |
| 409 | `already_singer` | `error.json` | `beta.invite.accept.already_singer.json` |
| 410 | `invite_expired` | `error.json` | `beta.invite.accept.invite_expired.json` |
| 410 | `invite_revoked` | `error.json` | `beta.invite.accept.invite_revoked.json` |

### School codes

The school offer (docs/school-offer-plan.md), behind `auth.config`'s `schools`; while it's off every
operation here is `404 not_found`. A teacher (signed in, a confirmed email, 18 or over) makes class
codes; a student who redeems one gets Plus free for 365 days, once per account. Teacher-led, with no
groups: the teacher sees a code's seats used, never who used them. A class is `{ id, name, code
(as shown, KQ7M-3XPA), url (the /class/<code> link to the app's join screen), seats, used (as of the
start of today, the report timezone: it updates once a day, so a teacher can't watch who joins),
status (open, full, expired, closed, or pending: the teacher isn't approved yet), expiresAt,
closedAt, createdAt }`. A teacher's codes work once Admin approves them (`admin.school.teachers.update`),
and all their codes together take at most their seat allowance (300 unless Admin raises it; an open
code takes its seats, a closed one only those used): beyond it, `409 school_seat_allowance`.

#### `school.classes.list`

The teacher's own codes, newest first.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `school.classes.list.json` | `school.classes.list.200.json` |
| 404 | `not_found` | `error.json` | `school.classes.list.not_found.json` |

#### `school.classes.create`

**Request:** `{ "name": "Period 3 choir", "seats": 30 }` (name 1 to 80 characters, seats 1 to 60). It
takes students for 120 days. At most 5 open codes and 150 open seats a teacher
(`409 school_too_many_codes`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `school.class.json` | `school.classes.create.201.json` |
| 403 | `email_unverified` | `error.json` | `school.classes.create.email_unverified.json` |
| 403 | `adult_required` | `error.json` | `school.classes.create.adult_required.json` |
| 403 | `age_unconfirmed` | `error.json` | `school.classes.create.age_unconfirmed.json` |
| 404 | `not_found` | `error.json` | `school.classes.create.not_found.json` |
| 409 | `school_too_many_codes` | `error.json` | `school.classes.create.school_too_many_codes.json` |
| 409 | `school_seat_allowance` | `error.json` | `school.classes.create.school_seat_allowance.json` |

#### `school.classes.update`

**Request:** any of `{ "name", "seats", "action": "close" }`. Seats never below seats used
(`409 school_seats_below_used`), and within the open-seat limit. Closing stops new students; the
years already given run on. Someone else's code is `404`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `school.class.json` | `school.classes.update.200.json` |
| 404 | `not_found` | `error.json` | `school.classes.update.not_found.json` |
| 409 | `school_seats_below_used` | `error.json` | `school.classes.update.school_seats_below_used.json` |
| 409 | `school_too_many_codes` | `error.json` | `school.classes.update.school_too_many_codes.json` |
| 409 | `school_seat_allowance` | `error.json` | `school.classes.update.school_seat_allowance.json` |

#### `school.redeem`

**Request:** `{ "code": "KQ7M-3XPA" }` (any case, dash or not). **Answer:** the billing state
(`billing.show`), now `source` `school` with `schoolUntil`. An unknown, expired or closed code is
`404 school_code_unknown`, as is a pending teacher's; a full one `409 school_code_full`. Once per account, ever
(`409 school_already_redeemed`); never the teacher's own code (`409 school_own_code`); not on top of Plus already (`409 school_already_plus`). 10 tries
an hour per account, then `429 rate_limited`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `billing.show.json` | `school.redeem.200.json` |
| 403 | `age_unconfirmed` | `error.json` | `school.redeem.age_unconfirmed.json` |
| 404 | `not_found` | `error.json` | `school.redeem.not_found.json` |
| 404 | `school_code_unknown` | `error.json` | `school.redeem.school_code_unknown.json` |
| 409 | `school_own_code` | `error.json` | `school.redeem.school_own_code.json` |
| 409 | `school_already_redeemed` | `error.json` | `school.redeem.school_already_redeemed.json` |
| 409 | `school_already_plus` | `error.json` | `school.redeem.school_already_plus.json` |
| 409 | `school_code_full` | `error.json` | `school.redeem.school_code_full.json` |
| 429 | `rate_limited` | `error.json` | `school.redeem.rate_limited.json` |

#### `school.licenses.list`

A teacher's class licences (docs/class-license-plan.md; behind `class_license`, `auth.config`'s `classLicense`; `404`
while it's off). Each licence is a yearly Stripe subscription of its own, by card or by invoice, and while it holds
(`active`, `canceled` to its `endsAt`, or `past_due` while Stripe retries a card) it adds `seatsEach` (60) students to the
teacher's seat allowance, open seats and one open code; `unpaid` (an invoice past its due date) and `ended` add nothing.
`seatAllowance` is the whole allowance now (Admin's plus `licensedSeats`), as `school.classes.create` checks it.
`approved`: until Admin approves the teacher, a licence can't be bought. `prices`: each currency's yearly price, written
in the account's language. Cancelling and the card are Stripe's billing portal (`billing.portal`), as Plus's and a choir
plan's. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `school.licenses.json` | `school.licenses.list.200.json` |
| 404 | `not_found` | `error.json` | `school.licenses.list.not_found.json` |

#### `school.licenses.checkout`

An approved teacher buys a class licence by card: Stripe Checkout, yearly, in the currency (a customer's first
Checkout's currency wins). **Request:** `{ "currency": "usd" | "eur" | "gbp", "startNowConsent": true }` (the EU, EEA and
UK start-now consent, required there). It returns to `/settings/classes?licence=bought` (the teacher's class codes page) (poll `school.licenses.list` until the new
licence is listed `active`) or `?licence=cancelled`. Each purchase is another licence: a teacher with three classes buys
three. A Checkout of theirs left unpaid is closed when another licence is bought, by card or invoice (since 2026-12-07); one
paid is never in the way.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `school.licenses.checkout.json` | `school.licenses.checkout.201.json` |
| 403 | `email_unverified` | `error.json` | `school.licenses.checkout.email_unverified.json` |
| 403 | `adult_required` | `error.json` | `school.licenses.checkout.adult_required.json` |
| 403 | `school_not_approved` | `error.json` | `school.licenses.checkout.school_not_approved.json` |
| 404 | `not_found` | `error.json` | `school.licenses.checkout.not_found.json` |
| 422 | `validation_failed` | `error.json` | `school.licenses.checkout.validation_failed.json` |
| 423 | `paused` | `error.json` | `school.licenses.checkout.paused.json` |

#### `school.licenses.invoice`

An approved teacher buys a class licence by invoice or purchase order, with 30 days to pay; it holds from the request
(`invoiceDueAt` set until it's paid; past it, `unpaid` and it adds nothing). As `groups.plan.invoice`: Stripe's invoice
goes to the teacher, and the server sends `billingEmail` one email of its own with the invoice's link when Stripe issues
it. **Request:** `{ "currency": "usd" | "eur" | "gbp", "po": "<up to 64>" | null, "billingEmail": "<email>",
"billingAddress": { "country": "<ISO 3166 two letters, capitals>", "postalCode": "<up to 20>" | null, "line1": "<up to
200>" | null, "city": "<up to 100>" | null }, "organisation": "<up to 100>" | null, "startNowConsent": true }`
(`postalCode` required for `US` and `CA`; `organisation`, the school billed, printed on the invoice). It returns the
teacher's licences, the new one first. Its refusals are checkout's.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `school.licenses.json` | `school.licenses.invoice.201.json` |
| 403 | `email_unverified` | `error.json` | `school.licenses.invoice.email_unverified.json` |
| 403 | `adult_required` | `error.json` | `school.licenses.invoice.adult_required.json` |
| 403 | `school_not_approved` | `error.json` | `school.licenses.invoice.school_not_approved.json` |
| 404 | `not_found` | `error.json` | `school.licenses.invoice.not_found.json` |
| 422 | `validation_failed` | `error.json` | `school.licenses.invoice.validation_failed.json` |
| 423 | `paused` | `error.json` | `school.licenses.invoice.paused.json` |

### Lend your voice

Volunteers record the songs' parts and lessons' clips that still play the synth
(docs/lend-your-voice-plan.md), behind `auth.config`'s `lendVoice`; while it's off every operation
here is `404`. A volunteer is a beta singer (`beta.me.show`'s `volunteer`), unpaid, with the
volunteers' agreement (`beta.agreement.show?for=volunteer`): once they've claimed something, it's
in `beta.parts.list` and recorded and sent as a beta singer's part, and Hillel reviews it there.
To lend a voice: signed in, a confirmed email (`403 email_unverified`), 18 or over (`403
adult_required`), an account at least 7 days old (`403 account_too_new`), and never refused for abuse
(`403 volunteer_blocked`: a take rejected, or a published voice removed, for abuse; refusals for
quality don't count). A published song voice or clip can be reported (`reports.create` with
`guideId` or `clipSlot`); reports alone never hide one: the first emails the admins.

#### `voices.summary`

For marketing's public Lend your voice page (slice 5): `songParts` and `clips` still wanting a real
voice (as `voices.wanted` lists them, held ones apart), and `lent`, the volunteers' voices published
now. Counts only. **Request:** none. `404` while the switch is off.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `voices.summary.json` | `voices.summary.200.json` |
| 404 | `not_found` | `error.json` | `voices.summary.not_found.json` |

#### `voices.wanted`

What's wanted: each reviewed library song's part with no real voice, and each lesson clip still on
the synth, that nobody holds (a claim, an invited singer's part, or a take waiting for review).
**Request:** `?kind=songs` or `clips` (optional), `?skill=` (a key of `skills`, optional). `skills`
is each clip skill's words for a claimant.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `voices.wanted.json` | `voices.wanted.200.json` |
| 404 | `not_found` | `error.json` | `voices.wanted.not_found.json` |

#### `voices.join`

Become a volunteer. **Request:** `{ "agreementVersion": 1, "credit": "name" | "anonymous",
"linksProfile": true }` (the credit links their public profile only when they have one and choose
it). The version and the time are kept. Someone we invited may too (since 2026-12-08): their yes is kept beside the
singers' agreement, and they stay credited as they chose. Not once their singing with us was ended (`409 beta_singer`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `beta.me.json` | `voices.join.200.json` |
| 403 | `email_unverified` | `error.json` | `voices.join.email_unverified.json` |
| 403 | `adult_required` | `error.json` | `voices.join.adult_required.json` |
| 403 | `account_too_new` | `error.json` | `voices.join.account_too_new.json` |
| 404 | `not_found` | `error.json` | `voices.join.not_found.json` |
| 409 | `agreement_changed` | `error.json` | `voices.join.agreement_changed.json` |
| 409 | `beta_singer` | `error.json` | `voices.join.beta_singer.json` |
| 403 | `volunteer_blocked` | `error.json` | `voices.join.volunteer_blocked.json` |

#### `voices.claims.list`

Their claims still held, soonest ending first. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `voices.claims.list.json` | `voices.claims.list.200.json` |
| 404 | `not_found` | `error.json` | `voices.claims.list.not_found.json` |

#### `voices.claims.create`

Claim one wanted item, held 14 days (then, with nothing sent, it goes back on the list), at most
3 at once (`409 claim_limit`); one someone else holds, or now voiced, is `409 not_wanted`.
Limited (`voice-claims`, 6 a day).
**Request:** `{ "item": "clip:yodel-flip-1" }` (an id from `voices.wanted`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `voices.claims.create.json` | `voices.claims.create.201.json` |
| 403 | `not_volunteer` | `error.json` | `voices.claims.create.not_volunteer.json` |
| 403 | `account_too_new` | `error.json` | `voices.claims.create.account_too_new.json` |
| 404 | `not_found` | `error.json` | `voices.claims.create.not_found.json` |
| 409 | `claim_limit` | `error.json` | `voices.claims.create.claim_limit.json` |
| 409 | `not_wanted` | `error.json` | `voices.claims.create.not_wanted.json` |
| 403 | `volunteer_blocked` | `error.json` | `voices.claims.create.volunteer_blocked.json` |
| 429 | `rate_limited` | `error.json` | `voices.claims.create.rate_limited.json` |

#### `voices.claims.delete`

Give a claim back: gone if nothing was sent, else ended, its takes staying for the review.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `voices.claims.delete.not_found.json` |

#### `voices.share`

Offer a take you've synced as a part's guide voice (docs/open-guide-voices-plan.md, "The recording ladder"; Hillel:
record first, the legal part only when you offer it). Records the volunteers' agreement at this moment (its version,
the time, the credit and the 18+ answer); it replaces `voices.join`. Anyone signed in. **Request:** `{ "takeId":
"<the take's id>", "templateId": "silent-night", "templateVersion": 4, "partKey": "alto", "credit": "name" |
"anonymous", "linksProfile": false, "agreementVersion": 2, "adult": true }`:
- `takeId`: one of the caller's own takes, ready, of that song version's part, sung at key offset 0 (a guide plays in
  the recording key);
- `status` is `sent` (in Hillel's queue) or `held` (the account's email isn't confirmed yet: it's sent once it is);
- several singers may offer takes for the same part, and Hillel chooses one; offering for a part that has a guide
  is allowed (it may replace it);
- at most 10 shared takes a day; recording is never limited.
- behind `lend_voice` (off: `404 not_found`); a singer we invited may offer any part a volunteer could (since 2026-12-08),
  unpaid, but one we asked them for is recorded in My parts (`409 asked_for`); one whose singing with us was ended can't
  (`409 beta_singer`); a held take shows as `held` in the beta lists until its email is confirmed, then it's processed
  into Hillel's queue.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `voices.share.json` | `voices.share.200.json` |
| 403 | `adult_required` | `error.json` | `voices.share.adult_required.json` |
| 403 | `volunteer_blocked` | `error.json` | `voices.share.volunteer_blocked.json` |
| 404 | `not_found` | `error.json` | `voices.share.not_found.json` |
| 409 | `agreement_changed` | `error.json` | `voices.share.agreement_changed.json` |
| 409 | `already_sent` | `error.json` | `voices.share.already_sent.json` |
| 409 | `asked_for` | `error.json` | `voices.share.asked_for.json` |
| 409 | `beta_singer` | `error.json` | `voices.share.beta_singer.json` |
| 429 | `rate_limited` | `error.json` | `voices.share.rate_limited.json` |

#### The AI voice licence

A singer licenses their voice for AI parts in the app, as they agree to the guide agreement (docs/ai-voices-build-plan.md,
phase 1b; Hillel: "just like singer agreed to intiial terms in the app please also build in the terms for AI licensing
for voice"). Its own opt-in, never bundled with the guide or volunteers' agreements. Its text is
`beta.agreement.show?for=ai_voice` (the short version first, then the full terms; `reviewed: false` until the lawyer's
OK). **Offered** means an admin offered it to this singer (`admin.beta.singers.aiLicence.offer`; until the lawyer's
OK the only way, and it works with `ai_voices` off, so the first singers can accept before anything is public), or the
terms are reviewed and `ai_voices` is on for them. Not offered, `beta.aiLicence.show` says so and the app shows
nothing. Accepting makes their AI voice (`admin.aiVoices.list`), or renews its consent; withdrawing retires every part
it sang at once and deletes its files (as `admin.aiVoices.withdraw` does), and accepting again later makes a new voice.
A new version of the terms stops new parts in their voice (the worker's `403 licence_changed`) until they accept it;
so does their account's AI features turned off (`aiFeatures: false`, since 2026-11-23): consent to their voice being used
must be live, so nothing new is made in it for anyone while it's off (the voice `licensed: false` to the worker), and
turning AI on again lets it be used again; songs and guides already made keep what they rendered;
the parts already made stay. Stored: the version, the time accepted, the credit choice, withdrawn and when.

#### `beta.aiLicence.show`

The licence's state for this singer. Always `200`, `offered: false` when it isn't offered. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.aiLicence.json` | `beta.aiLicence.show.200.json` |

#### `beta.aiLicence.accept`

Accept the current terms. **Request:** `{ "version": 1, "adult": true, "credited": true }`: `version` is the one
shown; `adult` must be `true` (18 or over); `credited` names them on the label ("AI voice based on <name>'s singing",
by their account's name), or not (the plain AI label). Accepting again (new terms, or to change the credit) updates
it. `403 not_offered`; `409 agreement_changed`: `version` isn't the current one, show the terms again.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.aiLicence.json` | `beta.aiLicence.accept.200.json` |
| 403 | `not_offered` | `error.json` | `beta.aiLicence.accept.not_offered.json` |
| 409 | `agreement_changed` | `error.json` | `beta.aiLicence.accept.agreement_changed.json` |
| 422 | `validation_failed` | `error.json` | `beta.aiLicence.accept.validation_failed.json` |

#### `beta.aiLicence.update`

Change the credit choice at any time, even after their beta role ended (as are `show` and `withdraw`); the label
changes at once. **Request:** `{ "credited": false }`. `409
not_accepted`: no live acceptance.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.aiLicence.json` | `beta.aiLicence.update.200.json` |
| 409 | `not_accepted` | `error.json` | `beta.aiLicence.update.not_accepted.json` |

#### `beta.aiLicence.withdraw`

Take it back: every part their AI voice sang is retired at once, purged from the CDN and its files deleted; nothing
more is made with it. The app's styled modal names exactly what goes first (`voice.guides`). `meta.retired` is how
many parts went. No sudo: it's their own voice. `409 not_accepted`: nothing to withdraw. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.aiLicence.withdraw.json` | `beta.aiLicence.withdraw.200.json` |
| 409 | `not_accepted` | `error.json` | `beta.aiLicence.withdraw.not_accepted.json` |

#### `beta.me.show`

The signed-in singer: the welcome, consent and My parts read it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.me.json` | `beta.me.show.200.json` |

#### `beta.agreement.show`

The beta agreement, current version, as text blocks the app shows with `{{ }}` (never HTML).
`reviewed: false` means the lawyer hasn't checked it yet; `draft` (true only for staff, and only while unreviewed)
is when the app says it's a draft, so members never see that notice (and nobody does on the singers' own agreement,
binding since 2026-12-08). `?for=own_choir` is Hear yourself as a choir's
terms (`OwnChoir::TERMS`, the version `ownChoir.show`'s `termsVersion` names), the ones a friend accepts before
joining a choir (`ownChoir.consent`), never the AI voice licence. **Request:**
`?lang=` (optional; English, the only language at launch, otherwise), and `?for=volunteer` for
the volunteers' agreement (Lend your voice) instead, or `?for=ai_voice` for the AI voice licence ("The AI voice
licence", below), always in English (Hillel: "just need english for accepting AI terms").

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.agreement.show.json` | `beta.agreement.show.200.json` |

#### `beta.consent.create`

Accept the agreement. **Request:** `{ "version": 1, "adult": true, "creditMode": "name" }`:
`version` is the one shown; `adult` must be `true` (18 or over); `creditMode` is `name` (credited by
the account's name, "Change it in your profile") or `anonymous`. A `version` older than the current
one is a `409 agreement_changed`: show the agreement again.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.me.json` | `beta.consent.create.200.json` |
| 409 | `agreement_changed` | `error.json` | `beta.consent.create.agreement_changed.json` |
| 422 | `validation_failed` | `error.json` | `beta.consent.create.validation_failed.json` |

#### `beta.credit.update`

Credited by name or anonymous, at any time; learners see it at once. **Request:** `{ "creditMode":
"anonymous" }`, `{ "creditLinksProfile": true }`, or both (at least one). The name itself is the
account's (`account.update`). `creditLinksProfile` links the credit to their public profile: a
guide's `creditHandle` is set only when they're credited by name, chose this, have a public profile
(`hasPublicProfile`) and profiles are open (`profilesOpen`); otherwise it's null and the credit is
the name alone.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.me.json` | `beta.credit.update.200.json` |
| 403 | `consent_required` | `error.json` | `beta.credit.update.consent_required.json` |
| 422 | `validation_failed` | `error.json` | `beta.credit.update.validation_failed.json` |

#### `beta.parts.list`

My parts: the singer's assigned parts, newest first, each with its status, its latest take and
Hillel's note (`adminNoteAt`: when he wrote it), and the template version's real voices so far.
A course clip (`kind: "clip"`) comes first, by course, lesson, step and slot: `template` and
`partKey` are null, `guides` is empty, and `clip` is its brief (`sing`, `pitch` relative to the
singer's own comfortable note as `{ step }` or `{ low, high }`, `seconds`, `style`, `voices`), with
`courseTitle`. It's recorded with the same take (`beta.submissions.create` without `templateVersion`
or `key`; there's no pitch or timing bar for a clip, but `scores.verdict` must be `ready`, or `anyway` with `scores.misses`:
one or more of `quiet`, `clipping` and `short`, what the device's check found; a silent one isn't sent). A clip's newer
take sets aside the singer's earlier ones still waiting.
A take's `url` is their own recording to hear again, signed for 15 minutes, once it's processed; the studio plays it beside
the next part of the same song, version and key when the take isn't on that device any more. Only their own takes are here.
`key` is the key to sing it in and `transpose` its half steps from the song's own (since 2026-12-22; 0 unless Hillel asked
for it in another key, when `guides` is empty: real voices sing in the song's own key).
`others` (since 2026-12-22) is what another singer we hired sang of the same song's other parts, in the same version and
key, to hear while recording this one: `{ partKey, id, url }`, the newest accepted take of each part, signed for 15
minutes. Never a take still waiting or turned down, never to or from a volunteer or an ended singer, and no name with it.
Empty for a clip and for a part in the song's own key, where an accepted take is one of `guides`.
An old request gives way to a newer one (since 2026-12-22): a part whose take wasn't used is left out once the same part of
the song has been asked for in another key after that decision, unless it's asked for again later. Admin lists every one.
There's no email: a part whose song isn't reviewed yet shows that here, and opens for recording when
it is (docs/beta-singers-plan.md, "No automatic email"). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.parts.list.json` | `beta.parts.list.200.json` |

#### `beta.submissions.create`

Start sending a take: the server records what the device measured and gives back a presigned PUT
for the WAV (contract/api.md, "Uploads"). **Request:**

```json
{ "assignmentId": "Ab3Cd9", "templateVersion": 2, "key": "G", "sampleRate": 48000,
  "frames": 2304000, "latencyFrames": 960, "bytes": 4608044, "sha256": "<64 hex>",
  "device": "iPhone 15, Safari 26 (installed)", "mic": "EarPods",
  "scores": { "pitchPercent": 92, "timingPercent": 88, "verdict": "ready", "tries": 3,
    "...": "what the quality check found" }, "note": "optional, to Hillel" }
```

`scores.timingPercent` (0 to 100, or null when there were too few moments to time),
`scores.verdict` (`ready` only, but for a course clip: the app offers Send only then) and `scores.tries` (checked takes of
this part on this device, this one included). **The bar** (docs/decisions.md, "beta singers'
scores"; `beta.me` and `beta.invite.show` carry it as `bar`, set by `admin.beta.bar.*`): a take
whose `pitchPercent` is missing or under `bar.pitchPercent`, or whose `timingPercent` is under
`bar.timingPercent`, is `422 below_bar`, with `bar` in the error.

- `403 consent_required`: the current agreement isn't accepted yet;
- `403 not_yours`: the assignment isn't this singer's;
- `403 not_recordable`: the template isn't reviewed yet;
- `409 template_changed`: `templateVersion` isn't the current one, so the notes changed; reload My parts;
- `422`: the numbers don't add up (`bytes` must be a 16-bit mono WAV of `frames`, at most 10 minutes;
  `key` must be the part's `key` in `beta.parts.list`: the song's own, or the one it was asked for in);
- limited (`take-uploads`) and pausable (`423 paused`, by the uploads switch).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `beta.submissions.create.json` | `beta.submissions.create.201.json` |
| 403 | `consent_required` | `error.json` | `beta.submissions.create.consent_required.json` |
| 403 | `not_yours` | `error.json` | `beta.submissions.create.not_yours.json` |
| 403 | `not_recordable` | `error.json` | `beta.submissions.create.not_recordable.json` |
| 409 | `template_changed` | `error.json` | `beta.submissions.create.template_changed.json` |
| 409 | `claim_ended` | `error.json` | `beta.submissions.create.claim_ended.json` |
| 422 | `below_bar` | `error.json` | `beta.submissions.create.below_bar.json` |
| 422 | `validation_failed` | `error.json` | `beta.submissions.create.validation_failed.json` |

#### `beta.submissions.complete`

The PUT is done: the server checks the file's size and SHA-256, then processes it (the take shows
as `processing`, then `submitted`, or `failed` with its `failure`). `409 upload_incomplete` (no
file, or the wrong size) and `409 upload_mismatch` (a different file) mean: send the file again
from the outbox, then call this again. Calling it again for a take that's already past `uploading`
answers the take as it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `beta.submissions.complete.json` | `beta.submissions.complete.200.json` |
| 409 | `upload_incomplete` | `error.json` | `beta.submissions.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `beta.submissions.complete.upload_mismatch.json` |

#### `beta.feedback.create`

Tell us. **Request:** `{ "text": "...", "templateId": "amazing-grace", "partKey": "alto",
"beat": 33.5 }`: `text` up to 2000 characters, the rest optional. Limited (`contact`). Since 2026-11-27 a note is kept
as a support message of category `beta` (its `context` the template, part and beat), so it can be answered from Admin >
Support; `id` is that message's. The old notes stay in `admin.beta.feedback.*`, read-only, until they're all read.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `beta.feedback.create.json` | `beta.feedback.create.201.json` |
| 422 | `validation_failed` | `error.json` | `beta.feedback.create.validation_failed.json` |

#### `admin.overview`

The numbers that matter, from our own records (never analytics). **Request:** none. `growth` is
the last 7 days; `growth.previous` (when present) the same three over the 7 days before (8 to 14
days back), for the change. `outreach` (an admin's only; null for an editor) is for "What needs you
now": outreach follow-ups due, replies unread, and first emails whose send-by day is near (`sendBySoon`). `support`
(an admin's only; null for an editor): support messages waiting on an answer (`open`, status open, but never an answer
to Home's question, which nobody waits on) and how many of them are past their answer time (`overdue`: a working day for payments and account, else two).
`requests` (an admin's only): song requests nobody has dealt with (`waiting`), and those waiting more than 2 days (`late`).
`ideas`, the same for ideas waiting for a yes.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.overview.json` | `admin.overview.200.json` |

#### `admin.beta.singers.list`

Every beta singer, newest first, with their parts, consent, credit, the account that accepted the
invite (`account`, null until then) and when (`acceptedAt`), and what's owed. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singers.list.json` | `admin.beta.singers.list.200.json` |

#### `admin.beta.singers.create`

Invite a singer. The app sends nothing: `link` is shown once, for Hillel to copy or share himself.
It works once and, unless `expiresAt` says otherwise, for 14 days.
**Request:** `{ "name": "Sarah Kim", "email": null, "note": null, "expiresAt": null,
"hourlyRateCents": 3000, "currency": "USD", "parts": [{ "templateId": "amazing-grace", "partKey":
"alto", "transpose": 0, "minutes": 25 }], "clips": [{ "clipId": "vibrato.natural", "minutes": 5 }] }`: `name` required (up to 120); every
part must exist in the template. `clips` (since 2026-12-07, optional) are course clips, a whole session's in its order;
`parts` may then be empty. `parts[].transpose` (optional, since 2026-12-22) as in `admin.beta.assignments.create`. A spoken clip is a `422` on `clips` until the singers' agreement covers speech.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.beta.singer.link.json` | `admin.beta.singers.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.singers.create.validation_failed.json` |

#### `admin.beta.singers.update`

**Request:** any of `name`, `email`, `note`, `expiresAt`, `hourlyRateCents`, `currency`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singer.update.json` | `admin.beta.singers.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.singers.update.validation_failed.json` |

#### `admin.beta.singers.link`

A new link, before the invite is accepted: the old one stops working at once, a revocation is
lifted, and `expiresAt` (optional, 14 days otherwise) is set. Once accepted there's no link to
replace (`409 already_accepted`): the singer signs in. **Request:** `{ "expiresAt": null }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singer.link.json` | `admin.beta.singers.link.200.json` |
| 409 | `already_accepted` | `error.json` | `admin.beta.singers.link.already_accepted.json` |

#### `admin.beta.singers.revoke`

End the singer role (or the invite, before it's accepted): the beta operations answer `403
singer_revoked`. The account, takes and guides stay. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singer.update.json` | `admin.beta.singers.revoke.200.json` |

#### `admin.beta.singers.paid`

Mark every accepted, unpaid part of this singer as paid (audit-logged; the payment itself happens
outside the app). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singer.update.json` | `admin.beta.singers.paid.200.json` |

#### `admin.beta.singers.aiLicence.offer`

Offer the AI voice licence to this singer (they see it in the app from then on; "The AI voice licence"). Offering
again changes nothing. The singer's `aiLicence` says what they did with it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.singer.update.json` | `admin.beta.singers.aiLicence.offer.200.json` |
| 404 | `not_found` | `error.json` | `admin.beta.singers.aiLicence.offer.not_found.json` |

#### `admin.beta.singers.forget`

Removal on request (the beta agreement): every guide of theirs comes off the CDN (purged from its
caches), their masters and takes are deleted, their Tell Hillel notes go, their name, email, note
and credit are cleared, and the singer record leaves the account. Payment records stay (amounts and
dates only). It can't be undone. Deleting the account does the same. A forgotten singer's `name` is empty: the app words it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.beta.singer.update.json` | `admin.beta.singers.forget.200.json` |

#### `admin.beta.assignments.create`

Ask the singer to record another part. **Request:** `{ "templateId": "silent-night", "partKey":
"tenor", "minutes": 30 }`, or a course clip in place of the part: `{ "clipId": "vibrato.natural",
"minutes": 10 }` (a clip not in clips.json any more, already theirs, or spoken before the singers' agreement covers speech,
is a `422` on `clipId`). `transpose` (optional, -7 to 7, since 2026-12-22) asks for a song's part in another key, that many
half steps from the song's own; the same part may be asked for once in each key. **A take in another key is never the
song's voice:** accepted, it's kept to download (`master.downloadUrl`) and never published. Anyone can be asked, and several people for the same clip: a take accepted later replaces the one
before, with no gap for learners. A volunteer accepts the singers' agreement before recording what they were asked for.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.beta.assignment.create.json` | `admin.beta.assignments.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.assignments.create.validation_failed.json` |

#### `admin.beta.assignments.delete`

Take a part off the singer's list; refused once they've sent a take for it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 409 | `has_submissions` | `error.json` | `admin.beta.assignments.delete.has_submissions.json` |

#### `admin.beta.assignments.again`

Ask the singer for a song's part again, because a new version changed it, or for a course clip again
(since 2026-12-14: a demo to redo): their My parts shows it as a retake with the note (`beta.part`'s
`askedAgain`) until they send a take. An accepted take stays the part's voice or the clip's recording
until a new one is accepted. A volunteer's claim is held again for its usual days. **Request:**
`{ "note": "The tune moved in bar 3." }`, optional (at most 500 characters; without one the singer
reads "The song changed: please record your part again."). Refused for an assignment that is neither
a part nor a clip (`not_a_part`) and for a singer whose invite was revoked, who asked to be
forgotten, or who was blocked for abuse (`singer_gone`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.assignment.create.json` | `admin.beta.assignments.again.200.json` |
| 409 | `not_a_part` | `error.json` | `admin.beta.assignments.again.not_a_part.json` |
| 409 | `singer_gone` | `error.json` | `admin.beta.assignments.again.singer_gone.json` |

#### `admin.beta.submissions.list`

With `?groupBy=part` (open takes, docs/open-guide-voices-plan.md), `meta.groups` lists this page's takes by song part, each with its version and the part's `guide` now, the group with the oldest waiting take first; `data` stays the same list.

The review queue, newest first, 50 a page. **Request:** `?status=` (`waiting` for submitted and in
review, or one status), `?template=`, `?part=`, `?singer=` (a singer's id: their takes, with your
notes, from the Singers screen), `?cursor=`, all optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submissions.list.json` | `admin.beta.submissions.list.200.json` |

#### `admin.beta.submissions.show`

One take with what the review needs: the master WAV for 15 minutes, the outline, and the
template's other real voices for the mix (none beside a take in another key). `master.downloadUrl` saves the same WAV as a
file. `paidAt` is the admin's only: null for the editor.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.detail.json` | `admin.beta.submissions.show.200.json` |

#### `admin.beta.submissions.open`

Hillel opened it: a submitted take shows as In review to its singer. Any other status is left as
it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.update.json` | `admin.beta.submissions.open.200.json` |

#### `admin.beta.submissions.adjust`

Light fixes, applied when it's published: **Request:** any of `offsetMs` (-500 to 500, a nudge
later or earlier), `trimStartMs`, `trimEndMs` (0 to 60000), `gainDb` (-12 to 12). The trims and
the nudge must leave at least a second of the take (a `422` otherwise). A take can be adjusted
while it's waiting for review, or once accepted (then publish it again with
`admin.beta.submissions.publish`); any other status is a `409 not_reviewable`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.update.json` | `admin.beta.submissions.adjust.200.json` |
| 409 | `not_reviewable` | `error.json` | `admin.beta.submissions.adjust.not_reviewable.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.submissions.adjust.validation_failed.json` |

#### `admin.beta.submissions.accept`

`notChosenNote` (optional, up to 500 characters): when it's published as the part's voice (`makeDefault`), every other take of that part still waiting (submitted, in review or held) becomes `not_chosen`, kept, with this note for its singer.

Accept it as the guide: the server publishes it (trims, 10 ms fades, gain, levelled to about -20
dBFS, the offset applied, an AAC with its edit list on the CDN) and, unless `makeDefault` is
`false`, makes it the part's default voice for everyone. `guide` fills in once published (moments
later). A take asked for in another key (`transpose` not 0) is kept instead: accepted and owed as agreed, `publish` stays
`none`, no guide is made, and no other take is passed over for it. Only a take that's `submitted` or `in_review` can be decided: `409 not_reviewable`
otherwise. **Request:** `{ "makeDefault": true }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.update.json` | `admin.beta.submissions.accept.200.json` |
| 409 | `not_reviewable` | `error.json` | `admin.beta.submissions.accept.not_reviewable.json` |

#### `admin.beta.submissions.retake`

Ask for another take, with a note the singer sees, pinned to a beat. **Request:** `{ "note": "A
little rushed in phrase 3", "beat": 24 }`: `note` required (up to 1000), `beat` optional.
`409 not_reviewable` as for accept.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.update.json` | `admin.beta.submissions.retake.200.json` |
| 409 | `not_reviewable` | `error.json` | `admin.beta.submissions.retake.not_reviewable.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.submissions.retake.validation_failed.json` |

#### `admin.beta.submissions.reject`

Not used, with an optional kind note. **Request:** `{ "note": null }`. `409 not_reviewable` as for
accept.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.submission.update.json` | `admin.beta.submissions.reject.200.json` |
| 409 | `not_reviewable` | `error.json` | `admin.beta.submissions.reject.not_reviewable.json` |

#### `admin.beta.submissions.publish`

Publish an accepted take again, with its current adjustments: its guide is replaced (keeping its
place as the part's default voice if it had it). For a take whose `publish` is `failed`, or to
change the trims of a guide. A take in another key than the song's is `409 not_publishable`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.beta.submission.update.json` | `admin.beta.submissions.publish.200.json` |
| 409 | `not_publishable` | `error.json` | `admin.beta.submissions.publish.not_publishable.json` |

#### `admin.beta.submissions.flight.use`

"Use in Fly the Song" (docs/fly-easy-plan.md): an accepted take in another key than the song's is heard under anyone who flies the
song in that key, in place of the one that key had. Nothing else ever plays it: it's no guide, and not in the catalogue.
`publish` is `pending`, then `published` (or `failed`). `409 not_publishable` for a take in the song's own key (its voice
everywhere already), one not accepted, or one whose recording is gone. Audited. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.beta.submission.update.json` | `admin.beta.submissions.flight.use.200.json` |
| 409 | `not_publishable` | `error.json` | `admin.beta.submissions.flight.use.not_publishable.json` |

#### `admin.beta.submissions.flight.remove`

Out of the game again: its file is deleted, `publish` is `none`, and the take is kept. The same when asked twice. Forgetting the
singer does this too; ending their access doesn't, as for a guide. Audited. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.beta.submission.update.json` | `admin.beta.submissions.flight.remove.200.json` |
| 409 | `not_publishable` | `error.json` | `admin.beta.submissions.flight.remove.not_publishable.json` |

#### `admin.beta.bar.show`

The bar a beta singer's take must clear to be sent: `{ "pitchPercent": 90, "timingPercent": 80 }`
(those by default). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.bar.json` | `admin.beta.bar.show.200.json` |

#### `admin.beta.bar.update`

**Request:** `{ "pitchPercent": 92, "timingPercent": 80 }`, either or both, each 50 to 100.
Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.bar.json` | `admin.beta.bar.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.beta.bar.update.validation_failed.json` |

#### `admin.beta.clips.delete`

A course clip's published voice comes down (Lend your voice, slice 3): the synth plays again, its
reports are upheld, audited. **Request:** `{ "abuse": true }` (optional): removed for abuse, the
volunteer who sang it can't claim again (`volunteer_blocked`). `admin.beta.guides.delete` takes the
same `abuse`, and `admin.beta.submissions.reject` too (a rejection for abuse). Guides' and clips' rows
in the lists carry `reports`, their open reports.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `admin.beta.clips.delete.not_found.json` |

#### `admin.beta.clips.list`

Every course clip (Hillel: "re-use the singer feature in admin to request singers to record these
missing parts"): the short real-voice clips a course step plays, defined by the courses in
`web/course/plus/clips.json` and loaded on every deploy, each with its brief, its `status` (`open`,
`assigned`, `submitted`, `published`), who has it, and what's published. A clip gone from the file is
`retired`: kept for what was recorded, never assigned again. Assign one with
`admin.beta.assignments.create` `clipId`. Since 2026-12-07, beside `data`: `sessions`, clips.json's recording sessions (a
name, its minutes and its clips in order), `speech`, whether anyone can be asked for a spoken clip, and `agreementBlanks`, the blanks left in the singers' agreement. A clip with `say` is
spoken: the exact words, in its `language`. For Admin's Recordings, each clip also says its one `state` (`needs`, `asked`, `review` or
`live`), who was `asked` and since when, the take to review, the `lessons` that play it, and what a learner gets meanwhile
(`fallback`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.clips.list.json` | `admin.beta.clips.list.200.json` |

#### `admin.beta.guides.list`

Every template's real voices, per part (default first, then alternates), and how many are left
from older versions: "3 of 4 parts are real voices". Each part's `needs` says what needs Hillel on
the current version: takes to review, a voice that didn't carry (`changed`: record again), no
singer who can still record it (`unassigned`), and each singer asked for it (`previous` marks who
recorded it for an older version, for `admin.beta.assignments.again`). **Request:** `?template=`
(optional).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.guides.list.json` | `admin.beta.guides.list.200.json` |

#### `admin.beta.needs.show`

"What needs me now", for the top of Admin > Beta: only the reviewed songs with a part that has takes
to review, is `changed`, or is `unassigned`, each part's `needs` as in `admin.beta.guides.list`, and
the number of takes waiting in all. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.needs.show.json` | `admin.beta.needs.show.200.json` |

#### `admin.beta.guides.default`

Make this the part's default voice; learners hear it at once. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.guide.update.json` | `admin.beta.guides.default.200.json` |

#### `admin.beta.guides.delete`

Remove a guide (a singer asked for removal): its file goes from the CDN, and the part falls back to
an alternate or the synth. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `admin.beta.feedback.list`

The Tell Hillel inbox, newest first, 50 a page. **Request:** `?unread=1` and `?cursor=`, both
optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.feedback.list.json` | `admin.beta.feedback.list.200.json` |

#### `admin.beta.feedback.read`

Mark a note as read. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.beta.feedback.read.json` | `admin.beta.feedback.read.200.json` |

### Accounts and sign-in (M3)

An account is never needed to learn or record; the app asks for one only to save to the cloud,
share, buy, or at the free limit (`docs/roadmap.md`, M3). Sign-in uses the same session cookie as
everything else. **Every `account.*` operation answers `401 unauthenticated` when signed out**
(not repeated in each table).

**No account enumeration.** Sign-up, sign-in, reset and resending the verification answer the same
whether or not an address has an account: sign-up, reset and resend always say `check_email`, and
a wrong address or password is one `401 invalid_credentials`. An unverified address gets nothing
from us but the verification email, at most once a minute, 3 an hour and 6 a day.

**Shield mode** (an attack switch): while `auth.config`'s `turnstileSiteKey` is set, sign-up,
sign-in, resend and reset need `turnstileToken` (from Cloudflare Turnstile); without one they
answer `403 turnstile_required`, and with a bad one `403 turnstile_failed`. **A blocked address
or network** answers `403 blocked`. **Paused sign-ups** answer `423 paused`. **A suspended
account** answers `403 suspended` to any way of signing in (to `auth.signin` only with the right
password).

**Passwords:** at least 10 characters, and not one of the 10,000 most common.

**A recent sign-in** (within 10 minutes) is needed to change the email or password without the
current password, to remove a sign-in method, and to delete the account: `403 recent_sign_in_required` means "sign in again
first" (an account without a password signs in with Google or Apple again).

**Sign-in navigations** (pages, not JSON). Google and Apple sign in by a form `POST` that leaves
the app. A form can't send the `X-XSRF-TOKEN` header, so it carries the token as a `_token` field
(the value of the `XSRF-TOKEN` cookie, URL-decoded); a stale or missing one sends the person back
to `intended` with `?authError=expired` (to `/admin/sign-in` for an admin path), never to a 419
page:
- `POST /auth/google` (or `/auth/apple`) with `intended` (a path in the app, default `/`),
  `link=1` from Settings to add the method to the signed-in account, and `invite` (a beta invite's
  token: an open one gets a new account through paused sign-ups, and is accepted at once);
- the provider sends the person back (Apple by a `POST` to `/auth/apple/callback`), and the server
  redirects to `intended` with `?signedIn=google` (or `apple`), or `?authError=<code>`:
  `cancelled`, `expired`, `failed`, `unverified` (Google hasn't verified the email), `suspended`,
  `blocked`, `paused`, `linked_elsewhere` (that Google or Apple account belongs to another
  Stackapella account; accounts are never merged by email), or `recent_sign_in_required` (adding
  a method with `link=1` needs a sign-in in the last 10 minutes);
- a first sign-in with Google or Apple makes the account (`birthGiven: false`: ask "When were you
  born?" once, then `account.update`). Until it's answered, uploading, sharing, joining a project
  or a choir, and buying coaching answer `403 age_unconfirmed` (the app asks first).

**Links in emails** open the app, which calls the operation:
- `/verify?token=...` calls `auth.verify` (and signs the person in);
- `/reset?token=...&email=...` shows the new-password form, then calls `auth.password.reset`;
- `/email/confirm?token=...` calls `account.email.confirm`;
- `/email/revert?token=...` calls `account.email.revert` (the undo link sent to the old address).

#### `auth.config`

What the sign-in screens need. `comingSoon` is whether this visitor sees "coming soon" (false
for anyone let in); `prelaunch` is whether it's before launch at all, for everyone (the app shows
the draft songs until then). `instrumentsIndexUrl` is where the real-instrument samples are
listed (`instruments/index.json` on the media CDN: `{ "instruments": [{ "name", "version",
"manifest", "updatedAt" }] }`, cached for five minutes), or null where instruments are off, when the
apps use the synth. A version's files never change (cache them by URL for good); each manifest's
`files` give every sample's `path` (relative to the manifest), `bytes` and `sha256`, the format in
`docs/instrument-samples.md`. `selfHosted` is true on a self-hosted install (every account has Plus there:
no Plus page or Get Plus), false on stackapella.com. `sentryDsn` is the browser error reporter's DSN
(public by design; its envelopes go to `/log/errors`), or null when it isn't set up, when the app
sends nothing. `usageCounts` says whether to send the anonymous usage counts (`counts.create`).
`humTune` says whether Hum a tune is on (the `your_tune` switch, the same one that turns the site's
`/features/your-tune` page to "now"). `ideas` says whether Ideas is on (the `ideas` switch); while
it's false the app shows no Ideas, and reads this rather than asking the ideas operations.
`plusCourses` says whether the Plus courses are live (the `plus_courses` switch), so a signed-out
visitor can try a live course's free first lesson; `account.plusCourses` is the same switch, plus
staff before it opens. `sheetImport` says whether sheet music import is open to this visitor (the `sheet_import`
switch: `on` for everyone, `directors` for anyone who directs a choir group; off until its server rules
are live; staff see it before). `lendVoice` says whether Lend
your voice is on (the `lend_voice` switch). `aiVoices` says whether AI guide voices are on for
this person (the `ai_voices` switch, read for their account, so it can be on for one account first;
"AI voices" below). `ownChoir` says whether Hear yourself as a choir is on for this person (the `own_choir` switch,
read for their account; "Hear yourself as a choir"), and `ownChoirSongs` whether it is on their own songs from the creator
too (`own_choir_songs`). `languages` lists the languages open to everyone, English
first, then each whose switch is on (`lang_es`, `lang_de`): the app offers only these in Settings and
follows the browser only into these (`?lang=` still shows a draft).
`experiment` is the funnel's running A/B test, `{ "id": "onb1", "arms": ["a", "b"], "enrol": true }`,
or null: a new device draws an arm (`crypto.getRandomValues`) at its first open only while `enrol`
is true, keeps it on the device, and sends `"<id>-<arm>"` as `counts.create`'s `variant`.
`experiments` is every running experiment in the registry (`admin.experiments.list`), each
`{ id, arms: [{ arm, weight }], enrol, audience, excludes }`: the app draws an arm when the screen
that differs first shows, if the device fits `audience` and isn't in one it `excludes`, and keeps
the arm label on the device (never an id). `experiment` stays onb1's until it ends.
**Request:** none.

`feedback2` (since 2026-11-27, the `feedback2` switch, docs/feedback-plan.md): while on, Contact us takes a guest's message without
an email and the app offers the new ways in; off, a guest's email is required as before. `songOffer` (since 2026-11-28, the `song_offer` switch, docs/song-snippets-plan.md phase 2): true only while both `song_offer` and `song_pieces` are on; then a lesson's end may offer the whole song ("Learn the whole song, a line at a time") once its song piece is sung at 70% or better, and the detour opens the song's course. False, no offer. The rules (once a day, never a song started or finished, never on the first lesson) are the app's; its counts are `song_offer_shown`, `song_offer_open`, `song_offer_ask_shown`, `song_offer_ask_open`, `song_offer_ask_not` (the guest ask's Not now), `song_detour_back` and `song_detour_done`. `gifts` and `giftSongs` (since 2026-11-28, the `gifts` switch, Send it to someone): while on, the app may offer to sing a song for someone, the name only ever on a card made on the device. The name is never sent to the server in any request, URL, count or title, and the harmony made for it keeps the song's title. `giftSongs` is `[{ id, kind }]`, kind `birthday`, `carol` or `hanukkah`: the server's candidates (config/gifts.php) that are open now (live, reviewed, public domain) and not withheld where the visitor is, in order. It's empty while the switch is off. The counts are `gift_made:<kind>` and `gift_sent:share|copy|download`, and the card's link carries `?ref=gift`. `aiOptional` (since 2026-11-23, the `ai_optional` switch, docs/ai-optional-plan.md): while on, the app honours each
account's `aiFeatures` and a guest's device key; off, AI shows for everyone as before. Since 2026-11-26 (Hillel: most new users see AI, with the option
to hide it for good) the server treats an account as AI on unless `aiFeatures` is false, and never for someone under
18. `songPieces` (since 2026-11-26, the `song_pieces` switch, docs/song-snippets-plan.md): off, the app reads each
course without its `songPiece` steps. `practiceSet` (since 2026-11-26, the `practice_set` switch): Practise the set, for everyone once it's on, staff
before. `nextPart` (since 2026-11-26, the `next_part` switch): the next part of your song, for everyone once
it's on, staff before. `playAlong` (since 2026-12-01, the `play_along` switch, docs/play-along-plan.md): Play along on
guitar or ukulele, for everyone once it's on, staff before. `flySong` (since 2026-12-22, the `fly_song` switch,
docs/kite-game-plan.md): Fly the Song is open to this visitor, for everyone (guests too) once it's on or for this account
first: the game at `/fly-the-song` and the app's ways into it. Staff open the game either way, but see no way in from being
staff alone. `flyWaits` (since 2026-12-27, the `fly_waits` switch, on from the start; docs/fly-easy-plan.md, section 6): on a
speaker, the game's song waits where a line begins until a new singer comes in; false, it never does. `flyKey` (since 2026-12-28, the `fly_key` switch, off from the start; docs/kite-game-plan.md, "The key follows a singer who has lost it"): on a
speaker, the game's song comes to a new singer who has lost its key, for everyone (guests too) once it's on or for this account first. `choirGallery` (since 2026-11-24, the `choir_gallery` switch): `{ on, consentVersion }`, the gallery sheet's current
version. `singingTest` and `singingTestBoards` (since 2026-11-24, the `singing_test` switch, staff first, and
`singing_test_boards`): the singing test on Your voice and `singingTests.*`, and its boards. `choirEmail` (since 2026-11-24,
the `choir_email` switch): while on, the choir ready email is sent, and the app shows the take review's "We'll email
you" line and Settings' choir email row; off, none of the three, so the app never promises an email that won't come. `partLimit` (since 2026-12-21, the `part_limit` switch, docs/plus-value-plan.md feature 1): `{ "limit", "since",
"choirSongs" }`, or null while the switch is off: the parts with a take on each of your own songs (the free plan's 2;
null with Plus), the day (UTC, `YYYY-MM-DD`) it went on (a part made on a device before it is never limited), and the
slugs of their own arrangements a choir plan covers (never limited). A guest gets the free plan's. The app asks for Plus
before a third part's first take, as `takes.create` refuses it. `earlyAccess` (since 2026-12-21, docs/plus-value-plan.md feature 11): the features in
early access now, by their switch's name (a feature switch at `plus`), an empty list while there are none. Each is on
for a Plus member whose account has `earlyAccess` (a feature with its own value here, like `singingTest`, answers for that account) and
off for everyone else, until it opens to all. The app offers Try new features early only while the list isn't empty. `plusLimits` (since 2026-11-23): Plus's numbers as the site's Plus words give them, `{ "choirMinutes", "choirSongs",
"storageBytes" }`: the AI choir's part-minutes a month, about how many songs that is (minutes over 4, at least 1), and
the storage, from the server's config, so the app never types them. `aiMark` (since 2026-11-23, EU AI Act Article 50): `{ "text", "generator", "digitalSourceType" }`, the one wording
of the machine-readable marking every file holding an AI voice carries. The app writes it into its own exports that
hold one (WAV: `LIST`/`INFO` `ICMT` the text and `ISFT` the generator, and a `bext` description; MP3: ID3 `COMM` the
text and `TXXX` `AI_GENERATED` "true" and `AI_GENERATOR`); the server writes it into every MP4 it makes from AI audio
(the choir's parts and listening copies, AI guides, a shared mix holding one and its share videos), since 2026-11-24 as
standard iTunes atoms: the comment (`©cmt`) the text, and the description (`desc`) the line
`ai_generated=true;digital_source_type=<digitalSourceType>;generator=<generator>`, as the worker's iXML `USER`. The
server reads each one back before keeping it, and `app:ai-marking:existing` adds it to files made before (from
2026-11-23 to 24 the server wrote custom keys instead, `ai_generated` among them).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.config.json` | `auth.config.200.json` |

#### `auth.register`

Make an account with an email and a password. It isn't signed in yet: the verification link does
that. **`signupKey`** (optional, 20 to 128 characters): an app's own secret for this sign-up, sent again with `auth.app.verify`; without it the web gets the `sa_signup` cookie instead (`auth.verify`).
**Request:** `{ "name": "Ada", "email": "ada@example.com", "password": "...",
"birthMonth": 5, "birthYear": 1990, "ref": "hn", "elapsedMs": 41250, "nickname": "",
"invite": null, "turnstileToken": null }`:
- `timezone` (optional, since 2026-12-01): the device's own IANA zone (`Intl`), kept as the account's, so the verify
  email's "Add tomorrow to my calendar" is on the singer's clock (an unknown zone is `422`).
- `aiFeatures` (optional, since 2026-11-23, docs/ai-optional-plan.md v2): `true` or `false`, the device's AI features
  choice when it holds one, with `aiFeaturesSource` (optional, `card`, `ai-singing` or, since 2026-11-26, `hide` with `aiFeatures: false`; else on is `ai-singing` and off
  `card`); left out, it's null (not chosen; read as on since 2026-11-26, never for someone under 18; every account made
  before 2026-11-23 was set on, source `existing`).
  `account.json`'s `ageBand` is the band kept when the birth date was first given (`u18` to `65+`, null without one):
  the app's own engagement counts (`aic:*`) carry it, `unknown` while it's null.
- `birthMonth` (1 to 12) and `birthYear`: when they were born ("When were you born?", month and
  year only). A birthday counts as the last day of its month, so someone is 13 (or 18) once their
  whole birth month has passed. Under 13 answers `422 too_young` (the code alone, nothing about the
  age given) and nothing is kept. 18 and over makes the account an adult (`isAdult`); a
  17-year-old becomes one on their own when their birth month ends. Required: the old
  `ageConfirmed` ("13 or over") is refused (`422`);
- `nickname` is the honeypot (always empty), and `elapsedMs` is how long the form was open,
  timed on the device (`performance.now()`, so no clock skew): under 2000 is treated as a bot (the
  same `202`, and nothing happens);
- `ref` (optional, up to 40 letters, digits and dashes) is where they came from (`?ref=` on our
  links), kept with the account;
- `invite` (optional) is a beta invite's token: an open one gets this sign-up through paused
  sign-ups, and is accepted when the address is verified ("Templates and the beta");
- `early` (optional) is the early-access link's code (`/early/<code>`, "The mudeo email"): an
  open one gets this sign-up through paused sign-ups too, and the account is marked "from mudeo".
  The Google and Apple sign-in forms take `early` as well;
- `doneLessons` (optional, up to 200 lesson ids, letters, digits and dashes): the free course's lessons this
  device finished with a star while signed out. The verification email names the first lesson of the free course
  that is in neither these nor the account's saved progress (so a guest who finished lesson 1 at the account wall
  is sent to lesson 2); an id that isn't a lesson is ignored;
- `intended` (optional, since 2026-11-26): a path in the app to open once the address is verified (the lesson the
  sign-up came from), checked as `auth.link.send`'s is (another site, or anything that isn't one of our paths, becomes
  `/`) and kept with the verification link, so the email's link stays `/verify?token=...` and where it goes can't
  change after it's sent; `auth.verify` answers it;
- since 2026-12-23 the web's answer says `code: true`: the email carries six digits this browser can type
  (`auth.verifyCode`), and the page asks for them. It goes by the browser, never by the address: one that has an
  account answers the same (its email has no code, and says what to do). An app's sign-up answers `false`;
- limited (`sign-up`, per IP).

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `auth.accepted.json` | `auth.register.202.json` |
| 403 | `blocked` | `error.json` | `auth.register.blocked.json` |
| 403 | `turnstile_required` | `error.json` | `auth.register.turnstile_required.json` |
| 422 | `validation_failed` | `error.json` | `auth.register.validation_failed.json` |
| 422 | `too_young` | `error.json` | `auth.register.too_young.json` |
| 423 | `paused` | `error.json` | `auth.register.paused.json` |

#### `auth.link.send`

Sign in by a link sent by email ("Accept invite" with just an address): a one-time link that
signs in, or makes the account for an address that has none. **Request:** `{ "email":
"ana@example.com", "intended": "/choir/<token>", "invite": "...", "early": "...",
"turnstileToken": "..." }` (all but `email` optional):
- `intended` is a path in the app to open after (checked as sign-in's are: another site, or
  anything that isn't one of our paths, becomes `/`);
- `invite` and `early` do what they do at sign-up: they let a new account through paused
  sign-ups, and the beta invite is accepted with it;
- always `202` with the same body as `auth.register`'s, so it never says whether an address has
  an account. The link isn't sent (and the answer is the same) for a suspended account, a new
  address while sign-ups are paused and nothing given opens them, or past the address's limits
  (as the verification email's);
- the link works for 15 minutes, once; it opens `/signin/link?token=<token>` in the app, which
  posts it to `auth.link.open`;
- limited (`sign-up`, per IP); `403 blocked` as sign-up; Turnstile in shield mode.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `auth.accepted.json` | `auth.link.send.202.json` |
| 403 | `blocked` | `error.json` | `auth.link.send.blocked.json` |
| 422 | `validation_failed` | `error.json` | `auth.link.send.validation_failed.json` |

#### `auth.link.open`

The link from the email, posted by the app's `/signin/link`. **Request:** `{ "token": "..." }`.
An address with an account is signed in to it (its address verified if it wasn't); an address
without one gets its account, verified by the link, with no name, password or age yet. Answers
the account and:
- `created`: whether the account was just made;
- `intended`: where to go next (`/` if none was given);
- `needsProfile`: true while the account has no name, or neither a birth month and year nor
  "13 or over": the app asks them first ("a bit about you"), as after a first Google sign-in.

`410 link_used` for a link opened before; `410 link_expired` for one past its 15 minutes, or
unknown; `403 suspended`; `423 paused` when sign-ups closed after it was sent and nothing it
carries opens them.

**`confirm`** (Hillel: "Yes, add the confirm screen"): opened while another account is signed in
here, or in another browser than the one that asked for it (the `sa_link` cookie `auth.link.send`
sets; for `auth.verify`, the sign-up's), it answers `409 confirm_sign_in` with the account's `email`,
without using the link up: the app asks "Sign in as kim@example.com?", and sends the token again with
`"confirm": true` on a yes.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.link.open.json` | `auth.link.open.200.json` |
| 403 | `suspended` | `error.json` | `auth.link.open.suspended.json` |
| 410 | `link_used` | `error.json` | `auth.link.open.link_used.json` |
| 410 | `link_expired` | `error.json` | `auth.link.open.link_expired.json` |
| 422 | `validation_failed` | `error.json` | `auth.link.open.validation_failed.json` |
| 423 | `paused` | `error.json` | `auth.link.open.paused.json` |
| 409 | `confirm_sign_in` | `error.json` | `auth.link.open.confirm_sign_in.json` |

#### `auth.verify`

The link in the verification email: verifies the address and signs the person in. **Request:**
`{ "token": "..." }`. A link lasts 24 hours and works once.
The link is bound to the browser or app that signed up (or asked for the resend): the web's
`sa_signup` cookie, which `auth.register` sets, or an app's `signupKey`, sent with `auth.register`
(and `auth.resend`) and again here. Opened anywhere else, it still verifies the address but the
account starts fresh: the password, name and age the sign-up gave are dropped (`methods.password`
false, the profile asked again), so a stranger who signed up with someone's address keeps no way in.

**`confirm`** (Hillel: "Yes, add the confirm screen"): opened while another account is signed in
here, or in another browser than the one that asked for it (the `sa_link` cookie `auth.link.send`
sets; for `auth.verify`, the sign-up's), it answers `409 confirm_sign_in` with the account's `email`,
without using the link up: the app asks "Sign in as kim@example.com?", and sends the token again with
`"confirm": true` on a yes.

Answers the account (`data`) and, since 2026-11-26, **`intended`**: the path the sign-up (or the resend that sent
this link) gave, `/` when none was. It's answered on the fresh-start path too: it's only a path in our app. The app
prefers the tab's own `next` when it has one (the link opened in the tab that signed up).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.verify.json` | `auth.verify.200.json` |
| 410 | `link_expired` | `error.json` | `auth.verify.link_expired.json` |
| 409 | `confirm_sign_in` | `error.json` | `auth.verify.confirm_sign_in.json` |

#### `auth.verifyCode`

The six digits in the sign-up email, typed in the browser that signed up (docs/sign-up-code-plan.md): what the link does
there, without leaving the page. For a singer whose email opens in another browser, as from Instagram or Facebook.
**Request:** `{ "code": "123456" }` (spaces and hyphens allowed), and nothing else: the sign-up is found by the `sa_signup`
cookie alone, never by an address, so a code without its browser is no use. The web only: an app's sign-up (`signupKey`)
gets the link without a code.

- The code is the link's: it lasts the same 24 hours, works once, and either one ends the other. "Send it again" ends both.
- Five wrong tries end the code for good, counted before each is looked at; the link still works. `422 code_wrong` says how
  many tries are left (`triesLeft`, 4 to 1), and the fifth answers `410 code_ended`.
- **It never says whether the address has an account.** One that does gets no code, and its browser is answered exactly as a
  wrong code is, the fifth try included. Only the right code is told more: `410 code_used` (used already, by the link or
  itself, or the address was proven another way since) and `410 code_ended` (over a day old).
- `410 code_ended` too for a browser without the cookie.
- Limited (`sign-up-code`, per IP), over each code's own five tries.
- A suspended account answers `403 suspended`, as every way in.

Answers what `auth.verify` does: the account, signed in, and `intended`. Someone else signed in in this browser gives way,
with no `confirm_sign_in`: typing the code is the yes.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.verify.json` | `auth.verifyCode.200.json` |
| 422 | `code_wrong` | `error.json` | `auth.verifyCode.code_wrong.json` |
| 422 | `validation_failed` | `error.json` | `auth.verifyCode.validation_failed.json` |
| 410 | `code_ended` | `error.json` | `auth.verifyCode.code_ended.json` |
| 410 | `code_used` | `error.json` | `auth.verifyCode.code_used.json` |
| 429 | `rate_limited` | `error.json` | `auth.verifyCode.rate_limited.json` |

#### `auth.verification.resend`

Send the verification email again ("Resend" waits 60 seconds in the app). **Request:**
`{ "email": "..." }`, plus `turnstileToken` in shield mode, and `doneLessons` (optional) as `auth.register`'s, for
the email's next lesson, and `intended` (optional, since 2026-11-26) as `auth.register`'s, kept with
the new link. Answers `code` as `auth.register` does: true in the browser that signed up.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `auth.accepted.json` | `auth.verification.resend.202.json` |

#### `auth.signin`

**Request:** `{ "email": "...", "password": "...", "remember": true, "turnstileToken": null }`.
After 10 wrong passwords for one account, it waits 15 minutes whatever the network (`429`).
`403 email_unverified` comes only with the right password: send the verification again.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `auth.signin.200.json` |
| 401 | `invalid_credentials` | `error.json` | `auth.signin.invalid_credentials.json` |
| 403 | `email_unverified` | `error.json` | `auth.signin.email_unverified.json` |
| 403 | `blocked` | `error.json` | `auth.signin.blocked.json` |
| 403 | `suspended` | `error.json` | `auth.signin.suspended.json` |
| 403 | `turnstile_failed` | `error.json` | `auth.signin.turnstile_failed.json` |

#### `auth.signout`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `auth.signout.everywhere`

Sign out on every device (and forget every "remember me"), this one included. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `auth.password.forgot`

Send a reset link (valid 60 minutes). **Request:** `{ "email": "..." }`, plus `turnstileToken`
in shield mode. Limited (`password-reset`: per address and per IP).

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `auth.accepted.json` | `auth.password.forgot.202.json` |

#### `auth.password.reset`

**Request:** `{ "token": "...", "email": "...", "password": "..." }`. Signs the person in, and
signs out every other session.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `auth.password.reset.200.json` |
| 403 | `suspended` | `error.json` | `auth.password.reset.suspended.json` |
| 410 | `link_expired` | `error.json` | `auth.password.reset.link_expired.json` |
| 422 | `validation_failed` | `error.json` | `auth.password.reset.validation_failed.json` |

#### `account.show`

The signed-in account. **Request:** none. `admin` is true only for someone who passes the whole
admin gate in this session (the database flag, a Google id on the admin list, and a verified Google
sign-in now), for the app's Admin link; editors and everyone else get false. It's a convenience:
`/admin` checks the gate itself.
`aiFeaturesSource` (since 2026-11-24) says where `aiFeatures` came from: `card`, `settings`, `ai-singing`, or `existing`
for an account made before the choice (kept on but never chosen), so the app can tell a real yes from it; null while
unchosen.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.show.200.json` |

#### `account.update`

**Request:** any of `emails` (since 2026-12-06: an object of any of `signIn`, `lessons`, `choir`, `ideas`, `billing`, `notices`, each `true` or `false`: which emails come, Settings' switches; `choir` and `ideas` are the same as `choirEmail` and `ideaEmails`), `choirEmail` (`true` or `false`: email me when my choir is ready), `aiFeatures` (`true` or `false`, the AI features setting, docs/ai-optional-plan.md v2) with
`aiFeaturesSource` (`card`: the card's Try it or Not for me; `settings`, the default; `ai-singing`: a device's
arrival carried into an account that hadn't chosen; or `hide`, since 2026-11-26: "Hide AI for good", only with
`aiFeatures: false`, else `422`); only a change from `settings` is counted (`ai_switch`, by age band,
never with who), `name` (1 to 80), `handle`, `bio` (up to 300), `tried` (breadth: features tried on this device, each with the day first used, `{ "record": "2026-11-11" }`,
from config/counts.php `features`; merged with the account's, each keeping its earliest day, never taken away), `play` (Play along's I play, since 2026-12-01: `{ "instrument": "guitar" | "ukulele" | "baritone",
"leftHanded": false }`, or null for just singing; kept whole, a left-out `leftHanded` is false), `firstDay`
(the device's own arrival day, `YYYY-MM-DD`, from 2026-01-01 to tomorrow: the account keeps the earliest its devices name;
an account none has named yet reads the day it was made, and takes the first named within a day of that or before it), `nameAsked`
(only `true`, since 2026-12-02: "What should we call you?" was answered or skipped, so `account.json`'s `nameAsked` is
true and it isn't asked again; a name is saved with `name` as before),
`locale` (`en`, `es` or `de`, the
account's language: emails and pushes follow it, each sentence in English until it's translated; any of
the three may be kept before its switch is on, so a draft can be checked), `timezone`, `xHandle`,
`blueskyHandle`, `heardFrom` (one of the enum, asked once at the end of the first run),
`birthMonth` and `birthYear` (as `auth.register`'s, once: while the account has none, for a first
Google or Apple sign-in and for older accounts that ticked "13 or over"; a later answer doesn't
replace it; under 13 answers `422 too_young`; the old `ageConfirmed` is refused, `422`), `publicProfile` (N1: a public profile in the gallery; a handle and 18
or over, `403 adult_required`), `showPlusBadge` (since 2026-12-21, `true` by default: the Plus badge beside their
name on the page of a song they share, `/h/<id>`, while they have Plus; never for someone who hasn't said they're 18 or
over, whatever it says), `earlyAccess` (since 2026-12-21: `true`, try new features early, needs Plus, `403 plus_required`
with `reason: early_access`; `false` never does), `newsEmails` (since 2026-12-24, news by email, off until they say yes: `{ "on": true, "wording": "2026-12-24", "place": "card" }`
or `{ "on": false, "place": "card" }`; `wording` is the version of the words shown and `place` where (`card` or `settings`),
kept with the moment of the yes, and one the server doesn't know is `422`; a no keeps only that they answered, and its `place`
is optional; `{ "on": false, "closed": true }` is the question closed without an answer: `asked` is true from then, never a yes, and a yes that stands isn't touched; a yes from an account not known to be 18 or over is `403 adult_required`, and while
it isn't offered `422`; a no is always taken), `initials` (three letters A to Z, upper case, or null: initials on the boards; a blocked
combination is `422` on `initials`) and `boardsName` (`name` or `initials`: what the boards and
challenges show; `initials` needs initials set, else `422` on `boardsName`; under 18 it's always
initials), `hideProfile` (Hide profile: everyone else sees "Anonymous" with no
handle, picture or profile page; it overrides `publicProfile` while on and never blocks sharing,
recording or the gallery, where a hidden adult's songs are listed as Anonymous), `ideaEmails` (Ideas: emailed about new voices on your tunes), `pushTypes` (which of the bell's
kinds are pushed to the apps, `{ "like": false, ... }`; the kinds sent change, the rest stay),
`quietHours` (`{ "start": "22:00", "end": "08:00" }` in the account's time zone, or null for none), `appearance` (the theme picker: `{ "mode": "system" | "light" |
"dark", "colour": "warm" | "midnight" | "graphite" | "plum" | "stage" | null, "accent": "coral" |
"amber" | "green" | "teal" | "sky" | "indigo" | "violet" | "rose" | "custom" | null, "customAccent":
"#rrggbb" | null, "skin": "game" | "serious", "rewards": true | false | null }`, any of them (`skin` is an older app's: kept and answered, and read by nothing since
2026-12-24, when one look was left; `rewards`, Stars and badges in Settings, is null until chosen, which reads as on); `customAccent` is required with `accent: "custom"` (a `422` on
`appearance.customAccent` without it) and cleared with any other accent, and the app fits it to each
theme for contrast; the first choice
fills an unsent mode with `system` and an unsent colour or accent with null, which means not
chosen: the mode's own, Stage in dark and Warm in light, and the palette's own accent). No links in names, handles or bios. A
handle that's taken, reserved (Stackapella's own names, and look-alikes such as "stackape11a") or
not allowed is a `422` on `handle`. The account's `appearance` is null until the person chooses
one: the device's own choice stands until then, and a new device takes the account's. A new `name`, or `hideProfile` changed, redraws every share card naming them: ten a day (`429 rate_limited`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.update.200.json` |
| 403 | `adult_required` | `error.json` | `account.update.adult_required.json` |
| 403 | `plus_required` | `error.json` | `account.update.plus_required.json` |
| 422 | `validation_failed` | `error.json` | `account.update.validation_failed.json` |
| 422 | `too_young` | `error.json` | `account.update.too_young.json` |

#### `account.terms.accept`

The terms of use, accepted: the version the person was shown. Every new account agrees to the
current version when it's made (each sign-up says "By continuing you agree to the Terms of use and
the Privacy policy"), so this is for a new version: when `account.json` `terms.accepted` isn't
`terms.current`, the app asks once. **Request:** `{ "version": 2 }`. Another version than the current
answers `409 terms_changed` with `current` (`{ "version": 3 }`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.terms.accept.200.json` |
| 409 | `terms_changed` | `error.json` | `account.terms.accept.terms_changed.json` |
| 422 | `validation_failed` | `error.json` | `account.terms.accept.validation_failed.json` |

#### `account.back.create`

A signed-in device starting its day (ai-voice, 2026-12-01; the data read's point 2: an account back on another browser
counted as a new device). Its return counts against the account's first day (`account.json` `firstDay`), once an
account a day, in the same anonymous counts a guest's device sends: `back_d1`, `back_d7`, `back_d14` or `back_d30` on
exactly that day after, `back_w1` on days 1 to 6 unless an earlier return already fell in them, the tail
`back_*:<step>.<how>` for days 1, 7 and 14 and week 1 when `step` is sent, and `back_d7:song.<how>` or
`back_d14:song.<how>` with `song`. Counted as the account audience, with no ID; the account keeps only the last day
counted, never a list. Nothing on the first day, a second time the same day, or for an admin. A signed-in device
counts no `back_*` itself. **Request:** `{ "day": "2026-12-01", "step": "lesson3" | null, "how": "app" | "browser",
"song": true, "form": "phone" | "desktop" }`: `day` the device's own local day (within a day of the server's UTC date, else `422`), `step` (optional) day one's
furthest step when this device's arrival is the account's first day (else null: no tail), `how` how it was opened,
`song` (optional) a week song picked, `form` (optional; decision 5 of docs/coming-back-plan.md) phone or desktop, counted
as `back_d1|w1|d7|d14:<form>` beside the rest.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 422 | `validation_failed` | `error.json` | `account.back.create.validation_failed.json` |

#### `account.partEmail.show`

"Email me when my next part is ready" (since 2026-12-07; docs/first-song-plan.md): Hillel's one exception to no recurring
email. Only someone who tapped it, three at most, ever, and none until the `part_emails` switch is on (taps are kept till
then). About 23 hours after a part is sung, the next is offered, once. It stops when that part is sung, when lesson emails
are turned off (Settings or an email's footer), 14 days after the tap, or with the account. **Request:** none. `on`: they
will hear; `song`: which song, or null; `left`: how many of the three remain. Offer the line while `on` is false and `left`
is above 0.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `account.partEmail.json` | `account.partEmail.show.200.json` |

#### `account.partEmail.create`

The tap, and the only thing that starts them. **Request:** `{ "song": "first" | "<a library song's id>", "sung": 1, "next":
"alto" | null }`: `song` `first` is the first line of Amazing Grace, `sung` how many of its parts they've sung, `next` a
library song's next part by its key (never needed for `first`; null once every part is sung). Someone's own arrangement
isn't taken (an email never carries what a person typed). It turns lesson emails on if they were off. Tapped for another
song, it moves to it; for the same part again, its 23 hours aren't started again.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `account.partEmail.json` | `account.partEmail.create.200.json` |
| 403 | `email_unverified` | `error.json` | `account.partEmail.create.email_unverified.json` |
| 422 | `validation_failed` | `error.json` | `account.partEmail.create.validation_failed.json` |

#### `account.partEmail.update`

A part sung. **Request:** as the tap's. Nothing at all for someone who hasn't tapped, for another song, or for no more
parts than before, so it can be called after every part.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 422 | `validation_failed` | `error.json` | `account.partEmail.update.validation_failed.json` |

#### `account.partEmail.delete`

Stop them. Only a new tap starts them again. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

**An email's calendar file** (docs/coming-back-plan.md, decision 2; a server page, not an API call): the verify email
and a Google or Apple sign-up's one "Your next lesson" email carry "Add tomorrow to my calendar: Morning · Evening",
each `GET /calendar/tomorrow.ics?at=morning|evening&lesson=<id>&tz=<zone>` on the app's host. `tz` is the zone the
singer's device gave the account (`auth.register`'s `timezone`, `account.update`'s, or practice reminders'); an
account with none gets no links. It answers the entry as a file (`text/calendar`): at 9:00 or 19:00 on the singer's own
clock (a floating time) on the day after the tap in `tz`, with the lesson's link tagged `back-calendar`. Nothing is kept
or counted; `back-calendar` arrivals are. A bad or missing `at`, `lesson` or `tz` is `422`.

#### `account.handle.check`

As the person types a handle. **Request:** `?handle=`. Limited like the API.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.handle.json` | `account.handle.check.200.json` |

#### `account.email.update`

Change the email: a confirmation link goes to the new address (it shows as `pendingEmail` until
then), and the old address is told, with "This wasn't me". **Request:** `{ "email": "...",
"password": "..." }` (the password, or a recent sign-in). Limited (`email-change`: 3 a day).

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `auth.accepted.json` | `account.email.update.202.json` |
| 403 | `recent_sign_in_required` | `error.json` | `account.email.update.recent_sign_in_required.json` |
| 422 | `validation_failed` | `error.json` | `account.email.update.validation_failed.json` |

#### `account.email.confirm`

The link sent to the new address. **Request:** `{ "token": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.email.confirm.200.json` |
| 410 | `link_expired` | `error.json` | `account.email.confirm.link_expired.json` |

#### `account.email.revert`

The undo link sent to the old address when the email changes, for a change the person didn't
make. The old address comes back (verified), every session and "remember me" ends, so whoever
changed it is signed out, and the password is cleared (they may know it): the page then offers
"Choose a new password" (`auth.password.forgot`, to the `email` it answers with: the address the
link was sent to). The link lasts 7 days, and a later change's undo link never cancels it.
**Request:** `{ "token": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.email.revert.json` | `account.email.revert.200.json` |
| 409 | `email_taken` | `error.json` | `account.email.revert.email_taken.json` |
| 410 | `link_expired` | `error.json` | `account.email.revert.link_expired.json` |

#### `account.password.update`

Set a password (an account that has none adds one, after a recent sign-in), or change it.
**Request:** `{ "currentPassword": "...", "password": "..." }`. Signs out every other session.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.password.update.200.json` |
| 403 | `recent_sign_in_required` | `error.json` | `account.password.update.recent_sign_in_required.json` |
| 422 | `validation_failed` | `error.json` | `account.password.update.validation_failed.json` |

#### `account.methods.delete`

Remove a sign-in method: `google`, `apple`, `event-schedule` (or `event_schedule`, as
`auth.config` spells it) or `password`. The last one can't be removed
(`409 last_method`). It needs a recent sign-in. Adding Google or Apple is a sign-in navigation
with `link=1`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.methods.delete.200.json` |
| 403 | `recent_sign_in_required` | `error.json` | `account.methods.delete.recent_sign_in_required.json` |
| 409 | `last_method` | `error.json` | `account.methods.delete.last_method.json` |

#### `account.avatar.update`

**Request:** `multipart/form-data` with `avatar` (a JPEG, PNG or WebP, up to 2 MB and 3000 pixels
a side). The server
makes a square JPEG for the CDN.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.avatar.update.200.json` |
| 422 | `validation_failed` | `error.json` | `account.avatar.update.validation_failed.json` |

#### `account.avatar.delete`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.show.json` | `account.avatar.delete.200.json` |

#### `account.export.create`

Download my data: prepared in the background (every take, harmony and review as links, and the
account's records), then an email says it's ready. **Request:** none. Limited (`data-export`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `account.export.json` | `account.export.create.202.json` |

#### `account.export.show`

The latest export: `url` is a signed link valid for 7 days. `failed` means it couldn't be made
(asking again starts a new one). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.export.json` | `account.export.show.200.json` |

#### `account.delete`

Delete the account (it signs out). Recordings go through the bin purge; nothing can be restored
afterwards. **Request:** `{ "password": "..." }` (or a recent sign-in). An account that hasn't
answered the age question yet (`birthGiven: false`, and no old "13 or over") needs neither: the
under-13 answer may come long after a Google or Apple sign-in.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 403 | `recent_sign_in_required` | `error.json` | `account.delete.recent_sign_in_required.json` |

### The apps: device tokens

The native apps (iOS, Android, desktop; `~/Code/stackapella-mobile`) sign in to this same API with
tokens instead of the session cookie, agreed between the backend and the mobile agent
(2026-10-27). Nothing here changes the web. Operations whose "Who" starts with "An app" are the
apps' only: the web's `api.js` doesn't have them.

- **Bearer, not cookies.** An app sends `Authorization: Bearer <access token>` on every call. A
  bearer request never gets a `Set-Cookie` and is never a `419`: there's no CSRF without cookies.
  It sends `X-App-Version` as the web does. (The device's platform is the one its sign-in sent.)
- **Every other operation answers a bearer request exactly as it answers a session:** the same
  request, responses and codes.
- **A device** is one sign-in in an app: Settings' "Signed in on". Its **access token** (`sat_...`)
  lasts an hour; its **refresh token** (`srt_...`) lasts 400 days from when it was last used (since
  2026-11-09; was 90), and
  each `auth.app.refresh` replaces it. A replaced refresh token still works for 60 seconds (a lost
  answer, two requests racing); after that it signs the device out (`401 token_reused`). The
  server keeps only hashes of both.
- **What a 401 means to an app:** `token_expired` (a known access token past its hour): refresh,
  then repeat the call. `unauthenticated` (an unknown token, or its device signed out),
  `refresh_invalid` or `token_reused`: signed out on this device, keeping what's on it.
- **Sign-in in an app** takes `device`: `{ "name": "Ada's iPhone", "platform": "ios", "model":
  "iPhone17,1", "appVersion": "0.1.0", "replace": null }`. `replace` is the app's own device id,
  to sign in again on it (a new pair of tokens, and a new `signedInAt`, the recent sign-in clock),
  honoured only when the call carries that device's access token as its bearer (even past its
  hour); otherwise it's a new device, and the account is emailed about it as any new one is.
  Linking Google or Apple in Settings gives a new pair but keeps `signedInAt`.
- **Shield mode, blocks, paused sign-ups, suspension and the age question** are as on the web. In
  shield mode the app shows Turnstile in a web view and sends its token as `turnstileToken`.
- **Limits:** sign-ins share the web's limits and counters for the same address and network;
  `auth.app.refresh` allows 60 an hour per account (and 1,200 an hour per network). Bearer tokens
  that fail are counted per network (30 a minute, then `429`); a valid one always passes.
- **Before launch** an app has no beta pass cookie: `appPass.claim` gives a pass it sends as
  `X-App-Pass`, and `auth.config` then says `comingSoon: false`. A device signed in needs none.
- **Deleting the account** (`account.delete`, as it is) signs out every device and revokes, with
  Apple, the refresh token kept from an app's Sign in with Apple. `auth.signout.everywhere` signs
  out every device too.

#### `auth.app.signin`

Email and password. **Request:** `{ "email": "...", "password": "...", "device": { ... },
"turnstileToken": null }`. The same answers and limits as `auth.signin` (the wait after 10 wrong
passwords included), with tokens instead of a session.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.app.tokens.json` | `auth.app.signin.200.json` |
| 401 | `invalid_credentials` | `error.json` | `auth.app.signin.invalid_credentials.json` |
| 403 | `email_unverified` | `error.json` | `auth.app.signin.email_unverified.json` |
| 403 | `blocked` | `error.json` | `auth.app.signin.blocked.json` |
| 403 | `suspended` | `error.json` | `auth.app.signin.suspended.json` |
| 403 | `turnstile_required` | `error.json` | `auth.app.signin.turnstile_required.json` |
| 403 | `turnstile_failed` | `error.json` | `auth.app.signin.turnstile_failed.json` |

#### `auth.app.google`

Google Sign-In on the device gives an ID token, which the server checks (Google's keys, `iss`,
`exp`, `aud` one of the apps' client IDs, `email_verified`). **Request:** `{ "idToken": "...",
"nonce": "..." | null, "device": { ... }, "invite": null, "early": null, "link": false,
"turnstileToken": null }`. `nonce` (32 to 128 characters) is the one the app gave Google's SDK
for this launch, when it gave one; a token that carries a nonce must come with it (`401
invalid_token` otherwise). Each ID token signs in once: after a lost reply, get a new one. A
first sign-in makes the account as the web's does (`birthGiven: false`). `early` is an
early-access or shared invite code, `invite` a beta invite's token, as on the web. `link: true`,
with a bearer token and a recent sign-in, adds Google to the signed-in account (Settings).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.app.tokens.json` | `auth.app.google.200.json` |
| 401 | `invalid_token` | `error.json` | `auth.app.google.invalid_token.json` |
| 403 | `unverified` | `error.json` | `auth.app.google.unverified.json` |
| 403 | `blocked` | `error.json` | `auth.app.google.blocked.json` |
| 403 | `suspended` | `error.json` | `auth.app.google.suspended.json` |
| 403 | `turnstile_required` | `error.json` | `auth.app.google.turnstile_required.json` |
| 403 | `recent_sign_in_required` | `error.json` | `auth.app.google.recent_sign_in_required.json` |
| 409 | `linked_elsewhere` | `error.json` | `auth.app.google.linked_elsewhere.json` |
| 423 | `paused` | `error.json` | `auth.app.google.paused.json` |

#### `auth.app.apple`

Sign in with Apple on the device gives an identity token and an authorisation code. The server
checks the token (Apple's keys, `aud` the app's bundle id) and exchanges the code for Apple's
refresh token, which it keeps to revoke when the account is deleted (App Store Guideline
5.1.1(v)). Apple gives the name only the first time, so the app passes it on. **Request:** `{
"identityToken": "...", "authorizationCode": "...", "nonce": "...", "name": "Ada" | null,
"device": { ... }, "invite": null, "early": null, "link": false, "turnstileToken": null }`.
`nonce` (required, 32 to 128 characters) is new for each sign-in: the app gives Apple its SHA-256
as lowercase hex, sends the nonce itself here, and the token must carry that hash (`401
invalid_token` otherwise). Each identity token signs in once.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.app.tokens.json` | `auth.app.apple.200.json` |
| 401 | `invalid_token` | `error.json` | `auth.app.apple.invalid_token.json` |
| 403 | `blocked` | `error.json` | `auth.app.apple.blocked.json` |
| 403 | `suspended` | `error.json` | `auth.app.apple.suspended.json` |
| 403 | `turnstile_required` | `error.json` | `auth.app.apple.turnstile_required.json` |
| 403 | `recent_sign_in_required` | `error.json` | `auth.app.apple.recent_sign_in_required.json` |
| 409 | `linked_elsewhere` | `error.json` | `auth.app.apple.linked_elsewhere.json` |
| 423 | `paused` | `error.json` | `auth.app.apple.paused.json` |

#### `auth.app.verify`

The verification link (`/verify?token=...`) opens the app, which verifies the address and signs
in on this device. Sign-up itself is `auth.register`. **Request:** `{ "token": "...", "device": {
... } }`. A link lasts 24 hours and works once.
Send `"signupKey"`, the app's own secret (20 to 128 characters) it sent with `auth.register`: without
it the account starts fresh, as `auth.verify` explains.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.app.tokens.json` | `auth.app.verify.200.json` |
| 410 | `link_expired` | `error.json` | `auth.app.verify.link_expired.json` |

#### `auth.app.refresh`

A new access token and refresh token (`account` left out). **Request:** `{ "refreshToken": "..."
}`, with no bearer token. Limited (30 an hour per device).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `auth.app.tokens.json` | `auth.app.refresh.200.json` |
| 401 | `refresh_invalid` | `error.json` | `auth.app.refresh.refresh_invalid.json` |
| 401 | `token_reused` | `error.json` | `auth.app.refresh.token_reused.json` |
| 429 | `rate_limited` | `error.json` | `auth.app.refresh.rate_limited.json` |

#### `auth.app.signout`

Signs this device out. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `account.devices.list`

Settings' "Signed in on": the person's devices in the apps, the most recently used first;
`current` is the one asking. The web's own sessions aren't listed. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.devices.json` | `account.devices.list.200.json` |

#### `account.devices.delete`

Signs a device out; the current one is the same as `auth.app.signout`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `account.devices.delete.not_found.json` |

#### `account.devices.push.update`

The push token the app's device got from Apple (APNs) or Google (FCM), so the bell is pushed to
it. **Request:** `{ "platform": "apns", "token": "<the token>", "environment": "production" }`:
`platform` `apns` or `fcm`; `environment` (`sandbox` or `production`) only for APNs, whose tokens
are for one (TestFlight's and the App Store's are `production`). Only for the device asking (the
bearer's): a browser's session answers `403 app_only`. A device holds one token, and a new one
replaces it; signing the device out clears it; the same token on another device (a reinstall) is
taken off that one. Answers the device (`push: true`). Limited (20 an hour).

What's pushed, while push is on (the server's `APP_PUSH_ENABLED`): one push for each new bell item
(`bellItem.json`'s kinds; a day's likes on one harmony, or voices on one idea, push once, when the
first comes), to each of the account's devices with a token, if `account.pushTypes` has its kind
on. During the account's `quietHours` (in its `timezone`) a push waits until they end; one that
couldn't go within 12 hours is dropped. No badge counts.
- APNs: `{ "aps": { "alert": { "title", "body" }, "sound": "default", "thread-id": "<kind>" },
  "type": "<kind>", "url": "<path>" }`.
- FCM: `notification: { title, body }`, `data: { type, url }`.
- `title` and `body` are worded by the server in the account's language; `url` is an app path,
  the web's own: `/h/<id>` (a harmony), `/ideas/<id>`, `/@<handle>`, `/songs/<slug>`, or `/`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.device.json` | `account.devices.push.update.200.json` |
| 403 | `app_only` | `error.json` | `account.devices.push.update.app_only.json` |
| 422 | `validation_failed` | `error.json` | `account.devices.push.update.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `account.devices.push.update.rate_limited.json` |

#### `account.devices.push.delete`

No more pushes to the device asking (its token forgotten). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 403 | `app_only` | `error.json` | `account.devices.push.delete.app_only.json` |

#### `appPass.claim`

The beta pass for an app: a preview, early-access, shared invite or beta invite link opens the
app, which claims a pass with the link's code. The pass is a signed expiry, as the cookie is (400
days), sent as `X-App-Pass`. A preview gives a pass, never an account; early-access and invite
codes also go in `auth.register`, `auth.app.google` and `auth.app.apple` as `early`, a beta
invite's as `invite`, exactly as on the web. **Request:** `{ "kind": "preview" | "early" | "invite"
| "beta", "code": "..." }`. A link that isn't open now (paused, full, closed, or a code that isn't
one) is `410 link_closed`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `appPass.json` | `appPass.claim.200.json` |
| 410 | `link_closed` | `error.json` | `appPass.claim.link_closed.json` |
| 422 | `validation_failed` | `error.json` | `appPass.claim.validation_failed.json` |

### Projects and cloud save (M4)

**The device first** (`docs/backend-plan.md` C5). IndexedDB stays the working copy; while signed
in, the outbox sends each change here, and `sync.pull` brings other devices' changes back. Each says
whose it is (`X-Account`, "Requests"), so one account's songs never reach another's. Every
operation here answers `401 unauthenticated` signed out, and `404 not_found` for a project, part or
take that belongs to someone else (never `403`, so IDs can't be probed). Beta singers' recording
projects never sync, and don't count toward the limit.

- **IDs:** projects, parts and takes keep the UUID the device gave them (`crypto.randomUUID()`), so
  a record made offline needs no remapping. The API addresses them by it.
- **Versions:** every project and part carries `version`. A save or a delete sends the `version`
  it was based on (`0` to make one) and gets the next back. A stale one answers `409
  version_conflict` with the server's copy in `current`: the app asks, per part, "Changed on
  another device: Keep mine or Use theirs" (keeping mine saves again with `current.version`). A
  project's `settings` are mostly one device's practice state, so the app may merge them without
  asking.
- **Replays:** every save and delete carries a `changeId` (a UUID per outbox entry). The record
  keeps its last one, so a request repeated after a lost answer answers `200` (or `204`) with the
  record as it is, never a conflict.
- **Order:** a project before its parts, a part before its takes, and `takes.create` before the
  `parts.save` that points at the take. A part whose project the server doesn't have answers `409
  project_missing`, a take whose part it doesn't have `409 part_missing`: send the parent first.
- **Deleted is deleted:** a part that was deleted answers `409 part_gone` to a save (even with
  `version: 0`) and to `takes.create`; the app can offer to keep the person's work as a new part.
  Deleting again answers `204`.
- **Takes are immutable,** `offsetFrames` included (where it was recorded, at its own rate), so an
  Undo plays an old take where it was. The part's `nudgeFrames` moves its current take (at that
  take's rate; the app sets it to 0 for a new take). Audio never conflicts, only settings.
- **`settings`** on a project or a part is the app's own (practice progress, the template copy, the
  views, `useGuide`...), stored and returned as sent: at most 256 KB for a project, 16 KB for a part.
- **The bin** (C3): a deleted project waits 30 days with its parts and takes; a take waits 30 days
  once its part plays another `ready` take (so a replacement that never arrives leaves the old one
  playing), or once its part is deleted. Then they go for good. The bin doesn't count toward
  storage.
- **Limits** (`usage.show`): since 2026-11-07 the free plan's one limit is its storage allowance
  (1 GB; Plus: 50 GB); no plan limits projects (`projects.limit` is null). `403 storage_limit` says
  so, with `usedBytes` and `limitBytes` for the meter. (`403 project_limit` and `project_read_only`
  `limit` come only on an install that sets a project limit: a project beyond it after a downgrade
  stays readable, and changes to it answer `403 project_read_only`; nothing is deleted.) An unverified account (trust level 0)
  saves projects and parts, but its takes wait (`403 email_unverified`) until it's verified.
- **Moving browser projects in** (first sign-in): the app saves each with `version: 0`; one past an
  install's project limit answers `403 project_limit` and stays on the device, marked "not saved to
  your account".
- **Audio** goes up as a 16-bit mono WAV by presigned `PUT` ("Uploads"), at any rate from 8000 to
  192000 Hz, and comes down as FLAC (lossless, at the take's `sampleRate`: decode it at that rate,
  not the AudioContext's, so frame counts stay exact). Peaks are the absolute maximum of each
  `framesPerPeak` frames, 0 to 1, as the app works them out: 512, or for a long take a larger
  power of two, so a take has at most 16384 peaks. Draw a take by its own `framesPerPeak`.
- **Peaks** (`peaks8` on every take): base64, one byte per peak (the same encoding as a share's
  tracks), about a quarter of the size of numbers, which matters on a first sync (a two-minute take
  has some 11,000 peaks). `?peaks=8`, which the web and the apps sent while numbers were the
  default, is still accepted and changes nothing. **Byte for byte:** each peak is clamped to 0..1,
  times 255, rounded to the nearest whole number with halves away from zero (JavaScript's
  `Math.round`, Dart's `round()`), so 0.5 is 128; decode as byte / 255. Peaks
  `[0, 0.5, 1, 0.25]` are the bytes `[0, 128, 255, 64]`, `peaks8` `"AID/QA=="`. Peaks only come
  down: the server makes them from the uploaded WAV, and no request takes them.
- **A pending upload:** a take never completed keeps its row (`uploading`) while its part exists,
  and its upload file is deleted after a day; `takes.create` with the same `id` gives a fresh
  `upload`. A `failed` take is final: the app sends the recording again under a new `id`.

#### `sync.pull`

Everything that changed since `cursor` (omit it for everything), in the order it changed:
projects (binned ones too, with `binnedAt`), parts, takes, and `removed` (a part deleted, or a
project or take gone for good). `meta.more` means call again with `meta.cursor` straight away; a
part may arrive before its project across pages, so apply a pull once `more` is `false`. The cursor
is a per-account change number given inside the change's own transaction, so a change that commits
late is never skipped. Deletions are remembered 90 days: an older cursor answers `410
cursor_expired`, and the app pulls again without one, where any synced record not listed (and not
in its outbox) is gone. A page also ends early once its takes' peaks get heavy (about 1.5 MB).
**Request:** `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `sync.pull.json` | `sync.pull.200.json` |
| 410 | `cursor_expired` | `error.json` | `sync.pull.cursor_expired.json` |
| 422 | `validation_failed` | `error.json` | `sync.pull.validation_failed.json` |

#### `projects.show`

A project with its parts and their current takes (for opening one that isn't on this device yet).
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `projects.show.json` | `projects.show.200.json` |
| 404 | `not_found` | `error.json` | `projects.show.not_found.json` |
| 410 | `removed_from_project` | `error.json` | `projects.show.removed_from_project.json` |

#### `projects.save`

Make or change a project. **Request:** `{ "changeId": "<uuid>", "version": 3, "title": "Amazing
Grace", "bpm": 80, "key": "G", "timeSignature": "3/4", "template": { "id": "amazing-grace",
"version": 2 }, "settings": {...}, "createdAt": "<when the device made it>" }`:
- `title` 0 to 120 characters: blank until the person names it in the studio (the app shows
  "Untitled song" for a blank one, in lists, exports and shares); `bpm` 20 to 300; `key` a key name or `null`; `timeSignature` like
  `4/4`; `template` `null` for a project not from a template;
- a binned project answers `409 binned` (restore it first), here and for its parts and takes;
- `version` must be `0` to make one; a project that's gone (purged) answers `404 not_found`. Saves are limited to 3000 an hour per account, with `parts.save` (`429 rate_limited`), and no account keeps more than 2000 projects, the bin included (`403 project_limit`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `project.saved.json` | `projects.save.200.json` |
| 403 | `project_limit` | `error.json` | `projects.save.project_limit.json` |
| 403 | `project_read_only` | `error.json` | `projects.save.project_read_only.json` |
| 409 | `version_conflict` | `error.json` | `projects.save.version_conflict.json` |
| 409 | `binned` | `error.json` | `projects.save.binned.json` |
| 422 | `validation_failed` | `error.json` | `projects.save.validation_failed.json` |
| 403 | `owner_only` | `error.json` | `projects.save.owner_only.json` |
| 403 | `plus_required` | `error.json` | `projects.save.plus_required.json` |

#### `projects.delete`

To the bin for 30 days, with its parts and takes. **Request:** `?version=&changeId=`. Deleting one
already in the bin answers `204`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 409 | `version_conflict` | `error.json` | `projects.delete.version_conflict.json` |
| 403 | `owner_only` | `error.json` | `projects.delete.owner_only.json` |

#### `projects.restore`

Back from the bin, as it was (one that isn't in the bin answers as it is). Restoring past the
project limit answers `403 project_limit`, and past the storage allowance (its takes count again)
`403 storage_limit`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `project.saved.json` | `projects.restore.200.json` |
| 403 | `project_limit` | `error.json` | `projects.restore.project_limit.json` |
| 403 | `storage_limit` | `error.json` | `projects.restore.storage_limit.json` |
| 403 | `owner_only` | `error.json` | `projects.restore.owner_only.json` |

#### `parts.save`

Make or change a part. **Request:** `{ "changeId": "<uuid>", "projectId": "<uuid>", "version": 0,
"order": 1, "name": "Alto", "color": "#e4a94b", "volume": 1, "pan": 0, "muted": false, "solo":
false, "nudgeFrames": 0, "trimStartFrames": 0, "trimEndFrames": 0, "templatePartKey": "alto",
"kind": "voice", "currentTakeId": "<uuid or null>", "settings": {...}, "createdAt": "<when the device
made it>" }`:
- `kind` `voice` or `instrument` (for the credits' "played by"), optional: left out, the stored one
  stays, and a new part is a voice;
- `name` 1 to 60 characters; `color` lower-case `#rrggbb`; `order` 0 or more (ties are broken by
  `id`); `volume` 0 to 2, `pan` -1 to 1; `nudgeFrames` any integer; the trims 0 or more;
- `currentTakeId` must be one of this part's takes (any status, so the device can point at a take
  still uploading, and a binned one comes out of the bin: an offline Undo is just this save). The
  take it replaces is kept (see "A part's kept takes"), and so is the one a `null` leaves;
- a part's project can't change. Limited with `projects.save` (`429 rate_limited`, 3000 an hour per account).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `parts.show.json` | `parts.save.200.json` |
| 403 | `project_read_only` | `error.json` | `parts.save.project_read_only.json` |
| 403 | `storage_limit` | `error.json` | `parts.save.storage_limit.json` |
| 409 | `version_conflict` | `error.json` | `parts.save.version_conflict.json` |
| 409 | `binned` | `error.json` | `parts.save.binned.json` |
| 409 | `part_gone` | `error.json` | `parts.save.part_gone.json` |
| 409 | `project_missing` | `error.json` | `parts.save.project_missing.json` |
| 422 | `validation_failed` | `error.json` | `parts.save.validation_failed.json` |
| 403 | `not_your_part` | `error.json` | `parts.save.not_your_part.json` |

#### `parts.delete`

The part goes; its takes go to the bin. **Request:** `?version=&changeId=`. Deleting one already
gone answers `204`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 409 | `version_conflict` | `error.json` | `parts.delete.version_conflict.json` |
| 403 | `not_your_part` | `error.json` | `parts.delete.not_your_part.json` |

#### `takes.create`

Start sending a take. **Request:** `{ "id": "<uuid>", "partId": "<uuid>", "sampleRate": 48000,
"frames": 2304000, "offsetFrames": -960, "bytes": 4608044, "sha256": "<64 hex>", "scores": {...} }`:
- `bytes` must be a 16-bit mono WAV of `frames` (44-byte header), at most 10 minutes; `offsetFrames`
  any integer, at `sampleRate`; `scores` (optional, at most 16 KB) is the score summary, kept for
  the history; `played` (optional, since 2026-12-01, docs/play-along-plan.md) marks a take recorded while playing
  guitar or ukulele: it has no stars, so its `scores` aren't kept, and `take.json` says `played` for good;
  `source` (optional, since 2026-12-22, docs/kite-game-plan.md "Flight as a take") is `flight` for a take flown in
  Fly the Song, else `sing` (absent is Sing): kept, and `take.json` says it, to tell flights apart; never a different kind
  of take;
  `layer` (optional, since 2026-12-23), 1 to 4, read only with `source: flight`: which of the singer's own flights sung over each other
  this is. From the third, a free account gets `403 plus_required` with `reason: part_limit`, `limit` (2) and `used`, on any song, while the `part_limit` switch
  is on. It's the app's own word, not kept and not checked against anything: a client that leaves it out isn't caught. Without it, every part of a library song stays free;
- `403 email_unverified`: an unverified account's takes wait until it's verified;
- `403 storage_limit`: it doesn't fit in the allowance, counting the part's current take as gone
  (so re-recording at the limit works);
- **parts on your own songs: 2 free, unlimited with Plus** (since 2026-12-21, the `part_limit` switch, on;
  docs/plus-value-plan.md, feature 1): the first take of a part with none yet (a take that didn't fail and isn't in the
  bin), on one of the owner's own songs, where two other parts already have one, answers `403 plus_required` with
  `reason: part_limit`, `limit` (2) and `used` (the other parts with a take), so the app shows its Plus sheet. The owner's
  plan decides. An own song is the owner's project with no template, or a template of their own that isn't a song we
  gave them; never a library song, someone else's arrangement (learning), a song kept from a course
  (`settings.fromLesson`) or a choir's own song a choir plan covers (auth.config `partLimit.choirSongs`). A retake, and
  every part that already has a take, are never refused; a part made on a device before `partLimit.since` is exempt
  (a guest's songs). Counts: `own_part_new:free|plus` (each new part on an own song), `part_limit_reached` (each
  refusal);
- the `upload` URL opens its `PUT` for 3 minutes (see "Uploads"); the same `id` again answers the take as it is, with a fresh
  `upload` while it's `uploading`; the
  same `id` with other numbers (another `sha256`) is a `422` on `id`;
- limited (`take-uploads`), and by bytes a day per account (2,000 MB free, 10,000 MB with Plus):
  `429 rate_limited` with `retryAfter`; pausable (`423 paused`, by the uploads switch). Waits while two of the account's takes are still being made (`429 rate_limited`, `retryAfter` 30).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `takes.create.json` | `takes.create.201.json` |
| 403 | `age_unconfirmed` | `error.json` | `takes.create.age_unconfirmed.json` |
| 403 | `email_unverified` | `error.json` | `takes.create.email_unverified.json` |
| 403 | `project_read_only` | `error.json` | `takes.create.project_read_only.json` |
| 403 | `storage_limit` | `error.json` | `takes.create.storage_limit.json` |
| 409 | `binned` | `error.json` | `takes.create.binned.json` |
| 409 | `part_gone` | `error.json` | `takes.create.part_gone.json` |
| 409 | `part_missing` | `error.json` | `takes.create.part_missing.json` |
| 422 | `validation_failed` | `error.json` | `takes.create.validation_failed.json` |
| 403 | `not_your_part` | `error.json` | `takes.create.not_your_part.json` |
| 429 | `rate_limited` | `error.json` | `takes.create.rate_limited.json` |
| 403 | `shared_paused` | `error.json` | `takes.create.shared_paused.json` |
| 403 | `plus_required` | `error.json` | `takes.create.plus_required.json` |

#### `takes.complete`

The `PUT` is done: the server checks the size and SHA-256, then makes the FLAC and the peaks
(`processing`, then `ready`, or `failed` with its `failure`). `409 upload_incomplete` and `409
upload_mismatch` mean: send the file again, then call this again. Calling it again later answers
the take as it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `takes.show.json` | `takes.complete.200.json` |
| 409 | `upload_incomplete` | `error.json` | `takes.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `takes.complete.upload_mismatch.json` |

#### `takes.show`

A take, with `url` (the FLAC, valid 15 minutes) once it's `ready`. **Request:** none. At most 5000 a day per account
(`429 rate_limited`; a restore on a new device fetches each take once).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `takes.show.json` | `takes.show.200.json` |
| 404 | `not_found` | `error.json` | `takes.show.not_found.json` |
| 403 | `plus_required` | `error.json` | `takes.show.plus_required.json` |
| 429 | `rate_limited` | `error.json` | `takes.show.rate_limited.json` |

#### `takes.restore`

Back from the bin as its part's current take, at `nudgeFrames` (default 0); the current one is
kept (see "A part's kept takes"). This is Undo across devices (offline, the same is a `parts.save`). One that's already
current answers as it is. A take whose part was deleted can't come back (`409 part_gone`).
**Request:** `{ "nudgeFrames": 0 }`, optional.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `parts.show.json` | `takes.restore.200.json` |
| 403 | `project_read_only` | `error.json` | `takes.restore.project_read_only.json` |
| 403 | `storage_limit` | `error.json` | `takes.restore.storage_limit.json` |
| 409 | `part_gone` | `error.json` | `takes.restore.part_gone.json` |
| 409 | `binned` | `error.json` | `takes.restore.binned.json` |
| 403 | `not_your_part` | `error.json` | `takes.restore.not_your_part.json` |

#### A part's kept takes

Hillel: "add an undo option to go back to the last take if it was better. Maybe keep all takes so
users can swap to try." A take a part stops playing is **kept**, never binned: when a new take
replaces it (`takes.create`, a `parts.save` that changes `currentTakeId`, `takes.restore`), the old
one stays the part's, counting toward storage, until it's deleted. (`takes.create`'s storage check
still counts the current take as gone, so re-recording at the limit works; the kept one then counts,
which can only stop the next new take.)

#### `parts.takes.list`

Every kept take of a part, newest first: binned and failed ones are left out. Each item is the take
(`take.json`, with its `url` once ready, valid 15 minutes), whether it's `current`, `recordedBy`
(a singer on a shared song's name, null for the owner's own), `pitchPercent` (from the scores
`takes.create` sent, else null) and `durationSeconds`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `parts.takes.list.json` | `parts.takes.list.200.json` |
| 404 | `not_found` | `error.json` | `parts.takes.list.not_found.json` |

#### `parts.takes.use`

One of the part's kept takes becomes its current one, whole: the part's `nudgeFrames`,
`trimStartFrames` and `trimEndFrames` go back to 0, as for a new take. The take it replaces is
kept. Already current, it answers the part as it is. **Request:** none. Answers the part, as
`parts.save`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `parts.show.json` | `parts.takes.use.200.json` |
| 403 | `not_your_part` | `error.json` | `parts.takes.use.not_your_part.json` |
| 403 | `project_read_only` | `error.json` | `parts.takes.use.project_read_only.json` |
| 404 | `not_found` | `error.json` | `parts.takes.use.not_found.json` |
| 409 | `take_not_ready` | `error.json` | `parts.takes.use.take_not_ready.json` |

#### `takes.delete`

A kept take goes to Recently deleted (`bin.list`, 30 days, back with `takes.restore`). Never the
part's current take (`409 take_current`: pick another first). One already there answers `204` too.
**Request:** none; or the query `everywhere=1`, when the recording itself is to go (Delete on a
flight of Fly the Song): a part it's current on goes back to its guide, and every shared flight
sung with it comes down, as `harmonies.delete` does, also when the take was already there. Only
whoever sang it may (`403 not_your_part`), and `takes.restore` brings back the take, never the links.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 403 | `not_your_part` | `error.json` | `takes.delete.not_your_part.json` |
| 404 | `not_found` | `error.json` | `takes.delete.not_found.json` |
| 409 | `take_current` | `error.json` | `takes.delete.take_current.json` |
#### `bin.list`

"Recently deleted": binned projects and takes, newest first, each with when it goes for good.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `bin.list.json` | `bin.list.200.json` |

#### `bin.purge`

"Delete now": one item of "Recently deleted" goes for good at once, as it would 30 days on (its
files too, and a tombstone for other devices). `kind` is `project` (one they own, with its parts
and takes) or `take` (one they recorded, outside a deleted project). One that's already gone, or
isn't in the bin, answers `404`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `bin.purge.not_found.json` |

#### `bin.purgeTakes`

"Clear older takes": every take they recorded on this project that's in the bin goes for good at
once. `freedBytes` is what it freed (0 when there was nothing to clear). A project they neither
own nor sing on, or one in the bin, answers `404`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `bin.purgeTakes.json` | `bin.purgeTakes.200.json` |
| 404 | `not_found` | `error.json` | `bin.purgeTakes.not_found.json` |

#### `usage.show`

The plan, and what counts toward it. `storage.projects` is each project (outside the bin) with
takes they recorded, largest first: `bytes` its current takes, `binBytes` its older takes in the
bin (which don't count, and `bin.purgeTakes` clears). `allowances` (since 2026-11-29, UX review ★5, Settings' Free plan
list) is each free allowance and how much is used, in one place: `tracks` ({ freeSong }, tracks.claim's first song),
`mixes` and `songs` ({ used, limit }: mixes.claim's 3, projects.save's song_limit of 5; `songs` null until that limit
lands), `parts` ({ limit }: parts with a take on each own song, the free plan's 2; null while the `part_limit` switch is off,
since 2026-12-21), `flightVideo` ({ used, limit }: flightVideos.claim's 1; null while `flight_shares` is off, since 2026-12-23), `choir` ({ freeLeft, free }, the
AI choir's free songs; null while own choir isn't on for them), `privateSongs` ({ used, limit }, private or unlisted
arrangements kept, the free plan's 1) and `storage` ({ usedBytes, limitBytes }). Each `limit` is null with Plus.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `usage.show.json` | `usage.show.200.json` |

#### `account.learning.show`

The course's progress (stars, XP, levels, badges, the weekly goal), as the app keeps it: an object
of at most 256 KB, with its `version` (`0` before the first save). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.learning.json` | `account.learning.show.200.json` |

#### `account.learning.update`

**Request:** `{ "changeId": "<uuid>", "version": 4, "epoch": 0, "progress": {...} }`. A stale version
answers `409 version_conflict` with the server's copy in `current`: the app merges (the best stars,
the most XP) and saves again. Progress from an older `epoch` (from before the course was started
over, or its undo; no `epoch` counts as 0) answers `409 learning_reset` with `current`: the device
replaces its progress with it, never merges, then saves again.
The server keeps `progress` as sent (it never merges or drops a key). `progress.warmups` is the
kept warm-ups (docs/warmup-builder-plan.md): `[{ code, name, keptAt, removedAt? }]`, at most 40,
merged by the app by `code`, the newest of `keptAt` and `removedAt` winning; starting the course
over keeps them.
`progress.rehearsals` (since 2026-11-23, docs/rehearsal-ready-plan.md) is a part's plan for a rehearsal date:
`[{ songId, partKey, date: "YYYY-MM-DD", madeAt, removedAt?, groupId?, readyAt?, nearlyAt?, days: [{ date, phrases: [first, last],
whole?, doneAt? }] }]` (the times in milliseconds, as `warmups`), at most 20 (each at most 60 days): each practice day's phrases (0-based indexes, inclusive, kept as made even if the
song's phrasing changes) and `whole: true` on the last day (the whole part with the others); `groupId` when it came from
a choir group's date (it follows that date, and goes when the group's date does). Merged by the app by `songId` and
`partKey`: the newest of `madeAt` and `removedAt` wins the plan (its days and phrases with it), a day's `doneAt` kept
when either side has it, `readyAt` the later, and `nearlyAt` (optional, since 2026-11-24: a later ready check that wasn't
ready, in milliseconds) the later; the plan is ready while `readyAt` is set and later than any `nearlyAt`, so a plan goes
back to its days after a check that isn't ready, on every device. The date is the singer's own: never sent anywhere but here.
`progress.chordAgain` (since 2026-11-23, docs/first-week-plan.md change 2) is the first week's "your note inside the
chord": `[{ date: "YYYY-MM-DD", inTuneSeconds, centsOff }]`, day one's included, at most 14, numbers only (seconds in
tune of 5, 0 to 5; the mean cents off, 0 to 1200), never audio. Merged by the app keeping every date from both sides,
one entry a date (the same date on both keeps the greater `inTuneSeconds`). The server refuses either key malformed
(`422`).
`progress.rangeHistory` (since 2026-11-24, docs/practice-plan.md, "What has to start being kept") is the range each time
it changes, for Your voice's range over time: `[{ date: "YYYY-MM-DD", low, high, how, at }]`, `low` and `high` MIDI
notes (0 to 127, `low` not above `high`), `how` either `measured` (sung) or `chosen` (set on Your voice), never a part
picked or a range cleared, `at` in milliseconds, at most 120 (the app keeps the newest), one entry a date. Merged by the
app keeping every date from both sides (the same date on both keeps the later `at`). Settings' Clear my range keeps it.
`progress.path` (since 2026-12-10, docs/practice-plan.md slice 1, One path) is the six weeks' plan: `{ round: 1 to 50,
startedAt, notNowAt: null or a time, song: null or a template id (up to 80), phrase: 0 to 999 (the line of `song` to sing
next, from 0 again whenever the song changes), days: [{ date: "YYYY-MM-DD", warmUp?, lesson?, song? }] }`, the times in
milliseconds (`round` 1 the first six weeks, 2 after "Start the next six weeks"; `notNowAt` the offer's Not now; each
day's pieces when each was done), every field optional, at most 60 days, one a date. Merged by the app: the higher
`round` wins; within a round the earlier `startedAt`, the later `notNowAt`, and every date from both sides, each piece's
earlier time; `song` and `phrase` go together: the same song on both sides keeps the higher `phrase`, a different one
takes the song and phrase of the side whose newest day with a `song` time is later (that device moved on), and on a
tie, the lower `phrase` (it has just moved on). `song` null is Amazing Grace's verse. Starting the course over keeps it. The server
refuses it malformed (`422`).
The server refuses it malformed (`422`).
`progress.placed` (since 2026-11-29, docs/feature-ideas.md item 3, "I already sing") is where the check placed them:
`{ at, unit, from }` or null, `at` in milliseconds, `unit` 1 to 50, `from` a short tag (`ias`). Kept as sent, refused
malformed (`422`).
Starting the course over keeps all three.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.learning.json` | `account.learning.update.200.json` |
| 409 | `version_conflict` | `error.json` | `account.learning.update.version_conflict.json` |
| 409 | `learning_reset` | `error.json` | `account.learning.update.learning_reset.json` |
| 422 | `validation_failed` | `error.json` | `account.learning.update.validation_failed.json` |

#### `account.learning.reset`

"Start the course over": the lessons and their stars go, and units opened early (`lessons` and
`testedOut` emptied); the comfortable note, the range, XP, practice, the goal, badges and the Plus
courses' progress (`courses`) stay. A
new `epoch`, so every device takes it. The progress before is kept to undo for 30 days
(`undoUntil`); resetting again while it can still be undone keeps that first copy. **Request:** `{ "changeId": "<uuid>" }` (the same again answers the same).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.learning.json` | `account.learning.reset.200.json` |

#### `account.learning.undoReset`

The lessons and units opened early from before the reset, back, within 30 days, at a new `epoch`
again (a device holding the reset copy takes it). What was earned since (XP, practice, badges,
the Plus courses' `courses`) stays. **Request:** `{ "changeId": "<uuid>" }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `account.learning.json` | `account.learning.undoReset.200.json` |
| 409 | `nothing_to_undo` | `error.json` | `account.learning.undoReset.nothing_to_undo.json` |
| 410 | `undo_expired` | `error.json` | `account.learning.undoReset.undo_expired.json` |

### Plus and billing (M5)

**Plus** (`docs/pricing-plan.md`; `docs/backend-plan.md` D8): Stripe Checkout and the billing
portal, through Cashier, with Stripe Tax; monthly or yearly, in USD, EUR or GBP (chosen at the
first Checkout: Stripe ties a customer to one currency, so the portal can't change it); a 7-day
trial, once per account and once per card. The app never sees a card: it opens Checkout's or the
portal's `url` (in the installed app, the system browser).
- **Coming back from Checkout:** Stripe sends the person to `/plus/return?session={CHECKOUT_SESSION_ID}`,
  a server page that works signed out (on an iPhone, Stripe opens outside the installed app):
  "You're on Plus. Go back to the app", or "Still confirming..." while Stripe hasn't told us yet.
  The app re-reads `billing.show` when it comes to the foreground; `status` is `pending` only
  while a payment is being confirmed (since 2026-12-07): Stripe says the Checkout is paid and its subscription isn't
  here yet, for 30 minutes at most. A Checkout only started, or gone back from, leaves `status` as it was, so the app
  offers the price again at once. Going back, Stripe sends the person to
  `/settings/plus?checkout=cancelled&from=<moment>`.
- **Plus is kept while a payment is retried** (`past_due`, until `pastDueUntil`); after the last
  retry fails, the account is free (`endedReason: payment_failed`). Cancelling (in the portal) keeps
  Plus to the end of the paid period (`canceled`, until `endsAt`).
- **Nothing is deleted by a downgrade:** since 2026-11-07 no plan limits projects and every library
  song is free with an account, so a downgrade makes nothing read-only. On an install that sets a
  project limit, a project beyond it is `readOnly` `"limit"` (the person picks which stay editable
  with `projects.editable.update`, the most recently edited by default); `"plus_song"` is no longer
  sent. A read-only project is
  readable, exportable as WAV, and still saves its practice `settings` (a `projects.save` that
  changes nothing else); any other change answers `403 project_read_only` with its `projectId` and
  `reason`, and the app keeps the entry in its outbox. A project becoming read-only or editable
  gets a new sync change number but keeps its `version`, so queued saves don't conflict.
- **Library songs** the app doesn't bundle come from `templates.show`, never in the app's files: to
  any signed-in account (`grant: "account"`, every plan, since 2026-11-07), and to Hillel and the
  editor (`"admin"`, reviewing beta takes and guides; never counted toward the daily cap). Signed
  out, an open song (live, its current version reviewed, its words and tune public domain: the
  songs the public site shows) plays for guests, its current version only (`grant: "open"`, under
  the daily cap per network, `Cache-Control: private, no-cache` (kept by the browser, revalidated by its ETag); since 2026-11-08), so its
  public part page plays its part. Any other library song signed out, or an open song's older
  `?version=`, is `403 account_required`: the app asks for a free account. Since 2026-11-15 (Hillel: "Sing the
  first phrase, then ask"), any other live library song signed out answers `grant: "phrase"`: its current version cut
  to its first phrase (from `sections[0].phrases[0]`'s start to the end of the first phrase, across the sections in
  order, that the melody starts a note in; the melody is the part marked `melody`, else the first part; one section
  results, `{...sections[0], endBeat: E, phrases: [[start, E]]}`; a note starting in it is kept and clipped to its end, a part with no
  note in it is left out with the `order` and `voicings` naming it, chords and `meters` only before the end, never
  `builder`; the section ends where its last note does when that's sooner), `voices: []` and `boards: false`, under
  the same daily cap and caching, with its own ETag; the cut passes validateTemplate. A song with no phrase the melody
  starts a note in, or an older `?version=`, is `403 account_required`. The song of the month ended:
  `freeUntil` is always null. Offline, such a song stays usable until `billing.show`'s
  `plusOfflineUntil` (14 days after the last check), then read-only until the app is online again.
- **Refusals:** `403 plus_required` (a Plus feature on a free account: Send to my teacher; your own recorded guide is free since 2026-11-12),
  `403 account_required` (a library song signed out), `403 project_read_only`, `403 email_unverified` (Checkout needs a verified address), `409
  already_plus`, `409 trial_used`, `409 no_subscription`, `423 paused` (Checkout paused during an
  attack, or before Stripe is set up), `429 rate_limited` (the Checkout limit, and the Plus download cap).

#### `templates.show`

A song's full template (`template.json`: notes, words, parts) with its parts' published voices, for
the current version or `?version=` (a project made on an older one), and why the caller may have it
(`grant`), and whether its parts have leaderboards (`boards`: our songs, and a person's own song
while it's public). It sends an `ETag`: a `304`, or the same song again the same day, doesn't count toward
the daily cap (`plus-downloads`, per account, or per network signed out; past it, `429`, and Hillel
is told). Where the song's copyright still runs in the visitor's country (docs/geo-rights-plan.md, behind
`geo_rights`), it is `451 not_available_here` with `freeFrom`, the year it's free there (null when that can't
be known); admins and editors still open it. **Request:** `?version=` (optional).

**Shared private arrangements need everyone's own Plus** (Hillel, 2026-11-17; behind the `plus_private`
switch, `auth.config`'s `plusPrivate`; docs/pricing-plan.md, top). A private arrangement is a person's own
template that isn't public, isn't a listed Idea and isn't a song we gave them (`Template::isGiven`). It is
shared once it has a live link (`unlisted`) or anyone besides its owner sings on a project made from it; a
choir group stays outside the rule (its leader's Plus covers its members). Alone, it stays free. Shared, each
person needs their own Plus, the creator too, and nobody's covers anyone else's. Each refusal below is
`403 plus_required` with `reason: "private_shared"`, so the app words its Plus sheet for this:
- `templates.show` by its link or a project: `403 plus_required` (signed out by its link: `403
  account_required`); its owner still reads it, with `templates.mine`'s `plusNeeded`;
- the project reads `readOnly: "plus_needed"` for that person; `takes.create` answers `403 plus_required`,
  `takes.show` the same for another singer's take, and `parts.takes.list` lists only their own takes;
- `invites.create` and turning the link on (`templates.update` or `templates.save` to `unlisted`) need the
  creator's Plus; a shared song's new version or guide (`templates.save`, `templates.recordings.create`)
  too; `invites.show` says `plusNeeded`, and `invites.accept` answers `403 plus_required` without it;
- naming a song by its link in a project (`projects.save`) needs it too.
Nothing is deleted: the song stays listed with every take, and it opens again the moment Plus is back (or,
for its creator, once it's theirs alone). Finished mixes and videos (`/h/` links) stay free to hear.

**Learning tracks to take away are Plus** (since 2026-11-28, Hillel: "we still haven't had any sales"; the `tracks_plus`
switch, `auth.config`'s `tracksPlus`): while it's on, saving a library song's practice track (your part louder, or
without it) as an MP3 needs Plus (a choir seat counts), and the app shows the Plus sheet as it does for an own song's
MP3. Playing the track stays free everywhere. The MP3 is made on the device, so the gate is the app's; the server sends
the switch, and the account's plan as `account.show` always has. A seat is Plus here too: `account.show`'s `plan` is `plus` for a seat holder.
Every Plus moment's counts now say where it opened: `plus_sheet_shown:<from>` and `plus_sheet_tap:<from>`, sent beside
the plain two (the funnel), from `track`, `choir_download`, `stems`, `mp3`, `choir_first`, `part_page`, `course_end`,
`plan_trial`, `plan_end`, `seats_tool`, `choir_friends`, `choir_settings`, `group_start`, `invite_friend` and
`private_shared`. Off, the MP3 is free with an account, as before.

**One song free, then Plus** (since 2026-11-28; docs/plus-sales-plan.md section 2; behind `tracks_plus`; Hillel,
the same day: "remove this pricing option: Or $2.99 a song, or a $4.99 December pass"): a library song's practice
track, MP3 or WAV, is the account's when it's their first song (`tracks.freeSong`, fixed by `tracks.claim`), a song of
a choir group they sing in whose plan is in its trial or paid (`tracks.songs`), or with Plus. auth.config's `tracks`
says which (`{ freeSong, songs }`, null for a guest and while the switch is off). The app claims before it makes the
file; offline, or the claim refused, it makes none. Counts: `tracks_claimed` (a free song taken).

**A paused choir's own song** (since 2026-11-28; behind the `choir_seats` switch; "Choir plans" below):
`templates.show` of a group's own song through the group (`grant` `group`, or `project` for one reached only
through it), `projects.save` naming it and `takes.create` on a project from it answer `403 plus_required` with
`reason: "plan_paused"` for a member whose every group with it is paused. Our library songs never do.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.show.json` | `templates.show.200.json` |
| 403 | `account_required` | `error.json` | `templates.show.account_required.json` |
| 404 | `not_found` | `error.json` | `templates.show.not_found.json` |
| 429 | `rate_limited` | `error.json` | `templates.show.rate_limited.json` |
| 451 | `not_available_here` | `error.json` | `templates.show.not_available_here.json` |
| 403 | `plus_required` | `error.json` | `templates.show.plus_required.json` |

#### `tracks.claim`

Takes the first song's practice tracks with an account. **Request:** `{ "templateId": "<library song>", "for": "tracks" }`,
`for` optional: `tracks` (the default) or `away`, Practise away taking the same free song (one song covers both; counted
`away_free_used` rather than `tracks_claimed`). It's the
same answer for the same song again. Another song after the first is `409 free_song_used`, with the account's
`tracks`, so the sheet shows the paid choices at once. `409 not_offered` while `tracks_plus` is off.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `tracks.json` | `tracks.claim.200.json` |
| 401 | `unauthenticated` | `error.json` | `tracks.claim.unauthenticated.json` |
| 409 | `free_song_used` | `error.json` | `tracks.claim.free_song_used.json` |
| 409 | `not_offered` | `error.json` | `tracks.claim.not_offered.json` |
| 422 | `validation_failed` | `error.json` | `tracks.claim.validation_failed.json` |

#### `mixes.claim`

Mix downloads (since 2026-11-29; docs/plus-sales-plan.md section 7.4; no switch): an own song's mix as a file, MP3 or
WAV alike, is free for the account's first 3 songs (`usage.plans.free.mixes`), then Plus. Stems stay Plus; share links,
practice tracks (`tracks.claim`) and sheet music are not counted. The app claims before it makes the file, so it needs a
connection. **Request:** `{ "projectId": "<the song's device UUID>" }`, synced or not (kept per account, lowercased).
The answer is auth.config's `mixes`: `{ used, limit, projects }`, `limit` null with Plus (nothing is claimed then),
`projects` the songs claimed free. The same song again is the same answer, before or after the limit. A new song past
the limit is `403 plus_required` with `reason: mix_limit` and the account's `mixes`, so the app shows the Plus sheet
(surface `mix_download`) at once. Counts: `mix_free_used` (the claim that takes the last free song) and
`mix_limit_reached` (each refusal), server side; the app's `mix_download:wav` and `mix_download:mp3` when the file is
made.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `mixes.json` | `mixes.claim.200.json` |
| 401 | `unauthenticated` | `error.json` | `mixes.claim.unauthenticated.json` |
| 403 | `plus_required` | `error.json` | `mixes.claim.plus_required.json` |
| 422 | `validation_failed` | `error.json` | `mixes.claim.validation_failed.json` |

#### `flightVideos.claim`

A flight of Fly the Song as a video (since 2026-12-23): an account's first one is free, then Plus. The video is made on
the device and never sent, so the server can't see one being made or stop it: the app keeps the rule, from auth.config's
`flightVideo`, and calls this once a file was really made and handed over (never when making it failed or was stopped).
**Request:** `{ "takeId": "<the take's device UUID>" }`, synced or not (kept lowercased). The answer is auth.config's
`flightVideo`: `{ take, limit }`, `take` the take the free one was made of, `limit` null with Plus (nothing is kept then,
so the free one is still theirs if Plus ends). The first take told of is kept for good: another one, told of late or from
a second device, gets the first back, never an error. That take's video again is free, any other's needs Plus (surface
`video_flight`). Counts: `flight_video_free_used` (once an account), server side.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `flightVideo.json` | `flightVideos.claim.200.json` |
| 401 | `unauthenticated` | `error.json` | `flightVideos.claim.unauthenticated.json` |
| 422 | `validation_failed` | `error.json` | `flightVideos.claim.validation_failed.json` |

#### `billing.prices`

Plus's prices and the trial, for anyone (the pricing page, signed out). `choir` is the flat choir plans'
prices (since 2026-11-28): each plan's singers and each currency's yearly amount (the old seat price, `seats`, went
2026-12-03). `startNowConsent` is true
for a visitor in the EU, EEA or UK: the upgrade sheet then asks, before Checkout, for consent to
start Plus at once, which affects their 14-day right of withdrawal. Since 2026-11-26 the words are the server's, one
source for Plus and a choir's seats: `startNowWords` `{ version, text }` in the request's language whenever
`startNowConsent` is true (null otherwise), shown by the tick box as they are; Checkout records that version, and the
lawyer confirms the words. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `billing.prices.json` | `billing.prices.200.json` |

#### `billing.show`

The account's plan and subscription, what its trial would be, and the offline grace. **Request:**
none.
- `notice: "card_had_trial"`: the card used at Checkout had a trial before, so the new
  subscription was cancelled at once with no charge ("This card has already had a free trial.
  Subscribe without the trial?"); it clears at the next Checkout, or after 7 days.
- `notice: "payment_failed"`: while `past_due` ("Update your card by `pastDueUntil`").
- `notice: "plus_twice"`: Plus is paid both on the web and in a store, and both renew; the app says
  so and points to cancelling one (the store's own subscription settings, or the portal).
- `source` says where Plus comes from; `store` is the App Store or Google Play subscription giving it;
  `storeAccountToken` is what the apps give the stores (billing.store.sync).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `billing.show.json` | `billing.show.200.json` |

#### `billing.checkout`

Start Checkout. **Request:** `{ "interval": "year", "currency": "usd", "trial": true, "moment":
"storage_limit" }`:
- `interval` `month` or `year`; `currency` `usd`, `eur` or `gbp` (a returning subscriber keeps their
  first currency);
- `trial` (optional; the app no longer sends it) asks for the trial `billing.show` offers (its `trial.intervals`); one this account has
  had, or not offered for this interval, answers `409 trial_used`. **Since 2026-11-21 there's no trial**
  (Hillel): `billing.show`'s `trial` and the prices' `trial` are always null, a `trial` sent (an older app's)
  is ignored and Checkout starts paid, and `409 trial_used` isn't sent. Anyone already in a trial keeps it to
  its end (`trialing`, `subscription.trialEndsAt`);
- one Checkout at a time: one still open is closed first, so two can never both be paid; one paid a
  moment ago whose webhook hasn't arrived answers `409 checkout_pending` (try again in a moment), and so does
  one Stripe said is paid in the last day whose subscription hasn't come;
- `moment` is the upgrade moment that led here, counted on the server, never in the browser: the
  solo extras, `storage_limit`, `mp3`, `stems`, `guide` (your own recorded guide),
  `private_template` or `settings`, and since 2026-11-12 starting something shared, `group_start`
  (Start a group) or `invite_friend` (a friend on your song), and since 2026-11-17 `private_shared`
  (a shared private arrangement, behind `plus_private`), and since 2026-11-21 `choir_download` (Download on a choir song
  made from your voice) and `choir_song` (more choir songs once the free one is had), and since 2026-11-23
  `choir_settings` (Choir settings) and `choir_friends` (a choir with more friends). Later ones: `mix_download`,
  `video_mark`, `video_flight`, `flight_friends` (friends singing with a flight of Fly the Song), `flight_voice` (a third voice of your own on a flight in Fly the Song), `pack`, `away`, `track`, `choir_first`, `course_end`, `part_page`, `plan_trial`, `plan_end`, `part_limit` and `early_access`, and since
  2026-12-07 the site's links, `landing`, `pricing` and `pricing-table`, and `direct`, the Plus page opened from nowhere we
  know. The app sends the page's `?from=` as it is: anything else at all, an older app's `plus_song` too, is kept as
  `other`, never a `422`;
- `startNowConsent` (optional): true when the person ticked the consent to start at once. Where
  `billing.prices` says it's needed and it isn't true, `422 validation_failed` on
  `startNowConsent`. The server records it with the checkout (when, the words' version, the
  country).

Stripe's page says that Plus renews, at what price, and how to cancel (with a trial, the date it
starts charging).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `billing.redirect.json` | `billing.checkout.201.json` |
| 403 | `email_unverified` | `error.json` | `billing.checkout.email_unverified.json` |
| 409 | `already_plus` | `error.json` | `billing.checkout.already_plus.json` |
| 409 | `trial_used` | `error.json` | `billing.checkout.trial_used.json` |
| 409 | `checkout_pending` | `error.json` | `billing.checkout.checkout_pending.json` |
| 422 | `validation_failed` | `error.json` | `billing.checkout.validation_failed.json` |
| 423 | `paused` | `error.json` | `billing.checkout.paused.json` |
| 429 | `rate_limited` | `error.json` | `billing.checkout.rate_limited.json` |

#### `billing.portal`

Stripe's billing portal: change plan or card, see invoices, cancel. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `billing.redirect.json` | `billing.portal.201.json` |
| 409 | `no_subscription` | `error.json` | `billing.portal.no_subscription.json` |
| 423 | `paused` | `error.json` | `billing.portal.paused.json` |

#### `billing.store.sync`

Plus bought in an app (docs/app-purchases-plan.md): the same call after a purchase and to
restore. **Request:** iOS and macOS (the Mac app buys the same App Store products)
`{ "store": "apple", "transactions": ["<signedTransactionInfo JWS>", ...] }`, one after a purchase or
every current entitlement on restore; Android `{ "store": "google", "purchases": [{ "productId":
"plus", "purchaseToken": "..." }] }`. Only purchased ones are sent, never pending ones (Ask to Buy,
Play's pending payments). The server checks each: Apple's signature and certificate chain, then
the App Store Server API for the transaction's own environment, whose answer is what counts
(Sandbox ones, from TestFlight and App Review, are kept but give Plus only to accounts marked as
store testers); Google's token with the Play Developer API, which it
acknowledges itself. The app sets `storeAccountToken` (billing.show) as Apple's
`appAccountToken` and Google's `obfuscatedAccountId`. Renewals, grace, expiry and refunds come
from the stores' notifications after that; the app only reads billing.show. Answers billing.show.
- `200`: at least one purchase sent was linked to this account (others in the same call may have
  been another account's, or failed the checks).
- `409 store_linked_elsewhere`: none was linked, and at least one is another Stackapella account's
  (linked to it, or Apple's or Google's current record of it names that account's token); the
  body's `billing` is billing.show's data.
- `422 invalid_purchase`: none was linked, none was another account's, and at least one fails the
  checks or isn't one of our products.
- `423 paused`: that store isn't set up on the server yet (for Apple, its Server API key).
- `429 rate_limited`: too many calls (30 an hour per account); `retryAfter` says when to try again.
- `503 unavailable`: Apple or Google didn't answer; try again later.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `billing.show.json` | `billing.store.sync.200.json` |
| 409 | `store_linked_elsewhere` | `error.json` | `billing.store.sync.store_linked_elsewhere.json` |
| 422 | `invalid_purchase` | `error.json` | `billing.store.sync.invalid_purchase.json` |
| 422 | `validation_failed` | `error.json` | `billing.store.sync.validation_failed.json` |
| 423 | `paused` | `error.json` | `billing.store.sync.paused.json` |
| 429 | `rate_limited` | `error.json` | `billing.store.sync.rate_limited.json` |
| 503 | `unavailable` | `error.json` | `billing.store.sync.unavailable.json` |

#### `projects.editable.update`

After a downgrade, which projects stay editable (at most the free limit; the rest are `readOnly:
"limit"`). Only an install that sets a project limit uses it; with none, any ids are kept and
nothing is read-only. **Request:** `{ "ids": ["<project uuid>", "..."] }`. A `422` on `ids` for more than the
limit, and on `ids.N` for an unknown or binned project.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `projects.editable.json` | `projects.editable.update.200.json` |
| 422 | `validation_failed` | `error.json` | `projects.editable.update.validation_failed.json` |

#### `scores.create`

Keep an exercise's score summary in the history: numbers only, never audio. A take's report comes
with the take itself (`takes.create`'s `scores`, kept under the take's id), so this is for scored
exercises; every account's are kept, and `scores.list` shows the history to every account (free since
2026-11-07).
The same `id` again answers `200` as it is; the same `id` with another body is a `422` on `id`.
**Request:** `{ "id": "<uuid>", "lesson": "u4.l2.ex1", "templateId": null, "templateVersion": null,
"partKey": null, "recordedAt": "...", "summary": {...} }` (`summary` at most 16 KB, as the app
keeps it).
A summary carries the same numbers as a take's (since 2026-11-24, so a lesson step reads like a take): `pitchPercent`,
`stars`, `level`, and the lean and timing: `tendency` (the signed mean cents off, rounded: below 0 flat, above sharp),
`entryMs` (the median entry, negative early, positive late, `null` without a timed entry) and `timingPercent` (the
share of entries on time, 0 to 100, or `null`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `scores.show.json` | `scores.create.201.json` |
| 422 | `validation_failed` | `error.json` | `scores.create.validation_failed.json` |

#### `scores.list`

The history (take reports and exercises), newest first, 100 a page, for every account. A chart across
the whole history reads on while `meta.nextCursor` isn't `null`. **Request:**
`?templateId=&partKey=&lesson=&since=&cursor=`, all optional (`since`: kept after that time, for a
device catching up).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `scores.list.json` | `scores.list.200.json` |

#### `singingTests.list`

The singing test's history (since 2026-11-24, docs/singing-test-v1.md; behind the `singing_test` switch, staff first,
`404 not_found` while it's off for them): every test the account kept, newest first, each scored by the server's
current `scoringVersion`, so a new scoring version moves the whole history together. Numbers only, never audio.
Charts and "you've improved" compare within one `testVersion` only. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `singingTests.list.json` | `singingTests.list.200.json` |
| 404 | `not_found` | `error.json` | `singingTests.list.not_found.json` |

#### `singingTests.create`

Keep a finished test (a guest's tests sync once they have an account). **Request:** `{ "id": "<uuid>", "testVersion":
1, "scoringVersion": 1, "takenAt": "...", "anchor": 57.4, "device": "phone" | "computer", "warmUp": false, "match":
[...], "back": [...], "hold": [...], "score": { "total", "match", "back", "hold", "band" } }`:
- `match` (at most 12): `{ target (MIDI), centsOff (the steady middle against the target, after the octave fold; null
  unheard), octave (-1, 0 or 1: sung an octave off, shown, never penalised), landingMs, jitterCents (the pitch's spread
  inside the steady middle, vibrato kept; null unheard, or under 0.15 s steady, since 2026-11-24), startAfterPromptMs (the answer's start against the
  prompt's end: the app reads answers from the prompt's end, so 0 or more) }`;
- `back` (at most 6 patterns): `{ pattern: [4 MIDI notes], notes: [4 { centsOff, jitterCents }] (against the pattern in
  the singer's fitted key), startOffsetCents (their fitted key against the pattern, reported apart), startAfterPromptMs }`;
- `hold` (at most 2): `{ target, spreadCents (vibrato removed), driftCents (signed) }`;
- the last try of each item only, and no practice items; `score` is the device's own.
The server scores the test itself (contract/singing-test/scoring-v1.json is the rule and its shared cases, which the
app's engine tests against too) and answers its own scores, which the device keeps: each event's points (Match a note of
45, Sing it back of 40, Hold it of 15) between fixed ceilings and floors in cents, the total out of 100, the band
(`finding`, `closer`, `nearly`, `inTune`, `precise`), and `status`: `practice` when too few items were heard (kept,
never counted; no total or band), else `warmup` or `counted`. The same `id` again answers `200` as it is; another body
under it is a `422` on `id`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `singingTests.show.json` | `singingTests.create.201.json` |
| 200 |  | `singingTests.show.json` | `singingTests.create.200.json` |
| 404 | `not_found` | `error.json` | `singingTests.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `singingTests.create.validation_failed.json` |

#### `singingTests.update`

Mark the first test a warm-up afterwards (it stays in the history, never counted). **Request:** `{ "warmUp": true }`
(or `false` to count it again). Only the account's first counted test: any other answers `422 not_first`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `singingTests.show.json` | `singingTests.update.200.json` |
| 404 | `not_found` | `error.json` | `singingTests.update.not_found.json` |
| 422 | `not_first` | `error.json` | `singingTests.update.not_first.json` |

#### `singingTests.boards.show`

The singing test's boards (since 2026-11-24, docs/singing-test-v1.md; behind `singing_test_boards`, `404 not_found`
while it's off; the app shows them while Stars and badges are on). **Request:** `?board=improved|best&scope=global|friends&month=YYYY-MM`
(this UTC month when left out). Who's on them is the part boards' rule: `global`, opted in (`boards.global.update`) and
an adult; `friends`, the part boards' friends, under-18s by initials; suspended and blocked people left out. A season is
a month of one `testVersion`: a singer appears after 3 counted tests on 2 or more days, and **Best** ranks the mean of
the best 3 of the month's first 4 counted tests (later tests go to the history only), **Most improved** that score over
their baseline (the better of their first two counted tests ever, in this `testVersion`), at most 30, shown first.
Entries within `threshold` points share a place. `you` says where they stand, and what's still `needs`ed to appear. A
test held for a look (`admin.singingTests.flags.list`) leaves its season off the global board for 48 hours or until
it's cleared; its singer and friends still see it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `singingTests.boards.show.json` | `singingTests.boards.show.200.json` |
| 404 | `not_found` | `error.json` | `singingTests.boards.show.not_found.json` |
| 422 | `validation_failed` | `error.json` | `singingTests.boards.show.validation_failed.json` |

#### `reminders.show`

The practice reminder (web push, opt-in; `docs/operations-plan.md`): the days and time, the
server's public VAPID key for `pushManager.subscribe`, and with `?endpoint=` whether this device
is one of them (`thisDevice`). **Request:** `?endpoint=` (optional).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `reminders.show.json` | `reminders.show.200.json` |

#### `reminders.update`

**Request:** `{ "enabled": true, "days": [1, 3, 5], "time": "18:30", "timezone": "Europe/London" }`
(`days` 0 to 6, Sunday first; `time` local, 24-hour, on a quarter hour: the job runs every 15
minutes). At most one reminder a day, only on those days. On a clock change, a local time that
doesn't exist that day fires at the next one that does, and a repeated one fires once.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `reminders.show.json` | `reminders.update.200.json` |
| 422 | `validation_failed` | `error.json` | `reminders.update.validation_failed.json` |

#### `reminders.devices.create`

This device's push subscription (`PushSubscription.toJSON()`); the same `endpoint` again replaces
it. Answers the device's `id` and a `token`, which the service worker keeps (in IndexedDB): it
changes or removes the device by that token alone, with no session or CSRF (a service worker
can't send them). **The push** carries `reminders.push.json` (`{ "kind": "practice", "url":
"/learn" }`, never anyone's text): the service worker words the notification in the person's
language and shows it every time (Safari revokes a subscription that gets a push without one); a
tap opens `url`. There are no action buttons (iOS shows none): "Turn off" is in Settings
(`/settings/reminders`). When the push service answers that a subscription has gone (`404` or
`410`), the server forgets that device. **Request:** `{ "endpoint": "https://...", "keys": {
"p256dh": "...", "auth": "..." } }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `reminders.device.json` | `reminders.devices.create.201.json` |
| 422 | `validation_failed` | `error.json` | `reminders.devices.create.validation_failed.json` |

#### `reminders.devices.update`

A new subscription for the same device (the service worker's `pushsubscriptionchange`).
**Request:** the device's token in `X-Device-Token`, and `{ "endpoint": "...", "keys": {...} }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `reminders.devices.update.not_found.json` |

#### `reminders.devices.delete`

Stop reminders on this device. The app calls it before signing out, and from Settings.
**Request:** the device's token in `X-Device-Token`. An unknown device answers `204` too.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `admin.billing.disputes.list`

Chargebacks, newest first (the account drops to trust level 0 and Plus ends at once). **Request:**
`?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.billing.disputes.list.json` | `admin.billing.disputes.list.200.json` |

### Sharing: harmonies, videos and reports (M6)

**A harmony is a finished mix the person shares** (`docs/backend-plan.md` D6, the unlisted parts).
The mix is rendered on the device (Make it sound good included) and uploaded like a take; the
server never remixes it. `ProcessHarmony` checks it, makes the AAC, the waveform and the share
card, and the link `/h/<id>` plays it.

- **IDs:** a harmony's `id` (in `/h/<id>`, here and in `reports.create`) is 12 random letters and
  digits, not a Sqid: for an unlisted harmony, the id is the link's only secret, so it can't be
  found by counting. Videos and reports keep Sqids.
- **Visibility:** `private` (only the owner hears it, in the app) or `unlisted` (anyone with the
  link). There's no public gallery yet, so `public` isn't accepted. An unlisted page is never
  indexed (`noindex`). Turning a harmony `private` takes its files off the CDN at once; turning it
  back gives it new file addresses (the page address stays).
- **Who:** signed in and verified (trust level 1). A trust level 0 account answers `403
  email_unverified`. The project must be cloud saved (the app sends its outbox first): one the
  server doesn't have answers `409 project_missing`.
- **The mix check** (`docs/trust-and-safety-plan.md`, "Uploads and shared audio"): the project (or,
  for just my part, that part) has a `ready` take (`409 no_takes` otherwise), and the mix is no
  longer than its longest take plus 15 seconds for the reverb's tail (`409 mix_mismatch`), and at
  most 10 minutes. `ProcessHarmony` checks the file is the WAV it was declared to be (else
  `failed`, with `failure`).
- **Just my part:** `partId` names the one part in the mix ("Share just my part",
  `docs/more-features-plan.md` feature 12). It's the same flow, rendered on the device.
- **Limits:** becoming unlisted (made unlisted, or changed to it) counts toward the share limit
  by trust level (`shares`: level 1 3 a day, level 2 20, level 3 50; `429 rate_limited`), and
  `423 paused` while sharing is paused (existing links keep working). Making a `private` one
  counts toward nothing.
- **Titles:** 0 to 120 characters, plain text. A link in a title is refused (`422`, "Links aren't
  allowed here"). A title that matches the word list is published as "Untitled song" until
  Hillel looks (`titleHeld`). A blank title shows as "Untitled song" everywhere.
- **Moderation:** `moderation` is `null`, `under_review` (3 reports from different people hid the
  page until Hillel looks), `hidden` (taken down by Hillel, a copyright notice included, or the
  account is suspended) or `removed` (its files are gone for good). A moderated harmony can't be
  made unlisted or turned into a video (`409 harmony_unavailable`); it can still be deleted.
- **Deleting** a harmony takes its page, files and videos away at once. Deleting the project
  doesn't: the harmony is its own record, with `projectId` and `partId` set to `null` once the
  project or part is gone for good.
- **Credits** on the page come from the server, never from the request: the owner's name, then
  the friends whose takes were in the mix (the project's singers), the song's credits ("Arranged by Stackapella" for our templates), and the beta singers whose
  published voices are in the mix (`guides`).
- **Sign-ups from a share:** the page's links carry `?ref=h-<harmony id>`, and `auth.register`'s
  `ref` (and Google or Apple's) records the sign-up with the harmony.

#### `harmonies.create`

Start sharing a mix. `partId` must be one of the project's parts (`409 part_missing` otherwise).
**Request:**
`{ "changeId": "<uuid>", "projectId": "<uuid>", "partId": null, "title": "Silent Night for Mum",
"visibility": "unlisted", "sampleRate": 48000, "channels": 2, "frames": 8640000, "bytes":
34560044, "sha256": "<64 hex>", "beatZeroSeconds": 2.25, "guides": ["<guide version id>"],
"tracks": [{ "name": "Alto", "color": "#e4a94b", "peaks": "<base64>" }] }`:
- `parentId` and `fillPart` (N5, both or neither): a fill of someone's open part (`409
  fill_mismatch` unless the part is open on a public original, the project is from the same song
  at its tempo with takes on that part only, and nobody is blocked); the mix may run as long as
  the original's stems;
- `changeId`: a UUID per share; the same one again answers the same harmony (an outbox retry),
  with a fresh `upload` while it's `uploading`;
- the mix is a 16-bit WAV, mono or stereo, at 8000 to 48000 Hz: `bytes` is `44 + frames ×
  channels × 2`; at most 10 minutes;
- `beatZeroSeconds`: where the template's beat 0 falls in the mix (0 to 60), for the video's
  words; `null` for a project not from a template, or to leave the words out;
- `sungBy` (optional, since 2026-12-24): the name shown for the sharer on this share only, a nickname allowed, by the rules of an account's
  name (one line, at most 80 characters, no links). Its page, card, embed, video and preview say it and the account's never changes. Empty,
  null or the account's own name is the account's, as it's shown today (Hide profile's "Anonymous" too), and so is a share made without it.
  With a name of its own a share shows no picture of its sharer, and one the word lists match shows "A singer", never the account's name.
  With `replaces`, a mix sent without `sungBy` leaves the link's as it was;
- `guides`: the published voices heard in the mix (`guide.recording`'s `id`, at most 16), for the
  credits, AI ones included (credited as AI on the page; ignored unless this person could hear them). Ids the server
  doesn't know, or of another song, are ignored;
- `choirParts`: Hear yourself as a choir's parts heard in the mix (`ownChoir.show`'s `parts[].id`, at most 16): only the
  sharer's own, from a ready song; the share keeps which parts they were and its page credits them as AI in the sharer's
  own voice (`ownVoice`). A share with such parts and no take of its own is not `no_takes`;
- `tracks`: each part in the mix, in order (1 to 12): `name` (1 to 60 characters), `color` (lower
  case `#rrggbb`), `kind` (optional, `voice` or `instrument`: the page, card and posts then say
  "Played by" or "Sung and played by") and `peaks`, base64 of one byte (0 to 255) per 50 ms of the mix from its start,
  the loudest that part gets in it, as heard (after its volume). They draw the video's waveforms
  and the card's. Two optional fields draw the grid video (since 2026-12-22, docs/plus-value-plan.md feature 4; a share
  without them still makes one, its tiles showing the waveform only): `contour`, the part's pitch as base64 of one byte per
  50 ms of the mix, 0 for none and 1 to 255 climbing from C1 (MIDI 24) by a third of a semitone (`1 + round((midi - 24) *
  3)`); and `partId`, which of the project's parts it is, so the tile can say who sang it or that it's an AI voice (one the
  project doesn't have is ignored). Both are kept with the share only, never shown by the API;
- the `upload` URL opens its `PUT` for 3 minutes from when it's given (`Content-Type: audio/wav`); then
  `harmonies.complete`. A mix that waits in the outbox (for Wi-Fi, say) calls `harmonies.create`
  again with the same `changeId` just before sending, for a fresh `upload`: that works for a day,
  after which an upload never completed is cleared and the share starts again;
- the mix counts toward the storage allowance (the WAV while it's on its way, then the AAC), so
  one that doesn't fit answers `403 storage_limit`; limited like takes (`take-uploads`) and
  paused with uploads (`423 paused`), as well as by the share limit when it's unlisted. Waits while two of the account's shares are still being mixed (`429 rate_limited`, `retryAfter` 30).

**Their real voice** (Hillel, 2026-11-23: a share follows the version chosen): optional `realVoice`, `["take"]`,
`["clip"]` or both, when the mix holds their own lead take (You + choir, a lead blend under 1) or their original clip
(Your recording, a recording level). The server keeps which, from the project's choir song, and takes the share down
when that take or clip is deleted (the song or the voice gone), as for a friend's parts.

**Update that link** (Hillel's share bug, 2026-11-23): optional `replaces`, the `id` of the sharer's own live share
of this project. The new mix goes up as usual, but the answer is that share (its `id` and `pageUrl`, playing the old
mix) with the new mix's `upload`; `harmonies.complete` on that share's `id` completes it. Once processed, the new mix,
tracks, guides and AI or real voices become the share's, at the same address; its title changes only if one was sent,
its visibility stays, and the old audio is deleted and taken off the CDN. `404 not_found`: no such live share of theirs
on this project; `409 share_updating`: an earlier new mix for it is still being processed (one not yet uploaded makes
way).

**A flight of Fly the Song** (docs/fly-replay-plan.md, step 2): optional `flight`, what the page needs to fly the plane as it was
sung, beside the mix it's heard with. `{ "v": 2, "land": 3141592653, "octave": -12, "shift": 3, "open": 2.5, "part": "soprano", "fork": null,
"from": -1.6, "line": "<base64>", "rings": "ccmc", "forks": null, "moment": "comet", "won": 2 }`, and no other field (`422`):
- `v`, the version of the game's rules it was flown by, 1, 2 (since 2026-12-23), 3 (since 2026-12-27) or 4 (since 2026-12-28: 3, and the key may move in a rest to where the singer is, worked out from `line`; the game flies a new flight by 4 only while `flyKey` is on, but the server takes, keeps and gives back a flight by 4 whether it's on or off, never a `422` for that), so it's flown again by the same: one kept from before that says none is 1, and a page
  that doesn't know the version yet flies it by the newest it has, never an error; `land`, the country's number, 0 to 281474976710655 (since 2026-12-23; before, to 4294967295): it says too which of the game's books of chances it's read by, so a shared flight is the
  same land for ever; a page that doesn't know the book yet shows the newest it has, never an error; `octave`, how far the tune is from the voice (-24 to 24,
  by 12); `shift`, the key, in semitones from the song's own (-24 to 24);
- `open` (optional, since 2026-12-22), how far its rings reached when it began, in semitones (1.1 to 2.5): left out or null, every ring was the closest;
- `part`, the part flown, and `fork`, the part its forks lead to (null when it had none), both keys of the song's parts;
- `line`, the singer's pitch: base64 of two bytes (little end first) for each 60th of a second from `from`, the first one's time in
  the song in seconds (-30 to 30); MIDI times 20, 480 to 2540, or 0 for no pitch. At most
  100,800 characters, a ten-minute mix and half a minute more;
- `rings`, a letter a ring in order: `c` caught, `m` missed, `o` passed by for the other line; `forks`, the same for the second line's rings
  (each at most 2000).
  They're shown as sent and never judged again;
- `moment` (optional, since 2026-12-22, at most 40 characters), the rare moment the flight had, by the game's name for it, or null: the link's picture is then our
  own painting of it, where there is one. A name the server doesn't know is kept as null, never a `422`. No words of the page or the card say it.
- `won` (optional, since 2026-12-25), the stars its end card gave, 0 to 3, for the link's picture: singing in tune and a long note add to the rings there, and nothing else sent says so. Kept no
  higher than its rings could have come to with all of that, and no lower than they come to alone. Left out or null, the picture counts them from the rings. No answer gives it back;
- `round` (optional, since 2026-12-24, at most 40 characters), for a flight heard as a round: the key of the part the singer's own voice comes in again as, behind itself, or null. The mix
  has the one voice twice, and a page draws the second plane from `line`, later by as many beats as that part comes in after `part`. `422` when the song isn't a round, when
  that part hasn't the notes of the one flown some beats later, or beside `with`. `harmonies.flight` gives it back as `round`, only when it's set. A page or an app from before it was known plays the same mix with one plane;
- `with` (optional, since 2026-12-23), the singer's own other flights in the mix, sung over this one: at most 3, each `{ "partId", "v", "octave", "open", "part", "fork",
  "from", "line", "rings", "forks" }`, checked as this one is, and all the lines together at most 201,600 characters. `partId` is the project's part each was
  recorded on, never kept, and `partId` beside `flight` is then this one's. `part` is null for one sung freely, with no rings. The share holds every
  one of those takes, so deleting any of them (`takes.delete` with `everywhere`) takes the whole share down. A mix without `with` is kept as it always was.
  `409 part_missing` for a part that isn't the project's or no `partId`, `no_takes` for one with no take ready, `flight_mismatch` for one that is another part or somebody else's voice;
- `409 flight_mismatch`: the project isn't from one of our songs, the song hasn't got the part, there are more rings than the part has
  notes, or the line runs more than 30 seconds past the mix.
- While the `flight_shares` switch isn't on for this person the mix is shared and the flight isn't kept (`hasFlight` false).
- With `replaces`, the new mix's flight takes the old one's place, and a mix without one leaves none.
- Kept with the share only, and cleared with its sound when the share is deleted or taken down for good: `harmonies.show` says `hasFlight`, the page holds the line, and the account's export has it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `harmonies.create.json` | `harmonies.create.201.json` |
| 403 | `age_unconfirmed` | `error.json` | `harmonies.create.age_unconfirmed.json` |
| 403 | `email_unverified` | `error.json` | `harmonies.create.email_unverified.json` |
| 403 | `storage_limit` | `error.json` | `harmonies.create.storage_limit.json` |
| 404 | `not_found` | `error.json` | `harmonies.create.not_found.json` |
| 409 | `project_missing` | `error.json` | `harmonies.create.project_missing.json` |
| 409 | `share_updating` | `error.json` | `harmonies.create.share_updating.json` |
| 409 | `part_missing` | `error.json` | `harmonies.create.part_missing.json` |
| 409 | `binned` | `error.json` | `harmonies.create.binned.json` |
| 409 | `no_takes` | `error.json` | `harmonies.create.no_takes.json` |
| 409 | `fill_mismatch` | `error.json` | `harmonies.create.fill_mismatch.json` |
| 409 | `mix_mismatch` | `error.json` | `harmonies.create.mix_mismatch.json` |
| 409 | `flight_mismatch` | `error.json` | `harmonies.create.flight_mismatch.json` |
| 422 | `validation_failed` | `error.json` | `harmonies.create.validation_failed.json` |
| 423 | `paused` | `error.json` | `harmonies.create.paused.json` |
| 429 | `rate_limited` | `error.json` | `harmonies.create.rate_limited.json` |
| 422 | `imported_private` | `error.json` | `harmonies.create.imported_private.json` |

#### `harmonies.complete`

The `PUT` is done: the server checks the size and SHA-256, then `ProcessHarmony` runs
(`processing`, then `ready` or `failed`). As `takes.complete`: `409 upload_incomplete` and `409
upload_mismatch` mean send the file again, then call this again; calling it later answers the
harmony as it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.show.json` | `harmonies.complete.200.json` |
| 409 | `upload_incomplete` | `error.json` | `harmonies.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `harmonies.complete.upload_mismatch.json` |

#### `harmonies.list`

The person's harmonies, newest first. **Request:** `?projectId=<uuid>` (optional: only that
project's, for "already shared"), `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.list.json` | `harmonies.list.200.json` |

#### `harmonies.show`

One harmony, with `audioUrl` and `cardUrl` (valid 15 minutes) once it's `ready`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.show.json` | `harmonies.show.200.json` |
| 404 | `not_found` | `error.json` | `harmonies.show.not_found.json` |

#### `harmonies.flight`

What a friend sings with (docs/fly-replay-plan.md, step 4): a shared flight of Fly the Song, as its page has it, for the game. Nothing comes
back from it: what the friend sings stays on their device. `song` at the version it was flown in, `flights` one for each voice in the audio (the
fields as `harmonies.create` takes them; the parts in it are taken), `audio` the share's own, its `frames` so a decoder's padding can be left
out, `beatZeroSeconds` where the song starts in it. `addsOpen`: whether a friend's voice can be sent back (false until it can). No account.
`404` as the page: gone, hidden, made private, no flight, or its sharer's switch is off. **Request:** none.
`403 shared_paused` (since 2026-12-23) while whoever shared it hasn't Plus and the `plus_teams` switch is on: singing together is Plus on the side that starts it, and
nobody who sings along is asked for anything. Read as the link is opened, so the same link opens again with their Plus. The body carries `flight`,
`{ "name", "song", "part" }`: whose it is (null when it can't be named) and what to fly alone instead. The page plays it all the same.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.flight.json` | `harmonies.flight.200.json` |
| 403 | `shared_paused` | `error.json` | `harmonies.flight.shared_paused.json` |
| 404 | `not_found` | `error.json` | `harmonies.flight.not_found.json` |

#### `harmonies.update`

Rename it, change the name shown on it, or change who can hear it. **Request:** `{ "title": "...", "sungBy": "...", "visibility": "private" }`,
any of them. `sungBy` as `harmonies.create` takes it (null: the account's name again); a new one makes a new share card. Becoming `unlisted` counts toward the share limit, and is refused while sharing
is paused, when the harmony is moderated (`409 harmony_unavailable`), or when its mix `failed`
(`409 harmony_not_ready`). A new title makes a new share card. `mayFeature: true` and
`inGallery: true` are refused while friends sang on it (`409 singers_must_agree`): each of them
agrees first (N1 asks them). `mayFeature: true` is for 18 and over, as the gallery is
(`403 adult_required`). A harmony with a friend's voice comes down when that friend leaves the
project taking their parts, or deletes their account.

In the gallery (N1): `rightsConfirmed: true` and `commentsOff`, and `inGallery`'s rules once it
opens ("The gallery (N1)"): `403 adult_required`, `403 trust_required`, `409 profile_required`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.show.json` | `harmonies.update.200.json` |
| 403 | `adult_required` | `error.json` | `harmonies.update.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `harmonies.update.email_unverified.json` |
| 403 | `trust_required` | `error.json` | `harmonies.update.trust_required.json` |
| 409 | `harmony_not_ready` | `error.json` | `harmonies.update.harmony_not_ready.json` |
| 409 | `harmony_unavailable` | `error.json` | `harmonies.update.harmony_unavailable.json` |
| 409 | `profile_required` | `error.json` | `harmonies.update.profile_required.json` |
| 409 | `singers_must_agree` | `error.json` | `harmonies.update.singers_must_agree.json` |
| 422 | `validation_failed` | `error.json` | `harmonies.update.validation_failed.json` |
| 423 | `paused` | `error.json` | `harmonies.update.paused.json` |
| 429 | `rate_limited` | `error.json` | `harmonies.update.rate_limited.json` |
| 422 | `imported_private` | `error.json` | `harmonies.update.imported_private.json` |

#### `harmonies.delete`

The page, the files and its videos go at once. Deleting one already gone answers `204`.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `videos.create`

Share as a video (`docs/more-features-plan.md` feature 4): a vertical MP4 (1080 x 1920, H.264 and
AAC, under about 15 MB) of a section of the mix, with the title and singers, each part's
waveform in its colour, the words karaoke style (from the template, for a template's project
with `beatZeroSeconds`), and a 2-second end card with the link. **Request:** `{ "startSeconds":
42.5, "endSeconds": 98.0, "look": "dark", "words": true, "layout": "strip" }`:
- the section is 3 to 60 seconds, inside the mix (the app picks the chorus, or the whole song
  when it's shorter);
- `look` is `dark` (the part colours on dark, the default) or `light`;
- `layout` (optional, since 2026-12-22) is `strip`, the video above and the default, or `grid`: a tile for each of the
  first 9 parts, with its name (its singer's initials when friends sang, "AI voice" on an AI part, whatever the plan), its
  waveform and its pitch line, lit while it sings. A grid's section is made up to 30 seconds on the free plan and 60 with
  Plus: a longer one ends there, and the answer's `endSeconds` says so;
- `quality` and `mark` (optional, a grid's only: `422` with a strip): `standard` (the default) is 720 x 1280 with a small
  Stackapella mark in a corner, `hd` 1080 x 1920 without it; `mark: false` leaves out the end card (and the corner mark).
  Both are Plus's, by the harmony's owner: `403 plus_required` with `reason: video_hd` or `video_mark`. The marking of AI
  voices always stays. Counted once made: `grid_video_made:free|plus`, `video_hd`, `video_mark_off`;
- the end card's link is `/v/<id>`, short to type, which opens the harmony's page as `?ref=share-video`;
- the harmony must be `unlisted` (the end card shows its link): a private one answers `409
  harmony_private`, and the app asks first, then makes it unlisted (`harmonies.update`) and tries
  again. It must be `ready` (`409 harmony_not_ready`) and not moderated (`409
  harmony_unavailable`);
- the same choices again, while that video is queued, rendering or ready, answer it (`200`)
  without counting toward the limit;
- limited (`share-videos`: 3 an hour, 10 a day). Rendering is on the `long` queue, at most 2 at
  once for everyone; while videos are paused, new ones wait `queued`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `videos.show.json` | `videos.create.200.json` |
| 202 |  | `videos.show.json` | `videos.create.202.json` |
| 403 | `age_unconfirmed` | `error.json` | `videos.create.age_unconfirmed.json` |
| 403 | `plus_required` | `error.json` | `videos.create.plus_required.json` |
| 404 | `not_found` | `error.json` | `videos.create.not_found.json` |
| 409 | `harmony_private` | `error.json` | `videos.create.harmony_private.json` |
| 409 | `harmony_not_ready` | `error.json` | `videos.create.harmony_not_ready.json` |
| 409 | `harmony_unavailable` | `error.json` | `videos.create.harmony_unavailable.json` |
| 422 | `validation_failed` | `error.json` | `videos.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `videos.create.rate_limited.json` |

#### `videos.show`

A video's progress: poll it every 2 seconds while `queued` or `rendering` (`progress` is 0 to
1). Once `ready`, `url` downloads the MP4 (valid 15 minutes, as an attachment named after the
title). It's kept 7 days (`expiresAt`), then `expired`: make it again. `failed` has its
`failure`: `render_error`, or `timed_out` when it waited more than an hour. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `videos.show.json` | `videos.show.200.json` |
| 404 | `not_found` | `error.json` | `videos.show.not_found.json` |

#### `ownChoir.gallery.add`

Add a choir song to the choir gallery (since 2026-11-24, docs/choir-gallery-plan.md; behind `choir_gallery`, `404
not_found` while it's off): the item is the song's own share, `/h/<harmonyId>`, and staff listen to exactly that mix
before anyone else hears it. **Request:** `{ "harmonyId": "...", "consentVersion": 1, "wordsHash": "<sha256 of the
sheet's words as shown>", "locale": "en", "ownVoice": true }`; the version, the hash and the time are kept as the
consent. The share must be the owner's own, live, of this song, with only their own voice in it, and the song a ready
library song with AI features on (else `409 not_eligible` with `reason`, as `galleryCan` says, or `share` for a share that
isn't such); an older sheet is `409
agreement_changed`; 3 adds a day (`429 rate_limited`) and 20 live (`409 limit_reached`). Adding again (a new share
after a remake) replaces the share and goes back to `pending`. Shown in "A singer"'s name only.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `ownChoir.gallery.add.json` | `ownChoir.gallery.add.201.json` |
| 404 | `not_found` | `error.json` | `ownChoir.gallery.add.not_found.json` |
| 409 | `agreement_changed` | `error.json` | `ownChoir.gallery.add.agreement_changed.json` |
| 409 | `not_eligible` | `error.json` | `ownChoir.gallery.add.not_eligible.json` |
| 409 | `limit_reached` | `error.json` | `ownChoir.gallery.add.limit_reached.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.gallery.add.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `ownChoir.gallery.add.rate_limited.json` |

#### `ownChoir.gallery.remove`

Take it out of the gallery at once (the share itself stays until they stop sharing). **Request:** none. Deleting the
song, its share, the saved voice or the account takes it out too.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `ownChoir.gallery.remove.not_found.json` |

#### `ownChoir.gallery.list`

The choir gallery, signed out too: approved choirs, newest first (up to 100), never a name; left out while their
singer's AI features are off, after the song changed (until it's added again and heard), and where the song is withheld
in the visitor's country. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.gallery.list.json` | `ownChoir.gallery.list.200.json` |

#### `ownChoir.gallery.show`

One choir in the gallery: `404 held` while a report holds it ("Not available right now"), `410 removed` once it's out
("This choir isn't in the gallery any more", whoever removed it), `404 not_found` for anything else. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.gallery.show.json` | `ownChoir.gallery.show.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.gallery.show.not_found.json` |
| 404 | `held` | `error.json` | `ownChoir.gallery.show.held.json` |
| 410 | `removed` | `error.json` | `ownChoir.gallery.show.removed.json` |

#### `admin.choirGallery.list`

The choir gallery's queue (Admin, a tab of the AI review): `?status=pending|held|approved|declined|removed` (pending
when left out), oldest first, each with a 10-minute link to the exact mix and its reports. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.choirGallery.list.json` | `admin.choirGallery.list.200.json` |

#### `admin.choirGallery.decide`

**Request:** `{ "decision": "approve" | "decline" | "takedown" | "release", "reason": "noise" | "broken" | "not_own" |
"not_library" | "other", "reasonText": "..." }`: `reason` with decline and takedown, `reasonText` only with `other`.
Approve and release show it; decline keeps it out; takedown removes it for good and upholds its reports (release
dismisses them). Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.choirGallery.decide.json` | `admin.choirGallery.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.choirGallery.decide.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.choirGallery.decide.validation_failed.json` |

#### `reports.create`

Report a shared harmony, with or without an account (the Report button on `/h/<id>`; the DSA's
notice route). **Request:** `{ "harmonyId": "<id>", "reason": "copyright", "note": "...",
"website": "" }`:
- in place of `harmonyId`: `guideId` (a song part's recorded voice, as `templates.show` gives it)
  or `clipSlot` (a course clip's voice): recorded for the admins, never hidden by reports alone;
- in place of `harmonyId`, once the gallery is open (N1): `commentId` (a comment; two different
  people's reports hold it for review) or `handle` (a public profile); once the library is open
  (N3), `templateId` (a public template; enough people's reports hold it for review, as for a
  page);
  `ideaId` (an idea), `choirVoiceId` (a voice in a virtual choir, N6: enough people's reports
  take it out of the next mix) or `requestId` (a song request, N7);
- or `boardEntryId` (a part leaderboard's entry, `boards.show` `entries[].id`: "report this name"),
  signed in only: `204` for a live entry (your own and repeats ignored), `404` otherwise; 2
  different people's reports hold it off the global board until an admin looks
  (`admin.boards.flags.list`, `reason: "reported"`);
- or `choirGalleryId` (a choir in the choir gallery, `ownChoir.gallery.list` `id`; since 2026-11-24): reason
  `my_voice` ("this is my voice, used without my consent") holds it at once; `not_own` ("it isn't the singer's own voice",
  since 2026-11-26) and other reasons from 3 different networks hold
  it, as for a page, until staff look; once staff have released it, only `my_voice` holds it again. `204` for a live
  item, `404` otherwise;
- `reason`: `copyright`, `offensive`, `spam`, `personal` (someone's private information, or a
  recording of someone without their OK), `my_voice` and `not_own` (a choir gallery item only) or `other`; `note` 0 to 500 characters, plain text;
- `website` is the honeypot (left empty; a filled one is ignored), and in shield mode
  `turnstileToken` is needed (`403 turnstile_required`, `turnstile_failed`);
- always `204` for a harmony whose page is live, even when the report is ignored (your own
  harmony, a repeat from the same person, the honeypot), so nothing can be learned from it; any
  other id answers `404`, as its page does. Reports from 3 different people hide the page until
  Hillel looks: counted one per network, and never from an account that hasn't verified its email;
- limited (`reports`: 10 an hour, per account or network).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `turnstile_required` | `error.json` | `reports.create.turnstile_required.json` |
| 403 | `turnstile_failed` | `error.json` | `reports.create.turnstile_failed.json` |
| 404 | `not_found` | `error.json` | `reports.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `reports.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `reports.create.rate_limited.json` |

#### `corrections.create`

A reader's correction or suggestion from a public page's "Suggest a correction" (docs/corrections-plan.md; Hillel,
2026-11-12). Anyone, no account and no CSRF token (as `reports.create`); nothing about the reader is kept, no
account, email or address, even when signed in. **Request:** `{ "kind": "fact|words|notes|other", "text": "...",
"source": "https://..." | null, "page": { "type": "song|part|course|lesson|tool", "path": "/songs/amazing-grace",
"title": "Amazing Grace" }, "lang": "en|es|de", "nickname": "" }`: `text` 1 to 2000 characters, `source` http(s) only,
`path` one of our pages (from `/`, no host), `nickname` the honeypot (empty). `422` names the field in `errors`; past 5 a
minute or 20 a day an address, `429` (the address is used for the limit only).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `corrections.create.json` | `corrections.create.201.json` |
| 422 | `validation_failed` | `error.json` | `corrections.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `corrections.create.rate_limited.json` |

#### `admin.corrections.list`

Inbox > Corrections: readers' corrections, newest first. **Request:** `?state=new|accepted|done|rejected` and
`?kind=fact|words|notes|other` (none: all), `?cursor=`. `meta.counts` is how many are in each state, whatever the
filters.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.corrections.list.json` | `admin.corrections.list.200.json` |

#### `admin.corrections.update`

The team's decision: from `new`, `accepted` or `rejected`; from `accepted`, `done` or `rejected`; any other move is
`409 not_allowed`, and a rejection needs its `note` (`422` on `note`). **Request:** `{ "state": "accepted|done|rejected",
"note": "..." }`. The answer is the correction with its `decision`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.corrections.update.json` | `admin.corrections.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.corrections.update.not_found.json` |
| 409 | `not_allowed` | `error.json` | `admin.corrections.update.not_allowed.json` |
| 422 | `validation_failed` | `error.json` | `admin.corrections.update.validation_failed.json` |

#### `admin.reports.list`

The trust and safety queue's harmonies: each with open reports, hidden by reports, or with a held
title, oldest first, with its reports. `?status=closed` lists those dealt with, newest first.
**Request:** `?status=open|closed`, `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.reports.list.json` | `admin.reports.list.200.json` |

#### `admin.harmonies.hide`

Take a page down (it answers "not available" and its files leave the CDN), upholding its open
reports: the owner drops to trust level 1 for 30 days (lifted again if Hillel restores it and
nothing else of theirs was taken down meanwhile). **Request:** `{ "reason": "dmca", "note":
"Notice from ... on 2026-10-26" }`; `reason` is `dmca` (a copyright notice) or `admin`, `note` 1 to
500 characters. Audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.harmony.item.json` | `admin.harmonies.hide.200.json` |
| 404 | `not_found` | `error.json` | `admin.harmonies.hide.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.harmonies.hide.validation_failed.json` |

#### `admin.harmonies.restore`

Put it back as the owner left it, dismissing its open reports and releasing a held title (on a
harmony that isn't hidden, this is Dismiss). A removed harmony can't come back (`409
harmony_removed`). **Request:** `{ "note": "..." }` (optional). Audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.harmony.item.json` | `admin.harmonies.restore.200.json` |
| 404 | `not_found` | `error.json` | `admin.harmonies.restore.not_found.json` |
| 409 | `harmony_removed` | `error.json` | `admin.harmonies.restore.harmony_removed.json` |

#### `admin.harmonies.remove`

The takedown made final: its audio, card and videos are deleted, the page answers "removed",
and its open reports are upheld. The record stays, for repeat infringers (`ownerTakedowns`).
**Request:** `{ "reason": "dmca", "note": "..." }`, as for hide. In sudo; audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.harmony.item.json` | `admin.harmonies.remove.200.json` |
| 404 | `not_found` | `error.json` | `admin.harmonies.remove.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.harmonies.remove.validation_failed.json` |

### Making your own, together: templates, collaboration and choir groups (M7)

#### Your own templates

**Templates people make** (`docs/template-creator-plan.md`, `docs/templates-plan.md` Phase 2) sync
to the account as private or unlisted templates. There's no public library yet, so neither is
listed anywhere; "List this template in the library when it opens" is an opt-in kept for later
(`libraryOptIn`).

- **IDs:** a template made on the device keeps its UUID (the template JSON's `id`), here and in a
  project's `template.id`. It's also an unlisted template's link (`/t/<id>` in the app), so it's
  never a Sqid.
- **Versions:** each save is a new immutable version (the JSON's `version`, 1 and up, each higher
  than the last). Saving a version that exists answers it as it is when it's the same JSON, and
  `409 version_exists` otherwise. Projects keep the version they started from.
- **The format** is `template.json`, checked on the server as in the app, at most 512 KB. The
  title and credits refuse links (`422`). `reviewed` is the creator's to set.
- **The limit:** a free account keeps 1 private or unlisted template on the server; Plus keeps any
  number (`403 template_limit`). A device template past the limit stays on the device, marked "not
  saved to your account", as projects do. After a downgrade, templates over the limit stay
  usable and readable but take no new versions (`403 template_read_only`); nothing is deleted.
- **Who may open one** (`templates.show`): the owner always; anyone with the link while it's
  `unlisted` (signed out too); and members of a choir group it's shared with. Anyone else gets
  `404 not_found`, the same as a template that isn't there.
- **The creator's own recorded guides** (Plus): one per part, uploaded like a take (16-bit mono
  WAV, presigned `PUT`, then `complete`), made into AAC and kept in `private`. `templates.show`
  lists them in `voices`, with `url` valid for two hours (its ETag changes every hour, so a cached
  answer's links still work), and they count toward the owner's storage.

#### `templates.mine`

The person's own templates, newest first (deleted ones aren't listed). **Request:** `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.mine.json` | `templates.mine.200.json` |

#### `templates.check`

A draft song checked before it's saved (docs/score-import-plan.md, section 3), for a score import's
review screen: `problems` are what would refuse it (the template schema, the song's rules and the
arrangement's hard errors, each a plain line naming its part and bar); `advice` is what a singer will
meet, never applied (`kind`: `range`, `leap`, `parallels`, `chord`, `third`, `end`, `duet`, `bars` or
`breath`, a line sung over 10 seconds with no rest or breath mark; `text` says where). Nothing is kept.
**Request:** `{ "template": { template JSON, as templates.save takes } }` (at most 512 KB). Limited
(`template-check`, 120 an hour).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.check.json` | `templates.check.200.json` |
| 422 | `validation_failed` | `error.json` | `templates.check.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `templates.check.rate_limited.json` |

#### `templates.save`

Make a template, or add a version. **Request:** `{ "changeId": "<uuid>", "template": { ...the
whole template.json, with its id and version }, "visibility": "private", "libraryOptIn": false }`;
the path's id must be the JSON's `id`. A person's template may have 1 to 6 parts with keys of their own
(lower-case letters, digits and dashes, starting with a letter, up to 40), names of up to 40
characters, and `kind: "instrument"` for an instrument (docs/instrument-parts-plan.md); official
templates stay soprano, alto, tenor and bass, or barbershop's tenor, lead, baritone and bass (never mixed), all voices. A song made in the builder carries its
`builder` record (the progression, sound, mix and sections), checked and kept as sent. `visibility` and `libraryOptIn` are optional after the
first save (they stay as they were).

**Imported sheet music:** a song made from a score the singer brought sends `"source": "sheet-music"`
with `"rightsConfirmed": true` (required with that source; the server keeps when, as
`rightsConfirmedAt`, and nothing about the file), and `"rights"`, which of "Send us your song"'s two sentences
the singer confirmed (`public-domain` or `own-arrangement`; optional, ignored without that source): the server
keeps it word for word as the song's rights record, with who confirmed it and where, as Give this song keeps a
partner's. A copy of it keeps the same record. "Make a copy" sends `"copiedFrom": "<the template's
id>"` (one the person may open, else `404`): a copy of an imported song is imported too, and
only its owner may copy it (anyone else, such as a member of a group it's shared with, is `422`
`imported_private`). An imported
song is marked for good (`imported`), and stays private to its owner and the choir groups it's added
to: `visibility` `unlisted` or `public`, `libraryOptIn` true, or a `parentId` are refused with `422`
`imported_private`, as are `templates.update` to those, `templates.publish`, `ideas.create`, an
unlisted `harmonies.create` or a `harmonies.update` to unlisted, the gallery or the featured shelf
for anything sung from it, and `invites.create` on a project made from it. An admin can take it down
(`admin.library.decide` `hide`, for a copyright notice; a reported one is listed in
`admin.library.held`, with `imported` true). Someone with three copyright takedowns that stand (the
copyright policy's repeat-infringer rule) can't make a new one: `403 import_blocked`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.mine.item.json` | `templates.save.200.json` |
| 403 | `email_unverified` | `error.json` | `templates.save.email_unverified.json` |
| 403 | `template_limit` | `error.json` | `templates.save.template_limit.json` |
| 403 | `template_read_only` | `error.json` | `templates.save.template_read_only.json` |
| 403 | `import_blocked` | `error.json` | `templates.save.import_blocked.json` |
| 404 | `not_found` | `error.json` | `templates.save.not_found.json` |
| 409 | `version_exists` | `error.json` | `templates.save.version_exists.json` |
| 422 | `validation_failed` | `error.json` | `templates.save.validation_failed.json` |
| 422 | `imported_private` | `error.json` | `templates.save.imported_private.json` |
| 403 | `import_closed` | `error.json` | `templates.save.import_closed.json` |
| 403 | `plus_required` | `error.json` | `templates.save.plus_required.json` |

#### `templates.update`

Who may open it, and the library opt-in. **Request:** `{ "visibility": "unlisted",
"libraryOptIn": true }`, either or both.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.mine.item.json` | `templates.update.200.json` |
| 403 | `template_limit` | `error.json` | `templates.update.template_limit.json` |
| 404 | `not_found` | `error.json` | `templates.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `templates.update.validation_failed.json` |
| 422 | `imported_private` | `error.json` | `templates.update.imported_private.json` |
| 403 | `plus_required` | `error.json` | `templates.update.plus_required.json` |

#### `templates.delete`

Gone for everyone with the link, and from groups it was shared with. Projects already made from
it keep their copy. Deleting one already gone answers `204`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

**`templates.show`, changed in M7:** 
As before for the official songs. For a person's own template, `grant` is `own` (the owner),
`link` (unlisted, anyone with the link), `group` (shared with a choir group the caller is in) or
`project` (a singer on a project made from it, while that project isn't binned);
`voices` holds the creator's recorded guides; `?version=` picks an older version. A choir group's
library songs open to its members as to any account (`grant: "account"`).

#### `templates.recordings.create`

Start sending the creator's guide for one part (every signed-in singer since 2026-11-12, against their storage). **Request:** `{ "id": "<uuid>", "partKey":
"alto", "sampleRate": 48000, "frames": 2304000, "offsetFrames": 0, "bytes": 4608044, "sha256":
"<64 hex>" }`, as for `takes.create` (a 16-bit mono WAV, at most 10 minutes). It replaces that
part's earlier recording once it's ready. The `upload` opens its `PUT` for 3 minutes. Waits while two of the account's recordings are still being made (`429 rate_limited`, try again shortly), as takes and shares do.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `templates.recording.create.json` | `templates.recordings.create.201.json` |
| 403 | `age_unconfirmed` | `error.json` | `templates.recordings.create.age_unconfirmed.json` |
| 403 | `storage_limit` | `error.json` | `templates.recordings.create.storage_limit.json` |
| 404 | `not_found` | `error.json` | `templates.recordings.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `templates.recordings.create.validation_failed.json` |
| 403 | `plus_required` | `error.json` | `templates.recordings.create.plus_required.json` |

#### `templates.recordings.complete`

As `takes.complete` (`uploading`, `processing`, then `ready` or `failed`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.recording.show.json` | `templates.recordings.complete.200.json` |
| 409 | `upload_incomplete` | `error.json` | `templates.recordings.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `templates.recordings.complete.upload_mismatch.json` |
| 404 | `not_found` | `error.json` | `templates.recordings.complete.not_found.json` |

#### `templates.recordings.delete`

That part goes back to the synth. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### Collaboration: friends on a project

**Taking turns on one project** (`docs/backend-plan.md` C7; no real-time editing). The owner
invites friends by link to sing; each **singer** adds and replaces their own parts, and hears
everyone's. The owner can change anything.

- **Capacity follows the owner** (`docs/pricing-plan.md`, "Who a feature belongs to"): the
  project, its storage (everyone's takes in it count toward the owner's allowance) and its singers
  (a free owner's project takes 2 singers, a Plus owner's 20: `403 invite_limit`). A singer's own
  Plus features (Plus songs, MP3) follow the singer.
- **Shared projects aren't in a singer's `sync.pull`** (that stays the person's own). They're in
  `projects.shared`, and `projects.show` brings one up to date: the app calls it when the project
  is opened, and when the app comes back to the front. The owner's devices see the singers' parts
  and takes in their own `sync.pull`, as usual.
- **What a singer may do,** with the same endpoints as the owner:
  - `parts.save` to make a part (it's theirs) or change their own; another's part answers `403
    not_your_part`;
  - `parts.delete` and `takes.create`, `takes.restore` on their own parts;
  - `projects.show` and `takes.show` for every part;
  - not `projects.save`, `projects.delete` or `projects.restore` (`403 owner_only`): the project's
    title, tempo, key and settings are the owner's;
  - everything else about a shared project answers as for the owner (`409 binned` when the owner
    binned it, `403 project_read_only` when the owner's plan made it read-only).
- **A part's `createdBy`** (in `part.json`): `null` for the owner's parts, or the singer's id and
  name, so the app can show "Sam's part" and lock the others.
- **Leaving** (or being removed by the owner): the person's parts stay or go, as they choose
  (`keepParts`); kept parts become the owner's. Once removed by the owner, `projects.show` answers `410
  removed_from_project` (not `404`), so the app can say so kindly and keep the singer's own takes
  on their device; joining again by a new invite clears it.
- **Invites** are links people send themselves (no email from us): `/join/<token>`, valid 14 days,
  until the owner revokes them. Each can name the part it's for (`partKey` and a name to show), and
  is used once.

#### `projects.shared`

The projects the person sings in but doesn't own (not the ones the owner has binned), most recently
changed first (a singer's part counts as a change): each project as
`projects.show` gives it (with parts and current takes), plus `owner` and `role`. **Request:**
`?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `projects.shared.json` | `projects.shared.200.json` |

#### `projects.members.list`

Who's on the project: the owner first, then the singers. Anyone on the project may see it.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `projects.members.json` | `projects.members.list.200.json` |
| 404 | `not_found` | `error.json` | `projects.members.list.not_found.json` |

#### `projects.members.delete`

The owner removes a singer, or a singer leaves (their own id). **Request:** `?keepParts=0` to delete
their parts; they're kept (as the owner's) unless asked, so leaving never loses someone's singing
by accident. The owner can't leave
(`403 owner_only`; they delete the project instead).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `owner_only` | `error.json` | `projects.members.delete.owner_only.json` |
| 404 | `not_found` | `error.json` | `projects.members.delete.not_found.json` |

#### `invites.create`

The owner makes an invite link. **Request:** `{ "partKey": "tenor", "partName": "Tenor" }`, both
optional. The answer has the link's `url` (with its token): shown once, as the server keeps only a
hash. Behind the `plus_teams` switch (`auth.config`'s `plusTeams`; off, inviting is free as before), inviting
needs Plus (since 2026-11-12, `docs/pricing-plan.md`: whoever starts the shared song
needs Plus, and everyone invited joins free): `403 plus_required` otherwise. Once the owner's Plus
ends the song is paused for its friends: `invites.accept` and a friend's `takes.create` answer
`403 shared_paused`, and the friend's `project` reads `readOnly: "plus_ended"`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `invite.created.json` | `invites.create.201.json` |
| 403 | `invite_limit` | `error.json` | `invites.create.invite_limit.json` |
| 403 | `owner_only` | `error.json` | `invites.create.owner_only.json` |
| 404 | `not_found` | `error.json` | `invites.create.not_found.json` |
| 409 | `binned` | `error.json` | `invites.create.binned.json` |
| 422 | `imported_private` | `error.json` | `invites.create.imported_private.json` |
| 403 | `plus_required` | `error.json` | `invites.create.plus_required.json` |

#### `invites.list`

The project's open invites (not used, revoked or expired), for the owner. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invites.list.json` | `invites.list.200.json` |
| 403 | `owner_only` | `error.json` | `invites.list.owner_only.json` |

#### `invites.revoke`

**Request:** none. Revoking one already used or revoked answers `204`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `invites.show`

What an invite link is for, to anyone holding it (signed out too): the project's title, the
owner's name, the part, and the song. Limited per network (`invite-links`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invite.json` | `invites.show.200.json` |
| 404 | `not_found` | `error.json` | `invites.show.not_found.json` |
| 410 | `invite_expired` | `error.json` | `invites.show.invite_expired.json` |
| 410 | `invite_revoked` | `error.json` | `invites.show.invite_revoked.json` |
| 410 | `invite_used` | `error.json` | `invites.show.invite_used.json` |

#### `invites.accept`

Join, signed in (a new person signs up first, keeping the link). Accepting your own project's
invite, or one you've already joined, answers the project as it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `projects.show.json` | `invites.accept.200.json` |
| 403 | `age_unconfirmed` | `error.json` | `invites.accept.age_unconfirmed.json` |
| 403 | `invite_limit` | `error.json` | `invites.accept.invite_limit.json` |
| 410 | `invite_expired` | `error.json` | `invites.accept.invite_expired.json` |
| 410 | `invite_revoked` | `error.json` | `invites.accept.invite_revoked.json` |
| 410 | `invite_used` | `error.json` | `invites.accept.invite_used.json` |
| 404 | `not_found` | `error.json` | `invites.accept.not_found.json` |
| 403 | `shared_paused` | `error.json` | `invites.accept.shared_paused.json` |
| 403 | `plus_required` | `error.json` | `invites.accept.plus_required.json` |

#### Choir groups

**A director's group** (since 2026-11-12, `docs/pricing-plan.md`: whoever starts the group needs
Plus, and everyone invited joins free): members join by the group's link, the director shares songs
(official, or their own templates) and assigns parts, and sees who has recorded theirs.

- **Plus starts it** (behind the `plus_teams` switch, `auth.config`'s `plusTeams`; off, groups are free as
  before): starting a group needs Plus (`groups.create` `403 plus_required`); members
  never need a plan. When the director's Plus ends the group is paused (`readOnly: true` on
  `groups.list`, `groups.show`, `groups.join.show` and `admin.groups.list`): everyone keeps what
  they have, `groups.join` answers `403 shared_paused` (a calm note, nothing to buy), and the
  director's new link, song or assignment answers `403 plus_required`, until Plus is back.
- **Sizes:** up to 60 members a group, 5 groups a director (`403 group_limit`).
- **18 and over, for now:** until Hillel decides how members under 18 take part, making or joining
  a group asks once that the person is 18 or over (`"adult": true` in the request, kept on the
  account; without it, `403 adult_required`, and the app asks).
- **What the director sees of members:** their name, each assignment's status (`none`, `started`
  when they have a project from the song, `recorded` once that project's part for the assigned
  `partKey` has a ready take) and when. Never their recordings or contact details.
- **Leaving:** a member leaves, or the director removes them; their projects stay theirs.
- **The group's link** (`/choir/<token>`) is one per group, made again by the director (the old one
  stops); no email from us.
- **The next rehearsal** (`rehearsal`): a plain date the director sets, and whether it's weekly. The
  server works out `next` and `previous` on read (nothing is scheduled, and nobody is sent anything);
  a day counts as passed once it's over everywhere (12:00 UTC the next day), so the app may roll a
  weekly one on by the device's own date. A group linked to Event Schedule keeps its events apart
  from this. For the director, each song's `sinceRehearsal` counts the assigned members who began it
  and who recorded their part since the previous rehearsal's day began (UTC): numbers only, null
  for a member or before a first rehearsal.
- **Choir plans** (since 2026-11-28; behind the `choir_seats` switch, `auth.config`'s `choirSeats`; "Choir plans"
  below; docs/plus-sales-plan.md section 1). They replaced per-singer seats. A choir is on its director's trial, on a
  plan (Choir 25 or 60, by card or invoice; a larger or founding plan set by staff), or paused. `plan` on
  `groups.show` (all of it for the director, `status` for a member) and `planStatus` on `groups.list` say which. While
  it's on: anyone may start a group (`groups.create` asks for no Plus), a group never pauses for its director's Plus
  (`readOnly` stays false), and the director's own Plus covers nobody else. A plan's singers get the group's features
  only; the director of a paid plan gets Plus (`billing.show`'s `source: "choir"`). With the switch off, nothing
  changes: `readOnly` follows the director's Plus, and `plan` is null.

#### `groups.list`

The groups the person directs or sings in. **Request:** none. `progress` (since 2026-12-02, Home's "Your choir" card;
the director's only, null for a member): `nextRehearsal` (the date the director set, today or later, else null),
`started` (singers who have started or recorded a part they were given, as `groups.show` counts them) and `singers`
(the group's members, the director left out).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.list.json` | `groups.list.200.json` |

#### `groups.create`

**Request:** `{ "name": "Thursday Singers", "adult": true }` (the name 1 to 80 characters, no links). Optional `set`
(since 2026-11-29, director path fix 3): a set's code, from its Run this as a choir group. The set's songs that are open
where the director is go into the new group, in the set's order, as `groups.songs.create` shares them. A code that
isn't a set, or the `set_links` switch off, adds nothing and never stops the group. Counted: `set_to_group` (a group
started with a set's songs).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `groups.show.json` | `groups.create.201.json` |
| 403 | `group_limit` | `error.json` | `groups.create.group_limit.json` |
| 422 | `validation_failed` | `error.json` | `groups.create.validation_failed.json` |
| 403 | `adult_required` | `error.json` | `groups.create.adult_required.json` |
| 403 | `plus_required` | `error.json` | `groups.create.plus_required.json` |

#### `groups.show`

A group as its director or a member sees it: the songs, the members (the director sees each
member's assignments and their status; a member sees their own), and, for the director, `link`
(the join link, once made). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.show.200.json` |
| 404 | `not_found` | `error.json` | `groups.show.not_found.json` |

#### `groups.update`

Rename it, or set its next rehearsal (director). **Request:** `{ "name": "...", "rehearsal": { "date":
"2026-11-12", "weekly": true } }`, each optional but at least one; `"rehearsal": null` clears it. The
date is a real `YYYY-MM-DD` from yesterday (UTC) to a year ahead (`422` with `errors["rehearsal.date"]`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.update.200.json` |
| 403 | `director_only` | `error.json` | `groups.update.director_only.json` |
| 422 | `validation_failed` | `error.json` | `groups.update.validation_failed.json` |
| 404 | `not_found` | `error.json` | `groups.update.not_found.json` |

#### `groups.delete`

The director ends the group; members' projects stay theirs. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `director_only` | `error.json` | `groups.delete.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.delete.not_found.json` |

#### `groups.link.create`

A new join link (the old one stops working). The answer has `url`; the director sees it again in
`groups.show`'s `link.url` (a link made before links were kept shows `url: null`, and the app
offers Reset link). A member never sees it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `group.link.json` | `groups.link.create.201.json` |
| 403 | `director_only` | `error.json` | `groups.link.create.director_only.json` |
| 403 | `plus_required` | `error.json` | `groups.link.create.plus_required.json` |

#### `groups.join.show`

What a group link is for, to anyone holding it: the group's name, the director's name and how many
sing in it. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `group.join.json` | `groups.join.show.200.json` |
| 404 | `not_found` | `error.json` | `groups.join.show.not_found.json` |

#### `groups.join`

Join, signed in, with `{ "adult": true }` the first time. Already a member: the group as it is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.join.200.json` |
| 403 | `age_unconfirmed` | `error.json` | `groups.join.age_unconfirmed.json` |
| 403 | `group_full` | `error.json` | `groups.join.group_full.json` |
| 404 | `not_found` | `error.json` | `groups.join.not_found.json` |
| 403 | `adult_required` | `error.json` | `groups.join.adult_required.json` |
| 403 | `shared_paused` | `error.json` | `groups.join.shared_paused.json` |
| 409 | `choir_full` | `error.json` | `groups.join.choir_full.json` |

#### `groups.members.delete`

The director removes a member, or a member leaves (their own id). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `director_only` | `error.json` | `groups.members.delete.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.members.delete.not_found.json` |

#### `groups.songs.create`

Share a song with the group (director): an official song's slug, or one of the director's own
templates. **Request:** `{ "templateId": "amazing-grace" }`. Sharing it again answers the group as
it is.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.songs.create.200.json` |
| 403 | `director_only` | `error.json` | `groups.songs.create.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.songs.create.not_found.json` |
| 403 | `plus_required` | `error.json` | `groups.songs.create.plus_required.json` |

#### `groups.tracks.create`

"Send us your song": ask us for learning tracks of one piece the choir is rehearsing
(docs/choir-tracks-plan.md, stage 1, free). It waits in the support inbox as a `tracks` message from the
director's account (no other address is asked for), with the score files sent first by
`groups.tracks.scores.*`. With no score, the answer comes by email asking for it.
**Request:** `{ "piece": "God So Loved the World", "composer": "John Stainer", "voicing": "SATB",
"rights": "public-domain", "rightsConfirmed": true, "note": "We sing it at Easter." }`. `piece` is
needed (up to 200); `composer` (200), `voicing` (60) and `note` (2000) are optional. `rights` is
`public-domain` (everyone whose work is used died over 70 years ago and it was printed before 1931)
or `own-arrangement` (the director or a member arranged it, and the choir may use it), and
`rightsConfirmed` must be `true`: the director's written word, kept with the request as the exact
sentence they confirmed (the rights record Give this song keeps). `scoreIds` (optional, up to 10): the
score's files, each sent and completed by `groups.tracks.scores.*` for this group and not yet in a
request (else `422`, on `scoreIds`). Limited (`support`, 5 an hour).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `support.received.json` | `groups.tracks.create.201.json` |
| 403 | `director_only` | `error.json` | `groups.tracks.create.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.tracks.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `groups.tracks.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `groups.tracks.create.rate_limited.json` |

#### `groups.tracks.list`

The director's requests for this group, newest first, each with where it's got to: `received` (with
us), `delivered` (its `song` is in the group: the group page says it's ready), or `closed` (answered by
email and closed without a song). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.tracks.list.json` | `groups.tracks.list.200.json` |
| 403 | `director_only` | `error.json` | `groups.tracks.list.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.tracks.list.not_found.json` |

#### `groups.tracks.scores.create`

Start sending one file of the score, as `takes.create`: a presigned PUT to the private bucket.
**Request:** `{ "name": "God So Loved the World.pdf", "contentType": "application/pdf", "bytes":
1843200, "sha256": "..." }`. `contentType` says what it is: `application/pdf`, MusicXML
(`application/vnd.recordare.musicxml+xml`, or `application/vnd.recordare.musicxml` for a compressed
`.mxl`), or a photo of a page (`image/jpeg`, `image/png`, `image/heic`); the upload must be sent with it.
At most 25 MB a file (`bytes`), counted in the day's upload cap (`429 rate_limited`, as takes); `name`
(1 to 200) is only shown to staff. A file not in a request within a day is deleted. The upload link
holds 3 minutes (see "Uploads"); pausable (`423 paused`, by the uploads switch).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `groups.tracks.scores.create.json` | `groups.tracks.scores.create.201.json` |
| 403 | `director_only` | `error.json` | `groups.tracks.scores.create.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.tracks.scores.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `groups.tracks.scores.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `groups.tracks.scores.create.rate_limited.json` |

#### `groups.tracks.scores.complete`

As `takes.complete`: the file is checked at its size and SHA-256, then by its first bytes against its
`contentType` (a PDF starts `%PDF`, MusicXML is a `score-partwise` or `score-timewise` document or a
`.mxl` zip, a photo is a JPEG, PNG or HEIC). A file that isn't what it says is deleted (`422
score_type`). Completing a ready file again answers the same; pausable (`423 paused`, by the uploads
switch). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.tracks.scores.show.json` | `groups.tracks.scores.complete.200.json` |
| 403 | `director_only` | `error.json` | `groups.tracks.scores.complete.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.tracks.scores.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `groups.tracks.scores.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `groups.tracks.scores.complete.upload_mismatch.json` |
| 422 | `score_type` | `error.json` | `groups.tracks.scores.complete.score_type.json` |

#### `groups.songs.delete`

Stop sharing it (and its assignments go). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `director_only` | `error.json` | `groups.songs.delete.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.songs.delete.not_found.json` |

#### `groups.assignments.update`

Who sings which part of a song (director): the whole list for that song, replacing the last.
**Request:** `{ "assignments": [{ "memberId": "<id>", "partKey": "alto" }] }`; a member may have
one part of a song.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.assignments.update.200.json` |
| 403 | `director_only` | `error.json` | `groups.assignments.update.director_only.json` |
| 422 | `validation_failed` | `error.json` | `groups.assignments.update.validation_failed.json` |
| 404 | `not_found` | `error.json` | `groups.assignments.update.not_found.json` |
| 403 | `plus_required` | `error.json` | `groups.assignments.update.plus_required.json` |

#### Choir plans (since 2026-11-28; docs/plus-sales-plan.md section 1)

Flat choir plans replace per-singer seats, behind the same release switch, `choir_seats` (auth.config `choirSeats`):
Choir 25 (up to 25 singers) and Choir 60 (up to 60), yearly, by card or by invoice or purchase order; a larger choir's
plan, and the founding season's, are set by hand. groups.show's `plan` says where a group stands (the director sees all
of it, a member only `status`), groups.list's `planStatus` the same status, and billing.prices's `choir` the prices.

**The trial** (the coordinator's decision, 2026-11-28): one free trial per director, the whole choir in, no card. It
starts when the director's first group is made (or, for a group made before, the day `choir_seats` goes on) and runs 30
days; the first rehearsal date set during it fixes its end at that date + 14 days, at most 60 days from its start, and
later date changes don't move it. A later group of the same director joins the running trial and ends with it; once
it's over, a new group starts `paused` and its plan says `trialUsedWith` (the first group's name). At the trial's end
without a plan the group pauses: its singers still see the group and their parts, and library songs still play, but they
can't practice or record the choir's own songs until a plan starts ("Ask your director about the choir's plan", nothing
for them to buy); the director, and a singer with their own Plus, still can; nothing is deleted.

**Choosing a plan in the trial** (the coordinator, 2026-11-30): the paid year starts when the trial ends, never the day
it's chosen. Checkout has Stripe's `trial_end` at the trial's end, so the card is charged then; an invoiced plan's first
invoice comes then too, due 30 days after (Stripe's $0 opening invoice sends no email). The plan is `active` from the
choice (no pause, no trial-ending email). `plan.yearStartsAt` says the date: in the trial, when a plan chosen now would
start ("Nothing is charged until <date>, when your choir's year starts."), null when the trial ends within 49 hours
(Stripe needs 48), and the year then starts the day it's chosen; with a plan chosen in the trial, the trial's end. A
first rehearsal set after the choice moves the trial's end and the paid year with it. The director's Plus from the plan
starts with the paid year.

**Renewal and the invoice's date** (the UX review's items 8 and 9, 2026-12-01): `plan.renewal` is `{ at, price,
taxIncluded }` for a paid plan that renews: Stripe's period end (kept from the subscription's webhooks) and the plan's
yearly price in the subscription's currency, in the request's language ("Renews December 13, 2027 at $249", "plus tax"
when `taxIncluded` is false). It's null when nothing renews: canceled (`endsAt`), a plan set by hand, a plan chosen in the
trial before its year starts (`yearStartsAt`), or before Stripe's first word. `plan.invoiceDueAt` is an invoiced plan's
invoice's due date while `invoiced`; the billing email it went to stays on Stripe's side and is never returned. `offer` says which plan sheet is
due: `trial_rehearsal` from the day after the rehearsal, `trial_end` in the last 3 days.

**The backstop while paused:** the same three operations seats refused answer `403 plus_required` with `reason:
"plan_paused"` (in place of `seat_needed`): `templates.show` of the group's own song through the group (`grant`
`group`, or `project` for one reached only through it), `projects.save` naming it, and `takes.create` on a project
from it. Library songs, the group's assigned ones included, stay free to learn alone and are never refused. The app
shows the paused words from `plan.status` first. The seat fields (`seat` on groups.list, groups.show, each song and each
member, and `seats`) went with the seats; `plan.status` replaced them.

**Over the limit:** joining a choir whose plan is full is `409 choir_full` on groups.join (the member's words: "This
choir is full: ask your director"; the director's own: "Your choir's plan holds 25 singers").

**Counts** (server): `checkout_started:choir_25|choir_60` and `checkout_refused:choir_25|choir_60` (through the
checkout funnel, as Plus's), `choir_trial_started`, `choir_paid:<plan>` and `choir_invoice_requested`; since 2026-12-01 `choir_card_chosen` (a plan chosen by card) and
`choir_invoice_paid` (an invoiced plan's first invoice paid), apart. The app's:
`plan_offer_shown:<set|group_new|trial_rehearsal|trial_end>` and `plan_offer_tap:<same>`.

#### `groups.plan.checkout`

The director pays a plan by card: Stripe Checkout, yearly, in the currency (a customer's first Checkout's currency
wins, as with Plus). **Request:** `{ "plan": "choir_25" | "choir_60", "currency": "usd" | "eur" | "gbp",
"startNowConsent": true }` (the EU, EEA and UK start-now consent, billing.prices's `startNowWords`, required there).
It returns to `/groups/<id>?plan=bought` (poll groups.show until `plan.status` is `active`) or `?plan=cancelled`.
One at a time for each choir (since 2026-12-07): a Checkout still open is closed first, by this or by groups.plan.invoice, so
two can't both be paid; one just paid, its plan not here yet, or another being made this moment, answers
`409 checkout_pending` (try again in a moment).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `groups.plan.checkout.json` | `groups.plan.checkout.201.json` |
| 403 | `director_only` | `error.json` | `groups.plan.checkout.director_only.json` |
| 403 | `email_unverified` | `error.json` | `groups.plan.checkout.email_unverified.json` |
| 404 | `not_found` | `error.json` | `groups.plan.checkout.not_found.json` |
| 409 | `plan_active` | `error.json` | `groups.plan.checkout.plan_active.json` |
| 409 | `checkout_pending` | `error.json` | `groups.plan.checkout.checkout_pending.json` |
| 409 | `too_many_singers` | `error.json` | `groups.plan.checkout.too_many_singers.json` |
| 422 | `validation_failed` | `error.json` | `groups.plan.checkout.validation_failed.json` |
| 423 | `paused` | `error.json` | `groups.plan.checkout.paused.json` |

#### `groups.plan.invoice`

The director pays a plan by invoice or purchase order, with 30 days to pay, and the group is active from the request
(`plan.invoiced` true until it's paid; overdue, the group pauses). Stripe's invoice goes to the director; the server
sends `billingEmail` one email of its own with the invoice's link when Stripe issues it (the director's own email is
never changed). **Request:** `{ "plan": "choir_25" | "choir_60", "currency": "usd" | "eur" | "gbp", "po": "<up to 64>" |
null, "billingEmail": "<email>", "billingAddress": { "country": "<ISO 3166 two letters, capitals>", "postalCode": "<up to
20>" | null, "line1": "<up to 200>" | null, "city": "<up to 100>" | null }, "organisation": "<up to 100>" | null, "startNowConsent": true }`. `billingAddress`
is the billing organisation's, for Stripe Tax and the invoice: `postalCode` is required for `US` and `CA`. It's set on
the director's Stripe customer only when that has no address yet. `organisation` (optional: the choir, church or school billed) is printed on
the invoice and named in the server's email; the director's Stripe customer is never renamed. Its refusals are checkout's.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.plan.invoice.200.json` |
| 409 | `plan_active` | `error.json` | `groups.plan.invoice.plan_active.json` |
| 409 | `checkout_pending` | `error.json` | `groups.plan.invoice.checkout_pending.json` |
| 409 | `too_many_singers` | `error.json` | `groups.plan.invoice.too_many_singers.json` |
| 422 | `validation_failed` | `error.json` | `groups.plan.invoice.validation_failed.json` |
| 423 | `paused` | `error.json` | `groups.plan.invoice.paused.json` |

#### `groups.plan.update`

Choir 25 to Choir 60 on a card plan, prorated by Stripe. **Request:** `{ "plan": "choir_60" }`. An invoiced plan, or a
step down, goes through Contact us.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.show.json` | `groups.plan.update.200.json` |
| 409 | `no_plan` | `error.json` | `groups.plan.update.no_plan.json` |
| 422 | `validation_failed` | `error.json` | `groups.plan.update.validation_failed.json` |

### Coaching, without the directory (M8)

**Coaches sell to the people who come through their own profile link** (`docs/coaching-marketplace-plan.md`;
the directory waits for a network). Approved coaches sell take reviews, ongoing coaching (a monthly
package) and exercise packs; singers pay in the app; Stackapella keeps a commission
(`config/coaching.php`, 15%, proposed). Live lessons come with Event Schedule (M9).

- **Who:** coaching is 18 and over, both sides (`adult: true` on the application and the first
  purchase, kept on the account). A coach needs an approved application and a Stripe Express
  account that can take charges (`charges_enabled`) before anything of theirs can be bought
  (`409 coach_not_ready`). An approved, active coach has Plus free.
- **Money:**
  - **a take review** is paid when it's requested, on Stackapella's account; the coach has 48
    hours to accept, then their turnaround (2 to 7 days) to deliver. A decline, no answer, a
    missed deadline or the singer cancelling before it's accepted refunds in full, automatically.
    **The coach's share is transferred when the review is delivered** (the commission stays);
  - **ongoing coaching** is a monthly subscription (Stripe moves the coach's share each month, less
    the commission): a number of reviews a month (unused ones don't roll over) and messages; the
    singer cancels any time, and it lasts to the end of the month;
  - **an exercise pack** is free or a one-off price (the coach's share moves at once); Hillel
    reviews each before it can be sold;
  - prices are whole cents in the coach's currency (`usd`, `eur` or `gbp`), at least 5.00;
  - Checkout opens on Stripe (`checkoutUrl`), and the app comes back to `/coaching/return?engagement=<id>`;
    the webhook makes it real. While Stripe isn't set up (no keys), buying answers `423 paused`.
- **The review workspace's data:** the singer sends a take from a project (the server keeps its
  own copy, so deleting the take later doesn't touch the review), the template's id and version and
  the part, the pitch track and scores from the device, kept and given back as sent (`pitchTrack`,
  at most 1 MB as JSON: `{ "version": 1, "rate": 100, "startSeconds", "hz": "<base64 Float32>",
  "clarity": "<base64 Uint8>", "notes": [...], "beatSeconds", "transpose" }`, and `scores`, the
  scorer's own result), and a question. The coach works on a draft: pinned `comments` (each with the device's `id`, a
  UUID, made by the server when it's left out; `atSeconds`, optional `noteIndex`, `text`, or a
  voice note's `mediaId`), a `summary` (`working`, `toWorkOn` (2 or 3), `practise`), assigned
  `exercises` (`{ "packId": null, "exerciseId": "breath-4-4" }`: the app's own library when
  `packId` is null, else one of a pack's), and a demonstration take. Voice notes and demo
  takes upload like takes (`reviews.media.*`) and come back as AAC. Delivering is final after a
  10-minute `reviews.unsend` window. The singer gets one follow-up question, and the coach one answer.
- **Access:** each side sees only what was sent; the coach's access ends 90 days after the
  engagement ends (an active package keeps it open). Text people write (comments, messages,
  answers) is plain text; a message that asks to pay outside the app (an email, a phone number, a
  payment app's name) is delivered with a warning to the singer and flagged for Hillel.
- **Ratings:** after a delivered review, or a month of coaching: 1 to 5 stars and an optional text
  (500 characters), the coach's one public reply; editable for 30 days; shown on the profile as an
  average once there are 3 (before that, "New coach").
- **Send to my teacher** (Plus): a singer invites their own teacher by a link (`/teacher/<token>`);
  the teacher signs in (any account, no approval) and reviews the takes the singer sends, in the
  same workspace, with no money, commission or rating. Either side can end it.
- **Report a problem** on any engagement goes to Hillel, who can refund in full or in part.
- **Suspending or pausing a coach** stops their offerings; suspending also refunds their open,
  undelivered reviews.

#### `coach.application.show`

The person's application, or `null` before one. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.application.show.json` | `coach.application.show.200.json` |

#### `coach.application.create`

Apply to coach. **Request:** `{ "experience": "...", "training": "...", "voiceTypes": ["alto"],
"styles": ["choral"], "languages": ["en"], "timezone": "Europe/London", "introUrl": "https://...",
"sampleReview": { "comments": [{ "atSeconds": 12.5, "text": "..." }], "summary": { "working": "...",
"toWorkOn": ["...", "..."], "practise": "..." } }, "agreementVersion": 1, "adult": true }`. The
sample review is of the sample take (`sampleTakeUrl` in `coach.application.show`). A handle is
needed first (`409 handle_required`). One open application at a time; a declined one can apply again after 30 days.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `coach.application.show.json` | `coach.application.create.201.json` |
| 409 | `handle_required` | `error.json` | `coach.application.create.handle_required.json` |
| 409 | `coach_signup_closed` | `error.json` | `coach.application.create.coach_signup_closed.json` |
| 409 | `application_open` | `error.json` | `coach.application.create.application_open.json` |
| 422 | `validation_failed` | `error.json` | `coach.application.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `coach.application.create.rate_limited.json` |

#### `coach.profile.show`

The coach's own profile, with whether they can sell yet. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.profile.json` | `coach.profile.show.200.json` |
| 404 | `not_found` | `error.json` | `coach.profile.show.not_found.json` |

#### `coach.profile.update`

**Request:** any of `bio` (1000 characters), `voiceTypes`, `styles`, `languages`, `timezone`,
`cancellationHours` (for lessons, 0 to 168). No links in the bio.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.profile.json` | `coach.profile.update.200.json` |
| 404 | `not_found` | `error.json` | `coach.profile.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `coach.profile.update.validation_failed.json` |

#### `coach.connect.create`

Start (or continue) Stripe Express onboarding: the answer's `url` opens Stripe, which comes back to
the app's `/coaching/connected` (beside `/coaching/return`; `/coach/<handle>` is the public page). **Request:** `{ "country": "GB" }` (the first time).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.connect.link.json` | `coach.connect.create.200.json` |
| 404 | `not_found` | `error.json` | `coach.connect.create.not_found.json` |
| 423 | `paused` | `error.json` | `coach.connect.create.paused.json` |

#### `coach.connect.show`

Where onboarding stands, asked of Stripe again: `chargesEnabled`, `payoutsEnabled`,
`detailsSubmitted`, and `dashboardUrl` (the coach's Express dashboard, once onboarded).
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.connect.json` | `coach.connect.show.200.json` |
| 404 | `not_found` | `error.json` | `coach.connect.show.not_found.json` |

#### `coach.offerings.list`

The coach's offerings (archived ones too, marked). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.offerings.list.json` | `coach.offerings.list.200.json` |

#### `coach.offerings.create`

**Request:** `{ "kind": "review", "title": "A take review", "description": "...", "priceCents":
2500, "currency": "gbp", "turnaroundDays": 5, "maxSeconds": 180 }`; a `package` has
`reviewsPerMonth` (1 to 20) and no `turnaroundDays` beyond each review's (still 2 to 7).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `coach.offering.show.json` | `coach.offerings.create.201.json` |
| 404 | `not_found` | `error.json` | `coach.offerings.create.not_found.json` |
| 409 | `event_schedule_required` | `error.json` | `coach.offerings.create.event_schedule_required.json` |
| 422 | `validation_failed` | `error.json` | `coach.offerings.create.validation_failed.json` |

#### `coach.offerings.update`

Any field but `kind`; a price change applies to purchases from now (a package already bought keeps
its price).
**Request:** the fields to change, or `{ "archived": true }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.offering.show.json` | `coach.offerings.update.200.json` |
| 404 | `not_found` | `error.json` | `coach.offerings.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `coach.offerings.update.validation_failed.json` |

#### `coach.packs.list`

The coach's exercise packs and where each is in review. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.packs.list.json` | `coach.packs.list.200.json` |

#### `coach.packs.save`

Make or change a pack (a draft, or one sent back): **Request:** `{ "id": "<uuid>", "title":
"...", "description": "...", "priceCents": 0, "currency": "usd", "exercises": [...] }` (the
warm-ups' exercise format, at most 30, 256 KB). Changing an approved pack sends it back to review.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.pack.show.json` | `coach.packs.save.200.json` |
| 404 | `not_found` | `error.json` | `coach.packs.save.not_found.json` |
| 422 | `validation_failed` | `error.json` | `coach.packs.save.validation_failed.json` |

#### `coach.packs.submit`

Send a draft for Hillel's review. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.pack.show.json` | `coach.packs.submit.200.json` |
| 404 | `not_found` | `error.json` | `coach.packs.submit.not_found.json` |

#### `coaches.show`

A coach's public profile, by handle, for anyone (signed out too): the profile, active offerings
with prices, approved packs, and ratings (the average once there are 3). Only approved, active
coaches; anyone else is `404`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coaches.show.json` | `coaches.show.200.json` |
| 404 | `not_found` | `error.json` | `coaches.show.not_found.json` |

#### `engagements.create`

Buy from a coach. **Request:** one of:
- a review: `{ "offeringId": "<id>", "takeId": "<uuid>", "question": "...", "pitchTrack": {...},
  "scores": {...}, "adult": true }`: the take must be the singer's own, `ready`, and no longer
  than the offering's `maxSeconds`;
- a package: `{ "offeringId": "<id>", "adult": true }`;
- a pack: `{ "packId": "<id>", "adult": true }` (a free pack is the singer's at once, `201`
  with no `checkoutUrl`).

The answer's `checkoutUrl` opens Stripe Checkout (valid 30 minutes); the engagement waits as
`pending_payment` until the webhook. Limited (`checkout`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `engagements.create.json` | `engagements.create.201.json` |
| 403 | `age_unconfirmed` | `error.json` | `engagements.create.age_unconfirmed.json` |
| 404 | `not_found` | `error.json` | `engagements.create.not_found.json` |
| 409 | `coach_not_ready` | `error.json` | `engagements.create.coach_not_ready.json` |
| 409 | `own_coaching` | `error.json` | `engagements.create.own_coaching.json` |
| 409 | `slot_taken` | `error.json` | `engagements.create.slot_taken.json` |
| 422 | `validation_failed` | `error.json` | `engagements.create.validation_failed.json` |
| 423 | `paused` | `error.json` | `engagements.create.paused.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `engagements.create.event_schedule_unavailable.json` |
| 429 | `rate_limited` | `error.json` | `engagements.create.rate_limited.json` |

#### `engagements.list`

The person's engagements, newest first: as the singer (`?as=singer`, the default) or the coach
(`?as=coach`), including Send to my teacher's. **Request:** `?as=`, `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.list.json` | `engagements.list.200.json` |

#### `engagements.show`

One engagement, as either side sees it: its reviews (each with its take's `url` and `pitchTrackUrl`, the pitch track's JSON as sent,
the review once delivered, or the draft for the coach), and what each side may do next
(`can`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `engagements.show.200.json` |
| 404 | `not_found` | `error.json` | `engagements.show.not_found.json` |

#### `engagements.accept`

The coach takes a requested review (within 48 hours). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `engagements.accept.200.json` |
| 404 | `not_found` | `error.json` | `engagements.accept.not_found.json` |
| 409 | `engagement_state` | `error.json` | `engagements.accept.engagement_state.json` |

#### `engagements.decline`

The coach declines a requested review: refunded in full. **Request:** `{ "reason": "..." }`
(optional, shown to the singer).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `engagements.decline.200.json` |
| 404 | `not_found` | `error.json` | `engagements.decline.not_found.json` |
| 409 | `engagement_state` | `error.json` | `engagements.decline.engagement_state.json` |

#### `engagements.cancel`

The singer cancels: a review not yet accepted is refunded in full; a package stops at the end of
its month; a teacher link ends (either side). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `engagements.cancel.200.json` |
| 404 | `not_found` | `error.json` | `engagements.cancel.not_found.json` |
| 409 | `engagement_state` | `error.json` | `engagements.cancel.engagement_state.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `engagements.cancel.event_schedule_unavailable.json` |

#### `engagements.report`

Report a problem to Hillel (either side). **Request:** `{ "text": "..." }` (1 to 2000). Limited
(`reports`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `engagements.report.not_found.json` |
| 422 | `validation_failed` | `error.json` | `engagements.report.validation_failed.json` |

#### `reviews.create`

Send another take on a package (one of the month's reviews) or to a teacher. **Request:** `{
"takeId": "<uuid>", "question": "...", "pitchTrack": {...}, "scores": {...} }`. A package with
none left this month answers `409 reviews_used`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `review.show.json` | `reviews.create.201.json` |
| 404 | `not_found` | `error.json` | `reviews.create.not_found.json` |
| 409 | `reviews_used` | `error.json` | `reviews.create.reviews_used.json` |
| 409 | `engagement_state` | `error.json` | `reviews.create.engagement_state.json` |
| 422 | `validation_failed` | `error.json` | `reviews.create.validation_failed.json` |

#### `reviews.save`

The coach's draft, saved as they work (the whole draft each time). **Request:** `{ "comments":
[...], "summary": {...}, "exercises": [{ "packId": null, "exerciseId": "breath-4-4" }],
"demoMediaId": null }` (comments at most 100, each text at most 1000).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.show.json` | `reviews.save.200.json` |
| 404 | `not_found` | `error.json` | `reviews.save.not_found.json` |
| 409 | `engagement_state` | `error.json` | `reviews.save.engagement_state.json` |
| 422 | `validation_failed` | `error.json` | `reviews.save.validation_failed.json` |

#### `reviews.deliver`

The coach delivers: the singer sees it, and (for a paid review) the coach's share moves after the
10-minute Unsend window. **Request:** none. A draft with no summary answers `422`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.show.json` | `reviews.deliver.200.json` |
| 404 | `not_found` | `error.json` | `reviews.deliver.not_found.json` |
| 409 | `engagement_state` | `error.json` | `reviews.deliver.engagement_state.json` |
| 422 | `validation_failed` | `error.json` | `reviews.deliver.validation_failed.json` |

#### `reviews.unsend`

Within 10 minutes of delivering: back to a draft. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.show.json` | `reviews.unsend.200.json` |
| 409 | `unsend_window` | `error.json` | `reviews.unsend.unsend_window.json` |

#### `reviews.followup`

The singer's one follow-up question, after delivery. **Request:** `{ "question": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.show.json` | `reviews.followup.200.json` |
| 409 | `engagement_state` | `error.json` | `reviews.followup.engagement_state.json` |

#### `reviews.answer`

The coach's one answer to it. **Request:** `{ "text": "...", "mediaId": null }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.show.json` | `reviews.answer.200.json` |
| 409 | `engagement_state` | `error.json` | `reviews.answer.engagement_state.json` |

#### `reviews.media.create`

Start sending a voice note or demonstration take for a review (the coach), as `takes.create`: a
16-bit mono WAV, a voice note at most 2 minutes, a demo at most 10. **Request:** `{ "id":
"<uuid>", "kind": "voice_note", "sampleRate": 48000, "frames": 480000, "bytes": 960044, "sha256":
"..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `review.media.create.json` | `reviews.media.create.201.json` |
| 404 | `not_found` | `error.json` | `reviews.media.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `reviews.media.create.validation_failed.json` |

#### `reviews.media.complete`

As `takes.complete`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `review.media.show.json` | `reviews.media.complete.200.json` |
| 409 | `upload_incomplete` | `error.json` | `reviews.media.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `reviews.media.complete.upload_mismatch.json` |

#### `messages.list`

An engagement's thread, oldest first (a package's, a teacher's, or a review's). **Request:**
`?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `messages.list.json` | `messages.list.200.json` |
| 404 | `not_found` | `error.json` | `messages.list.not_found.json` |

#### `messages.create`

**Request:** `{ "text": "...", "mediaId": null }` (text 1 to 2000, or a voice note sent first by
`reviews.media.*` on the engagement's latest review). Limited (`coach-messages`: 30 an hour a
thread). A message asking to pay outside the app is sent with `warning: "off_platform"`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `message.show.json` | `messages.create.201.json` |
| 404 | `not_found` | `error.json` | `messages.create.not_found.json` |
| 409 | `engagement_state` | `error.json` | `messages.create.engagement_state.json` |
| 422 | `validation_failed` | `error.json` | `messages.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `messages.create.rate_limited.json` |

#### `ratings.create`

The singer rates a finished engagement (or changes their rating, within 30 days). **Request:**
`{ "stars": 5, "text": "..." }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `rating.show.json` | `ratings.create.200.json` |
| 404 | `not_found` | `error.json` | `ratings.create.not_found.json` |
| 409 | `engagement_state` | `error.json` | `ratings.create.engagement_state.json` |
| 422 | `validation_failed` | `error.json` | `ratings.create.validation_failed.json` |

#### `ratings.reply`

The coach's one public reply. **Request:** `{ "text": "..." }` (1 to 500).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `rating.show.json` | `ratings.reply.200.json` |
| 404 | `not_found` | `error.json` | `ratings.reply.not_found.json` |
| 409 | `engagement_state` | `error.json` | `ratings.reply.engagement_state.json` |

#### `packs.mine`

The exercise packs the person has (bought or free), with their exercises, for the warm-ups
library. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `packs.mine.json` | `packs.mine.200.json` |

#### `teacher.links.create`

Invite your own teacher (Plus). The answer's `url` (`/teacher/<token>`) is shown once. Like all
coaching it's 18 and over on both sides: `"adult": true` the first time (`403 adult_required`
otherwise, and the app asks). **Request:** `{ "name": "Ms Okafor", "adult": true }` (who it's for,
for the singer's list).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `teacher.link.created.json` | `teacher.links.create.201.json` |
| 403 | `plus_required` | `error.json` | `teacher.links.create.plus_required.json` |
| 422 | `validation_failed` | `error.json` | `teacher.links.create.validation_failed.json` |
| 403 | `adult_required` | `error.json` | `teacher.links.create.adult_required.json` |

#### `teacher.links.show`

What a teacher link is for, to anyone holding it: the singer's name. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `teacher.link.json` | `teacher.links.show.200.json` |
| 404 | `not_found` | `error.json` | `teacher.links.show.not_found.json` |
| 410 | `invite_used` | `error.json` | `teacher.links.show.invite_used.json` |

#### `teacher.links.accept`

The teacher, signed in, takes it: an engagement of kind `teacher` begins. **Request:** `{ "adult":
true }` the first time.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `teacher.links.accept.200.json` |
| 404 | `not_found` | `error.json` | `teacher.links.accept.not_found.json` |
| 409 | `own_coaching` | `error.json` | `teacher.links.accept.own_coaching.json` |
| 410 | `invite_used` | `error.json` | `teacher.links.accept.invite_used.json` |
| 403 | `adult_required` | `error.json` | `teacher.links.accept.adult_required.json` |

#### `admin.coaching.applications.list`

Applications, waiting ones first, with the answers and the sample review. **Request:**
`?status=submitted|approved|declined`, `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.coaching.applications.list.json` | `admin.coaching.applications.list.200.json` |

#### `admin.coaching.applications.decide`

Approve or decline, with a note (shown to the applicant). **Request:** `{ "decision": "approve",
"note": "..." }`. Audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.coaching.application.json` | `admin.coaching.applications.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.coaching.applications.decide.not_found.json` |
| 409 | `engagement_state` | `error.json` | `admin.coaching.applications.decide.engagement_state.json` |

#### `admin.coaching.coaches.update`

Pause, suspend or reactivate a coach (suspending refunds their open, undelivered reviews).
**Request:** `{ "status": "suspended", "note": "..." }`. In sudo; audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.profile.json` | `admin.coaching.coaches.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.coaching.coaches.update.not_found.json` |

#### `admin.coaching.packs.list`

Packs waiting for review (or `?status=approved|rejected`). **Request:** `?status=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.packs.list.json` | `admin.coaching.packs.list.200.json` |

#### `admin.coaching.packs.decide`

**Request:** `{ "decision": "approve", "note": "..." }`. Audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coach.pack.show.json` | `admin.coaching.packs.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.coaching.packs.decide.not_found.json` |

#### `admin.coaching.disputes.list`

Reported engagements, open first, with each report and the engagement's money. **Request:**
`?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.coaching.disputes.list.json` | `admin.coaching.disputes.list.200.json` |

#### `admin.coaching.refund`

Refund an engagement in full or in part (and take the coach's share back, as far as it has
moved), closing its reports. **Request:** `{ "amountCents": 1250, "note": "..." }`. In sudo;
audit-logged.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `engagements.show.json` | `admin.coaching.refund.200.json` |
| 404 | `not_found` | `error.json` | `admin.coaching.refund.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.coaching.refund.validation_failed.json` |

### Event Schedule together: connections, live lessons and choirs (M9)

**Stackapella and Event Schedule (ES) work as one** (`docs/event-schedule-integration-plan.md`).
What Stackapella needs from ES is in `contract/event-schedule.md`; until ES has built it, the server
uses its fake (`EVENT_SCHEDULE_FAKE=true` locally), whose sign-in comes straight back.

- **Connecting:** Settings, then Connected apps, then **Connect Event Schedule**. The app calls
  `eventSchedule.connect.create` and opens the answer's `url` (ES's sign-in and approval) in the
  same tab. ES comes back to the PWA's page **`/connect/event-schedule/callback?code=&state=`**
  (or `?error=access_denied&state=` when the person says no), which posts `code` and `state` to
  `eventSchedule.connect.finish`, then picks a schedule (`eventSchedule.connection.update`). A
  selfhosted install connects with its address and an API key instead (`eventSchedule.connect.key`,
  with the warning that the key acts as the whole account). One connection per account; tokens never
  reach the app.
- **The connection's `status`:** `active`, or `needs_reconnect` when ES stopped accepting it (the
  app says "Reconnect Event Schedule" and starts again with `eventSchedule.connect.create`). A
  coach's lessons are on sale only while it's `active` with a schedule picked.
- **Live lessons:** a coach adds a `lesson` offering linked to one of their ES appointment types
  (`eventSchedule.types.list`), at their own price; ES keeps the length, availability and calendar.
  A singer sees the next free times (`coaches.slots`, in the singer's time zone), picks one and pays
  (`engagements.create`); the server then books it in ES, which emails the singer its confirmation
  and reminders. The engagement's `lesson` has the times, the join link, "Add to calendar" (ES's
  iCal) and ES's manage link (for rescheduling). Statuses:
  - `booking` (paid, being booked in ES; a few seconds), then `booked`, or `requested` while the
    coach approves it in ES (up to 48 hours, never past 2 hours before the start: then it's
    cancelled and refunded);
  - `delivered` once it's happened (ES says so after its end, or a day after its end with nothing
    cancelled; never before it ends, nor before the end it was bought for, whatever a move
    into the past says): the coach's share moves and the singer can rate it;
  - `refunded` (cancelled with a refund: by the coach, by the singer in time, `slot_taken` when
    the time went before it could be booked, `booking_failed`, `no_answer`), or `cancelled` (the
    singer cancelled too late for a refund under the coach's `cancellationHours` as they were when
    it was bought; `lesson.refundUntil` says until when, and only the coach's reschedule moves it
    later; a coach's move with less notice than the policy leaves it at the new start). On a selfhosted ES, every cancellation made there refunds in full.
  - Before it, the singer can send one take for the coach to review in the workspace
    (`reviews.create`); the lesson's messages close 30 days after it, as a review's do.
- **Choirs:** the director links the group to one of their ES schedules
  (`groups.eventSchedule.update`) and says which of the group's songs each rehearsal or concert is
  for (`groups.rehearsals.songs`). Everyone in the group sees the next rehearsals with their own
  part in each song and how far they've got (`groups.rehearsals.list`); the app counts the phrases
  still to learn from what it keeps. The director also sees the schedule's members in ES
  (`groups.eventSchedule.members`) to send them the group's link; Stackapella never emails them.
- **On ES's event pages,** a harmony's `/h/<id>` link plays in place (oEmbed and `/embed/h/<id>`,
  in "Public pages").
- **ES out of reach** answers `424 event_schedule_unavailable` (try again later), and a connection
  ES no longer accepts `409 reconnect_required`. While ES isn't set up on the server (no client),
  connecting answers `423 paused`.

#### `eventSchedule.connection.show`

The person's connection, or `null`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.connection.show.json` | `eventSchedule.connection.show.200.json` |

#### `eventSchedule.connect.create`

Start connecting (or reconnecting) by OAuth: open `url` in the same tab. Its `state` is good for 10
minutes. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.connect.json` | `eventSchedule.connect.create.200.json` |
| 423 | `paused` | `error.json` | `eventSchedule.connect.create.paused.json` |
| 429 | `rate_limited` | `error.json` | `eventSchedule.connect.create.rate_limited.json` |

#### `eventSchedule.connect.finish`

From `/connect/event-schedule/callback`: **Request:** `{ "code": "...", "state": "..." }`. The
state must be this person's, unused and under 10 minutes old (`410 connect_expired`: start again).
Reconnecting keeps the schedule and the lessons. Connecting a different ES account while booked
lessons are still to come on this one answers `409 lessons_to_come` (they're settled there first).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.connection.json` | `eventSchedule.connect.finish.200.json` |
| 410 | `connect_expired` | `error.json` | `eventSchedule.connect.finish.connect_expired.json` |
| 409 | `lessons_to_come` | `error.json` | `eventSchedule.connect.finish.lessons_to_come.json` |
| 422 | `validation_failed` | `error.json` | `eventSchedule.connect.finish.validation_failed.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `eventSchedule.connect.finish.event_schedule_unavailable.json` |

#### `eventSchedule.connect.key`

A selfhosted install: **Request:** `{ "baseUrl": "https://events.example.org", "apiKey": "..." }`.
The address must be `https` and public; the key is checked with ES at once (`422` on `apiKey` when
ES refuses it, on `baseUrl` when it can't be reached). `409 lessons_to_come` as for
`eventSchedule.connect.finish`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.connection.json` | `eventSchedule.connect.key.200.json` |
| 409 | `lessons_to_come` | `error.json` | `eventSchedule.connect.key.lessons_to_come.json` |
| 422 | `validation_failed` | `error.json` | `eventSchedule.connect.key.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `eventSchedule.connect.key.rate_limited.json` |

#### `eventSchedule.connection.update`

Pick the schedule for lessons (and the one a choir group is offered first). **Request:** `{
"schedule": "<subdomain>" }`, one of `eventSchedule.schedules.list`. Registers ES's webhook for it.
Moving to another schedule while booked lessons are still to come in this one answers `409
lessons_to_come`. Lessons linked to the old schedule's types come off sale.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.connection.json` | `eventSchedule.connection.update.200.json` |
| 404 | `not_found` | `error.json` | `eventSchedule.connection.update.not_found.json` |
| 409 | `lessons_to_come` | `error.json` | `eventSchedule.connection.update.lessons_to_come.json` |
| 409 | `reconnect_required` | `error.json` | `eventSchedule.connection.update.reconnect_required.json` |
| 422 | `validation_failed` | `error.json` | `eventSchedule.connection.update.validation_failed.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `eventSchedule.connection.update.event_schedule_unavailable.json` |

#### `eventSchedule.connection.delete`

Disconnect: the token is revoked in ES, the coach's lessons come off sale, and lessons already
booked stay booked (ES keeps them; the singer is told nothing changes). Choir groups linked to it
show no rehearsals. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `eventSchedule.connection.delete.not_found.json` |

#### `eventSchedule.schedules.list`

The person's schedules in ES. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.schedules.list.json` | `eventSchedule.schedules.list.200.json` |
| 404 | `not_found` | `error.json` | `eventSchedule.schedules.list.not_found.json` |
| 409 | `reconnect_required` | `error.json` | `eventSchedule.schedules.list.reconnect_required.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `eventSchedule.schedules.list.event_schedule_unavailable.json` |

#### `eventSchedule.types.list`

The picked schedule's appointment types, to link a lesson to. `linked` is the lesson offering
already using it, if any. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `eventSchedule.types.list.json` | `eventSchedule.types.list.200.json` |
| 404 | `not_found` | `error.json` | `eventSchedule.types.list.not_found.json` |
| 409 | `reconnect_required` | `error.json` | `eventSchedule.types.list.reconnect_required.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `eventSchedule.types.list.event_schedule_unavailable.json` |

#### `coaches.slots`

A lesson's free times, from ES (at most 30 seconds old). **Request:** `?from=YYYY-MM-DD` (today
by default, in `timezone`), `?days=` (1 to 31, 14 by default), `?timezone=` (the singer's IANA
zone; each `label` is in it). A lesson that isn't on sale (the coach's connection isn't working) is
`404`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coaches.slots.json` | `coaches.slots.200.json` |
| 404 | `not_found` | `error.json` | `coaches.slots.not_found.json` |
| 422 | `validation_failed` | `error.json` | `coaches.slots.validation_failed.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `coaches.slots.event_schedule_unavailable.json` |

#### `groups.eventSchedule.update`

Link the group to one of the director's ES schedules. **Request:** `{ "schedule": "<subdomain>" }`
(needs the director's own connection: `409 event_schedule_required`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.rehearsals.json` | `groups.eventSchedule.update.200.json` |
| 403 | `director_only` | `error.json` | `groups.eventSchedule.update.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.eventSchedule.update.not_found.json` |
| 409 | `event_schedule_required` | `error.json` | `groups.eventSchedule.update.event_schedule_required.json` |
| 409 | `reconnect_required` | `error.json` | `groups.eventSchedule.update.reconnect_required.json` |
| 422 | `validation_failed` | `error.json` | `groups.eventSchedule.update.validation_failed.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `groups.eventSchedule.update.event_schedule_unavailable.json` |

#### `groups.eventSchedule.delete`

Unlink it (the songs picked for each event go too). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 403 | `director_only` | `error.json` | `groups.eventSchedule.delete.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.eventSchedule.delete.not_found.json` |

#### `groups.eventSchedule.members`

The linked schedule's members in ES, for the director to send the group's link: names and
addresses, as ES lists them. **Request:** `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.eventSchedule.members.json` | `groups.eventSchedule.members.200.json` |
| 403 | `director_only` | `error.json` | `groups.eventSchedule.members.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.eventSchedule.members.not_found.json` |
| 409 | `reconnect_required` | `error.json` | `groups.eventSchedule.members.reconnect_required.json` |
| 424 | `event_schedule_unavailable` | `error.json` | `groups.eventSchedule.members.event_schedule_unavailable.json` |

#### `groups.rehearsals.list`

The group's next rehearsals and concerts (up to 10, in the next 60 days), each with the songs
picked for it and, for each song, the viewer's own assigned part and how far they've got (as in
`groups.show`). `schedule` is null when the group isn't linked; `available` is false when ES can't
be reached or the director's connection needs reconnecting (the events are then empty).
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.rehearsals.json` | `groups.rehearsals.list.200.json` |
| 404 | `not_found` | `error.json` | `groups.rehearsals.list.not_found.json` |

#### `groups.rehearsals.songs`

Which of the group's songs an event is for. **Request:** `{ "templateIds": ["danny-boy"] }` (each
one of the group's songs; `[]` clears it). The event must be one of the linked schedule's.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `groups.rehearsals.json` | `groups.rehearsals.songs.200.json` |
| 403 | `director_only` | `error.json` | `groups.rehearsals.songs.director_only.json` |
| 404 | `not_found` | `error.json` | `groups.rehearsals.songs.not_found.json` |
| 422 | `validation_failed` | `error.json` | `groups.rehearsals.songs.validation_failed.json` |

#### `admin.eventSchedule.show`

The integration's health: whether it's set up, the connections by status, those needing a
reconnect, and the lessons the reconcile couldn't match with ES (or that failed to book).
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.eventSchedule.json` | `admin.eventSchedule.show.200.json` |

#### Changes to M8's operations for lessons

- **`coach.offerings.create`:** a `lesson` is `{ "kind": "lesson", "appointmentTypeId": "<ES id>",
  "title": "A 45-minute lesson", "description": "...", "priceCents": 4000, "currency": "gbp" }`
  (no turnaround or limits); its `durationMinutes` comes from ES. Without a connection with a
  schedule: `409 event_schedule_required`. An offering's `kind` may be `lesson`, with
  `appointmentTypeId` and `durationMinutes` (null for the other kinds).
- **`coaches.show`:** lessons are listed only while they're on sale.
- **`engagements.create`:** a lesson is `{ "offeringId": "<id>", "slot": "2026-11-03T18:00:00Z",
  "timezone": "Europe/London", "notes": "...", "adult": true }`: the slot is checked with ES first
  (`409 slot_taken`: show the times again).
- **`engagements.cancel`:** a lesson is cancelled in ES too, by either side, while it's
  `requested` or `booked` and hasn't started: by the coach, or by the singer at least
  `cancellationHours` ahead, it's refunded in full; later, the singer's cancellation isn't refunded
  (the app says so first, from `lesson.refundUntil`).
- **`reviews.create`:** one take before a `requested` or `booked` lesson (`409 reviews_used` after).
- **An engagement's `lesson`** (null for the other kinds): `{ "startsAt", "endsAt", "timezone",
  "status": "booking" | "pending_approval" | "confirmed" | "cancelled" | "completed" | "failed",
  "joinUrl", "manageUrl", "icalUrl", "changedBy": "coach" | "singer" | null, "refundUntil" }`.
  `joinUrl` and the others are null until ES has them.

### Books, posts and signing in with Event Schedule (M10)

**Invoice Ninja keeps the books** (`docs/invoice-ninja-integration-plan.md`), connected directly
(nothing to do with Event Schedule's own connection). Without credentials locally, the server uses
its fake (`INVOICE_NINJA_FAKE=true`; a token starting `in-` is accepted).

- **A coach's books** (Coach settings, then Connect Invoice Ninja): a token, and for a selfhosted
  install its address (hosted is `invoicing.co`; a selfhosted one must be a public https address).
  It's checked at once ("Connected to Sarah's Studio"). From then on every sale is recorded as an
  invoice to the singer with its payment, Stackapella's commission as an expense, and each refund
  as a refund on that payment (with the commission on it given back as a negative expense). Connecting records the last 12 months once. Invoice emails are off
  unless the coach turns on "Also email singers an invoice from Invoice Ninja" (`sendEmail`).
  Recording happens in the background: the connection counts what's `recorded`, `waiting` and
  `notRecorded`, and the "not recorded" list (`invoiceNinja.records.list`) shows each with its
  reason in words (`problem`, English, a fallback) and as a stable code (`problemCode`:
  `unreachable`, `tls`, `bad_token`, `not_allowed`, `redirected`, `refused`, `paused` (waiting for
  a reconnect) or `waiting` (for its sale to be recorded first)), and **Retry**. What failed for a
  reason that passes is also tried again hourly. A token Invoice Ninja refuses sets `status: needs_reconnect`
  (connect again with a new token; what waited is tried again). At checkout, a coach with Invoice
  Ninja connected shows "Your coach keeps their records in Invoice Ninja" (`coaches.show`'s
  `keepsBooks`).
- **Stackapella's own books** (admin, in sudo): Plus payments (their tax on a line of its own) and
  refunds, and on the 1st each coach's month of commission (a month that came out negative is
  taken off the next).
- **Plus paid by invoice** (admin, in sudo): Hillel invoices an account for months of Plus; Invoice
  Ninja emails it; once payments that completed (not pending or failed) cover it, the account has
  Plus until `admin.account`'s `plusPaidUntil` (from now, or from when its paid time ends). It's
  checked when Invoice Ninja says a payment was made, and hourly.
- **Our own posts on X and Bluesky** (admin): new songs, the song of the month, and shared
  harmonies whose singers said yes (`harmonies.update` `mayFeature`). Each waits for Hillel's
  approval, then goes out 2 minutes later (undo until then), in production only. A post's `text` is
  what it would say now (null once it can't go: the song taken down, the harmony hidden or its yes
  withdrawn). X posts carry no link.
- **Sign in with Event Schedule:** a sign-in navigation like Google's (below); `auth.config` lists
  `event_schedule` while it's on offer, and `account.methods.eventSchedule` says it's linked. An
  account made this way is trusted as one made with Google or Apple (it records, shares and buys),
  but has no address (`account.email` is null) until the person adds one in Settings: until then no
  email reaches it (a data export is still listed in Settings), and there's no password to reset.

#### `invoiceNinja.connection.show`

The coach's books, or `data: null` when they haven't connected; `404` when the person isn't a
coach. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.connection.show.json` | `invoiceNinja.connection.show.200.json` |
| 404 | `not_found` | `error.json` | `invoiceNinja.connection.show.not_found.json` |

#### `invoiceNinja.connect`

Connect (or reconnect) Invoice Ninja. **Request:** `{ "token": "...", "url": null }` (`url` for a
selfhosted install). `422` on `token` when Invoice Ninja refuses it, on `url` when the address
can't be used or reached (each with its reason in words). Limited (`books-connect`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.connection.json` | `invoiceNinja.connect.200.json` |
| 404 | `not_found` | `error.json` | `invoiceNinja.connect.not_found.json` |
| 422 | `validation_failed` | `error.json` | `invoiceNinja.connect.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `invoiceNinja.connect.rate_limited.json` |

#### `invoiceNinja.connection.update`

**Request:** `{ "sendEmail": true }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.connection.json` | `invoiceNinja.connection.update.200.json` |
| 404 | `not_found` | `error.json` | `invoiceNinja.connection.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `invoiceNinja.connection.update.validation_failed.json` |

#### `invoiceNinja.connection.delete`

Disconnect: what's recorded stays in Invoice Ninja. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `invoiceNinja.connection.delete.not_found.json` |

#### `invoiceNinja.records.list`

What's been (or not been) recorded, newest first. **Request:** `?status=not_recorded` (the
default), `waiting`, `recorded` or `all`; `?cursor=`. Each row's `kind` is `sale`, `fee`
(Stackapella's commission), `refund`, and in admin also `plus`, `commission` or `plus_invoice`;
`problem` is the reason in words.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.records.list.json` | `invoiceNinja.records.list.200.json` |
| 404 | `not_found` | `error.json` | `invoiceNinja.records.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `invoiceNinja.records.list.validation_failed.json` |

#### `invoiceNinja.records.retry`

Try one again now. **Request:** none. `409 reconnect_required` while the connection needs a new
token; `409 record_state` when it isn't waiting or failed.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.record.json` | `invoiceNinja.records.retry.200.json` |
| 404 | `not_found` | `error.json` | `invoiceNinja.records.retry.not_found.json` |
| 409 | `reconnect_required` | `error.json` | `invoiceNinja.records.retry.reconnect_required.json` |
| 409 | `record_state` | `error.json` | `invoiceNinja.records.retry.record_state.json` |

#### `admin.books.show`

Stackapella's own books, or `null`; `paymentsWebhook` says Invoice Ninja will tell us of
payments (paying by invoice needs it). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.books.json` | `admin.books.show.200.json` |

#### `admin.books.connect`

As `invoiceNinja.connect`, for Stackapella's own company. **Request:** `{ "token", "url" }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.books.connection.json` | `admin.books.connect.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.books.connect.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `admin.books.connect.rate_limited.json` |

#### `admin.books.delete`

**Request:** none. `409 plus_invoices_open` while a Plus invoice is still out (paid or cancelled
first, or it would never be seen paid).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `admin.books.delete.not_found.json` |
| 409 | `plus_invoices_open` | `error.json` | `admin.books.delete.plus_invoices_open.json` |

#### `admin.books.records.list`

As `invoiceNinja.records.list`, for Stackapella's own books.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.records.list.json` | `admin.books.records.list.200.json` |
| 404 | `not_found` | `error.json` | `admin.books.records.list.not_found.json` |

#### `admin.books.records.retry`

As `invoiceNinja.records.retry`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `invoiceNinja.record.json` | `admin.books.records.retry.200.json` |
| 404 | `not_found` | `error.json` | `admin.books.records.retry.not_found.json` |
| 409 | `record_state` | `error.json` | `admin.books.records.retry.record_state.json` |

#### `admin.books.plusInvoices.create`

Invoice an account for Plus. **Request:** `{ "personId": "<account id>", "amountCents": 6000,
"currency": "gbp", "months": 12 }`. The row goes `waiting`, then `sent` (Invoice Ninja emailed
it), then `paid`. `409 books_not_connected` without Stackapella's books (and their payments
webhook); `409 email_required` for an account without an address.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `invoiceNinja.record.json` | `admin.books.plusInvoices.create.201.json` |
| 404 | `not_found` | `error.json` | `admin.books.plusInvoices.create.not_found.json` |
| 409 | `books_not_connected` | `error.json` | `admin.books.plusInvoices.create.books_not_connected.json` |
| 409 | `email_required` | `error.json` | `admin.books.plusInvoices.create.email_required.json` |
| 422 | `validation_failed` | `error.json` | `admin.books.plusInvoices.create.validation_failed.json` |

#### `admin.social.list`

Our posts, newest first, and the networks with credentials. **Request:** `?status=awaiting` (the
default), `queued`, `posting`, `posted`, `failed`, `cancelled` or `all`; `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.social.list.json` | `admin.social.list.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.social.list.validation_failed.json` |

#### `admin.social.approve`

Send it, 2 minutes from now (`scheduledFor`). `409 post_gone` when there's nothing to say any more
(it's cancelled). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.social.post.json` | `admin.social.approve.200.json` |
| 404 | `not_found` | `error.json` | `admin.social.approve.not_found.json` |
| 409 | `post_state` | `error.json` | `admin.social.approve.post_state.json` |
| 409 | `post_gone` | `error.json` | `admin.social.approve.post_gone.json` |

#### `admin.social.cancel`

Turn it down, or undo it within its 2 minutes. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.social.post.json` | `admin.social.cancel.200.json` |
| 404 | `not_found` | `error.json` | `admin.social.cancel.not_found.json` |
| 409 | `post_state` | `error.json` | `admin.social.cancel.post_state.json` |

#### `admin.social.retry`

A failed post, sent again now. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.social.post.json` | `admin.social.retry.200.json` |
| 404 | `not_found` | `error.json` | `admin.social.retry.not_found.json` |
| 409 | `post_state` | `error.json` | `admin.social.retry.post_state.json` |

#### `admin.social.feature`

Propose posts about a shared harmony (one per network), to approve. `409 feature_not_allowed`
unless it's live and its singer said yes. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.social.posts.json` | `admin.social.feature.201.json` |
| 404 | `not_found` | `error.json` | `admin.social.feature.not_found.json` |
| 409 | `feature_not_allowed` | `error.json` | `admin.social.feature.feature_not_allowed.json` |

#### Changes to earlier operations (M10)

- **`harmonies.update`:** `mayFeature` (boolean): the owner's yes to our accounts featuring it,
  credited by their handle; `false` withdraws it, and any post not yet sent is cancelled. A
  harmony's `mayFeature` says which.
- **`coaches.show`:** `keepsBooks` (true when the coach has Invoice Ninja connected).
- **`account.show`** (and every account): `methods.eventSchedule`. **`admin.account`**:
  `plusPaidUntil` (Plus paid by invoice, or null).
- **`account.methods.delete`:** also `event-schedule`.
- **`auth.config`:** `methods` may include `event_schedule`.
- **Sign-in navigations:** `POST /auth/event-schedule` (as `/auth/google`, with `intended`,
  `link=1` and `invite`), back to `?signedIn=event_schedule` or `?authError=` (also `unavailable`
  while it isn't set up). Matched on the Event Schedule account only, never by email; a new
  account's address isn't taken from Event Schedule: it has none until the person adds one in
  Settings.

### Support, notices and refunds (L)

- **Contact us and Send diagnostics** (`support.create`, signed in or not): the message, a topic if they chose one,
  where it was opened from (`moment`), and, only while "Sent with it" is on, the app's `context` (each item can be
  turned off). Signed out, an `email` is optional while the `feedback2` switch is on (required while it's off). Answers
  come by email from Stackapella. `website` is the honeypot.
- **Statements of reasons** (`notices.*`): when a shared harmony is hidden or taken down (by Hillel,
  by a copyright notice, or automatically after reports), when an account's sharing is limited or
  it's suspended, or when coaching is paused or suspended, the person gets a notice: `what` was
  done and `why` (in words, from `kind` and `rule`), Hillel's `note`, and whether it was
  `automatic`. They can **Ask for a review** once, within 6 months (`canAppeal`), and see the
  decision (`appeal.decision`: `kept` or `reversed`, which undoes it). A suspended person, who
  can't sign in, gets the notice by email as a private link: the PWA's **`/notice?token=<token>`**
  page (the app lifts the token out of the address, as for `/verify`), which calls `notices.show`
  and `notices.appeal` with the token (a signed-in person's own notices use their `id` instead).
  `kind` and `rule` are fixed lists, so the app words them itself; `what` and `why` are the
  server's English, a fallback.
- **In admin:** the support inbox (`admin.support.*`, with saved replies to start from), the
  appeals waiting (`admin.appeals.*`), and refunds of Plus (`admin.people.refund`, in sudo).

#### `support.create`

**Request:** `{ "message": "...", "category": "recording", "moment": "mic", "email": "ana@example.com", "reply": true,
"context": { "appVersion": "2026.11.27", "device": "phone", "browser": "safari", "language": "en", "skin": "serious",
"page": "/sing", "timingCheck": {...}, "audioErrors": ["..."], "templateId": "amazing-grace", "partKey": "alto",
"choirRequestId": "Cr8tYp", "errorCode": "a1b2c3d4", "choirIssue": "timing" }, "website": "", "turnstileToken": null }`.
Only `message` (2 to 5000 characters) is required.
- `category` (optional since 2026-11-27): `account`, `payments`, `recording`, `coaching`, `other`, `diagnostics`, `bug`
  (something's broken), `idea` or `plans` (buying a choir or class plan, since 2026-11-30); left out (no topic chosen),
  it's kept as `other`.
- `email`: a guest's reply address. While the `feedback2` switch is on it's optional ("only if you'd like a reply");
  while it's off, a guest needs one (`422`). An account's messages always use the account's own address.
- `reply` (optional, since 2026-11-27, default true): `false` is "Don't reply to me": no reply address is kept, the
  account's or the one typed. The message still carries the account, so staff can see the song asked about.
- `moment` (optional, since 2026-11-27): where the form was opened from: `settings`, `help`, `error`, `choir_ask`,
  `mic`, `own_choir`, `boot` or `site_404`; or, since 2026-12-06, `home`: an answer to Home's one question.
- `question` (since 2026-12-06): which question Home asked, with `moment: "home"` and only then (`422` if it's missing
  with `home`, or sent with anything else): `away` (back after 7 or more days), `firstWeek` or `regular`. Only the key
  is sent; the server has the words. `message` is the answer. Signed in or not, its `email`, `reply`, limits, honeypot
  and Turnstile are Contact us's. It goes to the same inbox, but isn't counted as waiting or overdue.
- `context` (optional, only what "Sent with it" lists):
  - `appVersion`, `page` (up to 300), `language` (up to 12), `skin` (`game` or `serious`);
  - `device`: since 2026-11-27 a device kind, `phone`, `tablet` or `computer`, and `browser` a family: `chrome`,
    `safari`, `firefox`, `edge`, `samsung`, `opera` or `other`. Never the user agent: anything else sent (an older
    app's) is reduced to its kind and family before it's kept;
  - for sound topics, `timingCheck` (the last result, as the app keeps it) and `audioErrors` (this visit's, up to 20);
  - only when the moment has one: `templateId` and `partKey` (the song and part), `choirRequestId` (the choir song),
    `errorCode` (Sentry's code, where an error message is showing, up to 64), and from the choir ask, `choirIssue`
    (`voice`: a voice sounds strange, `timing`: out of time, `notes`: wrong notes, or `other`).
- Limited (`support`): 5 an hour (an account, or a guest's network), and for guests 20 a day too. In shield mode it
  needs Turnstile's `turnstileToken`, as sign-up does (`403 turnstile_required` or `turnstile_failed`). A guest's
  message with two or more links, sent while Turnstile is off, is kept and marked `maybeSpam` for Admin.
- The server counts `fb_sent:<topic>` (the category, or `none` when no topic was chosen; never who sent it). An answer
  from Home counts as `fb_home_sent:<question>` instead. The app counts `fb_home_shown:<question>` when it shows one.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `support.received.json` | `support.create.201.json` |
| 403 | `turnstile_required` | `error.json` | `support.create.turnstile_required.json` |
| 403 | `turnstile_failed` | `error.json` | `support.create.turnstile_failed.json` |
| 422 | `validation_failed` | `error.json` | `support.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `support.create.rate_limited.json` |

#### `notices.list`

The signed-in person's notices, newest first. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `notices.list.json` | `notices.list.200.json` |

#### `notices.show`

One notice: `{notice}` is its private link's token, or its `id` for its own signed-in person.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `notice.show.json` | `notices.show.200.json` |
| 404 | `not_found` | `error.json` | `notices.show.not_found.json` |

#### `notices.appeal`

Ask for a review. **Request:** `{ "text": "..." }`. `409 appeal_closed` once asked, or after 6
months.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `notice.show.json` | `notices.appeal.200.json` |
| 404 | `not_found` | `error.json` | `notices.appeal.not_found.json` |
| 409 | `appeal_closed` | `error.json` | `notices.appeal.appeal_closed.json` |
| 422 | `validation_failed` | `error.json` | `notices.appeal.validation_failed.json` |

#### `admin.support.list`

**Request:** `?status=open` (the default), `answered`, `closed` or `all` (Admin words them New, Replied and Closed);
`?category=` (one of `support.create`'s, `tracks`: directors' learning tracks requests, or since 2026-11-27 `beta`: a
beta singer's note); `?maybeSpam=1` (since 2026-11-27: only the Maybe spam ones); `?cursor=`. Each row has, since
2026-11-27, `moment` (support.create's, or null), `maybeSpam`, and `canReply` (false is "No reply address": a guest who
left none, or Don't reply to me). Since 2026-12-06, `question`: for an answer from Home (`moment` `home`), `{ key, text }`,
the question asked and its words in English; null otherwise. A `tracks` message
has `tracks`: `{groupId, group, piece, composer, voicing, rights, rightsConfirmedAt, rightsStatement,
status, scores, song, deliveredAt, give}`, so Admin can give the song from the row
(`admin.people.songs.create` to `from.account`, with `trackRequest` set to the message's `id` and
`give.rights` as the rights record). `scores` lists the score's files (`id`, `name`, `kind`, `bytes`,
and `url`, a 10-minute download link, only in `admin.support.show`); `status` is `received`, `delivered`
(`song` and `deliveredAt` say what and when) or `closed`. `admin.support.show` has it too, and the
saved reply `tracks_score` asks for the score when none was sent.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.support.list.json` | `admin.support.list.200.json` |

#### `admin.support.show`

The message in full, with its `context` (what was attached, as support.create lists it; a `beta` note's is its
`templateId`, `partKey` and `beat`), the answers sent, and `savedReplies` to start from (in "we"). Its
`from.account` (when it came from an account) adds their `plan`, as `admin.people.show` has it.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.support.message.json` | `admin.support.show.200.json` |
| 404 | `not_found` | `error.json` | `admin.support.show.not_found.json` |

#### `admin.support.reply`

Answer it: emailed to the person and kept. **Request:** `{ "body": "...", "close": false }`
(paragraphs split by a blank line).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.support.message.json` | `admin.support.reply.200.json` |
| 404 | `not_found` | `error.json` | `admin.support.reply.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.support.reply.validation_failed.json` |

#### `admin.support.update`

**Request:** `{ "status": "closed" }` (`open`, `answered` or `closed`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.support.message.json` | `admin.support.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.support.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.support.update.validation_failed.json` |

#### `admin.appeals.list`

Appeals waiting (the default, oldest first) or `?status=decided`; `?cursor=`. Each is a notice
with its `person`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.appeals.list.json` | `admin.appeals.list.200.json` |

#### `admin.appeals.decide`

**Request:** `{ "decision": "reversed", "note": "..." }`. Reversed undoes the restriction where it
can: the harmony restored, the account unsuspended or its trust back to earned, the coach approved
again. `409 appeal_decided` the second time; `409 cannot_reverse` when it can't be undone (a
removed harmony, or a later restriction on the same thing that still stands: decide that one).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.notice.json` | `admin.appeals.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.appeals.decide.not_found.json` |
| 409 | `appeal_decided` | `error.json` | `admin.appeals.decide.appeal_decided.json` |
| 409 | `cannot_reverse` | `error.json` | `admin.appeals.decide.cannot_reverse.json` |
| 422 | `validation_failed` | `error.json` | `admin.appeals.decide.validation_failed.json` |

#### `admin.people.payment`

The account's latest Plus payment through Stripe, what `admin.people.refund` refunds from (what's
left is `amountCents` less `refundedCents`), or `payment: null` when there's none. It asks Stripe,
so the People screen reads it only when the refund panel opens. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.people.payment.json` | `admin.people.payment.200.json` |
| 404 | `not_found` | `error.json` | `admin.people.payment.not_found.json` |

#### `admin.people.songs.create`

Give a partner's song to this account (docs/partner-songs.md): the template JSON the arranger prepared
goes in as the owner's own song, imported and private, with the rights record from the partner's
written confirmation. It then follows sheet import's guardrails (private to its owner and their
groups, never public or in the library, reportable, taken down on a notice), whether or not
`sheet_import` is on; the owner shares it with their group from the group page. **Request:** `{ "song":
{ template JSON, as templates.save takes }, "rights": { "confirmedBy": "who, and their role", "confirmedAt":
"when they confirmed", "wording": "the words they confirmed", "source": "where it is: their email and its date" } }`.
`trackRequest` (optional): a director's learning tracks request (a `tracks` support message from this
account, not yet delivered). Giving it delivers the request: the song is shared into the request's
group (while this account still directs it), the request says `delivered` with the song (the
director's `groups.tracks.list`, so the group page says it's ready; no email), and the message is
closed. A request that isn't this account's, or is already delivered, is a `422` on `trackRequest`.
Refused for an owner who hasn't confirmed their email (`email_unverified`) or a repeat infringer
(`import_blocked`); a bad template is a `422`. In sudo. Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.people.song.json` | `admin.people.songs.create.201.json` |
| 403 | `email_unverified` | `error.json` | `admin.people.songs.create.email_unverified.json` |
| 403 | `import_blocked` | `error.json` | `admin.people.songs.create.import_blocked.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.songs.create.validation_failed.json` |

#### `admin.people.refund`

Refund the account's latest Plus payment, in full or in part. Any refund ends their Plus at once
(billing.show `status: "ended"`, `endedReason: "refunded"`), so the panel says "Refunding ends their
Plus now" before it's confirmed. **Request:** `{ "amountCents": 499, "note": "..." }` (at most
what's left of it: `422` says how much). `409 no_payment` when there's no paid Plus invoice.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.people.refund.json` | `admin.people.refund.200.json` |
| 409 | `no_payment` | `error.json` | `admin.people.refund.no_payment.json` |
| 422 | `validation_failed` | `error.json` | `admin.people.refund.validation_failed.json` |

### The gallery (N1)

Public harmonies, Explore, profiles, likes, comments, follows and blocks (`docs/backend-plan.md`
D6), behind the `gallery` flag: closed, its reads answer `404` and its writes `409
gallery_closed` (the bell answers either way). Opt-ins collected before it opens count, but each
waits for review (`galleryHeld`) unless its owner is level 3, and is listed only once its owner has
said `rightsConfirmed: true` (the app asks when the gallery opens).

- **18 and over:** a public profile, a harmony in the gallery, commenting and following
  (`403 adult_required`: the app asks the 18 or over question, as coaching does). Under-18s keep
  share links only (the UK Children's Code).
- **A public profile:** `account.update` `publicProfile: true` (a handle and 18 or over). Its
  page is `/@<handle>` (`public.profile`: `$profile`, `$harmonies`, `$meta`); Explore's is
  `/explore` (`public.explore`: `$tab`, `$harmonies`, `$meta`).
- **In the gallery:** a harmony that's unlisted, `inGallery`, live, not held or moderated, whose
  owner's profile is public. Putting it there while the gallery is open needs trust level 2
  (`403 trust_required`), a public profile (`409 profile_required`), `rightsConfirmed: true` (`422`
  otherwise; "I have the right to share this song, and its parts may be used as guide voices for
  other singers, credited to my profile"), and each friend's yes (`409 singers_must_agree`). A
  level-2 singer's first two wait for review (`galleryHeld`); level 3 never waits.
- **Guide voices from public songs** (Hillel's call): a part of a public song (featured, or in
  the gallery; never an unlisted link alone) may be chosen by Hillel as a voice of that template's
  part, always credited by profile name. It goes when the song stops being public, is deleted, or
  its account is.
- **account.show** has `publicProfile`, `hideProfile` and `gallery: { canPost, canComment, postsHeld }` (never
  a trust level). **harmonies.show** has `galleryHeld`, `rightsConfirmed`, `commentsOff` and
  `singers` (each friend's `consent`).

#### `explore.list`

The gallery's harmonies, newest first: `?tab=new` (the default), `featured` (those Hillel featured, newest featured first) or `following` (from profiles the caller follows; empty signed out); `?song=<slug>` and `?q=` (in the title or the song's) narrow it. Never anyone the caller is blocked with. Cursor-paginated (24). `404` while the gallery is closed. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `explore.list.json` | `explore.list.200.json` |
| 404 | `not_found` | `error.json` | `explore.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `explore.list.validation_failed.json` |

#### `profiles.show`

A public profile. `404` unless it's public (18 or over, a handle, `publicProfile` on, `hideProfile` off, not suspended), and to anyone it's blocked with. `canFollow` says whether the caller may follow it now. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `profiles.show.json` | `profiles.show.200.json` |
| 404 | `not_found` | `error.json` | `profiles.show.not_found.json` |

#### `profiles.harmonies`

That profile's harmonies in the gallery, newest first, cursor-paginated. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `profiles.harmonies.json` | `profiles.harmonies.200.json` |
| 404 | `not_found` | `error.json` | `profiles.harmonies.not_found.json` |

#### `likes.create`

Like a harmony in the gallery; twice is once. A verified account (`403 email_unverified`). Limited (`likes`, 200 an hour). The owner's bell groups likes per harmony a day. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `likes.json` | `likes.create.200.json` |
| 403 | `email_unverified` | `error.json` | `likes.create.email_unverified.json` |
| 404 | `not_found` | `error.json` | `likes.create.not_found.json` |
| 409 | `gallery_closed` | `error.json` | `likes.create.gallery_closed.json` |
| 429 | `rate_limited` | `error.json` | `likes.create.rate_limited.json` |

#### `likes.delete`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `likes.json` | `likes.delete.200.json` |
| 404 | `not_found` | `error.json` | `likes.delete.not_found.json` |

#### `comments.list`

Newest first, cursor-paginated (30): shown comments, the caller's own held ones (`held: true`), never anyone they're blocked with. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `comments.list.json` | `comments.list.200.json` |
| 404 | `not_found` | `error.json` | `comments.list.not_found.json` |

#### `comments.create`

**Request:** `{ "body": "..." }`: 1 to 500 characters, plain text; a link is a `422` on `body`. 18 or over (`403 adult_required`), trust level 2 (`403 trust_required`), not blocked by the owner (`403 blocked`), comments on (`409 comments_off`). One the word lists match is held (`held: true`), seen only by its author until Hillel looks. Limited (`comments`: 10 an hour at level 2, 30 at level 3). `canComment` on a gallery harmony says beforehand whether it would work.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `comments.create.json` | `comments.create.201.json` |
| 403 | `adult_required` | `error.json` | `comments.create.adult_required.json` |
| 403 | `blocked` | `error.json` | `comments.create.blocked.json` |
| 403 | `trust_required` | `error.json` | `comments.create.trust_required.json` |
| 404 | `not_found` | `error.json` | `comments.create.not_found.json` |
| 409 | `comments_off` | `error.json` | `comments.create.comments_off.json` |
| 409 | `gallery_closed` | `error.json` | `comments.create.gallery_closed.json` |
| 422 | `validation_failed` | `error.json` | `comments.create.validation_failed.json` |
| 423 | `paused` | `error.json` | `comments.create.paused.json` |
| 429 | `rate_limited` | `error.json` | `comments.create.rate_limited.json` |

#### `comments.delete`

By its author or the harmony's owner; anyone else finds nothing. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `comments.delete.not_found.json` |

#### `follows.create`

Follow a public profile; twice is once. 18 or over, not blocked. Limited (`follows`, 50 an hour). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `follows.json` | `follows.create.200.json` |
| 403 | `adult_required` | `error.json` | `follows.create.adult_required.json` |
| 403 | `blocked` | `error.json` | `follows.create.blocked.json` |
| 404 | `not_found` | `error.json` | `follows.create.not_found.json` |
| 409 | `gallery_closed` | `error.json` | `follows.create.gallery_closed.json` |
| 423 | `paused` | `error.json` | `follows.create.paused.json` |
| 429 | `rate_limited` | `error.json` | `follows.create.rate_limited.json` |

#### `follows.delete`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `follows.json` | `follows.delete.200.json` |
| 404 | `not_found` | `error.json` | `follows.delete.not_found.json` |

#### `blocks.create`

Block someone by their handle. Neither then sees the other's profile, harmonies or comments, follows between them end, and they can't follow or comment on each other. Only a public profile: any other handle is `404 not_found`. Limited (`follows`, 50 an hour). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `blocks.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `blocks.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `blocks.create.rate_limited.json` |

#### `blocks.delete`

**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `blocks.delete.not_found.json` |

#### `blocks.list`

Everyone the caller blocked. Someone without a public profile (any more) is "A Stackapella singer", with no handle or picture. Each row's `blockId` unblocks it (`blocks.remove`), so that one stays unblockable. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `blocks.list.json` | `blocks.list.200.json` |

#### `blocks.remove`

Unblock by the block itself (a `blockId` from `blocks.list`), for someone whose profile is no longer
public too (Hillel: "Make them unblockable"). Only the caller's own blocks. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `blocks.remove.not_found.json` |

#### `harmonies.consent.ask`

Ask each friend who sang on the owner's harmony (its `singers`) whether it may go in the gallery and be featured, once each, in their bell. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.show.json` | `harmonies.consent.ask.200.json` |
| 404 | `not_found` | `error.json` | `harmonies.consent.ask.not_found.json` |

#### `consentRequests.list`

What the caller has been asked, newest first. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `consentRequests.list.json` | `consentRequests.list.200.json` |

#### `consentRequests.decide`

**Request:** `{ "agree": true }`. A no (now or later) takes the harmony out of the gallery and stops featuring; a no can become a yes. A yes puts their voice and name in public, so it needs 18 or over (`403 adult_required`; a no is always open).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `consentRequests.decide.json` | `consentRequests.decide.200.json` |
| 403 | `adult_required` | `error.json` | `consentRequests.decide.adult_required.json` |
| 404 | `not_found` | `error.json` | `consentRequests.decide.not_found.json` |
| 422 | `validation_failed` | `error.json` | `consentRequests.decide.validation_failed.json` |

#### `notifications.list`

The bell, newest first, cursor-paginated (30): `like` (grouped per harmony a day; `others` is how many more), `comment`, `follow`, `consent_request`, `consent_answer`, `featured`, and `board_beaten` (a friend, `actor`, beat your best on a part: `board` says the song, part and their score; once a day per friend and part, never by email). `meta.unread` counts the unread. It answers while the gallery is closed too. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `notifications.list.json` | `notifications.list.200.json` |

#### `notifications.read`

**Request:** `{ "all": true }`, or `{ "upTo": "<id>" }` (that item and older).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `notifications.read.json` | `notifications.read.200.json` |
| 422 | `validation_failed` | `error.json` | `notifications.read.validation_failed.json` |

#### `admin.gallery.held`

The harmonies and comments waiting for review, oldest first. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.gallery.held.json` | `admin.gallery.held.200.json` |

#### `admin.gallery.decide`

`{kind}` is `harmony` (its `id`) or `comment`. **Request:** `{ "decision": "approve" | "hide", "note": "..." }` (a note to hide: it's the statement of reasons). Hiding a harmony hides its page (`harmony_hidden`); hiding a comment gives its author a `comment_hidden` notice with an appeal. Answers the queue.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.gallery.held.json` | `admin.gallery.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.gallery.decide.not_found.json` |
| 409 | `not_held` | `error.json` | `admin.gallery.decide.not_held.json` |
| 422 | `validation_failed` | `error.json` | `admin.gallery.decide.validation_failed.json` |

#### `admin.gallery.guides.create`

A part of a public song (featured, or in the gallery: never an unlisted link alone; one of our
templates; every friend has said yes) becomes a voice of that template part, as a beta singer's
does: `guide.recording` with `credit` the singer's profile name. **Request:** `{ "partId": "<the project part's uuid>", "makeDefault": false }`.
Queued (`202`), and checked again when it runs. It goes when the song stops being public
(featuring and the gallery both off, a friend's yes withdrawn, hidden, deleted, or the account
gone). `409 not_public` (its owner must be 18 or over too), `not_official` (a template of someone's
own), `no_take` (the part has no ready take, isn't the song's part, or its take wasn't in the mix
that was shared: a take recorded since never becomes a guide). `403 adult_required`: whoever sang
it isn't confirmed 18 or over.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `admin.gallery.guides.create.json` | `admin.gallery.guides.create.202.json` |
| 403 | `adult_required` | `error.json` | `admin.gallery.guides.create.adult_required.json` |
| 404 | `not_found` | `error.json` | `admin.gallery.guides.create.not_found.json` |
| 409 | `no_take` | `error.json` | `admin.gallery.guides.create.no_take.json` |
| 409 | `not_official` | `error.json` | `admin.gallery.guides.create.not_official.json` |
| 409 | `not_public` | `error.json` | `admin.gallery.guides.create.not_public.json` |
| 422 | `validation_failed` | `error.json` | `admin.gallery.guides.create.validation_failed.json` |

#### `admin.harmonies.feature`

**Request:** `{ "featured": true }`. Featured harmonies lead the Featured tab; the owner's bell says so.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.harmonies.feature.json` | `admin.harmonies.feature.200.json` |
| 404 | `not_found` | `error.json` | `admin.harmonies.feature.not_found.json` |

### Leagues (N2)

Leagues and friends' leaderboards (`docs/vocal-coaching-plan.md`, section 8), behind the `leagues`
flag: closed, the reads answer `404` and joining `409 leagues_closed`. Ranked by XP (effort, never
accuracy), from the course progress the app already syncs: `progress.xp.days`, each day capped at
300 (the app's own cap); a day over it, or in the future, is clamped and flagged for Hillel.
Weekly leagues of about 30 in a tier (`tier` 0 to `tiers` - 1); each Monday at 00:10 UTC the top
5 with any XP move up a tier (`movingUp` now, `lastWeek.movedUp` after), and nobody moves down.
Shown: handle, name, avatar, voice level (the app's `levelFor` of the capped total) and the
week's XP; never a score or a recording; never anyone blocked either way.

#### `leagues.current`

This week's league: `joined`, the week (its Monday) and when it ends, the person's `tier`,
`tiers`, `promote` (5), `lastWeek` (`{ tier, rank, movedUp }`, or null), and the `members`
ranked by XP. Not joined: `joined: false` and no members. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `leagues.current.json` | `leagues.current.200.json` |
| 404 | `not_found` | `error.json` | `leagues.current.not_found.json` |

#### `leagues.join`

Opt in ("Join a league"): 18 or over (`403 adult_required`; under-18s keep the Friends tab), a
handle (`422` on `handle`) and a verified account. Placed in a league of their tier this week
with room. Answers `leagues.current`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `leagues.current.json` | `leagues.join.200.json` |
| 403 | `adult_required` | `error.json` | `leagues.join.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `leagues.join.email_unverified.json` |
| 409 | `leagues_closed` | `error.json` | `leagues.join.leagues_closed.json` |
| 422 | `validation_failed` | `error.json` | `leagues.join.validation_failed.json` |

#### `leagues.leave`

Out of this week's league and the next; joining again keeps the tier. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

### Part leaderboards

Each song's parts have boards (docs/decisions.md, "part leaderboards"), free for everyone: a
person's best score per song version, part and scoring version. **Global:** our songs only, adults
who chose to appear (`boards.global.update`), the profile's public name. **Friends:** any song; the
people connected by an accepted challenge (two adults only), a song they sing on together, or a
shared group; someone under 18 by first name. Blocks hide each other; a take in the bin takes its
score off, and deleting it deletes the score. A new song version, or a new scoring version, starts
fresh boards.

#### `boards.scores.submit`

**Request:** `templateId` (the song's id), `templateVersion` (the current one), `partKey`,
`scoringVersion` and `pitchDetectorVersion` (the scorer's), `score` (0 to 100), and how it was sung:
`mode` (`own` or `record` count), `keyOffset` (any key counts since 2026-12-22, Hillel: "rank in any key"; kept with
the score), `speed` (1 counts), `guideMuted` (true
counts), `timingChecked` (this device's timing check passed: true counts) and `output` (`speaker`,
`wired`, `bluetooth` (doesn't count) or `unknown`); optional `takeId` (theirs, of that song and part:
pinned while the score stands), `appVersion`, `alignmentMs` (the alignment applied) and `notes` (the
per-note results, each `{ "lit": bool, "cents": int|null, "timingMs": int|null }`), all kept for a
later rescore. **A flight of Fly the Song is never ranked** (since 2026-12-23, Hillel: "we keep that separate from the
competition part"): the app sends none, and one from an older app (`source: "flight"`, or a `takeId` whose take was
flown) is answered `counted: false`, `why: "flight"`. One kept while they were ranked (2026-12-22 to 23) is on no board.
`source` and `paths` (`why: "paths"`) stay optional for those apps. Keeps only the best; 30 a minute. A score that doesn't qualify is answered 200 with
`counted: false` and `why`, so the app can say what to change. `before` is their best on this board
before this take, whichever device set it ("up from 82"): null on a first score or one
that didn't count.

**The daily challenge:** an optional `daily: "YYYY-MM-DD"` (today in UTC, or yesterday within 5
minutes of midnight) also puts a score that counts on that day's board, when the song and part are
that day's pick (`boards.daily.show`), keeping their best of the day. The answer's `daily` is then `{
"counted": bool, "best": int|null, "rank": int|null }` (rank on the global board, null when they're
not on it), and null when `daily` wasn't sent.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.scores.submit.json` | `boards.scores.submit.200.json` |
| 404 | `not_found` | `error.json` | `boards.scores.submit.not_found.json` |
| 409 | `old_version` | `error.json` | `boards.scores.submit.old_version.json` |
| 409 | `scoring_outdated` | `error.json` | `boards.scores.submit.scoring_outdated.json` |

#### `boards.scores.remove`

"Take it off": their own score on a part, off every board it's on (each arrangement's, the days', the months' and so the cup),
with its ghost. Only ever the signed-in person's own; nothing there is a `204` too. A better take later can be put on again. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `boards.scores.remove.not_found.json` |

#### `boards.show`

**Request:** `?scope=global` or `friends`, optionally `?period=month` (`all`, the default: each
person's best ever; `month`: each person's best counted score this calendar month, UTC, on the
current arrangement, the same people, holds and bins as the all-time board, with `endsAt` the next
month's first midnight; `422` with `?version=`), and optionally `?version=` (an earlier version of the
song: its board, read only; `404` when it has no entries on this part). The top 10 and their own
best and place; `current` says whether it's the song's current arrangement, and `olderVersions`
lists the earlier versions with entries on this part, newest first. Each entry (and `you`) has
`initials`: someone who shows initials on the boards (`account.update` `boardsName`, and always
someone under 18) shows them, with `name` null; null initials with a null name, the app shows "???".

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.show.json` | `boards.show.200.json` |
| 404 | `not_found` | `error.json` | `boards.show.not_found.json` |
| 422 | `validation_failed` | `error.json` | `boards.show.validation_failed.json` |

#### `boards.global.update`

**Request:** `{ "on": true }` (18 and over) or `false`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.global.update.json` | `boards.global.update.200.json` |
| 403 | `adult_required` | `error.json` | `boards.global.update.adult_required.json` |

#### `boards.challenges.create`

**Request:** `templateId`, `partKey`. The token is shown once; 20 an hour.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `boards.challenges.create.json` | `boards.challenges.create.201.json` |

#### `boards.challenges.show`

What a challenge link shows before it's accepted: the song, the part, the challenger's best and
name (null for someone signed out or under 18). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.challenges.show.json` | `boards.challenges.show.200.json` |
| 404 | `not_found` | `error.json` | `boards.challenges.show.not_found.json` |

#### `boards.challenges.accept`

The song and part to sing, and, between two adults, a connection both ways. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.challenges.accept.json` | `boards.challenges.accept.200.json` |
| 404 | `not_found` | `error.json` | `boards.challenges.accept.not_found.json` |

#### `boards.daily.show`

Today's song: one song part a day, **the same for everyone**, picked by the server
from the date (UTC). The pool is the official templates that are reviewed, free and current, each
part of each, sorted by `templateId` then `partKey`; the day's is the one at `fnv1a32("YYYY-MM-DD")
mod` the pool's size. **Request:** `?date=YYYY-MM-DD` (today in UTC by default; one of the last 7
days, else `422`) and `?scope=global` (default) or `friends`. Answers the day's pick, `endsAt` (the
next midnight, UTC), that day's top 10 (`entries`, named as `boards.show`'s, empty for someone signed
out) and their own best and place that day (`you`, or null). `days` is the dates in the 7 days
ending on `date` on which they took the challenge, oldest first, for Home's stamps (their own
history: a held score counts, one taken off or binned doesn't; `[]` signed out). `cup` is the
weekly cup for `date`'s ISO week (Monday to Sunday, UTC): each person's daily bests that week added
up, as each day's board shows them (scope, holds, bins), top 10 with `points` and `days`, ties to
more days then the earlier last score; an entry's `id` is their part-board entry on their latest
day (for Report); `you` is their own points and days and place, or null; entries are empty signed
out. The scores come from `boards.scores.submit` with `daily`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.daily.show.json` | `boards.daily.show.200.json` |
| 404 | `not_found` | `error.json` | `boards.daily.show.not_found.json` |
| 422 | `validation_failed` | `error.json` | `boards.daily.show.validation_failed.json` |

#### `boards.ghost.show`

The ghost of their own best take on a part: its pitch line, kept for the app to draw. Their own
only, never anyone else's. `rate` is frames a second (20), `startSeconds` the song position of the
first frame, `pitches` base64 of little-endian Int16 (MIDI times 100 a frame, 0 for no pitch).
`data` is null when they have none kept (no best yet, or a newer best whose ghost wasn't sent);
`404` only for an unknown song or part. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.ghost.show.json` | `boards.ghost.show.200.json` |
| 404 | `not_found` | `error.json` | `boards.ghost.show.not_found.json` |

#### `boards.ghost.update`

Keeps the ghost of their best take, replacing the one before. **Request:** the fields
`boards.ghost.show` answers (`templateVersion`, `scoringVersion`, `score`, `rate` (20),
`startSeconds`, `keyOffset`, `pitches`). Accepted only when `score` is their current best on that
part's board (`409 not_best` otherwise), at most 120 seconds (2,400 frames; longer is `422`). It goes
with the account, and with the score behind it. A guest keeps theirs on the device.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `boards.ghost.update.json` | `boards.ghost.update.200.json` |
| 404 | `not_found` | `error.json` | `boards.ghost.update.not_found.json` |
| 409 | `not_best` | `error.json` | `boards.ghost.update.not_best.json` |
| 422 | `validation_failed` | `error.json` | `boards.ghost.update.validation_failed.json` |
#### `admin.boards.flags.list`

Scores held for a look, newest first (up to 100): a perfect 100, a jump of 25 or more over the
singer's own best on the part, or 15 or more above the global board's best once it has 5 entries.
For 48 hours from `recordedAt` (`holdEndsAt`) the global board leaves it out for everyone but its
singer, unless it's cleared sooner; friends' boards show it. An entry 2 different people reported
(`reason: "reported"`, `reports` open) is held until an admin looks, however long. Each has a
short-lived `takeUrl` to the take behind it. Only those not yet looked at or taken off. Clearing one
(`admin.boards.scores.review`) dismisses its reports; taking it off
(`admin.boards.scores.delete`) upholds them. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.boards.flags.list.json` | `admin.boards.flags.list.200.json` |

#### `admin.boards.scores.review`

Looked at and fine: the score shows on the global board at once (audited). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `admin.boards.scores.review.not_found.json` |

#### `admin.boards.scores.delete`

Takes one score off the boards (audited). **Request:** `reason`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `admin.singingTests.flags.list`

Singing tests held for a look, newest first (up to 100), only those not yet looked at or taken off: `jump` (a total 25
or more over the singer's best counted total before), `flat` (three quarters or more of its notes heard with a steady
middle show under 1 cent of jitter, as a synth's would), `duplicate` (the same items as another kept test). Numbers
only: no recording is ever asked for. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.singingTests.flags.list.json` | `admin.singingTests.flags.list.200.json` |

#### `admin.singingTests.review`

Looked at and fine: its season shows on the global board at once (audited). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `admin.singingTests.review.not_found.json` |

#### `admin.singingTests.hide`

Takes one test off the boards (audited); it stays in its singer's history. **Request:** `reason`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `admin.singingTests.hide.not_found.json` |

#### `admin.boards.reset`

Removes all of a person's scores (audited). **Request:** `reason`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.boards.reset.json` | `admin.boards.reset.200.json` |

#### `friends.leaderboard`

The person and the people they follow who have joined leagues, ranked by this week's XP. Everyone
may see it, under-18s included. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `friends.leaderboard.json` | `friends.leaderboard.200.json` |
| 404 | `not_found` | `error.json` | `friends.leaderboard.not_found.json` |

### The template library (N3)

Templates people make, shared with everyone (`docs/templates-plan.md`, "The public library"),
behind the `template_library` flag: closed, `library.list` answers `404` and publishing `409
library_closed`. `libraryOptIn` stays what it was: a wish, never a publication (the app asks the
opted-in to publish when it opens).

- **Publishing** (`templates.publish`) needs 18 or over (`403 adult_required`), trust level 2
  (`403 trust_required`), a public profile (`409 profile_required`) and the **licensing
  declaration**: the song is the creator's own (`original`) or `public_domain` (with an optional
  `source`), and the arrangement and recordings are their own (`ownWork: true`). It's kept with
  the template (a version never changes), and each later version of a public template is saved
  with it again, kept with that version (`templates.save`'s `declaration`, `422` without it). Five publications a day at most (`429`).
- **Review:** a creator's first two public templates wait for review (`library.status: "held"`)
  unless they're level 3. Reports from enough people hold one too (the same rule as a shared
  page). Hillel approves, or hides it (`hidden`: out of the library and closed to everyone but its
  owner; projects already made from it keep their copy; the owner gets a `template_hidden`
  notice, which they can appeal). Banning is suspending the account, as now.
- **Public templates are free and unlimited:** they never count toward the free account's one
  private or unlisted template, and never go read-only after a downgrade.
- **Who may open it:** a listed public template, anyone (`templates.show` `grant: "public"`); held,
  as if unlisted (anyone with the link); hidden, its owner only.
- **Attribution:** a public template's `templates.show` has `library` (below), whose `creator`
  the app puts in exports' metadata and names, and on a project made from it.
- **Remix:** `templates.save`'s first save may name a `parentId`: a public template or an official
  song the person may open (`404` otherwise). The copy is the person's own, private, and links
  back (`parent`).
- **Reports:** `reports.create` takes `templateId` (copyright, offensive, other, as for a page).

A template's `library` (in `library.list` items, `templates.show` for a public one, and
`templates.mine` items): `{ "status": "listed" | "held" | "hidden", "creator": { "handle",
"name", "avatarUrl" }, "uses": 12, "rating": { "average": 4.5, "count": 8, "mine": 5 | null },
"featured": false, "publishedAt": "...", "parent": { "id", "title", "creator" } | null }`.
`uses` counts the different people who made a project from it (not its creator), recounted
nightly. `rating.average` is null until it has 3 ratings.

#### `library.list`

Public templates, listed only (never held or hidden), never anyone the caller is blocked with.
**Request:** `?q=` (title, description, credits), `difficulty` (`beginner`, `intermediate`,
`advanced`), `parts` (2, 3 or 4: it has a version for that many singers), `genre`, `key` (as the
template says it, like `G` or `Em`), `tempo` (`slow` under 80, `medium` 80 to 120, `fast` over
120), `low` and `high` (MIDI notes: one of its parts sits inside them, for "fits my voice"),
`creator` (a handle: their public templates, for the profile page), `sort` (`popular`, the
default, by `uses`; `newest`; `top`, by rating with few ratings counting less), `tab=featured`
(those Hillel featured, newest featured first; the app shows the official songs on the same
shelf), `cursor`. 24 a page. `404` while closed.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `library.list.json` | `library.list.200.json` |
| 404 | `not_found` | `error.json` | `library.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `library.list.validation_failed.json` |

#### `templates.publish`

Into the library. **Request:** `{ "song": "original" | "public_domain", "source": "Traditional,
from the Sacred Harp (1844)", "ownWork": true }` (`source` optional, up to 300). Publishing one
already public answers it as it is (its declaration updated).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.mine.item.json` | `templates.publish.200.json` |
| 403 | `adult_required` | `error.json` | `templates.publish.adult_required.json` |
| 403 | `trust_required` | `error.json` | `templates.publish.trust_required.json` |
| 404 | `not_found` | `error.json` | `templates.publish.not_found.json` |
| 409 | `library_closed` | `error.json` | `templates.publish.library_closed.json` |
| 409 | `profile_required` | `error.json` | `templates.publish.profile_required.json` |
| 422 | `validation_failed` | `error.json` | `templates.publish.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `templates.publish.rate_limited.json` |
| 422 | `imported_private` | `error.json` | `templates.publish.imported_private.json` |

#### `templates.unpublish`

Out of the library: it becomes `unlisted`, so its link keeps working (`templates.update` makes it
private). Its ratings and uses are kept for if it comes back. A hidden one stays hidden.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.mine.item.json` | `templates.unpublish.200.json` |
| 404 | `not_found` | `error.json` | `templates.unpublish.not_found.json` |

#### `templates.rate`

**Request:** `{ "stars": 1 to 5 }`. Only from someone who has made a project from it, signed in
with a verified email, and never its creator (`403 rating_not_allowed`). Rating again changes it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.rating.json` | `templates.rate.200.json` |
| 403 | `rating_not_allowed` | `error.json` | `templates.rate.rating_not_allowed.json` |
| 404 | `not_found` | `error.json` | `templates.rate.not_found.json` |
| 422 | `validation_failed` | `error.json` | `templates.rate.validation_failed.json` |

#### `templates.unrate`

Takes the caller's rating back (none to take answers the same). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.rating.json` | `templates.unrate.200.json` |
| 404 | `not_found` | `error.json` | `templates.unrate.not_found.json` |

#### `admin.library.held`

The review queue: templates waiting for review (a new creator's, or reported), oldest first, each
with its open reports' reasons and count, its declaration and its creator. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.library.held.json` | `admin.library.held.200.json` |

#### `admin.library.decide`

**Request:** `{ "decision": "approve" | "hide" | "show", "note": "..." }` (a note is needed to
hide: it's what the owner's notice says). `approve` lists a held one and answers its reports;
`hide` closes it (upholding its reports); `show` reverses a hide (an appeal won). Audited. Answers
the queue as `admin.library.held` does.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.library.held.json` | `admin.library.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.library.decide.not_found.json` |
| 409 | `not_held` | `error.json` | `admin.library.decide.not_held.json` |
| 422 | `validation_failed` | `error.json` | `admin.library.decide.validation_failed.json` |

#### `admin.library.feature`

On or off the Featured shelf. **Request:** `{ "featured": true }`. Only a listed one can be
featured (`409 not_listed`). Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `library.item.json` | `admin.library.feature.200.json` |
| 404 | `not_found` | `error.json` | `admin.library.feature.not_found.json` |
| 409 | `not_listed` | `error.json` | `admin.library.feature.not_listed.json` |

### Ideas: your tune, sung by real voices

`docs/your-tune-plan.md`, step 3 (Hillel's decision): a writer shares a tune as an **idea**, with
every part open (the melody too) and the suggested parts as its guides, on the **Ideas** shelf;
anyone may sing any part and add their voice to it; the writer hears about it in the bell and by
email. Free. Behind the `ideas` flag (it can open before the rest of the gallery): closed, the
reads answer `404` and the writes `409 ideas_closed`.

- **The tune is a template** the writer made (`templates.save`, private or unlisted is fine).
  While its idea is listed, anyone may open it (`templates.show` `grant: "idea"`). One idea per
  template: sharing it again answers the one there is.
- **The writer:** 18 or over (`403 adult_required`), a verified email (`403 email_unverified`),
  and the rights confirmation (`rightsConfirmed: true`, `422` otherwise: "This tune is mine, or
  traditional, and anyone may sing it and share what they make, credited to me"). Credited by
  name, and by handle when their profile is public. A writer's first two ideas wait for review
  (`status: "held"`) unless they're level 3.
- **A singer:** 18 or over, a verified email, never someone the writer is blocked with, and
  their own rights confirmation ("my part joins this tune, credited to me, under the rules for
  public songs' voices"). A voice is uploaded as a take is (a 16-bit mono WAV by presigned `PUT`,
  then `complete`), made into AAC, and heard by temporary URL (2 hours). Lined up as a take is:
  `offsetFrames` from the template's beat zero. Each singer keeps one voice per part: a new one
  replaces theirs. 20 an hour (`429`).
- **Complete** when every part of the idea's voicing has a ready voice: the writer is told once.
- **Telling the writer:** the bell at once (`idea_voice`, grouped per idea a day with `others`;
  `idea_complete` once), and email at most once a day per idea: "Sam sang the alto of your tune"
  (that day's new voices), and "Every part of your tune has a voice". `account.update`
  `ideaEmails: false` stops them (true by default), and each email's one-click unsubscribe does
  the same (`List-Unsubscribe`).
- **Reports** (`reports.create` `ideaId`): enough people (the shared-page rule) hold an idea for
  review. Hillel hides an idea (`idea_hidden` notice to its writer) or one voice
  (`idea_voice_hidden` to its singer), each appealable, or shows it again.
- **Gone** when the writer deletes it, its template, or their account (its voices go too); a
  singer's voice goes with their account, or when they or the writer delete it.

An idea: `{ "id": "<12 characters>", "title", "note", "writer": { "handle", "name", "avatarUrl"
}, "template": { "id", "version" }, "voicing": 4, "parts": [{ "key", "name", "range": { "low",
"high" }, "voices": 2 }], "voices": 3, "complete": false, "status": "listed" | "held" | "hidden",
"mine": false, "createdAt" }`. `parts` are the voicing's parts, melody first; `voices` on each is
how many ready voices it has. `ideas.show` adds `voiceList` and `song`: the tune itself, as
`templates.show` answers it (`grant: "idea"`, or `own` for its writer), so the idea's page is one
call.

A voice: `{ "id": "<uuid>", "partKey", "singer": { "handle", "name", "avatarUrl" }, "status":
"uploading" | "processing" | "ready" | "failed", "url": "..." | null, "sampleRate", "frames",
"offsetFrames", "framesPerPeak", "peaks", "mine": false, "createdAt" }`, its outline as a take's
(null until ready). Others see only ready ones; a singer also sees
their own on the way.

#### `ideas.list`

The Ideas shelf, newest first: `?tab=open` (the default: waiting for voices) or `complete`,
`needs=<partKey>` (those still without a voice on that part: "which songs need an alto?"), and
`cursor`. 24 a page. Listed ideas only, never anyone the caller is blocked with. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ideas.list.json` | `ideas.list.200.json` |
| 404 | `not_found` | `error.json` | `ideas.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `ideas.list.validation_failed.json` |

#### `ideas.mine`

The caller's own ideas, newest first, held and hidden ones too (with `status`), so the writer
can follow each one's voices. Answers while the flag is closed. **Request:** `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ideas.list.json` | `ideas.mine.200.json` |

#### `ideas.show`

One idea, with `voiceList`: its ready voices, newest first (and the caller's own on the way). A
held one opens for anyone with the link; a hidden one for its writer only. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ideas.show.json` | `ideas.show.200.json` |
| 404 | `not_found` | `error.json` | `ideas.show.not_found.json` |

#### `ideas.create`

Share a tune as an idea. **Request:** `{ "templateId": "<the writer's template>", "note": "...",
"voicing": 4, "rightsConfirmed": true }` (`note` up to 300, no links; `voicing` one the template
has, its largest by default). `201` when new, `200` with the one there is. Ten a day. A tune Hillel
hid in the library can't be shared (`404`), and one whose last idea was hidden or held by reports
waits for review again.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ideas.show.json` | `ideas.create.200.json` |
| 201 |  | `ideas.show.json` | `ideas.create.201.json` |
| 403 | `adult_required` | `error.json` | `ideas.create.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `ideas.create.email_unverified.json` |
| 404 | `not_found` | `error.json` | `ideas.create.not_found.json` |
| 409 | `ideas_closed` | `error.json` | `ideas.create.ideas_closed.json` |
| 422 | `validation_failed` | `error.json` | `ideas.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `ideas.create.rate_limited.json` |
| 422 | `imported_private` | `error.json` | `ideas.create.imported_private.json` |

#### `ideas.delete`

The idea and every voice on it go; its template stays the writer's. Deleting one already gone
answers `204`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `ideas.voices.create`

Add a voice. **Request:** `{ "id": "<uuid>", "partKey": "alto", "sampleRate": 48000, "frames":
480000, "offsetFrames": 0, "bytes": 960044, "sha256": "...", "rightsConfirmed": true }`. Answers
the voice (`data`) and where to `PUT` the WAV (`upload`, null when that id was already received),
as `templates.recordings.create` does. The idea must be listed (its writer may sing their own
while it's held).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `ideas.voice.upload.json` | `ideas.voices.create.201.json` |
| 403 | `adult_required` | `error.json` | `ideas.voices.create.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `ideas.voices.create.email_unverified.json` |
| 404 | `not_found` | `error.json` | `ideas.voices.create.not_found.json` |
| 409 | `ideas_closed` | `error.json` | `ideas.voices.create.ideas_closed.json` |
| 422 | `validation_failed` | `error.json` | `ideas.voices.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `ideas.voices.create.rate_limited.json` |

#### `ideas.voices.complete`

The WAV is up: it's checked and made into AAC (`processing`, then `ready` or `failed`, as a
take). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ideas.voice.json` | `ideas.voices.complete.200.json` |
| 404 | `not_found` | `error.json` | `ideas.voices.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `ideas.voices.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `ideas.voices.complete.upload_mismatch.json` |

#### `ideas.voices.delete`

By its singer, or the idea's writer. Gone already answers `204`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `admin.ideas.held`

Ideas waiting for review (a new writer's, or reported), oldest first, each with its open
reports' count and reasons. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.ideas.held.json` | `admin.ideas.held.200.json` |

#### `admin.ideas.decide`

**Request:** `{ "decision": "approve" | "hide" | "show", "note": "...", "voiceId": "<uuid>" }`
(`voiceId` to hide or show one voice instead of the idea; a note is needed to hide). Audited.
Answers the queue.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.ideas.held.json` | `admin.ideas.decide.200.json` |
| 404 | `not_found` | `error.json` | `admin.ideas.decide.not_found.json` |
| 409 | `not_held` | `error.json` | `admin.ideas.decide.not_held.json` |
| 422 | `validation_failed` | `error.json` | `admin.ideas.decide.validation_failed.json` |

### The coach directory (N4)

Finding a coach without their link (`docs/coaching-marketplace-plan.md`, F7), behind the
`coach_directory` flag: closed, `coaches.list` and `/coaches` answer `404`, and coaches are reached
by their own link as before. Only approved coaches who can take payment are listed, never one
suspended or blocked with the caller.

A coach in the directory: `{ "handle", "name", "avatarUrl", "bio" (up to 200 characters, cut at a
word), "voiceTypes", "styles", "languages", "timezone", "rating": { "average", "count" }, "newCoach",
"from": { "cents", "currency" } | null (their lowest price on sale), "turnaroundDays": 3 | null (their
fastest review), "nextLessonAt": "..." | null (their soonest free lesson time in the next 14 days),
"featured": false }`. Prices, turnaround and the next lesson are worked out hourly; `rating` and
`newCoach` are as on `coaches.show`.

#### `coaches.list`

**Request:** `?voiceType=alto`, `style=gospel`, `language=en`, `maxPrice=3000` with `currency=usd`
(their lowest price in that currency, at most that), `turnaround=7` (a review within that many
days), `lessons=1` (a free lesson time in the next 14 days), `rating=4` (an average of at least
that), `song=<template id>` (for suggestions: styles that match the song's genres come first),
`sort` (`suggested`, the default: featured, then matching the voice type and the song, then by
rating; `rating`; `price`, lowest first; `soonest`, by next lesson), `tab=featured` (Hillel's
choice only), and `cursor` (the page, as `meta.nextCursor` gives it). 24 a page. `meta` also has
`styles` and `languages`: those in use, for the filters.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coaches.list.json` | `coaches.list.200.json` |
| 404 | `not_found` | `error.json` | `coaches.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `coaches.list.validation_failed.json` |

#### `admin.coaches.feature`

On or off the Featured coaches. **Request:** `{ "featured": true }`. Only an approved coach
(`404` otherwise). Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `coaches.directory.item.json` | `admin.coaches.feature.200.json` |
| 404 | `not_found` | `error.json` | `admin.coaches.feature.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.coaches.feature.validation_failed.json` |

The public page **`/coaches`** (`public.coaches`: `$coaches`, the first page, and `$meta`) is the
frontend's view, on the public host; until it exists the page answers `404`.

### Open parts (N5)

Finishing someone's harmony (`docs/more-features-plan.md`, 5), behind the `open_parts` flag (and,
for the shelf, the gallery's): closed, `harmonies.open` answers `409 open_parts_closed` and the
reads `404`.

- **Opening parts** (`harmonies.open`): the owner leaves some of a public harmony's parts open
  (public as for guide voices: featured or in the gallery, live, every friend's yes, the owner 18
  or over; `409 not_public` otherwise), on one of our songs or a template that's public (`409
  not_official`), at least one part still sung (`422`). The other parts' takes in its shared mix
  are copied as its **stems**, kept with the harmony and gone with it (`409 stems_missing` for a
  harmony shared before its mix's takes were kept). `{ "parts": [] }` closes them; the stems go.
- **Filling one** (`harmonies.stems`, then `harmonies.create`): the singer hears the stems while
  they sing the open part in their own project from the same song, at the original key and tempo,
  then shares their mix as usual with `parentId` (the original) and `fillPart` (the part they
  sang). It's refused (`409 fill_mismatch`) when the part isn't open, the song, key or tempo
  differ, or they're blocked with its owner. A fill is the singer's own harmony, private by
  default, under the gallery's rules; it credits the original's singers (`parent`).
- **The owner is told** in the bell (`fill`, once per singer) when a fill becomes public, and can
  feature one (`harmonies.update` `featuredFillId`, a public fill of theirs, or null).
- **On harmonies.show:** `openParts` (`[{ "key", "name" }]`, empty when none), `openPartsGuide`
  (whether the open part plays its guide in the published mix: the app's choice when it mixed),
  `parent` (`{ "id", "title", "owner", "part" }` on a fill, else null), `featuredFill` (`{ "id",
  "title", "owner" }` or null). Gallery items carry `openParts` too, and `explore.list?tab=open`
  is the **Open parts** shelf.

#### `harmonies.open`

**Request:** `{ "parts": ["tenor"], "guide": true }` (part keys of the song's parts sung in it;
`guide`: whether the open parts play their guide in its mix, kept for the page). Answers the
harmony. Copying the stems takes a moment: `harmonies.stems` answers `409 stems_not_ready` until
it's done. Twenty an hour per account (`429 rate_limited`); one copy of a harmony's stems is made at a time.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.show.json` | `harmonies.open.200.json` |
| 404 | `not_found` | `error.json` | `harmonies.open.not_found.json` |
| 409 | `not_official` | `error.json` | `harmonies.open.not_official.json` |
| 409 | `not_public` | `error.json` | `harmonies.open.not_public.json` |
| 409 | `open_parts_closed` | `error.json` | `harmonies.open.open_parts_closed.json` |
| 409 | `stems_missing` | `error.json` | `harmonies.open.stems_missing.json` |
| 422 | `validation_failed` | `error.json` | `harmonies.open.validation_failed.json` |

#### `harmonies.stems`

What a filler sings with: the song (`template`: `{ "id", "version" }`), the original's `bpm`, its
open parts, and each stem (`{ "partKey", "singer": { "handle", "name", "avatarUrl" }, "url" (2
hours), "sampleRate", "frames", "offsetFrames", "trimStartFrames", "trimEndFrames", "volume",
"pan" }`, placed as the original's parts were). Signed in, 18 or over, a verified email, and not
blocked with its owner. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `harmonies.stems.json` | `harmonies.stems.200.json` |
| 403 | `adult_required` | `error.json` | `harmonies.stems.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `harmonies.stems.email_unverified.json` |
| 404 | `not_found` | `error.json` | `harmonies.stems.not_found.json` |
| 409 | `stems_not_ready` | `error.json` | `harmonies.stems.stems_not_ready.json` |

#### `harmonies.fills.list`

A harmony's public fills, the featured one first, then newest, as gallery items. Cursor-paginated
(24). `404` while closed. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `explore.list.json` | `harmonies.fills.list.200.json` |
| 404 | `not_found` | `error.json` | `harmonies.fills.list.not_found.json` |

### The virtual choir (N6)

Each of our songs has a choir (`docs/more-features-plan.md`, 6), behind the `virtual_choir` flag
(closed: reads `404`, `choirs.join` `409 choir_closed`). Anyone 18 or over with a verified email
adds their part; the server mixes the choir (the one place it mixes audio, logged in
decisions.md): at most hourly when its voices changed, up to 60 voices a part (the newest), each
levelled, spread across the stereo field by part, with the same hall as "Make it sound good".

- **Joining** sends a ready take of the caller's own from a project of that song at its original
  key and tempo (`409 key_or_tempo`), on the part they name, with the app's pitch score (0 to
  100; under 60 is `422 score`: the app's "Almost! Practise phrase 3 and try again") and their
  rights confirmation. A take with a stored report (its scores, kept under its id) is judged by
  that: its `pitchPercent` must be within 1 of the score sent, and a clipped or bleeding take is a
  `422` on `takeId`. Their part is copied into the choir (never shown on its own); joining again
  replaces it. `credit`: `handle` (their profile name, with their handle when it's public) or
  `anonymous` ("A singer").
- **Leaving** takes their voice out; the next mix drops it.
- **Reports** (`reports.create` `choirVoiceId`: a voice's id from `choirs.voices.list`) by the
  shared-page rule hold a voice out of the mix and the list until Hillel looks
  (`admin.choirs.voices.held`): he puts it back (`approve`), or takes it out for good (`remove`,
  with a `choir_voice_removed` notice the singer can appeal). A singer can always leave, held or
  taken out, and their recording goes. What they trimmed off their take stays out of the mix.
- The caller's own voice (`mine`) comes with its URL (2 hours) and placement, so **Hear my voice
  louder** plays it over the mix in the app.

#### `choirs.show`

The choir of one of our songs (`{song}` is its id): `{ "song": { "id", "title", "version" },
"bpm", "key", "mixUrl" | null, "mixedAt" | null, "voices": 214, "minScore": 60,
"maxVoicesPerPart": 60, "parts": [{ "key", "name", "voices" }], "mine": { "id", "partKey", "status": "processing" | "ready" | "failed", "inMix": true,
"credit", "url", "sampleRate", "frames", "offsetFrames" } | null }`. `inMix`: the current mix has
their voice ("You're one of 58 altos"). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `choirs.show.json` | `choirs.show.200.json` |
| 404 | `not_found` | `error.json` | `choirs.show.not_found.json` |

#### `choirs.voices.list`

Who sings in it, newest first, ready and not taken out: `{ "id", "partKey", "singer": { "handle",
"name", "avatarUrl" }, "createdAt" }` (an anonymous voice is "A singer", with no handle or avatar).
`?part=alto` narrows it. Cursor-paginated (50). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `choirs.voices.list.json` | `choirs.voices.list.200.json` |
| 404 | `not_found` | `error.json` | `choirs.voices.list.not_found.json` |

#### `choirs.join`

**Request:** `{ "takeId": "<uuid>", "partKey": "alto", "score": 82, "credit": "handle",
"rightsConfirmed": true }`. Answers the choir (`choirs.show`), with `mine` processing.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `choirs.show.json` | `choirs.join.201.json` |
| 403 | `adult_required` | `error.json` | `choirs.join.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `choirs.join.email_unverified.json` |
| 404 | `not_found` | `error.json` | `choirs.join.not_found.json` |
| 409 | `choir_closed` | `error.json` | `choirs.join.choir_closed.json` |
| 409 | `key_or_tempo` | `error.json` | `choirs.join.key_or_tempo.json` |
| 422 | `validation_failed` | `error.json` | `choirs.join.validation_failed.json` |

#### `choirs.leave`

Their voice out, whatever it is now (held, taken out, the choirs closed or the song gone), and its
recording deleted; none to take answers the same. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |

#### `admin.choirs.voices.held`

Voices held by reports, oldest first, for Hillel to hear: `{ "id", "partKey", "singer": { "handle",
"name", "avatarUrl", "id" }, "song": { "id", "title" }, "url" (2 hours), "heldAt", "reports": {
"count", "reasons" } }`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.choirs.voices.held.json` | `admin.choirs.voices.held.200.json` |

#### `admin.choirs.voices.approve`

A held voice back in the choir, its reports answered. Audited. Answers the queue. **Request:**
none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.choirs.voices.held.json` | `admin.choirs.voices.approve.200.json` |
| 404 | `not_found` | `error.json` | `admin.choirs.voices.approve.not_found.json` |

#### `admin.choirs.voices.remove`

**Request:** `{ "note": "..." }` (the statement of reasons). Out of the choir (the next mix drops
it), and the singer told (`choir_voice_removed`, which they can appeal: a reversal brings it back).
Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 404 | `not_found` | `error.json` | `admin.choirs.voices.remove.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.choirs.voices.remove.validation_failed.json` |

### Song requests (N7)

What people want to sing next (`docs/more-features-plan.md`, 8), behind the `song_requests` flag
(closed: reads `404`, writes `409 requests_closed`). From our own records only.

A request: `{ "id", "title", "writer" | null, "why" | null (the first asker's reason), "votes",
"voted", "mine" (the caller asked for it), "status": "requested" | "checking" | "arranging" |
"ready" | "cant", "template": { "id", "title" } | null (the song, once it's ready to learn),
"createdAt" }`. Asking counts as your
vote. When one becomes `ready`, everyone who asked or voted is told in the bell (`request_ready`,
with `request: { "id", "title" }`); never by email.

- **Text:** the title (1 to 120), who wrote it (up to 120) and why (up to 300) are plain text, no
  links (`422`); words the filter holds keep it out of the list until Hillel looks.
- **Limits and reports** as for comments: a verified email, a few an hour (`429`), and
  `reports.create` takes `requestId`.

#### `requests.list`

**Request:** `?q=` (titles like it: the app shows these first so people vote instead of asking
again), `status`, `sort` (`wanted`, the default, by votes; `newest`), `cursor`. 50 a page.
Hidden, held and merged ones never show.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `requests.list.json` | `requests.list.200.json` |
| 404 | `not_found` | `error.json` | `requests.list.not_found.json` |
| 422 | `validation_failed` | `error.json` | `requests.list.validation_failed.json` |

#### `requests.create`

**Request:** `{ "title": "Danny Boy", "writer": "Traditional", "why": "Our choir sings it at
Christmas" }`. The same title already asked for (ignoring case, spaces and punctuation) is voted
for instead, and answered as it is (`200`); a new one is `201`. Limited (`song-requests`, 10 a day).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `requests.show.json` | `requests.create.200.json` |
| 201 |  | `requests.show.json` | `requests.create.201.json` |
| 403 | `email_unverified` | `error.json` | `requests.create.email_unverified.json` |
| 409 | `requests_closed` | `error.json` | `requests.create.requests_closed.json` |
| 422 | `validation_failed` | `error.json` | `requests.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `requests.create.rate_limited.json` |

#### `requests.vote`

One vote an account (again answers the same). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `requests.show.json` | `requests.vote.200.json` |
| 403 | `email_unverified` | `error.json` | `requests.vote.email_unverified.json` |
| 404 | `not_found` | `error.json` | `requests.vote.not_found.json` |

#### `requests.unvote`

Whoever asked for the song stays counted (it answers as it was). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `requests.show.json` | `requests.unvote.200.json` |
| 404 | `not_found` | `error.json` | `requests.unvote.not_found.json` |

#### `admin.requests.list`

Every request, held first, then by votes, with `held`, `hidden`, `mergedInto` and its open reports'
count. **Request:** `?cursor=`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.requests.list.json` | `admin.requests.list.200.json` |

#### `admin.requests.update`

**Request:** any of `{ "status": "ready", "templateId": "danny-boy", "mergeInto": "<id>",
"hidden": true, "approve": true, "email": true }`. `ready` needs one of our songs (`templateId`, `422`
otherwise) and tells everyone who asked or voted, once; with `email`, whoever asked also gets "Your song is ready" by
email, once ever (the `request_emails` switch; an item's `email` says whether it can be sent). Merging moves its votes to the other
request (one each) and hides it. `approve` lets a held one show. Audited. Answers the request as
`admin.requests.list` shows it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.requests.item.json` | `admin.requests.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.requests.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.requests.update.validation_failed.json` |

#### `admin.requests.email`

"Your song is ready" as it would be sent, in the asker's language, with a placeholder for their name. **Request:**
`?templateId=danny-boy`, the song it became.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.requests.email.json` | `admin.requests.email.200.json` |
| 404 | `not_found` | `error.json` | `admin.requests.email.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.requests.email.validation_failed.json` |

### The mudeo email (L)

Hillel's one email to mudeo's users (`docs/mudeo-transition-plan.md`), sent through the app 50
at a time, one email each, from its own one-off sending domain (hillel@mudeo.stackapella.com,
`MAIL_MUDEO_FROM`; replies to contact@stackapella.com), with a secret early-access link and a one-click unsubscribe.

- **The link** is `/early/<code>` (a 40-character random code), served by the app with `noindex`
  and no referrer. Its code on `auth.register` (or the Google and Apple forms) as `early` lets
  someone make an account while `pause_signups` is on, as a beta invite does, without making them
  a beta singer. Each account made with an open code is marked with its link ("from mudeo"), paused
  or not. It holds: a cap on accounts (500 to start), five sign-ups a day from one IP address, a
  pause, and replacing the code (the old one then answers `closed`). Shield mode's check still
  applies. When it isn't open at the moment of sign-up, the answer is the usual `423 paused`.
- **The list** comes from mudeo's database as CSV (header `id,name,email,created_at,updated_at`).
  On import the addresses are lower-cased and trimmed, and the import skips: invalid ones,
  duplicates, test and placeholder domains (Apple's relay stays), suppressed addresses, addresses
  that already have a Stackapella account, and addresses already on the list. Batches go most
  recently active first. Opt-outs and bounces join the suppression list. The list is deleted 90
  days after its last batch, except the opt-outs. Every change is in the audit log.
- **The daily cap:** `sentToday` counts today's batches. `dailyCap` (and `limit`) is 200 to start,
  editable. The screen warns from `warnAt` (80% of it), and sending refuses past it. A batch's
  `bounceRate` above 0.05 means stop for the day.
- **The email** is personal ("Hi <first name>,", or "Hi,"), in plain text and simple HTML, with
  no images or tracking, and the words in `lang/en/mudeo.php`. Its footer and its
  `List-Unsubscribe` and `List-Unsubscribe-Post` headers carry a signed `/unsubscribe/<id>` link.
  GET shows one button, and POST (the button, or the mail provider's one click) suppresses the
  address. A permanent bounce Cloudflare reports when sending marks the contact `bounced`.
  Sending (and the test) refuses until the sending domain is onboarded (`409 news_not_set_up`,
  `newsReady`; set by `MAIL_MUDEO_READY` once a test passes SPF, DKIM and DMARC) and the footer's
  postal address (`409 postal_address_missing`) is set.
- **The copy fallback:** `admin.mudeo.next` and `admin.mudeo.batches.create` still hand out the
  next 50 to paste, and mark them sent by hand (counted toward the same cap).

#### `earlyAccess.show`

Whether the link lets people in now: `open`, `paused`, `full` or `closed`. An unknown or replaced
code is `closed`, so codes can't be told apart. Limited (`invite-links`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `earlyAccess.show.json` | `earlyAccess.show.200.json` |

#### `admin.earlyAccess.show`

The link to paste into the email (made the first time it's asked for), its cap, how many joined,
and the replaced ones. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.earlyAccess.show.200.json` |

#### `admin.earlyAccess.update`

**Request:** `{ "cap": 500, "paused": true }`, either or both (`cap` 1 to 100000).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.earlyAccess.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.earlyAccess.update.validation_failed.json` |

#### `admin.earlyAccess.replace`

A new code at once, keeping the cap and a pause. The old one answers `closed`, and its count
moves to `earlier`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.earlyAccess.replace.200.json` |

#### `admin.preview.show`

Hillel's **preview link** (`/preview/<code>`): it opens the app before launch without an account,
for anyone it's shared with (`auth.config`'s `comingSoon` says the app is in this mode). It gives
the **beta pass**, a signed cookie that opens the app at `/`
while coming soon is on. Joining by an open beta invite or the early-access link gives the same
pass, and so does any API call while signed in. A session cookie alone no longer opens it, nor do
`/beta` or a made-up token. A preview code never lets a sign-up through paused sign-ups. The same
shape as `admin.earlyAccess.*`: `joined` counts the passes given, and `cap` is 100000.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.preview.show.200.json` |

#### `admin.preview.update`

**Request:** `{ "paused": true }` (or `cap`). A paused or replaced code shows "coming soon".

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.preview.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.preview.update.validation_failed.json` |

#### `admin.preview.replace`

A new code at once; the old one stops opening the app (passes already given stay). **Request:**
none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.preview.replace.200.json` |

#### `inviteLink.show`

Hillel's **shared invite link** (`/invite/<code>` on the app's host; docs/decisions.md,
"invites"): one link he hands to anyone, untracked. Opening an open one gives the **beta pass**
(the app page, as `/early/` does), and a sign-up carrying its code (`auth.register`'s `early`, and
the same for Google and Apple) goes through paused sign-ups, with the 13 and over check as
always. It never marks anyone as from mudeo. Whether it lets people in now: `open`, `paused` or
`closed` (an unknown or replaced code is `closed`: the app says "this link has ended"). Limited
(`invite-links`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `earlyAccess.show.json` | `inviteLink.show.200.json` |

#### `admin.invite.show`

The shared invite link (made the first time it's asked for), with the same shape as
`admin.earlyAccess.*` (`cap` 100000; `joined` is only a count). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.invite.show.200.json` |

#### `admin.invite.update`

**Request:** `{ "paused": true }`. A paused code lets nobody in until it's unpaused.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.invite.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.invite.update.validation_failed.json` |

#### `admin.invite.replace`

A new code at once; the old one ends (`closed`). Audited. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.earlyAccess.json` | `admin.invite.replace.200.json` |

#### `admin.mudeo.show`

The list's counts, today's sends against the limit, the last batch, and how many joined through
the link. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.json` | `admin.mudeo.show.200.json` |

#### `admin.mudeo.update`

**Request:** `{ "dailyCap": 200 }` (1 to 2000).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.json` | `admin.mudeo.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.mudeo.update.validation_failed.json` |

#### `admin.mudeo.import`

**Request:** `multipart/form-data` with `file` (CSV, at most 20 MB). Importing again adds only new
addresses.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.import.json` | `admin.mudeo.import.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.mudeo.import.validation_failed.json` |

#### `admin.mudeo.send`

Send the next batch: up to 50, the most recently active first, held for this batch at once and
sent one by one by a queued job. The answer is the counts with `lastBatch.status` `sending`:
poll `admin.mudeo.show` until it's `sent` (or `failed`, with `error`). Anyone it couldn't reach
waits for a later batch. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `admin.mudeo.json` | `admin.mudeo.send.202.json` |
| 409 | `batch_sending` | `error.json` | `admin.mudeo.send.batch_sending.json` |
| 409 | `daily_limit` | `error.json` | `admin.mudeo.send.daily_limit.json` |
| 409 | `news_not_set_up` | `error.json` | `admin.mudeo.send.news_not_set_up.json` |
| 409 | `nothing_to_send` | `error.json` | `admin.mudeo.send.nothing_to_send.json` |
| 409 | `postal_address_missing` | `error.json` | `admin.mudeo.send.postal_address_missing.json` |

#### `admin.mudeo.test`

Send a test to me: the email as a person gets it, to the signed-in admin's address. Its
unsubscribe link only says it's a test. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `admin.mudeo.test.json` | `admin.mudeo.test.202.json` |
| 409 | `news_not_set_up` | `error.json` | `admin.mudeo.test.news_not_set_up.json` |
| 409 | `postal_address_missing` | `error.json` | `admin.mudeo.test.postal_address_missing.json` |

#### `admin.mudeo.next`

The next batch (up to 50, the most recently active first) as `ids`, `emails` and one
comma-separated `line` to paste into Bcc. `fits` is false when sending it would pass today's
limit, and `remaining` is how many still wait. With nothing left, the lists are empty. **Request:**
none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.next.json` | `admin.mudeo.next.200.json` |

#### `admin.mudeo.batches.create`

These were sent. **Request:** `{ "ids": ["<id>", ...] }` (1 to 50, from `admin.mudeo.next`).
Answers the counts. `409 daily_limit` (with `sentToday` and `limit`) when they'd pass today's
limit. `422` when one isn't on the list or was already sent, opted out or bounced.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.mudeo.json` | `admin.mudeo.batches.create.201.json` |
| 409 | `daily_limit` | `error.json` | `admin.mudeo.batches.create.daily_limit.json` |
| 422 | `validation_failed` | `error.json` | `admin.mudeo.batches.create.validation_failed.json` |

#### `admin.mudeo.batches.undo`

The last batch marked by hand didn't go: its addresses wait again. One the app sent can't be
undone (`409 sent_by_app`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.json` | `admin.mudeo.batches.undo.200.json` |
| 404 | `not_found` | `error.json` | `admin.mudeo.batches.undo.not_found.json` |
| 409 | `sent_by_app` | `error.json` | `admin.mudeo.batches.undo.sent_by_app.json` |

#### `admin.mudeo.mark`

**Request:** `{ "emails": ["..."], "as": "opted_out" | "bounced" }` (1 to 500). They leave the
list and join the suppression list. `notFound` lists the addresses that weren't on it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.mark.json` | `admin.mudeo.mark.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.mudeo.mark.validation_failed.json` |

#### `admin.mudeo.contacts`

Up to 20 addresses containing `?q=` (2 to 255 characters), with their status. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.mudeo.contacts.json` | `admin.mudeo.contacts.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.mudeo.contacts.validation_failed.json` |

### Counts, the network panel and What's next (L)

Counted from our own records, never analytics. A **finished** song is a project from a template
whose parts (two or more) each have a ready take its owner sang. **Singers active in a week** are
signed-in people who recorded, practised (a score saved) or had a lesson in the last 7 days.

- **`admin.overview`** (M1) now has `harmonies.finished` and `harmonies.secondSongs` (no longer
  null), and `growth`: `signUps`, `upgrades` (Plus subscriptions started) and `activeSingers`, each
  over the last 7 days.
- **`harmonies.update`** takes `inGallery` (true or false): "show it in the gallery when it opens".
  Nothing is public until N1 opens; the network panel counts the opt-ins. A harmony's `inGallery`
  says which.

#### `templates.finishers`

What's next's numbers for an official song, counted nightly from our own records (no analytics):
`finishers` (null under 20, so a handful never shows) and `alsoLearned` (the songs its finishers
finished most besides, up to 3, each shared by at least 5 of them, so it never tells what one or
two people did).
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.finishers.json` | `templates.finishers.200.json` |
| 404 | `not_found` | `error.json` | `templates.finishers.not_found.json` |

#### `templates.flightVoices`

A library song's real voices in keys other than its own, for Fly the Song only (docs/fly-easy-plan.md): one for each part and key,
for the song's notes as they are now. Its voice in its own key is the catalogue's. For whoever `templates.show` gives the
song's voices to; a song that isn't in the library is `404 not_found` for everyone but admins and editors. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `templates.flightVoices.json` | `templates.flightVoices.200.json` |
| 403 | `account_required` | `error.json` | `templates.flightVoices.account_required.json` |
| 404 | `not_found` | `error.json` | `templates.flightVoices.not_found.json` |
| 451 | `not_available_here` | `error.json` | `templates.flightVoices.not_available_here.json` |

#### `sets.create`

A director's set link (the `set_links` switch): a list of songs, each whole or one part, behind a short link that the
public site's handout prints. Nothing about the choir is kept: only the code, the items and when it was made (no name,
no title, no account, no address). Anyone may make one, signed in or not; no session or cookie is needed, and the public
site posts it cross-host as JSON (CORS allows its origin, without credentials). Limited to 10 an hour per network. A set
nobody opens for a year may be pruned.
**Request:** `{ "items": [ { "song": "<template slug>", "part": "<part key>" | null } ], "locale": "en" | "es", "ref": "<a-z0-9- up to 40>" | null }`: 1 to
20 items, no song and part twice. Each song must be one a set may hold where the requester is: official, open (live,
reviewed, public domain) and not withheld there, the same list the site's picker offers; a part must be one of the
song's current parts. `locale` (default `en`) only picks the language of the URLs that come back and is never stored.
The same items in the same order give back the same code. A new set is counted (`set_made`, a server count, with no song),
with `ref` (the picker's page's own `?ref=`, as `part-page-set` from a part page's set line) as its source when it's one
of ours (`counts.sources`), grouped as any other source otherwise; `ref` is never stored with the set.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `sets.set.json` | `sets.create.201.json` |
| 404 | `not_found` | `error.json` | `sets.create.not_found.json` |
| 422 | `validation_failed` | `error.json` | `sets.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `sets.create.rate_limited.json` |

#### `sets.show`

A set by its code, in the director's order, with each song's and part's page on the public site in `?locale=` (`en`
or `es`). An item withheld where the viewer is, or no longer open, is left out and counted in `missing`. Each set found
is counted (`set_opened`), except with `?for=group` (Start a group's sheet reading the set it starts with; open to a
guest). The handout's links carry `?ref=handout` (a counts source). An unknown code, or the switch off, is a 404.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `sets.set.json` | `sets.show.200.json` |
| 404 | `not_found` | `error.json` | `sets.show.not_found.json` |

#### `counts.create`

Anonymous usage counts (Hillel's "all in the app itself"): how often each kind of thing happens, as
one number per day, kind, guest or account, and country (from Cloudflare). Nothing else is kept: no
account, address, browser or cookie, and the request starts no session, so the app can send it by
`navigator.sendBeacon`. Send it only while `auth.config`'s `usageCounts` is true. **Request:**
`{ "events": [{ "kind": "lesson_done", "n": 2 }], "signedIn": true }`. `kind` is one of `app_open`,
`lesson_start`, `lesson_done`, `unit_done`, `song_created`, `take_recorded`, `share_created`,
`harmonise_used`, `export_done`, `result_shared` (a lesson's result card shared), `leaderboard_viewed`,
`challenge_accepted`, `app_day`, `app_week` and `app_month` (each device once a UTC day, ISO week
and month, at its first open in it, from the date it last sent one, kept on the device), `sign_up` (counted
by the server itself for every new account: the app doesn't send it), and the usage page's own (config/counts.php `kinds`: the skins, Plus extras, Hum a tune, the studio, onboarding's asks and melody first, and the app's health where Sentry can't see it: `boot_failed` the "didn't start" screen shown, `boot_reset` its Reset tapped, `sw_cache_broken` a cached file the service worker found broken, `render_fallback` a song's render that fell back to the voices), `ai_heard` and `choir_teaser` ("AI voices"), and `<prefix>:<id>` for a course or lesson: `pl_s:` and `pl_d:` with a Plus course's `id` (web/course/plus/courses.json), `fl_s:` and `fl_d:` with a free lesson's `id` (web/course/course.json), `fs_r:<lessonId>.<step>` when a free lesson's step is reached (step from 0, in the lesson's own order or its experiment variant's; once per step each time the lesson is run), the same for every other course's lessons (a Plus or song course's) as `cl_s:<lessonId>` (started), `cl_d:<lessonId>` (finished) and `cs_r:<lessonId>.<step>` (lesson ids are unique across courses), `ft:<feature>` a feature's first use on the device (config/counts.php `features`), `br:<n>` how many of those features the device has tried (0 to 11, once a day beside `app_day`), `sh:<surface>.<method>` a share (a surface from config/counts.php `share_surfaces`, or a free tool's `tool-<slug>`; a method from `share_methods`), `tool_open:<slug>`, `tool_result:<slug>` and `tool_try:<slug>` a free tool first used on its page (the mic started, a note played), its result reached, and its way into the app tapped, and `try_shown:<feature>` and `try_tap:<feature>` the "try next" line, counted only for a real id (others are dropped); a kind is at most 64 characters; `n` is 1 to 20 (more counts as
20); at most 20 events a request, 120 requests a minute from one connection (past it, the same `204`
and nothing is counted: every sender is a beacon, and a browser logs a beacon's `429` as a console error).
A request carrying the `sa_staff` cookie (an admin's device: set when an admin passes the second
factor, value `1`, no ID) is answered 204 and counts nothing, experiment arms included. So is one
whose user agent names a well-known crawler (config/counts.php `crawlers`); the agent isn't kept.

**The onboarding funnel** (docs/onboarding-review.md, section 4): each a device's first, counted once
per device by the app, the landing's Start by the site: `f_site_start`, `f_arrive` or
`f_arrive_start` (one or the other, never both: arrivals are their sum), `f_mic`, `f_note`,
`f_note_skip`, `f_lesson1`, `f_chord`, `f_lesson2`, `f_lesson3`, `f_unit1`, `f_goal`, `f_install`,
`f_name`, `f_account`, `f_share`, `f_remind`, `f_take`, `f_harmony`, `f_day2`, `f_week1`,
`f_goal_met`, `f_day7` (back on day 7), `f_plus` (Plus started on this device), `f_day14` (back on
any of days 14 to 20) and `f_course_lesson` (a first lesson finished with a star in any course, the
free one included); and each ask (`install`, `account`, `name`, `share`, `goal`, `remind`) as
`ask_<name>_shown` (first time only) and `ask_<name>_yes`. With them the request may carry the
device's experiment arm (each funnel kind counts once a request, whatever `n` says), `"variant": "onb1-b"` (`auth.config`'s `experiment` id, a dash, the arm):
`{ "events": [{ "kind": "f_lesson1" }], "signedIn": false, "variant": "onb1-b" }`. The server keeps
it only on funnel and ask kinds and only when it names a configured experiment's arm (anything else
is counted with no variant), and a row with a variant keeps no country. An unknown kind is dropped
on its own: the rest of the batch still counts.

**Experiments** (the registry, `auth.config`'s `experiments`): the request may carry `"variants":
["short1-b"]`, at most four, the arms of the experiments this device has been drawn into and seen
(`<id>-<arm>`; onb1 keeps `variant`). Each funnel kind in the batch also counts once for each arm
the registry knows, as a daily total per arm and audience (no country), apart from the everyday
totals. When the app draws an arm it sends `{ "kind": "exp_enrol" }` with that arm in `variants`,
once: an arm's denominator. `admin.funnel.show?experiment=<id>` reads those counts for any
experiment but onb1, with `exp_enrol` as its first step and arrivals.

**Where they came from** (Admin > Growth's sources): the request may also carry `"source"`, the
device's stored `?ref=` tag as it is (at most 60 characters). The server never keeps it as sent: it
keeps a campaign's tag as written when it's on our list (config/counts.php `sources`), a free tool's
(`tool-<slug>`, config/tools.php `slugs`) and an embedded tool's (`embed-<the embedding site's host>`)
as written, `harmony` for
a shared harmony's (`h-*`), `coach` for a coach's link (`c-*`), `profile` for a singer's public
profile (`p-*`), `other` for any other tag, and none without one, and only on funnel kinds and `site_visit` (the landing's own script, once a page
load); a row with a source keeps no country. Every public page's footer script sends one of
`sv_home`, `sv_courses`, `sv_course`, `sv_lesson`, `sv_tools`, `sv_songs`, `sv_part`, `sv_guides`, `sv_ai`, `sv_pricing`,
`sv_directors` or `sv_other`
once a page load (its section only, no source: App\Support\Site\SiteVisit), never on the app's host. A song part page sends `part_play` once a page load, at its player's
first play (no song, part or path).
The app's Plus page sends `plus_page_shown:<from>` each time someone not on Plus opens it (since 2026-12-07): `from` is one
of `billing.checkout`'s moments, or `other`. In the installed app, `checkout_open:blocked` is Stripe's window not opening,
and `checkout_open:link` the page's own link to it tapped. The server counts `checkout_failed:<plus|choir_25|choir_60|school_class>`
itself, when Stripe refuses or can't be reached as a Checkout (or an invoice) is made.
`plus_started` is counted by the server itself when a
subscription starts (any store): the app doesn't send it.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 422 | `validation_failed` | `error.json` | `counts.create.validation_failed.json` |

#### `live.beat`

The app's and the public pages' heartbeat for Admin > Live (docs/realtime-dashboard-plan.md): every 30 seconds while
visible, and on each screen change with `view: true`. No ID, no session and no cookie of its own, no CSRF token: as
`counts.create`, it's always a quiet 204, a crawler's or a malformed beat (an unknown area, a bad page name) counts nothing,
and past its limit nothing is counted. Staff devices are counted apart (`admin.live.show?admins=1`); admin and the
styleguide never beat. **Request:** `{ "area": "courses|studio|app|site|tools", "page": "lesson", "view": true }`
(`page`: the app's router name, or the public page's own name; `view` optional).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

#### `admin.funnel.show`

Admin > Funnel. **Request:** `?experiment=onb1`, or none: every device over `?days=7`, `30` (the
default) or `90`, as one arm `"all"` (then `split` is null, `enough` false, and every `difference`
null). `experiments` is every configured one, newest first, with when it started, when enrolment
stopped (`enrolUntil`: its `end` day, once passed; counts never stop it, so a flood can't end a test,
and `enough` says when to set the end) and when it can be
read (`readFrom`, a week later, so `f_day2` and `f_week1` have matured). `steps` is every funnel kind
in order, per arm: guest, account, total and `rate` (total over that arm's arrivals); `difference`
is the second arm's rate minus the first's in percentage points with its 95% interval (an interval
that excludes 0 is a real difference). `split` checks the arms' arrivals against 50/50 (`ok` false
below p 0.001 means a bucketing bug, not a result). `asks` is each ask's shown and yes per arm.
`days` is each day's totals per kind and arm. Totals only: nothing follows a device.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.funnel.show.json` | `admin.funnel.show.200.json` |

#### `admin.dropoffs.show`

The weekly drop-off report (docs/retention-plan.md, "Detect"): `latest` and `previous`, each a week's
report or null before the first. A report covers `weekStart` to `weekEnd` (seven whole days, report
timezone; worked out early each Saturday, over Saturday to Friday, by `app:dropoffs`). `paths` are, in order, the funnel's main line,
the free course lesson by lesson, and each lesson step by step (a Plus or song course's lesson only when
someone started it that week). Each step has `entered` (devices that reached it), `passed` (reached the
next), `passThrough` (passed over entered), `before` (the same over the four weeks before, or null with
too few then), `neighbours` (the median pass-through of the path's steps around it, or a lesson's other
steps), `fall` (before minus now), `tooFew` (entered under `floor`: never a drop), `drop` (more than
`margin` below its neighbours or its own weeks before) and `lost` (how many more would have gone on at
the neighbours' rate), and `month`, the same step over the last 28 whole days (`entered`, `passed`,
`passThrough`, `tooFew`: the long window, so a deep step few reach in a week can still be read; never
ranked). `worst` is the three drops that lost the most, for Home's "What needs you now";
`falls` the three biggest falls. Anonymous daily totals only. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.dropoffs.show.json` | `admin.dropoffs.show.200.json` |

#### `admin.choir.show`

Admin > Choir (Hillel, 2026-11-23: "make sure this is all tracked so we can analyze over time to improve"): the
choir's anonymous daily counts, from the growth fresh start, over `?period=7d` or `30d` (the default) to today (report
timezone), each beside the period before. `totals`: every choir kind with a count, the server's and the app's (`kind`,
`n`, `before`), for the app to group (`choir_guide_*`, `choir_take_level_*`, `choir_transpose_*`, `choir_octave_*`,
`choir_view_*`, `choir_remake_*`, `choir_plus_sheet_*`, `choir_settings_opened_*`, `choir_download`, `choir_share`,
`choir_remade`, `choir_part_tries_*`); `daily`: each day's kinds with a count, for the trends; `funnel`: intro, take,
sent, requested, ready, seen, played; `reasons`: why clips failed, most first; `songs`: each capture song's made and
failed clips; `gates`: part gate failures by part and voicing, most first; `firstSuccess`: the tries a first song took;
`renderSeconds`: the GPU seconds of made songs and remakes; `plusFromChoir`: Checkouts completed from a choir moment;
`clipNumbers`: the period's latest 50 clips that couldn't be used with the measures the worker sent (`detailNumbers`),
newest first, each its `detail`, its day (`date`) and its `numbers` (`[{ "name", "value" }]`), never whose.
`gateNumbers` (since 2026-11-24): the period's latest 50 jobs the worker sent pitch numbers for, newest first: their day
(`date`), `failure` (null when made), `gateFailures` (`[{ "partKey", "reason", "cents" }]`) and `partWorst`
(`[{ "partKey", "cents" }]`), the worst notes' signed cents, never whose.
A number over a total under `floor` reads as too few to tell. Numbers only, nothing about anyone. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.choir.show.json` | `admin.choir.show.200.json` |

#### `admin.choir.live`

Admin > Choir's Live panel (the coordinator, 2026-11-23): operations numbers, read fresh, nothing about anyone (a request
is its song and its facts, never its singer). `queue`: songs queued (`waitingForTomorrow` apart: a busy day's song waits
for the next), `rendering`, the oldest queued's wait, and remakes and friends' jobs among them; `today`: the part-minutes
claimed beside the daily meter (`own_choir.daily_part_minutes`), GPU seconds, songs made and failed; `month`: GPU
seconds and their `cost` (`own_choir.gpu_cost_per_second`, in `currency`); `failures`: the last 24 hours by `failure`
and `failureDetail`, most first; `recent`: the latest 30 (`kind` own, friend or remake; `paid` its priority; `seconds`
from its first claim to ready, the render apart from its wait); `worker`: its last claim and its last call for work
(`lastPollAt`, every few seconds while it runs). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.choir.live.json` | `admin.choir.live.200.json` |

#### `admin.sharing.show`

How often singers pass the app on, and what comes of it (docs/retention-plan.md, "Sharing"), over the
seven days to today (`from` to `to`, report timezone). `surfaces` is one row a surface (config/counts.php
`share_surfaces`, and a free tool's `tool-<slug>`): `shares` and their `methods` (`sh:<surface>.<method>`),
`opened` (a shared page's loads counted by the server, `so:<surface>`, for the song, invite, app, group
and challenge pages; null for a surface with no page of its own), and the devices that came by its tag
(`share-<surface>`; a tool's `share-<slug>`; a shared song's `h-` links count as `share-song`):
`arrivals`, `lesson1`, `signedUp`, and `arrivalsPerShare`. `headline` is the four measures (`sharesPer100`
active singers, `arrivalsPerShare`, `arrivalsThatSing` and `arrivalsThatSignUp`, and `eachHundredBring`:
arrivals that sang a first lesson per 100 active), with `active` (app_week), `shares` and `arrivals`;
`before` is the same for the seven days before, for its move. A number over a total under `floor` reads
as too few to tell. Anonymous daily totals only. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.sharing.show.json` | `admin.sharing.show.200.json` |

#### `admin.breadth.show`

How much of the app singers use (docs/retention-plan.md, "Breadth"), read only from the two anonymous
counts: `br:<n>` (once a device a day beside app_day, how many of the core features it has tried) and
`ft:<feature>` (a device's first use of each). `weeks` is the week to today (`from` to `to`, report
timezone) and the four before it, oldest first; each has `all`, `guest` and `account`, with its
active `deviceDays`, `levels` (the device-days at each level, 0 to the number of features),
`threePlus` (the share at three or more), `mean` and `tooFew` (device-days under `floor`).
`headline` is this week's `all` with `threePlus` last week (`lastWeek`) and four weeks ago
(`fourWeeksAgo`). `features` is this week's first uses in the list's order (config/counts.php
`features`): `firstUses`, `lastWeek`, `perNew` (a share of `newDevices`, this week's arrivals) and
`fromPrevious` (over the feature before it, the ladder's pass-through); `tooFew` when what it is read
against is under `floor`. An account's tried set is never read here. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.breadth.show.json` | `admin.breadth.show.200.json` |

#### `admin.growth.show`

**Growth's fresh start** (since 2026-11-15, Hillel: "i dont trust any of the growth data since we recently fixed for
spam"): while the switch `growth_fresh_start` (Admin > Settings > Switches, sudo, audit-logged) is on, `countFrom` is
the first day counted (Jerusalem's day it was last turned on; saving it on again keeps that day), and this Overview,
admin.sources.show, admin.reach.show, admin.funnel.show (not an experiment's arms), admin.cohorts.show, admin.counts.show,
admin.breadth.show, admin.sharing.show, admin.dropoffs.show's totals, admin.pulse.show and the growth export count only
from it: a day before it reads as not counted yet (`countingSince` and `hourlySince` start there too). Nothing is
deleted; off, `countFrom` is null and every view has all its history again.

Admin > Growth's Overview (docs/admin-growth-plan.md; the fair comparisons are
docs/growth-compare-plan.md). **Request:** `?period=today` (the default), `7d`, `28d` (4 weeks),
`month` (this month so far) or `12w`; the old `?days=1`, `7`, `30` or `84` still works (30 is the 4
weeks now). Every window starts at a midnight and ends at the same clock time in the report zone
(`period.cut`), so each period is compared with the one before cut at the same time (`comparisons[0]`; Today's is
the same weekday a week back, since 2026-11-28, Hillel: "a better comparison", and the chart's `previous`,
`previousEstimated` and `previousTotal` are that day's hours too, while the tiles keep `yesterday` and `lastWeek`;
and at the month edge last month whole scaled to `scaledDays`), and Today and 7 days also with a usual
one, the mean of the 4 before (`comparisons[1]`). `metrics` are `visits` (every `sv_*`), `arrivals`,
`lesson1` (with its share of arrivals), `lessons` (`lesson_done`), `signUps` (with its share of
arrivals), `asks` (the account asks said yes, with those shown as its rate's base), `day2` and `plus`:
each `now` and each comparison's `expected`, its raw `base` and `k`, whether it was `estimated` (a cut
day with no hourly counts: its total times a usual day's share by then), and the server's `verdict`
(`up`, `down`, `maybeUp`, `maybeDown`, `same`, `tooFew` under 5, `none`, `new`, or `noHistory` with
`comparesFrom`), `z` and `change` (a count under 20 expected, a whole percentage from 20, `times` past
+200%); a usual row adds `available` (2 to 4 windows) and its usual range `low` to `high`. A rate is
compared only when its base is 30 or more on both sides. `sections` is each `sv_*` over the last 7
days against the 7 before; `tracking` is the four headline numbers (`visits`, `arrivals`,
`firstLessons` with its `measure`, `signUps`) over 7 days against a usual week, whatever the period.
`period.dayShare` is a usual day's share of site visits in by now and `period.early` says it's under
15% (Today). `hourlySince` is when hourly counting began, `countingSince` the first day of any count,
`breaks` the counting changes inside the comparison (config counts.breaks). `chart` is the period's chart
(the plan's section 11): Today by local hour, 7 days, 4 weeks and the month by day, 12 weeks by
Monday-to-Sunday week, Visits and Arrivals each with the slot counts now and before and a projection
the server works out (shown only once it can be said; never a verdict), and sign-ups as a strip. `tiles` and `steps` stay for an older web, the tiles now cut at the same time too: each
of `arrivals`, `lesson1`, `signedUp` and `plusStarted`, `today` so far, `yesterday` and `lastWeek` by
now, and over the period `current`, `previous` and `weekAgo`, each cut at the same time, with
`lowSample` while `current` is under 20. `steps` is "how far they got" over the period: `visits`
(`site_visit`), `start`, `arrivals`, `lesson1`, `unit1`, `signedUp`, `plusStarted`. Anonymous counts only.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.show.json` | `admin.growth.show.200.json` |

#### `admin.growth.export`

A page's numbers as CSV (Hillel, 2026-11-23: "please enable Saul to export data as CSV"), for an admin or a growth
viewer: exactly the anonymous totals the page shows, built by the same code, nothing more (no person, no per-country
count). **Request:** `?page=` `growth` (the overview's chart: one row a slot, the hour, day or week, with each metric's
`_now` and `_before`; `?period=` as `admin.growth.show`), `funnel` (each step by arm: guest, account, total, rate;
`?days=` and `?experiment=` as `admin.funnel.show`), `dropoffs` (the latest week's steps: entered, passed, pass-through,
the week before, too few, a drop, lost), `sources` (a row a source, the page's columns; `?days=` as `admin.sources.show`)
`choirs` (a row a day, as `admin.growth.choirs`; `?period=`) or `ai` (since 2026-11-24: a row a band, guests and
`all`, as `admin.growth.ai`, with each state's engagement in columns, too few left empty; `?period=28d` or `90d`) or
`first-week` (since 2026-11-24: each return with its new devices and rate, then the week's own counts, each beside the
period before, as `admin.growth.firstWeek`; `?period=14d` or `28d`).
**Answer:** `filename`
(`stackapella-growth-<page>-<from>_<to>.csv`), `csv` (UTF-8 text, a header row first, ISO dates, `\n` line ends; a text
cell that would start a spreadsheet formula, `=`, `+`, `-`, `@`, has a `'` put before it, as tags come from links anyone
can make) and `rows` (not counting the header). The app saves it as a file. Each download is audit-logged
(`admin.growth.export`: who, the page and its period).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.export.json` | `admin.growth.export.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.growth.export.validation_failed.json` |

#### `admin.growth.ai`

Admin > Growth's "AI choice" card (docs/ai-optional-plan.md v2, "Measuring from behaviour"): anonymous daily counts over
`?period=28d` (the default) or `90d` to today in the report timezone, by the age band stored at sign-up (`u18`,
`18-24`, `25-34`, `35-44`, `45-54`, `55-64`, `65+`), guests (`guest`) and in `total` (with accounts that have no birth
date). Each: the card "Hear the other parts in your voice?" (`cardShown`, `cardTry`, `cardNot`, `cardClosed`, and
`tryRate` and `notRate` of those shown), AI used (`choirStart`, `choirHeard` to its end, `guideHeard`), Settings'
switches (`switchOnOff`, `switchOffOn`), and `engagement` by state (`on`, `off`, `unset`): back the next day, in week
one, on day 7 and in week four, and week one's lessons with stars (`lessons0`, `lessons1to2`, `lessons3to5`,
`lessons6plus`), each a device's count, as the return counts are. Any count under `floor` (3) is null, "too few", and a
rate null while either side is; no person, never per country. Team devices left out as now.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.ai.json` | `admin.growth.ai.200.json` |

#### `admin.growth.comingBack`

Admin > Growth's "Coming back" panel (Hillel, 2026-11-30), from the anonymous daily counts only, to `to` (yesterday in
the report timezone). `cohorts`: the last 10 first weeks, newest first, Monday to Sunday: `week` its Monday,
`newDevices` its arrivals (`f_arrive` and `f_arrive_start`; so far, for this week), and for each return a cell
`{n, rate}`: `d1`, `d7`, `d14` and `d30` are devices back **on exactly** day 1, 7, 14 or 30 after their first day
(`back_d1` ... `back_d30`, read on the days that follow the week's arrivals), and `w1` back on any of days 1 to 6
(`back_w1`, read against the day before's arrivals, as `admin.growth.firstWeek`). A cell is null until the whole
week's window has passed, never a low count from days still to come. `n` always shows; `rate` (`n` over the week's
arrivals) only when the arrivals reach `floor`, `admin.growth.firstWeek`'s. `daily`: the last 56 days and today so far (`soFar` true, its count still rising), `returning` a day's
devices that opened the app having first come on an earlier day (its `app_day` less its arrivals), and `sangBack`
those that sang (`sang_back`, 0 until the app sends it; `sangBackLive` once it has). The device works out its day in
its own zone, so a cohort's edge can slip a day; a device that clears its storage arrives again as new. A device isn't
a person; nothing links one day to another. Team devices left out as now. `byStep` (docs/retention-batch-2026-11-30.md
item 1): for `d1`, `w1`, `d7` and `d14`, the last 28 arrival days whose window has passed (`from`, `to`), and for each
day-one step (none, note, lesson1, lesson3, take, harmony: how far the arrival day got) its `newDevices` (`f_step:<step>`
less the next step's; none is the arrivals less `f_step:note`), `n` back (the tailed `back_*:<step>.<how>`), split `app`
and `browser` by how the return was opened, and `rate` once `newDevices` reaches `floor`. `d7` and `d14` end with a
`song` row (docs/retention-batch-2026-11-30.md item 4) that overlaps the steps: `newDevices` the window's arrivals that
picked a week song (`week_song_pick:d<k>`, each read k days after its arrival day), `n` those back with one
(`back_d7:song.<how>`, `back_d14:song.<how>`). `week`: the morning digest's own Coming back table for `to`, the 7 days
to it against the 7 before (title, head, rows, numbers, note, tones, toneColumn, wrap, as `admin.growth.choirPlans`'s
`table`), so Admin and the email read the same: returning, back on day 1, 7 and 14, then, once either week has any,
day 1 and 7 returns on phones and on desktops (each against its own form's arrivals), the site's own returns
(`site_back_d1|d7` against `site_first`), the week song's pickers back on day 7, tomorrow in the calendar shown / added
at lesson 1's end and on the course wall, the times chosen, the welcome emails sent, returns opened from a calendar entry or the welcome email
(`back_via:calendar`, `back_via:welcome`) and new devices from a calendar entry. Its note names the days counting changed (`counts.breaks`) inside the two weeks.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.comingBack.json` | `admin.growth.comingBack.200.json` |

#### `admin.growth.firstWeek`

Admin > Growth's "First week" card (docs/first-week-plan.md, "How we'd read it"): anonymous daily counts over
`?period=14d` (the default) or `28d` to today in the report timezone, beside the period before. `back`: coming back the
next day (`back_d1`), on any of days 1 to 6 (`back_w1`) and on day 7 (`back_d7`), each against the new devices
(`newDevices`: arrivals, `f_arrive` and `f_arrive_start`) of the days it can follow (the day before for `back_d1` and
`back_w1`, seven days before for `back_d7`), with `rate`; `counts`: the first week's own counts (`chord_again_shown`,
`chord_again_done`, `chord_again_up`, `skill_up_shown`, `week_then_now_shown`, `week_then_now_played`, `week_cal_add`,
`h1_shown:chord`, `h1_shown:home`, `h1_open`, `h1_done`). A count under `floor` is null, "too few", and a rate null
while either side is. A device isn't a person; nothing links one day to another. Team devices left out as now.
`onePath` (since 2026-12-10, docs/practice-plan.md slice 1) is One path's: its `counts` (`pp_offer_shown`, `pp_start`,
`pp_not_now`, `pp_day_w1` to `pp_day_w6`, `pp_week6`, `pp_again`, `pp_also_tap`), and `read`: for each answer
(`start`, `not_now`), devices back on the 14th day after it (`pp_back_d14`) and once in days 14 to 20 after it
(`pp_day14`), each against that answer's count 14 days earlier (`answered`) and the `rate`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.firstWeek.json` | `admin.growth.firstWeek.200.json` |

#### `admin.growth.choirs`

AI choirs on Admin > Growth (Hillel, 2026-11-23: "make sure to include AI choirs made on admin growth"): anonymous daily
counts, from the growth fresh start, over `?period=7d` or `30d` (the default) to today in the report timezone
(`timezone`), each total beside the period before. `days`: every day of the period, zeros included. `made`: a singer's
own songs made (not a friend's parts, not a remake), split by their plan when it was made: `free` (the free song), `plus`
(paid Plus) and `comped` (Plus given, not paid). `together`: friends' parts made into someone's song. `partMinutes`:
the part-minutes the renderer took on (the daily meter's measure, on the day it first took each song). `failedTake`:
songs whose recording couldn't be used (`clip_unusable`); `failedOurs`: songs that failed on our side (the upload's
check, the quality gates, the render). A song its singer abandoned or whose voice they deleted is neither. `funnel`:
recordings started in the app (`choir_take_started`) to songs made, with `rate` (null with none started), and before them
`steps` (since 2026-12-03): the sign-in, terms and headphones steps reached, the take ready and, since 2026-12-08, the
stop to confirm an email and a take begun on a device ready that day (`oc_step:<step>`, each a device's once a day), and
`signed_in`, once a device: one that saw the sign-in card back signed in. `review`, the take's review seen, counts from
9 December 2026. This period and the one before. A number
over a total under `floor` reads as too few to tell. Counted from 2026-11-24 as they happen, and filled once before that
from the songs still on the server (so a song deleted before then is missing, and a past song's free or comped is its
singer's plan at the fill). Numbers only, nothing about anyone. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.choirs.json` | `admin.growth.choirs.200.json` |

#### `admin.growth.flights`

Admin > Flights (Hillel, 2026-12-24: "add a flight tab to admin > numbers so i can review how we're doing with the game"):
Fly the Song over `?period=today`, `7d` (the default) or `28d`, to now in the report `timezone`, from its anonymous daily
counts. They count flights and taps, never people. Nothing before `opened` is read: those were staff's test plays. Growth's
fresh start holds here too. An admin only, not a growth viewer.
- `metrics`: `flights` (started), `flown` (to the end), `flightShares` (links and videos made) and `flightSignUps` (accounts
  made on the way back to the game), each `now` and set against `previous`, the same days before cut at the same time
  (`period.cut`; Today's is the same weekday a week back), judged as in `admin.growth.show`. A comparison needs a count's
  whole days: until then `verdict` is `noHistory` and `comparesFrom` the date it starts, or null.
- `chart`: flights by the hour (Today) or the day, beside the same place before. A slot is null when it hasn't come yet or
  wasn't counted all day; `previousTotal` is null unless the whole earlier window was.
- `counts`: a row a count, its `kind`, its total `n` and `since`, the day it began. Both are null for a count nothing has reached yet, which
  isn't a 0: it may not have been counted. The kinds are config/counts.php's.
- `songs`: our library's songs by `song` (its id) and `title` (null when it has left the library), `started` and `finished`, the ten most flown and the `rest` as one. A song somebody brought
  is only in the totals. `kept`: flights kept on an account in the period, a total, admins' left out.
- A share is said only over `floor`. **Request:** `period`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.flights.json` | `admin.growth.flights.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.growth.flights.validation_failed.json` |

#### `admin.growth.choirPlans`

Admin > Growth's choir plans (ai-voice, 2026-12-01, the day they went live): the morning digest's own table, a report day
(`?day=YYYY-MM-DD`; yesterday by default and at most; a day before choir plans reads zeros) against the same day a week before. Rows: choir
groups started, trials started, trials running and trials ending within 7 days at the day's end, plans chosen by card
(`choir_card_chosen`), invoices requested (`choir_invoice_requested`) and paid (`choir_invoice_paid`), founding seasons
paid (`choir_paid:founding`), each plan offer's `shown / tapped` by surface (`plan_offer_shown:*`, `plan_offer_tap:*`;
its change in taps), and the plans' revenue a year now, by currency (admin.revenue.show's `seats.arr`). Each row's
`tones` entry is `good`, `bad` or `flat` for its change column. `table` is null while `choir_seats` is off. Numbers
only, nobody named; an admin's (it carries revenue), not a growth viewer's. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.growth.choirPlans.json` | `admin.growth.choirPlans.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.growth.choirPlans.validation_failed.json` |

#### `admin.sources.show`

Admin > Growth's Sources, and the Overview's table. **Request:** `?days=1`, `7` (the default), `30`
or `90`. `sources` is each source (a campaign tag as written, `harmony`, `coach`, `other`, or `none`
for no tag; see `counts.create`) with its `visits`, `arrivals`, `lesson1`, `courseLesson` (`f_course_lesson`, a first lesson in
any course, the free one included), `signedUp` (the device's own `f_account`, which carries its source), `day2` (`f_day2`) and `week1` (`f_week1`) over
the period, most arrivals first. Sources with fewer than 5 arrivals are folded into one last row,
`source` `small`, with `sources` saying how many, so a tiny source never stands for a person.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.sources.show.json` | `admin.sources.show.200.json` |

#### `admin.active.show`

Admin > Growth's active singers over time (docs/admin-analytics-plan.md, slice 1). **Request:**
none. `week` and `month` are the singers active (signed in, and recorded, practised or had a
lesson; see "What we count") in the last 7 and 30 days, now. `weeks` is the chart's 12 points,
oldest first, each the 7 days (`week`) and 30 days (`month`) ending on `to`, a week apart, the last
ending yesterday (UTC); `previous` is the 12 points before, to draw against. Each day is worked out
once, hourly after it ends, and the last 24 weeks were filled from takes, scores and lessons; a
point not worked out yet is `null`. Counts only, never who.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.active.show.json` | `admin.active.show.200.json` |

#### `admin.groups.list`

Admin > Groups: each choir group's practice of its own songs, week by week (docs/choir-tracks-plan.md,
"How we'll know"). **Request:** none. `groups` are the 100 most active (members who sang in the last
two weeks), then the newest, of the 500 newest; `total` is every group. Each has its `name`, its
`director` (`id`, `name`), `members` (the director left out), `songs` and `createdAt`, and `weeks`:
the last 8, Monday to Sunday in the report timezone, oldest first, the current one last, each with
`singers` (members who recorded a take or a scored run of one of the group's songs that week),
`takes` and `scores`. Totals only: never which member.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.groups.list.json` | `admin.groups.list.200.json` |

#### `admin.reach.show`

Admin > Growth's chart of people using the app, signed in against guests (Hillel, 2026-10-31),
from the anonymous daily counts only (`counts.create`; `guest` or `account` is the batch's
`signedIn`). We keep no IDs, so none of these is unique people over a stretch of days.
**Request:** none. Finished days only (UTC).
- `days`: each day from the first of `previous` to yesterday, oldest first: `opens` (`app_open`, every
  load of the app) and `devices` (`app_day`, each device once that day, guest or signed in as it
  first opened that day), null before `app_day` was counted (its first day may be partial).
- `weeks`: the last 12 ISO weeks (Monday to Sunday, UTC), the last being the week yesterday is in,
  so far; oldest first; and `previous` the 12 before. `days` is a week's finished days (7, or fewer
  for the last). `opens` and `devices` are the average day over the days its kind was counted
  (one decimal), leaving out the kind's first day, which may be partial; `devices` is null for a
  week with none. `reach` (`app_week`, each device once that week: real weekly reach) is the week's
  total, so far for the last, and null for a week not counted from its Monday.
- `today`: today so far (UTC), as one of `days` (which are finished days only), for Growth's Today.

| 200 | | `admin.reach.show.json` | `admin.reach.show.200.json` |

#### `admin.groups.plan.show`

A choir's plan, for staff (since 2026-11-28; docs/plus-sales-plan.md section 1): the group and its director, its
`plan` as the director sees it, a plan set by hand (`override`: `plan`, `limit`, `until`), the director's trial
(`startedAt`, `endsAt`, `rehearsalOn`, `firstGroup`), an invoiced plan's `invoiceDueAt`, when the subscription started,
and its page in Stripe's dashboard. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.groups.plan.show.json` | `admin.groups.plan.show.200.json` |
| 404 | `not_found` | `error.json` | `admin.groups.plan.show.not_found.json` |

#### `admin.groups.plan.update`

**Request:** `{ "plan": "larger", "limit": 120, "reason": "..." }` sets a larger choir's plan (its singers),
`{ "plan": "founding", "until": "2027-06-30T23:59:59Z", "reason": "..." }` the founding season's (Choir 60's
singers unless `limit` says), and `{ "plan": "none", "reason": "..." }` ends one set by hand. In sudo, audited with
the reason; answers as `admin.groups.plan.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.groups.plan.show.json` | `admin.groups.plan.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.groups.plan.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.groups.plan.update.validation_failed.json` |

#### `admin.groups.founding.create`

The founding season's invoice (Hillel, 2026-11-30; docs/plus-sales-plan.md section 4), sent by staff to a director Hillel
emailed: a one-off Stripe invoice from `STRIPE_PRICE_FOUNDING` ($99 / €99 / £89), send_invoice, 30 days to pay, with
automatic tax. Stripe sends it to the director, and the billing contact gets the server's invoice email with its link.
Paid, the group is on Choir 60's singers until 2027-06-30 (`override` founding); voided or unpaid, nothing changes but
`founding.status`. One per choir: an open or paid one refuses another. **Request:** `{ "currency": "usd" | "eur" | "gbp",
"billingEmail": "<email>", "po": "<up to 64>" | null, "organisation": "<up to 100>" | null, "billingAddress": { "country",
"postalCode", "line1", "city" } (as groups.plan.invoice), "reason": "<3 to 500>" }`. In sudo, audited; answers as
`admin.groups.plan.show`, whose `founding` is `{ invoiceId, status: open | paid | void | uncollectible, hostedUrl }` or
null, and `foundingOffer` `{ ready, amounts: { usd, eur, gbp } }` (cents) says whether it can be sent and for how much. Off (423 `paused`) until the price is set.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `admin.groups.plan.show.json` | `admin.groups.founding.create.201.json` |
| 404 | `not_found` | `error.json` | `admin.groups.founding.create.not_found.json` |
| 409 | `founding_exists` | `error.json` | `admin.groups.founding.create.founding_exists.json` |
| 422 | `validation_failed` | `error.json` | `admin.groups.founding.create.validation_failed.json` |
| 423 | `paused` | `error.json` | `admin.groups.founding.create.paused.json` |

#### `admin.revenue.show`

Admin > Growth's Revenue (docs/admin-analytics-plan.md, slice 2), from our own tables. **Request:**
none. Money is `{ currency, cents }` per currency as stored (lower case), never converted, and a
currency with nothing in it is left out.
- `mrr`: what web subscriptions bill a month now: paying, cancelling (still paid to the end) and
  past due, at the plan's list price in the currency of the person's first Checkout; an annual
  plan counts a twelfth. `arr` is twelve times it, and `monthAgo` the `mrr` 30 days ago.
- `unpriced`: billed subscriptions in none of it, because we don't know their price: every App
  Store and Google Play one (a store doesn't say what a subscriber pays) and any web one whose
  currency or plan isn't known.
- `subscribers`: today's, one row per `state` (`paying`, `trialing`, `pastDue`, `cancelling`: an
  end date set), `store` (`web`, `apple`, `google`; production purchases only) and `plan`
  (`month`, `year`, `unknown`), with its `count`. Rows with no one are left out.
- `months`: the last 12 calendar months (UTC), oldest first, the current one so far: `mrr` and
  `unpriced` at its end (now, for this month), `new` (subscriptions whose first payment came that
  month: a trial converting, or a store purchase) and `lost` (paid ones that ended that month).
  Past months are worked out from each subscription's start, trial end and end.
- `seats` (since 2026-11-26; choir plans since 2026-11-28, in the same shape): `choirs` (plans paid and valid by card
  or invoice), `bought` (the singers they hold), `used` (the singers in those groups), and `arr`, what they bill a
  year at each plan's price by the currency of the director's first Checkout.
- `licences` (since 2026-12-03, while `class_license` is on, else null; docs/class-license-plan.md): class licences
  holding now (`licences`; `card` and `invoice` by how they were bought; `invoiceOpen` with an invoice not yet paid) and
  `arr`, what they bill a year at the licence's price in each one's currency.
- `sales` (since 2026-12-07): the way to a sale over the last 30 days, from the anonymous counts: `pages` (loads of
  /pricing and the directors' page), `plusPage` (the Plus page opened, by where from), `sheet` (the Plus sheet shown and
  tapped), `checkouts` (started, refused and failed at Stripe, by what was being bought), `refusals` (why) and
  `stripeWindow` (the installed app's).
- `oneOff`: coaching (`kind` `coaching`: reviews, lessons, packages) and pack sales (`packs`) by
  `month` and `currency`: `payments` (sales), `gross` (what singers paid, refunds taken off) and
  `ours` (our commission). A coach's backfilled sales are theirs, never counted.
Counts under 5 are shown as they are; the page draws no percentage on them.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.revenue.show.json` | `admin.revenue.show.200.json` |

`ifAllConvert` is today's MRR and ARR if every web trial running now (not cancelling) goes on to pay, per currency
(Admin > Live).

#### `admin.live.show`

Admin > Numbers > Live's "right now" (docs/realtime-dashboard-plan.md; Hillel: "Allow, cache only"), polled every
`refreshSeconds` while in view: `now.signedIn` is accounts with a session active in the last 2 minutes, `now.guests` the
last whole minute's beats (`live.beat`) / 2 less those, `views.perMinute` the page views of each of the last 30 minutes
(this one so far last), and `areas` each area's people now, views in 30 minutes and top 3 pages, busiest first. Numbers
only, from counts held in cache for half an hour, never stored. **Request:** `?admins=1` counts staff too.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.live.show.json` | `admin.live.show.200.json` |

#### `admin.pulse.show`

Admin > Live's slower half, every minute: active singers (as `admin.active.show`, with `change` from the 7 days before
and 12 weekly points), the last 24 hours' sign-ups (the five steps reached, from each account's tried features; sign-ups
by the hour; the new accounts as Admin > People shows them; and sources as totals only, Hillel's "Totals only"), and the
day's activity counts. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.pulse.show.json` | `admin.pulse.show.200.json` |

#### `admin.cohorts.show`

Results by sign-up month (docs/admin-analytics-plan.md, slice 3), from our own tables, admins
left out. **Request:** none. `months` is the last 12 calendar months (the report timezone), oldest
first: `signedUp` (accounts made that month), and of them `finishedSong` (a finished song; see
"What we count"), `secondSong` (finished songs from two templates or more), `active` (active in the
last 30 days), `plus` (ever paid: the web, a store or an invoice; a class code's year doesn't
count), and `medianDaysToFirstSong` (from sign-up to the first finished song's last part, one
decimal; null with none). Counts under 5 come as they are.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.cohorts.show.json` | `admin.cohorts.show.200.json` |

#### `admin.churn.show`

Churn and trials (slice 4), rebuilt from each subscription's dates like `admin.revenue.show`.
**Request:** none. `months` (the last 12, oldest first): `payingAtStart` (web subscriptions billed
and store ones running when the month began), `lost` by store (`web`, `apple`, `google`: paid
subscriptions that ended that month), `trialsEnded` (web trials whose trial ended that month) and
`trialsConverted` (of them, those that went on to pay). A cancellation's reason and a resumed
subscription aren't recorded, so they aren't here.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.churn.show.json` | `admin.churn.show.200.json` |

#### `admin.activity.show`

Admin's activity page (slice 5), from our own records, admins left out. **Request:** none. `feed`:
the latest 50 of `sign_up`, `trial_started`, `plus_started` and `plus_ended` (with `detail` the
store: `web`, `apple` or `google`), `coaching_sale` (no person; `detail` the currency and amount)
and `school_year`, newest first, each `{ at, kind, person: { id, name } or null, detail }`.
`hours`: the last 24 hours (UTC hours, the current one so far), each `{ hour, takes, scores,
signUps }`. `features`: the last 30 days of the anonymous counts' feature kinds, guest and account.
`limits`: free accounts, and those at (`projectsAtLimit`) or one below (`projectsNearLimit`) the
free plan's `projectLimit`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.activity.show.json` | `admin.activity.show.200.json` |

#### `admin.codeWatch.list`

Admin > Code watch (docs/code-watch-plan.md): public repositories holding our marker strings
(`kind` `marker`, `key` owner/repo, found by a weekly GitHub code search) and other websites calling
our API (`kind` `domain`, listed once a day passes 20 calls, with `calls` over the last 30 days).
Undismissed first, then the latest seen. `setup` says how many markers are set and whether the
search has its token. Only repository names and domains: nothing about any person.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.codeWatch.list.json` | `admin.codeWatch.list.200.json` |

#### `admin.codeWatch.update`

**Request:** any of `{ "dismissed": true | false, "note": "up to 1000" | null }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.codeWatch.hit.json` | `admin.codeWatch.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.codeWatch.update.not_found.json` |

#### `admin.search.show`

Admin > Growth > Search (docs/search-console.md): Google Search Console's numbers for our public
pages, synced once a day (05:40 UTC) for the last 28 days, ending 3 days ago (Google's lag).
**Request:** none. `connected` is false until `SEARCH_CONSOLE_CREDENTIALS` is set (then everything
else is empty or null); `syncedAt`, `from` and `to` are the last good sync's, and `error` the last
failed sync's message (the last good numbers stay). `totals` is over every page. `pages` and
`queries` are the 50 with the most clicks, each `{ key, clicks, impressions, ctr, position }`
(`key` the page's URL or the search; `ctr` 0 to 1; `position` the average, 1 at the top).
`toImprove` is the pages marketing works through (titles, descriptions, content): at least
`rules.minImpressions` impressions and a CTR under `rules.lowCtr` (`lowCtr`) or a position between
`rules.nearTop` (`nearTop`: close to the first page's top), most impressions first, at most 25,
each with its `reasons`. `gaps` is the weekly list (Wednesdays, null before the first) of searches with at
least `rules.gapMinImpressions` impressions where none of our pages makes the first page (an average position
over `rules.gapPosition`), most impressions first, at most 30: each `{ query, kind, impressions, position, page }`,
`kind` `part` (a song's part), `tracks` (rehearsal or learning tracks) or `other`, and `page` our closest page or
null. `sitemaps` is each submitted sitemap's `path`, `errors`, `warnings` and
`lastDownloaded`. Totals Google gives us; nothing about any visitor.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.search.show.json` | `admin.search.show.200.json` |

#### `admin.school.list`

Admin > School (docs/school-offer-plan.md): every class code, newest first (at most 500), each `{ id,
name, code, teacher: { id, name, email, approved, seatAllowance, seatsTaken } or null (a deleted
teacher's), seats, used (live), status,
createdAt, expiresAt, closedAt, closedBy (teacher or admin) }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.school.list.json` | `admin.school.list.200.json` |

#### `admin.school.show`

One code with its `redemptions`, newest first: `{ id, user: { id, name, email }, at, plusUntil,
endedAt }`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.school.show.json` | `admin.school.show.200.json` |
| 404 | `not_found` | `error.json` | `admin.school.show.not_found.json` |

#### `admin.school.update`

**Request:** `{ "action": "close", "reason": "optional, up to 300" }`, or a partner code's seats:
`{ "action": "seats", "seats": 1 to 100000 }` (never below the seats used). Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.school.row.json` | `admin.school.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.school.update.not_found.json` |
| 409 | `school_not_partner` | `error.json` | `admin.school.update.school_not_partner.json` |
| 409 | `school_seats_below_used` | `error.json` | `admin.school.update.school_seats_below_used.json` |

#### `admin.school.partners.create`

A partner code (docs/outreach-plan.md, "The partner offer"): Admin's, for an approved partner
organization's members, with the seats it needs (no lifetime cap) and no teacher to approve. Each
member redeems once for a free year (the school codes' `school.redeem`), under-18s under the school
rules; nobody, the partner included, learns who. Linked to its outreach organization (`targetId`),
which becomes a `partner`. **Request:** `{ "name", "seats": 1 to 100000, "days": 30 to 730 (365),
"targetId": "optional" }`. In sudo. Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `admin.school.row.json` | `admin.school.partners.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.school.partners.create.validation_failed.json` |

#### `admin.school.redemptions.end`

One student's school year ends now (misuse); the seat stays used. **Request:** `{ "reason":
"optional" }`. Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.school.redemptions.end.json` | `admin.school.redemptions.end.200.json` |
| 404 | `not_found` | `error.json` | `admin.school.redemptions.end.not_found.json` |

#### `admin.school.teachers.update`

Approve a teacher (their codes start working), take it back (their codes stop taking students), or
set their seat allowance. **Request:** any of `{ "approved": true | false, "seatAllowance": 0 to 5000,
"reason": "optional, up to 300" }`, `{id}` the teacher's account. Audited. **Answer:** the teacher,
as in `admin.school.list`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.school.teacher.json` | `admin.school.teachers.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.school.teachers.update.not_found.json` |

#### `admin.outreach.list`

Admin > Growth > Outreach (docs/outreach-plan.md): the organizations Hillel may write to, by name.
About organizations and their published role addresses, never our users. **Request:** any of
`?status=` (a stored status, or `follow_up_due`), `?group=`, `?angle=`, `?q=` (name or address).
`summary` has whether sending is set up (`configured`), the daily `cap` and `sentToday` (the report's
day, by Send or marked sent), `followUpsDue`, `unreadReplies`, `unfiledReplies` and `sendBySoon` (first emails not sent whose send-by day is within 3 days or past); `unfiled` lists
replies no organization matched, for filing with `admin.outreach.replies.read`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.list.json` | `admin.outreach.list.200.json` |

#### `admin.outreach.create`

Add one organization. **Request:** `{ "name", "group", "angle": "school" | "choir_groups" | "course" |
"practice_tool" | "repertoire", "country": "US", "reach", "fit": "why it fits, in their own words", "contact": an
email address or a contact form's web address, "source": "the page it was published on", "notes" }`
(`source` is required with a contact: only published contacts). Its `ref` (`o-` and its name) is
made here. It's `ready` once it has a contact and its source, else `to_research`. `concert` (optional, also
on update and in import rows; null clears it) is its upcoming concert for the `repertoire` angle: `{ "title", "date":
"YYYY-MM-DD" or null, "url": the page it was published on, "pieces": [ { "title": as the program names it, "composer":
optional, as the program prints it, "source": "the page that says so", "song": optional, a library song's slug } ] }`, 1 to
5 pieces. Each piece's `song` is the one given (it must have part pages and a checked score, `verified`, else 422) or the
one the matcher finds among offered songs, nothing looser: the same title and one of the song's composers (its makers of
the music or the arrangement; a bracketed name in the title counts when no composer is given), the same title and
traditional on both sides, or another of its names (`aliases`, alsoKnownAs) with its composer too; null when none
or two match. Each piece keeps its `reason` (`{ code, songs, name, maker }`, the schema lists the codes): why it matched,
or why not, for a person to check. An arranger named who isn't one of the song's ("Hassler, arr. Mendelssohn") is another arrangement, and "Surname, Given" matches only when that reading is the song's composer ("Bach, J. S." but not "Bach, C. P. E."). With a date, the first email's `sendNotBefore` and `sendBy` default to 6 and 3 weeks (and follow the concert when it moves, unless set by hand)
before it. A target's `concert` comes back the same way; `admin.outreach.show`'s pieces add the matched song's
`songTitle`, its page's `url` and its `parts` (`{ key, name, url }`). **Answer:** as in `admin.outreach.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.outreach.show.json` | `admin.outreach.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.outreach.create.validation_failed.json` |

#### `admin.outreach.import`

The research list, as rows (the screen reads the file): `{ "rows": [ { ...admin.outreach.create's
fields, "verified": false, "ref": "o-bhs", "research": { "note", "links": [up to 10 URLs] }, "sendBy": "2026-11-21", "sendNotBefore": "2026-11-12", "followUpNotBefore": "2026-11-25", "timingNote", "draft": { "subject", "body" }, "followUp": { "subject", "body" } } ] }`, at
most 500. Each row is checked on its own; a bad one, a suppressed address, or an organization
already being written to is left out with its reason. The same name and country updates one not
emailed yet (its drafts replaced by the row's). `verified: false` (its contact not seen on the page yet) keeps it
`to_research`. `ref` (optional, `o-` and up to 14 letters, digits or hyphens) is the organization's
tag, kept for the sends before 2026-11-05 that carried it; without it, or when it's too long,
malformed or taken, a short one is made from the name. Since 2026-11-05 (Hillel: "Make the URL just
our domain, no extra tracking") a draft's words go exactly as written: no link is given a tag. A
row's `draft` and `followUp` (written ahead, for Hillel to review) become its drafts. A `repertoire` row with a
`concert` and no `draft` of its own, a published contact and a song it can offer, gets the approved repertoire draft made
from that concert (replacing an unsent one made from an older concert). The same file can be checked first, changing
nothing, with `php artisan app:outreach:concerts <file>` (`--save` imports it as this does).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.import.json` | `admin.outreach.import.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.outreach.import.validation_failed.json` |

#### `admin.outreach.results`

How it's going, by group and by angle: organizations, emailed, bounced, replied, a yes (`positive`:
outcome interested or joined), `responseRate` (replied of emailed; null before any), and what their
`?ref=` links brought from the anonymous counts (arrivals, first lessons, accounts made, school codes),
summed only from organizations past five arrivals. `tracked` is how many of the emailed organizations'
sent emails carried their tag (the sends before 2026-11-05): only those can be counted, so a row with
some emailed and `tracked` 0 reads "not tracked". **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.results.json` | `admin.outreach.results.200.json` |

#### `admin.outreach.suppressions.create`

Never write to this address again (forever). The organization with it is marked `do_not_contact`.
**Request:** `{ "email", "reason": "no_thanks" | "unsubscribe" | "complaint" | "bounce" | "manual", "note" }`.
Outreach also refuses any address the app's own mail suppressed (a bounce or a complaint).

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 422 | `validation_failed` | `error.json` | `admin.outreach.suppressions.create.validation_failed.json` |

#### `admin.outreach.drafts.update`

Edit a draft's `subject` or `body` (plain text, at most 10,000). **Request:** either or both.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.message.show.json` | `admin.outreach.drafts.update.200.json` |
| 409 | `outreach_not_a_draft` | `error.json` | `admin.outreach.drafts.update.outreach_not_a_draft.json` |

#### `admin.outreach.drafts.delete`

Throw a draft away. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 |  |  |  |
| 409 | `outreach_not_a_draft` | `error.json` | `admin.outreach.drafts.delete.outreach_not_a_draft.json` |

#### `admin.outreach.drafts.send`

Hillel pressed Send: this one email goes now, plain text from outreach's own sender, with Reply-To
set for replies, or nothing does. Never a batch. Refused when sending isn't set up
(`outreach_off`), it isn't a draft, the address or organization is suppressed, today's cap is
reached (`outreach_daily_cap`), the same kind was sent already, a follow-up isn't due (ten days
after the first, with no reply), or there's no address (`outreach_no_address`: a form-only
organization uses `mark-sent`). `502 outreach_send_failed` when the provider refused it (still a
draft). **Request:** `{ "staleOk": true }` to send a first email after its `sendBy` day (else `409 outreach_past_send_by`: its wording may be stale), and `{ "earlyOk": true }` before its `sendNotBefore` day (else `409 outreach_too_early`). **Answer:** as in `admin.outreach.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.show.json` | `admin.outreach.drafts.send.200.json` |
| 409 | `outreach_off` | `error.json` | `admin.outreach.drafts.send.outreach_off.json` |
| 409 | `outreach_not_a_draft` | `error.json` | `admin.outreach.drafts.send.outreach_not_a_draft.json` |
| 409 | `outreach_suppressed` | `error.json` | `admin.outreach.drafts.send.outreach_suppressed.json` |
| 409 | `outreach_daily_cap` | `error.json` | `admin.outreach.drafts.send.outreach_daily_cap.json` |
| 409 | `outreach_already_sent` | `error.json` | `admin.outreach.drafts.send.outreach_already_sent.json` |
| 409 | `outreach_follow_up_not_due` | `error.json` | `admin.outreach.drafts.send.outreach_follow_up_not_due.json` |
| 409 | `outreach_no_address` | `error.json` | `admin.outreach.drafts.send.outreach_no_address.json` |
| 502 | `outreach_send_failed` | `error.json` | `admin.outreach.drafts.send.outreach_send_failed.json` |
| 409 | `outreach_past_send_by` | `error.json` | `admin.outreach.drafts.send.outreach_past_send_by.json` |
| 409 | `outreach_too_early` | `error.json` | `admin.outreach.drafts.send.outreach_too_early.json` |

#### `admin.outreach.drafts.sent`

Sent another way (the organization's contact form): recorded as sent under the same rules and cap.
**Request:** `{ "staleOk": true }` to send a first email after its `sendBy` day (else `409 outreach_past_send_by`: its wording may be stale), and `{ "earlyOk": true }` before its `sendNotBefore` day (else `409 outreach_too_early`). **Answer:** as in `admin.outreach.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.show.json` | `admin.outreach.drafts.sent.200.json` |
| 409 | `outreach_not_a_draft` | `error.json` | `admin.outreach.drafts.sent.outreach_not_a_draft.json` |
| 409 | `outreach_suppressed` | `error.json` | `admin.outreach.drafts.sent.outreach_suppressed.json` |
| 409 | `outreach_daily_cap` | `error.json` | `admin.outreach.drafts.sent.outreach_daily_cap.json` |
| 409 | `outreach_already_sent` | `error.json` | `admin.outreach.drafts.sent.outreach_already_sent.json` |
| 409 | `outreach_follow_up_not_due` | `error.json` | `admin.outreach.drafts.sent.outreach_follow_up_not_due.json` |
| 409 | `outreach_past_send_by` | `error.json` | `admin.outreach.drafts.sent.outreach_past_send_by.json` |
| 409 | `outreach_too_early` | `error.json` | `admin.outreach.drafts.sent.outreach_too_early.json` |

#### `admin.outreach.drafts.test`

Send a test to yourself: the exact plain-text email (its subject with "[Test]" before it, its body,
From and Reply-To, by the real sending path) to the signed-in admin's own address, and nowhere
else. Never counted toward the daily cap, never marks the draft or the organization sent; logged as
a test. 20 a day each (`429 outreach_test_limit`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.test.json` | `admin.outreach.drafts.test.200.json` |
| 409 | `outreach_off` | `error.json` | `admin.outreach.drafts.test.outreach_off.json` |
| 409 | `outreach_no_admin_email` | `error.json` | `admin.outreach.drafts.test.outreach_no_admin_email.json` |
| 429 | `outreach_test_limit` | `error.json` | `admin.outreach.drafts.test.outreach_test_limit.json` |
| 502 | `outreach_send_failed` | `error.json` | `admin.outreach.drafts.test.outreach_send_failed.json` |

#### `admin.outreach.replies.read`

Mark a reply read, and file one no organization matched: `{ "targetId" }` (optional). **Answer:** the reply.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.reply.show.json` | `admin.outreach.replies.read.200.json` |
| 404 | `not_found` | `error.json` | `admin.outreach.replies.read.not_found.json` |

#### `admin.outreach.show`

One organization: its fields, the `link` every email carries (our plain domain, no `?ref=`), every
email (drafts and sent, with delivered and bounced), its `replyLog` (each reply's text), and
`results` from the anonymous counts (folded under five arrivals: `few`; `tracked` false when no sent
email carried its tag, so nothing can be counted). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.show.json` | `admin.outreach.show.200.json` |
| 404 | `not_found` | `error.json` | `admin.outreach.show.not_found.json` |

#### `admin.outreach.update`

Change its fields, `status`, `notes`, `research` (`{ "note", "links" }`), `sendBy` and `followUpNotBefore` (`Y-m-d`, the report's days; the follow-up then waits for the later of ten days and that day), `outcome` (`interested`, `joined`, `declined`, `no_reply`,
`other`) or `outcomeNote`. `declined` (or `do_not_contact`) puts the organization and its address
on the do-not-contact list, for good. **Request:** any of `admin.outreach.create`'s fields and those.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.outreach.show.json` | `admin.outreach.update.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.outreach.update.validation_failed.json` |

#### `admin.outreach.drafts.create`

A draft from the organization's angle (short: who Hillel is, the app, the ask and our plain domain), or
its one follow-up (`{ "kind": "follow_up" }`, after the first is sent), for Hillel to edit. An unsent
draft of the same kind comes back instead of a second. **Request:** `{ "kind": "first" | "follow_up" }`
(optional). A `repertoire` organization's first draft names its concert, the day and each song with its part pages
(`outreach_concert_needed` without a concert or a song that still has pages); none is sent automatically until the
`outreach_repertoire` switch is on (Hillel's yes to its words), and then only 6 to 3 weeks before a dated concert. **Answer:** as in `admin.outreach.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.outreach.show.json` | `admin.outreach.drafts.create.201.json` |
| 409 | `outreach_suppressed` | `error.json` | `admin.outreach.drafts.create.outreach_suppressed.json` |
| 409 | `outreach_already_sent` | `error.json` | `admin.outreach.drafts.create.outreach_already_sent.json` |
| 409 | `outreach_follow_up_not_due` | `error.json` | `admin.outreach.drafts.create.outreach_follow_up_not_due.json` |
| 409 | `outreach_concert_needed` | `error.json` | `admin.outreach.drafts.create.outreach_concert_needed.json` |

#### `admin.outreach.replies.create`

Log a reply by hand (one that came to Hillel's own inbox): `{ "body", "from", "subject", "receivedAt" }`
(only `body` needed; `from` defaults to their address). It marks them `replied`; a reply that starts
with a no ("no thanks", "unsubscribe", "remove me"...) puts them on do not contact. Inbound replies
come the same way through `/webhooks/outreach`. **Answer:** as in `admin.outreach.show`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `admin.outreach.show.json` | `admin.outreach.replies.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.outreach.replies.create.validation_failed.json` |

#### `admin.experiments.list`

Admin > Experiments (docs/experiments-plan.md): the registry, newest first. An experiment's
`status` is `draft` (not started), `running` (new devices join), `reading` (enrolment stopped; read
from `readFrom`, a week on), `decided` (a `winner` named) or `closed`. Its results are
`admin.funnel.show?experiment=<id>`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.experiments.list.json` | `admin.experiments.list.200.json` |

#### `admin.experiments.create`

A new experiment, as a draft. **Request:** `id` (lower case, `^[a-z][a-z0-9-]{1,23}$`, unique),
`what`, `hypothesis`, `arms` (`[{ "arm": "a", "weight": 50 }, { "arm": "b", "weight": 50 }]`: a, b
and maybe c, in order, adding up to 100; a is always today's app), `metric` and `guardrails` (up to
three; any counted kind: a funnel or ask kind, one of config/counts.php `kinds`, or a detailed kind such as a
lesson's step `cs_r:<lessonId>.<step>`; counts keep the arm on exactly the kinds a running experiment measures,
and admin.funnel.show reads them as steps after the funnel's), `audience` (any of `new`,
`skin`, `size`, `signedIn`, `firstWeek`), `excludes` (other experiments' ids) and `plannedPerArm`.
Audited.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 | | `admin.experiments.item.json` | `admin.experiments.create.201.json` |
| 422 | `validation_failed` | `error.json` | `admin.experiments.create.validation_failed.json` |

#### `admin.experiments.update`

Its fields (as create's, without `id`; only while a draft, else `409 experiment_started`) and/or one
step, `action`: `start` (a draft starts today: `409 experiment_not_draft` otherwise), `stop` (a
running one stops enrolling at once: `409 experiment_not_running`), `decide` with `winner` (once
it's `reading`: `409 experiment_not_reading`), or `close` (not while a draft or running: `409
experiment_running`). Audited; the app sees a change within the minute.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.experiments.item.json` | `admin.experiments.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.experiments.update.not_found.json` |
| 409 | `experiment_started` | `error.json` | `admin.experiments.update.experiment_started.json` |
| 409 | `experiment_not_draft` | `error.json` | `admin.experiments.update.experiment_not_draft.json` |
| 409 | `experiment_not_running` | `error.json` | `admin.experiments.update.experiment_not_running.json` |
| 409 | `experiment_not_reading` | `error.json` | `admin.experiments.update.experiment_not_reading.json` |
| 409 | `experiment_running` | `error.json` | `admin.experiments.update.experiment_running.json` |
| 422 | `validation_failed` | `error.json` | `admin.experiments.update.validation_failed.json` |

#### `admin.counts.show`

The Usage panel. **Request:** `?days=1` (today so far, UTC), `7`, `30` (the default) or `90`. `days` is each day's count per
kind (guest and account), `totals` the same summed over the period, and `countries` every kind
summed per country, most first (`country` null: not known).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.counts.show.json` | `admin.counts.show.200.json` |

#### `admin.diagnostics.country`

What the admin's own request carried from Cloudflare (`CF-IPCountry`) and whether the app took a
country from it: booleans and the two letters, never an address. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 | | `admin.diagnostics.country.json` | `admin.diagnostics.country.200.json` |

#### `admin.network.show`

The network features panel: one row per N1 to N7 (`docs/roadmap.md`, "After launch"), each with its
`numbers` against their thresholds and its `status` (`collecting` under half, `start_building` at
half, `ready_to_open` at the threshold, `open` when its feature flag is on). Opening one is its
flag (`admin.flags.update`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.network.json` | `admin.network.show.200.json` |

#### `admin.network.update`

New thresholds for one feature (`{feature}` is `N1` to `N7`). **Request:** `{ "thresholds": {
"harmonies": 200 } }`, keys from that row's `numbers`.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.network.json` | `admin.network.update.200.json` |
| 404 | `not_found` | `error.json` | `admin.network.update.not_found.json` |
| 422 | `validation_failed` | `error.json` | `admin.network.update.validation_failed.json` |

### Public pages: `/coach/<handle>`: `public.coach`

An approved, active coach's profile (contract: `coaches.show`'s data), `noindex` until the directory
opens. No session, no cookies. Variables: `$coach` (as `coaches.show`'s `data`), `$meta` (`title`,
`description`, `url`, `image`: the avatar or null), `$links` (`app`: `/?coach=<handle>&ref=c-<handle>`,
the app's way in, for buying). Anything else is `public.coach-gone` (`404`), with `$links`.

### Public pages: the view models (M6)

The public pages are Blade, served by Laravel on our origin with **no session and no cookies**
(cacheable: `Cache-Control: public, max-age=300`). The frontend agent writes the markup in
`server/resources/views/public/`; the backend passes exactly these variables (its tests render
the landed view). Every word on the page comes from `__()`; the data below is already in the
page's language where it's ours ("Untitled song").

#### `/h/<id>`: `public.harmony`

An unlisted, ready harmony that isn't moderated. Headers: `X-Robots-Tag: noindex`, and
`<meta name="robots" content="noindex">` in the page. One address in every language: it answers in the one
picked in the site's menu (`sa_lang`), else the browser's (`Accept-Language`) among those open, else English
(VisitorLanguage), so `Cache-Control: private, max-age=300` and `Vary: Accept-Language, Cookie`.

```php
$harmony = [
    'id' => 'k3Xb9QmT7wLp',
    'title' => 'Silent Night for Mum',          // "Untitled song" when blank or held
    'singers' => [['name' => 'Ana Ruiz', 'avatarUrl' => 'https://.../a.jpg']], // the owner; avatarUrl may be null
    // The voices in it: beta singers by name; an AI part as `ai` with no name, and `aiBasedOn` only when its singer
    // chose a credit (the view words it: "Alto: AI voice").
    // `ownVoice`: an AI part in the sharer's own voice (Hear yourself as a choir), `aiBasedOn` the sharer's name as the
    // page shows it (null when their profile is hidden: the plain "AI voice").
    'guides' => [['name' => 'Maria Lopez', 'part' => 'Alto', 'ai' => false, 'aiBasedOn' => null, 'ownVoice' => false], ['name' => null, 'part' => 'Tenor', 'ai' => true, 'aiBasedOn' => null, 'ownVoice' => false], ['name' => null, 'part' => 'Bass', 'ai' => true, 'aiBasedOn' => 'Sam R.', 'ownVoice' => true]],
    'song' => [                                   // null when the project isn't from a template
        'slug' => 'silent-night',
        'title' => 'Silent Night',
        // From the song's file, in the page's language, may be ''. Whose harmony it is comes last, as its sheets say it
        // ("Harmony: Philip P. Bliss (1876), adapted by Stackapella"); left out for a song somebody made.
        'credits' => 'Words: Joseph Mohr (1816). Tune: Franz Xaver Gruber (1818). Arranged by Stackapella',
        'ours' => true,                           // the parts are Stackapella's
    ],
    // Under the singers, as on the card and the video: "Alto, from Silent Night" for one part; the song "arranged by
    // Stackapella" only where the parts are ours; else its name, or '' where the title says it already.
    'songLine' => 'Silent Night, arranged by Stackapella',
    'part' => null,                               // the part's name for "just my part", else null
    'durationSeconds' => 182.4,
    'audioUrl' => 'https://cdn.../h/abc.m4a',     // AAC in MP4, on the CDN
    'audioType' => 'audio/mp4',
    'peaks' => [0.12, 0.4, ...],                  // up to 600 values, 0 to 1, for the waveform
    'colors' => ['#e4a94b', '#6fa8dc'],           // the parts' colours, in order
    'creditLine' => 'Sung by Ana Ruiz',           // or "Played by ..." or "Sung and played by ...", from the parts' kinds
    // The Plus badge beside the sharer's name (docs/plus-value-plan.md, feature 11), worked out on read: they have Plus, are
    // known to be 18 or over, kept `showPlusBadge` on, and the page shows their own name. False on a self-hosted install.
    'plusBadge' => true,
    'creditParts' => ['Sung by Ana Ruiz', ' and Sam Lee'], // creditLine in two around the badge; null without it
    'parts' => [['index' => 1, 'name' => 'Alto', 'color' => '#e4a94b', 'kind' => 'voice', 'peaks' => [0.1, 0.5, ...]]], // one waveform per part, in the studio's order: 120 values, 0 to 1 (fewer only for an empty part)
    'cardUrl' => 'https://cdn.../h/abc.jpg',      // 1200 x 630 JPEG
    'pageUrl' => 'https://stackapella.com/h/k3Xb9QmT7wLp',
    'createdAt' => '2026-10-26T14:05:00Z',
    // Its flight of Fly the Song as harmonies.create took it, and the song it was flown in; null without one, or while the
    // `flight_shares` switch isn't on for its sharer.
    'flight' => ['v' => 1, 'land' => 3141592653, 'octave' => -12, 'shift' => 3, 'open' => 2.5, 'part' => 'soprano', 'fork' => null, 'from' => -1.6, 'line' => '...', 'rings' => 'ccmc', 'forks' => null, 'moment' => 'comet', 'template' => ['id' => 'amazing-grace', 'version' => 6],
        // The song as the game's rules read it: id, tempo, timeSignature, genre, chords, sections (phrases) and parts (key, name, melody, range, notes).
        'song' => ['id' => 'amazing-grace', 'tempo' => 80, ...],
        'beatZeroSeconds' => 1.66],               // where the song's first beat is in the mix
];
$meta = [                                         // for the <head>: OG and Twitter tags
    'title' => 'Silent Night for Mum',            // the page's <title> and og:title
    'description' => 'Ana Ruiz sang every part of Silent Night on Stackapella.',
    'image' => 'https://cdn.../h/abc.jpg', 'imageWidth' => 1200, 'imageHeight' => 630,
    'imageAlt' => 'Silent Night for Mum, sung by Ana Ruiz',
    'url' => 'https://stackapella.com/h/k3Xb9QmT7wLp',
    'audio' => 'https://cdn.../h/abc.m4a',        // og:audio
];
$links = [
    'learn' => 'https://app.stackapella.com/?song=silent-night&ref=h-k3Xb9QmT7wLp', // "Learn this harmony"; null without a song
    'app' => 'https://app.stackapella.com/?ref=h-k3Xb9QmT7wLp',                      // "Make your own"
    'api' => 'https://app.stackapella.com', // the app's origin for Report; null on one host
];
$report = ['harmonyId' => 'k3Xb9QmT7wLp'];              // the Report form posts reports.create
```

The links into the app are absolute on the app's host (relative when there's one host). With
`api` set, the Report form reads `{api}/api/auth/config` and posts `{api}/api/reports` across
origins, with credentials omitted and no CSRF header (that route needs none). With no `api`, it
makes a `GET` (for example `auth.config`) when the form opens for the CSRF cookie, then posts
`reports.create`.

#### Not there: `public.harmony-gone`

Any other `/h/<id>`: no such harmony, private, not ready, deleted or moderated. `404`, or `410`
when it was removed. The same headers, and `$reason` is `missing` (404) or `removed` (410), with
`$links = ['app' => '/']`.

#### `/embed/h/<id>`: `public.embed-harmony` (M9)

The player alone, for other sites to frame (Event Schedule's event pages, through oEmbed): the only
page any `https` site may frame (`frame-ancestors https:`). The same harmonies as `/h/<id>`, the
same headers, and the same `$harmony` (its `pageUrl` opens the full page in a new tab); no Report
form, no OG tags and no Plus badge. Anything else is `public.embed-gone` (`404` or `410`, with `$reason`).

**oEmbed** (`GET /oembed?url=<a /h/<id> link>&format=json&maxwidth=&maxheight=`, JSON only,
cached 5 minutes): `{ "type": "rich", "version": "1.0", "title", "author_name",
"provider_name": "Stackapella", "provider_url", "thumbnail_url", "thumbnail_width": 1200,
"thumbnail_height": 630, "html": "<iframe src=\"https://<domain>/embed/h/<id>\" width=\"480\"
height=\"160\" ...></iframe>", "width": 480, "height": 160 }`; a link that isn't a live harmony is
`404`, and a `format` other than `json` is `501`. `public.harmony` gets `$meta['oembed']`, the
discovery link's address (`<link rel="alternate" type="application/json+oembed" href="...">`).

#### The landing, pricing and help pages (L)

The backend's pages (`resources/views/pages/`, on `public.layout`), the same headers as below.
**`/` is the landing** for a first-time visitor, and the app shell for anyone who has used the app
or asks for it: the app sets `sa_app=1` (a year, `SameSite=Lax`, no id) when its shell boots, the
installed app starts at `/?app`, and a session or remember cookie counts too. The landing is never
cached (`Cache-Control: no-cache`, `Vary: Cookie`). It sends visitors to `/learn/1-comfortable`.
`/pricing`, `/help` and `/help/<mic|headphones|timing|iphone>` are cached like the song pages.

#### Songs, guides and legal pages (L)

For search (`docs/go-to-market-plan.md`). No session, `Cache-Control: public, max-age=300`;
`X-Robots-Tag: noindex` until launch (`SITE_INDEXING=true` then). `robots.txt` and `sitemap.xml`
are the server's own.

**`/songs`: `public.songs`.** `$songs` (a list, by title, each as `$song` below), `$meta` (`title`,
`description`, `url`).

**`/songs/<slug>`: `public.song`.** Any official song with a published version.

```php
$song = [
    'slug' => 'silent-night',
    'title' => 'Silent Night',
    'description' => 'The gentle carol, for 2 to 4 singers: ...',
    'difficulty' => 'beginner',
    'genre' => ['carol', 'christmas'],
    'parts' => [['key' => 'soprano', 'name' => 'Soprano', 'low' => 'C4', 'high' => 'F5'], ...],
    'previewUrl' => 'https://cdn.../previews/silent-night.m4a', // or null; the 20 to 30 second clip
    'previewType' => 'audio/mp4',
    'words' => ['Silent night, holy night', 'All is calm, all is bright', ...], // the first verse, by line
    'credits' => ['Words: Joseph Mohr (1816); ...', 'Tune: Franz Xaver Gruber (1818)'],
    'plus' => false,                 // "On Plus" (false while it's the song of the month)
    'freeThisMonth' => false,
    'pageUrl' => 'https://stackapella.com/songs/silent-night',
    'startUrl' => '/?song=silent-night&ref=song-page', // "Start" (the app's way in)
];
$meta = ['title' => 'Learn the harmony to Silent Night, part by part', 'description' => '...', 'url' => '...'];
```

**`/guides/<slug>`: `public.guide`.** `how-to-sing-harmony`, `find-your-part`,
`practise-a-choir-part`, `a-round-for-beginners` (drafts in `server/resources/guides/en/`).
`$guide = ['slug', 'title', 'description', 'blocks', 'reviewed', 'song' => $song or null]` (the
song to try at the end), and `$meta`. `blocks` are as the beta agreement's (`beta.agreement`):
`heading` (with `level`), `paragraph` (`text`, `**bold**` marked) and `list` (`items`), never HTML.

**`/legal/<page>`: `public.legal`.** `terms`, `privacy`, `refunds`, `community-guidelines`,
`copyright`, `coach-agreement`, `marketplace-terms`, `accessibility` and `security`, each once its
text exists in `server/resources/legal/en/`. `$document = ['page', 'title', 'version', 'reviewed',
'blocks']` (a draft banner while `reviewed` is false), and `$meta`.

**Not there: `public.page-gone`** (`404`), with `$links = ['app' => '/songs' or '/']`.

### AI voices

AI guide voices fill parts nobody has recorded yet (docs/ai-voices-plan.md, track A; docs/ai-voices-build-plan.md),
behind the `ai_voices` switch (`auth.config`'s `aiVoices`). Every guide (`guide.recording.json`) carries `source`:
`recorded` (a real singer's take) or `ai`, and `aiBasedOn`: for an AI voice whose singer chose to be credited, the name
for "AI voice based on <name>'s singing, with permission"; null for one not based on a named person or whose singer
chose no credit (the plain AI label), and on a recorded guide. An AI guide's
`credit` and `creditHandle` are null: it is labelled as AI wherever it is credited or chosen, never as a singer.

- **Off** (for the person asking): no AI guide anywhere in the app's API (`templates.catalogue`, `templates.show`),
  admins included; AI guides are seen only in Admin (`admin.beta.guides.list`, `admin.aiVoices.list`).
- **On:** an AI guide is sent only for a part with no published recorded voice, only once its voice's consent is
  recorded, and only once Hillel has approved it (`admin.aiGuides.*`: a new AI guide starts pending). It's the part's default (`guide`; `default: true` in `versions`) and never the default over a recorded
  one.
- **A real voice replaces it:** publishing a recorded take for the part retires its AI guide at once (gone from the
  answer and from the CDN).
- **Never carried over:** a new template version starts with no AI guides (recorded ones carry over as before).
- **Counts for nothing a real voice does:** `hasRealGuide`, `wantsVoice` and `voices.wanted` count recorded voices
  only, so an AI part is still wanted; an AI part earns no XP, is never in a showreel, and never plays where only
  recorded voices play (a page's `realOnly` player).
- **Counts:** `counts.create` takes `ai_heard` (once per playback start in which at least one AI part sings: Sing, the
  studio, a lesson, Home's preview, a song or part page) and `choir_teaser` (the site's "Hear yourself as a choir"
  button, behind `own_choir_teaser`); the server counts `ai_replaced` itself when a real take retires an AI guide.
- **Admin:** `admin.beta.guide.json` carries `source` and `aiVoice` (`{ id, name }` or null); an AI guide is retired
  with `admin.beta.guides.delete`, as any guide is removed.

#### `admin.aiVoices.list`

Every AI voice, newest first: its label name, who it's based on, whether they chose to be named on the label
(`credited`), their consent (null until recorded: until then its
guides never leave Admin), active or withdrawn, and its live AI guides (for the withdraw modal to name exactly what
goes). Voices are added, and consent recorded, by artisan commands (`app:ai-voice:add`, `app:ai-voice:consent`, the credit choice with the consent), not in Admin. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.aiVoices.list.json` | `admin.aiVoices.list.200.json` |

#### `admin.aiVoices.withdraw`

The singer took back their consent, or Hillel took the voice down: every AI guide it sang is retired at once and purged
from the CDN, its stored masters deleted, and the worker refuses it from then on (`voice_withdrawn`). Can't be undone:
a voice coming back is a new voice with a new consent. `meta.retired` is how many guides went. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.aiVoices.withdraw.json` | `admin.aiVoices.withdraw.200.json` |
| 404 | `not_found` | `error.json` | `admin.aiVoices.withdraw.not_found.json` |
| 409 | `already_withdrawn` | `error.json` | `admin.aiVoices.withdraw.already_withdrawn.json` |

#### `admin.aiGuides.list`

The review queue (docs/ai-voices-build-plan.md, phase 1c): the AI guides of each song's current version in one review
state, by song (by title). **Request:** `?status=pending` (the default), `approved` or `rejected`. Each part: its id (the
AI upload's, which approve and reject name, and which stays when a rejected guide's file is gone), its voice, its
`recording` to play (null once rejected), the voices lane's `checks` and `renderer` as the worker sent them, and the
review (`note` is why it was rejected). Play it beside the written part from `templates.show` (admins get every song).
`meta.counts` is how many are in each state, for the tabs.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.aiGuides.list.json` | `admin.aiGuides.list.200.json` |

#### `admin.aiGuides.approve`

Approve parts: they reach the app and the site (with `ai_voices` on). **Request:** `{ "ids": ["Up1Sop", "Up1Alt"] }`:
exactly the parts the reviewer saw (a song's Approve all sends that song's shown ids), so a part that arrived after the
list loaded is never approved unheard. Parts not pending are skipped; `approved` is how many it changed.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.aiGuides.approve.json` | `admin.aiGuides.approve.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.aiGuides.approve.validation_failed.json` |

#### `admin.aiGuides.reject`

Reject parts, pending or approved: each guide is retired at once (its file deleted and purged from the CDN), and the
part goes back on the voices lane's list (`worker.ai.catalogue`'s `todo`) with the note. In sudo, as withdrawing and
retiring are (it deletes files). **Request:** `{ "ids": [..], "note": "Flat on the low B flats" }`: the parts the
reviewer saw; `note` 1 to 500 characters. Parts already rejected are skipped; `rejected` is how many it changed.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `admin.aiGuides.reject.json` | `admin.aiGuides.reject.200.json` |
| 422 | `validation_failed` | `error.json` | `admin.aiGuides.reject.validation_failed.json` |

### Hear yourself as a choir

Track B, phase 3 (docs/ai-voices-build-plan.md), behind `own_choir` (`auth.config`'s `ownChoir`, read for the account):
a singer records about 30 seconds singing along to one part of a song, and later hears every part of that song in their
own voice, labelled as AI. **Their voice, kept for them** (Hillel, 2026-11-20: "i think we shoud store a model to make
it easier"): the renderer prepares a short reference from their first clip, and only that is kept, privately in their
account (`voice`), so their next songs need no new recording; only they can use it, only for their own songs. The raw
clip is still deleted the moment its song finishes. The voice is deleted at once on `ownChoir.voice.delete`, with the
account, or after 12 months unused (config `own_choir.voice_months`). A finished track is a full outcome; learning is
an option. The parts are private to the
singer (signed URLs for 2 hours; the app keeps them in its guides store to play offline). The terms are
`beta.agreement.show?for=own_choir`, English only, the short version first. **Quotas** (config `own_choir`): one free
song ever, 20 a month with Plus, 5 a day for everyone; a failed song gives its place back. **Failures:** `bad_clip` (not
the audio declared), `clip_unusable` (the singing fits too few of the part's notes: sing along clearly and try again),
`gates_failed` (a part failed the pitch checks), `render_failed` (the renderer failed), `reference_gone` (their saved
voice was deleted while the song was being made), `expired` (never finished).
**Counts:** `own_choir_heard`, `own_choir_sing`, `own_choir_shared` and `own_choir_replaced` from the app;
`own_choir_download` (the finished track saved from the device, "(with AI voices)"); `own_choir_requested`,
`own_choir_ready`, `own_choir_again` (a song made from a saved voice: a singer back for more) and `own_choir_own` (a song of
their own from the creator) by the server. A song made with these parts is shared as any song is, its parts named in
`harmonies.create`'s `choirParts` and credited on its page as AI in the sharer's voice. While `own_choir` is off for this person, every
operation answers `404 not_found`, except `ownChoir.show` (`data: null` with nothing kept), and a singer with anything
kept (consent, a voice, a song) can still read it and delete it (`ownChoir.requests.delete`, `ownChoir.voice.delete`, `ownChoir.delete`), whatever the
switch. **What counts toward the quotas:** every song that reached the renderer, made, deleted after, or failed through
something the singer could cause (`clip_unusable`, `reference_gone`); and every song waiting for it. A song gives its
place back to the free and monthly allowances only when it never reached the renderer (never sent, a clip that failed
its check, deleted before its turn) or failed through ours (`render_failed`, `gates_failed`); the daily cap
(`todayLeft`) counts every song that reached the renderer, ours included.

#### `ownChoir.show`

The singer's consent, quota and songs, newest first. A ready song not yet `seen` is the app's in-app notice (never
email). The voice's `clipListen` (since 2026-11-23, Hillel: "useful for people to compare the before/after"): the
singer's original clip, an AAC copy kept with their saved voice, `{ "url", "expiresAt" }` (an hour), or null until the
song that made the voice is ready; theirs alone (a friend's clip is kept with the friend's voice and shown only to
them), deleted with the voice (stop making songs, deleting the voice or the account, a voice unused for months), and in
Download my data. `clipSongs` (since 2026-11-23) lists the tunes a clip may sing, in the order shown, the first the default:
`[{ "templateId", "stopBeat", "songId", "slow", "recommended" }]`, `songId` the song it makes as the free song. Since
2026-11-28 (Hillel: the quick Happy Birthday makes a robotic voice) the recommended slow tune comes first, Amazing
Grace all year, and a clip sent without `clipTemplateId` sings it; a device that already chose a tune keeps it. `slow` marks the slow tunes: when the saved voice's
`clipListen.templateId` isn't one, the app may offer to sing again with the recommended one (a new clip's voice replaces
the kept one once it's ready). Counts (app): `choir_resing_better:shown` and `choir_resing_better:tap`. Each song's `failureDetail`: why its clip couldn't be used (with `clip_unusable`), one of `length`, `quiet`,
`loud`, `noisy`, `notes`, `edge`, `short` (the most fixable first), for its singer alone; null otherwise. The choir wait (since 2026-11-24, Hillel: start the choir after the take, show it while it's made, email when
ready): `ownChoir.requests.create` takes `auto: true` for a take the app started by itself, which waits `holdUntil` (10
seconds, held while they listen back: `ownChoir.requests.hold`, ended by `ownChoir.requests.start`) before the
renderer may take it; deleting a song before `claimedAt` gives everything back. Each song's `queuePosition` (1 is next;
null once taken, while held or on a busy day's wait), `etaMinutes` (roughly, while it waits or is made; null when about
to start), `slow` (past twice its estimate) and `costMinutes` (what it uses of paid Plus's month). When it's ready or
couldn't be made, one email, if the account's `choirEmail` is on (the default; `account.update` sets it, and the email's
one-click unsubscribe turns it off), the song isn't heard (`seen`) yet and AI features aren't off: ten minutes later if
the app looked at it in the last two, so someone watching isn't emailed. No tracking pixel; its link carries only
`ref=choir-email`. Each failed
song's `counted` (since 2026-11-23): whether it counted toward the singer's free song, Plus songs or Plus minutes; false
when it was given back (it never reached the renderer, failed before any GPU work, or failed on our side, `render_failed`
or `gates_failed`, except a gates failure on their own song), so the app says "It didn't count toward your minutes" only
then; null for a song not failed. The daily cap counts every song the renderer worked on either way. Each song's
`failureHints` (since 2026-11-23), with `clip_unusable` and for its singer alone: what the worker's measures say about
fixing it, worked out by the server (config `own_choir.failure_hints`), never the measures: `near` (it came close to
passing: a steady hum, a little quiet, nearly in tune) and `quietSinger` (noise was the reason, but they sang quietly:
louder or closer may fix it) and `noReference` (since 2026-11-24: the notes were the reason, and they sang in another
key or drifted from one, as singing with no starting note does: singing along with the guide may fix it); `[]` when
nothing applies, null otherwise. `voicing` may
be `full`: both octaves, each treble part beside its `-low` twin ("Soprano (low)"), six parts, the pairs 3 dB down in
`settings.sound.balance`; `remakeMinutes.fullStandard` and `fullFine` what a remake in both octaves would use. The clip stops at `stopBeat` (null: the
whole tune): the app sings, and the worker's `clip.data` holds, only the notes starting before it, each unchanged.
Each song's `leadTake` and `canUseRecordingAsLead`: their own recording of the tune as the lead, for the app's Your
recording / You + choir / Full choir and Plus's lead blend (theirs alone; null and false when there's none). The voice's
`clipListen` also gives `templateId`, `sampleRate`, `frames`, `offsetFrames` and `clipTranspose`, to place the clip
under a song it was sung to (`recordingLevel`). Each song's `progress` (since 2026-11-23) gives each of its parts' real state while it's `queued` or `rendering`: `[{ "partKey": "alto", "status": "ready" | "making" | "waiting" }]`, all `waiting` before the renderer claims it, then `making` until that part's render is in; `[]` otherwise (a friend's job lists only their parts). Each song's `canDownload` says whether the app offers Download (Plus, Hillel 2026-11-21); without it, Download
opens the Plus sheet (`billing.checkout`'s `moment` `choir_download`), and listening and sharing stay free. It's a gate
in the app, as MP3 export is, not a lock on bytes: the app mixes the WAV from the parts' private playback links, which
are unchanged, so there's no download endpoint to refuse. **Request:** none. `data` is `null` while `own_choir` is off for this person and they have nothing kept (no
consent, voice or song): Settings asks for everyone signed in, so it never answers 404: `{ "data": null }`.
A song still hidden in the library is listed for staff alone (since 2026-12-23), so nobody is offered a choir of one they can't open.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.show.json` | `ownChoir.show.200.json` |

#### `ownChoir.consent`

Accept the terms. **Request:** `{ "version": 1, "adult": true }`. `409 agreement_changed`: `version` isn't the
current one.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.json` | `ownChoir.consent.200.json` |
| 409 | `agreement_changed` | `error.json` | `ownChoir.consent.agreement_changed.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.consent.validation_failed.json` |

#### `ownChoir.requests.create`

A song in their voice: a library song by its id, or (with `own_choir_songs` on, `auth.config`'s `ownChoirSongs`) one of
their own songs from the creator by its id, hummed or with words they typed (Hillel: "definiety allow typed words, AI
needs to know what to sing"); it must be saved to their account first, and an id the server doesn't hold for them is
`404 not_found`. For a hummed song with no saved voice, the clip can be the humming take itself (`offsetFrames` null
when beat 0 isn't known). With their saved voice, `{ "templateId": "silent-night" }` alone: the request comes back `queued`,
`upload` null (a returning singer). With a new clip, the request and a presigned PUT for it ("Uploads"); the voice
prepared from it replaces their saved one. `409 voice_required`: no saved voice and no clip. `409 song_too_long`: a song with more parts, or a longer part, than
one song may cost to render (config `own_choir.max_parts`, 8, and `max_part_seconds`, 300). **Request** with a clip: `{ "templateId":
"silent-night", "partKey": "alto", "offsetFrames": 24000, "sampleRate": 48000, "frames": 1440000, "bytes": 2880044,
"sha256": "<64 hex>" }`: a 16-bit mono WAV recorded in the app (no file uploads), 5 to 35 seconds (Happy Birthday twice through, with a lead-in and a tail); `partKey` the part
they sang along to (since 2026-11-23 always the tune: the server records the song's melody part, `melody: true` or
else the first, whatever is sent, and the renderer finds the octave they sang it in); `offsetFrames` the clip frame where the song's beat 0 falls (latency removed), or null.
Since 2026-11-23 the clip sings **the voice-capture tune** whatever song is being made (Hillel: "let's go with Happy
Birthday"): a hidden one-part template, Happy Birthday once then For He's a Jolly Good Fellow once, about 30 seconds,
listed nowhere but served by `templates.show`. Optional `clipTemplateId`, the template whose tune the clip sings:
(the free song is the song they sang, Hillel, 2026-11-23: "more expected": on the free plan `templateId` must be
the clip tune's song, `clipSongs[].songId`, Happy Birthday for voice-capture; else `409 free_song_is_your_clip` with
that `songId`; Plus makes any song) one the singer chose from config `own_choir.clip_templates` (Hillel, 2026-11-23): `"voice-capture"` (the default, shown
as Happy Birthday), `"silent-night"`, `"amazing-grace"` or `"joy-to-the-world"`; any other is `422`. Its current
version is recorded. `partKey` and `offsetFrames` then refer to the clip's template (its melody, its beat 0). The words
shown are the words sung ("dear friend" on Happy Birthday's name line). Optional `lead` (Hillel, 2026-11-23: "include your original recording in the final mix as the lead"; not with
`guide: false`, whose tempo drifts against parts rendered on the beat): with a clip of the song's own tune sung right
through ("Sing the whole song"), the whole take, `{ "sampleRate", "frames", "bytes", "sha256", "offsetFrames" }`, a
16-bit mono WAV at most the song's length and 5 seconds; the answer's `leadUpload` is its PUT, and `requests.complete`
waits for both. The clip is still only the first stretch, cut from it on the device: the voice is made from the clip
alone. The take is kept privately with the song as the lead (`leadTake`, levelled to the parts, in the key it was sung
in), deleted with the song or the voice. When a song has a lead (this, or Happy Birthday from the voice-capture clip,
whose first section is the whole song) every part is rendered in the key they sang, so the lead lines up; all of them
are still rendered, the tune too, so the AI lead and theirs can be compared (Hillel: "ALL users should be able to
compare both mixes"). Optional `guide`: `false` when the singer chose no headphones, so nothing played while they sang and they kept the tempo
by eye after a visual count-in (Hillel, 2026-11-23; absent is `true`); `offsetFrames` is still the tune's beat 0. Optional `clipTranspose` (−12 to 12): the semitones
the app moved the tune to the singer's comfortable first note before they sang it (Hillel, 2026-11-23; kept with the
request, and the worker gets the tune transposed). Optional `transpose` (−12 to 12, 2026-12-22): the key the
song is made in, in semitones from the written one (a flight of Fly the Song's), from their saved voice or a clip; when
the song has a lead, the key it was sung in is the song's instead. Each song says its key as `keyShift` in
`ownChoir.show`. Optional `octave` (−12, 0 or 12): the octave the app measured the
clip sung in, against the tune as played. **Guided capture** (since 2026-11-28, the `guided_capture` switch,
auth.config's `guidedCapture`; Hillel: "rework the voice capture"): in place of a tune, the clip may be six held notes,
`clipTemplateId: "voice-capture-guided"` with `guided: { "version": 1, "notes": [six rising MIDI pitches] }` (36 to 84,
each 1 to 12 semitones above the last, from the singer's measured range) and no `clipTranspose`. The clip is the notes as
sung, each "ah" for 1.5 s then "oo" for 1.5 s on its pitch, with 0.6 s of the singer's own recording between notes:
21 s in all (its frames 20 to 22.5 s), beat 0 the first "ah", `offsetFrames` as for a tune. The server labels it for the
worker (tempo 60, "ah" and "oo" as words, a breath before each note); `clipListen.templateId` then says
`voice-capture-guided`. A guided clip sings no song, so the free song is whichever library song they ask for. Refused
(422 on `guided`) while the switch is off. The same `guided` goes on `invites.accept` with a new clip. Counts (app):
`cap_choice:song`, `cap_choice:notes`, `cap_guided_started`, `cap_range_needed`, `cap_part1_done`, `cap_redo:1`,
`cap_back:1`, `cap_song_other` and `cap_sent`. **The low-voice version** (Hillel, 2026-11-23): when the
singer's range (measured, else the clip's tune in that octave, else their saved voice's) suits the song's tune an
octave down better than as written, the song is arranged for a low voice: its treble parts an octave down, tenor and
bass as written (each song's `voicing`, `written` or `low`, in `ownChoir.show`: "Arranged for a low voice"). `403
consent_required`; `403 quota_reached` with `which` (`free`, `month` or `day`); `403 account_required` for a song they
can't start; `409 request_open`: one song at a time; `404 not_found`: no such song or part.

**What it costs (the GPU review, 2026-11-21):** a song costs its part-minutes (each part's last note's end, beat 0 to
it, at the song's tempo, summed over its parts), counted once it reaches the renderer, whatever happens after. Paid
Plus (Stripe, the stores, an invoice) has `own_choir.plus_minutes` part-minutes a month of its own billing, anchored on
the day it renews, never the calendar month (60, the coordinator for Hillel, 2026-11-21):
`403 quota_reached` with `which: "minutes"` and `needed` when the song needs more than is left. Plus not paid for (a
trial, a school code, a coach, a grant) has `own_choir.comped_songs` songs per 30 days (3), `which: "month"`; everyone
else the one free song, `which: "free"`, once per email address ever (dots and `+tags` don't make a new one), and per
Apple or Google account: a keyed one-way hash of each is kept, even after the account is deleted, and the song is
given back only if it never reached the renderer or failed through ours. An own song
is at most `own_choir.max_total_seconds` of singing across its parts (1200, `409 song_too_long`). **The free song needs a
confirmed email** (`403 email_unverified`) from a lasting address (a throwaway one is `422 validation_failed` on
`email`, Settings changes it), and Turnstile before a person's first song when the state's `checkNeeded` is true
(`turnstileToken`, optional otherwise; `403 turnstile_required`, `403 turnstile_failed`). **On a busy day** (renders
across everyone at `own_choir.daily_part_minutes`) the request is still made, `queued`, with `startsAfter` tomorrow, and
the state's `busyToday` says so first; paid Plus is rendered first.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `ownChoir.requests.create.json` | `ownChoir.requests.create.201.json` |
| 403 | `consent_required` | `error.json` | `ownChoir.requests.create.consent_required.json` |
| 403 | `email_unverified` | `error.json` | `ownChoir.requests.create.email_unverified.json` |
| 403 | `turnstile_required` | `error.json` | `ownChoir.requests.create.turnstile_required.json` |
| 403 | `turnstile_failed` | `error.json` | `ownChoir.requests.create.turnstile_failed.json` |
| 403 | `quota_reached` | `error.json` | `ownChoir.requests.create.quota_reached.json` |
| 403 | `account_required` | `error.json` | `ownChoir.requests.create.account_required.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.create.not_found.json` |
| 409 | `free_song_is_your_clip` | `error.json` | `ownChoir.requests.create.free_song_is_your_clip.json` |
| 409 | `request_open` | `error.json` | `ownChoir.requests.create.request_open.json` |
| 409 | `voice_required` | `error.json` | `ownChoir.requests.create.voice_required.json` |
| 409 | `song_too_long` | `error.json` | `ownChoir.requests.create.song_too_long.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.requests.create.validation_failed.json` |

#### `ownChoir.requests.complete`

The PUT is done: size and SHA-256 checked (`409 upload_incomplete`, `409 upload_mismatch`: send it again), then
`queued`; its audio is checked in a job (`failed`, `bad_clip`). Called again past `uploading`, it answers as it is.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.request.json` | `ownChoir.requests.complete.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `ownChoir.requests.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `ownChoir.requests.complete.upload_mismatch.json` |

#### `ownChoir.requests.seen`

They opened a ready song: the notice goes. **Request:** none.

For a song you joined (choir together), it marks your parts seen (the member's `seen`).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.request.json` | `ownChoir.requests.seen.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.seen.not_found.json` |

#### `ownChoir.requests.hold`

While they listen back to a take the app started by itself (`auto`, docs: the choir wait, 2026-11-24): the renderer
may not take the song before `holdUntil`, now 5 seconds from now, never past 2 minutes from when it was asked for. The
app sends it every 4 seconds while they listen and stops when they stop, so it's taken about 5 seconds later.
**Request:** none. `409 claimed`: the renderer has taken it (a stop now still counts).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.request.json` | `ownChoir.requests.hold.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.hold.not_found.json` |
| 409 | `claimed` | `error.json` | `ownChoir.requests.hold.claimed.json` |

#### `ownChoir.requests.start`

Start now: the hold ends (`holdUntil` null) and the renderer may take it next. **Request:** none. `409 claimed`: it's
already taken.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.request.json` | `ownChoir.requests.start.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.start.not_found.json` |
| 409 | `claimed` | `error.json` | `ownChoir.requests.start.claimed.json` |

#### `ownChoir.requests.sound`

Choir settings' mix (Hillel, 2026-11-23: "visible to all but only paid users can use it"): saved at once, free (no
minutes, no GPU), applied by the app when it plays and exports the song. **Request:** `{ "sound": { "room": "dry" |
"small" | "hall" | "chapel", "balance": [{ "partKey", "db" }], "leadBlend": 0..1 | null, "recordingLevel": −24..0 | null
} }`: `balance` one entry per part (−12 to 6 dB; a part left out is 0); `leadBlend` within You + choir, 0 their real
take as the lead, 1 the AI tune, null as the view says; `recordingLevel` their original clip under the choir, null off.
The song as it now is. `403 plus_required` without Plus; the owner's songs only (`404` otherwise). A song with no room
saved plays in `small` (since 2026-11-24, Hillel: "small room should be the default reverb"; it was `hall`).
`settings.soundSaved` (since 2026-11-24) is false while nothing was saved for the song, so the app can play it in the
singer's remembered room (Hillel: "remember the users choice automatically") and save that.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.request.json` | `ownChoir.requests.sound.200.json` |
| 403 | `plus_required` | `error.json` | `ownChoir.requests.sound.plus_required.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.sound.not_found.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.requests.sound.validation_failed.json` |

#### `ownChoir.requests.remake`

Choir settings' singing, applied by making the song again in the singer's saved voice. **Request:** `{ "sung": {
"vibrato": "none" | "light" | "natural" | "strong", "variation": "steady" | "natural" | "loose" (since 2026-11-23, Hillel:
in place of humanize; an older app's `humanize` 0..3 alone is still read as both, one release), "voicing": "auto" | "low" | "high" | "written", "breaths": "legato" | "natural", "quality": "standard"
| "fine", "ensembleTiming": "tight" | "natural" | "loose", "pitchSpread": "off" | "subtle" | "wide" } }` (`auto` voicing:
the low-voice version when their range suits it). It's charged like a new song, its part-minutes, and `fine` at its
real GPU cost (config `own_choir.fine_factor`, 2; Hillel: "make sure limits align with our costs"): `remakeMinutes`
says what each would use. The song keeps playing as it is, with `remake` showing its progress; when the remake is made
its parts replace the old ones and `remake` goes back to null (a failed remake shows `failed` until the next, and
charges nothing it didn't render). Only the owner's parts are made again: a friend's parts stay theirs. `202` with the
song; `403 plus_required`; `403 quota_reached` as `ownChoir.requests.create`; `409 remake_running` while one is on its
way; `409 voice_required` when their saved voice is gone.

| Status | Code | Schema | Example |
|---|---|---|---|
| 202 |  | `ownChoir.request.json` | `ownChoir.requests.remake.202.json` |
| 403 | `plus_required` | `error.json` | `ownChoir.requests.remake.plus_required.json` |
| 403 | `quota_reached` | `error.json` | `ownChoir.requests.remake.quota_reached.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.remake.not_found.json` |
| 409 | `remake_running` | `error.json` | `ownChoir.requests.remake.remake_running.json` |
| 409 | `voice_required` | `error.json` | `ownChoir.requests.remake.voice_required.json` |

#### `ownChoir.requests.download`

A made song's parts at full quality, for Download (the app mixes the WAV from them): Plus only, as `canDownload` says
(`403 plus_required`). The parts the state lists (`parts[].url`) are a listening copy since 2026-11-21 (the billing
review: 64 kbps mono AAC), so Download is a lock on bytes, not only a button. Each link lasts 5 minutes: fetch at once.
**Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.requests.download.json` | `ownChoir.requests.download.200.json` |
| 403 | `plus_required` | `error.json` | `ownChoir.requests.download.plus_required.json` |
| 404 | `not_found` | `error.json` | `ownChoir.requests.download.not_found.json` |

### A choir with friends (behind `own_choir_together`, per account)

docs/choir-together-plan.md: a ready choir song's owner invites friends by link; a friend agrees and records 30
seconds (or uses their saved voice); the parts their voice suits better are made again in it (`ChoirAssign`: each
part's sung time inside each voice's range, the measured range from the range check or the part they sang along to
widened two semitones; the highest wins, a tie stays with the owner). The owner's own render of every part is kept and
plays again whenever a friend's goes. **The owner pays**: a friend's parts cost the owner's part-minutes once their job
reaches the renderer (`waiting_minutes` until there are enough); the free song includes one friend; with Plus up to
7, never more than the song's parts minus one (config `own_choir.together`). A friend spends nothing and keeps their
own free song. A friend's voice sings only their parts in that one song; the owner never gets it; the clip makes the
friend's own saved voice. While the switch is off for the person, every operation here answers `404 not_found` and
`ownChoir.show`'s `voices`, `members` and `joined` are empty, `invite` null. Leaving, being removed, deleting their
voice or account removes a friend's renders (files gone, the owner's play again); the owner deleting the song deletes
it for everyone. Exports already made can't be recalled.

#### `ownChoir.invites.create`

The owner of a ready song invites a friend: a link used once, for 14 days, revocable (`ownChoir.invites.delete`), its
token kept only as a hash and shown only now. **Request:** `{ "parts": ["soprano", "alto"] }` (optional): the parts
the invite names, the song's own (`422` otherwise), by default `invite.parts` (those that sit high or low for the
owner). **A friend only ever sings some of the named parts, never another** (the UX review, 2026-11-22).
`403 plus_required` past the free song's one friend; `409 not_ready` before the song is ready; `409 choir_full` at
the cap (parts minus one, or 7); `429 rate_limited` (30 invites a day an account).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `ownChoir.invites.create.json` | `ownChoir.invites.create.201.json` |
| 403 | `plus_required` | `error.json` | `ownChoir.invites.create.plus_required.json` |
| 404 | `not_found` | `error.json` | `ownChoir.invites.create.not_found.json` |
| 409 | `not_ready` | `error.json` | `ownChoir.invites.create.not_ready.json` |
| 409 | `choir_full` | `error.json` | `ownChoir.invites.create.choir_full.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.invites.create.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `ownChoir.invites.create.rate_limited.json` |

#### `ownChoir.invites.delete`

The owner takes back an invite not yet used. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `ownChoir.invites.delete.not_found.json` |

#### `ownChoir.invites.show`

The invite as the friend opening it sees it, signed in or not: the song, the owner's first name, the parts it names
and `yourParts`, exactly the ones your voice would sing: from your measured range, else (`?useSavedVoice=1`) the range
your saved voice actually sang, else (since 2026-11-23, a friend sings the tune too) the tune's range in the octave the
app measured on the take still on the device (`?partKey=<the melody>&octave=-12`, `0` or `12`, and `&clipTemplateId=`
as in `ownChoir.requests.create`, voice-capture by default, with `&clipTranspose=`: the tune's range is the clip
template's melody, transposed),
the song as it is (its listening copy, 2 hours) and, for the owner's own song, its words with `wordsSha`. A used,
expired or revoked link answers only its `status` and `expiresAt` (`title`, `templateId` and `owner` null, nothing
else), so a link that went round tells nobody whose song it was. `404 not_found`: no such link (or the switch is
off for its owner). Counts `own_choir_invite_opened`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.invites.show.json` | `ownChoir.invites.show.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.invites.show.not_found.json` |

#### `ownChoir.invites.accept`

The friend joins, signed in, with the own-choir terms accepted (`403 consent_required`; `ownChoir.consent` first) and
18 or over (`403 adult_required`), a confirmed email (`403 email_unverified`). **Request:** `{ "parts": ["soprano",
"alto"], "showName": false, "wordsSha": "<from show, for an own song>", "useSavedVoice": true }`, `parts` the exact
`yourParts` the friend saw and agreed to, with a new clip its `octave`, `clipTemplateId`, `clipTranspose` and `guide` as in `invites.show` and `ownChoir.requests.create` and `partKey` the melody
(the take is uploaded only after the yes) (`409 parts_changed` when they're no longer what their voice would sing:
show again; `403 plus_required` or `409 choir_full` when the song's friends are full by then, checked under the owner's
lock), or a new clip's fields as `requests.create` takes
them (`partKey`, the part they sang along to; `offsetFrames`, `sampleRate`, `frames`, `bytes`, `sha256`), answering the
member and a presigned upload ("Uploads"), then `ownChoir.members.complete`. `409 invite_closed` (used, expired or
revoked); `409 own_song` (the owner's own link); `409 already_member`; `409 voice_required` (`useSavedVoice` with no
saved voice); `409 words_changed` (an own song whose words are no longer those agreed: show again); `429 rate_limited`
(joining 5 choirs a day at most). A friend's parts are some of the invite's named parts, never another: those their voice
suits better than the owner's, among those no other friend has (`yourParts`). They're fixed when they join and only
ever shrink (a friend leaving or a part going), never grow, without a new yes.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `ownChoir.invites.accept.json` | `ownChoir.invites.accept.201.json` |
| 403 | `consent_required` | `error.json` | `ownChoir.invites.accept.consent_required.json` |
| 403 | `adult_required` | `error.json` | `ownChoir.invites.accept.adult_required.json` |
| 403 | `email_unverified` | `error.json` | `ownChoir.invites.accept.email_unverified.json` |
| 403 | `plus_required` | `error.json` | `ownChoir.invites.accept.plus_required.json` |
| 404 | `not_found` | `error.json` | `ownChoir.invites.accept.not_found.json` |
| 409 | `invite_closed` | `error.json` | `ownChoir.invites.accept.invite_closed.json` |
| 409 | `own_song` | `error.json` | `ownChoir.invites.accept.own_song.json` |
| 409 | `already_member` | `error.json` | `ownChoir.invites.accept.already_member.json` |
| 409 | `voice_required` | `error.json` | `ownChoir.invites.accept.voice_required.json` |
| 409 | `words_changed` | `error.json` | `ownChoir.invites.accept.words_changed.json` |
| 409 | `parts_changed` | `error.json` | `ownChoir.invites.accept.parts_changed.json` |
| 409 | `choir_full` | `error.json` | `ownChoir.invites.accept.choir_full.json` |
| 422 | `validation_failed` | `error.json` | `ownChoir.invites.accept.validation_failed.json` |
| 429 | `rate_limited` | `error.json` | `ownChoir.invites.accept.rate_limited.json` |

#### `ownChoir.members.complete`

The friend's clip is uploaded: checked as a song's clip is, then their parts are queued (`on_its_way`, or
`waiting_minutes`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `ownChoir.member.json` | `ownChoir.members.complete.200.json` |
| 404 | `not_found` | `error.json` | `ownChoir.members.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `ownChoir.members.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `ownChoir.members.complete.upload_mismatch.json` |

#### `ownChoir.members.delete`

A friend leaves, or the owner removes them: their renders in this song are deleted and the owner's play again (no
render), and every share of the owner's that held their parts is taken down (the owner's `left` notice says to share
it again). Their saved voice stays theirs. Works whatever the switch, as does listing `joined` and `members`: a singer
can always see and leave what they're in. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `ownChoir.members.delete.not_found.json` |

#### `ownChoir.requests.delete`

A song and its parts gone (its clip too, if still there). It still counts toward the quota: only a failed song gives its
place back. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `ownChoir.requests.delete.not_found.json` |

#### `ownChoir.voice.delete`

Their saved voice deleted at once, and a held one with it; the songs already made stay. A song being made from it fails
`reference_gone`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 404 | `not_found` | `error.json` | `ownChoir.voice.delete.not_found.json` |

#### `ownChoir.voice.useNew`

**A re-recording is never silently thrown away** (since 2026-11-29, with ai-design and ai-modal): a new take whose voice
ranks below the saved one (`voiceScore`: higher `fit` first, within 0.02 counting as equal, then quieter rests, within
2 dB counting as equal; a tie, or a saved voice with no score, goes to the new take) leaves the saved voice in place
and holds the new one (`voice.held`), and the song that came with it is made from the better, the saved one
(`voiceKept: "earlier"` on that request). An unusable new take on a singer with a saved voice makes the song from the
saved voice too (`voiceKept: "earlier"`, with `clipDetail` saying why, the same values as `failureDetail`). This makes
the held voice their saved one, deleting the earlier one; songs already made keep their parts, and later songs (and a
Plus remake) use it. The held voice lives until this, the next take's voice, or `ownChoir.voice.delete`. **Request:**
none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 409 | `no_held_voice` | `error.json` | `ownChoir.voice.useNew.no_held_voice.json` |

#### `ownChoir.delete`

Everything: every song, part and clip, their saved voice, and the consent. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |

### The AI voices worker

How the voices lane's batch renderer reaches the server (docs/ai-voices-build-plan.md, phase 1). Not the apps':
`web/js/api.js` has no functions for these, and the app's contract test reads only the first operations table, above.

| Operation | Method and path | Who | Since |
|---|---|---|---|
| `worker.ai.needs` | `GET /api/worker/ai/needs` | The AI voices worker | AI voices |
| `worker.ai.catalogue` | `GET /api/worker/ai/catalogue` | The AI voices worker | AI voices |
| `worker.choir.claim` | `POST /api/worker/choir/claim` | The AI voices worker | Own choir |
| `worker.choir.parts.create` | `POST /api/worker/choir/jobs/{id}/parts` | The AI voices worker | Own choir |
| `worker.choir.parts.complete` | `POST /api/worker/choir/parts/{id}/complete` | The AI voices worker | Own choir |
| `worker.choir.jobs.finish` | `POST /api/worker/choir/jobs/{id}/finish` | The AI voices worker | Own choir |
| `worker.choir.jobs.extend` | `POST /api/worker/choir/jobs/{id}/extend` | The AI voices worker | Own choir |
| `worker.choir.status` | `POST /api/worker/choir/status` | The AI voices worker | Own choir |
| `worker.choir.references.create` | `POST /api/worker/choir/jobs/{id}/reference` | The AI voices worker | Own choir |
| `worker.choir.references.complete` | `POST /api/worker/choir/references/{id}/complete` | The AI voices worker | Own choir |
| `worker.ai.uploads.create` | `POST /api/worker/ai/uploads` | The AI voices worker | AI voices |
| `worker.ai.uploads.complete` | `POST /api/worker/ai/uploads/{id}/complete` | The AI voices worker | AI voices |
| `worker.ai.uploads.show` | `GET /api/worker/ai/uploads/{id}` | The AI voices worker | AI voices |

- **Auth:** `Authorization: Bearer <token>`, kept only in the server's env, never in the database or the repo: the
  catalogue's (`worker.ai.*`, `AI_WORKER_TOKEN`) and the choir jobs' own (`worker.choir.*`, `AI_CHOIR_TOKEN`), so neither
  opens the other (a batch machine with the catalogue's token can never claim a user's private clip). Set to the same value,
  neither API opens (`404`) until they differ. No session, cookie or CSRF. With no token set (or one
  shorter than 32 characters) every worker route answers `404 not_found`: the API is off. A missing or wrong token is
  `401 unauthenticated`. Limited (`ai-worker`).
- **Not behind `ai_voices`:** the worker makes guides while the switch is off; they stay in Admin until it's on.
- **Answers** are as the app's (the envelope, Sqids, camelCase, the error shape); `404 not_found` for a song, version,
  part, voice or upload that isn't there.

#### `worker.ai.needs`

What a song's current version still needs. **Request:** `?template=<slug>` (required: one song at a time). The song
must be an official, reviewed song. `data.data` is the version's `template.json` exactly as stored, to render from.
Each part says whether a recorded voice is published (`hasRealGuide`), its AI guide on this version if any
(`aiGuide`, with its `review`: pending or approved), the newest AI upload still on its way (`pending`), and `wanted`: true whenever no recorded voice sings
it, even with an AI guide (a new upload replaces it). `meta.voices` is every AI voice, `active: false` once withdrawn
(never render with it; its reference and renders are deleted), `licensed: false` while its singer hasn't accepted the AI
voice licence's current terms (don't render with it yet; keep its reference).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.ai.needs.json` | `worker.ai.needs.200.json` |
| 404 | `not_found` | `error.json` | `worker.ai.needs.not_found.json` |
| 422 | `validation_failed` | `error.json` | `worker.ai.needs.validation_failed.json` |

#### `worker.ai.catalogue`

Every official, reviewed song's current version and what each part still needs, without the notes (`worker.ai.needs`
has them, per song), for the catalogue runner (phase 1c). Each part: its `range` (MIDI) and `seconds` (beat 0 to its
last note's end) to choose a voice and estimate the cost; `aiGuide` with its `review` (pending or approved); `pending`,
the newest upload on its way; `rejected`, its newest render if Hillel rejected it (with his note); and `todo`: no
recorded voice, no AI guide pending or approved, nothing in flight. A new template version lists its parts afresh (AI
guides are never carried over). `meta.voices` as in `worker.ai.needs`: every AI voice ever, withdrawn ones with
`active: false` (purge what you hold of them). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.ai.catalogue.json` | `worker.ai.catalogue.200.json` |

#### `worker.choir.claim`

The next queued song in a singer's voice (track B), or `204` when none waits. It carries a `clip` (a new
clip: prepare a reference from it and send it with `worker.choir.references.create`) or a `reference` (their saved voice,
prepared before, with your own `meta`), or both (since 2026-11-29): a new clip from a singer with a saved voice, whose
`reference.voiceScore` (null for a voice made before scores) lets `worker.choir.references.complete` rank them. With
both, render from the one complete's `voiceUsed` names (fetch the saved one only on `saved`); and if the clip is
unusable, send no reference, render from the saved voice, and finish with `failed: null` and `clipUnusable`. `claim` is this claim's token: every call on the job sends it (`"claim":
"<token>"`), and one with a missing or stale token is `409 job_not_claimed` (another worker may have it now). A claim lasts 20 minutes; a job not
finished by then goes back to the queue, at most twice, then fails (`render_failed`). The clip's link lasts 30 minutes;
delete everything you held once you post `finish`. `own`: the singer's own song (no gates re-render: finish
`gates_failed`). `settings` (Plus's choir settings; unset, `ensembleTiming`, `vibrato` and `variation` are `natural` since 2026-11-23 and the rest today's sound): `vibrato`, `variation` (natural variation: the wander, glides into notes, how each part's singer differs), `humanize` 0 to 3 (older workers only, one release, derived from vibrato), `breaths`, `quality`
(`fine`: 64 steps), `ensembleTiming`, `pitchSpread`; seeded from the song and part, so a remake comes out the same. `voicing` (`written` or `low`) and `shifts` (`[{ "partKey", "shift" }]`, each part's octave shift, −12 or 0): a low-voice song's
`data` is already transformed (treble parts an octave down, octaves only so every chord tone is kept, a moved note that
would fall below the bass sounding with it kept at pitch); render `data` as given, and the gates check it as given. A `clip` names the template its singer sang (since 2026-11-23 voice-capture by default, whatever song
is being made): `template`, `version` and `data`, that template.json as sung (each part's notes starting before its
`stopBeat` in `ownChoir.show`'s `clipSongs`, each moved by `transpose` semitones, the singer's first note, and otherwise
unchanged), `part` its melody. Prepare the
reference against the clip's `data`, and render the song's `data` as always. `guide`: `false` when it was sung with no
headphones, the tempo kept by eye (align it phrase by phrase). The singer sings the words shown. Paid Plus is claimed first; past the day's renders across everyone (`own_choir.daily_part_minutes`)
nothing more is claimed until tomorrow (`204`). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.choir.claim.json` | `worker.choir.claim.200.json` |
| 204 | | | |

#### `worker.choir.parts.create`

Start sending one rendered part, as `worker.ai.uploads.create` does (the same `sampleRate: 48000`, `frames`, `bytes`,
`sha256`, `checks` and `renderer`; `part` one of the job's; and the job's `claim`). `409 job_not_claimed`: the claim ended (another worker may
have it).

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `worker.choir.parts.create.json` | `worker.choir.parts.create.201.json` |
| 404 | `not_found` | `error.json` | `worker.choir.parts.create.not_found.json` |
| 409 | `job_not_claimed` | `error.json` | `worker.choir.parts.create.job_not_claimed.json` |
| 422 | `validation_failed` | `error.json` | `worker.choir.parts.create.validation_failed.json` |

#### `worker.choir.parts.complete`

The PUT is done: checked and encoded as a private part for that singer only. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.choir.part.json` | `worker.choir.parts.complete.200.json` |
| 404 | `not_found` | `error.json` | `worker.choir.parts.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `worker.choir.parts.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `worker.choir.parts.complete.upload_mismatch.json` |

#### `worker.choir.jobs.finish`

The job is done (with the job's `claim`): `{ "failed": null }` once every part is in (`409 parts_missing` otherwise), or `{ "failed":
"clip_unusable" }`, `gates_failed`, `render_failed` or `reference_gone`. With `gpuSeconds` (optional, 0 or more): this
claim's GPU time so far, every render counted whatever its outcome (the largest sent for a claim is kept; a job's
claims are summed). The server deletes the clip at once either way
(a reference sent with the job stays as their saved voice). With `failed: "clip_unusable"` only, `detailNumbers`
(optional, since 2026-11-23): the measures behind its `detail`, for Admin > Choir to tune the checks, as
`[{ "name": "snrDb", "value": 8.5 }]`: at most 16, each `name` a short identifier (a letter, then letters, digits or
`_`, 32 at most, each once) and `value` a finite number; 2 KB at most in all. Numbers only, never audio or text from the
take. Sent with any other `failed`, or malformed: `422`. `clipUnusable` (since 2026-11-29: `{ "detail": "quiet",
"detailNumbers": [...] }`, the same values and rules) with `failed: null`, only on a job that also carried a saved
reference, when its new clip couldn't be used and the song was made from the saved voice; `422` on any other job.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.choir.jobs.finish.json` | `worker.choir.jobs.finish.200.json` |
| 404 | `not_found` | `error.json` | `worker.choir.jobs.finish.not_found.json` |
| 409 | `job_not_claimed` | `error.json` | `worker.choir.jobs.finish.job_not_claimed.json` |
| 409 | `parts_missing` | `error.json` | `worker.choir.jobs.finish.parts_missing.json` |
| 422 | `validation_failed` | `error.json` | `worker.choir.jobs.finish.validation_failed.json` |

#### `worker.choir.jobs.extend`

Keep the claim while its renders run: every 5 minutes or so, `{ "claim": "<token>", "gpuSeconds": 123.4 }`. The claim's
20 minutes start again from now (`claimSeconds`). `409 job_not_claimed`: stop and cancel the renders; `409
claim_limit`: a claim never lasts past 60 minutes from when it was claimed (finish it, or let it go).

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.choir.jobs.extend.json` | `worker.choir.jobs.extend.200.json` |
| 404 | `not_found` | `error.json` | `worker.choir.jobs.extend.not_found.json` |
| 409 | `job_not_claimed` | `error.json` | `worker.choir.jobs.extend.job_not_claimed.json` |
| 409 | `claim_limit` | `error.json` | `worker.choir.jobs.extend.claim_limit.json` |
| 422 | `validation_failed` | `error.json` | `worker.choir.jobs.extend.validation_failed.json` |

#### `worker.choir.status`

The worker paused at its own spending ceiling, or free again: `{ "paused": "daily_ceiling" | "monthly_ceiling" | null,
"spentTodayUsd": 5.02, "spentMonthUsd": 41.7, "limitDayUsd": 5, "limitMonthUsd": 100 }`, once when it pauses and once
when it's free. Admin shows the last, and is told once when it pauses.

| Status | Code | Schema | Example |
|---|---|---|---|
| 204 | | | |
| 422 | `validation_failed` | `error.json` | `worker.choir.status.validation_failed.json` |

#### `worker.choir.references.create`

On a job with a `clip` (`409 no_clip` otherwise): send the reference prepared from it. **Request:** `{ "claim": "<token>", "sampleRate":
24000, "frames": 480000, "bytes": 960044, "sha256": "<64 hex>", "meta": { ... }, "octave": -12, "sungRange": [48, 65] }`:
a 16-bit mono WAV; `meta` your own JSON, at most 64 KB, given back with the reference on later jobs; `octave` (optional:
−12, 0 or 12) the semitones the clip was sung from the written tune; `sungRange` (optional: `[low, high]`, MIDI 20 to
110, the octave applied) the notes actually sung in the stretch the voice was cut from; `voiceScore` (optional, since
2026-11-29: `{ "fit": 0.86, "noiseBelowDb": 31.5, "seconds": 18.2 }`) that stretch's numbers, `fit` 0 to 1 (its share of
time on the written notes), `noiseBelowDb` 0 to 120 (how far its rests sit below the singing), `seconds` 0 to 60. All are kept with the voice:
its range for a choir with friends, and a check on the octave the app measured. Optional, for the singer and the anonymous counts (2026-11-23): `detail`
with `failed: "clip_unusable"`, one of `length`, `quiet`, `loud`, `noisy`, `notes`, `edge`, `short` (the most fixable
first); `level`, the take's singing level, `quiet` (under −35 dBFS), `ok` or `loud` (over −6 dBFS or clipped);
`partTries` `[{ "partKey", "tries" }]`; `gateFailures` `[{ "partKey", "reason", "cents"? }]`, every gate failure on
the way, a retry's too (`pitch`, `measured`, `shift`, `rest`, `clicks`, `length`, `broken`), with `cents` (since
2026-11-24, optional) the worst notes' distance from pitch, at most 3, signed (minus is flat), worst first, each from
-1200 to 1200; and `partWorst` (since 2026-11-24, optional) `[{ "partKey", "cents" }]`, at most 8: each part's worst
notes as made, the same shape. Counted as numbers per day; the numbers are kept with the song for Admin > Choir
(`admin.choir.show` `gateNumbers`), numbers only.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `worker.choir.references.create.json` | `worker.choir.references.create.201.json` |
| 404 | `not_found` | `error.json` | `worker.choir.references.create.not_found.json` |
| 409 | `job_not_claimed` | `error.json` | `worker.choir.references.create.job_not_claimed.json` |
| 409 | `no_clip` | `error.json` | `worker.choir.references.create.no_clip.json` |
| 422 | `validation_failed` | `error.json` | `worker.choir.references.create.validation_failed.json` |

#### `worker.choir.references.complete`

The PUT is done: size, SHA-256 and format checked, and it becomes the singer's saved voice, replacing the old one,
unless the job also carried a saved reference that ranks above it (`ownChoir.voice.useNew` says how): then it's held
for the singer's choice and the saved voice stays. `voiceUsed`: `new` or `saved`, the one to render this job's song
from: `saved` exactly when the reference's `status` is `held`, else `new` (promised to ai-modal). **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.choir.reference.json` | `worker.choir.references.complete.200.json` |
| 404 | `not_found` | `error.json` | `worker.choir.references.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `worker.choir.references.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `worker.choir.references.complete.upload_mismatch.json` |

#### `worker.ai.uploads.create`

Start sending a checked master: a presigned PUT for the WAV ("Uploads", above). **Request:**

```json
{ "versionId": "Tv8Sn2", "part": "tenor", "voice": "Vc9Tn2", "sampleRate": 48000, "frames": 3024000,
  "bytes": 6048044, "sha256": "<64 hex>",
  "checks": { "pitchMaxCents": 24.5, "pitchMedianCents": 8.1, "notesMeasured": 41, "notesTotal": 41,
    "notesOver15": 3, "notesOver30": 0, "dropouts": 2, "heldSeconds": 31.2, "durationSeconds": 63.0 },
  "renderer": { "model": "soulx-singer", "codeRevision": "<40 hex>", "weightsRevision": "<40 hex>", "steps": 32,
    "control": "melody", "pitchShift": 0, "reference": "daniella-alto" } }
```

The master is a 16-bit mono WAV at 48000 Hz (`bytes` is the whole file: `44 + frames * 2`, the audio's data chunk
first, then since 2026-11-23 its AI marking, at most 64 KB more: a `LIST`/`INFO` chunk whose `ICMT` is config
`ai_marking.text` and an `iXML` chunk whose `USER` starts `ai_generated=true;`, EU AI Act Article 50; with
`ai_marking.required` on, a master without it fails `unmarked`), at most 10 minutes, its frame 0 at the
template's beat 0. `checks` are the voices lane's gates, stored for Admin: `pitchMaxCents` at most 50 and
`pitchMedianCents` at most 30, and `notesOver30` at most the larger of 2 and 5% of `notesMeasured`, rounded up (since
2026-11-24: one slightly-off note no longer fails a whole part). `renderer.reference` is a short label, never a path or a URL. A part that
already has an AI guide may be uploaded again: the new one replaces it when it's published.

- `409 real_voice_exists`: a recorded voice is published for this part of this version;
- `409 template_changed`: `versionId` isn't the song's current version;
- `403 voice_withdrawn`: the voice was withdrawn;
- `403 licence_changed`: its singer licensed it in the app and hasn't accepted the current terms yet, or has turned AI
  features off (stop; never retry
  until `worker.ai.needs` shows it `licensed` again);
- `422`: the numbers don't add up, or a check or renderer field is missing.

| Status | Code | Schema | Example |
|---|---|---|---|
| 201 |  | `worker.ai.uploads.create.json` | `worker.ai.uploads.create.201.json` |
| 403 | `licence_changed` | `error.json` | `worker.ai.uploads.create.licence_changed.json` |
| 403 | `voice_withdrawn` | `error.json` | `worker.ai.uploads.create.voice_withdrawn.json` |
| 404 | `not_found` | `error.json` | `worker.ai.uploads.create.not_found.json` |
| 409 | `real_voice_exists` | `error.json` | `worker.ai.uploads.create.real_voice_exists.json` |
| 409 | `template_changed` | `error.json` | `worker.ai.uploads.create.template_changed.json` |
| 422 | `validation_failed` | `error.json` | `worker.ai.uploads.create.validation_failed.json` |

#### `worker.ai.uploads.complete`

The PUT is done: the server copies the file to a key no link points at, checks its size and SHA-256 (`409
upload_incomplete`, `409 upload_mismatch`: send it again, then call this again) and answers `processing`. A job then
checks the audio itself (a 16-bit mono WAV at 48000 Hz of `frames`; else `failed` with `bad_audio`) and publishes it
as a guide the way a beta take is (levelled to the guides' loudness, encoded as AAC, on the CDN at an immutable key):
`published` with its `guideId`, retiring the part's earlier AI guide. If a recorded voice was published, the version
replaced or the voice withdrawn meanwhile, it ends `failed` (`real_voice_exists`, `template_changed`,
`voice_withdrawn`, `licence_changed`) and nothing goes up; `publish_failed` if encoding or storage broke after its tries (send it again).
An upload never completed within the hour ends `expired`. Called again past `uploading`, it answers the upload as it
is. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.ai.uploads.complete.json` | `worker.ai.uploads.complete.200.json` |
| 404 | `not_found` | `error.json` | `worker.ai.uploads.complete.not_found.json` |
| 409 | `upload_incomplete` | `error.json` | `worker.ai.uploads.complete.upload_incomplete.json` |
| 409 | `upload_mismatch` | `error.json` | `worker.ai.uploads.complete.upload_mismatch.json` |

#### `worker.ai.uploads.show`

An upload as it is now, to wait for `published` or `failed`. **Request:** none.

| Status | Code | Schema | Example |
|---|---|---|---|
| 200 |  | `worker.ai.uploads.show.json` | `worker.ai.uploads.show.200.json` |
| 404 | `not_found` | `error.json` | `worker.ai.uploads.show.not_found.json` |

## Shared formats

| Schema | What |
|---|---|
| `template.json` | A harmony template (one version), as in `web/templates/*.json` and, from M5, `server/database/templates/`. Both sides check every official template against it |
| `error.json` | Every error response |
| `meta.json` | A list's `meta` (the next page's cursor) |
| `admin.person.json` | Who did something in the admin (a Sqid and a name), or `null` |
| `guide.recording.json` | A voice for one part of one template version, recorded or AI (`source`), with a nullable form at `#/$defs/nullable` |
| `account.json` | The signed-in person's own account |
| `upload.json` | A presigned PUT: the URL, the headers to send, and when it expires |
