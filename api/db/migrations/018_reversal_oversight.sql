INSERT INTO identity.permissions (code, name)
VALUES ('attendance.reversals.read', 'View check-in reversal history and reasons');

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code = 'LEADERSHIP' AND p.code = 'attendance.reversals.read';
