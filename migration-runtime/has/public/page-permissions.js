(()=>{
 if ((sessionStorage.getItem('has-role-preview')||sessionStorage.getItem('has-employee-preview')) && document.body.dataset.workspacePage !== 'home') {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/home-role-preview.css?v=20261127-organization-scope';
  document.head.append(style);
  import('/home-role-preview.js?v=20261127-organization-scope');
 }
 const page=document.body.dataset.workspacePage,auth=window.firebase?.apps?.length&&firebase.auth();
 let button=document.querySelector('[data-page-permissions]');
 if(page&&!button){button=document.createElement('button');button.type='button';button.hidden=true;button.className='workspace-permission-button';button.textContent='Page permissions';button.dataset.pagePermissions='/has-page-api/'+page+'/permissions';document.body.append(button);}
 if(!auth||!button){document.body.removeAttribute('data-permission-pending');return;}
 function bindPermissionButton(button){
 const endpoint=button.dataset.pagePermissions;
 const request=async(path,body)=>{const response=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw Error(data.error||'Permissions unavailable.');return data;};
 const dialog=document.createElement('dialog');dialog.className='page-permission-dialog';dialog.setAttribute('aria-label','Page permissions');dialog.innerHTML='<form><section class="permission-main"><header><div><h2>Who can open this page?</h2><p class="permission-page"></p></div><button class="permission-close" type="button" aria-label="Close permissions">×</button></header><label class="permission-private"><span><strong>Limit this page to certain roles</strong><small class="permission-explain"></small></span><input name="restricted" type="checkbox" class="permission-switch"></label><div class="permission-audience"><div class="permission-tools"><strong class="permission-count"></strong><button type="button" data-roles="all">Select all</button><button type="button" data-roles="none">Clear</button></div><fieldset><legend class="permission-sr-only">Roles with page access</legend><div class="role-choices"></div></fieldset></div><p class="permission-note">Owners keep their access, and individual employee permissions come first where they are set. Opening a page does not let someone approve or change things; that still depends on their role.</p><p class="permission-status" role="status"></p><footer><button class="permission-discard" type="button">Cancel</button><button type="submit">Save permissions</button></footer></section></form>';document.body.append(dialog);
 const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]'),choices=dialog.querySelector('.role-choices');let revision=0;
 const pageName=(document.title.split('·')[0]||'').trim();dialog.querySelector('.permission-page').textContent=pageName;
 function explain(){const on=form.elements.restricted.checked,count=choices.querySelectorAll('input:checked').length;dialog.querySelector('.permission-audience').hidden=!on;dialog.querySelector('.permission-explain').textContent=on?'On. Only the roles you switch on below can open this page.':'Off. The normal access rules apply, and no extra limit is set.';const total=dialog.querySelector('.permission-count');total.textContent=count?count+(count===1?' role selected':' roles selected'):'No roles selected. Nobody in these roles could open this page.';total.classList.toggle('is-warning',!count);}
 form.addEventListener('change',explain);dialog.querySelectorAll('[data-roles]').forEach(tool=>tool.onclick=()=>{choices.querySelectorAll('input').forEach(input=>{input.checked=tool.dataset.roles==='all';});explain();});
 function render(data){revision=data.revision;form.elements.restricted.checked=data.restricted;choices.replaceChildren(...data.roleOptions.map(role=>{const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');label.className='permission-row';input.type='checkbox';input.className='permission-switch';input.name='role';input.value=role;input.checked=data.roles.includes(role);text.textContent=role;label.append(text,input);return label;}));explain();}
 dialog.querySelector('.permission-close').onclick=()=>dialog.close();dialog.querySelector('.permission-discard').onclick=()=>dialog.close();
 button.onclick=async()=>{status.textContent='Loading…';dialog.showModal();try{render(await request(endpoint));status.textContent='';}catch(e){status.textContent=e.message;}};
 form.onsubmit=async event=>{event.preventDefault();const save=form.querySelector('[type=submit]');save.disabled=true;try{render(await request(endpoint,{revision,restricted:form.elements.restricted.checked,roles:[...choices.querySelectorAll('input:checked')].map(i=>i.value),members:[],accounts:[]}));status.textContent='Role access saved.';}catch(e){status.textContent=e.message;}finally{save.disabled=false;}};
 auth.onAuthStateChanged(async user=>{button.hidden=true;if(!user){document.body.removeAttribute('data-permission-pending');return;}if(page){try{const data=await request(page==='organization'?'/organization-api/access':'/has-page-api/'+page+'/access');if(data.canAccess)document.body.removeAttribute('data-permission-pending');else{let notice=document.querySelector('.workspace-permission-notice')||document.createElement('p');notice.className='workspace-permission-notice';notice.textContent='Your Role does not have access to this page.';document.body.append(notice);}}catch{document.body.removeAttribute('data-permission-pending');}}
 try{await request('/role-permissions-api');button.hidden=false;}catch{}
 });
 }
 document.querySelectorAll('[data-page-permissions]').forEach(bindPermissionButton);
})();
