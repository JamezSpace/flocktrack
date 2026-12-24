-- update concurrency control
ALTER TABLE people.persons
ADD COLUMN profile_version BIGINT NOT NULL DEFAULT 1
    CHECK (profile_version > 0);

-- approval status
CREATE TYPE people.profile_change_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'STALE'
);

-- profile change request
CREATE TABLE people.profile_change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    person_id UUID NOT NULL
        REFERENCES people.persons(id),

    base_version BIGINT NOT NULL
        CHECK (base_version > 0),

    proposed_changes JSONB NOT NULL
        CHECK (
            jsonb_typeof(proposed_changes) = 'object'
            AND proposed_changes <> '{}'::jsonb
        ),

    status people.profile_change_status
        NOT NULL DEFAULT 'PENDING',

    requested_by UUID NOT NULL
        REFERENCES identity.users(id),

    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    reviewed_by UUID
        REFERENCES identity.users(id),

    reviewed_at TIMESTAMPTZ,

    review_reason TEXT,

    CONSTRAINT profile_change_review_consistency CHECK (
        (
            status = 'PENDING'
            AND reviewed_by IS NULL
            AND reviewed_at IS NULL
            AND review_reason IS NULL
        )
        OR
        (
            status IN ('APPROVED', 'REJECTED', 'STALE')
            AND reviewed_by IS NOT NULL
            AND reviewed_at IS NOT NULL
        )
    ),

    CONSTRAINT profile_change_no_self_review CHECK (
        reviewed_by IS NULL
        OR reviewed_by <> requested_by
    ),

    CONSTRAINT profile_change_review_time CHECK (
        reviewed_at IS NULL
        OR reviewed_at >= requested_at
    ),

    UNIQUE (id, person_id, base_version)
);

CREATE INDEX profile_change_requests_pending_idx
    ON people.profile_change_requests (requested_at)
    WHERE status = 'PENDING';

CREATE INDEX profile_change_requests_person_idx
    ON people.profile_change_requests (
        person_id,
        requested_at DESC
    );

-- profile change audit record
CREATE TABLE people.profile_change_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    person_id UUID NOT NULL
        REFERENCES people.persons(id),

    request_id UUID UNIQUE,

    previous_version BIGINT NOT NULL
        CHECK (previous_version > 0),

    resulting_version BIGINT NOT NULL
        CHECK (
            resulting_version = previous_version + 1
        ),

    applied_changes JSONB NOT NULL
        CHECK (
            jsonb_typeof(applied_changes) = 'object'
            AND applied_changes <> '{}'::jsonb
        ),

    applied_by UUID NOT NULL
        REFERENCES identity.users(id),

    applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    FOREIGN KEY (
        request_id,
        person_id,
        previous_version
    )
    REFERENCES people.profile_change_requests (
        id,
        person_id,
        base_version
    ),

    UNIQUE (person_id, resulting_version)
);

CREATE INDEX profile_change_events_person_idx
    ON people.profile_change_events (
        person_id,
        applied_at DESC
    );

