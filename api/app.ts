import Fastify from "fastify";
import postgres from "@fastify/postgres";
import { createTransactionManager, type TransactionManager } from "./scripts/transaction-manager.ts";
import { env } from "./config/env.config.ts";

declare module "fastify" {
    interface FastifyInstance {
        transactionManager: TransactionManager;
    }
}

const buildApp = () => {
    const app = Fastify({
        logger: true
    });

    app.register(postgres, {
        connectionString: env.DB_CONN_STRING,
        max: 10
    });

    app.after(() => {
        app.decorate("transactionManager", createTransactionManager(app.pg.pool));
    });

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