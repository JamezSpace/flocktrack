import type { PermissionCodeType } from "./permission.enum.ts";

interface Permission {
    id: string;
    code: PermissionCodeType;
    name: string;
    description: string | null;
    createdAt: Date;
}

export type { Permission };
