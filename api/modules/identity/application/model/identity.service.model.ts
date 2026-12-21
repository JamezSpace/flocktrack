import Type, { type Static } from "typebox";
import { RoleCode } from "../../domain/identity.enum.ts";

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

type InvitationStatusParams = Static<typeof invitationStatusParamsSchema>;
type InviteUserInput = Static<typeof inviteUserSchema>;

export { inviteUserSchema, invitationStatusParamsSchema };
export type { InviteUserInput, InvitationStatusParams };
