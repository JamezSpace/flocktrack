# Attendance

A service type identifies a category of gathering. Each weekly schedule revision belongs to one
series and covers one ISO weekday (1 Monday through 7 Sunday) at local Africa/Lagos times.
Each gathering has a permanent occurrence UUID. A one-off occurrence needs no schedule.
Recurring slots are unique by series and original local date, even after a revision or manual move.

## Historical migration

Deploy migrations 013 and 014 together with the occurrence-aware API during a write pause.
Back up the database and run the migration on a copy first. Each original service code and
stored calendar date becomes one historical occurrence. Unknown codes are retained as inactive
types. Times are unknown, including for Sunday Service. No recurring times are inferred.
Verify canonical totals per original group, registration tasks and duplicate links before reopening writes.
Restore the backup and previous API together if verification fails.

Check-ins reference only the occurrence UUID. Reconciliation preserves both audit rows on a
collision within one occurrence and excludes the duplicate from totals. First-seen dates use
the occurrence's scheduled Lagos date or the historical date for imported records.

## Manual check-in

All paths below are relative to `/api/attendance`. Authenticate with a Firebase ID token.
Check-in starts only on explicit POST to `/occurrences/:id/open`. POST to
`/occurrences/:id/close` ends it permanently. One occurrence can be open across the fellowship.
There is no clock-based opening or closing. Historical, cancelled and superseded entries cannot open.

Attendance managers receive open, close and delegate permissions. PUT or DELETE
`/occurrences/:id/delegations/:operatorId` grants or revokes control for one active check-in operator
and one occurrence. Delegation does not grant configuration, reporting or further delegation rights.

Operators use GET `/current` and POST `/search`, `/check-ins` or `/quick-check-ins`.
Pass `?occurrenceId=<uuid>` to pin a request and reject a stale selection. Without it these routes
target the single manually opened occurrence under a shared lock. No open occurrence yields 409.
GET `/overview` returns the open occurrence or null, plus history. Add the same query parameter
for a specific register. History includes zero-attendance sessions and separates same-day occurrences.
The returned occurrence includes `checkInStatus` (NOT_OPEN, OPEN or CLOSED) and
`closedAt` (stored ISO timestamp or null). Legacy occurrences without lifecycle records
return null for both fields. Late recording requires CLOSED and a recorded closure time,
even for an empty register outside the recent history window.
Registration tasks and reconciliation remain cross-occurrence operations.

GET `/sessions` lists controllable occurrences with times and open state. Managers see all
eligible gatherings. Operators see only their current delegations. An opened occurrence remains
available for manual closure after its scheduled end. Elapsed unopened occurrences cannot open.
The system does not enforce an early-opening window. Only a manager or an explicitly delegated
operator decides when to begin. Admin configuration access alone does not permit check-in control.

## Administrative configuration

Migration 016 grants 12 permissions to ADMIN. The API enforces the corresponding
`attendance.<resource>.<action>` permission through the active identity. For permission names,
use `service_types` in place of the URL segment `service-types`. All routes require authentication.
Create requests return 201. Updates return 200. Invalid inputs return 400, forbidden requests
403, missing detail records 404 and conflicting operations 409.

| Resource | Actions |
| --- | --- |
| `/service-types` | GET list, GET /:id, POST create, PATCH /:id, POST /:id/discontinue |
| `/schedules` | GET list, GET /:id, POST create, POST /:id/revise, POST /:id/discontinue |
| `/occurrences` | GET list, GET /:id, POST create, POST /:id/reschedule, POST /:id/cancel |

Create a type with a lowercase hyphenated code, name and optional description. PATCH accepts
name and description only. A display name is copied to each new occurrence. Discontinuing a
type stops generation and new configuration. Already planned gatherings remain scheduled
until an administrator explicitly cancels them.

For a weekly schedule supply the following fields, replacing the example UUID and dates.

```json
{
  "serviceTypeId": "16828b34-4b58-47c7-a071-31bd8dd57c74",
  "weekday": 7,
  "startTime": "08:00",
  "endTime": "10:00",
  "effectiveFrom": "2030-01-01"
}
```

Weekly slots use same-day 24-hour times. Add another schedule for a different weekday or time.
The revision endpoint accepts the same fields except serviceTypeId. Use the latest revision ID.
The new effective date must be later than its predecessor's start and no earlier than today.
The prior revision ends the preceding day. Discontinuing the latest revision stops its generation
and supersedes its untouched future occurrences.

The API extends the next 56 Lagos calendar days at startup, hourly, and on schedule creation
or revision. A transaction lock on the schedules table serializes calendar writers across replicas.
The database reserves (series_id, original_date) across revisions. Same-date replacements reuse
superseded IDs. A changed weekday creates different slots. Cancelled and manually moved gatherings
keep their original slots. Prior dates, opened sessions and recorded attendance are protected.
Failed revisions roll back both the effective date and occurrence changes. Generation never opens check-in.

POST a one-off occurrence with serviceTypeId, optional name, scheduledStartAt and scheduledEndAt.
Use ISO timestamps with an explicit offset, for example `2030-01-03T18:00:00+01:00`.
Rescheduling accepts just the two timestamps. Cancellation requires a nonblank reason.
Both are limited to future unopened occurrences without attendance. GET /occurrences accepts
serviceTypeId and inclusive local date filters from and until. It includes superseded and cancelled
records for review. Use /sessions for the operational list.

## Late check-ins

Migration 019 extends `attendance.check_ins`. Existing rows and ordinary inserts default
to `entry_type = REGULAR` with a null `late_reason`. A `LATE` entry documents verified
presence omitted before manual closure. It requires a nonblank reason and one registered
person or unresolved provisional contact. Only the attendance manager receives
`attendance.check_ins.record_late`. Check-in control delegation confers no such permission.

The database locks the occurrence for reading and requires an explicit `closed_at`.
Neither elapsed scheduled time nor a legacy import without a recorded closure establishes
that check-in closed. There is no age cutoff. A closed session rejects ordinary inserts.
Recording a late entry leaves the session closed and does not affect any open service.

The database verifies the active recorder's permission and stamps `recorded_at` with
the actual insertion time. The recorder, timestamp, entry type and reason are immutable.
The service date still determines attendance history and first-seen dates. Both entry
types share effective uniqueness, reversal and reconciliation rules. Provisional entries
create the usual registration tasks. Reconciliation preserves late-entry provenance
even when it identifies a duplicate. Future eligibility calculations should use effective
visits linked to verified people and the service date.

### Recording API

Late describes **when attendance was recorded**. The system makes no inference about
arrival time. The manager must verify that the person attended before recording the visit.

Both endpoints use the existing bearer authentication and require
`attendance.check_ins.record_late`. The path ID is the closed occurrence UUID.
An unrelated open occurrence is never selected or changed.

- `POST /api/attendance/occurrences/:id/late-check-ins/search` accepts
  `{"query":"Ada"}`. It uses the existing name, ID and normalized phone search.
  Each candidate includes `id`, `name`, `kind`, `phoneSuffix` and `checkedIn` for this occurrence.
- `POST /api/attendance/occurrences/:id/late-check-ins` returns HTTP 201 with
  `{"id":"<check-in UUID>"}`. Provide exactly one of the following payload shapes.

```json
{
    "kind": "registered",
    "id": "a253f772-ac84-46ad-ba47-e9ec5eca81be",
    "reason": "Attendance confirmed against the paper register."
}
```

Use `"kind": "provisional"` with the unresolved contact UUID for an existing provisional
attendee. When no record exists, provide a new contact instead.

```json
{
    "contact": { "firstName": "Ada", "phoneNumber": "08031234588" },
    "reason": "The operator verified the missed entry after closure."
}
```

The reason is trimmed and must contain non-whitespace text within 1,000 characters.
New contacts follow quick check-in name and phone rules. Contact creation and recording
commit together. An existing phone match requires selecting the existing attendee.
The API derives the recorder from the authenticated identity. Clients cannot assign
the recording time, recorder, classification or approval state.

`GET /api/attendance/overview?occurrenceId=<uuid>` requires `attendance.check_ins.read`
and retains the existing register fields. Each effective row includes `entryType`
(`REGULAR` or `LATE`), `lateReason` (null for regular records), `recordedAt` (ISO timestamp),
`recordedBy` (display name) and `recordedById` (identity UUID). Refresh the selected
register after recording. Reversals use the same check-in UUID and existing reversal rules.

Invalid input returns 400 (`INVALID_INPUT` or `INVALID_CHECK_IN`). Missing authority
returns 403. Unavailable occurrences, duplicate effective visits, phone conflicts and
stale attendee selections return 409 (`CHECK_IN_CONFLICT`). Refresh the search before retrying.

## Check-in reversals

Migration 017 adds requests and decisions in `attendance.check_in_reversals`.
The original `attendance.check_ins` row remains the only attendance record.

| Permission | Default grant | Scope |
| --- | --- | --- |
| `attendance.reversals.request_own` | Check-in operator | Only visits recorded by the requester |
| `attendance.reversals.direct` | Attendance manager | Reverse an effective check-in without a second manager |
| `attendance.reversals.read` | Leadership | Inspect all pending requests, decisions and direct reversals |
| `attendance.reversals.review` | Attendance manager | Approve or reject another user's pending request |

Only active users qualify. Delegating check-in control grants no reversal permissions.
The API derives actor IDs from the authenticated identity. Both paths work during
and after check-in. The database supplies timestamps and requires nonblank reasons.

- **Operator request** — Only the original recorder with request permission can create
  a PENDING row. The request stores `initiated_by`, `initiated_at` and `reason`. A reviewer
  records APPROVED or REJECTED with `reviewed_by` and `review_reason`. The database sets
  `reviewed_at`. Neither decision is allowed on one's own request, even with multiple roles.
- **Manager reversal** — Call `attendance.reverse_check_in(visit, manager, explanation)`.
  With no pending request this creates a final DIRECT row with the manager's identity,
  timestamp and reason. Review fields stay null. With a pending request the same operation
  approves it in place, retaining the operator's original details and recording the manager's
  review separately. The review permission and self-review prohibition still apply.
  Rejecting a pending request always targets that specific request ID.

Only one non-rejected row can exist per visit. Completed decisions are immutable.
A rejection allows a fresh request or direct reversal. Pending and rejected requests leave
attendance unchanged. DIRECT and APPROVED set the original visit's reversal reference
in the same transaction.
The generated `check_ins.is_effective` flag is true only for nonduplicate, unreversed rows.
Search, registration tasks, registers, history totals and both occurrence uniqueness indexes
use that rule. Approval frees the slot for a new recording only while normal check-in is open.
A reversed provisional visit drops out of follow-up. Other effective visits still count and
determine first seen. The contact stays available for future searches.

Reconciliation skips reversed visits and targets only effective registered visits when matching
duplicates. A request stays on the exact check-in UUID if the visit becomes registered.
If reconciliation makes it a duplicate, a reviewer can reject the pending request but cannot
approve it or redirect it to the canonical visit. Reversing a canonical visit never promotes
an audit duplicate. Configuration changes still check for any recorded history.

### Leadership oversight

Migration 018 grants leadership read access without granting any write permissions.
Attendance → Reversals shares the pending queue and history with managers. Details
show the original recorder, attendee, service, timestamps and reasons. For DIRECT
the initiating officer made the decision. APPROVED and REJECTED retain both the
requester and reviewing officer. Only separate operational permissions enable actions.

The register combines effective visits from the overview with DIRECT and APPROVED
records from the occurrence's reversal history, keyed by original check-in UUID.
Reversed rows remain visible to authorized readers without increasing totals.
If history fails to load, the register flags the incomplete audit and offers a retry.

All register readers can inspect recording time, recorder and late-entry reason.
The entry filter (All entries, Regular entries or Late entries) combines with name
search and attendee classification before pagination. Filters affect the visible rows
only. Overview, history and register totals count effective visits of both entry types.
A reversed late entry keeps its recording reason separate from the reversal reason.
The late badge describes recording time and says nothing about arrival time.

### My check-ins

`GET /api/attendance/my-check-ins` requires `attendance.check_ins.record`. The server
uses the authenticated identity as the recorder. No caller-supplied operator ID is used.
Returns an array grouped by occurrence in open-first, newest-service order, with visits
in recording order. Each row includes `checkInId`, `occurrenceId`, `serviceName`,
`serviceDate` (Lagos calendar date), `open`, `attendeeName`, `recordedAt` and `status`.
CHECKED_IN and REJECTED visits can be submitted for reversal with request permission.
PENDING visits still count. REVERSED and DUPLICATE rows are retained for history only.
The operator's own request history and reasons remain available via the reversals API.

### Reversal API

Use the authenticated Attendance prefix `/api/attendance`. Every POST accepts exactly
`{"reason":"Selected the wrong attendee"}`. Supply a nonblank string of up to 1,000 characters.
Use the check-in UUID returned by recording or by the register, never the attendee UUID.

| Method | Path | Result |
| --- | --- | --- |
| POST | `/check-ins/:id/reversal-requests` | 201 creates a PENDING request for the recorder |
| POST | `/check-ins/:id/reverse` | 200 returns a DIRECT reversal or the existing request now APPROVED |
| POST | `/reversals/:id/approve` | 200 approves the specified pending request |
| POST | `/reversals/:id/reject` | 200 rejects the specified pending request |
| GET | `/reversals` | 200 returns accessible history, newest initiation first |
| GET | `/reversals/:id` | 200 returns one accessible reversal by its reversal UUID |

Reviewers and holders of `attendance.reversals.read` can read the full queue and details.
Operators with only request permission can read only rows
they initiated. Register access alone grants no access to reversal reasons. The history
endpoint accepts optional `status` (PENDING, APPROVED, REJECTED or DIRECT), `occurrenceId`
and `checkInId` filters in combination. Use `GET /reversals?status=PENDING` for the queue.

All writes and single-record reads return one object. Lists contain the same core fields.
For `GET /reversals?occurrenceId=<uuid>`, readers with both full reversal access and
`attendance.check_ins.read` also receive an `entry` object with `entryType`, `lateReason`
and `personId` from the original check-in. Operator-only requests omit this object.
If entry metadata is unavailable, the register retains the audit row under All entries
without guessing its recording type or classification.
The immutable initiation fields are `id`, `checkInId`, `initiatedBy`, `initiatedAt` and `reason`.
The `status` identifies the outcome. `reviewedBy`, `reviewedAt` and `reviewReason` are null
for DIRECT and PENDING. Actor fields contain application user UUIDs and timestamps use ISO 8601.
The response also includes `recordedBy`, `recordedByName`, `recordedAt`, `occurrenceId`, `serviceName`,
`attendeeName`, `initiatedByName`, `reviewedByName`, `duplicateOf` and `isEffective`.
Names and visit state are current. A rejected request can show `isEffective: false` after
a subsequent reversal or reconciliation, without any change to the earlier decision.

Invalid input returns 400, missing authentication 401 and insufficient authority 403.
Missing targets and requests outside the reader's scope return 404 REVERSAL_TARGET_NOT_FOUND.
Duplicate requests, repeated decisions and attempts to reverse ineffective visits return
409 REVERSAL_CONFLICT. Reload the register and request state before retrying.

Writers lock the original check-in before reading pending state or deciding a request.
The transaction includes the decision, reversal reference and resulting register changes.
The same attendee can check in again through normal recording while the occurrence remains
open. Reuse the existing provisional contact ID instead of creating a duplicate contact.
Any future membership eligibility calculation must count only effective visits linked to
a verified person. People has no eligibility calculation or approval threshold in this phase.

## Deployment and verification

Run `pnpm test:attendance` from api for the isolated migration and Fastify integration suite.
Deploy pending migrations through 019 using `pnpm migrate` with the previous API stopped.
Allow a write pause for the stored generated column and replacement indexes. Deploy the
updated attendance repository with 017 so older queries cannot count reversed visits.
Existing history is never automatically opened. After migration configure a schedule or create
a one-off gathering, then have a manager or delegate manually open it.
