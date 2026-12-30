import type { PoolClient } from "pg";
import type { ServiceType, ScheduleInput, ServiceSchedule, ServiceOccurrence, OccurrenceTime } from "../domain/service.domain.model.ts";
import { ConfigurationConflict, ConfigurationNotFound } from "../domain/service.errors.ts";

const serviceFields = 'id, code, name, description, is_active AS "isActive"';
const scheduleFields = `id, service_type_id AS "serviceTypeId", series_id AS "seriesId", weekday,
    to_char(start_time,'HH24:MI') AS "startTime", to_char(end_time,'HH24:MI') AS "endTime",
    effective_from::text AS "effectiveFrom", effective_until::text AS "effectiveUntil",
    discontinued_at AS "discontinuedAt"`;
const occurrenceFields = `id, service_type_id AS "serviceTypeId", schedule_id AS "scheduleId",
    origin, name, status, original_date::text AS "originalDate", scheduled_start_at AS "scheduledStartAt",
    scheduled_end_at AS "scheduledEndAt", opened_at AS "openedAt", closed_at AS "closedAt",
    rescheduled_at AS "rescheduledAt", cancelled_at AS "cancelledAt", cancellation_reason AS "cancellationReason"`;
const upcoming = `status='SCHEDULED' AND opened_at IS NULL AND scheduled_start_at > clock_timestamp()
    AND NOT EXISTS (SELECT 1 FROM attendance.check_ins c WHERE c.service_occurrence_id=o.id)`;

class ServiceConfigurationRepository {
    constructor(private readonly db: PoolClient) {}

    // Serialize calendar mutations across API replicas, independently of check-in traffic.
    async lockCalendar() {
        await this.db.query("LOCK TABLE attendance.service_schedules IN SHARE ROW EXCLUSIVE MODE");
    }

    async types(id?: string) {
        return (await this.db.query<ServiceType>(`
            SELECT ${serviceFields} FROM attendance.service_types
            WHERE $1::uuid IS NULL OR id=$1 ORDER BY name, id
        `, [id ?? null])).rows;
    }

    async activeType(id: string) {
        const [type] = await this.types(id);
        if (!type) throw new ConfigurationNotFound();
        if (!type.isActive) throw new ConfigurationConflict("Service type discontinued.");
        return type;
    }

    async createType(code: string, name: string, description: string | null, actor: string) {
        const { rows } = await this.db.query<ServiceType>(`
            INSERT INTO attendance.service_types(code,name,description,created_by)
            VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING ${serviceFields}
        `, [code, name, description, actor]);
        if (!rows[0]) throw new ConfigurationConflict("Service code already exists.");
        return rows[0];
    }

    async updateType(id: string, name: string, description: string | null, active: boolean) {
        const { rows } = await this.db.query<ServiceType>(`
            UPDATE attendance.service_types SET name=$2, description=$3, is_active=$4, updated_at=now()
            WHERE id=$1 RETURNING ${serviceFields}
        `, [id, name, description, active]);
        return rows[0]!;
    }

    async schedules(id?: string) {
        return (await this.db.query<ServiceSchedule>(`
            SELECT ${scheduleFields} FROM attendance.service_schedules
            WHERE $1::uuid IS NULL OR id=$1 ORDER BY effective_from, id
        `, [id ?? null])).rows;
    }

    async addSchedule(type: string, input: ScheduleInput, actor: string, series?: string) {
        const { rows } = await this.db.query<ServiceSchedule>(`
            INSERT INTO attendance.service_schedules
                (service_type_id, weekday, start_time, end_time, effective_from, created_by, series_id)
            SELECT $1,$2,$3,$4,$5,$6,coalesce($7::uuid,gen_random_uuid())
            WHERE $5::date >= (clock_timestamp() AT TIME ZONE 'Africa/Lagos')::date
              AND NOT EXISTS (
                SELECT 1 FROM attendance.service_schedules WHERE service_type_id=$1 AND weekday=$2
                    AND start_time=$3 AND discontinued_at IS NULL
                    AND (effective_until IS NULL OR effective_until >= $5::date)
              )
            RETURNING ${scheduleFields}
        `, [type, input.weekday, input.startTime, input.endTime, input.effectiveFrom, actor, series ?? null]);
        if (!rows[0]) throw new ConfigurationConflict("Past date or overlapping schedule slot.");
        return rows[0];
    }

    async endSchedule(id: string, actor: string, replacementDate?: string) {
        const { rows } = await this.db.query<ServiceSchedule>(`
            UPDATE attendance.service_schedules SET
                effective_until=$3::date - 1,
                discontinued_at=CASE WHEN $3::date IS NULL THEN clock_timestamp() END,
                discontinued_by=CASE WHEN $3::date IS NULL THEN $2::uuid END
            WHERE id=$1 AND discontinued_at IS NULL AND effective_until IS NULL
                AND ($3::date IS NULL OR $3::date > effective_from)
            RETURNING ${scheduleFields}
        `, [id, actor, replacementDate ?? null]);
        const schedule = rows[0];
        if (!schedule) throw new ConfigurationConflict("Select the current revision and a later effective date.");
        await this.db.query(`
            UPDATE attendance.service_occurrences o SET status='SUPERSEDED'
            WHERE schedule_id=$1 AND ($2::date IS NULL OR original_date >= $2)
                AND rescheduled_at IS NULL AND ${upcoming}
        `, [id, replacementDate ?? null]);
        return schedule;
    }

    async generate(days: number) {
        const result = await this.db.query(`
            WITH dates AS (
                SELECT (now() AT TIME ZONE 'Africa/Lagos')::date + n AS day
                FROM generate_series(0,$1::int - 1) n
            )
            INSERT INTO attendance.service_occurrences AS o
                (service_type_id, schedule_id, series_id, name, origin, original_date, scheduled_start_at, scheduled_end_at)
            SELECT t.id, s.id, s.series_id, t.name, 'RECURRING', d.day,
                (d.day + s.start_time) AT TIME ZONE 'Africa/Lagos',
                (d.day + s.end_time) AT TIME ZONE 'Africa/Lagos'
            FROM attendance.service_schedules s
            JOIN attendance.service_types t ON t.id=s.service_type_id AND t.is_active
            JOIN dates d ON extract(isodow FROM d.day)=s.weekday
                AND d.day >= s.effective_from AND (s.effective_until IS NULL OR d.day <= s.effective_until)
            WHERE s.discontinued_at IS NULL
                AND (d.day + s.start_time) AT TIME ZONE 'Africa/Lagos' > clock_timestamp()
            ON CONFLICT (series_id, original_date) DO UPDATE
                SET schedule_id=excluded.schedule_id, name=excluded.name, status='SCHEDULED',
                    scheduled_start_at=excluded.scheduled_start_at, scheduled_end_at=excluded.scheduled_end_at
                WHERE o.status='SUPERSEDED' AND o.scheduled_start_at > clock_timestamp()
        `, [days]);
        return result.rowCount;
    }

    async occurrences(id?: string, from?: string, until?: string, type?: string) {
        return (await this.db.query<ServiceOccurrence>(`
            SELECT ${occurrenceFields} FROM attendance.service_occurrences
            WHERE ($1::uuid IS NULL OR id=$1) AND ($4::uuid IS NULL OR service_type_id=$4)
                AND coalesce((scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, original_date)
                    BETWEEN coalesce($2::date,'-infinity') AND coalesce($3::date,'infinity')
            ORDER BY coalesce((scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, original_date), scheduled_start_at, id
        `, [id ?? null, from ?? null, until ?? null, type ?? null])).rows;
    }

    async oneOff(type: ServiceType, name: string, input: OccurrenceTime, actor: string) {
        const { rows } = await this.db.query<ServiceOccurrence>(`
            INSERT INTO attendance.service_occurrences
                (service_type_id,name,origin,original_date,scheduled_start_at,scheduled_end_at,created_by)
            SELECT $1,$2,'ONE_OFF',($3::timestamptz AT TIME ZONE 'Africa/Lagos')::date,$3,$4,$5
            WHERE $3::timestamptz > clock_timestamp() RETURNING ${occurrenceFields}
        `, [type.id, name, input.scheduledStartAt, input.scheduledEndAt, actor]);
        if (!rows[0]) throw new ConfigurationConflict("Choose a future start time.");
        return rows[0];
    }

    async changeOccurrence(id: string, actor: string, change: OccurrenceTime | string) {
        const cancel = typeof change === "string";
        const fields = cancel
            ? "status='CANCELLED', cancelled_by=$2, cancelled_at=clock_timestamp(), cancellation_reason=$3"
            : "rescheduled_by=$2, rescheduled_at=clock_timestamp(), scheduled_start_at=$3, scheduled_end_at=$4";
        const { rows } = await this.db.query<ServiceOccurrence>(`
            UPDATE attendance.service_occurrences o SET ${fields}
            WHERE id=$1 AND ${upcoming} ${cancel ? "" : "AND $3::timestamptz > clock_timestamp()"}
            RETURNING ${occurrenceFields}
        `, cancel ? [id, actor, change] : [id, actor, change.scheduledStartAt, change.scheduledEndAt]);
        if (!rows[0]) throw new ConfigurationConflict("Only upcoming, unopened occurrences can change.");
        return rows[0];
    }
}

type I_ServiceConfigurationRepository = Pick<ServiceConfigurationRepository,
    "lockCalendar" | "types" | "activeType" | "createType" | "updateType" | "schedules" |
    "addSchedule" | "endSchedule" | "generate" | "occurrences" | "oneOff" | "changeOccurrence"
>;

export type { I_ServiceConfigurationRepository };
export default ServiceConfigurationRepository;
