# Person registration and profiles

[People documentation](README.md)

## Registration contract

The first-visit workflow should minimize FVCU worker effort while capturing what follow-up requires. Collect additional information progressively; an optional field must not prevent initial registration.

| Information | First-visit requirement |
| --- | --- |
| First name and last name | Required. |
| Middle name, date of birth, email | Optional. |
| Gender | Required. |
| Phone contact | At least one valid, unique normalized phone number; designate exactly one primary. |
| UI affiliation | Establish whether the person is a University of Ibadan student. |
| Department and current academic level | Required for UI students only. |
| Residence | Required for everyone: hall or off-campus address. |
| Matriculation year | Optional, may be suggested and confirmed. |

Non-UI students, students of other institutions, and non-students do not require academic information. They may be visitors or approved members. Active UI studentship is required for formal worker status; this rule is enforced in the later membership/service lifecycle. An existing UI student profile is retained after graduation or withdrawal, so profile existence indicates recorded UI affiliation, not necessarily active studentship.

## Data model (migration 008)

| Table | Responsibility |
| --- | --- |
| people.persons | Personal identifiers and contact-independent details; registered_by references identity.users. |
| people.phone_numbers | Multiple globally unique normalized phone numbers; one primary number per person. |
| people.faculties | Administrator-managed faculty reference data. |
| people.departments | Department, faculty relationship and programme_duration_years. |
| people.student_profiles | One record per person with recorded UI affiliation; department, current_level, optional matriculation_year, academic_status, optional graduated_at. |
| people.halls | Administrator-managed public/private on-campus halls. |
| people.residences | Current and historical residences. |

Faculty is inferred from the department, and programme duration is defined by department. Reference records can be deactivated without deleting existing historical associations.

## Phone numbers

Normalize and validate phone numbers before storing them in E.164 form. Equivalent local and international representations must resolve to the same stored value. The database uniqueness constraint applies to all stored phone numbers, regardless of whether they are primary or secondary.

A person may have multiple numbers simultaneously, but must have exactly one primary. The partial unique index prevents more than one primary; transaction-bound application logic must also enforce at least one number and one primary. Changing a contact must update the existing person, not register a duplicate. Treat all phone changes as crucial modifications requiring review.

## Academic records

A UI student must have a student profile containing the department and current level at registration. A non-UI person needs no student profile. The application must create the person and accompanying required records atomically.

Store the current level explicitly, rather than calculating it solely from matriculation year. The academic status values proposed in migration 008 are ACTIVE, DEFERRED, GRADUATED and WITHDRAWN. Actual graduation is independent of estimated completion.

The system may suggest a matriculation year using the starting year of the applicable academic session and the current level (assuming uninterrupted progression from 100 level). For example, a 300-level student in 2026/2027 would normally have matriculated in 2024. Direct entry, deferment, repeated years and calendar disruption can invalidate this estimate. It is a suggested value, not authoritative: allow confirmation or correction.

At the beginning of a new academic session, suggest level progression for eligible students; do not automatically promote everyone. Apply changes only after confirmation through the appropriate crucial-field workflow. Session configuration and progression implementation are pending.

## Residential records

| Residence type | Hall | Address |
| --- | --- | --- |
| PUBLIC_HALL | Required (public) | Optional |
| PRIVATE_HALL | Required (private) | Optional |
| OFF_CAMPUS | Not applicable | Required and nonblank |

Public halls are university-owned; private halls in this domain are privately managed on-campus halls. Both use administrator-managed reference lists. A composite foreign key on hall_id and residence_type rejects mismatched hall types, while a residence details constraint enforces the hall/address rules.

Do not overwrite previous residence records when someone moves. End the current period and create the new one within the same transaction. The partial unique index enforces at most one current residence; the application must enforce exactly one, and prevent overlapping historical periods. Residence period timestamps represent the recorded effective dates; do not invent an earlier address history.

## Integrity and persistence

- Person identity is the stable UUID; phone changes do not change that identity.
- Database constraints enforce nonblank required fields, referential integrity, phone uniqueness, at most one primary phone/current residence, compatible hall type and valid residence periods.
- Application-level registration must enforce the required child records and reference-data eligibility. Register the person, phone numbers, appropriate UI profile and residence atomically.
- A registered person is accountable to the active Identity operator who registered them; registration does not create a login account.
- Apply later modifications through [Profile change management](profile-change-management.md).

Registration and search must limit access to the personal information required for each operation; the system should not log phone numbers, dates of birth or addresses indiscriminately.
