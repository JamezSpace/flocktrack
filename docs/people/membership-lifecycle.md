# Membership and service lifecycle

[People documentation](README.md)

This document captures agreed business rules for Phases 2–4. These are not implemented by migrations 008–010. Do not infer that a registration record or an Identity role confers church standing.

## Classification

The current classification reflects the highest standing actually held; classification is progressive and can regress. Preserve classification history rather than interpreting the highest classification ever held as the current one.

| Classification | Meaning |
| --- | --- |
| VISITOR | Attendee who has not been approved for membership. |
| MEMBER | Attendee recognized as a member under the leadership policy and approval process. |
| WORKER | Active UI student, approved member, WiT-qualified and officially inducted into regular unit service. |
| LEADER | Worker with an active unit leadership or central executive appointment. |

A church member need not be a UI student; non-UI students and non-students may be visitors or members but cannot be formally inducted workers of RCF-UI. Every worker was first a member; every leader was first a worker.

Attendance eligibility for membership is determined by policies set by the central executives. Meeting the attendance requirement flags a person for approval, rather than automatically conferring membership. The policy thresholds and approval mechanism are future implementation decisions; Attendance owns attendance facts, and People owns classification decisions.

## Units, WiT and induction

Every regular worker serves in at least one unit. Workers may serve in multiple units, subject to a maximum defined by the central executives' policy, not a hardcoded limit.

Completing Workers-in-Training (WiT) establishes eligibility for induction, not worker classification. Induction is an official physical event into a unit/department. Recording induction and regular unit membership should be one transactional business operation, including transition to WORKER where applicable.

| Unit membership type | Rule |
| --- | --- |
| Regular | Requires approved membership, eligible active UI studentship, completed WiT and official induction. |
| Volunteer | Requires at least approved membership; allowed for designated special units (e.g., choir instrumentalists). Does not itself confer WORKER classification. |

Volunteers are held to the standard of workers and must eventually complete WiT for continued service. Retention eligibility and timing are policy-driven. If a volunteer later meets all conditions, register their induction and convert them to regular service. Whether non-UI members may volunteer under the special-unit exception is not yet explicitly settled; formal worker ineligibility remains absolute.

## Organizational leadership

Central executives (the centrals) are the leadership governance layer that determines policy. Unit heads lead operational units. A central executive need not simultaneously head a unit.

Leadership appointments should distinguish UNIT_HEAD (unit required) and CENTRAL_EXECUTIVE (no unit-head association required). Both confer LEADER classification while the person is otherwise eligible. Organizational appointments are not Identity roles; see [Identity authorization](../identity/authorization.md).

Leadership tenure, unit membership and personal classification are different concepts. Ending a unit-head tenure does not by itself terminate all service: an eligible person normally returns to WORKER unless reassigned, holding another qualifying appointment or graduating.

## Graduation and stepping down

- A worker can revert to ordinary membership by choice or decision; end the relevant service relationships.
- When a leader's tenure ends, evaluate remaining eligible appointments and service responsibilities before changing the current classification.
- On graduation a person ceases formal worker/leader status and associated service/leadership responsibilities; membership can remain. Retain academic, residential, membership, induction and appointment history.
- Preserve historical relationships rather than deleting the person or relabeling the historical record as though they had never served.

## Candidate concepts for later phases

Classification and classification history; membership approval and eligibility policy; units and unit memberships; WiT completion records; induction; leadership appointments and tenure. Exact schema design, status transitions, policy versions, approval authority and integration interfaces remain deferred until the respective implementation phases.
