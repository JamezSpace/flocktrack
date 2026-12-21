INSERT INTO identity.roles (code, name, description)
VALUES
    (
        'ADMIN',
        'Administrator',
        'Manages system accounts, roles and access control.'
    ),
    (
        'LEADERSHIP',
        'Church Leadership',
        'Provides oversight of fellowship attendance and reports.'
    ),
    (
        'ATTENDANCE_MANAGER',
        'Attendance Manager',
        'Manages services, attendance operations and corrections.'
    ),
    (
        'CHECK_IN_OPERATOR',
        'Check-in Operator',
        'Searches people and records attendance during services.'
    ),
    (
        'UNIT_COORDINATOR',
        'Unit Coordinator',
        'Monitors attendance within assigned units.'
    ),
    (
        'FOLLOW_UP_OFFICER',
        'Follow-up Officer',
        'Manages absences and follow-up activities.'
    );