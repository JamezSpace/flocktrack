CREATE SCHEMA attendance;

CREATE TABLE attendance.provisional_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name TEXT,
    middle_name TEXT,
    last_name TEXT,
    phone_number TEXT NOT NULL CHECK (phone_number ~ '^\+[1-9][0-9]{1,14}$'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_person_id UUID REFERENCES people.persons(id),
    resolved_by UUID REFERENCES identity.users(id),
    resolved_at TIMESTAMPTZ,
    CHECK (coalesce(nullif(btrim(first_name), ''), nullif(btrim(last_name), '')) IS NOT NULL),
    CHECK (num_nonnulls(resolved_person_id, resolved_by, resolved_at) IN (0, 3))
);

CREATE UNIQUE INDEX open_provisional_phone_unique
    ON attendance.provisional_contacts (phone_number) WHERE resolved_at IS NULL;

CREATE TABLE attendance.check_ins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_code TEXT NOT NULL,
    service_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Lagos')::date,
    person_id UUID REFERENCES people.persons(id),
    provisional_id UUID REFERENCES attendance.provisional_contacts(id),
    recorded_by UUID NOT NULL REFERENCES identity.users(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    duplicate_of UUID REFERENCES attendance.check_ins(id),
    CHECK (person_id IS NOT NULL OR provisional_id IS NOT NULL),
    CHECK (duplicate_of IS NULL OR (provisional_id IS NOT NULL AND duplicate_of <> id)),
    UNIQUE (service_code, service_date, provisional_id)
);

CREATE UNIQUE INDEX registered_check_in_unique
    ON attendance.check_ins (service_code, service_date, person_id)
    WHERE person_id IS NOT NULL AND duplicate_of IS NULL;

CREATE INDEX provisional_history_idx ON attendance.check_ins (provisional_id)
    WHERE provisional_id IS NOT NULL;

-- One outstanding task per unresolved arrival, closed by linking the original record.
CREATE VIEW attendance.registration_tasks AS
SELECT c.id AS check_in_id, c.provisional_id, c.service_code, c.service_date,
       c.recorded_at, 'HIGH'::text AS priority
FROM attendance.check_ins c
WHERE c.person_id IS NULL AND c.duplicate_of IS NULL;

INSERT INTO identity.permissions (code, name) VALUES
    ('attendance.check_ins.record', 'Record attendance'),
    ('attendance.check_ins.read', 'View attendance registers'),
    ('attendance.check_ins.reconcile', 'Resolve provisional attendance');

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE (r.code = 'CHECK_IN_OPERATOR' AND p.code = 'attendance.check_ins.record')
   OR (r.code IN ('ATTENDANCE_MANAGER', 'LEADERSHIP') AND p.code = 'attendance.check_ins.read')
   OR (r.code = 'ATTENDANCE_MANAGER' AND p.code = 'attendance.check_ins.reconcile');
