import type { RoleCodeType, UserStatusType } from "../enum/identity.enum.ts";
import type { PermissionCodeType } from "../enum/permission.enum.ts";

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
    permissions: PermissionCodeType[];
}

interface NewIdentityUser {
    firebaseUid: string;
    email: string;
    firstName: string;
    lastName: string;
    roles: RoleCodeType[];
}

export type { Role, IdentityUser, NewIdentityUser };
