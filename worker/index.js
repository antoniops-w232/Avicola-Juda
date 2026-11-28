const apiContent='application/json; charset=utf-8';
const maxBytes=24*1024*1024;
const sharedHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function response(body,status=200,type=apiContent,extra={}){
 return new Response(body,{status,headers:{...sharedHeaders,'Content-Type':type,...extra}});
}
const fail=(code,error,extra)=>response(JSON.stringify({error}),code,apiContent,extra);
function publicKey(identity){return 'accounts/'+encodeURIComponent(identity)+'/ledger.json';}
async function readInput(request){
 if(Number(request.headers.get('Content-Length')||0)>maxBytes)throw new RangeError();
 if(!request.body)throw Error();
 const reader=request.body.getReader(),decoder=new TextDecoder();let size=0;
 const parts=[];
 while(true){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;if(size>maxBytes){await reader.cancel();throw new RangeError();}
  parts.push(decoder.decode(value,{stream:true}));
 }
 parts.push(decoder.decode());return JSON.parse(parts.join(''));
}
async function ledger(request,env,ctx,id,email){
 const bucket=env.BUCKET;
 if(request.headers.get('X-Juda-Account')!==id)return fail(403,'La cuenta activa cambió.',{'X-Account-Changed':'1'});
 const key=publicKey(id);
 if(request.method==='HEAD'){
  const current=await bucket.head(key);
  queueBackup(env,ctx,id,email,current);
  const headers=current?{ETag:current.httpEtag}:{};
  return response(null,current&&current.httpEtag===request.headers.get('If-None-Match')?304:200,apiContent,headers);
 }
 if(request.method==='GET'){
  const current=await bucket.get(key);
  queueBackup(env,ctx,id,email,current);
  return response(current?current.body:'null',200,apiContent,current?{ETag:current.httpEtag}:{});
 }
 if(request.method!=='PATCH')return fail(405,'Método no permitido.',{Allow:'GET, HEAD, PATCH'});
 if(request.headers.get('Origin')!==new URL(request.url).origin)return fail(403,'Solicitud de otro origen.');
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return fail(415,'Se requiere JSON.');
 const previous=await bucket.get(key),match=request.headers.get('If-Match'),none=request.headers.get('If-None-Match');
 let state=previous?await previous.json():empty();
 try{
  const {changes,revision,protocol}=await readInput(request);
  // Older clients send HTTP preconditions. New clients identify their snapshot by revision.
  if(protocol!==2 && (previous?match!==previous.httpEtag||none!==null:none!=='*'||match!==null))
   return fail(409,'La cuenta se actualizó.');
  if(!Number.isSafeInteger(revision)||revision!==state.revision)return fail(409,'La cuenta se actualizó.');
  applyLedgerChanges(state,changes);checkBackup(state);state.revision=revision+1;
 }catch(err){return fail(err instanceof RangeError?413:422,'No se guardó el cambio. Revisa los datos o importa las jornadas por separado.');}
 const body=JSON.stringify(state);
 if(new TextEncoder().encode(body).length>maxBytes)return fail(413,'La cuenta alcanzó el tamaño admitido para este archivo. Conserva tu respaldo.');
 const onlyIf=new Headers(previous?{'If-Match':previous.httpEtag}:{'If-None-Match':'*'});
 const saved=await bucket.put(key,body,{onlyIf,httpMetadata:{contentType:apiContent}});
 if(!saved)return fail(409,'Otro dispositivo guardó primero.');
 queueBackup(env,ctx,id,email,saved);
 return response(JSON.stringify({revision:state.revision}),200,apiContent,{ETag:saved.httpEtag});
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');
  if(path==='/acceso'&&request.method==='GET')return response(assets['/acceso'].body,200,assets['/acceso'].type,{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"});
  if(!id||!email){
   if(request.method==='GET'&&path==='/')return response(null,302,'text/plain',{Location:'/acceso'});
   return fail(401,'Inicia sesión para acceder.');
  }
  try{
   if(path==='/api/session'&&request.method==='GET')return response(JSON.stringify({id,email}));
   if(path==='/api/ledger')return await ledger(request,env,ctx,id,email);
   if(request.method!=='GET'&&request.method!=='HEAD')return fail(405,'Método no permitido.');
   const asset=Object.hasOwn(assets,path)?assets[path]:null;
   if(!asset)return fail(404,'Página no encontrada.');
   const headers=(path==='/'||path==='/reportes')?{'Content-Security-Policy':"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'"}:{'Cache-Control':'private, max-age=31536000, immutable'};
   if(path.startsWith('/assets/legacy-excel-'))headers['Content-Security-Policy']="default-src 'none'; connect-src 'none'";
   return response(request.method==='HEAD'?null:asset.body,200,asset.type,headers);
  }catch{return fail(503,'No se pudo acceder al almacenamiento. Vuelve a intentarlo.');}
 }
};
