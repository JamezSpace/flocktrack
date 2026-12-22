import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { PoolClient } from "pg";
import { Value } from "typebox/value";
import { createIdentityServices } from "../modules/identity/index.ts";
import { inviteUserSchema } from "../modules/identity/application/model/identity.service.model.ts";
import { RoleCode } from "../modules/identity/domain/enum/identity.enum.ts";
import { InitiatorType } from "../modules/identity/domain/abstraction/initiator.domain.model.ts";
import { InvitationStatus } from "../modules/identity/domain/enum/invitation.enum.ts";
import { createEmailService } from "../shared/email/index.ts";
import { createDatabasePool } from "./postgres-client.ts";
import { createTransactionManager } from "./transaction-manager.ts";

class BootstrapError extends Error {}

function adminInput(source: NodeJS.ProcessEnv) {
    const input = {
        email: source.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase(),
        firstName: source.BOOTSTRAP_ADMIN_FIRST_NAME?.trim(),
        lastName: source.BOOTSTRAP_ADMIN_LAST_NAME?.trim(),
        roles: [RoleCode.ADMIN]
    };

    if (!Value.Check(inviteUserSchema, input))
        throw new BootstrapError("Check BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_FIRST_NAME and BOOTSTRAP_ADMIN_LAST_NAME.");

    return input;
}

async function guardBootstrap(client: PoolClient) {
    // Hold the session lock across the check and the durable provisioning insert.
    const lock = await client.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_lock(hashtextextended('flocktrack.bootstrap-admin', 0)) AS acquired"
    );
    if (!lock.rows[0]?.acquired) throw new BootstrapError("Another bootstrap is in progress.");

    const result = await client.query<{ blocked: boolean }>(`
        SELECT EXISTS (
            SELECT 1 FROM identity.user_roles ur
            JOIN identity.roles r ON r.id = ur.role_id
            WHERE r.code = 'ADMIN'
        ) OR EXISTS (
            SELECT 1 FROM identity.provisioning_operations
            WHERE payload->'roles' ? 'admin'
        ) AS blocked
    `);
    if (result.rows[0]?.blocked !== false)
        throw new BootstrapError("An administrator or prior admin operation exists. Inspect it before proceeding.");
}

async function bootstrapAdmin() {
    const input = adminInput(process.env);
    const email = createEmailService();
    const { firebaseConfig } = await import("../config/firebase.config.ts");
    const firebase = initializeApp(firebaseConfig);
    const pool = createDatabasePool();

    try {
        const client = await pool.connect();
        try {
            await guardBootstrap(client);
            const { provisioning, invitations } = createIdentityServices(
                pool, getAuth(firebase), email, createTransactionManager(pool), client
            );
            const result = await provisioning.provisionUser(input, {
                initiatorType: InitiatorType.SYSTEM,
                initiatedBy: null
            });

            if ("operationId" in result) {
                console.log("Administrator provisioning is pending.", result.operationId);
                return;
            }

            console.log("Administrator provisioned.", result.user.id);
            if (!result.invitationId) throw new BootstrapError("No initial invitation is available.");
            const invitation = await invitations.sendInvitation(result.invitationId);
            if (invitation.status !== InvitationStatus.SENT)
                throw new BootstrapError("Invitation acceptance was not confirmed. Inspect the invitation record.");

            console.log("Administrator invitation accepted by the email provider.");
        } finally {
            // Closing this dedicated session releases its advisory lock even on failure.
            client.release(true);
        }
    } finally {
        await Promise.all([pool.end(), deleteApp(firebase)]);
    }
}

if (import.meta.main) {
    try {
        await bootstrapAdmin();
    } catch (error) {
        console.error(error instanceof BootstrapError ? error.message :
            "Bootstrap failed. Check configuration, migrations and provisioning records before retrying.");
        process.exitCode = 1;
    }
}

export { adminInput, guardBootstrap };
