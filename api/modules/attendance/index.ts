import ReversalService from "./application/reversal.service.ts";
import ReversalRepository from "./infrastructure/reversal.repository.ts";
import ServiceConfigurationService from "./application/service-configuration.service.ts";
import ServiceConfigurationRepository from "./infrastructure/service-configuration.repository.ts";
import AttendanceAuthorization from "./application/attendance.authorization.ts";
import type { FastifyPluginAsync } from "fastify";
import IdentityRepository from "../identity/infrastructure/implementation/identity.repository.ts";
import AttendanceService from "./application/attendance.service.ts";
import AttendanceRepository from "./infrastructure/attendance.repository.ts";
import attendanceRoutes from "./presentation/attendance.routes.ts";

const attendanceModule: FastifyPluginAsync = async (app) => {
    const access = new AttendanceAuthorization(new IdentityRepository(app.pg.pool));
    const configuration = new ServiceConfigurationService(access,
        callback => app.transactionManager.withTransaction(client => callback(new ServiceConfigurationRepository(client)))
    );
    const service = new AttendanceService(access,
        callback => app.transactionManager.withTransaction(client => callback(new AttendanceRepository(client)))
    );

    const reversals = new ReversalService(access,
        callback => app.transactionManager.withTransaction(client => callback(new ReversalRepository(client)))
    );

    app.register(attendanceRoutes, { service, configuration, reversals });

    let timer: NodeJS.Timeout;
    const maintainCalendar = async () => {
        try {
            await configuration.generate();
        } catch (error) {
            app.log.error({ err: error }, "Could not extend the attendance calendar.");
        }
    };
    app.addHook("onReady", async () => {
        await maintainCalendar();
        timer = setInterval(maintainCalendar, 60 * 60 * 1000);
        timer.unref();
    });
    app.addHook("onClose", async () => clearInterval(timer));
};

export default attendanceModule;
