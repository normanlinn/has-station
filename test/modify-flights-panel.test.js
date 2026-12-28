import fs from 'node:fs';import vm from 'node:vm';import {parseHTML} from 'linkedom';import test from 'node:test';import assert from 'node:assert/strict';
const read=name=>fs.readFileSync(new URL('../migration-runtime/has/public/'+name,import.meta.url),'utf8'),date='2026-12-27';
function setup(){
 const {window,document}=parseHTML('<div id="host"></div>'),posts=[],fail=new Set(),changes=[];
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const apiJson=async(path,options)=>{const body=JSON.parse(options.body);posts.push([path.split('/').pop(),body]);if(fail.has(body.flightNo))throw new Error('HTTP 409: Server says no');return {...body,by:'Test',removed:!!body.remove};};
 const context={window,document,escapeHtml,apiJson,CSS:{escape:String},localStorage:{setItem(){}}};
 for(const name of ['pbb-day-flights.js','pbb-day-panel.js'])vm.runInNewContext(read(name),context);
 const host=document.getElementById('host'),panel=window.pbbDayPanel.create(host,{icons:{arrival:'a.png',departure:'d.png'},onChange:data=>changes.push(data)});
 const flight=(type,flightNo)=>({type,flightNo,time:'10:00',aircraftType:'B777-300ER',days:[7]});
 panel.show({station:'LAX',account:'MU',accountFlights:[flight('arrival','MU583'),flight('departure','MU586')],aircraftTypes:['A350-900'],canMarkFlights:true},date);
 return {host,panel,posts,fail,changes,click:selector=>host.querySelector(selector).dispatchEvent(new window.Event('click',{bubbles:true})),settle:()=>new Promise(resolve=>setTimeout(resolve,5))};
}
test('Modify Flights sends nothing before Save changes, then one request per change',async()=>{
 const {host,panel,posts,changes,click,settle}=setup();
 click('[data-act=off][data-key="arrival|MU583"]');click('[data-reason=cancelled]');
 assert.equal(posts.length,0);assert.equal(panel.dirty(),true);assert.match(host.textContent,/Arrivals \(0\)/);
 click('[data-act=save]');await settle();
 assert.deepEqual(posts,[['flight-off',{station:'LAX',account:'MU',date,type:'arrival',flightNo:'MU583',reason:'cancelled'}]]);
 assert.equal(panel.dirty(),false);assert.equal(changes.at(-1).offFlights.length,1);
});
test('A change taken back before saving leaves nothing to save',()=>{
 const {panel,click}=setup();click('[data-act=off]');click('[data-reason=none]');click('[data-act=operate]');assert.equal(panel.dirty(),false);
});
test('After an error only the change that failed stays open',async()=>{
 const {host,panel,posts,fail,click,settle}=setup();fail.add('MU586');
 for(const key of ['arrival|MU583','departure|MU586']){click(`[data-act=off][data-key="${key}"]`);click('[data-reason=direct]');}
 click('[data-act=save]');await settle();assert.equal(host.querySelector('.flight-day-error').textContent,'Server says no');assert.equal(panel.dirty(),true);
 fail.clear();posts.length=0;click('[data-act=save]');await settle();
 assert.deepEqual(posts.map(([,body])=>body.flightNo),['MU586']);assert.equal(panel.dirty(),false);
});
