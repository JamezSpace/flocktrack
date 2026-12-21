import type { FastifyPluginAsync } from "fastify";
import type { I_IdentityService } from "../application/identity.service.interface.ts";
import {
    inviteUserSchema,
    invitationStatusParamsSchema,
    type InvitationStatusParams,
    type InviteUserInput
} from "../application/model/identity.service.model.ts";
import { mapIdentityError } from "./identity.error-mapper.ts";

type IdentityRoutes = FastifyPluginAsync<{ service: I_IdentityService }>;

const invitationStatusRoutes: IdentityRoutes = async (route, { service }) => {
    route.get<{ Params: InvitationStatusParams }>("/invitations/:operationId", {
        onRequest: route.authenticate,
        schema: { params: invitationStatusParamsSchema }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) {
            return reply.code(401).send({ code: "UNAUTHENTICATED" });
        }

        try {
            const result = await service.getInvitationStatus(request.params.operationId, request.principal.uid);
            return { ...result, status: result.status.toUpperCase() };
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });
};

const identityRoutes: IdentityRoutes = async (
    route, { service: identityService }
) => {
    route.addHook("onRequest", route.authenticate);

    route.post<{ Body: InviteUserInput }>("/invitations", {
        schema: { body: inviteUserSchema }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");

        if (!request.principal) {
            return reply.code(401).send({ code: "UNAUTHENTICATED" });
        }

        try {
            const inviter = await identityService.resolveIdentity(request.principal.uid);
            const result = await identityService.inviteUser(request.body, inviter.id);

            if ("operationId" in result) {
                reply.header("Location", `/api/identity/invitations/${result.operationId}`);
                return reply.code(202).send({
                    status: "ACCEPTED",
                    operationId: result.operationId
                });
            }

            return reply.code(201).send({
                status: "PROVISIONED",
                user: {
                    id: result.id,
                    email: result.email,
                    firstName: result.firstName,
                    lastName: result.lastName,
                    status: result.status,
                    roles: result.roles
                }
            });
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });

    route.get("/me", async (request, reply) => {
        reply.header("Cache-Control", "no-store");

        if (!request.principal) {
            return reply.code(401).send({ code: "UNAUTHENTICATED" });
        }

        try {
            const user = await identityService.resolveIdentity(request.principal.uid);

            // The schema does not yet map roles to capabilities.
            return { ...user, capabilities: [] };
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });
};

export default identityRoutes;
export { invitationStatusRoutes };
