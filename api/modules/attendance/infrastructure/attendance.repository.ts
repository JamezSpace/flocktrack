import type { PoolClient } from "pg";
import { AttendanceConflict, type Candidate, type QuickContact, type RegistrationTask, type RegisterRow } from "../domain/attendance.model.ts";

const service = "sunday-service";
const today = "(now() AT TIME ZONE 'Africa/Lagos')::date";

class AttendanceRepository {
    constructor(private readonly db: PoolClient) {}

    async search(term: string, phone: string | null) {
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
                    WHERE c.service_code = $3 AND c.service_date = ${today} AND c.duplicate_of IS NULL
                      AND ((kind = 'registered' AND c.person_id = candidates.id)
                        OR (kind = 'provisional' AND c.provisional_id = candidates.id))
                ) AS "checkedIn"
            FROM candidates
            WHERE phone_number = $2 OR id::text = $1 OR strpos(lower(name), lower($1)) > 0
            ORDER BY kind, id, (phone_number = $2) DESC LIMIT 30
        `, [term, phone, service]);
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

    async record(kind: Candidate["kind"], id: string, operator: string) {
        if (kind === "provisional") {
            const contact = await this.db.query(`
                SELECT id FROM attendance.provisional_contacts
                WHERE id = $1 AND resolved_at IS NULL FOR UPDATE
            `, [id]);
            if (!contact.rowCount) throw new AttendanceConflict("This entry has been resolved. Search again.");
        } else {
            await this.lockPerson(id);
        }
        const { rows } = await this.db.query<{ id: string }>(`
            INSERT INTO attendance.check_ins (service_code, person_id, provisional_id, recorded_by)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT DO NOTHING RETURNING id
        `, [service, kind === "registered" ? id : null, kind === "provisional" ? id : null, operator]);
        if (!rows[0]) throw new AttendanceConflict("Already checked in for this service.");
        return rows[0].id;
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
        await this.db.query(`
            UPDATE attendance.check_ins c SET person_id = $2, duplicate_of = (
                SELECT existing.id FROM attendance.check_ins existing
                WHERE existing.person_id = $2 AND existing.duplicate_of IS NULL
                  AND existing.service_code = c.service_code AND existing.service_date = c.service_date
            )
            WHERE c.provisional_id = $1 AND c.person_id IS NULL
        `, [id, personId]);
        await this.db.query(`
            UPDATE attendance.provisional_contacts
            SET resolved_person_id = $2, resolved_by = $3, resolved_at = now()
            WHERE id = $1
        `, [id, personId, operator]);
    }

    async overview() {
        const { rows } = await this.db.query<RegisterRow>(`
            SELECT c.id, c.person_id AS "personId", c.recorded_at AS "recordedAt",
                   concat_ws(' ', u.first_name, u.last_name) AS "recordedBy",
                   CASE WHEN p.id IS NULL THEN concat_ws(' ', q.first_name, q.middle_name, q.last_name)
                        ELSE concat_ws(' ', p.first_name, p.middle_name, p.last_name) END AS name
            FROM attendance.check_ins c JOIN identity.users u ON u.id = c.recorded_by
            LEFT JOIN people.persons p ON p.id = c.person_id
            LEFT JOIN attendance.provisional_contacts q ON q.id = c.provisional_id
            WHERE c.service_code = $1 AND c.service_date = ${today} AND c.duplicate_of IS NULL
            ORDER BY c.recorded_at DESC
        `, [service]);
        const history = await this.db.query<{ date: string; checkedIn: number }>(`
            SELECT service_date::text AS date, count(*)::int AS "checkedIn"
            FROM attendance.check_ins WHERE service_code = $1 AND duplicate_of IS NULL
            GROUP BY service_date ORDER BY service_date DESC LIMIT 12
        `, [service]);
        const date = await this.db.query<{ date: string }>(`SELECT ${today}::text AS date`);
        return { date: date.rows[0]!.date, checkIns: rows, history: history.rows.reverse() };
    }
}

type I_AttendanceRepository = Pick<AttendanceRepository, "record" | "search" | "createContact" | "tasks" | "reconcile" | "overview">;

export type { I_AttendanceRepository };
export default AttendanceRepository;
