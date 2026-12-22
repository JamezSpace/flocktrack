import Type, { type Static } from "typebox";
import { RoleCode, UserStatus } from "../../domain/enum/identity.enum.ts";
import { PermissionCode } from "../../domain/enum/permission.enum.ts";

const identityResponseSchema = Type.Object({
    id: Type.String({ format: "uuid" }),
    firebaseUid: Type.String(),
    email: Type.String({ format: "email" }),
    firstName: Type.String(),
    lastName: Type.String(),
    status: Type.Enum(UserStatus),
    roles: Type.Array(Type.Object({
        id: Type.String({ format: "uuid" }),
        code: Type.Enum(RoleCode),
        name: Type.String()
    })),
    permissions: Type.Array(Type.Enum(PermissionCode), { uniqueItems: true })
}, { additionalProperties: false });

const inviteUserSchema = Type.Object({
    email: Type.String({
        format: "email",
        maxLength: 254
    }),
    firstName: Type.String({
        minLength: 2,
        maxLength: 100
    }),
    lastName: Type.String({
        minLength: 2,
        maxLength: 100
    }),
    roles: Type.Array(Type.Enum(RoleCode), {
        uniqueItems: true,
        minItems: 1
    })
}, {
    additionalProperties: false
});

const invitationStatusParamsSchema = Type.Object({
    operationId: Type.String({ format: "uuid" })
});

const emailInvitationParamSchema = Type.Object({
    userId: Type.String({ format: "uuid" })
});

type EmailInvitationParam = Static<typeof emailInvitationParamSchema>;
type InvitationStatusParams = Static<typeof invitationStatusParamsSchema>;
type InviteUserInput = Static<typeof inviteUserSchema>;

export { identityResponseSchema, inviteUserSchema, invitationStatusParamsSchema, emailInvitationParamSchema };
export type { InviteUserInput, InvitationStatusParams, EmailInvitationParam };
