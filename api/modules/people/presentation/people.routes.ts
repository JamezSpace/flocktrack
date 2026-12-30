import { referenceInputSchema, referenceParamsSchema, type ReferenceInput } from "../application/model/reference-data.service.model.ts";
import type { FastifyPluginAsync } from "fastify";
import type { I_PeopleService } from "../application/services/abstraction/people.service.interface.ts";
import {
    registerPersonSchema,
    registerPersonResponseSchema,
    type RegisterPersonInput,
    type RegisterPersonResponse
} from "../application/model/people.service.model.ts";
import { mapPeopleError } from "./people.error-mapper.ts";

type PeopleRoutes = FastifyPluginAsync<{ service: I_PeopleService }>;

const peopleRoutes: PeopleRoutes = async (route, { service }) => {
    route.addHook("onRequest", route.authenticate);

    route.get("/reference-data", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });

        try {
            return await service.listReferenceData(request.principal.uid);
        } catch (error) {
            return mapPeopleError(error, request, reply);
        }
    });

    route.post<{ Body: ReferenceInput }>("/reference-data", {
        schema: { body: referenceInputSchema }
    }, async (request, reply) => {
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });
        try {
            const id = await service.saveReferenceData(request.body, request.principal.uid);
            return reply.code(201).send({ id });
        } catch (error) {
            return mapPeopleError(error, request, reply);
        }
    });

    route.patch<{ Body: ReferenceInput; Params: { id: string } }>("/reference-data/:id", {
        schema: { body: referenceInputSchema, params: referenceParamsSchema }
    }, async (request, reply) => {
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });
        try {
            const id = await service.saveReferenceData(request.body, request.principal.uid, request.params.id);
            return { id };
        } catch (error) {
            return mapPeopleError(error, request, reply);
        }
    });

    route.post<{
        Body: RegisterPersonInput;
        Reply: {
            201: RegisterPersonResponse;
            401: { code: string };
        };
    }>("/persons", {
        schema: {
            body: registerPersonSchema,
            response: { 201: registerPersonResponseSchema }
        }
    }, async (request, reply) => {
        reply.header("Cache-Control", "no-store");

        if (!request.principal)
            return reply.code(401).send({ code: "UNAUTHENTICATED" });

        try {
            const person = await service.registerPerson(request.body, request.principal.uid);

            return reply.code(201).send({
                id: person.id,
                firstName: person.firstName,
                lastName: person.lastName,
                profileVersion: person.profileVersion.toString(),
                createdAt: person.createdAt.toISOString()
            });
        } catch (error) {
            return mapPeopleError(error, request, reply);
        }
    });
};

export default peopleRoutes;
