const shared={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const supabaseOrigin='https://givjzxubhrijjijlurnn.supabase.co';
function reply(body,status=200,type='text/html; charset=utf-8',extra={}){
 return new Response(body,{status,headers:{...shared,'Content-Type':type,...extra}});
}
function csp(path){
 const script=path==='/acceso'?"script-src 'self' https://challenges.cloudflare.com":"script-src 'self'";
 return `default-src 'none'; ${script}; style-src 'self' 'unsafe-inline'; connect-src 'self' ${supabaseOrigin} https://challenges.cloudflare.com; img-src 'self' data: https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; font-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'`;
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(request.method!=='GET'&&request.method!=='HEAD')return reply('Método no permitido.',405,'text/plain; charset=utf-8',{Allow:'GET, HEAD'});
  const asset=Object.hasOwn(assets,path)?assets[path]:null;
  if(!asset)return reply('Página no encontrada.',404,'text/plain; charset=utf-8');
  let body=asset.body;
  if(path.startsWith('/assets/auth-')&&typeof env.TURNSTILE_SITE_KEY==='string'&&env.TURNSTILE_SITE_KEY){
   body=body.replace('"turnstileSiteKey":"PENDIENTE"','"turnstileSiteKey":'+JSON.stringify(env.TURNSTILE_SITE_KEY));
  }
  return reply(request.method==='HEAD'?null:body,200,asset.type,{'Content-Security-Policy':csp(path)});
 }
};
