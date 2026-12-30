import type { FastifyPluginAsync } from "fastify";
import Type, { type Static } from "typebox";
import { mapIdentityError } from "../../identity/presentation/identity.error-mapper.ts";
import { PersonInvariantError } from "../../people/domain/person.domain.error.ts";
import type AttendanceService from "../application/attendance.service.ts";
import { AttendanceConflict, InvalidCheckIn } from "../domain/attendance.model.ts";

const name = Type.Optional(Type.Union([Type.String({ maxLength: 100 }), Type.Null()]));
const uuid = Type.String({ format: "uuid" });
const quick = Type.Object({
    firstName: name, middleName: name, lastName: name,
    phoneNumber: Type.String({ minLength: 1, maxLength: 32 })
}, { additionalProperties: false });
const existing = Type.Object({
    id: uuid, kind: Type.Union([Type.Literal("registered"), Type.Literal("provisional")])
}, { additionalProperties: false });
const search = Type.Object({ query: Type.String({ minLength: 1, maxLength: 200 }) });
const resolution = Type.Object({ provisionalId: uuid, personId: uuid });

const attendanceRoutes: FastifyPluginAsync<{ service: AttendanceService }> = async (app, { service }) => {
    app.addHook("onRequest", app.authenticate);
    app.addHook("onRequest", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });
    });

    app.setErrorHandler((error, request, reply) => {
        if (error instanceof AttendanceConflict)
            return reply.code(409).send({ code: "CHECK_IN_CONFLICT", message: error.message });
        if (error instanceof InvalidCheckIn || error instanceof PersonInvariantError)
            return reply.code(400).send({ code: "INVALID_CHECK_IN", message: error.message });
        if (error && typeof error === "object" && "validation" in error)
            return reply.code(400).send({ code: "INVALID_INPUT" });
        return mapIdentityError(error, request, reply);
    });

    // Keep phone numbers out of URL logs.
    app.post<{ Body: Static<typeof search> }>("/search", { schema: { body: search } },
        request => service.search(request.principal!.uid, request.body.query));

    app.post<{ Body: Static<typeof quick> }>("/quick-check-ins", { schema: { body: quick } },
        async (request, reply) => {
            const { firstName, middleName, lastName, phoneNumber } = request.body;
            const id = await service.quickCheckIn(request.principal!.uid, {
                firstName: firstName ?? null, middleName: middleName ?? null, lastName: lastName ?? null, phoneNumber
            });
            return reply.code(201).send({ id });
        });

    app.post<{ Body: Static<typeof existing> }>("/check-ins", { schema: { body: existing } },
        async (request, reply) => {
            const id = await service.checkIn(request.principal!.uid, request.body.kind, request.body.id);
            return reply.code(201).send({ id });
        });

    app.get("/overview", request => service.overview(request.principal!.uid));
    app.get("/registration-tasks", request => service.tasks(request.principal!.uid));
    app.post<{ Body: Static<typeof resolution> }>("/reconcile", { schema: { body: resolution } },
        async (request, reply) => {
            await service.reconcile(request.principal!.uid, request.body.provisionalId, request.body.personId);
            return reply.code(204).send();
        });
};

export default attendanceRoutes;
