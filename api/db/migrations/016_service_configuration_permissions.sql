ALTER TABLE attendance.service_schedules
    ADD COLUMN discontinued_by UUID REFERENCES identity.users,
    ADD CHECK ((discontinued_at IS NULL) = (discontinued_by IS NULL));

INSERT INTO identity.permissions (code, name) VALUES
    ('attendance.service_types.read', 'Read service types'),
    ('attendance.service_types.create', 'Create service types'),
    ('attendance.service_types.update', 'Update service types'),
    ('attendance.service_types.discontinue', 'Discontinue service types'),
    ('attendance.schedules.read', 'Read schedules'),
    ('attendance.schedules.create', 'Create schedules'),
    ('attendance.schedules.revise', 'Revise schedules'),
    ('attendance.schedules.discontinue', 'Discontinue schedules'),
    ('attendance.occurrences.read', 'Read occurrences'),
    ('attendance.occurrences.create', 'Create occurrences'),
    ('attendance.occurrences.reschedule', 'Reschedule occurrences'),
    ('attendance.occurrences.cancel', 'Cancel occurrences');

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code = 'ADMIN' AND p.code IN (
    'attendance.service_types.read',
    'attendance.service_types.create',
    'attendance.service_types.update',
    'attendance.service_types.discontinue',
    'attendance.schedules.read',
    'attendance.schedules.create',
    'attendance.schedules.revise',
    'attendance.schedules.discontinue',
    'attendance.occurrences.read',
    'attendance.occurrences.create',
    'attendance.occurrences.reschedule',
    'attendance.occurrences.cancel'
);
