// Flights of the selected day on the Modify Flights page in Jet Bridge Config. Changes are collected and sent with Save changes.
// Same data and requests as the box in pbb-day-flights.js, which QA and the PBB dashboard use.
window.pbbDayPanel=(()=>{
 const esc=value=>escapeHtml(value),{flightsOn,offMark,aircraftMark,usualAircraft,REASONS}=window.pbbDayFlights,TYPES=['arrival','departure'],NAMES={arrival:'Arrival',departure:'Departure'};
 const keyOf=f=>f.type+'|'+f.flightNo,same=(a,b)=>a.type===b.type&&a.flightNo===b.flightNo,clean=value=>value.trim().replace(/\s+/g,' ').toUpperCase();
 const svg=body=>`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
 const ICONS={calendar:svg('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4m8-4v4M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>'),swap:svg('<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>'),off:svg('<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>'),back:svg('<path d="M4 5v5h5M4.6 10A8 8 0 1 1 4 13"/>'),plus:svg('<path d="M12 5v14M5 12h14"/>'),check:svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>')};
 // host: the panel element. icons: picture of each direction. onChange(data) after a save.
 function create(host,{icons,onChange}){
  // edits: key -> {off: reason or null, aircraft: name, remove: true}, only what differs from the saved day. news: flights to add.
  let d=null,date='',edits={},news=[],open=null,typing='',adding=null,busy=false,error='',saved=false;
  const isDirty=()=>!!news.length||Object.keys(edits).length>0||!!(adding&&adding.flightNo);
  const clear=()=>{edits={};news=[];open=null;typing='';adding=null;error='';saved=false;};
  const edit=(f,change)=>{const next={...edits[keyOf(f)],...change};for(const k of Object.keys(next))if(next[k]===undefined)delete next[k];if(Object.keys(next).length)edits[keyOf(f)]=next;else delete edits[keyOf(f)];saved=false;error='';};
  const savedAircraft=f=>aircraftMark(d,date,f)?.aircraftType||usualAircraft(d,f);
  const rowsOf=type=>[...flightsOn(d,date,type).map(f=>{const change=edits[keyOf(f)]||{},mark=offMark(d,date,f);
    return {...f,change,off:'off' in change?change.off:mark?.reason||null,by:mark?.by,aircraft:change.aircraft??savedAircraft(f)};}),
   ...news.filter(f=>f.type===type).map(f=>({...f,fresh:true,change:{},off:null,aircraft:f.aircraftType}))];
  const others=type=>(d.accountFlights||[]).filter(f=>f.type===type&&!rowsOf(type).some(x=>x.flightNo===f.flightNo));
  const commonAircraft=type=>{const count={};for(const f of d.accountFlights||[])if(f.type===type&&f.aircraftType)count[f.aircraftType]=(count[f.aircraftType]||0)+1;return Object.keys(count).sort((a,b)=>count[b]-count[a])[0]||'';};
  // A list with the account's own types first. Other… turns it into a text field.
  const aircraftField=(id,value,attrs)=>{if(typing===id)return `<input ${attrs} data-focus="air-${esc(id)}" maxlength="40" autocomplete="off" autocapitalize="characters" placeholder="B777-300ER">`;
   const own=[...new Set([value,...(d.accountFlights||[]).map(f=>f.aircraftType)].filter(Boolean))],rest=(d.aircraftTypes||[]).filter(name=>!own.includes(name)),option=name=>`<option ${name===value?'selected':''}>${esc(name)}</option>`;
   return `<select ${attrs} data-focus="air-${esc(id)}">${value?'':'<option value="" selected>Not set</option>'}${own.map(option).join('')}${rest.length?`<optgroup label="Other types">${rest.map(option).join('')}</optgroup>`:''}<option value="other">Other…</option></select>`;};
  const row=f=>{const key=keyOf(f),attrs=`data-key="${esc(key)}"`,can=d.canMarkFlights,is=what=>open?.key===key&&open.what===what,usual=usualAircraft(d,f),removed=!!f.change.remove,pending=f.fresh||Object.keys(f.change).length>0;
   const notes=[f.time,f.aircraft].filter(Boolean).map(esc);if(!f.extra&&!f.fresh&&usual&&f.aircraft!==usual)notes.push('usually '+esc(usual));
   const state=removed?'Removed':f.off?(REASONS[f.off]||'Not operating')+(f.by&&!('off' in f.change)?' · '+f.by:''):f.fresh||f.extra?'Added for this day'+(f.extra&&f.by?' · '+f.by:''):'';
   const button=(act,icon,text,more='')=>`<button type="button" data-act="${act}" ${attrs} data-focus="${act}-${esc(key)}" aria-label="${esc(text+' '+f.flightNo)}" ${more}>${icon}<span>${text}</span></button>`;
   const buttons=!can?'':removed?button('keep',ICONS.back,'Undo'):f.off?button('operate',ICONS.back,'Operating'):button('aircraft',ICONS.swap,'Change A/C',`aria-expanded="${is('aircraft')}"`)+(f.extra||f.fresh?button('remove',ICONS.off,'Remove'):button('off',ICONS.off,'Not operating',`aria-expanded="${is('off')}"`));
   return `<li class="${f.off||removed?'is-off':''}${pending?' is-pending':''}"><div class="flight-day-row"><strong>${esc(f.flightNo)}</strong><div class="flight-day-actions">${buttons}</div></div><small>${notes.join(' · ')}${state?`${notes.length?' · ':''}<b>${esc(state)}</b>`:''}${pending?' <em>Not saved</em>':''}</small>`
    +(is('off')?`<div class="flight-day-choice" role="group" aria-label="Why does ${esc(f.flightNo)} not operate?">${Object.entries(REASONS).map(([k,v])=>`<button type="button" data-reason="${k}" ${attrs} data-focus="reason-${k}">${v}</button>`).join('')}</div>`:'')
    +(is('aircraft')?`<label class="flight-day-choice"><span>Aircraft</span>${aircraftField(key,f.aircraft,`data-aircraft ${attrs} aria-label="Aircraft type of ${esc(f.flightNo)}"`)}</label>`:'')+'</li>';};
  const group=type=>{const rows=rowsOf(type);return `<section class="flight-day-group is-${type}"><h4><img src="${icons[type]}" alt="">${NAMES[type]}s (${rows.filter(f=>!f.off&&!f.change.remove).length})</h4><ul>${rows.map(row).join('')||'<li class="is-empty">No flights on this day.</li>'}</ul></section>`;};
  const form=()=>`<form class="flight-day-add"><div class="flight-day-types" role="group" aria-label="Direction">${TYPES.map(type=>`<button type="button" data-add-type="${type}" data-focus="type-${type}" aria-pressed="${adding.type===type}"><img src="${icons[type]}" alt="">${NAMES[type]}</button>`).join('')}</div><label>Flight number<input data-add="flightNo" data-focus="add-flight" list="flight-day-known" maxlength="10" autocomplete="off" autocapitalize="characters" value="${esc(adding.flightNo)}"></label><label>${adding.type==='arrival'?'STA':'STD'}<input type="time" data-add="time" data-focus="add-time" value="${esc(adding.time)}"></label><label class="is-wide">Aircraft type${aircraftField('new',adding.aircraftType,'data-add="aircraftType"')}</label><datalist id="flight-day-known">${others(adding.type).map(f=>`<option value="${esc(f.flightNo)}">`).join('')}</datalist><div class="flight-day-form-buttons"><button type="button" data-act="add-cancel">Cancel</button><button type="submit" data-focus="add-done">Add to list</button></div></form>`;
  const draw=()=>{const focus=host.contains(document.activeElement)?document.activeElement.dataset.focus:'';host.hidden=!d;if(!d){host.replaceChildren();return;}
   const title=new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
   host.innerHTML=`<h3>${ICONS.calendar}<span>${esc(title)}</span></h3><fieldset ${busy?'disabled':''}>${TYPES.map(group).join('')}`
    +(d.canMarkFlights?(adding?form():`<button type="button" class="flight-day-open" data-act="add" data-focus="add">${ICONS.plus}Add flight for this day</button>`):'')
    +`<p class="flight-day-error" role="alert">${esc(error)}</p>`+(d.canMarkFlights?`<button type="button" class="flight-day-save" data-act="save" data-focus="save" ${isDirty()?'':'disabled'}>${ICONS.check}<span>${busy?'Saving…':saved?'Saved':'Save changes'}</span></button>`:'')+'</fieldset>';
   if(focus)host.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus();};
  const post=async(path,f,body)=>{const reply=await apiJson('/has-pbb-api/dashboard/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({station:d.station,account:d.account,date,type:f.type,flightNo:f.flightNo,...body})}),rest=list=>(list||[]).filter(x=>!(x.date===date&&same(x,reply)));
   if(path==='flight-off')d={...d,offFlights:[...rest(d.offFlights),...(reply.reason?[reply]:[])]};
   else{d={...d,dayAircraft:[...rest(d.dayAircraft),...(reply.aircraftType?[reply]:[])]};if(path==='flight-extra')d={...d,offFlights:rest(d.offFlights),extraFlights:[...rest(d.extraFlights),...(reply.removed?[]:[reply])]};}};
  // One request per change. What was saved leaves the list, so after an error only the rest is still open.
  const save=async()=>{if(busy)return;if(adding&&adding.flightNo&&!addDone())return;if(!isDirty())return;
   busy=true;error='';open=null;draw();const before=d;
   try{
    for(const type of TYPES)for(const f of flightsOn(d,date,type)){const change=edits[keyOf(f)];if(!change)continue;
     if(change.remove)await post('flight-extra',f,{remove:true});
     else{if('aircraft' in change){await post('flight-aircraft',f,{aircraftType:change.aircraft});edit(f,{aircraft:undefined});}if('off' in change)await post('flight-off',f,{reason:change.off});}
     delete edits[keyOf(f)];}
    while(news.length){await post('flight-extra',news[0],{time:news[0].time,aircraftType:news[0].aircraftType});news.shift();}
    saved=true;
   }catch(e){error=e.message.replace(/^HTTP \d+[^:]*: /,'');}
   busy=false;if(d!==before){try{localStorage.setItem('has-pbb-schedule-revision',String(Date.now()));}catch{}onChange(d);}draw();};
  // The same checks as the server, so that a wrong flight does not wait for Save changes.
  const addDone=()=>{const flightNo=adding.flightNo.replace(/\s+/g,'').toUpperCase(),f={type:adding.type,flightNo,time:adding.time,aircraftType:clean(adding.aircraftType)};
   error=!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flightNo)?'Enter a flight number such as QF93, without a letter at the end.':!f.time?'Enter the flight time.':rowsOf(f.type).some(x=>x.flightNo===flightNo)?flightNo+' is already in the list for this day.':'';
   if(error){draw();return false;}news.push(f);adding=null;typing='';saved=false;draw();return true;};
  const find=key=>TYPES.flatMap(rowsOf).find(f=>keyOf(f)===key);
  const setAircraft=(f,value)=>{value=clean(value);typing='';open=null;if(!value){draw();return;}if(f.fresh)news.find(x=>same(x,f)).aircraftType=value;else edit(f,{aircraft:value===savedAircraft(f)?undefined:value});draw();};
  host.addEventListener('submit',event=>{event.preventDefault();if(adding)addDone();});
  host.addEventListener('input',event=>{const field=event.target.dataset.add;if(!field||!adding)return;
   if(field==='aircraftType'){adding.picked=true;if(event.target.value==='other'){typing='new';adding.aircraftType='';draw();host.querySelector('[data-add=aircraftType]').focus();return;}}
   adding[field]=event.target.value;
   // A regular flight number brings its usual time and aircraft, unless those were filled in already.
   if(field==='flightNo'){const known=(d.accountFlights||[]).find(f=>same(f,{type:adding.type,flightNo:adding.flightNo.replace(/\s+/g,'').toUpperCase()}));
    if(known?.time&&!adding.time)host.querySelector('[data-add=time]').value=adding.time=known.time;
    const type=known?.aircraftType||commonAircraft(adding.type);if(!adding.picked&&type!==adding.aircraftType){adding.aircraftType=type;host.querySelector('[data-add=aircraftType]').value=type;}
    host.querySelector('[data-act=save]').disabled=!isDirty();}});
  host.addEventListener('change',event=>{const air=event.target.closest('[data-aircraft]');if(!air)return;if(air.value==='other'){typing=air.dataset.key;draw();host.querySelector('input[data-aircraft]').focus();}else setAircraft(find(air.dataset.key),air.value);});
  host.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||busy)return;const {act,key,reason,addType}=button.dataset,f=key&&find(key);
   if(reason){const now=offMark(d,date,f)?.reason||null;edit(f,{off:reason===now?undefined:reason});open=null;draw();}
   else if(addType){adding.type=addType;if(!adding.picked)adding.aircraftType=commonAircraft(addType);draw();}
   else if(act==='off'||act==='aircraft'){typing='';open=open?.key===key&&open.what===act?null:{key,what:act};draw();host.querySelector(act==='off'?'[data-reason]':'[data-aircraft]')?.focus();}
   else if(act==='operate'){edit(f,{off:offMark(d,date,f)?null:undefined});draw();}
   else if(act==='remove'){open=null;if(f.fresh)news=news.filter(x=>!same(x,f));else{delete edits[key];edit(f,{remove:true});}draw();}
   else if(act==='keep'){edit(f,{remove:undefined});draw();}
   else if(act==='add'){typing='';open=null;error='';saved=false;adding={type:'arrival',flightNo:'',time:'',aircraftType:commonAircraft('arrival')};draw();host.querySelector('[data-add=flightNo]').focus();}
   else if(act==='add-cancel'){adding=null;typing='';error='';draw();host.querySelector('[data-act=add]').focus();}
   else if(act==='save')save();});
  // Another day, month or account. The caller asks first when dirty() is true.
  const show=(data,day)=>{d=data;date=day||'';clear();draw();};
  draw();
  return {show,clear,dirty:isDirty,saving:()=>busy};
 }
 return {create};
})();
