INSERT INTO identity.roles (code, name, description)
VALUES (
    'PROFILE_REVIEWER',
    'Profile Reviewer',
    'Reviews and adjudicates proposed profile modifications.'
);


INSERT INTO identity.permissions (code, name, description)
VALUES
    (
        'people.persons.register',
        'Register persons',
        'Register new persons and their associated profiles.'
    ),
    (
        'people.persons.search',
        'Search persons',
        'Search registered persons.'
    ),
    (
        'people.persons.read',
        'Read persons',
        'View personal, academic and residential information.'
    ),
    (
        'people.persons.update',
        'Update persons',
        'Modify profile information not requiring approval.'
    ),
    (
        'people.profile_change_requests.create',
        'Request profile changes',
        'Submit proposed modifications requiring approval.'
    ),
    (
        'people.profile_change_requests.read',
        'Read profile change requests',
        'Inspect accessible profile change requests.'
    ),
    (
        'people.profile_change_requests.review',
        'Review profile change requests',
        'Approve or reject pending profile change requests.'
    ),
    (
        'people.profile_change_events.read',
        'Read profile change history',
        'Inspect applied profile modifications.'
    ),
    (
        'people.reference_data.read',
        'Read reference data',
        'View faculties, departments and halls.'
    ),
    (
        'people.reference_data.manage',
        'Manage reference data',
        'Maintain faculties, departments and halls.'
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
WHERE
    (
        r.code IN (
            'CHECK_IN_OPERATOR',
            'ATTENDANCE_MANAGER'
        )
        AND p.code IN (
            'people.persons.register',
            'people.persons.search',
            'people.persons.read',
            'people.persons.update',
            'people.profile_change_requests.create',
            'people.profile_change_requests.read',
            'people.reference_data.read'
        )
    )
    OR
    (
        r.code = 'PROFILE_REVIEWER'
        AND p.code IN (
            'people.profile_change_requests.read',
            'people.profile_change_requests.review',
            'people.profile_change_events.read'
        )
    )
    OR
    (
        r.code = 'ADMIN'
        AND p.code IN (
            'people.reference_data.read',
            'people.reference_data.manage'
        )
    );