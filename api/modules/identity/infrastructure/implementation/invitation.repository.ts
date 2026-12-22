import type { Pool, PoolClient } from "pg";
import type { I_InvitationRepository } from "../abstraction/invitation.repository.interface.ts";
import type { Invitation, NewInvitation } from "../../domain/abstraction/invitation.domain.model.ts";

class InvitationRepository implements I_InvitationRepository {
    private readonly db: Pool | PoolClient;

    constructor(db: Pool | PoolClient) {
        this.db = db;
    }

    private readonly columns = `
        id,
        user_id AS "userId",
        initiator_type AS "initiatorType",
        initiated_by AS "initiatedBy",
        status,
        provider_message_id AS "providerMessageId",
        attempt_count AS "attemptCount",
        last_error AS "lastError",
        sent_at AS "sentAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
    `;

    async create(invitation: NewInvitation): Promise<Invitation> {
        const { rows } = await this.db.query<Invitation>(`
            INSERT INTO identity.invitations (user_id, initiator_type, initiated_by)
            VALUES ($1, $2, $3)
            RETURNING ${this.columns}
        `, [invitation.userId, invitation.initiatorType, invitation.initiatedBy]);

        if (!rows[0]) throw new Error("Invitation was not returned after creation.");
        
        return rows[0];
    }

    async findById(id: string): Promise<Invitation | null> {
        const { rows } = await this.db.query<Invitation>(`
            SELECT ${this.columns}
            FROM identity.invitations
            WHERE id = $1
        `, [id]);

        return rows[0] ?? null;
    }

    async findByUserId(userId: string): Promise<Invitation[]> {
        const { rows } = await this.db.query<Invitation>(`
            SELECT ${this.columns}
            FROM identity.invitations
            WHERE user_id = $1
            ORDER BY created_at DESC, id DESC
        `, [userId]);

        return rows;
    }

    async beginAttempt(id: string): Promise<boolean> {
        const { rowCount } = await this.db.query(`
            UPDATE identity.invitations
            SET attempt_count = attempt_count + 1,
                updated_at = clock_timestamp()
            WHERE id = $1
                AND status = 'PENDING'
                AND attempt_count = 0
        `, [id]);

        return rowCount === 1;
    }

    async markSent(id: string, providerMessageId: string): Promise<boolean> {
        const { rowCount } = await this.db.query(`
            UPDATE identity.invitations
            SET status = 'SENT',
                provider_message_id = $2,
                last_error = NULL,
                sent_at = clock_timestamp(),
                updated_at = clock_timestamp()
            WHERE id = $1 AND status = 'PENDING'
        `, [id, providerMessageId]);

        return rowCount === 1;
    }

    async markFailed(id: string, error: string): Promise<boolean> {
        const { rowCount } = await this.db.query(`
            UPDATE identity.invitations
            SET status = 'FAILED',
                last_error = $2,
                updated_at = clock_timestamp()
            WHERE id = $1 AND status = 'PENDING'
        `, [id, error]);

        return rowCount === 1;
    }
}

export default InvitationRepository;
