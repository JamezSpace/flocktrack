import { cert } from "firebase-admin/app";
import { env } from "./env.config.ts";

const firebaseConfig = {
    credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY,
    })
};

export { firebaseConfig };