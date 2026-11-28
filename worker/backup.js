function queueBackup(env,ctx,id,email,object){
 if(!object||!ctx?.waitUntil||!env.JUDA_BACKUP_EMAIL||email.toLowerCase()!==env.JUDA_BACKUP_EMAIL.trim().toLowerCase())return;
 const origin=env.SUPABASE_URL?.replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin)||!env.SUPABASE_PUBLISHABLE_KEY||!env.JUDA_BACKUP_TOKEN)return;
 ctx.waitUntil(copyLedgerBackup(env,id,origin).catch(()=>console.warn('Respaldo de Supabase pendiente. Se reintentará al consultar o guardar la cuenta.')));
}
async function copyLedgerBackup(env,id,origin){
 const bucket=env.BUCKET,key='accounts/'+encodeURIComponent(id)+'/ledger.json',markerKey=key+'.supabase-marker.json';
 const marker=await bucket.get(markerKey),previous=marker?await marker.json():null,latest=await bucket.get(key);
 if(!latest||previous?.origin===origin&&previous.tag===latest.httpEtag)return;
 const state=await latest.json();
 const response=await fetch(origin+'/rest/v1/rpc/juda_backup',{method:'POST',redirect:'error',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_token:env.JUDA_BACKUP_TOKEN,p_ledger:state,p_saved_at:latest.uploaded.toISOString()}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Respaldo pendiente.');
 const revision=await response.json();
 if(!Number.isSafeInteger(revision)||revision<state.revision)throw Error('Respaldo sin confirmar.');
 const condition=new Headers(marker?{'If-Match':marker.httpEtag}:{'If-None-Match':'*'});
 await bucket.put(markerKey,JSON.stringify({origin,tag:latest.httpEtag,revision}),{onlyIf:condition});
}