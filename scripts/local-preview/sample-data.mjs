// Made-up people, flights and checklists for the local preview.
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
const { emails } = createRequire(import.meta.url)('../../migration-runtime/has/server/serverOwners.js');
const lax = account => ({ station: 'LAX', account });
const person = (id, name, position, scope, extra = {}) => ({ id, name, nickname: '', position, ...scope, loginId: id + '@example.test', attach: true, detach: true, spotter: true, pbbId: 'P' + (1000 + name.length * 37), pbbExpiry: '2030-12-31', ...extra });
export const people = [
  // The server owner is recognised by email address.
  person('preview-owner', 'Olivia Owner', 'General Manager', lax('MU'), { loginId: [...emails][0] }),
  person('preview-manager', 'Ben Manager', 'Business Manager', lax('MU')),
  person('preview-supervisor', 'Sam Supervisor', 'Supervisor', lax('EK'), { additionalAccounts: [lax('OPS')] }),
  person('preview-ops', 'Dana Ops', 'Supervisor', lax('OPS')),
  person('preview-agent', 'Alex Agent', 'Agent', lax('MU')),
];
const crew = [person('preview-agent-2', 'Casey Agent', 'Agent', lax('MU')), person('preview-agent-3', 'Robin Agent', 'Agent', lax('EK')), person('preview-lead', 'Jamie Lead', 'Lead', lax('EK')), person('preview-ops-1', 'Morgan Ops', 'Agent', lax('OPS')), person('preview-ops-2', 'Taylor Ops', 'Agent', lax('OPS'))];
const daily = [1, 2, 3, 4, 5, 6, 7];
const leg = (flightNo, time) => ({ flightNo, days: daily, standardTime: time, daylightTime: time, aircraftType: '777-300' });
const pairs = [
  { id: 'sample-mu', ...lax('MU'), inbound: leg('MU583', '10:00'), outbound: leg('MU586', '12:30') },
  { id: 'sample-ek', ...lax('EK'), inbound: leg('EK215', '13:30'), outbound: leg('EK216', '16:15') },
  { id: 'sample-qf', ...lax('QF'), inbound: leg('QF11', '06:15'), outbound: leg('QF12', '22:30') },
];
export function seed({ Database, data }) {
  const employees = new Database(path.join(data, 'EP.DB')), pbb = new Database(path.join(data, 'pbb.db'));
  employees.exec('CREATE TABLE IF NOT EXISTS pbb_employees(singleton INTEGER PRIMARY KEY CHECK(singleton=1),data TEXT NOT NULL)');
  employees.prepare('INSERT OR IGNORE INTO pbb_employees VALUES(1,?)').run(JSON.stringify({ revision: 1, employees: [...people, ...crew] }));
  employees.close();
  pbb.exec(`CREATE TABLE IF NOT EXISTS has_pbb_schedule(singleton INTEGER PRIMARY KEY CHECK(singleton=1),data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS has_pbb_records(id TEXT PRIMARY KEY, station TEXT NOT NULL, account TEXT NOT NULL, date TEXT NOT NULL, flight TEXT NOT NULL, bridge TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB, UNIQUE(station,account,date,flight,bridge))`);
  pbb.prepare('INSERT OR IGNORE INTO has_pbb_schedule VALUES(1,?)').run(JSON.stringify({ revision: 1, pairs }));
  if (!pbb.prepare('SELECT 1 FROM has_pbb_records LIMIT 1').get()) for (let back = 1; back <= 20; back++) for (const pair of pairs) for (const type of ['arrival', 'departure']) {
    const flight = type === 'arrival' ? pair.inbound : pair.outbound, n = back * 7 + pairs.indexOf(pair) * 3 + (type === 'arrival' ? 0 : 1);
    if (n % 9 === 0) continue; // Some flights were missed.
    // The sample times are Pacific standard time.
    const date = new Date(Date.now() - 8 * 3600000 - back * 86400000).toISOString().slice(0, 10), at = new Date(Date.parse(date + 'T' + flight.standardTime + ':00Z') + 8 * 3600000 + (n % 7 === 0 ? 240 : 20) * 60000).toISOString();
    const signer = who => ({ employeeId: who.id, name: who.name, at }), team = pair.account === 'EK' ? [crew[1], crew[2]] : pair.account === 'QF' ? [crew[3], crew[4]] : [people[4], crew[0]], partial = n % 8 === 0;
    const signatures = partial ? { spotter: signer(team[0]) } : { spotter: signer(team[0]), driver: signer(team[1]) };
    const record = { id: crypto.randomUUID(), station: pair.station, account: pair.account, date, type, movement: type, flightNo: flight.flightNo, gate: '13' + (n % 6), bridge: 'L1', revision: 3, createdBy: team[0].id, createdAt: at, updatedAt: at, ...(partial ? {} : { completedAt: at }), owners: { spotter: team[0].id, driver: team[1].id }, answers: { spotter: {}, driver: {} }, evidence: {}, delivery: { status: 'ready' }, discordDelivery: { status: 'disabled' }, signatures };
    pbb.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(record.id, record.station, record.account, date, record.flightNo + '-' + type, record.bridge, JSON.stringify(record));
  }
  pbb.close();
}
