const shared={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const supabaseOrigin='https://givjzxubhrijjijlurnn.supabase.co';
function reply(body,status=200,type='text/html; charset=utf-8',extra={}){
 return new Response(body,{status,headers:{...shared,'Content-Type':type,...extra}});
}
const contentSecurityPolicy = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${supabaseOrigin}; img-src 'self' data:; font-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'`;
export default {
 async fetch(request){
  const url=new URL(request.url),path=url.pathname;
  if(request.method!=='GET'&&request.method!=='HEAD')return reply('Método no permitido.',405,'text/plain; charset=utf-8',{Allow:'GET, HEAD'});
  const asset=Object.hasOwn(assets,path)?assets[path]:null;
  if(!asset)return reply('Página no encontrada.',404,'text/plain; charset=utf-8');
  return reply(request.method==='HEAD'?null:asset.body,200,asset.type,{'Content-Security-Policy':contentSecurityPolicy});
 }
};
