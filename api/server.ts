import { buildApp } from "./app.ts";
import { env } from "./config/env.config.ts";

const app = buildApp();

const start = async () => {
    try {
        await app.listen({
            port: env.PORT,
            host: env.HOST
        });
    } catch (error) {
        app.log.error(error);
        process.exit(1);
    }
};

const shutdown = async () => {
    try {
        await app.close();
    } catch (error) {
        app.log.error(error);
        process.exitCode = 1;
    }
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

await start();