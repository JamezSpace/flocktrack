import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { firebaseConfig } from "../config/firebase.config.ts";

declare module "fastify" {
    interface FastifyInstance {
        firebaseAuth: Auth;
    }
}

const firebasePlugin: FastifyPluginAsync = async (app) => {
    const firebaseApp = initializeApp(firebaseConfig);

    app.decorate("firebaseAuth", getAuth(firebaseApp));

    app.addHook("onClose", async () => {
        await deleteApp(firebaseApp);
    });
};

export default fp(firebasePlugin, {
    name: "firebase"
});