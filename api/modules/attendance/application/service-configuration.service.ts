import { PermissionCode as Permission, type PermissionCodeType } from "../../identity/domain/enum/permission.enum.ts";
import type { OccurrenceTime, ScheduleInput } from "../domain/service.domain.model.ts";
import { ConfigurationNotFound, InvalidConfiguration } from "../domain/service.errors.ts";
import type { I_ServiceConfigurationRepository } from "../infrastructure/service-configuration.repository.ts";
import type AttendanceAuthorization from "./attendance.authorization.ts";

type Transaction = <T>(work: (repo: I_ServiceConfigurationRepository) => Promise<T>) => Promise<T>;
type Filter = { from?: string; until?: string; serviceTypeId?: string };
const horizonDays = 56;

function validateTime(input: OccurrenceTime) {
    if (!(Date.parse(input.scheduledStartAt) < Date.parse(input.scheduledEndAt)))
        throw new InvalidConfiguration("End must follow start.");
}

class ServiceConfigurationService {
    constructor(
        private readonly access: AttendanceAuthorization,
        private readonly transaction: Transaction
    ) {}

    private async write<T>(uid: string, permission: PermissionCodeType,
        work: (repo: I_ServiceConfigurationRepository, actor: string) => Promise<T>) {
        const actor = await this.access.require(uid, permission);
        
        return this.transaction(async repo => {
            await repo.lockCalendar();
            return work(repo, actor);
        });
    }

    async generate() {
        return this.transaction(async repo => {
            await repo.lockCalendar();
            return repo.generate(horizonDays);
        });
    }

    async types(uid: string, id?: string) {
        await this.access.require(uid, Permission.READ_SERVICE_TYPES);
        return this.transaction(repo => repo.types(id));
    }

    createType(uid: string, input: { code: string; name: string; description?: string }) {
        return this.write(uid, Permission.CREATE_SERVICE_TYPES, (repo, actor) =>
            repo.createType(input.code, input.name.trim(), input.description?.trim() || null, actor));
    }

    updateType(uid: string, id: string, input: { name?: string; description?: string | null }) {
        return this.write(uid, Permission.UPDATE_SERVICE_TYPES, async repo => {
            const type = await repo.activeType(id);
            
            return repo.updateType(id, input.name?.trim() ?? type.name,
                input.description === undefined ? type.description : input.description?.trim() || null, true);
        });
    }

    discontinueType(uid: string, id: string) {
        return this.write(uid, Permission.DISCONTINUE_SERVICE_TYPES, async repo => {
            const type = await repo.activeType(id);
            return repo.updateType(id, type.name, type.description, false);
        });
    }

    async schedules(uid: string, id?: string) {
        await this.access.require(uid, Permission.READ_SCHEDULES);
        return this.transaction(repo => repo.schedules(id));
    }

    schedule(uid: string, target: { serviceTypeId: string } | { scheduleId: string }, input: ScheduleInput) {
        const permission = "scheduleId" in target ? Permission.REVISE_SCHEDULES : Permission.CREATE_SCHEDULES;
        
        return this.write(uid, permission, async (repo, actor) => {
            if (input.startTime >= input.endTime || !Number.isInteger(input.weekday)
                || input.weekday < 1 || input.weekday > 7)
                throw new InvalidConfiguration("Invalid weekly time slot.");
            const source = "scheduleId" in target
                ? await repo.endSchedule(target.scheduleId, actor, input.effectiveFrom)
                : { serviceTypeId: target.serviceTypeId, seriesId: undefined };
            await repo.activeType(source.serviceTypeId);
            const schedule = await repo.addSchedule(source.serviceTypeId, input, actor, source.seriesId);
            await repo.generate(horizonDays);
            return schedule;
        });
    }

    discontinueSchedule(uid: string, id: string) {
        return this.write(uid, Permission.DISCONTINUE_SCHEDULES, (repo, actor) => repo.endSchedule(id, actor));
    }

    async occurrences(uid: string, filter: Filter, id?: string) {
        await this.access.require(uid, Permission.READ_OCCURRENCES);
        
        if (filter.from && filter.until && filter.from > filter.until)
            throw new InvalidConfiguration("Invalid date range.");
        
        return this.transaction(repo => repo.occurrences(id, filter.from, filter.until, filter.serviceTypeId));
    }

    oneOff(uid: string, input: OccurrenceTime & { serviceTypeId: string; name?: string }) {
        return this.write(uid, Permission.CREATE_OCCURRENCES, async (repo, actor) => {
            validateTime(input);
            const type = await repo.activeType(input.serviceTypeId);
            return repo.oneOff(type, input.name?.trim() ?? type.name, input, actor);
        });
    }

    change(uid: string, id: string, change: OccurrenceTime | string) {
        const permission = typeof change === "string" ? Permission.CANCEL_OCCURRENCES : Permission.RESCHEDULE_OCCURRENCES;
        
        return this.write(uid, permission, async (repo, actor) => {
            if (typeof change !== "string") validateTime(change);
            if (!(await repo.occurrences(id)).length) throw new ConfigurationNotFound();
            return repo.changeOccurrence(id, actor, typeof change === "string" ? change.trim() : change);
        });
    }
}

export default ServiceConfigurationService;
