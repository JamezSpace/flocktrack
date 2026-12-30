import { InitiatorType, type Initiator } from "../../../domain/abstraction/initiator.domain.model.ts";
import {
    AttemptsExhausted,
    LeaseLost,
    IdentityConflict,
    errorCode,
    permanentFailureCode
} from "../../errors/provisioning.errors.ts";
import { InvitationNotFound, translateIdentityError } from "../../errors/identity.errors.ts";
import { randomUUID } from "node:crypto";
import { ProvisioningStatus } from "../../../domain/enum/provisioning.enum.ts";
import type { Auth } from "firebase-admin/auth";
import { RoleCode, UserStatus } from "../../../domain/enum/identity.enum.ts";
import type { I_IdentityRepository } from "../../../infrastructure/abstraction/identity.repository.interface.ts";
import type { I_ProvisioningRepository } from "../../../infrastructure/abstraction/provisioning.repository.interface.ts";
import type { InviteUserInput } from "../../model/identity.service.model.ts";
import type { I_InvitationRepository } from "../../../infrastructure/abstraction/invitation.repository.interface.ts";
import { InvitationStatus } from "../../../domain/enum/invitation.enum.ts";
import type { I_ProvisioningService, ProvisionedIdentity } from "../abstraction/provisioning.service.interface.ts";
import type { IdentityUser } from "../../../domain/abstraction/identity.domain.model.ts";
import type { ProvisioningOperation, ProvisioningLease } from "../../../domain/abstraction/provisioning.domain.model.ts";

type ProvisioningAuth = Pick<Auth, "getUser" | "createUser">;

interface ProvisioningDependencies {
    operations: I_ProvisioningRepository;
    auth: ProvisioningAuth;
    withTransaction<T>(callback: (repositories: {
        identities: I_IdentityRepository;
        invitations: I_InvitationRepository;
        operations: I_ProvisioningRepository;
    }) => Promise<T>): Promise<T>;
}

const leaseDurationMs = 30_000;
const maxAttempts = 5;

class ProvisioningService implements I_ProvisioningService {
    private readonly executorId = randomUUID();

    constructor(private readonly dependencies: ProvisioningDependencies) { }

    async getInvitationStatus(operationId: string) {
        const operation = await this.dependencies.operations.findById(operationId).catch(translateIdentityError);
        if (!operation) throw new InvitationNotFound();

        const { status, createdAt, updatedAt, completedAt } = operation;
        return { operationId, status, createdAt, updatedAt, completedAt };
    }

    async provisionUser(input: InviteUserInput, initiator: Initiator) {
        const { operations } = this.dependencies;
        const { email, firstName, lastName, roles } = input;

        const operation = await operations.create({
            firebaseUid: randomUUID(),
            email: email.trim().toLowerCase(),
            payload: { firstName, lastName, roles },
            ...initiator
        }).catch(translateIdentityError);

        const claimed = await operations.claim(operation.id, this.executorId, leaseDurationMs)
            .catch(translateIdentityError);
        if (!claimed) return { operationId: operation.id };

        return this.executeOperation(claimed).catch(translateIdentityError);
    }

    private async executeOperation(operation: ProvisioningOperation): Promise<ProvisionedIdentity> {
        const lease: ProvisioningLease = {
            operationId: operation.id,
            lockedBy: this.executorId,
            attemptCount: operation.attemptCount
        };

        try {
            if (operation.payload.roles.some(code => !Object.values(RoleCode).includes(code)))
                throw new IdentityConflict("Provisioning references an unsupported role.");

            await this.withLeaseRenewal(lease, check => this.ensureFirebaseUser(operation, check));
            return await this.completeProvisioning(operation, lease);
        } catch (error) {
            if (error instanceof LeaseLost) throw error;

            // A lost COMMIT acknowledgement can mean completion already succeeded.
            let recorded;
            try {
                recorded = await this.handleFailure(lease, error);
            } catch (failure) {
                throw new AggregateError([error, failure], "Could not record provisioning failure.");
            }
            if (!recorded) {
                const { operations, withTransaction } = this.dependencies;
                const current = await operations.findById(operation.id);
                if (current?.status === ProvisioningStatus.COMPLETED) {
                    return withTransaction(async ({ identities, invitations }) => {
                        const user = await identities.findByFirebaseUid(operation.firebaseUid);
                        if (!user) throw new IdentityConflict("Completed operation has no identity.");
                        this.validateIdentity(user, operation);

                        const history = await invitations.findByUserId(user.id);
                        const initial = history.length === 1 ? history[0] : undefined;
                        const invitationId = user.status === UserStatus.PENDING &&
                            initial?.initiatorType === operation.initiatorType &&
                            initial.initiatedBy === operation.initiatedBy &&
                            initial.status === InvitationStatus.PENDING && initial.attemptCount === 0
                            ? initial.id : null;

                        return { user, invitationId };
                    });
                }
                throw new LeaseLost("Provisioning operation is no longer owned.", { cause: error });
            }
            throw error;
        }
    }

    private async withLeaseRenewal(lease: ProvisioningLease, work: (check: () => Promise<void>) => Promise<void>) {
        let lost: LeaseLost | undefined;
        let pending: Promise<void> | undefined;
        const check = async () => {
            await pending;
            if (lost) throw lost;
        };

        const renew = async () => {
            try {
                if (!await this.dependencies.operations.renewLease(lease, leaseDurationMs))
                    lost = new LeaseLost("Provisioning lease was reclaimed.");
            } catch (cause) {
                lost = new LeaseLost("Could not verify provisioning ownership.", { cause });
            }
        };

        const timer = setInterval(() => {
            if (!pending && !lost) pending = renew().finally(() => { pending = undefined; });
        }, leaseDurationMs / 3);

        try {
            await work(check);
        } finally {
            // Drain the heartbeat before the transaction takes the operation row lock.
            clearInterval(timer);
            await check();
        }
    }

    private async ensureFirebaseUser(operation: ProvisioningOperation, check: () => Promise<void>) {
        const { auth } = this.dependencies;
        const { firebaseUid, email, payload } = operation;

        let account;
        try {
            account = await auth.getUser(firebaseUid);
        } catch (error) {
            if (errorCode(error) !== "auth/user-not-found") throw error;

            await check();
            if (operation.attemptCount > maxAttempts) throw new AttemptsExhausted();

            try {
                account = await auth.createUser({
                    uid: firebaseUid,
                    email,
                    displayName: `${payload.firstName} ${payload.lastName}`
                });
            } catch (creationError) {
                // Another attempt may have created the same UID after our lookup.
                const code = errorCode(creationError);

                if (code !== "auth/uid-already-exists" && code !== "auth/email-already-exists") throw creationError;

                try {
                    account = await auth.getUser(firebaseUid);
                } catch (lookupError) {
                    if (errorCode(lookupError) === "auth/user-not-found") throw creationError;
                    throw lookupError;
                }
            }
        }

        if (account.uid !== firebaseUid || account.email?.toLowerCase() !== email)
            throw new IdentityConflict("Firebase account does not match provisioning operation.");
    }

    private validateIdentity(user: IdentityUser, operation: ProvisioningOperation) {
        const { payload, email, firebaseUid } = operation;
        const codes = new Set(user.roles.map(role => role.code));

        if (user.firebaseUid !== firebaseUid || user.email.toLowerCase() !== email ||
            user.firstName !== payload.firstName || user.lastName !== payload.lastName ||
            codes.size !== payload.roles.length || !payload.roles.every((code) => codes.has(code)) ||
            (user.status !== UserStatus.PENDING && user.status !== UserStatus.ACTIVE)) {
            throw new IdentityConflict("Stored identity does not match provisioning operation.");
        }
    }

    private completeProvisioning(operation: ProvisioningOperation, lease: ProvisioningLease) {
        return this.dependencies.withTransaction(async ({ identities, operations, invitations }) => {
            if (!await operations.renewLease(lease, leaseDurationMs))
                throw new LeaseLost("Provisioning lease expired before persistence.");


            const { firebaseUid, email, payload, initiatedBy } = operation;
            const existing = await identities.findByFirebaseUid(firebaseUid);

            if (existing) this.validateIdentity(existing, operation);
            else if (lease.attemptCount > maxAttempts) throw new AttemptsExhausted();

            const user = existing ?? await identities.createPendingUser({
                ...payload, firebaseUid, email
            }, initiatedBy);

            let invitationId: string | null = null;
            if (user.status === UserStatus.PENDING) {
                const history = existing ? await invitations.findByUserId(user.id) : [];
                if (!history.length) {
                    const initiator: Initiator = operation.initiatorType === InitiatorType.SYSTEM
                        ? { initiatorType: InitiatorType.SYSTEM, initiatedBy: null }
                        : { initiatorType: InitiatorType.USER, initiatedBy: operation.initiatedBy };

                    const invitation = await invitations.create({ userId: user.id, ...initiator });
                    invitationId = invitation.id;
                }
            }

            if (!await operations.markCompleted(lease))
                throw new LeaseLost("Provisioning lease expired before completion.");

            return { user, invitationId };
        });
    }

    private async handleFailure(lease: ProvisioningLease, error: unknown) {
        const { operations } = this.dependencies;
        const permanent = permanentFailureCode(error);
        const reason = permanent ?? "PROVISIONING_ERROR";

        if (permanent || lease.attemptCount >= maxAttempts)
            return operations.markFailed(lease, reason);

        const delayMs = 1000 * 2 ** (lease.attemptCount - 1);

        return operations.markRecoveryRequired(lease, reason, new Date(Date.now() + delayMs));
    }

    async recoverNext() {
        const operation = await this.dependencies.operations.claimNext(this.executorId, leaseDurationMs)
            .catch(translateIdentityError);

        if (!operation) return null;

        const { user } = await this.executeOperation(operation).catch(translateIdentityError);
        return user;
    }
}

export default ProvisioningService;
