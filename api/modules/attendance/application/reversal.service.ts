import { requirePermission } from "../../identity/application/authorization.guard.ts";
import { IdentityAccessDenied } from "../../identity/application/errors/identity.errors.ts";
import { PermissionCode } from "../../identity/domain/enum/permission.enum.ts";
import {
    InvalidReversal, ReversalConflict, ReversalStatus,
    type ReversalDecision, type ReversalFilter
} from "../domain/reversal.domain.model.ts";
import { ReversalPolicy } from "../domain/reversal.policy.ts";
import type { I_ReversalRepository } from "../infrastructure/reversal.repository.ts";
import type AttendanceAuthorization from "./attendance.authorization.ts";

type WithReversalTransaction = <T>(work: (records: I_ReversalRepository) => Promise<T>) => Promise<T>;

function validateReason(reason: string) {
    const text = reason.trim();
    if (!text || text.includes("\0") || text.length > 1000)
        throw new InvalidReversal("Provide a reason of up to 1000 characters.");
    
    return text;
}

class ReversalService {
    constructor(
        private readonly access: AttendanceAuthorization,
        private readonly withTransaction: WithReversalTransaction
    ) {}

    private async readScope(uid: string) {
        const user = await this.access.identity(uid);
        const permission = [PermissionCode.READ_REVERSALS, PermissionCode.REVIEW_REVERSALS]
            .find(code => user.permissions.includes(code));
        requirePermission(user, permission ?? PermissionCode.REQUEST_OWN_REVERSALS);
        
        return {
            initiator: permission ? null : user.id,
            canReadRegister: !!permission && user.permissions.includes(PermissionCode.READ_CHECK_INS)
        };
    }

    async list(uid: string, filter: ReversalFilter) {
        const scope = await this.readScope(uid);
        
        return this.withTransaction(records => records.find(filter, scope.initiator, scope.canReadRegister && !!filter.occurrenceId));
    }

    async details(uid: string, id: string) {
        const scope = await this.readScope(uid);
        
        return this.withTransaction(records => records.details(id, scope.initiator));
    }

    async request(uid: string, checkInId: string, reason: string) {
        const user = await this.access.identity(uid);
        requirePermission(user, PermissionCode.REQUEST_OWN_REVERSALS);
        const text = validateReason(reason);
        
        return this.withTransaction(async records => {
            const visit = await records.lockVisit({ checkInId });
            
            if (!ReversalPolicy.canRequest(user, visit.recordedBy))
                throw new IdentityAccessDenied("You can only request reversal of your own check-ins.");
            if (!visit.effective) throw new ReversalConflict();
            
            return records.request(checkInId, user.id, text);
        });
    }

    async reverse(uid: string, checkInId: string, reason: string) {
        const user = await this.access.identity(uid);
        requirePermission(user, PermissionCode.REVERSE_CHECK_INS);
        const text = validateReason(reason);
        
        return this.withTransaction(async records => {
            const visit = await records.lockVisit({ checkInId });
            if (!visit.effective) throw new ReversalConflict();
            const [pending] = await records.find({ checkInId, status: ReversalStatus.PENDING }, null);
            if (!ReversalPolicy.canReverse(user, pending ?? null))
                throw new IdentityAccessDenied("You cannot decide this request.");
            
            return records.reverse(checkInId, user.id, text);
        });
    }

    async decide(uid: string, id: string, decision: ReversalDecision, reason: string) {
        const user = await this.access.identity(uid);
        requirePermission(user, PermissionCode.REVIEW_REVERSALS);
        const text = validateReason(reason);
        
        return this.withTransaction(async records => {
            const visit = await records.lockVisit({ reversalId: id });
            const request = await records.details(id, null);
            if (request.status !== ReversalStatus.PENDING) throw new ReversalConflict();
            if (!ReversalPolicy.canDecide(user, request))
                throw new IdentityAccessDenied("You cannot decide your own request.");
            if (!visit.effective && decision === ReversalStatus.APPROVED) throw new ReversalConflict();
            
            return records.decide(id, user.id, decision, text);
        });
    }
}

export default ReversalService;
