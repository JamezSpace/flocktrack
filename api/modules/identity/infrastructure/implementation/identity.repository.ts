import type { InvitationSummary } from "../../domain/abstraction/invitation.domain.model.ts";
import type { Pool, PoolClient } from "pg";
import type { I_IdentityRepository } from "../abstraction/identity.repository.interface.ts";
import type { NewIdentityUser, IdentityUser } from "../../domain/abstraction/identity.domain.model.ts";

class IdentityRepository implements I_IdentityRepository {
    private readonly pool: Pool | PoolClient;

    constructor(pool: Pool | PoolClient) {
        this.pool = pool;
    }

    async listInvitations() {
        const { rows } = await this.pool.query<InvitationSummary>(`
            WITH latest AS (
                SELECT DISTINCT ON (user_id) id, user_id, status, created_at
                FROM identity.invitations
                ORDER BY user_id, created_at DESC, id DESC
            )
            SELECT i.id, u.id AS "userId", u.first_name AS "firstName",
                   u.last_name AS "lastName", u.email, i.status AS "deliveryStatus",
                   lower(u.status::text) AS "accountStatus",
                   ARRAY(
                       SELECT r.name FROM identity.user_roles ur
                       JOIN identity.roles r ON r.id = ur.role_id
                       WHERE ur.user_id = u.id ORDER BY r.name
                   ) AS roles
            FROM latest i
            JOIN identity.users u ON u.id = i.user_id
            ORDER BY i.created_at DESC, i.id DESC
        `);

        return rows;
    }

    async createPendingUser(user: NewIdentityUser, invitedBy: string | null) {
        const codes = user.roles.map(code => code.toUpperCase());
        // One statement keeps the account and all role assignments atomic.
        const { rows } = await this.pool.query<IdentityUser>(`
            WITH requested AS (
                SELECT id, code, name FROM identity.roles WHERE code = ANY($6::text[])
            ), invited AS (
                INSERT INTO identity.users (firebase_uid, email, first_name, last_name, invited_by)
                SELECT $1, $2, $3, $4, $5::uuid
                WHERE (SELECT count(*) FROM requested) = cardinality($6::text[])
                RETURNING *
            ), assigned AS (
                INSERT INTO identity.user_roles (user_id, role_id, assigned_by)
                SELECT i.id, r.id, i.invited_by FROM invited i CROSS JOIN requested r
                RETURNING role_id
            )
            SELECT i.id, i.firebase_uid AS "firebaseUid", i.email,
                   i.first_name AS "firstName", i.last_name AS "lastName", lower(i.status::text) AS status,
                   COALESCE((
                       SELECT jsonb_agg(jsonb_build_object(
                           'id', r.id, 'code', lower(r.code), 'name', r.name
                       ) ORDER BY r.code)
                       FROM requested r JOIN assigned a ON a.role_id = r.id
                   ), '[]'::jsonb) AS roles,
                   ARRAY(
                       SELECT DISTINCT p.code
                       FROM assigned a
                       JOIN identity.role_permissions rp ON rp.role_id = a.role_id
                       JOIN identity.permissions p ON p.id = rp.permission_id
                       ORDER BY p.code
                   ) AS permissions
            FROM invited i
        `, [user.firebaseUid, user.email, user.firstName, user.lastName, invitedBy, codes]);

        if (!rows[0]) throw new Error("Unknown or duplicate invitation roles.");
        return rows[0];
    }

    async activatePendingUser(firebaseUid: string, email: string): Promise<boolean> {
        const { rowCount } = await this.pool.query(`
            UPDATE identity.users
            SET status = 'ACTIVE', activated_at = now(), updated_at = now()
            WHERE firebase_uid = $1 AND lower(email) = lower($2) AND status = 'PENDING'
        `, [firebaseUid, email]);

        return rowCount === 1;
    }

    findById(id: string) {
        return this.findUser("id", id);
    }

    findByFirebaseUid(firebaseUid: string) {
        return this.findUser("firebase_uid", firebaseUid);
    }

    private async findUser(column: "id" | "firebase_uid", value: string) {
        const { rows } = await this.pool.query<IdentityUser>(`
            SELECT u.id, u.firebase_uid AS "firebaseUid", u.email,
                   u.first_name AS "firstName", u.last_name AS "lastName", lower(u.status::text) AS status,
                   COALESCE(
                       jsonb_agg(jsonb_build_object(
                           'id', r.id, 'code', lower(r.code), 'name', r.name
                       ) ORDER BY r.code) FILTER (WHERE r.id IS NOT NULL),
                       '[]'::jsonb
                   ) AS roles,
                   ARRAY(
                       SELECT DISTINCT p.code
                       FROM identity.user_roles membership
                       JOIN identity.role_permissions rp ON rp.role_id = membership.role_id
                       JOIN identity.permissions p ON p.id = rp.permission_id
                       WHERE membership.user_id = u.id
                       ORDER BY p.code
                   ) AS permissions
            FROM identity.users u
            LEFT JOIN identity.user_roles ur ON ur.user_id = u.id
            LEFT JOIN identity.roles r ON r.id = ur.role_id
            WHERE u.${column} = $1
            GROUP BY u.id
        `, [value]);

        return rows[0] ?? null;
    }
}

export default IdentityRepository;
