(() => {
  'use strict';
  const cfg=window.JUDA_AUTH_CONFIG;
  const storageKey='juda-auth-session-v1';
  let session=null;
  try{session=JSON.parse(localStorage.getItem(storageKey)||'null');}catch{}
  const authUrl=(path)=>cfg.url+'/auth/v1'+path;
  const dataUrl=(path)=>cfg.url+'/rest/v1'+path;
  function save(value){session=value||null;if(value)localStorage.setItem(storageKey,JSON.stringify(value));else localStorage.removeItem(storageKey);}
  async function request(url,options={}){
    const headers=new Headers(options.headers||{});headers.set('apikey',cfg.key);
    if(session?.access_token)headers.set('Authorization','Bearer '+session.access_token);
    if(options.body&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');
    const response=await fetch(url,{...options,headers,cache:'no-store'});
    let body=null;try{body=await response.json();}catch{}
    if(!response.ok){const message=body?.msg||body?.message||body?.error_description||body?.error||'No se pudo completar la solicitud.';throw Object.assign(Error(message),{status:response.status,code:body?.code||body?.error_code});}
    return body;
  }
  function setSession(value){
    if(!value?.access_token||!value?.refresh_token)throw Error('La sesión recibida no es válida.');
    value.expires_at=value.expires_at||Math.floor(Date.now()/1000)+(value.expires_in||3600);save(value);return value;
  }
  async function refresh(){
    if(!session?.refresh_token)throw Error('La sesión venció. Ingresa otra vez.');
    const old=session;
    try{return setSession(await request(authUrl('/token?grant_type=refresh_token'),{method:'POST',body:JSON.stringify({refresh_token:old.refresh_token})}));}
    catch(err){save(null);throw err;}
  }
  async function accessToken(){
    if(!session)throw Error('Inicia sesión para continuar.');
    if(!session.expires_at||session.expires_at<Date.now()/1000+60)await refresh();
    return session.access_token;
  }
  async function user(){
    const token=await accessToken();
    try{return await request(authUrl('/user'),{headers:{Authorization:'Bearer '+token}});}
    catch(err){if(err.status===401){await refresh();return await request(authUrl('/user'),{headers:{Authorization:'Bearer '+session.access_token}});}throw err;}
  }
  async function signUp(email,password,captchaToken){
    if(!captchaToken)throw Error('Completa la verificación anti-bot.');
    return request(authUrl('/signup?redirect_to='+encodeURIComponent(location.origin+'/acceso')),{method:'POST',body:JSON.stringify({email,password,gotrue_meta_security:{captcha_token:captchaToken}})});
  }
  async function signIn(email,password,captchaToken){
    if(!captchaToken)throw Error('Completa la verificación anti-bot.');
    const value=await request(authUrl('/token?grant_type=password'),{method:'POST',body:JSON.stringify({email,password,gotrue_meta_security:{captcha_token:captchaToken}})});
    setSession(value);return value.user;
  }
  async function recover(email,captchaToken){
    if(!captchaToken)throw Error('Completa la verificación anti-bot.');
    return request(authUrl('/recover?redirect_to='+encodeURIComponent(location.origin+'/acceso')),{method:'POST',body:JSON.stringify({email,gotrue_meta_security:{captcha_token:captchaToken}})});
  }
  async function verify(tokenHash,type){
    const result=await request(authUrl('/verify'),{method:'POST',body:JSON.stringify({token_hash:tokenHash,type})});
    if(result?.access_token)setSession(result);
    return result;
  }
  async function updatePassword(password){
    const token=await accessToken();
    return request(authUrl('/user'),{method:'PUT',headers:{Authorization:'Bearer '+token},body:JSON.stringify({password})});
  }
  async function signOut(){
    if(session?.access_token){try{await request(authUrl('/logout'),{method:'POST'});}catch{}}
    save(null);
  }
  async function db(path,options={}){
    const token=await accessToken();
    return request(dataUrl(path),{...options,headers:{...(options.headers||{}),Authorization:'Bearer '+token}});
  }
  function clearSession(){save(null);}
  window.judaAuth={config:cfg,session:()=>session,user,accessToken,signUp,signIn,recover,verify,updatePassword,signOut,db,clearSession,acceptSession:setSession};
})();
