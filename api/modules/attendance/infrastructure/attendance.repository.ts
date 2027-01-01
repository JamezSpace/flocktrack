import type { PoolClient } from "pg";
import { IdentityAccessDenied } from "../../identity/application/errors/identity.errors.ts";
import { AttendanceConflict, CheckInEntryType, type CheckInEntry, type Candidate, type QuickContact, type RegistrationTask, type RegisterRow, type RecordedCheckIn } from "../domain/attendance.model.ts";

class AttendanceRepository {
    constructor(private readonly db: PoolClient) {}

    async sessions(operator: string | null) {
        const { rows } = await this.db.query<{
            id: string; name: string; scheduledStartAt: Date; scheduledEndAt: Date; openedAt: Date | null;
        }>(`
            SELECT o.id, o.name, o.scheduled_start_at AS "scheduledStartAt",
                o.scheduled_end_at AS "scheduledEndAt", o.opened_at AS "openedAt"
            FROM attendance.service_occurrences o
            WHERE o.status='SCHEDULED' AND o.closed_at IS NULL
                AND (o.opened_at IS NOT NULL OR o.scheduled_end_at > clock_timestamp())
                AND ($1::uuid IS NULL OR EXISTS (
                    SELECT 1 FROM attendance.check_in_delegations d
                    WHERE d.occurrence_id=o.id AND d.operator_id=$1 AND d.revoked_at IS NULL
                ))
            ORDER BY o.opened_at NULLS LAST, o.scheduled_start_at, o.id
        `, [operator]);
        return rows;
    }

    async current(expectedId?: string) {
        const { rows } = await this.db.query<{ id: string; name: string; scheduledStartAt: Date }>(`
            SELECT id, name, scheduled_start_at AS "scheduledStartAt"
            FROM attendance.service_occurrences
            WHERE opened_at IS NOT NULL AND closed_at IS NULL FOR SHARE
        `);
        const current = rows[0];
        if (!current || (expectedId && current.id !== expectedId))
            throw new AttendanceConflict("Check-in is not open for this occurrence.");
        return current;
    }

    async requireClosed(id: string) {
        const { rowCount } = await this.db.query(`
            SELECT id FROM attendance.service_occurrences
            WHERE id = $1 AND status = 'SCHEDULED' AND closed_at <= clock_timestamp()
            FOR SHARE
        `, [id]);
        if (!rowCount) throw new AttendanceConflict("Late recording requires a closed check-in.");
    }

    async lockSession(id: string) {
        const { rows } = await this.db.query<{ opened: boolean }>(`
            SELECT opened_at IS NOT NULL AS opened FROM attendance.service_occurrences
            WHERE id=$1 AND status='SCHEDULED' AND closed_at IS NULL
                AND (opened_at IS NOT NULL OR scheduled_end_at > clock_timestamp()) FOR UPDATE
        `, [id]);
        if (!rows[0]) throw new AttendanceConflict("Occurrence unavailable or already closed.");
        return rows[0];
    }

    async delegated(id: string, operator: string) {
        const result = await this.db.query(`
            SELECT 1 FROM attendance.check_in_delegations
            WHERE occurrence_id=$1 AND operator_id=$2 AND revoked_at IS NULL
        `, [id, operator]);
        return !!result.rowCount;
    }

    async delegate(id: string, operator: string, manager: string, grant: boolean) {
        const result = await this.db.query(grant ? `
            INSERT INTO attendance.check_in_delegations (occurrence_id, operator_id, granted_by)
            SELECT $1, u.id, $3 FROM identity.users u
            JOIN identity.user_roles ur ON ur.user_id=u.id JOIN identity.roles r ON r.id=ur.role_id
            WHERE u.id=$2 AND u.status='ACTIVE' AND r.code='CHECK_IN_OPERATOR'
            ON CONFLICT DO NOTHING RETURNING operator_id
        ` : `
            UPDATE attendance.check_in_delegations SET revoked_at=clock_timestamp(), revoked_by=$3
            WHERE occurrence_id=$1 AND operator_id=$2 AND revoked_at IS NULL RETURNING operator_id
        `, [id, operator, manager]);
        if (!result.rowCount) throw new AttendanceConflict("No eligible delegation change.");
    }

    async transition(id: string, actor: string, action: "open" | "close") {
        try {
            await this.db.query(action === "open" ? `
                UPDATE attendance.service_occurrences SET opened_by=$2, opened_at=clock_timestamp() WHERE id=$1
            ` : `
                UPDATE attendance.service_occurrences SET closed_by=$2, closed_at=clock_timestamp() WHERE id=$1
            `, [id, actor]);
        } catch (error) {
            if (error instanceof Error && "constraint" in error && error.constraint === "single_open_check_in")
                throw new AttendanceConflict("Another occurrence is already open.");
            throw error;
        }
    }

    async search(occurrenceId: string, term: string, phone: string | null) {
        const { rows } = await this.db.query<Candidate>(`
            WITH candidates AS (
                SELECT p.id, concat_ws(' ', p.first_name, p.middle_name, p.last_name) AS name,
                       'registered' AS kind, n.phone_number
                FROM people.persons p JOIN people.phone_numbers n ON n.person_id = p.id
                WHERE n.is_primary OR n.phone_number = $2
                UNION ALL
                SELECT id, concat_ws(' ', first_name, middle_name, last_name), 'provisional', phone_number
                FROM attendance.provisional_contacts WHERE resolved_at IS NULL
            )
            SELECT DISTINCT ON (kind, id) id, name, kind, right(phone_number, 4) AS "phoneSuffix",
                EXISTS (
                    SELECT 1 FROM attendance.check_ins c
                    WHERE c.service_occurrence_id = $3 AND c.is_effective
                      AND ((kind = 'registered' AND c.person_id = candidates.id)
                        OR (kind = 'provisional' AND c.provisional_id = candidates.id))
                ) AS "checkedIn"
            FROM candidates
            WHERE phone_number = $2 OR id::text = $1 OR strpos(lower(name), lower($1)) > 0
            ORDER BY kind, id, (phone_number = $2) DESC LIMIT 30
        `, [term, phone, occurrenceId]);
        return rows;
    }

    async createContact(contact: QuickContact) {
        const { firstName, middleName, lastName, phoneNumber } = contact;
        const { rows } = await this.db.query<{ id: string }>(`
            INSERT INTO attendance.provisional_contacts (first_name, middle_name, last_name, phone_number)
            SELECT $1, $2, $3, $4
            WHERE NOT EXISTS (SELECT 1 FROM people.phone_numbers WHERE phone_number = $4)
            ON CONFLICT DO NOTHING RETURNING id
        `, [firstName, middleName, lastName, phoneNumber]);
        if (!rows[0]) throw new AttendanceConflict("Phone number already recorded. Confirm the matching person.");
        return rows[0].id;
    }

    // Serialize registered check-ins with transfers of provisional history.
    private async lockPerson(id: string) {
        const person = await this.db.query(`
            SELECT id FROM people.persons WHERE id = $1 FOR UPDATE
        `, [id]);
        if (!person.rowCount) throw new AttendanceConflict("Person no longer available. Search again.");
    }

    async record(
        occurrenceId: string, kind: Candidate["kind"], id: string, operator: string,
        entry: CheckInEntry = { entryType: CheckInEntryType.REGULAR, lateReason: null }
    ) {
        if (kind === "provisional") {
            const contact = await this.db.query(`
                SELECT id FROM attendance.provisional_contacts
                WHERE id = $1 AND resolved_at IS NULL FOR UPDATE
            `, [id]);
            if (!contact.rowCount) throw new AttendanceConflict("This entry has been resolved. Search again.");
        } else {
            await this.lockPerson(id);
        }
        try {
            const { rows } = await this.db.query<{ id: string }>(`
                INSERT INTO attendance.check_ins (
                    service_occurrence_id, person_id, provisional_id, recorded_by, entry_type, late_reason
                ) VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT DO NOTHING RETURNING id
            `, [occurrenceId, kind === "registered" ? id : null, kind === "provisional" ? id : null,
                operator, entry.entryType, entry.lateReason]);
            if (!rows[0]) throw new AttendanceConflict("Already checked in for this service.");
            return rows[0].id;
        } catch (error) {
            if (entry.entryType === CheckInEntryType.LATE && error && typeof error === "object" && "code" in error) {
                if (error.code === "42501") throw new IdentityAccessDenied("Check-in permission denied.");
                if (error.code === "23514" || error.code === "40001" || error.code === "40P01")
                    throw new AttendanceConflict("Check-in could not be recorded. Refresh and try again.");
            }
            throw error;
        }
    }

    async tasks() {
        const { rows } = await this.db.query<RegistrationTask>(`
            SELECT q.id, q.first_name AS "firstName", q.middle_name AS "middleName",
                   q.last_name AS "lastName", q.phone_number AS "phoneNumber",
                   t.priority, count(*)::int AS visits, min(t.service_date)::text AS "firstSeen",
                   p.id AS "personId", concat_ws(' ', p.first_name, p.middle_name, p.last_name) AS "personName"
            FROM attendance.registration_tasks t
            JOIN attendance.provisional_contacts q ON q.id = t.provisional_id
            LEFT JOIN people.phone_numbers n ON n.phone_number = q.phone_number
            LEFT JOIN people.persons p ON p.id = n.person_id
            GROUP BY q.id, t.priority, p.id ORDER BY min(t.recorded_at)
        `);
        return rows;
    }

    async reconcile(id: string, personId: string, operator: string) {
        const match = await this.db.query(`
            SELECT q.id FROM attendance.provisional_contacts q
            JOIN people.phone_numbers n ON n.phone_number = q.phone_number
            WHERE q.id = $1 AND q.resolved_at IS NULL AND n.person_id = $2
            FOR UPDATE OF q, n
        `, [id, personId]);
        if (!match.rowCount) throw new AttendanceConflict("The verified phone match is no longer available.");

        await this.lockPerson(personId);

        // Preserve both audit records when a regular check-in already exists.
        const linked = await this.db.query(`
            UPDATE attendance.check_ins c SET person_id = $2, duplicate_of = (
                SELECT existing.id FROM attendance.check_ins existing
                WHERE existing.person_id = $2 AND existing.is_effective
                  AND existing.service_occurrence_id = c.service_occurrence_id
                FOR UPDATE
            )
            WHERE c.provisional_id = $1 AND c.person_id IS NULL AND c.is_effective
        `, [id, personId]);
        if (!linked.rowCount) throw new AttendanceConflict("No outstanding visits to link.");
        await this.db.query(`
            UPDATE attendance.provisional_contacts
            SET resolved_person_id = $2, resolved_by = $3, resolved_at = now()
            WHERE id = $1
        `, [id, personId, operator]);
    }

    async recordedBy(operator: string) {
        const { rows } = await this.db.query<RecordedCheckIn>(`
            SELECT c.id AS "checkInId", o.id AS "occurrenceId", o.name AS "serviceName",
                coalesce((o.scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, o.original_date)::text AS "serviceDate",
                o.opened_at IS NOT NULL AND o.closed_at IS NULL AS open,
                CASE WHEN p.id IS NULL THEN concat_ws(' ', q.first_name, q.middle_name, q.last_name)
                     ELSE concat_ws(' ', p.first_name, p.middle_name, p.last_name) END AS "attendeeName",
                c.recorded_at AS "recordedAt",
                CASE WHEN c.duplicate_of IS NOT NULL THEN 'DUPLICATE'
                     WHEN c.reversal_id IS NOT NULL THEN 'REVERSED'
                     WHEN r.pending THEN 'PENDING'
                     WHEN r.check_in_id IS NOT NULL THEN 'REJECTED'
                     ELSE 'CHECKED_IN' END AS status
            FROM attendance.check_ins c
            JOIN attendance.service_occurrences o ON o.id = c.service_occurrence_id
            LEFT JOIN people.persons p ON p.id = c.person_id
            LEFT JOIN attendance.provisional_contacts q ON q.id = c.provisional_id
            LEFT JOIN (
                SELECT check_in_id, bool_or(status = 'PENDING') AS pending
                FROM attendance.check_in_reversals
                WHERE initiated_by = $1 AND status IN ('PENDING', 'REJECTED')
                GROUP BY check_in_id
            ) r ON r.check_in_id = c.id
            WHERE c.recorded_by = $1
            ORDER BY open DESC, coalesce(o.scheduled_start_at, o.original_date AT TIME ZONE 'Africa/Lagos') DESC,
                o.id, c.recorded_at, c.id
        `, [operator]);
        return rows;
    }

    async overview(id?: string) {
        const { rows: services } = await this.db.query<{
            id: string; name: string; date: string; scheduledStartAt: Date | null;
            checkInStatus: "NOT_OPEN" | "OPEN" | "CLOSED" | null;
            closedAt: Date | null;
        }>(`
            SELECT id, name, scheduled_start_at AS "scheduledStartAt", closed_at AS "closedAt",
                CASE
                    WHEN origin = 'LEGACY' THEN NULL
                    WHEN closed_at <= clock_timestamp() THEN 'CLOSED'
                    WHEN opened_at IS NOT NULL AND closed_at IS NULL THEN 'OPEN'
                    ELSE 'NOT_OPEN'
                END AS "checkInStatus",
                coalesce((scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, original_date)::text AS date
            FROM attendance.service_occurrences
            WHERE CASE WHEN $1::uuid IS NULL THEN opened_at IS NOT NULL AND closed_at IS NULL ELSE id=$1 END
            FOR SHARE
        `, [id ?? null]);
        const occurrence = services[0] ?? null;
        if (id && !occurrence) throw new AttendanceConflict("Occurrence unavailable.");
        const { rows } = await this.db.query<RegisterRow>(`
            SELECT c.id, c.person_id AS "personId", c.recorded_at AS "recordedAt",
                   c.recorded_by AS "recordedById", c.entry_type AS "entryType", c.late_reason AS "lateReason",
                   concat_ws(' ', u.first_name, u.last_name) AS "recordedBy",
                   CASE WHEN p.id IS NULL THEN concat_ws(' ', q.first_name, q.middle_name, q.last_name)
                        ELSE concat_ws(' ', p.first_name, p.middle_name, p.last_name) END AS name
            FROM attendance.check_ins c JOIN identity.users u ON u.id = c.recorded_by
            LEFT JOIN people.persons p ON p.id = c.person_id
            LEFT JOIN attendance.provisional_contacts q ON q.id = c.provisional_id
            WHERE c.service_occurrence_id = $1 AND c.is_effective
            ORDER BY c.recorded_at DESC
        `, [occurrence?.id ?? null]);
        const history = await this.db.query<{ id: string; date: string; checkedIn: number }>(`
            SELECT o.id, o.name,
                coalesce((o.scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, o.original_date)::text AS date,
                count(c.id)::int AS "checkedIn"
            FROM attendance.service_occurrences o LEFT JOIN attendance.check_ins c
                ON c.service_occurrence_id=o.id AND c.is_effective
            WHERE o.opened_at IS NOT NULL OR o.origin='LEGACY'
            GROUP BY o.id ORDER BY date DESC, o.scheduled_start_at DESC, o.id LIMIT 12
        `);
        return { occurrence, date: occurrence?.date ?? null, checkIns: rows, history: history.rows.reverse() };
    }
}

type I_AttendanceRepository = Pick<AttendanceRepository,
    "sessions" | "requireClosed" | "current" | "lockSession" | "delegated" | "delegate" | "transition" |
    "recordedBy" | "search" | "createContact" | "record" | "tasks" | "reconcile" | "overview"
>;

export type { I_AttendanceRepository };
export default AttendanceRepository;
