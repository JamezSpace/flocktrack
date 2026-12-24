# FlockTrack People module

## Purpose and boundary

The People module represents fellowship attendees, personal records, UI studentship, residences, membership classifications, unit service and leadership appointments. The [Identity module](../identity/README.md) represents application accounts, authentication and operational permissions.

A person does not need a FlockTrack account to attend the fellowship. An application account is not necessarily a church attendee. Cross-module references to Identity users identify accountable operators, not an equivalence between the two entities.

## Documentation

| Document | Responsibility |
| --- | --- |
| [Person registration and profiles](person-registration.md) | Required information, progressive collection, UI academic records, phone numbers and residence history. |
| [Profile change management](profile-change-management.md) | Operational permissions, approval, concurrency control, and audit records. |
| [Membership and service lifecycle](membership-lifecycle.md) | Agreed classification, membership eligibility, WiT, induction, units, leadership and graduation rules; later phases. |

## Development roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Registration, contact/academic/residential records and profile modifications | Database migrations reported successful locally; application development pending. |
| 2 | Membership lifecycle and classification history | Business rules agreed; implementation deferred. |
| 3 | Workforce management, WiT, induction, volunteer and regular unit memberships | Business rules agreed; implementation deferred. |
| 4 | Unit leadership and central executive appointments | Business rules agreed; implementation deferred. |

## Architecture

Use the same simplified domain-oriented module structure as Identity: domain models and policies, application services and contracts, infrastructure repositories, HTTP presentation and a composition root. Keep authorization in application services, PostgreSQL constraints as a last line of defense, and aggregate-level operations transactional. Do not design or claim routes that have not been implemented.

## Phase 1 database foundation

| Migration | Responsibility |
| --- | --- |
| 008_create_people_schema.sql | People schema, enums, persons, phone numbers, faculties, departments, student profiles, halls and residences. |
| 009_create_profile_change_requests.sql | Person profile revision, proposed changes, adjudication and applied modification events. |
| 010_seed_people_permissions.sql | People permissions and the composable PROFILE_REVIEWER role. |

Status as of 24 December 2026: the developer reported these three migrations successfully applied locally. Remote staging was inspected and still contains migrations only through 007; the documents therefore reflect the agreed design and reported local migration state, not remote code verification.

## Implementation and verification checklist

- [x] Phase 1 requirements and business rules agreed.
- [x] Migrations 008–010 successfully applied locally (developer report).
- [ ] Inspect the committed migrations when pushed and synchronize Identity role/permission contracts.
- [ ] Implement People domain models, policies, repository contracts and transactions.
- [ ] Implement registration, retrieval and search.
- [ ] Implement direct corrections, proposed crucial changes, review and change history.
- [ ] Implement academic-session progression suggestions with confirmation.
- [ ] Test phone uniqueness, primary phone and active residence invariants, hall-type consistency and conditional academic records.
- [ ] Test authorization, self-review denial, stale requests, atomic versioning, audit consistency and concurrency.
- [ ] Verify integration with live PostgreSQL and frontend workflows.

Do not treat passing migrations as evidence that application or authorization workflows are complete.
