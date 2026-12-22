const InitiatorType = {
    USER: "USER",
    SYSTEM: "SYSTEM"
} as const;

type Initiator =
    | { initiatorType: typeof InitiatorType.USER; initiatedBy: string }
    | { initiatorType: typeof InitiatorType.SYSTEM; initiatedBy: null };

export { InitiatorType };
export type { Initiator };
