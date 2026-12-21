import type { RoleCodeType, UserStatusType } from "./identity.enum.ts";

interface Role {
    id: string;
    code: RoleCodeType;
    name: string;
}

interface IdentityUser {
    id: string;
    firebaseUid: string;
    email: string;
    firstName: string;
    lastName: string;
    status: UserStatusType;
    roles: Role[];
}

interface NewIdentityUser {
    firebaseUid: string;
    email: string;
    firstName: string;
    lastName: string;
    roles: RoleCodeType[];
}

export type { Role, IdentityUser, NewIdentityUser };
