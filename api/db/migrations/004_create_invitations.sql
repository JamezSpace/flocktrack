CREATE TYPE identity.invitation_status AS ENUM (
    'PENDING',
    'SENT',
    'FAILED'
);

CREATE TABLE identity.invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES identity.users(id),

    initiated_by UUID NOT NULL
        REFERENCES identity.users(id),

    status identity.invitation_status NOT NULL
        DEFAULT 'PENDING',

    provider_message_id TEXT,

    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),

    last_error TEXT,

    sent_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT invitation_sent_consistency CHECK (
        status <> 'SENT'
        OR (
            sent_at IS NOT NULL
            AND provider_message_id IS NOT NULL
        )
    )
);

CREATE INDEX invitations_user_id_idx
    ON identity.invitations (user_id);

CREATE INDEX invitations_pending_idx
    ON identity.invitations (created_at)
    WHERE status = 'PENDING';