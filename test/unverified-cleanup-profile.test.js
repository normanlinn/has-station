import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {createLoginRemover} from '../server/unverified-cleanup.js';

function fixture(change=()=>{}){
 const db=new Database(':memory:');
 db.exec("CREATE TABLE pbb_employees(singleton INTEGER PRIMARY KEY,data TEXT);CREATE TABLE employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT);CREATE TABLE employee_reporting(employee_id TEXT PRIMARY KEY,manager_id TEXT);CREATE TABLE employee_account_creation(uid TEXT,email TEXT,intent TEXT,status TEXT,lease_until INTEGER,lease_token TEXT,updated_at TEXT)");
 const target={id:'target',name:'Never Verified',email:'new@example.test',loginId:'new@example.test',username:'new@example.test'};
 change(target,db);
 db.prepare('INSERT INTO pbb_employees VALUES(1,?)').run(JSON.stringify({revision:1,employees:[{id:'boss',name:'Boss'},target,{id:'child',name:'Child',reportsTo:'target'}]}));
 db.exec("INSERT INTO employee_accounts VALUES('uid','target');INSERT INTO employee_reporting VALUES('target','boss'),('child','target');INSERT INTO employee_account_creation VALUES('uid','new@example.test','{}','complete',0,'','')");
 const cleaned=[],remove=createLoginRemover({db,directory:{remove:async()=>{},get:async()=>null},deleteLoginCredentials:async uid=>cleaned.push(uid)});
 return {db,cleaned,remove:()=>remove('uid','new@example.test'),people:()=>JSON.parse(db.prepare('SELECT data FROM pbb_employees').get().data).employees};
}

test('removing a never verified login also deletes the employee profile',async()=>{
 const f=fixture();await f.remove();
 assert.deepEqual(f.people().map(p=>p.id),['boss','child']);
 assert.equal(f.people()[1].reportsTo,'boss');
 assert.equal(f.db.prepare("SELECT manager_id FROM employee_reporting WHERE employee_id='child'").get().manager_id,'boss');
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM employee_accounts').get().n,0);
 assert.deepEqual(f.cleaned,['uid']);
});
for(const [name,change] of [
 ['has another login',(p,db)=>db.exec("INSERT INTO employee_accounts VALUES('other','target')")],
 ['is disabled',p=>{p.accountDisabled=true;}],
 ['has another login email',p=>{p.username='other@example.test';}]
])test('the profile stays when the person '+name,async()=>{
 const f=fixture(change);await f.remove();
 const person=f.people().find(p=>p.id==='target');
 assert.equal(person.loginId,'');
 assert.equal(f.db.prepare("SELECT status FROM employee_account_creation").get().status,'unverified_removed');
});
