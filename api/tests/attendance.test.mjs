import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import Fastify from "fastify";
import { CheckInEntryType } from "../modules/attendance/domain/attendance.model.ts";
import { ReversalPolicy } from "../modules/attendance/domain/reversal.policy.ts";
import { ReversalStatus } from "../modules/attendance/domain/reversal.domain.model.ts";
import { PermissionCode } from "../modules/identity/domain/enum/permission.enum.ts";
import ReversalRepository from "../modules/attendance/infrastructure/reversal.repository.ts";
import AttendanceRepository from "../modules/attendance/infrastructure/attendance.repository.ts";
import attendance from "../modules/attendance/index.ts";
import ServiceConfigurationRepository from "../modules/attendance/infrastructure/service-configuration.repository.ts";

const db = new PGlite();
const rows = async (sql, args) => (await db.query(sql, args)).rows;
const migrations = readdirSync("db/migrations").filter(file => file.endsWith(".sql")).sort();
const migrate = file => db.exec(readFileSync("db/migrations/" + file, "utf8"));
const operator = "CHECK_IN_OPERATOR";
const manager = "ATTENDANCE_MANAGER";
const admin = "ADMIN";
let person, contact, beforeMigration;

before(async () => {
    for (const file of migrations.filter(file => parseInt(file) <= 12)) await migrate(file);
    for (const role of [operator, manager, admin, "LEADERSHIP"]) {
        await rows(`WITH u AS (
            INSERT INTO identity.users(firebase_uid,email,first_name,last_name,status)
            VALUES ($1,$1,'Test','User','ACTIVE') RETURNING id
        ) INSERT INTO identity.user_roles (user_id,role_id)
        SELECT u.id,r.id FROM u,identity.roles r WHERE r.code=$1`, [role]);
    }
    const [{ id }] = await rows("SELECT id FROM identity.users WHERE firebase_uid=$1", [operator]);
    [person] = await rows(`INSERT INTO people.persons(first_name,last_name,gender,registered_by)
        VALUES ('Ada','Test','FEMALE',$1) RETURNING id`, [id]);
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,'+2348031234567',true)", [person.id]);
    [contact] = await rows(`INSERT INTO attendance.provisional_contacts(first_name,phone_number)
        VALUES ('Jane','+2348031234568') RETURNING id`);
    await rows(`INSERT INTO attendance.check_ins(service_code,service_date,recorded_by,person_id,provisional_id)
        VALUES ('sunday-service','2025-01-01',$1,$2,NULL), ('other','2025-01-01',$1,NULL,$3),
               ('sunday-service','2025-01-05',$1,NULL,$3)`, [id, person.id, contact.id]);
    await db.exec(`WITH q AS (INSERT INTO attendance.provisional_contacts(first_name,phone_number)
        VALUES ('Ada','+2348031234569') RETURNING id)
        INSERT INTO attendance.check_ins(service_code,service_date,recorded_by,person_id,provisional_id,duplicate_of)
        SELECT service_code,service_date,recorded_by,person_id,q.id,c.id FROM attendance.check_ins c,q
        WHERE c.person_id IS NOT NULL`);
    beforeMigration = await rows("SELECT * FROM attendance.check_ins ORDER BY id");
    await db.transaction(async tx => {
        for (const file of migrations.filter(file => parseInt(file) > 12))
            await tx.exec(readFileSync("db/migrations/" + file, "utf8"));
    });
});

after(async () => db.close());

test("legacy groups preserve every check-in, audit link, task and non-Sunday date", async () => {
    const migrated = await rows(`SELECT c.id,t.code AS service_code,o.original_date AS service_date,
        c.person_id,c.provisional_id,c.recorded_by,c.recorded_at,c.duplicate_of
        FROM attendance.check_ins c JOIN attendance.service_occurrences o ON o.id=c.service_occurrence_id
        JOIN attendance.service_types t ON t.id=o.service_type_id
        WHERE o.origin='LEGACY' AND o.scheduled_start_at IS NULL AND o.scheduled_end_at IS NULL ORDER BY c.id`);
    assert.deepEqual(migrated, beforeMigration);
    assert.deepEqual(await rows("SELECT DISTINCT entry_type,late_reason FROM attendance.check_ins"),
        [{ entry_type: CheckInEntryType.REGULAR, late_reason: null }]);
    assert.equal((await rows("SELECT id FROM attendance.service_occurrences WHERE origin='LEGACY'")).length, 3);
    assert.equal((await rows("SELECT * FROM attendance.registration_tasks")).length, 2);
});


const app = Fastify();
const client = tx => ({
    async query(sql, args) {
        const result = await tx.query(sql, args);
        return { ...result, rowCount: result.affectedRows || result.rows.length };
    }
});
app.decorate("pg", { pool: client(db) });
app.decorate("transactionManager", { withTransaction: fn => db.transaction(tx => fn(client(tx))) });
app.decorate("authenticate", async request => { request.principal = { uid: request.headers.uid }; });
app.register(attendance, { prefix: "/api/attendance" });
after(async () => app.close());

async function call(method, path, uid, status, payload) {
    const response = await app.inject({ method, url: "/api/attendance/" + path, headers: { uid }, payload });
    assert.equal(response.statusCode, status, path + " " + response.body);
    return response.body ? response.json() : null;
}

test("manual lifecycle, scoped delegation, registered and provisional attendance and reconciliation", async () => {
    const [first, second] = await rows(`INSERT INTO attendance.service_occurrences
        (service_type_id,name,original_date,origin,scheduled_start_at,scheduled_end_at)
        SELECT id,name,current_date + 2,'ONE_OFF',current_date + 2 + h * interval '1 hour',
            current_date + 2 + (h+1) * interval '1 hour'
        FROM attendance.service_types CROSS JOIN (VALUES(8),(11)) hours(h)
        WHERE code='sunday-service' RETURNING id`);
    const [{ id }] = await rows("SELECT id FROM identity.users WHERE firebase_uid=$1", [operator]);
    const a = "occurrences/" + first.id;
    const b = "occurrences/" + second.id;
    const grant = a + "/delegations/" + id;
    const regular = { id: person.id, kind: "registered" };
    const quick = { firstName: "Sam", phoneNumber: "08031234570" };
    await call("POST", "quick-check-ins", operator, 409, quick);
    await call("POST", a + "/open", admin, 403);
    await call("POST", a + "/open", operator, 403);
    await call("PUT", grant, operator, 403);
    assert.equal((await call("GET","sessions",manager,200)).length,2);
    assert.deepEqual(await call("GET","sessions",operator,200),[]);
    await call("PUT", grant, manager, 204);
    assert.deepEqual((await call("GET","sessions",operator,200)).map(row=>row.id),[first.id]);
    await call("POST", a + "/open", operator, 204);
    await call("POST", b + "/open", manager, 409);
    assert.equal((await call("GET","current",operator,200)).id, first.id);
    await call("POST", "check-ins?occurrenceId=" + second.id, operator, 409, regular);
    await call("POST", "check-ins", operator, 201, regular);
    await call("POST", "check-ins", operator, 409, regular);
    await call("POST", "quick-check-ins", operator, 201, quick);
    await call("POST", "quick-check-ins", operator, 409, { ...quick, phoneNumber: "+2348031234570" });
    const [sam] = await call("POST", "search", operator, 200, { query: "Sam" });
    assert.equal(sam.checkedIn, true);
    await call("DELETE", grant, manager, 204);
    assert.deepEqual(await call("GET","sessions",operator,200),[]);
    await call("POST", a + "/close", operator, 403);
    await call("POST", a + "/close", manager, 204);
    await call("POST", a + "/open", manager, 409);
    await call("POST", "check-ins", operator, 409, regular);
    await call("POST", b + "/open", operator, 403);
    await call("POST", b + "/open", manager, 204);
    assert.equal((await call("POST", "search", operator, 200, { query: "Sam" }))[0].checkedIn, false);
    await call("POST", "check-ins", operator, 201, regular);
    await call("POST", "check-ins", operator, 201, { kind: "provisional", id: sam.id });
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,'+2348031234570',false)", [person.id]);
    await call("POST","reconcile",manager,204,{ provisionalId: sam.id, personId: person.id });
    for (const event of [first,second]) {
        const overview = await call("GET","overview?occurrenceId=" + event.id,manager,200);
        assert.equal(overview.checkIns.length,1);
        assert.equal(overview.occurrence.id,event.id);
    }
    await call("POST", b + "/close", manager, 204);
});


const date = days => new Date(Date.now() + 3600000 + days * 86400000).toISOString().slice(0,10);
const times = days => ({
    scheduledStartAt: date(days) + "T18:00:00+01:00",
    scheduledEndAt: date(days) + "T20:00:00+01:00"
});

test("one-offs require configuration permission and never implicitly open", async () => {
    const payload = { code: "retreat", name: "Retreat" };
    await call("POST","service-types",manager,403,payload);
    const type = await call("POST","service-types",admin,201,payload);
    await call("POST","service-types",admin,409,payload);
    const input = { serviceTypeId: type.id, ...times(10) };
    await call("POST","occurrences",admin,400,{ ...input, scheduledStartAt: input.scheduledEndAt });
    const event = await call("POST","occurrences",admin,201,input);
    assert.equal(event.scheduleId,null);
    assert.equal(event.openedAt,null);
    assert.equal(event.origin,"ONE_OFF");
    await call("GET","current",operator,409);
    await call("POST","occurrences/"+event.id+"/cancel",operator,403,{ reason: "Rain" });
    await call("POST","service-types/"+type.id+"/discontinue",admin,200);
    await call("POST","occurrences",admin,409,input);
    assert.equal((await call("GET","occurrences/"+event.id,admin,200)).status,"SCHEDULED");
    const [{ id }] = await rows("SELECT id FROM attendance.service_occurrences WHERE origin='LEGACY' LIMIT 1");
    await call("POST","occurrences/"+id+"/reschedule",admin,409,times(14));
    await call("POST","occurrences/"+id+"/open",manager,409);
});

test("weekly revisions retain series slots, moves, cancellations, attendance and historical times", async () => {
    const type = await call("POST","service-types",admin,201,{ name:"Prayer",code:"prayer" });
    const input = { serviceTypeId:type.id, weekday:new Date(date(2)).getUTCDay() || 7,
        effectiveFrom:date(1), startTime:"08:00",endTime:"10:00" };
    await call("POST","schedules",admin,400,{...input,weekday:8});
    await call("POST","schedules",admin,400,{...input,endTime:"07:00"});
    const schedule = await call("POST","schedules",admin,201,input);
    const list = () => call("GET","occurrences?serviceTypeId="+type.id,admin,200);
    const original = await list();
    assert.equal(original.length,8);
    assert.equal(original[0].scheduledStartAt,date(2)+"T07:00:00.000Z");
    const [first,moved,cancelled,recorded] = original;
    await call("POST","occurrences/"+moved.id+"/reschedule",admin,200,times(8));
    await call("POST","occurrences/"+cancelled.id+"/cancel",admin,200,{ reason:"Holiday" });
    await call("POST","occurrences/"+recorded.id+"/open",manager,204);
    await call("POST","check-ins",operator,201,{kind:"registered",id:person.id});
    await call("POST","occurrences/"+recorded.id+"/close",manager,204);
    await call("POST","occurrences/"+recorded.id+"/cancel",admin,409,{reason:"Invalid"});
    const revise = "schedules/"+schedule.id+"/revise";
    const revision = {weekday:input.weekday,startTime:"09:00",endTime:"11:00",effectiveFrom:date(3)};
    await call("POST",revise,admin,409,{...revision,effectiveFrom:date(1)});
    await call("POST","schedules",admin,409,input);
    await call("POST","schedules",admin,201,{...input,startTime:"14:00",endTime:"15:00",effectiveFrom:date(90)});
    await call("POST",revise,admin,409,{...revision,startTime:"14:00",endTime:"15:00"});
    assert.equal((await call("GET","schedules/"+schedule.id,admin,200)).effectiveUntil,null);
    assert.equal((await list())[4].status,"SCHEDULED");
    const replacement = await call("POST",revise,admin,200,revision);
    assert.equal(schedule.seriesId,replacement.seriesId);
    const repo = new ServiceConfigurationRepository(client(db));
    assert.equal(await repo.generate(56),0);
    const revised = await list();
    assert.deepEqual(revised.map(o=>o.id),original.map(o=>o.id));
    assert.deepEqual(revised[0],first);
    assert.equal(revised[1].scheduledStartAt,date(8)+"T17:00:00.000Z");
    assert.equal(revised[2].status,"CANCELLED");
    assert.equal(revised[3].scheduledStartAt,recorded.scheduledStartAt);
    assert.equal(revised[4].scheduledStartAt,date(30)+"T08:00:00.000Z");
    await call("POST","schedules/"+replacement.id+"/discontinue",admin,200);
    assert.equal(await repo.generate(56),0);
    assert.equal((await list())[4].status,"SUPERSEDED");
});

test("weekday changes retire obsolete slots and discontinued types stop extending the calendar", async () => {
    const type = await call("POST", "service-types", admin, 201, { code: "study", name: "Study" });
    const slot = { weekday: new Date(date(3)).getUTCDay() || 7, effectiveFrom: date(1),
        startTime: "18:00", endTime: "19:00" };
    const schedule = await call("POST", "schedules", admin, 201, { serviceTypeId: type.id, ...slot });
    const list = () => call("GET", "occurrences?serviceTypeId=" + type.id, admin, 200);
    const original = await list();
    await call("POST", "schedules/" + schedule.id + "/revise", admin, 200, {
        ...slot, weekday: slot.weekday % 7 + 1, effectiveFrom: date(2)
    });
    const revised = await list();
    assert.deepEqual(revised.filter(o => o.status === "SUPERSEDED").map(o => o.id), original.map(o => o.id));
    assert.equal(revised.filter(o => o.status === "SCHEDULED").length, 8);
    const repo = new ServiceConfigurationRepository(client(db));
    await repo.generate(70);
    const extended = await list();
    assert.equal(extended.length, revised.length + 2);
    await call("POST", "service-types/" + type.id + "/discontinue", admin, 200);
    await repo.generate(84);
    assert.deepEqual(await list(), extended);
    await call("POST", "schedules", admin, 409, { serviceTypeId: type.id, ...slot });
});

test("reversal authority depends on ownership, active permissions and decision", () => {
    const own = { id: "op", status: "active", permissions: [PermissionCode.REQUEST_OWN_REVERSALS,
        PermissionCode.OPEN_CHECK_INS, PermissionCode.CLOSE_CHECK_INS] };
    const reviewer = { id: "manager", status: "active", permissions: [
        PermissionCode.REVERSE_CHECK_INS, PermissionCode.REVIEW_REVERSALS
    ] };
    const request = { initiatedBy: reviewer.id, status: ReversalStatus.PENDING };
    assert.ok(ReversalPolicy.canRequest(own, own.id));
    assert.ok(!ReversalPolicy.canRequest(own, reviewer.id));
    assert.ok(!ReversalPolicy.canRequest(reviewer, own.id));
    assert.ok(ReversalPolicy.canReverse(reviewer, null));
    assert.ok(!ReversalPolicy.canReverse(own, null));
    assert.ok(!ReversalPolicy.canRequest({ ...own, status: "suspended" }, own.id));
    assert.ok(!ReversalPolicy.canDecide(own, request));
    assert.ok(!ReversalPolicy.canDecide(reviewer, request));
    const other = { ...reviewer, id: "other" };
    assert.ok(!ReversalPolicy.canReverse(reviewer, request));
    assert.ok(ReversalPolicy.canReverse(other, request));
    assert.ok(ReversalPolicy.canDecide(other, request));
    assert.ok(!ReversalPolicy.canDecide(other, { ...request, status: "REJECTED" }));
});

async function actor(uid) {
    const [user] = await rows("SELECT id FROM identity.users WHERE firebase_uid=$1", [uid]);
    return user.id;
}

async function requestReversal(id, requester, reason = "Wrong attendee") {
    const [request] = await rows(`INSERT INTO attendance.check_in_reversals(check_in_id, initiated_by, reason)
        VALUES ($1,$2,$3) RETURNING *`, [id, requester, reason]);
    return request.id;
}

async function reverse(id, managerId, reason = "Verified incorrect check-in") {
    const [result] = await rows("SELECT * FROM attendance.reverse_check_in($1,$2,$3)", [id, managerId, reason]);
    return result;
}

async function decide(id, reviewer, decision = "APPROVED", reason = "Verified with operator") {
    const [result] = await rows(`UPDATE attendance.check_in_reversals SET status=$3, reviewed_by=$2, review_reason=$4
        WHERE id=$1 RETURNING *`, [id, reviewer, decision, reason]);
    return result;
}

async function reversalEvent() {
    const [event] = await rows(`INSERT INTO attendance.service_occurrences
        (service_type_id,name,original_date,origin,scheduled_start_at,scheduled_end_at)
        SELECT id,'Reversal test',current_date+1,'ONE_OFF',current_date+1,current_date+2
        FROM attendance.service_types WHERE code='sunday-service' RETURNING id`);
    return event.id;
}

const repository = new AttendanceRepository(client(db));

test("requests and decisions preserve the original register until independent approval", async () => {
    const op = await actor(operator);
    const lead = await actor(manager);
    const event = await reversalEvent();
    const path = "occurrences/" + event;
    await call("PUT", path + "/delegations/" + op, manager, 204);
    await call("POST", path + "/open", operator, 204);
    const id = await repository.record(event, "registered", person.id, op);
    const total = async () => (await repository.overview(event)).history.find(row => row.id === event).checkedIn;
    await assert.rejects(requestReversal(id, op, " \n\t"), { code: "23514" });
    await assert.rejects(requestReversal(id, await actor("LEADERSHIP")), { code: "42501" });
    await assert.rejects(rows(`INSERT INTO attendance.check_in_reversals(check_in_id,initiated_by,reason,status)
        VALUES ($1,$2,'test','APPROVED')`, [id, lead]), /start pending/);
    const pending = await requestReversal(id, op);
    await assert.rejects(requestReversal(id, op), { code: "23505" });
    await assert.rejects(requestReversal(id, lead), { code: "42501" });
    await assert.rejects(reverse(id, op), { code: "42501" });
    await assert.rejects(decide(pending, lead, "REJECTED", " "), { code: "23514" });
    await assert.rejects(decide(pending, op), { code: "42501" });
    await assert.rejects(rows("UPDATE attendance.check_ins SET reversal_id=$1 WHERE id=$2", [pending,id]), /approved reversal/);
    assert.equal(await total(), 1);
    await assert.rejects(repository.record(event, "registered", person.id, op), /Already checked/);
    await decide(pending, lead, "REJECTED");
    assert.equal(await total(), 1);
    await assert.rejects(decide(pending, lead), /pending reversal/);
    await assert.rejects(rows("DELETE FROM attendance.check_in_reversals WHERE id=$1", [pending]), /cannot be deleted/);

    const retry = await requestReversal(id, op);
    const approved = await reverse(id, lead);
    assert.equal(approved.id, retry);
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.reason, "Wrong attendee");
    assert.equal(approved.review_reason, "Verified incorrect check-in");
    assert.equal(approved.initiated_by, op);
    assert.equal(approved.reviewed_by, lead);
    assert.equal((await rows("SELECT id FROM attendance.check_in_reversals WHERE check_in_id=$1", [id])).length, 2);
    assert.ok(approved.reviewed_at >= approved.initiated_at);
    assert.equal(await total(), 0);
    assert.equal((await repository.overview(event)).checkIns.length, 0);
    assert.equal((await repository.search(event, person.id, null))[0].checkedIn, false);
    await assert.rejects(requestReversal(id, op), /no longer effective/);
    await assert.rejects(rows("UPDATE attendance.check_ins SET reversal_id=NULL WHERE id=$1", [id]), /history/);
    const replacement = await repository.record(event, "registered", person.id, op);
    assert.notEqual(replacement, id);
    assert.equal(await total(), 1);
    await call("POST", path + "/close", manager, 204);
    await assert.rejects(reverse(replacement, lead, "  "), { code: "23514" });
    const direct = await reverse(replacement, lead);
    assert.equal(direct.status, "DIRECT");
    assert.equal(direct.initiated_by, lead);
    assert.ok(direct.initiated_at);
    assert.equal(direct.reviewed_by, null);
    assert.equal(direct.reviewed_at, null);
    assert.equal(direct.reason, "Verified incorrect check-in");
    await assert.rejects(decide(direct.id, lead, "REJECTED"), /pending reversal/);
    await assert.rejects(reverse(replacement, lead), /no longer effective/);
    assert.equal(await total(), 0);
    assert.equal((await rows("SELECT id FROM attendance.check_ins WHERE service_occurrence_id=$1", [event])).length, 2);
});

test("provisional reversals remove tasks and reconciliation never transfers a request to a duplicate's target", async () => {
    const op = await actor(operator);
    const lead = await actor(manager);
    const event = await reversalEvent();
    const phone = "+2348031234571";
    const id = await repository.createContact({ firstName: "Ada", phoneNumber: phone });
    const task = async () => (await repository.tasks()).find(row => row.id === id);
    const initial = await repository.record(event, "provisional", id, op);
    assert.equal((await task()).visits, 1);
    await assert.rejects(repository.record(event, "provisional", id, op), /Already checked/);
    const { id: request } = await reverse(initial, lead);
    assert.equal(await task(), undefined);
    assert.equal((await repository.search(event, id, null))[0].checkedIn, false);
    const replacement = await repository.record(event, "provisional", id, op);
    const pending = await requestReversal(replacement, op);
    const canonical = await repository.record(event, "registered", person.id, lead);
    await assert.rejects(requestReversal(canonical, op), { code: "42501" });
    await call("POST", "check-ins/" + canonical + "/reversal-requests", operator, 403, { reason: "Other recorder" });
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,$2,false)", [person.id, phone]);
    await db.transaction(tx => new AttendanceRepository(client(tx)).reconcile(id, person.id, lead));
    assert.equal(await task(), undefined);
    const [original] = await rows("SELECT * FROM attendance.check_ins WHERE id=$1", [initial]);
    assert.equal(original.person_id, null);
    assert.equal(original.reversal_id, request);
    await assert.rejects(decide(pending, lead), /no longer effective/);
    await decide(pending, lead, "REJECTED");
    await assert.rejects(requestReversal(replacement, op), /no longer effective/);
    assert.equal((await repository.overview(event)).checkIns[0].id, canonical);
    await reverse(canonical, lead);
    assert.equal((await repository.overview(event)).checkIns.length, 0);
    const [duplicate] = await rows("SELECT duplicate_of FROM attendance.check_ins WHERE id=$1", [replacement]);
    assert.equal(duplicate.duplicate_of, canonical);
});

test("a pending visit keeps its identity through reconciliation and ignores a reversed registered match", async () => {
    const op = await actor(operator);
    const lead = await actor(manager);
    const phone = "+2348031234572";
    const event = await reversalEvent();
    const previous = await repository.record(event, "registered", person.id, op);
    await decide(await requestReversal(previous, op), lead);
    const id = await repository.createContact({ lastName: "Test", phoneNumber: phone });
    const visit = await repository.record(event, "provisional", id, op);
    const request = await requestReversal(visit, op);
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,$2,false)", [person.id, phone]);
    await db.transaction(tx => new AttendanceRepository(client(tx)).reconcile(id, person.id, lead));
    const { checkIns } = await repository.overview(event);
    assert.equal(checkIns.length, 1);
    assert.equal(checkIns[0].id, visit);
    assert.equal(checkIns[0].personId, person.id);
    await decide(request, lead);
    assert.equal((await repository.overview(event)).checkIns.length, 0);
    await assert.rejects(rows("DELETE FROM attendance.check_ins WHERE id=$1", [visit]), /history/);
});

test("a dual-role requester cannot decide or bypass their own pending request", async () => {
    const lead = await actor(manager);
    const event = await reversalEvent();
    const id = await repository.record(event, "provisional", contact.id, lead);
    await rows(`INSERT INTO identity.user_roles(user_id,role_id)
        SELECT $1,id FROM identity.roles WHERE code='CHECK_IN_OPERATOR'`, [lead]);
    try {
        const request = await requestReversal(id, lead);
        await assert.rejects(decide(request, lead), { code: "23514" });
        await assert.rejects(decide(request, lead, "REJECTED"), { code: "23514" });
        await assert.rejects(reverse(id, lead), { code: "23514" });
        for (const path of ["reversals/" + request + "/approve", "reversals/" + request + "/reject",
            "check-ins/" + id + "/reverse"])
            await call("POST", path, manager, 403, { reason: "Same requester" });
        assert.equal((await repository.overview(event)).checkIns.length, 1);
        assert.deepEqual(await rows("SELECT id,status FROM attendance.check_in_reversals WHERE check_in_id=$1", [id]),
            [{ id: request, status: "PENDING" }]);
    } finally {
        await rows(`DELETE FROM identity.user_roles WHERE user_id=$1 AND role_id IN
            (SELECT id FROM identity.roles WHERE code='CHECK_IN_OPERATOR')`, [lead]);
    }
});

test("reversal API scopes history, validates reasons and serializes competing requests and decisions", async () => {
    const event = await reversalEvent();
    const op = await actor(operator);
    const path = "occurrences/" + event;
    const reason = { reason: "  Incorrect person  " };
    const regular = { kind: "registered", id: person.id };
    await call("PUT", path + "/delegations/" + op, manager, 204);
    await call("POST", path + "/open", operator, 204);
    const { id } = await call("POST", "check-ins?occurrenceId=" + event, operator, 201, regular);
    const submit = "check-ins/" + id + "/reversal-requests";
    const direct = "check-ins/" + id + "/reverse";
    const history = "reversals?checkInId=" + id;
    const overview = () => call("GET", "overview?occurrenceId=" + event, manager, 200);
    await call("POST", direct, operator, 403, reason);
    await call("POST", submit, manager, 403, reason);
    await call("POST", direct, "LEADERSHIP", 403, reason);
    await call("POST", submit, "LEADERSHIP", 403, reason);
    await call("GET", "reversals", admin, 403);
    await call("GET", "reversals?status=WRONG", manager, 400);
    await call("GET", "reversals/not-a-uuid", manager, 400);
    await call("POST", "check-ins/" + event + "/reverse", manager, 404, reason);
    for (const input of [{}, { reason: " \t " }, { reason: 123 }, { reason: "x".repeat(1001) },
        { ...reason, initiatedBy: op }]) await call("POST", submit, operator, 400, input);

    const race = async (url, uid, payload) => Promise.all([1, 2].map(() => app.inject({
        method: "POST", url: "/api/attendance/" + url, headers: { uid }, payload
    })));
    const submissions = await race(submit, operator, reason);
    assert.deepEqual(submissions.map(r => r.statusCode).sort(), [201, 409]);
    const pending = submissions.find(r => r.statusCode === 201).json();
    assert.equal(pending.reason, "Incorrect person");
    assert.equal(pending.initiatedBy, op);
    assert.equal(pending.recordedBy, op);
    assert.equal(pending.status, "PENDING");
    const detail = "reversals/" + pending.id;
    assert.deepEqual(await call("GET", detail, "LEADERSHIP", 200), pending);
    for (const decision of ["approve", "reject"])
        await call("POST", detail + "/" + decision, "LEADERSHIP", 403, reason);
    assert.deepEqual(await call("GET", detail, operator, 200), pending);
    assert.deepEqual(await call("GET", "reversals?status=PENDING&occurrenceId=" + event, manager, 200),
        [{ ...pending, entry: { entryType: "REGULAR", lateReason: null, personId: person.id } }]);
    const [ownRequest] = await call("GET", "reversals?occurrenceId=" + event, operator, 200);
    assert.equal("entry" in ownRequest, false);
    await call("POST", detail + "/approve", operator, 403, reason);
    await call("POST", detail + "/reject", manager, 400, { reason: " " });
    const rejected = await call("POST", detail + "/reject", manager, 200, { reason: "Attendance verified" });
    assert.equal(rejected.status, "REJECTED");
    assert.equal(rejected.isEffective, true);
    assert.equal((await overview()).checkIns.length, 1);
    await call("POST", detail + "/approve", manager, 409, reason);
    const retry = await call("POST", submit, operator, 201, reason);
    const approvals = await race("reversals/" + retry.id + "/approve", manager, { reason: "Confirmed mistake" });
    assert.deepEqual(approvals.map(r => r.statusCode).sort(), [200, 409]);
    const approved = approvals.find(r => r.statusCode === 200).json();
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.reviewedBy, await actor(manager));
    assert.equal(approved.reviewReason, "Confirmed mistake");
    assert.equal(approved.isEffective, false);
    assert.deepEqual(await call("GET", history, "LEADERSHIP", 200), [approved, { ...rejected, isEffective: false }]);
    assert.deepEqual(await call("GET", history, operator, 200), [approved, { ...rejected, isEffective: false }]);
    const totals = await overview();
    assert.equal(totals.checkIns.length, 0);
    assert.equal(totals.history.find(row => row.id === event).checkedIn, 0);
    await call("POST", direct, manager, 409, reason);
    await call("POST", submit, operator, 409, reason);
    const replacement = await call("POST", "check-ins", operator, 201, regular);
    assert.notEqual(replacement.id, id);
    await call("POST", path + "/close", operator, 204);
    const after = "check-ins/" + replacement.id;
    const final = await call("POST", after + "/reversal-requests", operator, 201, reason);
    const resolved = await call("POST", after + "/reverse", manager, 200, { reason: "Reviewed after close" });
    assert.equal(resolved.id, final.id);
    assert.equal(resolved.status, "APPROVED");
    assert.equal(resolved.reason, final.reason);
    assert.equal(resolved.reviewReason, "Reviewed after close");
    assert.equal((await call("GET", "reversals?checkInId=" + replacement.id, manager, 200)).length, 1);
    await call("POST", "check-ins", operator, 409, regular);
});

test("direct reversal removes provisional tasks, allows re-entry and preserves reconciliation history", async () => {
    const event = await reversalEvent();
    const path = "occurrences/" + event;
    const reason = { reason: "Incorrect provisional check-in" };
    const phone = "+2348031234573";
    await call("POST", path + "/open", manager, 204);
    const { id } = await call("POST", "quick-check-ins", operator, 201, { firstName: "Ada", phoneNumber: phone });
    const search = async () => (await call("POST", "search", operator, 200, { query: phone }))[0];
    const contact = await search();
    const task = async () => (await call("GET", "registration-tasks", manager, 200)).find(t => t.id === contact.id);
    assert.equal((await task()).visits, 1);
    const direct = await call("POST", "check-ins/" + id + "/reverse", manager, 200, reason);
    assert.equal(direct.status, "DIRECT");
    assert.equal(direct.initiatedBy, await actor(manager));
    assert.equal(direct.reviewedBy, null);
    assert.ok(direct.recordedByName);
    assert.deepEqual(await call("GET", "reversals/" + direct.id, "LEADERSHIP", 200), direct);
    assert.equal((await search()).checkedIn, false);
    assert.equal(await task(), undefined);
    await call("GET", "reversals/" + direct.id, operator, 404);
    assert.deepEqual(await call("GET", "reversals?occurrenceId=" + event, operator, 200), []);
    assert.deepEqual(await call("GET", "reversals/" + direct.id, manager, 200), direct);
    const replacement = await call("POST", "check-ins", operator, 201, { kind: "provisional", id: contact.id });
    const request = await call("POST", "check-ins/" + replacement.id + "/reversal-requests", operator, 201, reason);
    const canonical = await call("POST", "check-ins", operator, 201, { kind: "registered", id: person.id });
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,$2,false)", [person.id, phone]);
    await call("POST", "reconcile", manager, 204, { provisionalId: contact.id, personId: person.id });
    assert.equal(await task(), undefined);
    const detail = "reversals/" + request.id;
    await call("POST", detail + "/approve", manager, 409, reason);
    const rejected = await call("POST", detail + "/reject", manager, 200, { reason: "Already merged" });
    assert.equal(rejected.duplicateOf, canonical.id);
    const result = await call("GET", "overview?occurrenceId=" + event, manager, 200);
    assert.deepEqual(result.checkIns.map(row => row.id), [canonical.id]);
    await call("POST", path + "/close", manager, 204);
});

test("rolling back an in-place approval retains the request, visit and registration task", async () => {
    const event = await reversalEvent();
    const op = await actor(operator);
    const lead = await actor(manager);
    const visit = await repository.record(event, "provisional", contact.id, op);
    const pending = await requestReversal(visit, op);
    await assert.rejects(db.transaction(async tx => {
        const records = new ReversalRepository(client(tx));
        await records.lockVisit({ checkInId: visit });
        const result = await records.reverse(visit, lead, "Confirmed incorrect");
        assert.equal(result.id, pending);
        assert.equal(result.isEffective, false);
        throw new Error("Abort before commit");
    }), /Abort before commit/);
    const restored = await call("GET", "reversals/" + pending, manager, 200);
    assert.equal(restored.status, "PENDING");
    assert.equal(restored.reviewedBy, null);
    assert.equal(restored.isEffective, true);
    assert.equal((await rows("SELECT * FROM attendance.registration_tasks WHERE check_in_id=$1", [visit])).length, 1);
});

test("my check-ins lists only the authenticated recorder's visits across open and closed services", async () => {
    const event = await reversalEvent();
    const op = await actor(operator);
    const lead = await actor(manager);
    const path = "occurrences/" + event;
    await call("GET", "my-check-ins", manager, 403);
    await call("GET", "my-check-ins", "LEADERSHIP", 403);
    await call("POST", path + "/open", manager, 204);
    const visit = await repository.record(event, "registered", person.id, op);
    await repository.record(event, "provisional", contact.id, lead);
    const mine = async () => (await call("GET", "my-check-ins?operatorId=" + lead, operator, 200))
        .filter(row => row.occurrenceId === event);
    const initial = await mine();
    assert.equal(initial.length, 1);
    assert.equal(initial[0].checkInId, visit);
    assert.equal(initial[0].open, true);
    assert.equal(initial[0].status, "CHECKED_IN");
    assert.equal(initial[0].attendeeName, "Ada Test");
    assert.ok(Date.parse(initial[0].recordedAt));
    const pending = await requestReversal(visit, op);
    assert.equal((await mine())[0].status, "PENDING");
    await decide(pending, lead, "REJECTED");
    assert.equal((await mine())[0].status, "REJECTED");
    await call("POST", path + "/close", manager, 204);
    await reverse(visit, lead);
    assert.deepEqual(await mine(), [{ ...initial[0], open: false, status: "REVERSED" }]);
});

async function late(event, recorder, reason, personId = person.id, provisionalId = null) {
    const [visit] = await rows(`INSERT INTO attendance.check_ins
        (service_occurrence_id,recorded_by,entry_type,late_reason,person_id,provisional_id,recorded_at)
        VALUES ($1,$2,$3,$4,$5,$6,'2000-01-01') RETURNING *`,
    [event, recorder, CheckInEntryType.LATE, reason, personId, provisionalId]);
    return visit;
}

test("late entries require explicit closure, active manager permission and immutable provenance", async () => {
    const lead = await actor(manager);
    const op = await actor(operator);
    const event = await reversalEvent();
    const reason = "Confirmed presence with usher";
    const invalid = { code: "23514" };
    const [legacy] = await rows("SELECT id FROM attendance.service_occurrences WHERE origin='LEGACY' LIMIT 1");
    await assert.rejects(late(legacy.id, lead, reason), invalid);
    await assert.rejects(late(person.id, lead, reason), { code: "23503" });
    await assert.rejects(late(event, lead, reason), invalid);
    await rows("UPDATE attendance.service_occurrences SET opened_at=now(),opened_by=$2 WHERE id=$1", [event, lead]);
    await assert.rejects(late(event, lead, reason), invalid);
    await assert.rejects(rows(`INSERT INTO attendance.check_ins(service_occurrence_id,person_id,recorded_by,late_reason)
        VALUES ($1,$2,$3,'Unexpected')`, [event, person.id, op]), invalid);
    const regular = await repository.record(event, "registered", person.id, op);
    await rows("UPDATE attendance.service_occurrences SET closed_at=clock_timestamp(),closed_by=$2 WHERE id=$1", [event, lead]);
    await assert.rejects(late(event, lead, reason), { code: "23505" });
    await assert.rejects(rows("UPDATE attendance.check_ins SET entry_type='LATE',late_reason='Edited' WHERE id=$1", [regular]), invalid);
    await reverse(regular, lead);
    await assert.rejects(repository.record(event, "registered", person.id, op), invalid);
    const grants = await rows(`SELECT r.code FROM identity.roles r JOIN identity.role_permissions rp ON rp.role_id=r.id
        JOIN identity.permissions p ON p.id=rp.permission_id WHERE p.code=$1`, [PermissionCode.RECORD_LATE_CHECK_INS]);
    assert.deepEqual(grants, [{ code: manager }]);
    for (const uid of [operator, admin, "LEADERSHIP"])
        await assert.rejects(late(event, await actor(uid), reason), { code: "42501" });
    await rows("UPDATE identity.users SET status='PENDING' WHERE id=$1", [lead]);
    try {
        await assert.rejects(late(event, lead, reason), { code: "42501" });
    } finally {
        await rows("UPDATE identity.users SET status='ACTIVE' WHERE id=$1", [lead]);
    }
    for (const text of [null, "", " \n\t "]) await assert.rejects(late(event, lead, text), invalid);
    await assert.rejects(late(event, lead, reason, person.id, contact.id), invalid);
    const visit = await late(event, lead, reason);
    assert.equal(visit.recorded_by, lead);
    assert.equal(visit.late_reason, reason);
    const [session] = await rows("SELECT closed_at FROM attendance.service_occurrences WHERE id=$1", [event]);
    assert.ok(session.closed_at && visit.recorded_at >= session.closed_at);
    await assert.rejects(rows("UPDATE attendance.check_ins SET late_reason='Changed' WHERE id=$1", [visit.id]), invalid);
    await assert.rejects(rows("UPDATE attendance.check_ins SET recorded_by=$2 WHERE id=$1", [visit.id, op]), /history/);
    const total = async () => (await repository.overview(event)).history.find(row => row.id === event).checkedIn;
    assert.equal(await total(), 1);
    await reverse(visit.id, lead);
    assert.equal(await total(), 0);
    assert.equal((await rows("SELECT late_reason FROM attendance.check_ins WHERE id=$1", [visit.id]))[0].late_reason, reason);
});

test("old closed services support provisional late attendance, tasks, reversal and reconciliation", async () => {
    const lead = await actor(manager);
    const [{ id: event }] = await rows(`INSERT INTO attendance.service_occurrences
        (service_type_id,name,original_date,origin,scheduled_start_at,scheduled_end_at,opened_at,closed_at,opened_by,closed_by)
        SELECT id,'Past gathering','2001-01-01','ONE_OFF','2001-01-01 09:00Z','2001-01-01 11:00Z',
            '2001-01-01 08:30Z','2001-01-01 11:30Z',$1,$1 FROM attendance.service_types
        WHERE code='sunday-service' RETURNING id`, [lead]);
    const phone = "+2348031234599";
    const id = await repository.createContact({ firstName: "Ada", phoneNumber: phone });
    const task = async () => (await repository.tasks()).find(row => row.id === id);
    const record = () => late(event, lead, "Verified from paper register", null, id);
    const initial = await record();
    assert.equal((await task()).firstSeen, "2001-01-01");
    await assert.rejects(record(), { code: "23505" });
    await reverse(initial.id, lead);
    assert.equal(await task(), undefined);
    const replacement = await record();
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,$2,false)", [person.id, phone]);
    await db.transaction(tx => new AttendanceRepository(client(tx)).reconcile(id, person.id, lead));
    assert.equal(await task(), undefined);
    const [linked] = await rows("SELECT * FROM attendance.check_ins WHERE id=$1", [replacement.id]);
    assert.deepEqual(linked, { ...replacement, person_id: person.id });
    assert.equal((await repository.overview(event)).checkIns.length, 1);
    await assert.rejects(record(), { code: "23514" });
    await assert.rejects(late(event, lead, "Already linked"), { code: "23505" });
});

test("late recording API requires permission and closure, preserves lifecycle and prevents duplicate submissions", async () => {
    const event = await reversalEvent();
    const path = "occurrences/" + event;
    const latePath = path + "/late-check-ins";
    const register = "overview?occurrenceId=" + event;
    const attendee = { kind: "registered", id: person.id };
    const input = { ...attendee, reason: "  Verified from paper register  " };
    const query = { query: person.id };
    const op = await actor(operator);
    await call("POST", latePath, manager, 409, input);
    await call("POST", latePath + "/search", manager, 409, query);
    await call("POST", "occurrences/" + person.id + "/late-check-ins", manager, 409, input);
    const cancelled = "occurrences/" + await reversalEvent();
    await call("POST", cancelled + "/cancel", admin, 200, { reason: "Cancelled gathering" });
    await call("POST", cancelled + "/late-check-ins", manager, 409, input);
    await call("PUT", path + "/delegations/" + op, manager, 204);
    await call("POST", path + "/open", operator, 204);
    await call("POST", latePath, manager, 409, input);
    await call("POST", path + "/close", operator, 204);
    for (const uid of [operator, admin, "LEADERSHIP"]) {
        await call("POST", latePath, uid, 403, input);
        await call("POST", latePath + "/search", uid, 403, query);
    }
    for (const body of [attendee, ...["", " \n ", null, 123, "x".repeat(1001), "bad\0reason"].map(reason => ({ ...attendee, reason })),
        { ...input, recordedBy: op }, { ...input, recordedAt: "2021-01-01" }, { ...input, contact: {} },
        { ...input, kind: "other" }, { ...input, id: "unknown" }])
        await call("POST", latePath, manager, 400, body);

    const search = async () => (await call("POST", latePath + "/search", manager, 200, query))[0];
    assert.equal((await search()).checkedIn, false);
    const lifecycle = () => rows("SELECT * FROM attendance.service_occurrences WHERE id=$1", [event]);
    const before = await lifecycle();
    const competing = await Promise.all([1, 2].map(() => app.inject({
        method: "POST", url: "/api/attendance/" + latePath, headers: { uid: manager }, payload: input
    })));
    assert.deepEqual(competing.map(r => r.statusCode).sort(), [201, 409]);
    const { id } = competing.find(r => r.statusCode === 201).json();
    assert.equal((await search()).checkedIn, true);
    assert.deepEqual(await lifecycle(), before);
    await call("GET", register, operator, 403);
    const { checkIns, history } = await call("GET", register, "LEADERSHIP", 200);
    assert.equal(checkIns.length, 1);
    assert.equal(checkIns[0].id, id);
    assert.equal(checkIns[0].entryType, "LATE");
    assert.equal(checkIns[0].lateReason, input.reason.trim());
    assert.equal(checkIns[0].recordedBy, "Test User");
    assert.equal(checkIns[0].recordedById, await actor(manager));
    assert.ok(Date.parse(checkIns[0].recordedAt) >= before[0].closed_at.getTime());
    assert.equal(history.find(row => row.id === event).checkedIn, 1);
    await call("POST", "check-ins/" + id + "/reverse", manager, 200, { reason: "Incorrect identity" });
    assert.equal((await call("GET", register, manager, 200)).checkIns.length, 0);
    const [audit] = await call("GET", "reversals?occurrenceId=" + event, "LEADERSHIP", 200);
    assert.equal(audit.checkInId, id);
    assert.deepEqual(audit.entry, { entryType: "LATE", lateReason: input.reason.trim(), personId: person.id });
    await call("POST", latePath, manager, 201, input);
    assert.deepEqual(await lifecycle(), before);
});

test("late provisional recording rolls back new contacts and supports follow-up, reversal and reconciliation", async () => {
    const event = await reversalEvent();
    const path = "occurrences/" + event;
    const endpoint = path + "/late-check-ins";
    const register = async () => (await call("GET", "overview?occurrenceId=" + event, manager, 200)).checkIns;
    await call("POST", path + "/open", manager, 204);
    await call("POST", "check-ins", operator, 201, { kind: "provisional", id: contact.id });
    const [regular] = await register();
    assert.equal(regular.entryType, "REGULAR");
    assert.equal(regular.lateReason, null);
    await call("POST", path + "/close", manager, 204);
    const query = { query: "08031234588" };
    const input = { contact: { lastName: "Ada", phoneNumber: query.query }, reason: "Missed during recording" };
    const search = () => call("POST", endpoint + "/search", manager, 200, query);
    await call("POST", endpoint, manager, 400, { ...input, contact: { phoneNumber: query.query } });
    await db.exec(`CREATE FUNCTION fail_late_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Test rollback' USING ERRCODE='23514'; END; $$;
        CREATE TRIGGER fail_late AFTER INSERT ON attendance.check_ins
        FOR EACH ROW EXECUTE FUNCTION fail_late_insert();`);
    try {
        await call("POST", endpoint, manager, 409, input);
    } finally {
        await db.exec("DROP TRIGGER fail_late ON attendance.check_ins; DROP FUNCTION fail_late_insert()");
    }
    assert.deepEqual(await search(), []);
    assert.deepEqual(await register(), [regular]);
    const first = await call("POST", endpoint, manager, 201, input);
    await call("POST", endpoint, manager, 409, input);
    const [candidate] = await search();
    assert.equal(candidate.kind, "provisional");
    assert.equal(candidate.checkedIn, true);
    const task = async () => (await call("GET", "registration-tasks", manager, 200)).find(t => t.id === candidate.id);
    assert.equal((await task()).visits, 1);
    const existing = { id: candidate.id, kind: candidate.kind, reason: input.reason };
    await call("POST", endpoint, manager, 409, existing);
    await call("POST", "check-ins/" + first.id + "/reverse", manager, 200, { reason: "Wrong contact" });
    assert.equal(await task(), undefined);
    const { id } = await call("POST", endpoint, manager, 201, existing);
    await rows("INSERT INTO people.phone_numbers(person_id,phone_number,is_primary) VALUES ($1,'+2348031234588',false)", [person.id]);
    await call("POST", "reconcile", manager, 204, { provisionalId: candidate.id, personId: person.id });
    assert.equal(await task(), undefined);
    const visits = await register();
    assert.equal(visits.length, 2);
    const linked = visits.find(row => row.id === id);
    assert.equal(linked.personId, person.id);
    assert.equal(linked.entryType, "LATE");
    assert.equal(linked.lateReason, input.reason);
    await call("POST", endpoint, manager, 409, existing);
});

test("register reports the stored lifecycle independently of attendance or history", async () => {
    const event = await reversalEvent();
    const [legacy] = await rows("SELECT id FROM attendance.service_occurrences WHERE origin='LEGACY' LIMIT 1");
    const lifecycle = async id => {
        const { occurrence } = await call("GET", "overview?occurrenceId=" + id, manager, 200);
        return [occurrence.checkInStatus, occurrence.closedAt];
    };
    assert.deepEqual(await lifecycle(legacy.id), [null, null]);
    assert.deepEqual(await lifecycle(event), ["NOT_OPEN", null]);
    await call("POST", "occurrences/" + event + "/open", manager, 204);
    assert.deepEqual(await lifecycle(event), ["OPEN", null]);
    await call("POST", "occurrences/" + event + "/close", manager, 204);
    const [stored] = await rows("SELECT closed_at FROM attendance.service_occurrences WHERE id=$1", [event]);
    assert.deepEqual(await lifecycle(event), ["CLOSED", stored.closed_at.toISOString()]);
});
