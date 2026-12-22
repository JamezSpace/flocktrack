import { InitiatorType } from "../../../domain/abstraction/initiator.domain.model.ts";
import type { Auth } from "firebase-admin/auth";
import { deliveryFailureCode, type DeliveryFailure } from "../../errors/invitation.errors.ts";
import type { I_EmailService } from "../../../../../shared/email/index.ts";
import { PermissionCode } from "../../../domain/enum/permission.enum.ts";
import { requirePermission } from "../../authorization.guard.ts";
import { UserStatus } from "../../../domain/enum/identity.enum.ts";
import { InvitationStatus } from "../../../domain/enum/invitation.enum.ts";
import type { I_IdentityRepository } from "../../../infrastructure/abstraction/identity.repository.interface.ts";
import type { I_InvitationRepository } from "../../../infrastructure/abstraction/invitation.repository.interface.ts";
import {
    IdentityNotFound,
    IdentityUnavailable,
    InvalidInvitation,
    InvitationNotFound,
    translateIdentityError
} from "../../errors/identity.errors.ts";
import type { I_InvitationService } from "../abstraction/invitation.service.interface.ts";
import { invitationTemplate } from "../../templates/invitation.template.ts";
import type { Invitation } from "../../../domain/abstraction/invitation.domain.model.ts";

interface InvitationDependencies {
    invitations: I_InvitationRepository;
    identities: I_IdentityRepository;
    auth: Pick<Auth, "generatePasswordResetLink">;
    emailService: I_EmailService;
}

class InvitationService implements I_InvitationService {
    constructor(private readonly dependencies: InvitationDependencies) {}

    async sendInvitation(invitationId: string): Promise<Invitation> {
        const { invitations, auth, emailService } = this.dependencies;
        const invitation = await this.getInvitation(invitationId);
        if (invitation.status !== InvitationStatus.PENDING) return invitation;

        // a previous attempt may have been accepted. Its original setup link is not stored.
        if (invitation.attemptCount > 0)
            throw new IdentityUnavailable("Invitation delivery is unconfirmed.");

        const user = await this.getPendingUser(invitation.userId);
        if (!await invitations.beginAttempt(invitationId).catch(translateIdentityError))
            return this.getInvitation(invitationId);

        let setupLink: string;

        try {
            setupLink = await auth.generatePasswordResetLink(user.email);
        } catch {
            return this.recordFailure(invitationId, "SETUP_LINK_GENERATION_FAILED");
        }

        let messageId: string;
        try {
            const content = invitationTemplate({ firstName: user.firstName, setupLink });
            const result = await emailService.send({
                ...content,
                to: user.email,
                idempotencyKey: `invitation/${invitationId}`
            });
            messageId = result.messageId;
        } catch (error) {
            return this.recordFailure(invitationId, deliveryFailureCode(error));
        }

        // a database failure after provider acceptance must never be recorded as a send failure.
        const updated = await invitations.markSent(invitationId, messageId).catch(translateIdentityError);
        const saved = await this.getInvitation(invitationId);

        if (!updated && (saved.status !== InvitationStatus.SENT || saved.providerMessageId !== messageId))
            throw new IdentityUnavailable("Invitation acceptance could not be recorded.");

        return saved;
    }

    async resendInvitation(userId: string, initiatedBy: string): Promise<Invitation> {
        const { invitations, identities } = this.dependencies;
        const requester = await identities.findById(initiatedBy).catch(translateIdentityError);
        if (!requester) throw new IdentityNotFound();
        requirePermission(requester, PermissionCode.RESEND_INVITATIONS);

        await this.getPendingUser(userId);

        const invitation = await invitations.create({
            userId,
            initiatorType: InitiatorType.USER,
            initiatedBy
        }).catch(translateIdentityError);

        return this.sendInvitation(invitation.id);
    }

    private async getPendingUser(userId: string) {
        const user = await this.dependencies.identities.findById(userId).catch(translateIdentityError);

        if (!user) throw new IdentityNotFound();
        if (user.status !== UserStatus.PENDING)
            throw new InvalidInvitation("Only pending accounts can receive an invitation.");

        return user;
    }

    private async getInvitation(id: string) {
        const invitation = await this.dependencies.invitations.findById(id).catch(translateIdentityError);

        if (!invitation) throw new InvitationNotFound();

        return invitation;
    }

    private async recordFailure(id: string, reason: DeliveryFailure): Promise<Invitation> {
        const updated = await this.dependencies.invitations
            .markFailed(id, reason)
            .catch(translateIdentityError);

        const saved = await this.getInvitation(id);

        if (!updated && saved.status === InvitationStatus.PENDING)
            throw new IdentityUnavailable("Invitation outcome could not be recorded.");

        return saved;
    }
}

export default InvitationService;
