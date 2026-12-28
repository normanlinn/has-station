/* Sign-in screen: shows that signing in is under way, and lets the card and the scenery behind it follow the mouse a little.
   Signing in itself is handled by station-assets/login.js; this file only reads its status line. */
(()=>{
 const button=document.getElementById('has-signin'),status=document.getElementById('has-login-status'),root=document.documentElement;
 if(!button||!status)return;
 const looks=['is-working','is-finishing','is-stopped'];let closing=0;
 const show=(busy,failed)=>{
  root.classList.toggle('is-signing',busy);
  if(busy){clearTimeout(closing);button.classList.remove(...looks);button.style.setProperty('--work-ink','#fff');button.classList.add('is-working');button.setAttribute('aria-busy','true');return;}
  button.removeAttribute('aria-busy');if(!button.classList.contains('is-working')||button.matches('.is-finishing,.is-stopped'))return;
  button.style.setProperty('--work-from',getComputedStyle(button,'::after').clipPath);button.classList.add(failed?'is-stopped':'is-finishing');
  closing=setTimeout(()=>button.classList.remove(...looks),460);
 };
 const read=()=>{const text=status.textContent.trim();show(text==='Checking sign-in…',status.classList.contains('has-login-error')||!!text);status.classList.toggle('app-loading',/^(Connecting|Sending)\b.*…$/.test(text));};
 new MutationObserver(read).observe(status,{childList:true,characterData:true,subtree:true});read();
 window.addEventListener('pageshow',event=>{if(event.persisted)show(false);});

 /* The board beside the card shows this device's own time; a flap turns when its number changes. */
 const flaps=[...document.querySelectorAll('.kit-board .flap')],day=document.querySelector('.board-date');
 const clock=()=>{
  const now=new Date(),time=String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0');
  flaps.forEach((flap,index)=>{if(flap.firstChild.textContent===time[index])return;flap.firstChild.textContent=time[index];flap.classList.remove('is-turning');void flap.offsetWidth;flap.classList.add('is-turning');});
  if(day)day.textContent=now.toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short'});
  setTimeout(clock,60050-now.getSeconds()*1000-now.getMilliseconds());
 };
 if(flaps.length)clock();

 const mouse=matchMedia('(hover:hover) and (pointer:fine) and (min-width:761px)'),calm=matchMedia('(prefers-reduced-motion:reduce)');
 let frame=0,x=0,y=0;
 const paint=()=>{frame=0;root.style.setProperty('--look-x',x.toFixed(3));root.style.setProperty('--look-y',y.toFixed(3));};
 const look=(nextX,nextY)=>{x=nextX;y=nextY;if(!frame)frame=requestAnimationFrame(paint);};
 /* The card lies flat while someone is typing, so the text they are reading stays still. */
 const typing=()=>document.activeElement?.matches?.('input');
 document.addEventListener('pointermove',event=>{if(!mouse.matches||calm.matches||typing())return;look(event.clientX/innerWidth*2-1,event.clientY/innerHeight*2-1);},{passive:true});
 document.addEventListener('focusin',()=>{if(typing())look(0,0);});
 root.addEventListener('pointerleave',()=>look(0,0));
})();
