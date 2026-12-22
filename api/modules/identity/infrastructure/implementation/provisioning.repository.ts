import type { Pool, PoolClient } from "pg";
import type { I_ProvisioningRepository } from "../abstraction/provisioning.repository.interface.ts";
import type { CreateProvisioningInput, ProvisioningOperation, ProvisioningLease } from "../../domain/abstraction/provisioning.domain.model.ts";

class ProvisioningRepository implements I_ProvisioningRepository {
    private readonly db: Pool | PoolClient;

    constructor(db: Pool | PoolClient) {
        this.db = db;
    }

    private readonly columns = `
        id,
        firebase_uid AS "firebaseUid",
        email,
        payload,
        initiator_type AS "initiatorType",
        initiated_by AS "initiatedBy",
        lower(status::text) AS status,
        attempt_count AS "attemptCount",
        last_error AS "lastError",
        next_retry_at AS "nextRetryAt",
        locked_by AS "lockedBy",
        locked_until AS "lockedUntil",
        created_at AS "createdAt",
        updated_at AS "updatedAt",
        completed_at AS "completedAt"
    `;

    private readonly eligibleCondition = `
        (
            (
                status IN ('PENDING', 'RECOVERY_REQUIRED')
                AND next_retry_at <= clock_timestamp()
            )
            OR
            (
                status = 'PROCESSING'
                AND locked_until <= clock_timestamp()
            )
        )
    `;

    private readonly ownershipCondition = `
        id = $1
        AND locked_by = $2
        AND attempt_count = $3
        AND status = 'PROCESSING'
        AND locked_until > clock_timestamp()
    `;

    // operation creation and retrieval
    async create(
        input: CreateProvisioningInput
    ): Promise<ProvisioningOperation> {
        const result = await this.db.query<ProvisioningOperation>(
            `
            INSERT INTO identity.provisioning_operations (
                firebase_uid,
                email,
                payload,
                initiator_type,
                initiated_by
            )
            VALUES ($1, $2, $3, $4, $5)
            RETURNING ${this.columns}
            `,
            [
                input.firebaseUid,
                input.email,
                JSON.stringify(input.payload),
                input.initiatorType,
                input.initiatedBy
            ]
        );

        const operation = result.rows[0];
        if (!operation) throw new Error("Provisioning operation was not returned.");

        return operation;
    }

    async findById(
        id: string
    ): Promise<ProvisioningOperation | null> {
        const result = await this.db.query<ProvisioningOperation>(
            `
            SELECT ${this.columns}
            FROM identity.provisioning_operations
            WHERE id = $1
            `,
            [id]
        );

        return result.rows[0] ?? null;
    }

    async findUnresolvedByEmail(
        email: string
    ): Promise<ProvisioningOperation | null> {
        const result = await this.db.query<ProvisioningOperation>(
            `
            SELECT ${this.columns}
            FROM identity.provisioning_operations
            WHERE lower(email) = lower($1)
            AND status IN (
                'PENDING',
                'PROCESSING',
                'RECOVERY_REQUIRED',
                'FAILED'
            )
            `,
            [email]
        );

        return result.rows[0] ?? null;
    }

    // operation claiming and ownership
    async claim(
        id: string,
        executorId: string,
        leaseDurationMs: number
    ): Promise<ProvisioningOperation | null> {
        this.validateLeaseDuration(leaseDurationMs);

        const result = await this.db.query<ProvisioningOperation>(
            `
            UPDATE identity.provisioning_operations
            SET
                status = 'PROCESSING',
                locked_by = $2,
                locked_until = clock_timestamp()
                    + ($3::bigint * INTERVAL '1 millisecond'),
                attempt_count = attempt_count + 1,
                next_retry_at = NULL,
                updated_at = clock_timestamp()
            WHERE id = $1
            AND ${this.eligibleCondition}
            RETURNING ${this.columns}
            `,
            [id, executorId, leaseDurationMs]
        );

        return result.rows[0] ?? null;
    }

    async claimNext(
        executorId: string,
        leaseDurationMs: number
    ): Promise<ProvisioningOperation | null> {
        this.validateLeaseDuration(leaseDurationMs);

        const result = await this.db.query<ProvisioningOperation>(
            `
            UPDATE identity.provisioning_operations
            SET
                status = 'PROCESSING',
                locked_by = $1,
                locked_until = clock_timestamp()
                    + ($2::bigint * INTERVAL '1 millisecond'),
                attempt_count = attempt_count + 1,
                next_retry_at = NULL,
                updated_at = clock_timestamp()
            WHERE id = (
                SELECT id
                FROM identity.provisioning_operations
                WHERE ${this.eligibleCondition}
                ORDER BY
                    COALESCE(next_retry_at, locked_until),
                    created_at,
                    id
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            )
            RETURNING ${this.columns}
            `,
            [executorId, leaseDurationMs]
        );

        return result.rows[0] ?? null;
    }

    async renewLease(
        lease: ProvisioningLease,
        leaseDurationMs: number
    ): Promise<boolean> {
        this.validateLeaseDuration(leaseDurationMs);

        const result = await this.db.query(
            `
            UPDATE identity.provisioning_operations
            SET
                locked_until = GREATEST(
                    locked_until,
                    clock_timestamp()
                        + ($4::bigint * INTERVAL '1 millisecond')
                ),
                updated_at = clock_timestamp()
            WHERE ${this.ownershipCondition}
            `,
            [
                ...this.leaseParams(lease),
                leaseDurationMs
            ]
        );

        return result.rowCount === 1;
    }

    // operation state transitions
    markCompleted(lease: ProvisioningLease) {
        return this.transition(lease, `
            status = 'COMPLETED',
            completed_at = clock_timestamp(),
            last_error = NULL,
            next_retry_at = NULL
        `);
    }

    markRecoveryRequired(
        lease: ProvisioningLease,
        error: string,
        nextRetryAt: Date
    ) {
        return this.transition(lease, `
            status = 'RECOVERY_REQUIRED',
            last_error = $4,
            next_retry_at = $5
        `, [error, nextRetryAt]);
    }

    markCompensated(lease: ProvisioningLease) {
        return this.transition(lease, `
            status = 'COMPENSATED',
            next_retry_at = NULL
        `);
    }

    markFailed(lease: ProvisioningLease, error: string) {
        return this.transition(lease, `
            status = 'FAILED',
            last_error = $4,
            next_retry_at = NULL
        `, [error]);
    }

    private async transition(
        lease: ProvisioningLease,
        assignments: string,
        values: (string | Date)[] = []
    ): Promise<boolean> {
        const result = await this.db.query(`
            UPDATE identity.provisioning_operations
            SET ${assignments},
                locked_by = NULL,
                locked_until = NULL,
                updated_at = clock_timestamp()
            WHERE ${this.ownershipCondition}
        `, [...this.leaseParams(lease), ...values]);

        return result.rowCount === 1;
    }

    private leaseParams(
        lease: ProvisioningLease
    ): [string, string, number] {
        return [
            lease.operationId,
            lease.lockedBy,
            lease.attemptCount
        ];
    }

    private validateLeaseDuration(durationMs: number): void {
        if (!Number.isSafeInteger(durationMs) || durationMs <= 0) {
            throw new RangeError(
                "Lease duration must be a positive integer."
            );
        }
    }
}

export default ProvisioningRepository;
