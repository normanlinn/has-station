/* Marks text such as "Loading…" while it is on screen, so app-theme.css can show a spinner beside it. */
(()=>{
 const waiting=/^(Loading|Checking|Reconnecting|Saving|Uploading|Sending)\b.{0,60}(…|\.\.\.)$/;
 const mark=node=>{if(!node||node.nodeType!==1||node.childElementCount||/^(SCRIPT|STYLE|OPTION|TITLE|TEXTAREA)$/.test(node.tagName))return;const busy=waiting.test(node.textContent.trim());if(node.classList.contains('app-loading')!==busy)node.classList.toggle('app-loading',busy);};
 const start=()=>{
  for(const node of document.body.querySelectorAll('*'))mark(node);
  new MutationObserver(records=>{for(const record of records){mark(record.type==='characterData'?record.target.parentElement:record.target);for(const node of record.addedNodes){mark(node);if(node.nodeType===1)for(const child of node.querySelectorAll('*'))mark(child);}}}).observe(document.body,{childList:true,subtree:true,characterData:true});
 };
 if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})();

/* A button that sends or saves something fills up while it waits. Everything else stays still:
   quick answers show nothing, a failed one fades back, and the page's own message says how it went. */
(()=>{
 const skip='table *,[role=tab],[role=menuitem],[aria-expanded],.has-question *,.jb-question *,.has-checklist *',sends=/^(submit|save|send|sign|upload|create|approve|confirm)\b/i;
 let last=null,clickedAt=0;
 document.addEventListener('click',event=>{const button=event.target.closest?.('button');clickedAt=performance.now();last=button&&!button.matches(skip)&&sends.test(button.textContent.trim())?button:null;},true);
 const original=window.fetch;if(typeof original!=='function')return;
 const running=new WeakMap(),looks=['is-working','is-finishing','is-stopped','is-placed'];
 const begin=button=>{
  const state=running.get(button)||{count:0,failed:false,timer:0};running.set(button,state);
  if(state.count++)return state;
  clearTimeout(state.timer);button.classList.remove(...looks);state.failed=false;button.setAttribute('aria-busy','true');
  state.timer=setTimeout(()=>{const style=getComputedStyle(button);button.style.setProperty('--work-ink',style.color);if(style.position==='static')button.classList.add('is-placed');button.classList.add('is-working');},220);
  return state;
 };
 const finish=(button,state,ok)=>{
  if(!ok)state.failed=true;if(--state.count)return;
  clearTimeout(state.timer);button.removeAttribute('aria-busy');if(!button.classList.contains('is-working'))return;
  button.style.setProperty('--work-from',getComputedStyle(button,'::after').clipPath);button.classList.add(state.failed?'is-stopped':'is-finishing');
  state.timer=setTimeout(()=>button.classList.remove(...looks),460);
 };
 window.fetch=function(...args){
  const method=String(args[1]?.method||args[0]?.method||'GET').toUpperCase(),button=last&&method!=='GET'&&performance.now()-clickedAt<600?last:null,request=original.apply(this,args);
  if(button){const state=begin(button);request.then(response=>finish(button,state,response.ok),()=>finish(button,state,false));}
  return request;
 };
 const flash=node=>{const line=(node.nodeType===1?node:node.parentElement)?.closest?.('[role=status],[aria-live],[id$=-status]');if(!line||performance.now()-clickedAt>8000||line.classList.contains('is-updated'))return;line.classList.add('is-updated');setTimeout(()=>line.classList.remove('is-updated'),700);};
 const watch=()=>new MutationObserver(records=>{for(const record of records)flash(record.target);}).observe(document.body,{childList:true,subtree:true,characterData:true});
 if(document.body)watch();else document.addEventListener('DOMContentLoaded',watch,{once:true});
})();

/* Tabs: the highlight glides from the old tab to the new one. The page's own script still decides which tab is open. */
(()=>{
 const bars='[role=tablist],.request-dashboard-tabs,.qa-station-tabs,.hr-profile-tabs,.finance-report-tabs,.has-account-switch,.has-role-buttons,.jb-roles,.jb-flights,#account-groups,#report-category-navigation,.app-frame>aside nav',on='[aria-selected=true],[aria-current]:not([aria-current=false]),[aria-pressed=true],.active,.is-active';
 const calm=matchMedia('(prefers-reduced-motion:reduce)'),looks=['background','border','borderRadius','boxShadow'];
 const place=(tab,bar)=>{const a=tab.getBoundingClientRect(),b=bar.getBoundingClientRect();return{x:a.left-b.left-bar.clientLeft+bar.scrollLeft,y:a.top-b.top-bar.clientTop+bar.scrollTop,w:a.width,h:a.height};};
 const current=bar=>[...bar.querySelectorAll('button,a,[role=tab]')].find(tab=>tab.matches(on)&&tab.getClientRects().length);
 document.addEventListener('click',event=>{
  const old=event.target.closest?.(bars);if(!old||calm.matches||!event.target.closest('button,a,[role=tab]'))return;
  const before=current(old);if(!before)return;const from=place(before,old),index=[...document.querySelectorAll(bars)].indexOf(old),name=before.id||before.textContent;
  setTimeout(()=>{
   /* Some pages draw their tabs again on every click, so look the bar up afresh. */
   const bar=old.isConnected?old:document.querySelectorAll(bars)[index],tab=bar&&current(bar);if(!tab||tab===before||(tab.id||tab.textContent)===name)return;
   const to=place(tab,bar),style=getComputedStyle(tab),mark=document.createElement('span');
   mark.className='tab-glide';mark.setAttribute('aria-hidden','true');
   for(const name of looks)mark.style[name]=style[name];
   mark.style.width=to.w+'px';mark.style.height=to.h+'px';mark.style.left=to.x+'px';mark.style.top=to.y+'px';
   bar.classList.add('has-glide');tab.classList.add('is-gliding');bar.append(mark);
   const done=()=>{if(!mark.isConnected&&!tab.classList.contains('is-gliding'))return;mark.remove();tab.classList.remove('is-gliding');if(!bar.querySelector('.tab-glide'))bar.classList.remove('has-glide');};
   mark.animate([{transform:`translate(${from.x-to.x}px,${from.y-to.y}px) scale(${from.w/to.w},${from.h/to.h})`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.3,.9,.3,1)'}).finished.then(done,done);setTimeout(done,420);
  },0);
 },true);
})();

/* Phones: pulling a page down from the top stretches it, and letting go far enough refreshes it.
   It never refreshes a page someone has typed on, and stays off where a jet bridge is being worked. */
(()=>{
 if(!matchMedia('(pointer:coarse)').matches||/^\/(has\/)?has-(pbb|login)(\.html)?$/.test(location.pathname)||window.top!==window)return;
 const root=document.documentElement,calm=matchMedia('(prefers-reduced-motion:reduce)'),far=64;let typed=false,main=null,note=null,startX=0,startY=0,pull=0,live=false;
 root.classList.add('has-pull');
 for(const type of ['input','change'])document.addEventListener(type,event=>{if(event.isTrusted&&!event.target.matches?.('[type=search]'))typed=true;},true);
 const scrolled=node=>{for(;node&&node!==document.body;node=node.parentElement)if(node.scrollTop>0)return true;return false;};
 const move=event=>{
  const dx=event.touches[0].clientX-startX,dy=event.touches[0].clientY-startY;
  if(!live){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;if(dy<8||dy<Math.abs(dx)*1.5||event.touches.length>1||!event.cancelable){stop();return;}live=true;note=document.createElement('div');note.className='app-pull';note.setAttribute('role','status');note.style.top=Math.max(0,main.getBoundingClientRect().top)+'px';document.body.append(note);}
  if(event.cancelable)event.preventDefault();
  pull=120*(1-Math.exp(-Math.max(0,dy)/190));if(!calm.matches)main.style.translate='0 '+pull.toFixed(1)+'px';
  note.style.setProperty('--pull',Math.min(1,pull/far).toFixed(2));note.dataset.state=pull<far?'pull':typed?'typed':'ready';
  const text=pull<far?'':typed?'You have typed on this page, so it was not refreshed':'Release to refresh';if(note.textContent!==text)note.textContent=text;
 };
 const stop=()=>{document.removeEventListener('touchmove',move);document.removeEventListener('touchend',end);document.removeEventListener('touchcancel',cancel);};
 const settle=(to,wait)=>{
  const from=pull,page=main,label=note;page.style.translate=to?'0 '+to+'px':'';
  if(!calm.matches)page.animate([{translate:'0 '+from+'px'},{translate:'0 '+(to-from*.09)+'px',offset:.55},{translate:'0 '+(to+from*.03)+'px',offset:.8},{translate:'0 '+to+'px'}],{duration:460,easing:'ease-out'});
  if(!to)setTimeout(()=>label.remove(),wait);
 };
 const end=()=>{stop();if(!live)return;live=false;if(pull>=far&&!typed){note.dataset.state='busy';note.textContent='Refreshing…';settle(56);setTimeout(()=>location.reload(),320);}else settle(0,pull>=far?1800:200);pull=0;};
 const cancel=()=>{stop();if(live){live=false;settle(0,0);pull=0;}};
 document.addEventListener('touchstart',event=>{
  if(live||event.touches.length!==1||root.scrollTop>0||window.scrollY>0||document.querySelector('dialog[open],.app-pull')||event.target.closest?.('canvas,input,select,textarea,[draggable=true],[contenteditable=true],[role=dialog]')||scrolled(event.target))return;
  main=document.querySelector('main');if(!main||!main.contains(event.target))return;
  startX=event.touches[0].clientX;startY=event.touches[0].clientY;
  document.addEventListener('touchmove',move,{passive:false});document.addEventListener('touchend',end);document.addEventListener('touchcancel',cancel);
 },{passive:true});
})();
