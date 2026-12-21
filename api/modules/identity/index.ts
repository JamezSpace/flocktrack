import ProvisioningService from "./application/provisioning.service.ts";
import ProvisioningRepository from "./infrastructure/provisioning.repository.ts";
import type { FastifyPluginAsync } from "fastify";
import IdentityRepository from "./infrastructure/identity.repository.ts";
import IdentityService from "./application/identity.service.ts";
import identityRoutes, { invitationStatusRoutes } from "./presentation/identity.routes.ts";

const identityModule: FastifyPluginAsync = async (identityApp) => {
    const repository = new IdentityRepository(identityApp.pg.pool);
    const provisioning = new ProvisioningService({
        operations: new ProvisioningRepository(identityApp.pg.pool),
        auth: identityApp.firebaseAuth,
        withTransaction: callback => identityApp.transactionManager.withTransaction(client =>
            callback({
                identities: new IdentityRepository(client),
                operations: new ProvisioningRepository(client)
            })
        )
    });
    const service = new IdentityService(repository, provisioning);
    
    identityApp.register(identityRoutes, { prefix: "/identity", service });
    identityApp.register(invitationStatusRoutes, { prefix: "/identity", service });
    identityApp.register(invitationStatusRoutes, { prefix: "/api/identity", service });
};

export default identityModule;
