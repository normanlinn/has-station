import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';

const require = createRequire(import.meta.url);
const SCOPE = { station: 'LAX', account: 'XX' }; // XX is not an airline
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const PEOPLE = [
  ['review', 'Alex Reviewer', 'Business Manager'],
  ['sam', 'Sam Sample', 'Supervisor', 'review'],
  ['dana', 'Dana Demo', 'Lead', 'sam'],
  ['pat', 'Pat Placeholder', 'Lead', 'sam'],
  ['chris', 'Chris Example', 'Agent', 'dana'],
  ['jamie', 'Jamie Test', 'Agent', 'dana'],
  ['robin', 'Robin Mock', 'Agent', 'pat'],
  ['taylor', 'Taylor Trial', 'Agent', 'pat'],
];
const FLIGHTS = [{ movement: 'arrival', flightNo: 'XX12', hour: 9 }, { movement: 'departure', flightNo: 'XX11', hour: 11 }];
const dayAt = time => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(time);

function record({ movement, flightNo, hour }, at, driver, spotter) {
  const items = require('../migration-runtime/has/public/has-pbb-data'), date = dayAt(at);
  // LAX local hour; an hour off in summer makes no difference to sample data.
  const time = minutes => new Date(Date.parse(date + 'T00:00:00-08:00') + (hour * 60 + minutes) * 60000).toISOString();
  const base = { id: crypto.randomUUID(), ...SCOPE, date, flightNo, gate: '134', bridge: 'L1', type: movement, movement };
  const answers = role => Object.fromEntries(items.filter(item => items.applies(item, base) && (item.type || 'arrival') === movement && item.role === role).map(item => [item.id, true]));
  const strokes = [[[0.1, 0.6], [0.3, 0.3], [0.5, 0.7], [0.8, 0.4]]];
  const sign = (person, extra) => ({ employeeId: person[0], name: person[1], uid: person[0], strokes, at: time(25), ...extra });
  return { ...base, gateConfirmedAt: null, revision: 9, createdAt: time(0), updatedAt: time(25), createdBy: driver[0],
    answers: { driver: answers('driver'), spotter: answers('spotter') }, ready: { driver: true, spotter: true }, owners: { driver: driver[0], spotter: spotter[0] },
    movingAt: time(10), dockedAt: time(15), blockTime: '',
    signatures: { driver: sign(driver, { pbbId: '10001', pbbExpiry: '2099-12-31', pbbTerminal: 'TBIT' }), spotter: sign(spotter) }, completedAt: time(25), delivery: { status: 'delivered' } };
}

/** Fills an empty folder with one made-up account: its people, flights, two weeks of checklists and emergency contacts. */
export function seedReviewData({ data, account, now = new Date() }) {
  const pbb = new Database(path.join(data, 'pbb.db'));
  const employees = require('../migration-runtime/has/server/employeeDatabase').openEmployeeDatabase(pbb, { filename: path.join(data, 'EP.DB'), seed: [] });
  try {
    const db = employees.db, current = employees.get();
    const people = PEOPLE.map(([id, name, position, reportsTo = ''], index) => ({ id, name, position, reportsTo, ...SCOPE, loginId: id === 'review' ? account.email : '', email: '', phone: '',
      pbbId: String(10001 + index), pbbExpiry: '2099-12-31', pbbMscId: String(20001 + index), pbbMscExpiry: '2099-12-31', attach: true, detach: true, spotter: true }));
    db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify({ revision: (current.revision || 0) + 1, employees: people, updatedAt: now.toISOString(), updatedBy: 'review-data' }));
    db.exec('CREATE TABLE IF NOT EXISTS employee_account_groups(station TEXT NOT NULL,account TEXT NOT NULL,PRIMARY KEY(station,account))');
    db.prepare('DELETE FROM employee_account_groups').run();
    db.prepare('INSERT INTO employee_account_groups VALUES(?,?)').run(SCOPE.station, SCOPE.account);
    // The review login is linked to its person, and signs in with the password alone: Apple can't receive a code.
    db.exec('CREATE TABLE IF NOT EXISTS employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,provider TEXT NOT NULL,created_at TEXT NOT NULL)');
    db.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)').run(account.uid, 'review', 'password', now.toISOString());
    require('../migration-runtime/has/server/restrictedQaAccess').createRestrictedQaAccess({ employees }).save({ uid: account.uid, employeeId: 'review', email: account.email, passwordOnly: true, qaOnly: false }, 'review-data');
    // The page's built-in defaults are real people, so this process forgets them and shows saved samples.
    const { calls } = require('../migration-runtime/has/public/emergency-notification-model');
    for (const call of calls) { delete call.defaultName; delete call.defaultPhone; }
    const contacts = Object.fromEntries(calls.flatMap(call => [...(call.name ? [[call.name, 'Sample Contact ' + call.number]] : []), [call.phone, '555-010' + call.number]]));
    db.exec('CREATE TABLE IF NOT EXISTS has_reports(scope TEXT NOT NULL,kind TEXT NOT NULL,month TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(scope,kind,month))');
    db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run(require('../migration-runtime/has/server/hasDaSplit').storageKey(SCOPE), 'checklist-emergency', 'current', JSON.stringify({ revision: 1, values: contacts }));

    pbb.exec(`CREATE TABLE IF NOT EXISTS has_pbb_records(id TEXT PRIMARY KEY, station TEXT NOT NULL, account TEXT NOT NULL, date TEXT NOT NULL, flight TEXT NOT NULL, bridge TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB, UNIQUE(station,account,date,flight,bridge));
      CREATE TABLE IF NOT EXISTS has_pbb_schedule(singleton INTEGER PRIMARY KEY CHECK(singleton=1),data TEXT NOT NULL)`);
    const leg = (flightNo, standardTime, daylightTime) => ({ flightNo, days: EVERY_DAY, standardTime, daylightTime, aircraftType: 'B777' });
    pbb.prepare('INSERT INTO has_pbb_schedule VALUES(1,?)').run(JSON.stringify({ revision: 1, pairs: [{ id: 'sample', ...SCOPE, inbound: leg('XX12', '09:00', '10:00'), outbound: leg('XX11', '11:30', '12:30') }] }));
    const insert = pbb.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)');
    for (let days = 1; days <= 14; days++) for (const flight of FLIGHTS) {
      if (days === 4 && flight.movement === 'departure') continue; // one missed checklist, so the dashboard has something to show
      const row = record(flight, new Date(now.getTime() - days * 86400000), PEOPLE[4 + days % 4], PEOPLE[4 + (days + 1) % 4]);
      insert.run(row.id, row.station, row.account, row.date, flight.movement === 'arrival' ? flight.flightNo : flight.flightNo + '|' + flight.movement, row.bridge, JSON.stringify(row));
    }
  } finally { employees.close(); pbb.close(); }
}
