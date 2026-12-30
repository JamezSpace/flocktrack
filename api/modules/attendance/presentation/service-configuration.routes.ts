import type { FastifyPluginAsync } from "fastify";
import Type, { type Static } from "typebox";
import { ConfigurationNotFound } from "../domain/service.errors.ts";
import type ServiceConfigurationService from "../application/service-configuration.service.ts";

const strict = { additionalProperties: false };
const uuid = Type.String({ format: "uuid" });
const params = Type.Object({ id: uuid });
type Params = { Params: Static<typeof params> };
const name = Type.String({ pattern: "\\S", maxLength: 120 });
const description = Type.String({ maxLength: 500 });
const createType = Type.Object({
    code: Type.String({ pattern: "^[a-z][a-z0-9-]{0,63}$" }), name, description: Type.Optional(description)
}, strict);
const updateType = Type.Object({
    name: Type.Optional(name), description: Type.Optional(Type.Union([description, Type.Null()]))
}, { ...strict, minProperties: 1 });
const time = Type.String({ pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" });
const date = Type.String({ format: "date" });
const slot = {
    weekday: Type.Integer({ minimum: 1, maximum: 7 }), startTime: time, endTime: time, effectiveFrom: date
};
const schedule = Type.Object({ serviceTypeId: uuid, ...slot }, strict);
const revision = Type.Object(slot, strict);
const instant = Type.String({ format: "date-time" });
const times = { scheduledStartAt: instant, scheduledEndAt: instant };
const oneOff = Type.Object({ serviceTypeId: uuid, name: Type.Optional(name), ...times }, strict);
const move = Type.Object(times, strict);
const cancel = Type.Object({ reason: Type.String({ pattern: "\\S", maxLength: 500 }) }, strict);
const filter = Type.Object({
    from: Type.Optional(date), until: Type.Optional(date), serviceTypeId: Type.Optional(uuid)
}, strict);

function single<T>(items: T[]) {
    if (!items[0]) throw new ConfigurationNotFound();
    return items[0];
}

const configurationRoutes: FastifyPluginAsync<{ service: ServiceConfigurationService }> = async (app, { service }) => {
    app.get("/service-types", req => service.types(req.principal!.uid));
    app.get<Params>("/service-types/:id", { schema: { params } },
        async req => single(await service.types(req.principal!.uid, req.params.id)));
    app.post<{ Body: Static<typeof createType> }>("/service-types", { schema: { body: createType } },
        async (req, reply) => reply.code(201).send(await service.createType(req.principal!.uid, req.body)));
    app.patch<Params & { Body: Static<typeof updateType> }>("/service-types/:id", { schema: { params, body: updateType } },
        req => service.updateType(req.principal!.uid, req.params.id, req.body));
    app.post<Params>("/service-types/:id/discontinue", { schema: { params } },
        req => service.discontinueType(req.principal!.uid, req.params.id));

    app.get("/schedules", req => service.schedules(req.principal!.uid));
    app.get<Params>("/schedules/:id", { schema: { params } },
        async req => single(await service.schedules(req.principal!.uid, req.params.id)));
    app.post<{ Body: Static<typeof schedule> }>("/schedules", { schema: { body: schedule } },
        async (req, reply) => reply.code(201).send(await service.schedule(req.principal!.uid, { serviceTypeId: req.body.serviceTypeId }, req.body)));
    app.post<Params & { Body: Static<typeof revision> }>("/schedules/:id/revise", { schema: { params, body: revision } },
        req => service.schedule(req.principal!.uid, { scheduleId: req.params.id }, req.body));
    app.post<Params>("/schedules/:id/discontinue", { schema: { params } },
        req => service.discontinueSchedule(req.principal!.uid, req.params.id));

    app.get<{ Querystring: Static<typeof filter> }>("/occurrences", { schema: { querystring: filter } },
        req => service.occurrences(req.principal!.uid, req.query));
    app.get<Params>("/occurrences/:id", { schema: { params } },
        async req => single(await service.occurrences(req.principal!.uid, {}, req.params.id)));
    app.post<{ Body: Static<typeof oneOff> }>("/occurrences", { schema: { body: oneOff } },
        async (req, reply) => reply.code(201).send(await service.oneOff(req.principal!.uid, req.body)));
    app.post<Params & { Body: Static<typeof move> }>("/occurrences/:id/reschedule", { schema: { params, body: move } },
        req => service.change(req.principal!.uid, req.params.id, req.body));
    app.post<Params & { Body: Static<typeof cancel> }>("/occurrences/:id/cancel", { schema: { params, body: cancel } },
        req => service.change(req.principal!.uid, req.params.id, req.body.reason));
};

export default configurationRoutes;
