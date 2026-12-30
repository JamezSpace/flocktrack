CREATE TABLE attendance.service_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES identity.users,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A series has one weekday/time slot per week. Revisions retain the series ID.
CREATE TABLE attendance.service_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    series_id UUID NOT NULL DEFAULT gen_random_uuid(),
    service_type_id UUID NOT NULL REFERENCES attendance.service_types,
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    effective_from DATE NOT NULL,
    effective_until DATE,
    discontinued_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES identity.users,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (start_time < end_time AND end_time < TIME '24:00'),
    CHECK (effective_until IS NULL OR effective_until >= effective_from),
    UNIQUE (series_id, effective_from),
    UNIQUE (id, series_id, service_type_id)
);

CREATE UNIQUE INDEX service_schedule_open_revision ON attendance.service_schedules(series_id)
    WHERE effective_until IS NULL AND discontinued_at IS NULL;

CREATE TABLE attendance.service_occurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_type_id UUID NOT NULL REFERENCES attendance.service_types,
    schedule_id UUID,
    series_id UUID,
    origin TEXT NOT NULL CHECK (origin IN ('RECURRING', 'ONE_OFF', 'LEGACY')),
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    original_date DATE NOT NULL,
    scheduled_start_at TIMESTAMPTZ,
    scheduled_end_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'CANCELLED', 'SUPERSEDED', 'HISTORICAL')),
    rescheduled_by UUID REFERENCES identity.users,
    rescheduled_at TIMESTAMPTZ,
    cancelled_by UUID REFERENCES identity.users,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    created_by UUID REFERENCES identity.users,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (schedule_id, series_id, service_type_id)
        REFERENCES attendance.service_schedules (id, series_id, service_type_id),
    CHECK ((schedule_id IS NOT NULL) = (origin = 'RECURRING')),
    CHECK ((series_id IS NOT NULL) = (origin = 'RECURRING')),
    CHECK ((origin = 'LEGACY') = (status = 'HISTORICAL')),
    CHECK ((origin = 'LEGACY' AND scheduled_start_at IS NULL AND scheduled_end_at IS NULL)
        OR (origin <> 'LEGACY' AND scheduled_start_at IS NOT NULL AND scheduled_end_at IS NOT NULL
            AND scheduled_end_at > scheduled_start_at)),
    CHECK ((rescheduled_at IS NULL) = (rescheduled_by IS NULL)),
    CHECK (num_nonnulls(cancelled_at, cancelled_by, cancellation_reason)
        = CASE WHEN status = 'CANCELLED' THEN 3 ELSE 0 END),
    UNIQUE (series_id, original_date)
);

CREATE INDEX occurrence_calendar ON attendance.service_occurrences(scheduled_start_at, id);
CREATE UNIQUE INDEX legacy_occurrence_group ON attendance.service_occurrences(service_type_id, original_date)
    WHERE origin = 'LEGACY';
