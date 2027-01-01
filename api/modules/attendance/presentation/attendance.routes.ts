import type ReversalService from "../application/reversal.service.ts";
import reversalRoutes from "./reversal.routes.ts";
import { InvalidReversal, ReversalConflict, ReversalNotFound } from "../domain/reversal.domain.model.ts";
import type ServiceConfigurationService from "../application/service-configuration.service.ts";
import configurationRoutes from "./service-configuration.routes.ts";
import { ConfigurationConflict, ConfigurationNotFound, InvalidConfiguration } from "../domain/service.errors.ts";
import type { FastifyPluginAsync } from "fastify";
import Type, { type Static } from "typebox";
import { Check } from "typebox/value";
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
const reason = Type.String({ pattern: "\\S", maxLength: 1000 });
// Keep the union branches disjoint without letting Fastify strip keys while trying each branch.
const late = Type.Union([
    Type.Object({ ...existing.properties, reason }, { maxProperties: 3 }),
    Type.Object({ contact: quick, reason }, { maxProperties: 2 })
]);
const search = Type.Object({ query: Type.String({ minLength: 1, maxLength: 200 }) });
const resolution = Type.Object({ provisionalId: uuid, personId: uuid });

interface AttendanceOptions {
    service: AttendanceService;
    configuration: ServiceConfigurationService;
    reversals: ReversalService;
}

const attendanceRoutes: FastifyPluginAsync<AttendanceOptions> = async (app, { service, configuration, reversals }) => {
    app.addHook("onRequest", app.authenticate);
    app.addHook("onRequest", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (!request.principal) return reply.code(401).send({ code: "UNAUTHENTICATED" });
    });

    app.setErrorHandler((error, request, reply) => {
        if (error instanceof ReversalNotFound)
            return reply.code(404).send({ code: "REVERSAL_TARGET_NOT_FOUND" });
        if (error instanceof ReversalConflict)
            return reply.code(409).send({ code: "REVERSAL_CONFLICT", message: "Check-in or request is no longer eligible for this action." });
        if (error instanceof InvalidReversal)
            return reply.code(400).send({ code: "INVALID_REVERSAL", message: error.message });
        if (error instanceof ConfigurationNotFound)
            return reply.code(404).send({ code: "CONFIGURATION_NOT_FOUND" });
        if (error instanceof InvalidConfiguration)
            return reply.code(400).send({ code: "INVALID_CONFIGURATION", message: error.message });
        if (error instanceof ConfigurationConflict)
            return reply.code(409).send({ code: "CONFIGURATION_CONFLICT", message: error.message });
        if (error instanceof AttendanceConflict)
            return reply.code(409).send({ code: "CHECK_IN_CONFLICT", message: error.message });
        if (error instanceof InvalidCheckIn || error instanceof PersonInvariantError)
            return reply.code(400).send({ code: "INVALID_CHECK_IN", message: error.message });
        if (error && typeof error === "object" && "validation" in error)
            return reply.code(400).send({ code: "INVALID_INPUT" });
        return mapIdentityError(error, request, reply);
    });

    app.register(reversalRoutes, { service: reversals });
    app.register(configurationRoutes, { service: configuration });

    const context = Type.Object({ occurrenceId: Type.Optional(uuid) });
    const occurrence = Type.Object({ id: uuid });
    const delegation = Type.Object({ id: uuid, operatorId: uuid });
    app.get("/sessions", request => service.sessions(request.principal!.uid));
    app.get("/my-check-ins", request => service.myCheckIns(request.principal!.uid));
    app.get("/current", request => service.current(request.principal!.uid));
    for (const action of ["open", "close"] as const) {
        app.post<{ Params: Static<typeof occurrence> }>(`/occurrences/:id/${action}`,
            { schema: { params: occurrence } }, async (request, reply) => {
                await service.transition(request.principal!.uid, request.params.id, action);
                return reply.code(204).send();
            });
    }
    for (const method of ["PUT", "DELETE"] as const) {
        app.route<{ Params: Static<typeof delegation> }>({
            method, url: "/occurrences/:id/delegations/:operatorId",
            schema: { params: delegation },
            handler: async (request, reply) => {
                await service.delegate(request.principal!.uid, request.params.id, request.params.operatorId, method === "PUT");
                return reply.code(204).send();
            }
        });
    }

    // Keep phone numbers out of URL logs.
    app.post<{ Querystring: Static<typeof context>; Body: Static<typeof search> }>("/search", { schema: { querystring: context, body: search } },
        request => service.search(request.principal!.uid, request.body.query, request.query.occurrenceId));

    app.post<{ Params: Static<typeof occurrence>; Body: Static<typeof search> }>(
        "/occurrences/:id/late-check-ins/search", { schema: { params: occurrence, body: search } },
        request => service.searchLate(request.principal!.uid, request.params.id, request.body.query));

    app.post<{ Params: Static<typeof occurrence>; Body: Static<typeof late> }>(
        "/occurrences/:id/late-check-ins", {
            schema: { params: occurrence, body: late },
            // Reject forged audit fields and non-string reasons before Fastify coerces the body.
            preValidation: async request => {
                if (!Check(late, request.body))
                    throw new InvalidCheckIn("Supply one attendee and a reason of up to 1000 characters.");
            }
        }, async (request, reply) => {
            const body = request.body;
            const target = "contact" in body ? {
                firstName: body.contact.firstName ?? null, middleName: body.contact.middleName ?? null,
                lastName: body.contact.lastName ?? null, phoneNumber: body.contact.phoneNumber
            } : body;
            const id = await service.recordLate(request.principal!.uid, request.params.id, target, body.reason);
            return reply.code(201).send({ id });
        });

    app.post<{ Querystring: Static<typeof context>; Body: Static<typeof quick> }>("/quick-check-ins", { schema: { querystring: context, body: quick } },
        async (request, reply) => {
            const { firstName, middleName, lastName, phoneNumber } = request.body;
            const id = await service.quickCheckIn(request.principal!.uid, {
                firstName: firstName ?? null, middleName: middleName ?? null, lastName: lastName ?? null, phoneNumber
            }, request.query.occurrenceId);
            return reply.code(201).send({ id });
        });

    app.post<{ Querystring: Static<typeof context>; Body: Static<typeof existing> }>("/check-ins", { schema: { querystring: context, body: existing } },
        async (request, reply) => {
            const id = await service.checkIn(request.principal!.uid, request.body.kind, request.body.id, request.query.occurrenceId);
            return reply.code(201).send({ id });
        });

    app.get<{ Querystring: Static<typeof context> }>("/overview", { schema: { querystring: context } },
        request => service.overview(request.principal!.uid, request.query.occurrenceId));
    app.get("/registration-tasks", request => service.tasks(request.principal!.uid));
    app.post<{ Body: Static<typeof resolution> }>("/reconcile", { schema: { body: resolution } },
        async (request, reply) => {
            await service.reconcile(request.principal!.uid, request.body.provisionalId, request.body.personId);
            return reply.code(204).send();
        });
};

export default attendanceRoutes;
