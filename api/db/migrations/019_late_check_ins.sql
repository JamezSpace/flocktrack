INSERT INTO identity.permissions (code, name)
VALUES ('attendance.check_ins.record_late', 'Record late attendance after check-in closes');

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code = 'ATTENDANCE_MANAGER' AND p.code = 'attendance.check_ins.record_late';

CREATE TYPE attendance.check_in_entry_type AS ENUM ('REGULAR', 'LATE');

ALTER TABLE attendance.check_ins
    ADD COLUMN entry_type attendance.check_in_entry_type NOT NULL DEFAULT 'REGULAR',
    ADD COLUMN late_reason TEXT,
    ADD CONSTRAINT check_in_entry_reason CHECK (
        (entry_type = 'REGULAR' AND late_reason IS NULL) OR
        (entry_type = 'LATE' AND late_reason IS NOT NULL AND late_reason ~ '[^[:space:]]')
    );

-- Migration 017 already protects the original recorder, timestamp and occurrence.
CREATE FUNCTION attendance.validate_check_in_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    closed TIMESTAMPTZ;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF (NEW.entry_type, NEW.late_reason) IS DISTINCT FROM (OLD.entry_type, OLD.late_reason) THEN
            RAISE EXCEPTION 'Check-in entry type and reason cannot be rewritten' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;

    -- Serialize with manual closure without changing session state.
    SELECT closed_at INTO closed FROM attendance.service_occurrences
    WHERE id = NEW.service_occurrence_id FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown service occurrence' USING ERRCODE = '23503';
    END IF;

    IF NEW.entry_type = 'REGULAR' THEN
        IF closed IS NOT NULL THEN
            RAISE EXCEPTION 'Closed check-in requires a late entry' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;

    IF closed IS NULL OR closed > clock_timestamp() THEN
        RAISE EXCEPTION 'Late attendance requires a closed check-in' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM identity.users u
        JOIN identity.user_roles ur ON ur.user_id = u.id
        JOIN identity.role_permissions rp ON rp.role_id = ur.role_id
        JOIN identity.permissions p ON p.id = rp.permission_id
        WHERE u.id = NEW.recorded_by AND u.status = 'ACTIVE'
            AND p.code = 'attendance.check_ins.record_late'
    ) THEN
        RAISE EXCEPTION 'Late check-in permission denied' USING ERRCODE = '42501';
    END IF;

    -- Reconciliation may subsequently add a person and a duplicate link.
    IF num_nonnulls(NEW.person_id, NEW.provisional_id) <> 1 OR NEW.duplicate_of IS NOT NULL THEN
        RAISE EXCEPTION 'Select one attendee for late check-in' USING ERRCODE = '23514';
    END IF;
    IF NEW.provisional_id IS NOT NULL THEN
        PERFORM 1 FROM attendance.provisional_contacts
        WHERE id = NEW.provisional_id AND resolved_at IS NULL FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'An unresolved provisional contact is required' USING ERRCODE = '23514';
        END IF;
    END IF;

    NEW.recorded_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_check_in_entry
    BEFORE INSERT OR UPDATE OF entry_type, late_reason ON attendance.check_ins
    FOR EACH ROW EXECUTE FUNCTION attendance.validate_check_in_entry();
