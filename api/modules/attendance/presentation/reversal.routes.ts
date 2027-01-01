import type { FastifyPluginAsync } from "fastify";
import Type, { type Static } from "typebox";
import type ReversalService from "../application/reversal.service.ts";
import { InvalidReversal, ReversalStatus } from "../domain/reversal.domain.model.ts";

const uuid = Type.String({ format: "uuid" });
const params = Type.Object({ id: uuid });
const body = Type.Object({ reason: Type.String({ pattern: "\\S", maxLength: 1000 }) }, { additionalProperties: false });
const filters = Type.Object({
    status: Type.Optional(Type.Enum(ReversalStatus)),
    checkInId: Type.Optional(uuid),
    occurrenceId: Type.Optional(uuid)
}, { additionalProperties: false });
type Action = { Params: Static<typeof params>; Body: Static<typeof body> };

const reversalRoutes: FastifyPluginAsync<{ service: ReversalService }> = async (app, { service }) => {
    // Fastify otherwise coerces scalar values and removes unknown body properties.
    app.addHook("preValidation", async request => {
        if (request.method !== "POST") return;
        const input = request.body;
        if (!input || typeof input !== "object" || !("reason" in input)
            || typeof input.reason !== "string" || Object.keys(input).length !== 1)
            throw new InvalidReversal("Supply only a reason.");
    });

    app.post<Action>("/check-ins/:id/reversal-requests", { schema: { params, body } }, async (req, reply) => {
        const request = await service.request(req.principal!.uid, req.params.id, req.body.reason);
        return reply.code(201).send(request);
    });

    app.post<Action>("/check-ins/:id/reverse", { schema: { params, body } },
        req => service.reverse(req.principal!.uid, req.params.id, req.body.reason));

    for (const action of ["approve", "reject"] as const) {
        const decision = action === "approve" ? ReversalStatus.APPROVED : ReversalStatus.REJECTED;
        app.post<Action>(`/reversals/:id/${action}`, { schema: { params, body } },
            req => service.decide(req.principal!.uid, req.params.id, decision, req.body.reason));
    }

    app.get<{ Querystring: Static<typeof filters> }>("/reversals", { schema: { querystring: filters } },
        req => service.list(req.principal!.uid, req.query));
    app.get<{ Params: Static<typeof params> }>("/reversals/:id", { schema: { params } },
        req => service.details(req.principal!.uid, req.params.id));
};

export default reversalRoutes;
