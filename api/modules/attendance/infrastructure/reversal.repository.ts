import type { PoolClient } from "pg";
import { IdentityAccessDenied } from "../../identity/application/errors/identity.errors.ts";
import {
    ReversalConflict, ReversalNotFound,
    type ReversalDecision, type ReversalDetails, type ReversalFilter
} from "../domain/reversal.domain.model.ts";

class ReversalRepository {
    constructor(private readonly db: PoolClient) {}

    // Every writer locks the visit first, then reads request state in a fresh statement.
    async lockVisit(target: { checkInId: string } | { reversalId: string }) {
        const { rows } = await this.db.query<{ id: string; recordedBy: string; effective: boolean }>(`
            SELECT id, recorded_by AS "recordedBy", is_effective AS effective
            FROM attendance.check_ins
            WHERE id = ${"checkInId" in target ? "$1" :
                "(SELECT check_in_id FROM attendance.check_in_reversals WHERE id = $1)"}
            FOR UPDATE
        `, ["checkInId" in target ? target.checkInId : target.reversalId]);
        if (!rows[0]) throw new ReversalNotFound();
        return rows[0];
    }

    async find(filter: ReversalFilter & { id?: string }, initiator: string | null, includeEntry = false) {
        const entry = includeEntry ? `
            json_build_object('entryType', c.entry_type, 'lateReason', c.late_reason, 'personId', c.person_id) AS entry,
        ` : "";
        const { rows } = await this.db.query<ReversalDetails>(`
            SELECT ${entry} r.id, r.check_in_id AS "checkInId", r.status, r.reason,
                r.initiated_by AS "initiatedBy", r.initiated_at AS "initiatedAt",
                r.reviewed_by AS "reviewedBy", r.reviewed_at AS "reviewedAt",
                r.review_reason AS "reviewReason", c.is_effective AS "isEffective",
                c.duplicate_of AS "duplicateOf", c.recorded_at AS "recordedAt",
                c.recorded_by AS "recordedBy", o.id AS "occurrenceId", o.name AS "serviceName",
                concat_ws(' ', recorder.first_name, recorder.last_name) AS "recordedByName",
                concat_ws(' ', a.first_name, a.last_name) AS "initiatedByName",
                CASE WHEN b.id IS NOT NULL THEN concat_ws(' ', b.first_name, b.last_name) END AS "reviewedByName",
                CASE WHEN p.id IS NULL THEN concat_ws(' ', q.first_name, q.middle_name, q.last_name)
                     ELSE concat_ws(' ', p.first_name, p.middle_name, p.last_name) END AS "attendeeName"
            FROM attendance.check_in_reversals r
            JOIN attendance.check_ins c ON c.id = r.check_in_id
            JOIN attendance.service_occurrences o ON o.id = c.service_occurrence_id
            JOIN identity.users recorder ON recorder.id = c.recorded_by
            JOIN identity.users a ON a.id = r.initiated_by
            LEFT JOIN identity.users b ON b.id = r.reviewed_by
            LEFT JOIN people.persons p ON p.id = c.person_id
            LEFT JOIN attendance.provisional_contacts q ON q.id = c.provisional_id
            WHERE ($1::uuid IS NULL OR r.initiated_by = $1)
                AND ($2::uuid IS NULL OR r.id = $2)
                AND ($3::uuid IS NULL OR r.check_in_id = $3)
                AND ($4::uuid IS NULL OR o.id = $4)
                AND ($5::attendance.reversal_status IS NULL OR r.status = $5)
            ORDER BY r.initiated_at DESC, r.id DESC
        `, [initiator, filter.id ?? null, filter.checkInId ?? null, filter.occurrenceId ?? null, filter.status ?? null]);
        return rows;
    }

    async details(id: string, initiator: string | null) {
        const [record] = await this.find({ id }, initiator);
        if (!record) throw new ReversalNotFound();
        return record;
    }

    private async save(sql: string, args: string[]) {
        try {
            const { rows } = await this.db.query<{ id: string }>(sql, args);
            if (!rows[0]?.id) throw new ReversalConflict();
            return this.details(rows[0].id, null);
        } catch (error) {
            if (error && typeof error === "object" && "code" in error) {
                if (error.code === "42501") throw new IdentityAccessDenied("Reversal permission denied.");
                if (error.code === "23505" || error.code === "40001" || error.code === "40P01")
                    throw new ReversalConflict();
            }
            throw error;
        }
    }

    request(checkInId: string, actor: string, reason: string) {
        return this.save(`
            INSERT INTO attendance.check_in_reversals(check_in_id, initiated_by, reason)
            VALUES ($1, $2, $3) RETURNING id
        `, [checkInId, actor, reason]);
    }

    reverse(checkInId: string, actor: string, reason: string) {
        return this.save("SELECT id FROM attendance.reverse_check_in($1, $2, $3)", [checkInId, actor, reason]);
    }

    decide(id: string, actor: string, decision: ReversalDecision, reason: string) {
        return this.save(`
            UPDATE attendance.check_in_reversals
            SET reviewed_by = $2, status = $3, review_reason = $4
            WHERE id = $1 AND status = 'PENDING' RETURNING id
        `, [id, actor, decision, reason]);
    }
}

type I_ReversalRepository = Pick<ReversalRepository,
    "lockVisit" | "find" | "details" | "request" | "reverse" | "decide"
>;

export type { I_ReversalRepository };
export default ReversalRepository;
