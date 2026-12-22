CREATE TYPE identity.initiator_type AS ENUM (
    'USER',
    'SYSTEM'
);

ALTER TABLE identity.provisioning_operations
    ADD COLUMN initiator_type identity.initiator_type
        NOT NULL DEFAULT 'USER',

    ALTER COLUMN initiated_by DROP NOT NULL,

    ADD CONSTRAINT provisioning_initiator_consistency
        CHECK (
            (initiator_type = 'USER' AND initiated_by IS NOT NULL)
            OR
            (initiator_type = 'SYSTEM' AND initiated_by IS NULL)
        );

ALTER TABLE identity.invitations
    ADD COLUMN initiator_type identity.initiator_type
        NOT NULL DEFAULT 'USER',

    ALTER COLUMN initiated_by DROP NOT NULL,

    ADD CONSTRAINT invitation_initiator_consistency
        CHECK (
            (initiator_type = 'USER' AND initiated_by IS NOT NULL)
            OR
            (initiator_type = 'SYSTEM' AND initiated_by IS NULL)
        );