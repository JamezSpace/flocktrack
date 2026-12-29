import cors from "@fastify/cors";
import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { env } from "../config/env.config.ts";

const corsPlugin: FastifyPluginAsync = async (app) => {
    if (!env.CORS_ORIGINS.length) return;

    await app.register(cors, {
        origin: env.CORS_ORIGINS,
        methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Authorization", "Content-Type"]
    });
};

export default fp(corsPlugin, {
    name: "api-cors"
});
