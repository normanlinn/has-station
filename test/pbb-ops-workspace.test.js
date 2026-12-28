import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{fixture}=require('./personal-access-fixture.cjs');
const OPS={station:'LAX',account:'OPS'};

test('LAX/OPS chosen as the workspace opens Jet Bridge on an airline instead of being refused',async()=>{
 const f=await fixture();
 try{
  f.data.accounts.push(OPS);
  f.data.employees.push({id:'ops',name:'Ops Agent',position:'Agent',...OPS,loginId:'ops@example.test'});
  const ask=async(id,scope,{path='/context',body}={})=>{const r=await fetch(f.origin+'/has-pbb-api'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json',...(scope?{'X-Workspace-Account':JSON.stringify(scope)}:{})},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const plain=await ask('ops'),chosen=await ask('ops',OPS);
  assert.equal(chosen.status,200,chosen.body.error);
  assert.deepEqual([chosen.body.employee.station,chosen.body.employee.account],[plain.body.employee.station,plain.body.employee.account]);
  assert.deepEqual(chosen.body.accounts.map(a=>a.account),['MU','QF']);
  assert.equal((await ask('ops',OPS,{path:'/context?station=LAX&account=QF'})).body.employee.account,'QF');
  // A report still needs its airline, and other people are still refused.
  const report=await ask('ops',OPS,{path:'/records',body:{role:'driver',flightNo:'MU1',movement:'arrival',gate:'1',bridge:'L1'}});
  assert.equal(report.status,400);assert.match(report.body.error,/Select the account receiving/);
  for(const scope of [OPS,{station:'JFK',account:'LH'}])assert.equal((await ask('agent',scope)).status,403);
  assert.equal((await ask('ops',{station:'SFO',account:'CZ'})).status,403);
 }finally{await f.close?.();}
});

test('a station without an account as the workspace opens Jet Bridge and reports for station-only people',async()=>{
 const f=await fixture();
 try{
  const LAX={station:'LAX',account:''};
  f.data.employees.push(
   {id:'safety',name:'Safety Example',position:'Safety Advocate',...LAX,stationOnly:true,loginId:'safety@example.test'},
   {id:'gm',name:'Manager Example',position:'General Manager',...LAX,stationOnly:true,loginId:'gm@example.test'});
  const ask=async(id,scope,path,body)=>{const r=await fetch(f.origin+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json',...(scope?{'X-Workspace-Account':JSON.stringify(scope)}:{})},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  for(const id of ['safety','gm']){
   const chosen=await ask(id,LAX,'/has-pbb-api/context');
   assert.equal(chosen.status,200,id+': '+chosen.body.error);
   assert.deepEqual(chosen.body.accounts.map(a=>a.station+'/'+a.account),['LAX/MU','LAX/QF']);
   const without=await ask(id,null,'/has-report-api/context'),report=await ask(id,LAX,'/has-report-api/context');
   assert.equal(report.status,without.status,id+' reports');
   const body={role:'driver',flightNo:'MU1',movement:'arrival',gate:'1',bridge:'L1'};
   assert.equal((await ask(id,LAX,'/has-pbb-api/records',body)).status,400);
   assert.equal((await ask(id,{station:'SFO',account:'CZ'},'/has-pbb-api/context')).status,403);
  }
  for(const bad of [{station:'',account:''},{station:'LAX'},{account:'MU'}])assert.equal((await ask('safety',bad,'/has-pbb-api/context')).status,400);
 }finally{await f.close();}
});

test('own accounts without Jet Bridge flights open the usual airline, and saving still needs one',async()=>{
 const f=await fixture();
 try{
  f.data.accounts.push(OPS,{station:'LAX',account:'CBS'});
  const LH={station:'JFK',account:'LH'},CBS={station:'LAX',account:'CBS'};
  f.data.employees.push(
   {id:'ops-cbs',name:'A',position:'Supervisor',...OPS,additionalAccounts:[CBS,LH],loginId:'a@example.test'},
   {id:'lh-ops',name:'B',position:'Agent',...LH,additionalAccounts:[OPS],loginId:'b@example.test'},
   {id:'mu-ops',name:'C',position:'Agent',station:'LAX',account:'MU',additionalAccounts:[OPS],loginId:'c@example.test'});
  const ask=async(id,scope,body)=>{const r=await fetch(f.origin+'/has-pbb-api/'+(body?'records':'context'),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json','X-Workspace-Account':JSON.stringify(scope)},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const body={role:'driver',flightNo:'MU1',movement:'arrival',gate:'1',bridge:'L1'};
  for(const [id,scope,opens] of [['ops-cbs',OPS,'LAX/MU'],['ops-cbs',CBS,'LAX/MU'],['ops-cbs',LH,'LAX/MU'],['lh-ops',OPS,'JFK/LH'],['mu-ops',OPS,'LAX/OPS']]){
   const reply=await ask(id,scope);assert.equal(reply.status,200,id+': '+reply.body.error);
   assert.equal(reply.body.employee.station+'/'+reply.body.employee.account,opens);
   assert.ok(reply.body.accounts.some(a=>a.account!=='OPS'));
   assert.equal((await ask(id,scope,body)).status,400);
  }
  assert.equal((await ask('lh-ops',{station:'LAX',account:'QF'})).status,403);
 }finally{await f.close();}
});

test('a station-only manager can start and open a checklist, not just the page',async()=>{
 const f=await fixture();
 try{
  f.data.employees.push({id:'gm',name:'Manager Example',position:'General Manager',station:'LAX',account:'',stationOnly:true,pbbId:'P1',pbbExpiry:'2027-12-31',loginId:'gm@example.test'});
  const ask=async(path,body)=>{const r=await fetch(f.origin+'/has-pbb-api'+path+'?station=LAX&account=QF',{method:body?'POST':'GET',headers:{Authorization:'Bearer gm','Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const made=await ask('/records',{role:'spotter',flightNo:'QF12',movement:'arrival',gate:'131',bridge:'L1'});
  assert.equal(made.status,201,made.body.error);assert.equal(made.body.account,'QF');
  assert.equal((await ask('/records/'+made.body.id)).status,200);
 }finally{await f.close();}
});
