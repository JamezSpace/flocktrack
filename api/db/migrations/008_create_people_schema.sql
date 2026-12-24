CREATE SCHEMA IF NOT EXISTS people;

CREATE TYPE people.gender AS ENUM (
    'MALE',
    'FEMALE'
);

CREATE TYPE people.academic_status AS ENUM (
    'ACTIVE',
    'DEFERRED',
    'GRADUATED',
    'WITHDRAWN'
);

CREATE TYPE people.residence_type AS ENUM (
    'PUBLIC_HALL',
    'PRIVATE_HALL',
    'OFF_CAMPUS'
);

-- persons
CREATE TABLE people.persons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    first_name TEXT NOT NULL
        CHECK (btrim(first_name) <> ''),

    middle_name TEXT,

    last_name TEXT NOT NULL
        CHECK (btrim(last_name) <> ''),

    gender people.gender NOT NULL,

    email TEXT,
    date_of_birth DATE,

    registered_by UUID NOT NULL
        REFERENCES identity.users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- phone numbers
CREATE TABLE people.phone_numbers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    person_id UUID NOT NULL
        REFERENCES people.persons(id),

    phone_number TEXT NOT NULL UNIQUE
        CHECK (phone_number ~ '^\+[1-9][0-9]{1,14}$'),

    is_primary BOOLEAN NOT NULL DEFAULT false,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX phone_numbers_primary_unique
    ON people.phone_numbers (person_id)
    WHERE is_primary = true;

CREATE INDEX phone_numbers_person_idx
    ON people.phone_numbers (person_id);

-- faculties
CREATE TABLE people.faculties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL
        CHECK (btrim(name) <> ''),

    is_active BOOLEAN NOT NULL DEFAULT true,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX faculties_name_unique
    ON people.faculties (lower(name));

-- departments
CREATE TABLE people.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    faculty_id UUID NOT NULL
        REFERENCES people.faculties(id),

    name TEXT NOT NULL
        CHECK (btrim(name) <> ''),

    programme_duration_years SMALLINT NOT NULL
        CHECK (programme_duration_years > 0),

    is_active BOOLEAN NOT NULL DEFAULT true,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX departments_name_unique
    ON people.departments (faculty_id, lower(name));

-- student profiles
CREATE TABLE people.student_profiles (
    person_id UUID PRIMARY KEY
        REFERENCES people.persons(id),

    department_id UUID NOT NULL
        REFERENCES people.departments(id),

    current_level SMALLINT NOT NULL
        CHECK (
            current_level >= 100
            AND current_level % 100 = 0
        ),

    matriculation_year SMALLINT,

    academic_status people.academic_status
        NOT NULL DEFAULT 'ACTIVE',

    graduated_at DATE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT graduation_status_consistency CHECK (
        graduated_at IS NULL
        OR academic_status = 'GRADUATED'
    )
);

CREATE INDEX student_profiles_department_idx
    ON people.student_profiles (department_id);

-- halls
CREATE TABLE people.halls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL
        CHECK (btrim(name) <> ''),

    residence_type people.residence_type NOT NULL
        CHECK (
            residence_type IN (
                'PUBLIC_HALL',
                'PRIVATE_HALL'
            )
        ),

    is_active BOOLEAN NOT NULL DEFAULT true,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (id, residence_type)
);

CREATE UNIQUE INDEX halls_name_unique
    ON people.halls (lower(name));

-- residences
CREATE TABLE people.residences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    person_id UUID NOT NULL
        REFERENCES people.persons(id),

    residence_type people.residence_type NOT NULL,

    hall_id UUID,
    address TEXT,

    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    FOREIGN KEY (hall_id, residence_type)
        REFERENCES people.halls (id, residence_type),

    CONSTRAINT residence_details_consistency CHECK (
        (
            residence_type IN (
                'PUBLIC_HALL',
                'PRIVATE_HALL'
            )
            AND hall_id IS NOT NULL
        )
        OR
        (
            residence_type = 'OFF_CAMPUS'
            AND hall_id IS NULL
            AND address IS NOT NULL
            AND btrim(address) <> ''
        )
    ),

    CONSTRAINT residence_period_consistency CHECK (
        ended_at IS NULL OR ended_at > started_at
    )
);

CREATE UNIQUE INDEX residences_current_unique
    ON people.residences (person_id)
    WHERE ended_at IS NULL;

CREATE INDEX residences_person_history_idx
    ON people.residences (person_id, started_at DESC);