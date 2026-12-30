ALTER TABLE attendance.service_occurrences
    ADD COLUMN opened_at TIMESTAMPTZ,
    ADD COLUMN opened_by UUID REFERENCES identity.users,
    ADD COLUMN closed_at TIMESTAMPTZ,
    ADD COLUMN closed_by UUID REFERENCES identity.users,
    ADD CHECK ((opened_at IS NULL) = (opened_by IS NULL)),
    ADD CHECK ((closed_at IS NULL) = (closed_by IS NULL)),
    ADD CHECK (closed_at IS NULL OR (opened_at IS NOT NULL AND closed_at >= opened_at)),
    ADD CHECK (opened_at IS NULL OR status = 'SCHEDULED');

CREATE UNIQUE INDEX single_open_check_in ON attendance.service_occurrences ((true))
    WHERE opened_at IS NOT NULL AND closed_at IS NULL;

CREATE TABLE attendance.check_in_delegations (
    occurrence_id UUID NOT NULL REFERENCES attendance.service_occurrences,
    operator_id UUID NOT NULL REFERENCES identity.users,
    granted_by UUID NOT NULL REFERENCES identity.users,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_by UUID REFERENCES identity.users,
    revoked_at TIMESTAMPTZ,
    CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
    PRIMARY KEY (occurrence_id, operator_id, granted_at)
);
CREATE UNIQUE INDEX active_delegation ON attendance.check_in_delegations(occurrence_id, operator_id)
    WHERE revoked_at IS NULL;

INSERT INTO identity.permissions(code,name) VALUES
    ('attendance.check_ins.open','Open check-in'),
    ('attendance.check_ins.close','Close check-in'),
    ('attendance.check_ins.delegate','Delegate check-in control');
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='ATTENDANCE_MANAGER' AND p.code IN
    ('attendance.check_ins.open','attendance.check_ins.close','attendance.check_ins.delegate');
