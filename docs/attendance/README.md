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

## Deployment and verification

Run `pnpm test:attendance` from api for the isolated migration and Fastify integration suite.
Deploy migrations 013–016 together using `pnpm migrate` with the previous API stopped.
Existing history is never automatically opened. After migration configure a schedule or create
a one-off gathering, then have a manager or delegate manually open it. The old web client
still hardcodes the Sunday name and time. Use the API's occurrence metadata for other services.
