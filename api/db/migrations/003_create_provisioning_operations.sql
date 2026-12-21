CREATE TYPE identity.provisioning_status AS ENUM (
    'PENDING',
    'PROCESSING',
    'RECOVERY_REQUIRED',
    'COMPENSATED',
    'COMPLETED',
    'FAILED'
);

CREATE TABLE identity.provisioning_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    firebase_uid TEXT NOT NULL UNIQUE,

    email TEXT NOT NULL,

    payload JSONB NOT NULL
        CHECK (jsonb_typeof(payload) = 'object'),

    initiated_by UUID NOT NULL
        REFERENCES identity.users(id),

    status identity.provisioning_status NOT NULL DEFAULT 'PENDING',

    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),

    last_error TEXT,

    next_retry_at TIMESTAMPTZ DEFAULT now(),

    locked_by TEXT,
    locked_until TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,

    CONSTRAINT provisioning_lock_consistency CHECK (
        (locked_by IS NULL AND locked_until IS NULL)
        OR
        (locked_by IS NOT NULL AND locked_until IS NOT NULL)
    )
);

CREATE UNIQUE INDEX provisioning_active_email_unique
    ON identity.provisioning_operations (lower(email))
    WHERE status IN (
        'PENDING',
        'PROCESSING',
        'RECOVERY_REQUIRED',
        'FAILED'
    );

CREATE INDEX provisioning_retry_idx
    ON identity.provisioning_operations (next_retry_at)
    WHERE status IN (
        'PENDING',
        'RECOVERY_REQUIRED'
    );

CREATE INDEX provisioning_expired_lock_idx
    ON identity.provisioning_operations (locked_until)
    WHERE status = 'PROCESSING';