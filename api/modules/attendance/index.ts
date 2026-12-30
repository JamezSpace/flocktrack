import type { FastifyPluginAsync } from "fastify";
import IdentityRepository from "../identity/infrastructure/implementation/identity.repository.ts";
import AttendanceService from "./application/attendance.service.ts";
import AttendanceRepository from "./infrastructure/attendance.repository.ts";
import attendanceRoutes from "./presentation/attendance.routes.ts";

const attendanceModule: FastifyPluginAsync = async (app) => {
    const service = new AttendanceService(
        new IdentityRepository(app.pg.pool),
        callback => app.transactionManager.withTransaction(client => callback(new AttendanceRepository(client)))
    );

    app.register(attendanceRoutes, { service });
};

export default attendanceModule;
