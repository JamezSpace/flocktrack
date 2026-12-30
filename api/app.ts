import attendanceModule from "./modules/attendance/index.ts";
import identityModule from "./modules/identity/index.ts";
import peopleModule from "./modules/people/index.ts";
import Fastify from "fastify";
import postgres from "@fastify/postgres";
import { createTransactionManager, type TransactionManager } from "./scripts/transaction-manager.ts";
import { env } from "./config/env.config.ts";
import firebasePlugin from "./plugins/firebase.plugin.ts";
import emailPlugin from "./plugins/email.plugin.ts";
import authPlugin from "./plugins/auth.plugin.ts";
import corsPlugin from "./plugins/cors.plugin.ts";

declare module "fastify" {
    interface FastifyInstance {
        transactionManager: TransactionManager;
    }
}

const buildApp = () => {
    const app = Fastify({
        logger: true
    });

    app.register(corsPlugin);
    app.register(postgres, {
        connectionString: env.DB_CONN_STRING,
        max: 10
    });
    app.register(firebasePlugin);
    app.register(authPlugin);
    app.register(emailPlugin);

    app.after((error) => {
        if (error) throw error;

        app.decorate("transactionManager", createTransactionManager(app.pg.pool));

        app.get("/auth/verify", {
            onRequest: [app.authenticate]
        }, async (request) => {
            return {
                uid: request.principal?.uid,
                email: request.principal?.email
            };
        });
    });

    app.register(identityModule, { prefix: "/api" });
    app.register(attendanceModule, { prefix: "/api/attendance" });
    app.register(peopleModule, { prefix: "/api" });

    app.get("/health", async () => {
        return {
            status: "ok",
            service: "flocktrack-api"
        };
    });

    app.get("/ready", async (_, reply) => {
        try {
            await app.pg.query("SELECT 1");

            return { status: "ready" };
        } catch (error) {
            app.log.error(error);

            return reply.code(503).send({
                status: "unavailable"
            });
        }
    });

    return app;
};

export { buildApp };
