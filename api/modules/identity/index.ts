import type { Pool, PoolClient } from "pg";
import type { Auth } from "firebase-admin/auth";
import type { TransactionManager } from "../../scripts/transaction-manager.ts";
import type { I_EmailService } from "../../shared/email/index.ts";
import InvitationService from "./application/services/implementation/invitation.service.ts";
import InvitationRepository from "./infrastructure/implementation/invitation.repository.ts";
import ProvisioningService from "./application/services/implementation/provisioning.service.ts";
import ProvisioningRepository from "./infrastructure/implementation/provisioning.repository.ts";
import type { FastifyPluginAsync } from "fastify";
import IdentityRepository from "./infrastructure/implementation/identity.repository.ts";
import IdentityService from "./application/services/implementation/identity.service.ts";
import identityRoutes from "./presentation/identity.routes.ts";

function createIdentityServices(
    pool: Pool,
    auth: Auth,
    emailService: I_EmailService,
    transactions: TransactionManager,
    operationDb: Pool | PoolClient = pool
) {
    const repository = new IdentityRepository(pool);
    const invitations = new InvitationService({
        invitations: new InvitationRepository(pool),
        identities: repository,
        auth: auth,
        emailService: emailService
    });
    const provisioning = new ProvisioningService({
        operations: new ProvisioningRepository(operationDb),
        auth: auth,
        withTransaction: callback => transactions.withTransaction(client =>
            callback({
                identities: new IdentityRepository(client),
                invitations: new InvitationRepository(client),
                operations: new ProvisioningRepository(client)
            })
        )
    });
    return { repository, invitations, provisioning };
}

const identityModule: FastifyPluginAsync = async (identityApp) => {
    const repository = new IdentityRepository(identityApp.pg.pool);
    const invitations = new InvitationService({
        invitations: new InvitationRepository(identityApp.pg.pool),
        identities: repository,
        auth: identityApp.firebaseAuth,
        emailService: identityApp.emailService
    });
    const provisioning = new ProvisioningService({
        operations: new ProvisioningRepository(identityApp.pg.pool),
        auth: identityApp.firebaseAuth,
        withTransaction: callback => identityApp.transactionManager.withTransaction(client =>
            callback({
                identities: new IdentityRepository(client),
                invitations: new InvitationRepository(client),
                operations: new ProvisioningRepository(client)
            })
        )
    });
    const service = new IdentityService(repository, provisioning, invitations, invitationId => {
        identityApp.log.error({ invitationId }, "Could not confirm invitation delivery.");
    });
    
    identityApp.register(identityRoutes, { prefix: "/identity", service });
};

export default identityModule;
export { createIdentityServices };
