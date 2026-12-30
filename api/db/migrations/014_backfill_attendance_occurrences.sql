LOCK TABLE attendance.check_ins IN ACCESS EXCLUSIVE MODE;

INSERT INTO attendance.service_types (code, name) VALUES ('sunday-service', 'Sunday Service');
INSERT INTO attendance.service_types (code, name, is_active)
SELECT DISTINCT service_code, coalesce(nullif(btrim(service_code), ''), 'Imported service'), false
FROM attendance.check_ins ON CONFLICT (code) DO NOTHING;

INSERT INTO attendance.service_occurrences (service_type_id, name, origin, original_date, status)
SELECT DISTINCT t.id, t.name, 'LEGACY', c.service_date, 'HISTORICAL'
FROM attendance.check_ins c JOIN attendance.service_types t ON t.code = c.service_code;

ALTER TABLE attendance.check_ins ADD COLUMN service_occurrence_id UUID REFERENCES attendance.service_occurrences;
UPDATE attendance.check_ins c SET service_occurrence_id = o.id
FROM attendance.service_occurrences o JOIN attendance.service_types t ON t.id = o.service_type_id
WHERE o.origin = 'LEGACY' AND t.code = c.service_code AND o.original_date = c.service_date;

-- A failed mapping or cross-service duplicate aborts the migration.
ALTER TABLE attendance.check_ins
    ALTER COLUMN service_occurrence_id SET NOT NULL,
    ADD UNIQUE (id, service_occurrence_id),
    ADD FOREIGN KEY (duplicate_of, service_occurrence_id)
        REFERENCES attendance.check_ins (id, service_occurrence_id),
    ADD UNIQUE (service_occurrence_id, provisional_id);

CREATE UNIQUE INDEX occurrence_person_unique ON attendance.check_ins(service_occurrence_id, person_id)
    WHERE person_id IS NOT NULL AND duplicate_of IS NULL;

DROP VIEW attendance.registration_tasks;
DROP INDEX attendance.registered_check_in_unique;
ALTER TABLE attendance.check_ins DROP COLUMN service_code, DROP COLUMN service_date;

CREATE VIEW attendance.registration_tasks AS
SELECT c.id AS check_in_id, c.provisional_id, c.service_occurrence_id,
    coalesce((o.scheduled_start_at AT TIME ZONE 'Africa/Lagos')::date, o.original_date) AS service_date,
    c.recorded_at, 'HIGH'::text AS priority
FROM attendance.check_ins c JOIN attendance.service_occurrences o ON o.id = c.service_occurrence_id
WHERE c.person_id IS NULL AND c.duplicate_of IS NULL;
