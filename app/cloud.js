'use strict';
const auth=window.judaAuth;
const libs=new Map();
function loadLibrary(name){
 if(!libs.has(name))libs.set(name,new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/assets/'+libraryFiles[name];
  script.onload=resolve;script.onerror=()=>{libs.delete(name);script.remove();reject(Error('No se pudo cargar esta función. Comprueba tu conexión y vuelve a intentar.'));};document.head.append(script);
 }));
 return libs.get(name);
}
let accountEmail='',accountKey='',currentTag=0,checking=false;
function connection(message){$('#connection').textContent=message;}
class LedgerConflict extends Error {}
function apiError(error){
 if(error?.status===401||error?.status===403){auth.clearSession();location.replace('/acceso');throw Error('La sesión venció. Vuelve a iniciar sesión.');}
 if(error?.code==='40001'||error?.message?.includes('otro dispositivo'))throw new LedgerConflict('Hay cambios de otro dispositivo. Se actualizarán tus datos. Repite la operación sobre el saldo actualizado.');
 throw error;
}
async function getSaved(){
 try{
  const rows=await auth.db('/juda_ledgers?select=revision,payload&user_id=eq.'+encodeURIComponent(accountKey),{headers:{Accept:'application/json'}});
  if(!Array.isArray(rows)||!rows.length){currentTag=0;return {...empty(),date:dtNow()};}
  currentTag=Number(rows[0].revision)||0;
  return {...rows[0].payload,revision:currentTag};
 }catch(error){return apiError(error);}
}
async function saveAtomic(next,expected){
 if(S.revision!==expected)throw Error('Vuelve a abrir la operación con los datos actuales.');
 connection('Guardando…');
 try{
  const payload={...next,revision:expected+1};
  const revision=await auth.db('/rpc/save_juda_ledger',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({p_expected_revision:expected,p_payload:payload})});
  next.revision=Number(revision)||expected+1;currentTag=next.revision;connection('Sincronizado');
 }catch(error){connection('Revisar conexión');apiError(error);}
}
function showStart(){
 if(view!=='resumen'||S.tickets.length||S.receipts.length||S.expenses.length||$('.cloud-start'))return;
 $('#view').insertAdjacentHTML('afterbegin','<section class="cloud-start"><div><b>Trae los datos de tu cuenta anterior</b><p>Abre el respaldo JSON que descargaste para recuperar despachos, abonos, gastos y boletas.</p></div>'+button('cloud-backup','Abrir respaldo','','btn')+'</section>');
}
async function refreshCloud(){
 if(!db||checking||locked||document.hidden||dialog.open)return;
 checking=true;const previous=S,previousRevision=currentTag;
 try{
  const latest=await getSaved();
  if(!locked&&!dialog.open&&S===previous&&latest.revision!==previousRevision){S=latest;render();}
  else if(!locked)connection('Sincronizado');
 }catch{if(!locked)connection('Sin conexión');}finally{checking=false;}
}
$('#accountBtn').addEventListener('click',()=>{
 pop('Mi cuenta',details([['Correo de acceso',accountEmail],['Almacenamiento','Privado para esta cuenta']])+
 '<p class="callout">Tus datos solo se muestran en esta cuenta. Cierra sesión si compartes el dispositivo.</p><div class="session-links"><a class="recovery-link" href="/acceso#recover">Cambiar o recuperar contraseña</a><button class="btn" data-action="auth-signout" type="button">Cerrar sesión</button></div>','Avícola Judá');
});
document.addEventListener('click',async e=>{
 if(e.target.closest('[data-action="cloud-backup"]')){backupMenu();$('#restoreFile').click();}
 if(e.target.closest('[data-action="auth-signout"]')){await auth.signOut();location.replace('/acceso');}
});
window.addEventListener('focus',refreshCloud);document.addEventListener('visibilitychange',refreshCloud);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('online',refreshCloud);window.addEventListener('offline',()=>connection('Sin conexión'));
async function start(){
 try{
  const user=await auth.user();accountEmail=user.email||'';accountKey=user.id;
  const state=await getSaved();S=state||{...empty(),date:dtNow()};db=true;day=S.date||dtNow();connection('Sincronizado');
  $('#view').setAttribute('aria-busy','false');move(location.hash.slice(1)||'resumen');showStart();setInterval(refreshCloud,45000);
 }catch(error){
  if(!auth.session()?.access_token){location.replace('/acceso');return;}
  connection('Conexión pendiente');$('#warning').hidden=false;$('#warning').textContent=error.message||'No se pudo cargar la cuenta.';
  $('#view').innerHTML='<button type="button" class="btn" id="tryAgain">Volver a conectar</button>';$('#tryAgain').onclick=()=>location.reload();
 }
}
start();