INSERT INTO identity.permissions (code, name) VALUES
    ('attendance.reversals.request_own', 'Request reversal of own check-ins'),
    ('attendance.reversals.direct', 'Reverse check-ins directly'),
    ('attendance.reversals.review', 'Review check-in reversal requests');

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE (r.code = 'CHECK_IN_OPERATOR' AND p.code = 'attendance.reversals.request_own')
   OR (r.code = 'ATTENDANCE_MANAGER' AND p.code IN
       ('attendance.reversals.direct', 'attendance.reversals.review'));

CREATE TYPE attendance.reversal_status AS ENUM ('DIRECT', 'PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE attendance.check_in_reversals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    check_in_id UUID NOT NULL REFERENCES attendance.check_ins,
    initiated_by UUID NOT NULL REFERENCES identity.users,
    initiated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    reason TEXT NOT NULL CHECK (reason ~ '[^[:space:]]'),
    status attendance.reversal_status NOT NULL DEFAULT 'PENDING',
    reviewed_by UUID REFERENCES identity.users,
    reviewed_at TIMESTAMPTZ,
    review_reason TEXT CHECK (review_reason ~ '[^[:space:]]'),
    CHECK (CASE WHEN status IN ('PENDING', 'DIRECT')
        THEN num_nonnulls(reviewed_by, reviewed_at, review_reason) = 0
        ELSE num_nonnulls(reviewed_by, reviewed_at, review_reason) = 3 END),
    CHECK (reviewed_at >= initiated_at),
    CHECK (initiated_by <> reviewed_by)
);

-- A pending request and a completed reversal share the same slot.
CREATE UNIQUE INDEX one_live_reversal ON attendance.check_in_reversals(check_in_id)
    WHERE status <> 'REJECTED';

-- Keep the decision on the request. This pointer makes uniqueness enforceable on check_ins.
ALTER TABLE attendance.check_ins
    ADD COLUMN reversal_id UUID REFERENCES attendance.check_in_reversals,
    DROP CONSTRAINT check_ins_service_occurrence_id_provisional_id_key;

ALTER TABLE attendance.check_ins ADD COLUMN is_effective BOOLEAN
    GENERATED ALWAYS AS (duplicate_of IS NULL AND reversal_id IS NULL) STORED;

DROP INDEX attendance.occurrence_person_unique;
CREATE UNIQUE INDEX occurrence_person_unique ON attendance.check_ins(service_occurrence_id, person_id)
    WHERE person_id IS NOT NULL AND is_effective;
CREATE UNIQUE INDEX occurrence_provisional_unique ON attendance.check_ins(service_occurrence_id, provisional_id)
    WHERE provisional_id IS NOT NULL AND is_effective;

CREATE OR REPLACE VIEW attendance.registration_tasks AS
SELECT c.id AS check_in_id, c.provisional_id, c.service_occurrence_id,
    coalesce((o.scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, o.original_date) AS service_date,
    c.recorded_at, 'HIGH'::text AS priority
FROM attendance.check_ins c JOIN attendance.service_occurrences o ON o.id = c.service_occurrence_id
WHERE c.person_id IS NULL AND c.is_effective;

CREATE FUNCTION attendance.validate_reversal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target attendance.check_ins%ROWTYPE;
    actor UUID;
    required_permission TEXT;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Reversal history cannot be deleted';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status NOT IN ('PENDING', 'DIRECT') THEN
            RAISE EXCEPTION 'A reversal must start pending';
        END IF;
        NEW.initiated_at := clock_timestamp();
    ELSE
        IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('APPROVED', 'REJECTED')
            OR (NEW.id, NEW.check_in_id, NEW.initiated_by, NEW.initiated_at, NEW.reason)
                IS DISTINCT FROM (OLD.id, OLD.check_in_id, OLD.initiated_by, OLD.initiated_at, OLD.reason) THEN
            RAISE EXCEPTION 'Only a pending reversal can be decided, without rewriting the request';
        END IF;
        NEW.reviewed_at := clock_timestamp();
    END IF;

    -- Serialize against reconciliation and other requests for the same original row.
    SELECT * INTO STRICT target FROM attendance.check_ins WHERE id = NEW.check_in_id FOR UPDATE;
    IF NOT target.is_effective AND NEW.status <> 'REJECTED' THEN
        RAISE EXCEPTION 'Check-in is no longer effective';
    END IF;

    IF NEW.status = 'PENDING' THEN
        actor := NEW.initiated_by;
        IF actor <> target.recorded_by THEN
            RAISE EXCEPTION 'Only the recording operator may request reversal' USING ERRCODE = '42501';
        END IF;
        required_permission := 'attendance.reversals.request_own';
    ELSIF NEW.status = 'DIRECT' THEN
        actor := NEW.initiated_by;
        required_permission := 'attendance.reversals.direct';
    ELSE
        actor := NEW.reviewed_by;
        required_permission := 'attendance.reversals.review';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM identity.users u
        JOIN identity.user_roles ur ON ur.user_id = u.id
        JOIN identity.role_permissions rp ON rp.role_id = ur.role_id
        JOIN identity.permissions p ON p.id = rp.permission_id
        WHERE u.id = actor AND u.status = 'ACTIVE' AND p.code = required_permission
    ) THEN
        RAISE EXCEPTION 'Reversal permission denied' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_reversal BEFORE INSERT OR UPDATE OR DELETE ON attendance.check_in_reversals
    FOR EACH ROW EXECUTE FUNCTION attendance.validate_reversal();

CREATE FUNCTION attendance.apply_reversal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE attendance.check_ins SET reversal_id = NEW.id
    WHERE id = NEW.check_in_id AND is_effective;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Check-in is no longer effective';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER apply_reversal AFTER INSERT OR UPDATE ON attendance.check_in_reversals
    FOR EACH ROW WHEN (NEW.status IN ('DIRECT', 'APPROVED')) EXECUTE FUNCTION attendance.apply_reversal();

-- Reconciliation can link an effective provisional visit, never rewrite its provenance.
CREATE FUNCTION attendance.protect_check_in() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND (
        NOT OLD.is_effective OR
        (NEW.id, NEW.service_occurrence_id, NEW.provisional_id, NEW.recorded_by, NEW.recorded_at)
        IS DISTINCT FROM
        (OLD.id, OLD.service_occurrence_id, OLD.provisional_id, OLD.recorded_by, OLD.recorded_at)
        OR (OLD.person_id IS NOT NULL AND NEW.person_id IS DISTINCT FROM OLD.person_id)
    )) THEN
        RAISE EXCEPTION 'Check-in history cannot be rewritten';
    END IF;
    IF NEW.reversal_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM attendance.check_in_reversals
        WHERE id = NEW.reversal_id AND check_in_id = NEW.id AND status IN ('DIRECT', 'APPROVED')
    ) THEN
        RAISE EXCEPTION 'A direct or approved reversal for this check-in is required';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER protect_check_in BEFORE INSERT OR UPDATE OR DELETE ON attendance.check_ins
    FOR EACH ROW EXECUTE FUNCTION attendance.protect_check_in();

-- A manager reversing a visit with an outstanding request approves that same request.
CREATE FUNCTION attendance.reverse_check_in(visit UUID, manager UUID, explanation TEXT)
RETURNS attendance.check_in_reversals LANGUAGE sql AS $$
    INSERT INTO attendance.check_in_reversals (check_in_id, initiated_by, reason, status)
    VALUES (visit, manager, explanation, 'DIRECT')
    ON CONFLICT (check_in_id) WHERE status <> 'REJECTED'
    DO UPDATE SET status = 'APPROVED', reviewed_by = EXCLUDED.initiated_by,
        review_reason = EXCLUDED.reason
    WHERE check_in_reversals.status = 'PENDING'
    RETURNING *;
$$;
