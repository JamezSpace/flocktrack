import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import Fastify from "fastify";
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
