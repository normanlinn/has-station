(() => {
 const $=id=>document.getElementById(id),esc=escapeHtml,view=$('has-view'),status=$('has-status');
 let context,record,contextRecords=[],role='spotter',draft={flightNo:'',gate:''},stage='gate',operation='arrival',bridge='',strokes=[],busy=false,controller,streamKey='',gateTimer,serverOffset=0,reconnectTimer,contextTimer,selectedScope=null,switchingAccount=false,towExpanded=false;
 const scopeKey=scope=>scope?JSON.stringify([scope.station,scope.account]):'';
 const scopedPath=(path,scope=selectedScope)=>path+(scope?(path.includes('?')?'&':'?')+new URLSearchParams(scope):'');
 const api=(path='',body,scope=selectedScope)=>apiJson('/has-pbb-api'+scopedPath(path,scope),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const businessAccount=scope=>!['HQ','HEADQUARTER','HEADQUARTERS'].some(value=>[scope.station,scope.account].some(part=>String(part||'').trim().toUpperCase()===value));
 const accountOptions=()=>(context.accounts?.length?context.accounts:[{station:context.employee.station,account:context.employee.account}]).filter(a=>businessAccount(a)&&!(a.station==='LAX'&&['CBS','OPS'].includes(a.account)));
 const defaultAccount=()=>accountOptions().find(a=>scopeKey(a)===scopeKey(context.employee))||accountOptions()[0];
 function accountButtons(){const options=accountOptions();if(context.stationSafety||context.allAccountAccess||options.length>3)return `<div class="has-account-switch has-account-dropdown"><select aria-label="Switch current account" data-account-select ${switchingAccount?'disabled':''}>${options.map(a=>`<option value="${esc(JSON.stringify(a))}" ${scopeKey(a)===scopeKey(context.employee)?'selected':''}>${esc(a.station+' / '+a.account)}</option>`).join('')}</select></div>`;const duplicate=options.some((a,i)=>options.some((b,j)=>i!==j&&a.account===b.account));return `<div class="has-account-switch" role="group" aria-label="Switch current account">${options.map(a=>`<button type="button" data-account-scope="${esc(JSON.stringify(a))}" aria-pressed="${a.station===context.employee.station&&a.account===context.employee.account}" ${switchingAccount?'disabled':''}>${esc(duplicate?a.station+' / '+a.account:a.account)}</button>`).join('')}</div>`;}
 async function loadAccount(scope){if(!scope){context=await api('/context',undefined,null);scope=defaultAccount();if(!scope)throw Error('No business account assigned. Ask an administrator to add an account.');}const [next,rows]=await Promise.all([api('/context',undefined,scope),api('/records',undefined,scope)]);controller?.abort();clearTimeout(reconnectTimer);clearTimeout(gateTimer);selectedScope={station:next.employee.station,account:next.employee.account};context=next;contextRecords=rows;record=null;strokes=[];draft={flightNo:'',gate:''};stage='gate';operation='arrival';towExpanded=context.employee.station==='LAX'&&context.employee.account==='FJ';bridge='';noReport=null;noDialog.close();acceptGateState(context);try{sessionStorage.setItem('has-pbb-account:'+context.employee.id,JSON.stringify(selectedScope));sessionStorage.setItem('has-pbb-last-account',JSON.stringify({uid:firebase.auth().currentUser?.uid||'',scope:selectedScope}));draft.flightNo=localStorage.getItem(savedFlightKey())||'';}catch{}if(!draft.flightNo&&context.gateLocks.length===1)draft.flightNo=context.gateLocks[0].flightNo;if(draft.flightNo&&!flightChoices().includes(draft.flightNo)&&!heldGate())draft.flightNo='';selectFlight(draft.flightNo);role=context.employee.driver?'driver':'spotter';const open=unfinishedMine().find(m=>Date.now()+serverOffset-Date.parse(m.record.updatedAt)<3*3600000);showContext();if(open)resume(open);else{render();connect();}}
 // Checklists this employee started (an answer or bridge movement) but has not signed, latest first. A recent one opens by itself at the step where it stopped.
 function unfinishedMine(){const me=context.employee.id;return contextRecords.flatMap(r=>['driver','spotter'].filter(x=>context.employee[x]&&!r.completedAt&&r.owners?.[x]===me&&!r.signatures?.[x]&&(Object.keys(r.answers?.[x]||{}).length||x==='driver'&&r.movingAt)).map(x=>({record:r,role:x}))).sort((a,b)=>Date.parse(b.record.updatedAt)-Date.parse(a.record.updatedAt));}
 function resume(item){role=item.role;bridge=item.record.bridge;strokes=[];selectFlight(item.record.flightNo);apply(item.record);connect(item.record.id);}
 function unfinishedBanner(){return unfinishedMine().map(({record:r,role:x})=>`<button type="button" class="jb-unfinished" data-resume="${esc(r.id)}" data-resume-role="${x}"><span><strong>Not finished: ${esc(r.flightNo)} · ${esc(r.bridge)}</strong><small>${esc(movementLabel[r.movement||r.type])} · ${x==='driver'?'Driver':'Spotter'} · signature missing</small></span><span class="jb-unfinished-go">Continue ${icon('next')}</span></button>`).join('');}
 const icons={
  arrival:'<path d="M4 20h16M4 9l3 6 12 2.5c1-1 .3-2.3-1-2.7L14 13.5 10 5l-2-.5 1 7-3-1-1-2z"/>',departure:'<path d="M4 20h16M4 12l3 3.5L20 10c.2-1.5-1-2.2-2.4-1.8L13.5 9.6 7.5 5l-1.9.7 3.6 5.3-2.8 1-1.5-1z"/>',
  driver:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.3"/><path d="M3.8 10.5l6 .9M20.2 10.5l-6 .9M12 14.3v6.2"/>',spotter:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',cross:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',next:'<path d="M5 12h14M13 6l6 6-6 6"/>',back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',reset:'<path d="M4.5 10a8 8 0 1 1 .6 5.5M4.5 4.5V10H10"/>',download:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'
 };
 function icon(name){return `<svg class="jb-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;}
 // Progress of the signed-in role, shown until its signature is saved. Signing also confirms the Spotter's Ready, so the Spotter has two steps.
 function roleSteps(){
  const departure=record.type==='departure',checked=atEnd('pre')&&complete('pre'),steps=role==='spotter'?[['Checks',checked],['Sign',false]]:[['Checks',checked||!!record.movingAt],['Move',!!record.movingAt&&!!record.dockedAt],[departure?'In box':'Docked',!!record.dockedAt&&complete('after')],['Sign',false]],current=steps.findIndex(([,done])=>!done),left=steps.length-current;
  return `<section class="jb-steps" aria-label="Checklist progress"><p><strong>Not finished</strong> · ${left} step${left===1?'':'s'} left</p><ol>${steps.map(([label,done],i)=>`<li class="${done?'is-done':i===current?'is-current':''}" ${i===current?'aria-current="step"':''}><i aria-hidden="true">${done?icon('check'):i+1}</i><span>${label}</span></li>`).join('')}</ol></section>`;
 }
 async function switchAccount(scope){if(busy||scopeKey(scope)===scopeKey(selectedScope))return;if(record&&strokes.length&&!confirm('Switch account and discard the unsigned signature?'))return;busy=true;switchingAccount=true;$('has-config-button').hidden=true;document.getElementById('schedule-dialog')?.close();render();try{await loadAccount(scope);}catch(error){status.textContent=error.message;}finally{busy=false;switchingAccount=false;showContext();render();}}
 const art=name=>'/assets/pbb/'+name;
 // Photos taken on the bridges we use. Add a file name here once a real photo replaces an illustration.
 const realPhotos=new Set(['control-console.jpg','safety-shoe.jpg']);
 // Real photos of other US airports, shown as labeled examples. Credits: assets/pbb/examples/CREDITS.md
 const commons='https://commons.wikimedia.org/wiki/File:',cc='https://creativecommons.org/';
 const examplePhotos={
  serviceable:['serviceable.jpg','US airport','MartinThoma','CC0',cc+'publicdomain/zero/1.0/','Washington-Dulles-Airport-Jet-Bridge-1.jpg','Jet bridge parked on the ramp'],
  'equipment-rollers':['equipment.jpg','LaGuardia Airport','Ibagli','Public domain','','LaGuardia_Jetway.JPG','Front of a jet bridge with its canopy open'],
  stand:['stand.jpg','Cincinnati (CVG)','FASTILY','CC BY-SA 4.0',cc+'licenses/by-sa/4.0/','CVG_International_Airport_22_2016-08-15.jpg','Empty aircraft stand beside a jet bridge'],
  stopped:['stopped.jpg','LAX','DreCube','CC BY-SA 3.0',cc+'licenses/by-sa/3.0/','Aviobrug_LAX.JPG','Aircraft parked at a gate'],
  path:['path.jpg','Long Island MacArthur Airport','Flcelloguy','CC BY-SA 3.0',cc+'licenses/by-sa/3.0/','MacArthur_Islip_Airport.jpg','Clear ramp in front of a jet bridge'],
  canopy:['canopy.jpg','Boston Logan Airport','4300streetcar','CC BY 4.0',cc+'licenses/by/4.0/','Jet_Bridge_at_Gate_E15_Boston_April_2025.jpg','Jet bridge canopy resting against an aircraft']
 };
 function examplePhoto(id){const photo=examplePhotos[id];if(!photo)return '';const [file,place,by,license,licenseUrl,source,alt]=photo;const link=(url,text)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;return `<figure class="jb-photo"><img src="${art('examples/'+file)}" alt="${esc(alt)}"><figcaption><span><strong>Example photo</strong> · ${esc(place)}. Your bridge may look different.</span><small>${link(commons+source,'Photo: '+by)} · ${licenseUrl?link(licenseUrl,license):esc(license)}</small></figcaption></figure>`;}
 const savedFlightKey=()=>`has-pbb-flight:${context.employee.station}:${context.employee.account}:${context.employee.id}`;
 const flightChoices=()=>[...new Set(context.flightSchedule?.length?context.flightSchedule.flatMap(pair=>[pair.inbound.flightNo,pair.outbound.flightNo]):context.defaultFlights||[])].sort();
 // Direction belongs to the option, not the stored flight number.
 const flightOptions=()=>{
  const options=new Map(),number=value=>String(value||'').replace(/\s*\([AD]\)\s*$/i,'').trim().toUpperCase();
  for(const pair of context.flightSchedule||[]){
   const same=!!number(pair.inbound?.flightNo)&&number(pair.inbound?.flightNo)===number(pair.outbound?.flightNo);
   for(const leg of ['inbound','outbound']){const flightNo=pair[leg]?.flightNo;if(flightNo)options.set(leg+':'+flightNo,{flightNo,leg,value:leg+':'+flightNo,label:flightNo+(same?(leg==='inbound'?'(A)':'(D)'):'')});}
  }
  if(!options.size)for(const flightNo of context.defaultFlights||[])for(const leg of ['inbound','outbound'])options.set(leg+':'+flightNo,{flightNo,leg,value:leg+':'+flightNo,label:flightNo+(leg==='inbound'?'(A)':'(D)')});
  return [...options.values()].sort((a,b)=>a.flightNo.localeCompare(b.flightNo)||a.leg.localeCompare(b.leg));
 };
 function selectFlightOption(value){if(!value){selectFlight('');return;}const chosen=flightOptions().find(option=>option.value===value);if(!chosen)return;if(movementLeg(operation)!==chosen.leg)operation=chosen.leg==='inbound'?'arrival':'departure';selectFlight(chosen.flightNo);}
 const movementLeg=movement=>movement==='tow-in'||movement==='departure'?'outbound':'inbound';
 const checklistType=movement=>movement==='tow-off'||movement==='departure'?'departure':'arrival';
 const movementLabel={arrival:'Arrival','tow-off':'Tow Off','tow-in':'Tow In',departure:'Departure'};
 const towAvailable=()=>context.flightSchedule?.some(pair=>(!draft.flightNo||pair.inbound.flightNo===draft.flightNo||pair.outbound.flightNo===draft.flightNo)&&!!(pair.inbound.flightNo||pair.outbound.flightNo));
 const movementOptions=()=>towExpanded&&towAvailable()?['arrival','tow-off','tow-in','departure']:['arrival','departure'];
 function toggleTow(){if(busy||!towAvailable())return;towExpanded=!towExpanded;if(!towExpanded&&operation.startsWith('tow-'))operation=operation==='tow-off'?'arrival':'departure';render();}
 function selectFlight(flightNo){
  draft.flightNo=flightNo.trim().toUpperCase();
  const pairs=context.flightSchedule||[],currentLeg=movementLeg(operation);
  if(!pairs.some(pair=>pair[currentLeg].flightNo===draft.flightNo)){
   if(pairs.some(pair=>pair.inbound.flightNo===draft.flightNo))operation='arrival';
   else if(pairs.some(pair=>pair.outbound.flightNo===draft.flightNo))operation='departure';
  }
  if(!towAvailable()){towExpanded=false;if(operation.startsWith('tow-'))operation=operation==='tow-off'?'arrival':'departure';}
  draft.gate=heldGate()?.gate||'';stage=heldGate()?'bridge':'gate';
 }
 function selectOperation(next){
  if(next===operation)return;
  const pairs=context.flightSchedule||[],target=movementLeg(next);
  const pair=pairs.find(pair=>pair.inbound.flightNo===draft.flightNo||pair.outbound.flightNo===draft.flightNo)||pairs.find(pair=>pair.towMovements)||pairs[0];
  operation=next;
  selectFlight(pair?.[target].flightNo||pairs[0]?.[target].flightNo||draft.flightNo);
 }
 const heldGate=()=>context.gateLocks?.find(g=>g.flightNo===draft.flightNo.trim().toUpperCase()&&Date.parse(g.expiresAt)>Date.now()+serverOffset);
 function acceptGateState(state){if(state.gateEpoch&&state.gateEpoch===context.gateEpoch&&state.gateRevision<context.gateRevision)return false;context.gateEpoch=state.gateEpoch;context.gateRevision=state.gateRevision;serverOffset=Date.parse(state.serverTime)-Date.now();context.gateLocks=state.gateLocks;context.serverTime=state.serverTime;scheduleGateExpiry();return true;}
 function receiveGates(state){const before=JSON.stringify(context.gateLocks),previous=heldGate(),previousFlight=draft.flightNo;if(!acceptGateState(state)||record||before===JSON.stringify(context.gateLocks))return;if(!draft.flightNo&&context.gateLocks.length===1&&flightChoices().includes(context.gateLocks[0].flightNo))selectFlight(context.gateLocks[0].flightNo);const locked=heldGate();if(locked)draft.gate=locked.gate;else if(previous)draft.gate='';if(previous?.gate!==locked?.gate||previousFlight!==draft.flightNo)render();}
 function scheduleGateExpiry(){clearTimeout(gateTimer);const locks=context.gateLocks||[];if(!locks.length)return;const delay=Math.min(...locks.map(g=>Date.parse(g.expiresAt)))-(Date.now()+serverOffset);gateTimer=setTimeout(()=>{const flight=draft.flightNo.trim().toUpperCase(),previous=context.gateLocks.find(g=>g.flightNo===flight);context.gateLocks=context.gateLocks.filter(g=>Date.parse(g.expiresAt)>Date.now()+serverOffset);if(previous&&!heldGate()){setGate('');stage='gate';if(!record)render();status.textContent='Gate number cleared after 8 hours. Confirm the gate again.';}scheduleGateExpiry();},Math.max(1,delay));}
 let saveFeedback='',saveError=false;
 const cursors=new Map();
 const getItems=phase=>HAS_PBB_ITEMS.filter(q=>HAS_PBB_ITEMS.applies(q,record)&&(q.type||'arrival')===(record?.type||'arrival')&&q.role===role&&q.phase===phase&&!q.hidden);
 const answerValue=q=>{const values=[q.id,...(q.linkedAnswers||[])].map(id=>record.answers[role][id]);return values.includes(false)?false:values.every(v=>v==='na')?'na':values.every(v=>v===true||v==='na')?true:undefined;};
 const answered=q=>{const v=answerValue(q);return v===true||v==='na';};
 const complete=phase=>getItems(phase).every(answered);
 // A reset clears one role only, so each role has its own run token.
 const runToken=r=>r.roleTokens?.[role]??(r.resetToken||'');
 const cursorKey=phase=>record.id+':'+runToken(record)+':'+role+':'+phase;
 function cursor(phase){const key=cursorKey(phase),items=getItems(phase);if(!cursors.has(key)){const next=items.findIndex(q=>answerValue(q)===undefined);cursors.set(key,next<0?items.length:next);}return cursors.get(key);}
 const atEnd=phase=>cursor(phase)>=getItems(phase).length;
 function apply(r){if(record&&r.id===record.id&&r.revision<record.revision)return;const me=context?.employee?.id;if(record&&record.id===r.id&&runToken(record)===runToken(r)&&me&&record.owners?.[role]===me&&r.owners?.[role]&&r.owners[role]!==me&&!r.signatures?.[role]){const taker=(r.takeovers||[]).filter(t=>t.role===role).pop();record=null;strokes=[];noReport=null;noDialog.close();render();status.textContent=(taker?.toName||'Another employee')+' took over the '+(role==='driver'?'Driver':'Spotter')+' role on this checklist. You have left it.';api('/records').then(list=>{if(!record){contextRecords=list;render();}}).catch(()=>{});connect();return;}if(record&&record.id===r.id&&runToken(record)!==runToken(r)){strokes=[];draft.gate=r.gate;status.textContent=r.resetBy?(role==='driver'?'Driver':'Spotter')+' checks were reset; restart the checks.':'Gate changed. Checklist cleared; restart the checks.';}record=r;operation=r.movement||r.type||'arrival';if(operation.startsWith('tow-'))towExpanded=true;render();}
 function feedback(message,error=false){saveFeedback=message;saveError=error;status.textContent=message;const inline=$('has-question-status');if(inline){inline.textContent=message;inline.hidden=!message;inline.classList.toggle('is-error',error);}}
 let noReport,reportPhoto='',photoBusy=false;
 const noDialog=$('has-no-dialog');
 function cancelReport(){if(busy)return;noReport=null;reportPhoto='';noDialog.close();}
 $('has-no-close').onclick=$('has-no-cancel').onclick=cancelReport;
 noDialog.oncancel=event=>{if(busy)event.preventDefault();else{noReport=null;reportPhoto='';}};
 function reportNo(itemId){if(busy)return;const q=HAS_PBB_ITEMS.find(q=>q.id===itemId);noReport={itemId,role,before:record,reportId:crypto.randomUUID()};reportPhoto='';$('has-no-form').reset();$('has-no-preview').hidden=true;$('has-no-question').textContent=q.text;$('has-no-status').textContent='Photo and explanation are required.';noDialog.showModal();}
 $('has-no-photo').onchange=async event=>{const file=event.target.files[0];reportPhoto='';$('has-no-preview').hidden=true;if(!file)return;photoBusy=true;$('has-no-submit').disabled=true;try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Choose a JPEG, PNG or WebP photo up to 12 MB.');const bitmap=await createImageBitmap(file);const ratio=Math.min(1,1280/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();reportPhoto=canvas.toDataURL('image/jpeg',.78);if(reportPhoto.length>1400000)throw Error('Photo is too large. Choose a smaller image.');$('has-no-preview').src=reportPhoto;$('has-no-preview').hidden=false;$('has-no-status').textContent='Photo ready. Add the reason below.';}catch(error){reportPhoto='';event.target.value='';$('has-no-status').textContent=error.message;}finally{photoBusy=false;$('has-no-submit').disabled=false;}};
 $('has-no-form').onsubmit=async event=>{event.preventDefault();if(busy||photoBusy||!noReport)return;const report=noReport,reason=$('has-no-reason').value.trim();if(!reportPhoto||!reason){$('has-no-status').textContent='Take a photo and explain why you selected NO.';return;}if(role!==report.role||!sameRun(record,report.before)||record.answers[role][report.itemId]!==report.before.answers[role][report.itemId]){$('has-no-status').textContent='Checklist changed. Close this report and check the latest question.';return;}$('has-no-submit').disabled=true;$('has-no-status').textContent='Saving photo and reason…';const saved=await update({action:'answer',itemId:report.itemId,value:false,evidence:{photo:reportPhoto,reason,reportId:report.reportId}});$('has-no-submit').disabled=false;if(saved){noReport=null;reportPhoto='';noDialog.close();}else $('has-no-status').textContent=saveFeedback;};
 function sameRun(r,before){return r?.id===before.id&&runToken(r)===runToken(before);}
 function savedSignature(body,before,latest){return body.action==='sign'&&sameRun(latest,before)&&latest.signatures?.[body.role]?.employeeId===context.employee.id;}
 function savedAnswer(body,before){const q=HAS_PBB_ITEMS.find(q=>q.id===body.itemId);return body.action==='answer'&&sameRun(record,before)&&(body.value!==false||record.evidence?.[body.role]?.[q.id]?.reportId===body.evidence?.reportId)&&[q.id,...(q.linkedAnswers||[])].every(id=>record.answers[body.role][id]===body.value);}
 // Brings the next step into view, and leaves the page where it is when that step can already be seen.
 function showStart(selector){const next=view.querySelector(selector);if(!next)return;const top=next.getBoundingClientRect().top;if(top<0||top>innerHeight*.45)next.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 async function update(body){
  if(busy)return;const before=record,requestRole=role;body={...body,role:requestRole};busy=true;feedback('Saving…');view.querySelectorAll('[data-answer],[data-step],#sign,#clear-signature').forEach(b=>b.disabled=true);
  let failure;
  try{
   let result;
   try{result=await api('/records/'+before.id,{...body,revision:before.revision});}
   catch(error){
    const latest=await api('/records/'+before.id);apply(latest);
    const q=HAS_PBB_ITEMS.find(q=>q.id===body.itemId),unchanged=q&&[q.id,...(q.linkedAnswers||[])].every(id=>latest.answers[requestRole][id]===before.answers[requestRole][id]);
    if(body.action==='answer'&&/Checklist changed/.test(error.message)&&sameRun(latest,before)&&unchanged&&!latest.signatures[requestRole]&&!latest.completedAt&&(requestRole==='spotter'||Boolean(latest.movingAt)===Boolean(before.movingAt)&&Boolean(latest.dockedAt)===Boolean(before.dockedAt)))result=await api('/records/'+before.id,{...body,revision:latest.revision});
    else if(savedAnswer(body,before)||savedSignature(body,before,latest))result=latest;else throw error;
   }
   apply(result);
   if(body.action==='answer'&&savedAnswer(body,before)&&role===requestRole){const q=HAS_PBB_ITEMS.find(q=>q.id===body.itemId);cursors.set(cursorKey(q.phase),getItems(q.phase).findIndex(item=>item.id===q.id)+1);}
   feedback(sameRun(record,before)?'Saved · Shared live':'Gate changed. Restart the checks.');
  }catch(error){failure=error;if(record)feedback(error.message,true);}
  finally{busy=false;if(!failure&&body.action==='answer')saveFeedback='';render();if(!failure)showStart(body.action==='ready'&&requestRole==='driver'?'.jb-moving':'.jb-question,.jb-sign,.jb-moving,.jb-move');}
  return !failure;
 }
 // Written guidance shown while the bridge moves.
 const movementReferences=[['Bridge floor height','Keep the bridge floor 2–2.5 in (51–64 mm) below the aircraft door sill.'],['Distance from the fuselage','Keep a gap between the bridge and the fuselage.']];
 const spotterReferences=[['L1 position','Stand between L1 and L2. Monitor whether L1 will come too close to L2.'],['L2 position','Stand in front of the engine to prevent the jet bridge from getting too close.'],['Bridge returned to box','The jet bridge wheel/base is fully inside the marked box area.']];
 function guide(){
  const references=record?.type==='departure'?spotterReferences:movementReferences;
  return `<ul class="jb-notes">${references.map(([title,text])=>`<li><strong>${title}</strong><span>${text}</span></li>`).join('')}</ul>`;
 }
 const opsArrivalLocked=()=>context?.employee?.account!=='EK'&&role==='spotter'&&operation==='arrival'&&context?.employee?.station==='LAX'&&context.flightSchedule?.some(pair=>pair.opsArrivalSpotter&&pair.inbound.flightNo===draft.flightNo.trim().toUpperCase());
 const bridgeDone=b=>contextRecords.some(r=>r.flightNo===draft.flightNo.trim().toUpperCase()&&r.bridge===b&&(r.movement||r.type||'arrival')===operation&&r.signatures?.[role]);
 const bridgeInProgress=b=>contextRecords.some(r=>r.flightNo===draft.flightNo.trim().toUpperCase()&&r.bridge===b&&(r.movement||r.type||'arrival')===operation&&!r.completedAt&&!r.signatures?.[role]&&!!r.owners?.[role]);
 function bridgeChoice(b){const ready=!!heldGate(),locked=opsArrivalLocked(),done=locked||bridgeDone(b),progress=!done&&bridgeInProgress(b),state=!ready?'Confirm the gate first':locked?'Done by LAX/OPS':done?'Signed':progress?'In progress':'Not started';return `<div class="jb-bridge ${!ready?'':done?'is-done':progress?'is-open':''}"><button type="button" class="jb-bridge-open" data-bridge="${b}" ${locked||!ready?'disabled':''} ${locked?'title="Completed by LAX/OPS"':''} aria-label="${b} · ${state}"><strong>${b}</strong><span>${done?icon(locked?'lock':'check'):''}${state}</span></button>${ready?`<button type="button" class="jb-bridge-reset" data-reset-bridge="${b}" ${locked?'disabled':''} aria-label="Reset ${movementLabel[operation]} ${b}">${icon('reset')}Reset</button>`:''}</div>`;}
 // A drawing of the bridge beside the aircraft. It moves while the bridge is moving; it does not show live positions.
 function bridgeScene(moving){return `<svg class="jb-scene ${record.type==='departure'?'is-leaving':'is-arriving'} ${moving?'is-moving':''}" viewBox="0 0 640 230" aria-hidden="true"><defs><linearGradient id="jb-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#dfe8f4"/><stop offset="1" stop-color="#b4c5dd"/></linearGradient><linearGradient id="jb-navy" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2a5496"/><stop offset="1" stop-color="#021b41"/></linearGradient><radialGradient id="jb-hull" cx=".36" cy=".28" r=".85"><stop stop-color="#fff"/><stop offset=".6" stop-color="#e6edf7"/><stop offset="1" stop-color="#a9bcd8"/></radialGradient></defs>
<path d="M-600 204h1840" stroke="#9fb3d0" stroke-width="2"/><ellipse cx="528" cy="205" rx="92" ry="6" fill="#021b41" opacity=".13"/>
<path d="M470 128 360 143v7l112-3zM586 128l190 24v8l-190-13z" fill="#c3d1e5"/><path d="M521 170h14v26h-14z" fill="#8ea4c4"/><circle cx="519" cy="196" r="9" fill="#26364f"/><circle cx="537" cy="196" r="9" fill="#26364f"/><circle cx="528" cy="108" r="66" fill="url(#jb-hull)"/><path d="M464 96c-3 12-2 28 3 40h8V92h-9z" fill="#fff" stroke="#8ea4c4" stroke-width="2"/><path d="M500 74h56l8 16h-72z" fill="#29446f"/><path d="M528 74v16" stroke="#dbe6f4" stroke-width="3"/>
<g class="jb-arm"><ellipse cx="288" cy="205" rx="34" ry="5" fill="#021b41" opacity=".14"/><path d="M279 138h18v54h-18z" fill="url(#jb-metal)"/><circle cx="276" cy="195" r="10" fill="#26364f"/><circle cx="300" cy="195" r="10" fill="#26364f"/><circle cx="276" cy="195" r="3.5" fill="#c3d1e5"/><circle cx="300" cy="195" r="3.5" fill="#c3d1e5"/><path d="M96 86h224v50H96z" fill="url(#jb-metal)"/><path d="M96 100h224v14H96z" fill="#5f83b8" opacity=".55"/><rect x="306" y="74" width="46" height="68" rx="7" fill="url(#jb-navy)"/><path d="M315 88h24v20h-24z" rx="3" fill="#b9d2f3"/><path d="M352 80l10 5v50l-10 5z" fill="#26364f"/></g>
<path d="M44 78h172v66H44z" fill="url(#jb-metal)"/><path d="M44 95h172v17H44z" fill="#5f83b8" opacity=".7"/><path d="M212 74h8v74h-8z" fill="#8ea4c4"/><path d="M-600 40H58v164h-658z" fill="url(#jb-navy)"/><path d="M10 58h36v12H10zM10 82h36v12H10zM10 106h36v12H10z" fill="#b9d2f3" opacity=".75"/></svg>`;}
 function finished(id,title,copy,actions){return `<section class="jb-card jb-finished" aria-labelledby="${id}"><span class="jb-seal">${icon('check')}</span><h2 id="${id}">${title}</h2><p>${copy}</p><div class="jb-actions">${actions}</div></section>`;}
 function driverComplete(){return finished('driver-complete-title','Driver signature saved','Waiting for the Spotter signature. The checklist submits by itself when both signatures are saved.',`<button id="back" class="jb-main" type="button">Back to bridges</button><button id="download-pdf" class="jb-quiet" type="button">${icon('download')}Download Spotter</button><p id="has-download-status" role="status"></p>`);}
 function spotterComplete(){return finished('spotter-complete-title','Spotter section complete','Your signature is saved. The Driver works separately and does not wait for you.','<button id="back" class="jb-main" type="button">Back to bridges</button>');}
 function spotterPosition(){return `<section class="jb-card jb-moving"><h2>Spotter position</h2><p>Observe detachment and keep the travel path clear until wheels are inside the stow box.</p>${bridgeScene(false)}${guide()}</section>`;}
 function movementExperience(){const departure=record.type==='departure';return `<section class="jb-card jb-moving" aria-label="Jet bridge moving"><h2>Bridge moving</h2><p>${departure?'Jet bridge is retracting to the stow box.':'Jet bridge is moving to the aircraft.'}</p>${bridgeScene(true)}${guide()}<div class="jb-dock"><button id="dock" type="button" ${busy?'disabled':''}><strong>${departure?'Bridge returned to box':'Docking complete'}</strong><small>${departure?'Confirm wheels are fully inside the marked box':'Continue to After docking'}</small></button><p id="has-movement-feedback" class="jb-feedback ${saveError?'is-error':''}" role="status" ${!saveError?'hidden':''}>${esc(saveFeedback)}</p></div></section>`;}
 // The flight, gate and role stay in sight on every step.
 function runSummary(){return `<dl class="jb-run"><div><dt>Flight</dt><dd>${esc(record.flightNo)}</dd></div><div><dt>Movement</dt><dd>${esc(movementLabel[record.movement||record.type])}</dd></div><div><dt>Gate</dt><dd>${esc(record.gate)}</dd></div><div><dt>Bridge</dt><dd>${esc(record.bridge)}</dd></div><div><dt>My role</dt><dd>${role==='driver'?'Driver':'Spotter'}</dd></div></dl>`;}
 function questions(phase,showPhoto=true,referenceHtml=''){
  const items=getItems(phase);if(atEnd(phase)&&!complete(phase))cursors.set(cursorKey(phase),items.findIndex(q=>!answered(q)));const index=cursor(phase),q=items[index];
  if(!q)return '';
  const value=answerValue(q),issue=record.evidence?.[role]?.[q.id],choices=q.na?[true,false,'na']:[true,false];
  const photo=referenceHtml||(showPhoto&&realPhotos.has(q.photo)?`<figure class="jb-photo"><img src="${art(q.photo)}" alt="${esc(q.text)}"></figure>`:showPhoto?examplePhoto(q.id):'');
  return `<div class="jb-question ${photo?'has-photo':''}" data-question="${q.id}"><div class="jb-ask"><p class="jb-count" aria-live="polite">Question ${index+1} of ${items.length}</p><div class="jb-dots" aria-hidden="true">${items.map((item,i)=>`<i class="${i===index?'is-current':answered(item)?'is-done':''}"></i>`).join('')}</div><p class="jb-statement" id="question-${q.id}">${esc(q.text)}</p>${issue?`<div class="jb-issue"><img src="${esc(issue.photo)}" alt="Saved problem photo"><div><strong>Reported problem</strong><p>${esc(issue.reason)}</p></div></div>`:''}</div>${photo}<div class="jb-reply"><div class="jb-answers ${q.na?'has-three':''}" role="group" aria-labelledby="question-${q.id}">${choices.map(choice=>`<button type="button" data-answer="${q.id}" data-value="${choice}" class="jb-answer is-${choice==='na'?'na':choice?'yes':'no'} ${value===choice?'is-chosen':''}" aria-pressed="${value===choice}" ${busy?'disabled':''}>${choice==='na'?'N/A':choice?icon('check')+'Yes':icon('cross')+'No'}</button>`).join('')}</div><p id="has-question-status" class="jb-feedback ${saveError?'is-error':''}" role="status" aria-live="polite" ${!saveFeedback?'hidden':''}>${esc(saveFeedback)}</p><div class="jb-nav"><button type="button" data-step="${phase}" data-index="${index-1}" ${index===0||busy?'disabled':''}>${icon('back')}Previous</button><button type="button" data-step="${phase}" data-index="${index+1}" ${value===undefined||busy?'disabled':''}>Next${icon('next')}</button></div></div></div>`;
 }
 function canDrive(){const e=context.employee;return !!e.driver&&(!draft.gate?pbbTerminalLicense.any(e,context.date):pbbTerminalLicense.valid(pbbTerminalLicense.forGate(e,draft.gate),context.date));}
 function licenseMarkup(){if(role!=='driver')return '';const e=context.employee,gate=record?.gate||draft.gate,selected=!!gate,licenses=selected?[pbbTerminalLicense.forGate(e,gate)]:pbbTerminalLicense.all(e).filter(c=>c.terminal!=='MSC'||c.id);let warning=false,invalid=false;const label=licenses.map(c=>{if(c.terminal===null){invalid=true;return 'Unrecognized LAX gate. Cannot drive PBB.';}if(c.training){invalid=invalid||!c.confirmed;return c.confirmed?esc(pbbTerminalLicense.TRAINING_LABEL):'Training completion not confirmed. Cannot drive PBB. Please contact your Business Manager or Supervisor.';}if(c.id&&!c.expiry)return `${c.terminal?c.terminal+' · ':''}PBB ID ${esc(c.id)} · Missing PBB validity date. Cannot drive PBB. Please contact your Business Manager or Supervisor to enter your PBB information.`;const state=pbbQualificationStatus(c.expiry,context.date),soon=pbbQualificationStatus(c.expiry,context.date,3);warning=warning||state==='warning';invalid=invalid||state==='expired';const badge=soon==='warning'?' <span class="pbb-expire-soon-badge"><span aria-hidden="true">!</span>Expire Soon</span>':'';return `${c.terminal?c.terminal+' · ':''}${c.id?`PBB ID ${c.id} · ${state==='expired'?'Expired':'Valid to'} ${esc(c.expiry)}${badge}${state==='expired'?' — PBB qualification expired. Cannot drive PBB.':''}`:'No PBB ID on file. Cannot drive PBB. Please contact your Business Manager or Supervisor to enter your PBB information.'}`;}).map(line=>`<span>${line}</span>`).join('');if(selected&&!pbbTerminalLicense.valid(licenses[0],context.date))invalid=true;return `<p id="has-license" class="jb-license ${invalid?'is-bad':warning?'is-soon':''}" role="status">${label}</p>`;}
 const driverNote=()=>canDrive()?'Moves the bridge':draft.gate&&context.employee.driver?'No valid PBB ID for this gate':'No valid PBB ID';
 function syncGateQualification(){const enabled=canDrive();if($('jb-driver-note'))$('jb-driver-note').textContent=driverNote();view.querySelectorAll('[data-role="driver"]').forEach(b=>b.disabled=!enabled);$('confirm-gate').disabled=!(role==='driver'?enabled:context.employee.spotter)||!/^[0-9A-Z]{1,20}$/.test(draft.gate);const license=$('has-license');if(license)license.outerHTML=licenseMarkup();}
 function setGate(value){draft.gate=value;}
 function gatePicker(lock,e){
  if(lock)setGate(lock.gate);
  return `<section class="jb-sign-board ${lock?'is-set':''}"><label for="has-gate-number">Gate</label><input id="has-gate-number" name="gate" type="text" inputmode="text" pattern="[0-9A-Za-z]{1,20}" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="– – –" value="${esc(draft.gate)}" ${lock?'readonly':''}>${lock?`<p>Set for everyone on ${esc(draft.flightNo)}</p><button id="clear-gate" type="button">Change gate</button>`:`<p>${draft.flightNo?'Type the gate for '+esc(draft.flightNo):'Choose a flight, then type the gate'}</p>`}<button id="confirm-gate" type="submit" ${lock?'hidden':''} ${!(role==='driver'?canDrive():e.spotter)||!/^[0-9A-Z]{1,20}$/.test(draft.gate)?'disabled':''}>Confirm gate</button></section>`;
 }
 function bindClearGate(){if($('clear-gate'))$('clear-gate').onclick=async()=>{if(busy)return;busy=true;try{acceptGateState(await api('/gate/clear',{flightNo:draft.flightNo}));setGate('');stage='gate';busy=false;render();status.textContent='Gate number cleared';}catch(e){status.textContent=e.message;}finally{busy=false;}};}
 function bindGateInput(){
  const input=$('has-gate-number'),fit=()=>input.style.setProperty('--gate-size',input.value.length>8?'26px':input.value.length>4?'44px':'');fit();input.readOnly=!!heldGate();input.oninput=()=>{if(heldGate())return;input.value=input.value.toUpperCase().replace(/[^0-9A-Z]/g,'').slice(0,20);setGate(input.value);fit();syncGateQualification();};
 }
 // A few flights are shown as buttons; a long schedule uses a list.
 function flightPicker(){
  const flights=flightOptions().filter(f=>f.leg===movementLeg(operation)),chosen=f=>draft.flightNo===f.flightNo;
  if(!flights.length)return '<p class="jb-empty">No flights are set up here. Contact your schedule administrator.</p>';
  if(flights.length>6)return `<select id="has-flight-number" name="flightNo" aria-label="Flight number" required><option value="">Select flight</option>${flights.map(f=>`<option value="${esc(f.value)}" ${chosen(f)?'selected':''}>${esc(f.label)}</option>`).join('')}</select>`;
  return `<div class="jb-flights" role="group" aria-label="Flight number">${flights.map(f=>`<button type="button" data-flight="${esc(f.value)}" aria-pressed="${chosen(f)}">${icon(movementLeg(operation)==='inbound'?'arrival':'departure')}${esc(f.flightNo)}</button>`).join('')}</div>`;
 }
 const driverConfirmations=new Map();
 const signatureKey=()=>record.id+':'+(record.resetToken||'');
 function signature(){
  const state=driverConfirmations.get(signatureKey())||{finalChecked:false,finalConfirmed:false};
  const finalGate=role==='driver'&&record.type==='departure';if(finalGate)driverConfirmations.set(signatureKey(),state);
  const confirm=finalGate?`<label class="jb-confirm"><input id="has-final-confirm" type="checkbox" ${state.finalChecked?'checked':''}><span>I have completed all required checks and verified that the jet bridge has been safely detached, stowed, and secured in accordance with local procedures.</span></label>`:'';
  return `<section class="jb-card jb-sign ${strokes.length?'is-drawn':''}"><div class="jb-sign-head"><h2>${finalGate?'Final departure confirmation & signature':(role==='driver'?'Driver':'Spotter')+' signature'}</h2><span class="jb-sign-badge">Not signed yet</span></div><p>${finalGate?esc(record.flightNo)+' · '+esc(record.date)+' · ':''}${esc(context.employee.name)}</p>${confirm}<div class="jb-paper"><canvas id="has-signature" width="900" height="255" aria-label="Handwritten signature"></canvas><span class="jb-paper-hint" aria-hidden="true">Sign here</span></div><div class="jb-sign-actions"><button id="clear-signature" class="jb-quiet" type="button">Clear</button><button id="sign" class="jb-main" type="button" ${finalGate&&!state.finalChecked?'disabled':''}>${role==='driver'?'Submit':'Sign and finish'}</button></div></section>`;
 }
 // The signed-in employee has started this role (first checks done) but has not signed it.
 const needsSignature=()=>!!record&&!record.completedAt&&!record.signatures?.[role]&&record.owners?.[role]===context.employee.id&&complete('pre');
 function drawSignature(){
  if($('has-final-confirm'))$('has-final-confirm').onchange=event=>{const state=driverConfirmations.get(signatureKey());state.finalChecked=state.finalConfirmed=event.target.checked;$('sign').disabled=!event.target.checked;};
  const canvas=$('has-signature');if(!canvas)return;const c=canvas.getContext('2d');const draw=()=>{canvas.closest('.jb-sign').classList.toggle('is-drawn',strokes.length>0);c.clearRect(0,0,canvas.width,canvas.height);c.strokeStyle='#173b62';c.lineWidth=2;for(const stroke of strokes){c.beginPath();stroke.forEach(([x,y],i)=>i?c.lineTo(x*canvas.width,y*canvas.height):c.moveTo(x*canvas.width,y*canvas.height));c.stroke();}};draw();let active;
  const point=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
  canvas.onpointerdown=e=>{if(busy||e.button!==0)return;canvas.setPointerCapture(e.pointerId);active=[point(e)];strokes.push(active);};canvas.onpointermove=e=>{if(!busy&&active){active.push(point(e));draw();}};canvas.onpointerup=canvas.onpointercancel=()=>{if(active?.length<2)strokes.pop();active=null;};
  $('clear-signature').onclick=()=>{strokes=[];draw();};$('sign').onclick=async()=>{if(busy)return;if(!strokes.length){view.querySelector('.jb-sign-badge').textContent='Please sign in the box first';view.querySelector('.jb-sign').scrollIntoView({block:'start',behavior:'smooth'});return;} if(role==='spotter'&&record.ready.spotter!==true&&!await update({action:'ready',value:true}))return; await update({action:'sign',...(role==='driver'?{finalConfirmed:driverConfirmations.get(signatureKey())?.finalConfirmed===true}:{}),strokes:strokes.map(stroke=>stroke.map(point=>[...point]))});};
 }
 function driverMovementCard(){
  // Driver and Spotter work independently: the Driver never waits for the Spotter.
  const spotterReady=record.ready.spotter===true||!!record.signatures?.spotter;
  const copy='Checks are done. Tap below when you start moving the bridge. Afterwards, come back here to '+(record.type==='departure'?'confirm it is in the box':'confirm docking')+' and sign.';
  return `<section class="jb-card jb-move"><h2>Next: move the bridge</h2><p>${copy}</p>${bridgeScene(false)}<button id="move" class="jb-main" type="button" ${busy?'disabled':''}>Start moving the bridge</button><p id="has-question-status" class="jb-feedback ${saveError?'is-error':''}" role="status" aria-live="polite" ${!saveFeedback?'hidden':''}>${esc(saveFeedback)}</p><p class="jb-small">Starting confirms Driver readiness. Spotter: ${spotterReady?'Ready':'in progress'} (works separately).</p></section>`;
 }
 function updateGateAvatar(profile=window.workspaceProfile?.profile){
  const badge=view.querySelector('.jb-avatar');
  if(!badge)return;
  badge.querySelector('img')?.remove();
  if(!profile?.avatar)return;
  const photo=document.createElement('img');
  photo.alt='';
  photo.onerror=()=>photo.remove();
  photo.src=profile.avatar;
  badge.append(photo);
 }
 window.addEventListener('workspace-profile',event=>updateGateAvatar(event.detail.profile));
 let shown={screen:'',step:''};
 function render(){
  const e=context.employee;let html='',backButton='';
  renderAccountHeader();
  if(!record){
   const lock=heldGate();if(lock){draft.gate=lock.gate;stage='bridge';}else if(stage==='bridge'){draft.gate='';stage='gate';}
   const moves=movementOptions(),initials=e.name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('');
   html=`<form id="gate-form" class="jb-setup"><section class="jb-card jb-plan"><div class="jb-head"><h2>Flight</h2><p>${esc(e.station)} / ${esc(e.account)} · ${esc(context.date)}</p></div><div class="jb-tabs ${moves.length===4?'has-four':''}" role="tablist" aria-label="Operation">${moves.map(move=>`<button type="button" id="${move}-tab" role="tab" aria-controls="has-bridges" aria-selected="${operation===move}" data-operation="${move}">${movementLabel[move]}</button>`).join('')}</div>${flightPicker()}${towAvailable()?`<button id="has-tow-toggle" class="jb-tow" type="button" aria-pressed="${towExpanded}" ${busy?'disabled':''}>${towExpanded?'Hide':'Show'} tow moves</button>`:''}<h2 class="jb-role-title">My role</h2><div class="jb-roles" role="group" aria-label="Select my role"><button type="button" data-role="spotter" aria-pressed="${role==='spotter'}" ${!e.spotter?'disabled':''}>${icon('spotter')}<span><strong>Spotter</strong><small>Keeps the area clear</small></span></button><button type="button" data-role="driver" aria-pressed="${role==='driver'}" ${!canDrive()?'disabled':''}>${icon('driver')}<span><strong>Driver</strong><small id="jb-driver-note">${driverNote()}</small></span></button></div><div class="jb-person"><span class="jb-avatar" aria-hidden="true">${esc(initials)}</span><div><strong>${esc(e.name)}</strong>${licenseMarkup()}</div></div></section>${gatePicker(lock,e)}</form>`;
   html+=`<section id="has-bridges" class="jb-card jb-bridges ${lock?'':'is-waiting'}"><div class="jb-head"><h2>Jet bridge</h2><p>${lock?'Choose the bridge you are working on':'Confirm the gate to choose a bridge'}</p></div><div class="jb-bridge-list">${['L1','L2','L3'].map(bridgeChoice).join('')}</div></section>`;

  }else{
   backButton=`<button id="back" class="jb-back" type="button">${icon('back')}Today's bridges</button>`;html=backButton+runSummary();
   if(record.completedAt){html=hasChecklistComplete(record);}
   else if(role==='spotter'&&record.signatures.spotter){html=spotterComplete();}
   else if(role==='driver'&&record.signatures.driver){html=driverComplete();}

   else if(!e[role])html+='<p class="jb-notice is-bad">You are not qualified for this role. Cannot drive PBB without a valid qualification.</p>';
   else if(record.owners[role]&&record.owners[role]!==e.id)html+='<p class="jb-notice">This role belongs to another employee. You can view shared progress.</p>';

   else if(!record.movingAt||role==='spotter'){
    if(!atEnd('pre')||!complete('pre'))html+=`<section class="jb-card jb-checks"><h2>Before moving</h2>${questions('pre')}</section>`;
    // Spotter: the signature comes first; signing also confirms Ready (see drawSignature).
    if(atEnd('pre')&&complete('pre')&&role==='spotter')html+=signature();
    if(atEnd('pre')&&role==='spotter'&&!(record.type==='departure'&&record.ready.spotter===true))html+=`<section class="jb-card jb-ready"><h2>Ready to go</h2><p>${complete('pre')?'All safety conditions have been confirmed.':'Sign above first. Then confirm that everything is ready.'}</p><button type="button" data-ready="true" class="jb-quiet" ${!complete('pre')||busy||record.ready.spotter===true?'disabled':''}>${record.ready.spotter===true?icon('check')+'Ready confirmed':'Confirm ready'}</button>${record.ready.spotter===true?'<button type="button" data-ready="false" class="jb-link">Not ready: withdraw</button>':''}<p id="has-question-status" class="jb-feedback ${saveError?'is-error':''}" role="status" ${!saveFeedback?'hidden':''}>${esc(saveFeedback)}</p></section>`;

    if(atEnd('pre')&&complete('pre')&&role==='spotter'&&record.type==='departure')html+=spotterPosition();
    if(atEnd('pre')&&role==='driver')html+=driverMovementCard();
   }
   else if(role==='driver'){
    if(!record.dockedAt)html+=movementExperience();
    else{if(!atEnd('after')||!complete('after'))html+=`<section class="jb-card jb-checks"><h2>${record.type==='departure'?'After retraction':'After docking'}</h2>${questions('after')}</section>`;if(atEnd('after')&&complete('after'))html+=signature();}
   }
  }
  if(record?.daTimeSync&&record.signatures?.driver)html+=`<p class="jb-notice ${record.daTimeSync.status==='failed'?'is-bad':''}" role="status">${esc(record.type==='departure'?'Push Back Time':'Block Time')}: ${esc(record.blockTime)} · DA ${record.type==='departure'?'ATD':'ATA'} ${record.daTimeSync.status==='saved'?'saved':record.daTimeSync.status==='failed'?'pending: '+record.daTimeSync.error+' (automatic retry)':'saving…'}</p>`;
  if(!record)html=unfinishedBanner()+html;
  else if(!record.completedAt&&!record.signatures[role]&&e[role]&&(!record.owners[role]||record.owners[role]===e.id))html=html.replace(backButton+runSummary(),head=>head+roleSteps());
  // Someone else's update must not interrupt typing the gate, and only what is new slides in.
  const typed=document.activeElement?.id==='has-gate-number'&&!record?document.activeElement.selectionStart:null,screen=record?[record.id,role,atEnd('pre')&&complete('pre'),!!record.movingAt,!!record.dockedAt,atEnd('after')&&complete('after'),!!record.signatures?.[role],!!record.completedAt].join():'setup',step=record?screen+cursor('pre')+'/'+cursor('after'):screen;
  view.classList.toggle('is-new-screen',screen.split(',')[0]!==shown.screen.split(',')[0]);view.classList.toggle('is-new-step',step!==shown.step);shown={screen,step};
  view.innerHTML=html;updateGateAvatar();if(typed!==null&&$('has-gate-number')&&!heldGate()){$('has-gate-number').focus({preventScroll:true});$('has-gate-number').setSelectionRange(typed,typed);}document.body.classList.toggle('has-is-moving',!!record?.movingAt&&!record.dockedAt);view.dataset.revision=record?.revision||'';view.dataset.gate=record?.gate||'';
  if(!record){
   view.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>{if(busy)return;const item=unfinishedMine().find(m=>m.record.id===b.dataset.resume&&m.role===b.dataset.resumeRole);if(item)resume(item);});
   const form=$('gate-form'),list=$('has-flight-number');bindGateInput();if(list)list.onchange=()=>{selectFlightOption(list.value);render();};view.querySelectorAll('[data-flight]').forEach(b=>b.onclick=()=>{selectFlightOption(b.dataset.flight);render();});

   view.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{role=b.dataset.role;strokes=[];render();});
   if($('has-tow-toggle'))$('has-tow-toggle').onclick=toggleTow;
   view.querySelectorAll('[data-operation]').forEach(b=>b.onclick=()=>{selectOperation(b.dataset.operation);render();});
   view.querySelectorAll('[data-reset-bridge]').forEach(b=>b.onclick=async()=>{
    if(opsArrivalLocked())return;
    if(busy)return;busy=true;b.disabled=true;
    try{const rows=await api('/records'),r=rows.find(r=>r.flightNo===draft.flightNo.trim().toUpperCase()&&r.bridge===b.dataset.resetBridge&&(r.movement||r.type||'arrival')===operation);
     if(!r){status.textContent=`${b.dataset.resetBridge} has no ${operation} checklist to reset.`;return;}
     if(!window.confirm(`Reset ${operation} ${r.flightNo} · Gate ${r.gate} · ${r.bridge}? This clears only the ${role==='driver'?'Driver':'Spotter'} checks and signature. The ${role==='driver'?'Spotter':'Driver'} part is kept.`))return;
     await api('/records/'+r.id+'/reset',{role,revision:r.revision});contextRecords=await api('/records');status.textContent=`${operation} ${r.bridge} ${role==='driver'?'Driver':'Spotter'} checks reset. Restart the checks.`;
    }catch(error){status.textContent=error.message;}finally{busy=false;render();}
   });
   bindClearGate();
   form.onsubmit=async ev=>{ev.preventDefault();if(busy||heldGate())return;draft={flightNo:draft.flightNo,gate:form.elements.gate.value};if(!draft.flightNo){status.textContent='Choose a flight first.';return;}if(!/^[0-9A-Z]{1,20}$/.test(draft.gate))return;busy=true;try{acceptGateState(await api('/gate',{...draft,role}));try{localStorage.setItem(savedFlightKey(),draft.flightNo);}catch{}stage='bridge';busy=false;render();status.textContent='Gate locked for this flight. Everyone who selects it sees this gate.';}catch(e){status.textContent=e.message;}finally{busy=false;}};
   view.querySelectorAll('[data-bridge]').forEach(b=>b.onclick=async()=>{if(busy||!heldGate()||opsArrivalLocked())return;busy=true;b.disabled=true;try{bridge=b.dataset.bridge;strokes=[];apply(await api('/records',{...draft,bridge,role,type:checklistType(operation),movement:operation}));busy=false;render();connect(record.id);scrollTo({top:0});status.textContent='Shared checklist opened';}catch(e){status.textContent=e.message;}finally{busy=false;b.disabled=false;}});

  }else{
   $('back').onclick=async()=>{if(busy)return;if(needsSignature()&&!confirm('You have not signed yet. This checklist is not complete until you sign. Leave without signing?'))return;try{contextRecords=await api('/records');record=null;strokes=[];render();connect();scrollTo({top:0});}catch(error){status.textContent=error.message;}};
   view.querySelectorAll('[data-answer]').forEach(el=>el.onclick=()=>{if(busy)return;if(el.dataset.value==='false'){reportNo(el.dataset.answer);return;}view.querySelectorAll('.jb-answer').forEach(b=>b.classList.toggle('is-chosen',b===el));update({action:'answer',itemId:el.dataset.answer,value:el.dataset.value==='na'?'na':true});});
   view.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>{if(busy)return;cursors.set(cursorKey(el.dataset.step),Number(el.dataset.index));render();});
   view.querySelectorAll('[data-ready]').forEach(el=>el.onclick=()=>update({action:'ready',value:el.dataset.ready==='true'}));
   if($('revoke-ready'))$('revoke-ready').onclick=()=>{strokes=[];update({action:'ready',value:false});};
   if($('move'))$('move').onclick=async()=>{if(busy)return;if(record.ready.driver!==true&&!await update({action:'ready',value:true}))return;await update({action:'move'});};if($('dock'))$('dock').onclick=async()=>{if(busy)return;if(record.type!=='departure'&&record.answers.driver.floor!==true&&!await update({action:'answer',itemId:'floor',value:true}))return;await update({action:'dock'});};
   if($('download-pdf'))$('download-pdf').onclick=async()=>{const button=$('download-pdf');button.disabled=true;try{const response=await fetch(resolveApiBase()+'/has-pbb-api'+scopedPath('/records/'+record.id+'/pdf'),{headers:await authHeaders(),cache:'no-store'});if(!response.ok){const error=await response.json();throw Error(error.error||'PDF is not ready. Try again shortly.');}const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');a.href=url;a.download=requestDownloadName(record.movement||record.type,record);a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){$('has-download-status').textContent=e.message;}finally{button.disabled=false;}};
   if($('retry'))$('retry').onclick=async()=>{try{apply(await api('/records/'+record.id+'/retry',{}));}catch(e){status.textContent=e.message;}};
   const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   drawSignature();
  }
 }
 async function connect(id=''){
  clearTimeout(reconnectTimer);controller?.abort();controller=new AbortController();const signal=controller.signal,requestedScope=scopeKey(selectedScope);streamKey=id;
  const streamController=new AbortController(),cancelStream=()=>streamController.abort();signal.addEventListener('abort',cancelStream,{once:true});let streamTimer;
  const watchStream=()=>{clearTimeout(streamTimer);streamTimer=setTimeout(cancelStream,35000);};watchStream();
  try{
   const response=await fetch(resolveApiBase()+'/has-pbb-api'+scopedPath('/stream'+(id?'?id='+encodeURIComponent(id):'')),{headers:await authHeaders(),signal:streamController.signal});if(!response.ok)throw Error('Shared connection unavailable');status.textContent='Live';
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
   while(true){const {value,done}=await reader.read();if(done)break;watchStream();if(signal.aborted||requestedScope!==scopeKey(selectedScope))return;buffer+=decoder.decode(value,{stream:true});let n;while((n=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,n);buffer=buffer.slice(n+2);const data=event.split('\n').find(s=>s.startsWith('data: '));if(data){const result=JSON.parse(data.slice(6));if(event.startsWith('event: expired')){if(record?.id===result.id){record=null;strokes=[];noReport=null;noDialog.close();contextRecords=contextRecords.filter(r=>r.id!==result.id);render();status.textContent='Incomplete checklist deleted after 2 hours. Start a new checklist.';connect();}}else if(event.startsWith('event: gates')){receiveGates(result);}else if(id){if(record?.id===id)apply(result);}else if(!record&&JSON.stringify(contextRecords)!==JSON.stringify(result)){contextRecords=result;render();}}}}
   throw Error('Live connection interrupted');
  }catch(e){if(signal.aborted)return;pollShared(id,signal,requestedScope);return;}finally{clearTimeout(streamTimer);signal.removeEventListener('abort',cancelStream);streamController.abort();}
 }
 async function pollShared(id,signal,requestedScope){
  try{
   const [latest,rows]=await Promise.all([api('/context'),api(id?'/records/'+id:'/records')]);
   if(signal.aborted||requestedScope!==scopeKey(selectedScope))return;
   receiveGates(latest);
   if(id){if(record?.id===id&&rows.revision>record.revision)apply(rows);}else if(!record&&JSON.stringify(contextRecords)!==JSON.stringify(rows)){contextRecords=rows;render();}
   status.textContent='Live';
  }catch(error){if(signal.aborted)return;if(id&&/HTTP 404/.test(error.message)){record=null;strokes=[];noReport=null;noDialog.close();render();connect();return;}status.textContent='Connection interrupted. Retrying…';}
  if(!signal.aborted)reconnectTimer=setTimeout(()=>pollShared(id,signal,requestedScope),3000);
 }
 const briefingDialog=document.createElement('dialog');briefingDialog.className='has-arrival-briefing';briefingDialog.innerHTML='<header><h2>Arrival Briefing · Flight</h2><button type="button" aria-label="Close Arrival Briefing">×</button></header><iframe title="Arrival Briefing Flight"></iframe>';document.body.append(briefingDialog);
 const closeBriefing=()=>{briefingDialog.close();briefingDialog.querySelector('iframe').removeAttribute('src');};briefingDialog.querySelector('button').onclick=closeBriefing;briefingDialog.addEventListener('cancel',event=>{event.preventDefault();closeBriefing();});
 $('has-briefing-button').onclick=()=>{if(context?.employee.station!=='LAX'||context.employee.account!=='MU')return;const flight=(record?.type==='arrival'?record.flightNo:operation==='arrival'?draft.flightNo:'')||'MU583';briefingDialog.querySelector('iframe').src='/briefing?embed=arrival-flight&flight='+encodeURIComponent(flight);briefingDialog.showModal();};
 function renderAccountHeader(){const header=$('has-current-account-header');header.hidden=false;header.innerHTML='<span class="sr-only">Current account</span>'+accountButtons();const select=header.querySelector('[data-account-select]');if(select)select.onchange=()=>switchAccount(JSON.parse(select.value));header.querySelectorAll('[data-account-scope]').forEach(button=>button.onclick=()=>switchAccount(JSON.parse(button.dataset.accountScope)));}
 function showContext(){window.dispatchEvent(new CustomEvent('has-pbb-scope',{detail:{...selectedScope}}));$('has-briefing-button').hidden=context.employee.station!=='LAX'||context.employee.account!=='MU';Object.assign($('has-config-button').dataset,selectedScope);$('has-dashboard-link').hidden=!context.dashboard;if(context.stationSafety)$('has-dashboard-link').href='/has-pbb-dashboard.html?'+new URLSearchParams(selectedScope);$('has-config-button').dataset.daysOnly=context.canConfigure?'':'1';$('has-config-button').hidden=!context.canConfigure&&!context.canModifyFlights;}
 window.addEventListener('has-pbb-schedule-updated',()=>refreshContext());
 async function refreshContext(){if(busy)return;const requestedScope=scopeKey(selectedScope);try{const latest=await api('/context');if(requestedScope!==scopeKey(selectedScope))return;if(latest.employee.station!==context.employee.station||latest.employee.account!==context.employee.account||latest.date!==context.date){location.reload();return;}const prior={...context,serverTime:''},next={...latest,serverTime:''};if(!acceptGateState(latest))return;if(JSON.stringify(next)!==JSON.stringify(prior)){context=latest;if(!record&&draft.flightNo&&!flightChoices().includes(draft.flightNo)&&!heldGate())draft.flightNo='';if(!heldGate()){setGate('');stage='gate';}showContext();render();}}catch(e){if(requestedScope!==scopeKey(selectedScope))return;if(/HTTP (401|403)/.test(e.message)){controller?.abort();try{await loadAccount(null);}catch(fallback){status.textContent=fallback.message;}return;}status.textContent='Unable to refresh. Check your connection; retrying automatically…';}}
 new MutationObserver(()=>{status.dataset.state=status.textContent==='Live'||/^Saved/.test(status.textContent)?'live':/interrupted|Unable|HTTP|not |retry/i.test(status.textContent)?'bad':'';}).observe(status,{childList:true,characterData:true,subtree:true});
 requireServiceLogin(async user=>{try{let last=null;try{last=JSON.parse(sessionStorage.getItem('has-pbb-last-account'));}catch{}if(last?.scope&&last.uid===user?.uid){try{await loadAccount(last.scope);contextTimer=setInterval(refreshContext,30000);return;}catch{}}context=await api('/context',undefined,null);let scope=defaultAccount();if(!scope)throw Error('No business account assigned. Ask an administrator to add an account.');try{const saved=JSON.parse(sessionStorage.getItem('has-pbb-account:'+context.employee.id));if(accountOptions().some(a=>scopeKey(a)===scopeKey(saved)))scope=saved;}catch{}await loadAccount(scope);contextTimer=setInterval(refreshContext,30000);}catch(e){status.textContent=e instanceof TypeError?'Unable to load HAS. Check your connection and retry.':e.message;const retry=document.createElement('button');retry.type='button';retry.textContent='Retry connection';retry.onclick=()=>location.reload();view.replaceChildren(retry);}});
 window.addEventListener('pagehide',()=>{controller?.abort();clearTimeout(reconnectTimer);clearTimeout(gateTimer);clearInterval(contextTimer);});
})();
