import { requirePermission } from "../../identity/application/authorization.guard.ts";
import { IdentityNotFound } from "../../identity/application/errors/identity.errors.ts";
import { PermissionCode, type PermissionCodeType } from "../../identity/domain/enum/permission.enum.ts";
import type { I_IdentityRepository } from "../../identity/infrastructure/abstraction/identity.repository.interface.ts";
import { normalizePhoneNumber } from "../../people/application/phone-number.normalizer.ts";
import { PersonInvariantError } from "../../people/domain/person.domain.error.ts";
import { InvalidCheckIn, type Candidate, type QuickContact } from "../domain/attendance.model.ts";
import type { I_AttendanceRepository } from "../infrastructure/attendance.repository.ts";

type WithAttendanceTransaction = <T>(work: (records: I_AttendanceRepository) => Promise<T>) => Promise<T>;

class AttendanceService {
    constructor(
        private readonly identities: Pick<I_IdentityRepository, "findByFirebaseUid">,
        private readonly withTransaction: WithAttendanceTransaction
    ) {}

    private async authorize(uid: string, permission: PermissionCodeType) {
        const user = await this.identities.findByFirebaseUid(uid);
        if (!user) throw new IdentityNotFound();
        requirePermission(user, permission);
        return user.id;
    }

    async search(uid: string, query: string) {
        await this.authorize(uid, PermissionCode.RECORD_CHECK_INS);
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
        return this.withTransaction(records => records.search(term, phone));
    }

    async quickCheckIn(uid: string, input: QuickContact) {
        const operator = await this.authorize(uid, PermissionCode.RECORD_CHECK_INS);
        const firstName = input.firstName?.trim() || null;
        const lastName = input.lastName?.trim() || null;
        if (!firstName && !lastName) throw new InvalidCheckIn("Enter a first or last name.");
        const middleName = input.middleName?.trim() || null;
        const phoneNumber = normalizePhoneNumber(input.phoneNumber);
        return this.withTransaction(async records => {
            const id = await records.createContact({ firstName, lastName, middleName, phoneNumber });
            return records.record("provisional", id, operator);
        });
    }

    async checkIn(uid: string, kind: Candidate["kind"], id: string) {
        const operator = await this.authorize(uid, PermissionCode.RECORD_CHECK_INS);
        return this.withTransaction(records => records.record(kind, id, operator));
    }

    async overview(uid: string) {
        await this.authorize(uid, PermissionCode.READ_CHECK_INS);
        return this.withTransaction(records => records.overview());
    }

    async tasks(uid: string) {
        await this.authorize(uid, PermissionCode.RECONCILE_CHECK_INS);
        return this.withTransaction(records => records.tasks());
    }

    async reconcile(uid: string, id: string, personId: string) {
        const operator = await this.authorize(uid, PermissionCode.RECONCILE_CHECK_INS);
        return this.withTransaction(records => records.reconcile(id, personId, operator));
    }
}

export default AttendanceService;
