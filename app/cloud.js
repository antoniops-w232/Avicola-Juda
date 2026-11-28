'use strict';
const signIn='/signin-with-chatgpt?return_to=%2F';
const libs=new Map();
function loadLibrary(name){
 if(!libs.has(name))libs.set(name,new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/assets/'+libraryFiles[name];
  script.onload=resolve;script.onerror=()=>{libs.delete(name);script.remove();reject(Error('No se pudo cargar esta función. Comprueba la conexión y vuelve a intentar.'));};document.head.append(script);
 }));
 return libs.get(name);
}
let accountEmail='',accountKey='',currentTag=null,checking=false;
function connection(message){$('#connection').textContent=message;}
class LedgerConflict extends Error {}
async function cloudRequest(path,options={}){
 let response;
 try{response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',redirect:'error'});}
 catch{throw Error('No se pudo conectar. Comprueba tu conexión antes de volver a guardar.');}
 if(response.status===401||response.status===403&&response.headers.get('X-Account-Changed')==='1'){
  db=null;document.getElementById('view').replaceChildren();if(dialog.open)dialog.close();location.replace(signIn);
  throw Error('Vuelve a iniciar sesión.');
 }
 if(response.status===409)throw new LedgerConflict('La cuenta cambió mientras guardabas. Revisa los datos actualizados e inténtalo de nuevo.');
 if(!response.ok){let msg;try{msg=(await response.json()).error;}catch{}throw Error(msg||'No se pudo completar la operación.');}
 return response;
}
async function getSaved(){
 const response=await cloudRequest('/api/ledger',{headers:{'X-Juda-Account':accountKey}});
 const data=await response.json();currentTag=response.headers.get('ETag');
 return data;
}
async function saveAtomic(next,expected){
 if(S.revision!==expected)throw Error('Vuelve a abrir la operación con los datos actuales.');
 const headers={'Content-Type':'application/json','X-Juda-Account':accountKey};
 connection('Guardando…');
 try{
  const response=await cloudRequest('/api/ledger',{method:'PATCH',headers,body:JSON.stringify({protocol:2,revision:expected,changes:ledgerChanges(S,next)})});
  const result=await response.json();next.revision=result.revision;currentTag=response.headers.get('ETag');connection('Sincronizado');
 }catch(err){connection('Revisar conexión');throw err;}
}
function showStart(){
 if(view!=='resumen'||S.tickets.length||S.receipts.length||S.expenses.length||$('.cloud-start'))return;
 $('#view').insertAdjacentHTML('afterbegin','<section class="cloud-start"><div><b>Trae los datos de tu computadora</b><p>Abre el respaldo JSON de tu versión local para recuperar los despachos, abonos y boletas.</p></div>'+button('cloud-backup','Abrir respaldo','','btn')+'</section>');
}
async function refreshCloud(){
 if(!db||checking||locked||document.hidden||dialog.open)return;
 checking=true;const previous=S;
 try{
  const headers={'X-Juda-Account':accountKey};if(currentTag)headers['If-None-Match']=currentTag;
  const response=await fetch('/api/ledger',{method:'HEAD',headers,cache:'no-store',redirect:'error'});
  if(response.status===401||response.headers.get('X-Account-Changed')==='1'){location.reload();return;}
  if(!response.ok&&response.status!==304)throw Error();
  if(response.status!==304&&(!currentTag||response.headers.get('ETag')!==currentTag)){
   const res=await cloudRequest('/api/ledger',{headers:{'X-Juda-Account':accountKey}}),data=await res.json();
   if(!locked&&!dialog.open&&S===previous&&data){currentTag=res.headers.get('ETag');S=data;render();}
  }
  if(!locked)connection('Sincronizado');
 }catch{if(!locked)connection('Sin conexión');}finally{checking=false;}
}
$('#accountBtn').addEventListener('click',()=>{
 pop('Mi cuenta',details([['Correo de acceso',accountEmail],['Acceso','Administración privada']])+
 '<p class="callout">Este navegador recuerda tu sesión mientras siga vigente. Cierra sesión si compartes el equipo.</p><div class="session-links"><a class="recovery-link" target="_blank" rel="noopener noreferrer" href="https://help.openai.com/es-419/articles/4936828-resetting-or-changing-your-chatgpt-password">Recuperar o cambiar contraseña</a><a class="btn" target="_top" href="/signout-with-chatgpt?return_to=%2Facceso">Cerrar sesión</a></div>','Avícola Judá');
});
document.addEventListener('click',e=>{if(e.target.closest('[data-action="cloud-backup"]')){backupMenu();$('#restoreFile').click();}});
window.addEventListener('focus',refreshCloud);document.addEventListener('visibilitychange',refreshCloud);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('online',refreshCloud);window.addEventListener('offline',()=>connection('Sin conexión'));
async function start(){
 const session=await (await cloudRequest('/api/session')).json();accountEmail=session.email;accountKey=session.id;
 const state=await getSaved();S=state||{...empty(),date:dtNow()};db=true;day=S.date||dtNow();connection('Sincronizado');
 $('#view').setAttribute('aria-busy','false');move(location.hash.slice(1)||'resumen');showStart();
 setInterval(refreshCloud,45000);
}
start().catch(e=>{
 connection('Conexión pendiente');$('#warning').hidden=false;$('#warning').textContent=e.message;
 $('#view').innerHTML='<button type="button" class="btn" id="tryAgain">Volver a conectar</button>';$('#tryAgain').onclick=()=>location.reload();
});
