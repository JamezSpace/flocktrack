import { requirePermission } from "../../identity/application/authorization.guard.ts";
import { IdentityAccessDenied } from "../../identity/application/errors/identity.errors.ts";
import { PermissionCode } from "../../identity/domain/enum/permission.enum.ts";
import { RoleCode } from "../../identity/domain/enum/identity.enum.ts";
import type AttendanceAuthorization from "./attendance.authorization.ts";
import { normalizePhoneNumber } from "../../people/application/phone-number.normalizer.ts";
import { PersonInvariantError } from "../../people/domain/person.domain.error.ts";
import { AttendanceConflict, InvalidCheckIn, type Candidate, type QuickContact } from "../domain/attendance.model.ts";
import type { I_AttendanceRepository } from "../infrastructure/attendance.repository.ts";

type WithAttendanceTransaction = <T>(work: (records: I_AttendanceRepository) => Promise<T>) => Promise<T>;

class AttendanceService {
    constructor(
        private readonly access: AttendanceAuthorization,
        private readonly withTransaction: WithAttendanceTransaction
    ) {}

    async sessions(uid: string) {
        const user = await this.access.identity(uid);
        const manager = user.permissions.includes(PermissionCode.DELEGATE_CHECK_INS);
        requirePermission(user, manager ? PermissionCode.DELEGATE_CHECK_INS : PermissionCode.RECORD_CHECK_INS);
        return this.withTransaction(records => records.sessions(manager ? null : user.id));
    }

    async delegate(uid: string, id: string, operator: string, grant: boolean) {
        const manager = await this.access.require(uid, PermissionCode.DELEGATE_CHECK_INS);
        return this.withTransaction(async records => {
            await records.lockSession(id);
            await records.delegate(id, operator, manager, grant);
        });
    }

    async transition(uid: string, id: string, action: "open" | "close") {
        const user = await this.access.identity(uid);
        const permission = action === "open" ? PermissionCode.OPEN_CHECK_INS : PermissionCode.CLOSE_CHECK_INS;
        const delegated = !user.permissions.includes(permission);
        requirePermission(user, delegated ? PermissionCode.RECORD_CHECK_INS : permission);
        return this.withTransaction(async records => {
            const session = await records.lockSession(id);
            if (delegated && (!user.roles.some(role => role.code === RoleCode.CHECK_IN_OPERATOR)
                || !await records.delegated(id, user.id)))
                throw new IdentityAccessDenied("Check-in control has not been delegated.");
            if (session.opened === (action === "open"))
                throw new AttendanceConflict("Invalid check-in transition.");
            await records.transition(id, user.id, action);
        });
    }

    async current(uid: string) {
        await this.access.require(uid, PermissionCode.RECORD_CHECK_INS);
        return this.withTransaction(records => records.current());
    }

    async search(uid: string, query: string, occurrenceId?: string) {
        await this.access.require(uid, PermissionCode.RECORD_CHECK_INS);
        const term = query.trim().replace(/\s+/g, " ");
        if (!term) return [];
        let phone = null;
        if (/^[+\d ()-]+$/.test(term)) {
            try {
                phone = normalizePhoneNumber(term);
            } catch (error) {
                if (!(error instanceof PersonInvariantError)) throw error;
                return [];
            }
        }
        return this.withTransaction(async records => records.search((await records.current(occurrenceId)).id, term, phone));
    }

    async quickCheckIn(uid: string, input: QuickContact, occurrenceId?: string) {
        const operator = await this.access.require(uid, PermissionCode.RECORD_CHECK_INS);
        const firstName = input.firstName?.trim() || null;
        const lastName = input.lastName?.trim() || null;
        if (!firstName && !lastName) throw new InvalidCheckIn("Enter a first or last name.");
        const middleName = input.middleName?.trim() || null;
        const phoneNumber = normalizePhoneNumber(input.phoneNumber);
        return this.withTransaction(async records => {
            const current = await records.current(occurrenceId);
            const id = await records.createContact({ firstName, lastName, middleName, phoneNumber });
            return records.record(current.id, "provisional", id, operator);
        });
    }

    async checkIn(uid: string, kind: Candidate["kind"], id: string, occurrenceId?: string) {
        const operator = await this.access.require(uid, PermissionCode.RECORD_CHECK_INS);
        return this.withTransaction(async records => records.record((await records.current(occurrenceId)).id, kind, id, operator));
    }

    async myCheckIns(uid: string) {
        const operator = await this.access.require(uid, PermissionCode.RECORD_CHECK_INS);
        return this.withTransaction(records => records.recordedBy(operator));
    }

    async overview(uid: string, occurrenceId?: string) {
        await this.access.require(uid, PermissionCode.READ_CHECK_INS);
        return this.withTransaction(records => records.overview(occurrenceId));
    }

    async tasks(uid: string) {
        await this.access.require(uid, PermissionCode.RECONCILE_CHECK_INS);
        return this.withTransaction(records => records.tasks());
    }

    async reconcile(uid: string, id: string, personId: string) {
        const operator = await this.access.require(uid, PermissionCode.RECONCILE_CHECK_INS);
        return this.withTransaction(records => records.reconcile(id, personId, operator));
    }
}

export default AttendanceService;
