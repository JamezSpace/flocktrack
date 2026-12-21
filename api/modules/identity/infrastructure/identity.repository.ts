import type { Pool, PoolClient } from "pg";
import type { IdentityUser, NewIdentityUser } from "../domain/identity.domain.model.ts";
import type { I_IdentityRepository } from "./identity.repository.interface.ts";

class IdentityRepository implements I_IdentityRepository {
    private readonly pool: Pool | PoolClient;

    constructor(pool: Pool | PoolClient) {
        this.pool = pool;
    }

    async createPendingUser(user: NewIdentityUser, invitedBy: string) {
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
                   i.first_name AS "firstName", i.last_name AS "lastName", lower(i.status) AS status,
                   COALESCE((
                       SELECT jsonb_agg(jsonb_build_object(
                           'id', r.id, 'code', lower(r.code), 'name', r.name
                       ) ORDER BY r.code)
                       FROM requested r JOIN assigned a ON a.role_id = r.id
                   ), '[]'::jsonb) AS roles
            FROM invited i
        `, [user.firebaseUid, user.email, user.firstName, user.lastName, invitedBy, codes]);

        if (!rows[0]) throw new Error("Unknown or duplicate invitation roles.");
        return rows[0];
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
                   u.first_name AS "firstName", u.last_name AS "lastName", lower(u.status) AS status,
                   COALESCE(
                       jsonb_agg(jsonb_build_object(
                           'id', r.id, 'code', lower(r.code), 'name', r.name
                       ) ORDER BY r.code) FILTER (WHERE r.id IS NOT NULL),
                       '[]'::jsonb
                   ) AS roles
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
