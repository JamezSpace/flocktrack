INSERT INTO identity.permissions (code, name, description)
VALUES
    (
        'identity.users.invite',
        'Invite users',
        'Provision and invite new user accounts.'
    ),
    (
        'identity.invitations.read',
        'Read invitations',
        'Inspect account provisioning and invitation status.'
    ),
    (
        'identity.invitations.resend',
        'Resend invitations',
        'Resend account invitations to pending users.'
    );

INSERT INTO identity.role_permissions (
    role_id,
    permission_id
)
SELECT
    r.id,
    p.id
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code = 'ADMIN'
AND p.code IN (
    'identity.users.invite',
    'identity.invitations.read',
    'identity.invitations.resend'
);