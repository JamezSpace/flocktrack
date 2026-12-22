import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { createEmailService, type I_EmailService } from "../shared/email/index.ts";

declare module "fastify" {
    interface FastifyInstance {
        emailService: I_EmailService;
    }
}

const emailPlugin: FastifyPluginAsync = async (app) => {
    app.decorate("emailService", createEmailService());
};

export default fp(emailPlugin, {
    name: "email"
});
