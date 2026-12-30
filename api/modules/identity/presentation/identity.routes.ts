import type { FastifyPluginAsync } from "fastify";
import type { I_IdentityService } from "../application/services/abstraction/identity.service.interface.ts";
import {
    identityResponseSchema,
    inviteUserSchema,
    invitationStatusParamsSchema,
    emailInvitationParamSchema,
    type EmailInvitationParam,
    type InvitationStatusParams,
    type InviteUserInput
} from "../application/model/identity.service.model.ts";
import { IdentityAccessDenied, IdentityPending } from "../application/errors/identity.errors.ts";
import { mapIdentityError } from "./identity.error-mapper.ts";
import type { IdentityUser } from "../domain/abstraction/identity.domain.model.ts";

type IdentityRoutes = FastifyPluginAsync<{ service: I_IdentityService }>;

const identityRoutes: IdentityRoutes = async (route, { service: identityService }) => {
    route.addHook("onRequest", route.authenticate);

    route.get("/invitations", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });

        try {
            return await identityService.listInvitations(request.principal.uid);
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });

    route.get<{ Params: InvitationStatusParams }>("/invitations/:operationId", {
        schema: { params: invitationStatusParamsSchema }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) {
            return reply.code(401).send({ code: "UNAUTHENTICATED" });
        }

        try {
            const result = await identityService.getInvitationStatus(request.params.operationId, request.principal.uid);
            
            return { ...result, status: result.status.toUpperCase() };
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });

    route.post<{ Params: EmailInvitationParam }>("/users/:userId/invitations/resend", {
        schema: { params: emailInvitationParamSchema }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });

        try {
            const admin = await identityService.resolveIdentity(request.principal.uid);
            const invitation = await identityService.resendInvitation(request.params.userId, admin.id);
            const { id, userId, status, createdAt, sentAt } = invitation;
            return reply.code(201).send({ invitationId: id, userId, deliveryStatus: status, createdAt, sentAt });
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });

    route.post("/activate", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        const principal = request.principal;
        if (!principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });

        try {
            if (!principal.email_verified || !principal.email)
                throw new IdentityAccessDenied("A verified email is required for activation.");

            const user = await identityService.activateUser(principal.uid, principal.email);
            return { id: user.id, status: user.status };
        } catch (error) {
            return mapIdentityError(error, request, reply);
        }
    });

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
                reply.header("Location", `${route.prefix}/invitations/${result.operationId}`);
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

    route.get<{ Reply: { 200: IdentityUser; 401: { code: string }; 403: { code: string } } }>("/me", {
        schema: { response: { 200: identityResponseSchema } }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");

        if (!request.principal) {
            return reply.code(401).send({ code: "UNAUTHENTICATED" });
        }

        try {
            return await identityService.resolveIdentity(request.principal.uid);
        } catch (error) {
            if (error instanceof IdentityPending) {
                const verified = request.principal.email_verified && request.principal.email;
                return reply.code(403).send({
                    code: verified ? "ACTIVATION_REQUIRED" : "EMAIL_VERIFICATION_REQUIRED"
                });
            }

            return mapIdentityError(error, request, reply);
        }
    });
};

export default identityRoutes;
