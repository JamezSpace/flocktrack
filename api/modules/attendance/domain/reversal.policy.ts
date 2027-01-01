import { AuthorizationPolicy } from "../../identity/domain/authorization.policy.ts";
import type { IdentityUser } from "../../identity/domain/abstraction/identity.domain.model.ts";
import { PermissionCode } from "../../identity/domain/enum/permission.enum.ts";
import { ReversalStatus, type CheckInReversal } from "./reversal.domain.model.ts";

class ReversalPolicy {
    static canRequest(user: IdentityUser, recordedBy: string): boolean {
        return user.id === recordedBy
            && AuthorizationPolicy.hasPermission(user, PermissionCode.REQUEST_OWN_REVERSALS);
    }

    static canReverse(user: IdentityUser, pending: CheckInReversal | null): boolean {
        return AuthorizationPolicy.hasPermission(user, PermissionCode.REVERSE_CHECK_INS)
            && (!pending || ReversalPolicy.canDecide(user, pending));
    }

    static canDecide(user: IdentityUser, request: CheckInReversal): boolean {
        return request.status === ReversalStatus.PENDING
            && AuthorizationPolicy.hasPermission(user, PermissionCode.REVIEW_REVERSALS)
            && request.initiatedBy !== user.id;
    }
}

export { ReversalPolicy };
