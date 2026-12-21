import { InvitationNotFound, IdentityUnavailable, translateIdentityError } from "./errors/identity.errors.ts";
import type { IdentityUser } from "../domain/identity.domain.model.ts";
import { randomUUID } from "node:crypto";
import { ProvisioningStatus } from "../domain/provisioning.enum.ts";
import type { Auth } from "firebase-admin/auth";
import { UserStatus } from "../domain/identity.enum.ts";
import type { ProvisioningLease, ProvisioningOperation } from "../domain/provisioning.domain.model.ts";
import type { I_IdentityRepository } from "../infrastructure/identity.repository.interface.ts";
import type { I_ProvisioningRepository } from "../infrastructure/provisioning.repository.interface.ts";
import type { InviteUserInput } from "./model/identity.service.model.ts";
import type { I_ProvisioningService } from "./provisioning.service.interface.ts";

type ProvisioningAuth = Pick<Auth, "getUser" | "createUser">;

interface ProvisioningDependencies {
    operations: I_ProvisioningRepository;
    auth: ProvisioningAuth;
    withTransaction<T>(callback: (repositories: {
        identities: I_IdentityRepository;
        operations: I_ProvisioningRepository;
    }) => Promise<T>): Promise<T>;
}

const leaseDurationMs = 30_000;
const maxAttempts = 5;

class AttemptsExhausted extends Error {}
class LeaseLost extends IdentityUnavailable {}
class IdentityConflict extends Error {}

const errorCode = (error: unknown) =>
    error && typeof error === "object" && "code" in error ? error.code : undefined;

class ProvisioningService implements I_ProvisioningService {
    private readonly executorId = randomUUID();

    private readonly dependencies: ProvisioningDependencies;

    constructor(dependencies: ProvisioningDependencies) {
        this.dependencies = dependencies;
    }

    async getInvitationStatus(operationId: string) {
        const operation = await this.dependencies.operations.findById(operationId).catch(translateIdentityError);
        if (!operation) throw new InvitationNotFound();

        const { status, createdAt, updatedAt, completedAt } = operation;
        return { operationId, status, createdAt, updatedAt, completedAt };
    }

    async provisionUser(input: InviteUserInput, initiatedBy: string) {
        const { operations } = this.dependencies;
        const { email, firstName, lastName, roles } = input;

        const operation = await operations.create({
            firebaseUid: randomUUID(),
            email: email.trim().toLowerCase(),
            payload: { firstName, lastName, roles },
            initiatedBy
        }).catch(translateIdentityError);

        const claimed = await operations.claim(operation.id, this.executorId, leaseDurationMs)
            .catch(translateIdentityError);
        if (!claimed) return { operationId: operation.id };

        return this.executeOperation(claimed).catch(translateIdentityError);
    }

    private async executeOperation(operation: ProvisioningOperation) {
        const lease: ProvisioningLease = {
            operationId: operation.id,
            lockedBy: this.executorId,
            attemptCount: operation.attemptCount
        };

        try {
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
                    const saved = await withTransaction(({ identities }) =>
                        identities.findByFirebaseUid(operation.firebaseUid)
                    );
                    if (saved) {
                        this.validateIdentity(saved, operation);
                        return saved;
                    }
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
            codes.size !== payload.roles.length || !payload.roles.every(code => codes.has(code)) ||
            (user.status !== UserStatus.PENDING && user.status !== UserStatus.ACTIVE)) {
            throw new IdentityConflict("Stored identity does not match provisioning operation.");
        }
    }

    private completeProvisioning(operation: ProvisioningOperation, lease: ProvisioningLease) {
        return this.dependencies.withTransaction(async ({ identities, operations }) => {
            if (!await operations.renewLease(lease, leaseDurationMs))
                throw new LeaseLost("Provisioning lease expired before persistence.");


            const { firebaseUid, email, payload, initiatedBy } = operation;
            const existing = await identities.findByFirebaseUid(firebaseUid);

            if (existing) this.validateIdentity(existing, operation);
            else if (lease.attemptCount > maxAttempts) throw new AttemptsExhausted();

            const user = existing ?? await identities.createPendingUser({
                ...payload, firebaseUid, email
            }, initiatedBy);

            if (!await operations.markCompleted(lease))
                throw new LeaseLost("Provisioning lease expired before completion.");

            return user;
        });
    }

    private async handleFailure(lease: ProvisioningLease, error: unknown) {
        const { operations } = this.dependencies;
        const code = errorCode(error);

        // persist only known codes. Provider messages may include personal data.
        const permanent = ["auth/email-already-exists", "auth/uid-already-exists",
            "auth/invalid-email", "auth/invalid-uid", "23505", "23503", "23514"];
        if (error instanceof AttemptsExhausted)
            return operations.markFailed(lease, "ATTEMPTS_EXHAUSTED");

        const conflict = error instanceof IdentityConflict;
        const manual = conflict || (typeof code === "string" && permanent.includes(code));
        const reason = conflict ? "IDENTITY_MISMATCH" : manual ? String(code) : "PROVISIONING_ERROR";

        if (manual || lease.attemptCount >= maxAttempts)
            return operations.markFailed(lease, reason);

        const delayMs = 1000 * 2 ** (lease.attemptCount - 1);

        return operations.markRecoveryRequired(lease, reason, new Date(Date.now() + delayMs));
    }

    async recoverNext() {
        const operation = await this.dependencies.operations.claimNext(this.executorId, leaseDurationMs)
            .catch(translateIdentityError);

        return operation ? this.executeOperation(operation).catch(translateIdentityError) : null;
    }
}

export default ProvisioningService;
