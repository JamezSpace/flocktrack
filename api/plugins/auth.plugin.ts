import fp from "fastify-plugin";
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import type { DecodedIdToken } from "firebase-admin/auth";

declare module "fastify" {
    interface FastifyRequest {
        principal: DecodedIdToken | null;
    }

    interface FastifyInstance {
        authenticate: (
            request: FastifyRequest,
            reply: FastifyReply
        ) => Promise<void>;
    }
}

const authPlugin: FastifyPluginAsync = async (app) => {
    app.decorateRequest("principal", null);
    
    app.decorate("authenticate", async (
        request: FastifyRequest,
        reply: FastifyReply
    ) => {
        const authorization = request.headers.authorization;

        const match = authorization?.match(/^Bearer\s+(\S+)$/i);
        const token = match?.[1];

        if (!token) {
            reply.code(401).send({
                code: "UNAUTHENTICATED",
                message: "A valid Bearer token is required."
            });

            return;
        }

        try {
            request.principal =
                await app.firebaseAuth.verifyIdToken(token);
        } catch (error) {
            request.log.warn({ err: error }, "Token verification failed");

            reply.code(401).send({
                code: "UNAUTHENTICATED",
                message: "Invalid or expired authentication token."
            });
        }
    });
};

export default fp(authPlugin, {
    name: "authentication",
    dependencies: ["firebase"]
});