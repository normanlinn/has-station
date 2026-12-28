import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {fixture}=createRequire(import.meta.url)('./personal-access-fixture.cjs');
const OPS={station:'LAX',account:'OPS'},EK={station:'LAX',account:'EK'};
const rule=(scope,effect)=>({...scope,feature:'pbb.dashboard',effect});

async function setup(t){
 const f=await fixture();t.after(()=>f.close());
 f.data.accounts.push(OPS,EK);
 f.data.employees.push(
  {id:'main',name:'Main Ops',position:'Supervisor',...OPS,loginId:'main@example.test'},
  {id:'second',name:'Second Ops',position:'Supervisor',...EK,additionalAccounts:[OPS],loginId:'second@example.test'});
 const status=async(as,scope,path='/dashboard')=>(await f.call('/has-pbb-api'+path,{as,scope})).status;
 return {f,status};
}

test('LAX/OPS supervisors open the dashboard, also with other personal settings saved',async t=>{
 const {f,status}=await setup(t);
 assert.equal(await status('main',OPS),200);assert.equal(await status('second',OPS),200);
 f.save('main',[],[OPS]);f.save('second',[],[EK,OPS]);
 assert.equal(await status('main',OPS),200);assert.equal(await status('second',OPS),200);
});

test('an explicit deny closes the dashboard and the PDFs for LAX/OPS supervisors',async t=>{
 const {f,status}=await setup(t);
 f.save('main',[rule(OPS,'deny')],[OPS]);f.save('second',[rule(OPS,'deny'),rule(EK,'deny')],[EK,OPS]);
 f.db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run('r1','LAX','EK','2026-11-11','EK215','L1',JSON.stringify({id:'r1',...EK,date:'2026-11-11',flightNo:'EK215',type:'arrival',movement:'arrival',bridge:'L1',completedAt:'2026-11-11T20:00:00Z',signatures:{driver:{employeeId:'main',name:'Main Ops',at:'2026-11-11T20:00:00Z'}},owners:{},answers:{},evidence:{},delivery:{status:'ready'}}));
 for(const as of ['main','second']){
  assert.equal(await status(as,OPS),403,as);
  assert.equal(await status(as,OPS,'/dashboard/records/r1/pdf'),403,as+' PDF');
  assert.deepEqual(await(await f.call('/has-pbb-api/dashboard/access',{as,scope:OPS})).json(),{canAccess:false},as);
 }
});
