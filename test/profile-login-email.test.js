import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import {renderEmailCode,renderLoginEmailCode,renderLoginEmailNotice,createLoginEmailMailers} from '../server/email-code-mail.js';
const require=createRequire(import.meta.url);
const {createEmployeeStore}=require('../migration-runtime/has/server/employees');
const {createProfileStore}=require('../migration-runtime/has/server/employeeProfiles');
const {createProfileLoginEmail}=require('../migration-runtime/has/server/profileLoginEmail');
function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const base={station:'LAX',account:'SQ',attach:false,detach:false,spotter:false,position:'Agent'};
 const employees=createEmployeeStore(db,{importCatalog:false,seed:[
  {...base,id:'me',name:'Me',loginId:'old@example.com',username:'old@example.com',email:'old@example.com'},
  {...base,id:'other',name:'Other',loginId:'other@example.com',email:'other.home@example.com'},
  {...base,id:'owner',name:'Owner',loginId:'lake@mu.com',position:'General Manager'}]});
 const profiles=createProfileStore(employees);
 db.prepare("INSERT INTO employee_accounts VALUES('u1','me','password','now')").run();
 db.exec('CREATE TABLE account_login_exceptions(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,email TEXT NOT NULL)');
 db.prepare("INSERT INTO account_login_exceptions VALUES('u1','me','old@example.com')").run();
 const x={db,employees,time:1e12,remote:{uid:'u1',email:'old@example.com',emailVerified:true,providers:['password']},mail:[],notices:[],ended:[],failMail:false,failSet:false,duplicate:null};
 const directory={async get(){return {...x.remote};},async getByEmail(email){return email===x.remote.email?{...x.remote}:email===x.duplicate?{uid:'u9',email,providers:['password']}:null;},async setEmail(uid,email){if(x.failSet)throw Object.assign(Error('down'),{code:'auth/internal-error'});x.remote.email=email;x.remote.emailVerified=false;},async setEmailVerified(){x.remote.emailVerified=true;}};
 const service=createProfileLoginEmail({employees,profiles,directory,now:()=>x.time,endSessions:async uid=>{x.ended.push(uid);},sendCode:async(email,code)=>{if(x.failMail)throw Error('mail');x.mail.push({email,code});},sendNotice:async(...args)=>{x.notices.push(args);}});
 x.user={uid:'u1',email:'old@example.com',emailVerified:true,provider:'password'};
 x.start=email=>service.start(x.user,{email});x.verify=code=>service.verify(x.user,{code});
 x.row=()=>employees.get().employees.find(row=>row.id==='me');
 return x;
}
const wrong=code=>code==='000000'?'000001':'000000';
test('the code goes to the new address and changes login, record and exception, then ends every session',async t=>{
 const x=setup(t),sent=await x.start(' New@Example.com ');
 assert.equal(sent.sent,true);assert.equal(JSON.stringify(sent).includes(x.mail[0].code),false);
 assert.equal(x.mail[0].email,'new@example.com');assert.match(x.mail[0].code,/^\d{6}$/);
 assert.equal(x.remote.email,'old@example.com');assert.equal(x.row().loginId,'old@example.com');
 assert.deepEqual(await x.verify(x.mail[0].code),{changed:true,email:'new@example.com'});
 assert.equal(x.remote.email,'new@example.com');assert.equal(x.remote.emailVerified,true);
 assert.equal(x.row().loginId,'new@example.com');assert.equal(x.row().username,'new@example.com');assert.equal(x.row().email,'new@example.com');
 assert.equal(x.db.prepare('SELECT email FROM account_login_exceptions').get().email,'new@example.com');
 assert.deepEqual(x.ended,['u1']);assert.deepEqual(x.notices,[['old@example.com','new@example.com']]);
 assert.equal(x.db.prepare('SELECT new_email FROM employee_login_email_audit').get().new_email,'new@example.com');
});
test('wrong, expired and used codes change nothing',async t=>{
 const x=setup(t);await x.start('new@example.com');const {code}=x.mail[0];
 for(let i=0;i<4;i++)await assert.rejects(x.verify(wrong(code)),/Incorrect code/);
 await assert.rejects(x.verify(wrong(code)),/Too many incorrect codes/);
 await assert.rejects(x.verify(code),/expired/);
 x.time+=121000;await x.start('new@example.com');x.time+=600000;await assert.rejects(x.verify(x.mail[1].code),/expired/);
 assert.equal(x.remote.email,'old@example.com');assert.equal(x.row().loginId,'old@example.com');assert.deepEqual(x.ended,[]);
 await x.start('new@example.com');const results=await Promise.allSettled([x.verify(x.mail[2].code),x.verify(x.mail[2].code)]);
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
});
test('refuses unusable addresses and other people\'s addresses without sending mail',async t=>{
 const x=setup(t);x.duplicate='taken@example.com';
 for(const [email,expected] of [['nope',/valid email/],['old@example.com',/already your login/],['me@mu.com',/cannot be used/],['tamsun10@gmail.com',/cannot be used/],['other@example.com',/already used/],['other.home@example.com',/already used/],['taken@example.com',/already used/]])await assert.rejects(x.start(email),expected,email);
 assert.deepEqual(x.mail,[]);
});
test('owners, previews and sign-ins from other sites cannot use it',async t=>{
 const x=setup(t);
 for(const change of [{provider:'custom'},{previewEmployeeId:'me'},{uid:'unknown'}]){x.user={uid:'u1',email:'old@example.com',provider:'password',...change};await assert.rejects(x.start('new@example.com'),error=>error.status===403);}
 x.db.prepare("INSERT INTO employee_accounts VALUES('u3','owner','password','now')").run();
 x.user={uid:'u3',email:'lake.xia@hallmark-aviation.com',provider:'password'};await assert.rejects(x.start('new@example.com'),error=>error.status===403);
});
test('sending is limited, and a mail failure allows another try at once',async t=>{
 const x=setup(t);x.failMail=true;await assert.rejects(x.start('new@example.com'),error=>error.status===503);
 x.failMail=false;await x.start('new@example.com');await assert.rejects(x.start('new@example.com'),error=>error.status===429);
 for(let i=0;i<4;i++){x.time+=121000;await x.start('new@example.com');}
 x.time+=121000;await assert.rejects(x.start('new@example.com'),/an hour/);
});
test('a Firebase failure keeps the old login and the session',async t=>{
 const x=setup(t);await x.start('new@example.com');x.failSet=true;
 await assert.rejects(x.verify(x.mail[0].code),error=>error.status===502);
 assert.equal(x.remote.email,'old@example.com');assert.equal(x.row().loginId,'old@example.com');assert.deepEqual(x.ended,[]);assert.deepEqual(x.notices,[]);
 assert.equal(x.db.prepare('SELECT count(*) n FROM employee_login_email_pending').get().n,0);
});
test('the emails carry the code and the new address, and the sign-in code email is unchanged in form',async()=>{
 assert.match(renderEmailCode('123456').html,/SIGN-IN CODE<\/div>.*123456/);
 assert.match(renderLoginEmailCode('654321').html,/CONFIRMATION CODE<\/div>.*654321/);assert.match(renderLoginEmailCode('654321').text,/654321/);
 assert.match(renderLoginEmailNotice('new@example.com').html,/new@example\.com/);
 const raw=[],mail=createLoginEmailMailers({getClient:()=>({userId:'me',sender:'has@example.com',gmail:{users:{messages:{send:async request=>{raw.push(Buffer.from(request.requestBody.raw,'base64url').toString());return {data:{id:'1'}};}}}}})});
 await mail.sendCode('new@example.com','654321');assert.match(raw[0],/^To: new@example\.com\r$/m);assert.match(raw[0],/^Subject: 654321 is your HAS-Station code/m);
});
