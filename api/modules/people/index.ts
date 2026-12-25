import type { FastifyPluginAsync } from "fastify";
import IdentityRepository from "../identity/infrastructure/implementation/identity.repository.ts";
import PeopleService from "./application/services/implementation/people.service.ts";
import PersonRepository from "./infrastructure/implementation/person.repository.ts";
import PeopleReferenceRepository from "./infrastructure/implementation/reference-data.repository.ts";
import peopleRoutes from "./presentation/people.routes.ts";

const peopleModule: FastifyPluginAsync = async (app) => {
    const service = new PeopleService({
        identities: new IdentityRepository(app.pg.pool),
        withTransaction: callback => app.transactionManager.withTransaction(client =>
            callback({
                persons: new PersonRepository(client),
                referenceData: new PeopleReferenceRepository(client)
            })
        )
    });

    app.register(peopleRoutes, { prefix: "/people", service });
};

export default peopleModule;
