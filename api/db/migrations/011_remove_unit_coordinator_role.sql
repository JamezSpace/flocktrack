DELETE FROM identity.user_roles AS ur
USING identity.roles AS r
WHERE ur.role_id = r.id
    AND r.code = 'UNIT_COORDINATOR';

DELETE FROM identity.role_permissions AS rp
USING identity.roles AS r
WHERE rp.role_id = r.id
    AND r.code = 'UNIT_COORDINATOR';

DELETE FROM identity.roles
WHERE code = 'UNIT_COORDINATOR';
