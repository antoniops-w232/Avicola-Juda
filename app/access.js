(() => {
  'use strict';
  const auth=window.judaAuth;
  const $=s=>document.querySelector(s);
  const status=$('#status'),heading=$('#heading'),intro=$('#intro'),tabs=$('#tabs');
  const forms={login:$('#loginForm'),signup:$('#signupForm'),recover:$('#recoverForm'),reset:$('#resetForm')};
  let mode='login',captchaReady=false,scriptReady=false,widgets={};
  function message(text,error=false){status.textContent=text;status.classList.add('show');status.classList.toggle('error',error);}
  function clearMessage(){status.textContent='';status.classList.remove('show','error');}
  function friendly(err){
    const s=(err?.message||'').toLowerCase();
    if(s.includes('email not confirmed'))return 'Primero confirma tu correo desde el mensaje que te enviamos.';
    if(s.includes('invalid login credentials'))return 'El correo o la contraseña no coinciden.';
    if(s.includes('already registered')||s.includes('already been registered'))return 'Ese correo ya tiene una cuenta. Inicia sesión o recupera la contraseña.';
    if(s.includes('password should be')||s.includes('at least 8'))return 'La contraseña debe tener al menos 8 caracteres.';
    if(s.includes('invalid-input-secret') || s.includes('missing-input-secret')) {
      return 'El acceso está temporalmente bloqueado. El administrador debe actualizar la clave secreta de Turnstile en Supabase.';
    }
    if(err?.code==='captcha_failed' || s.includes('captcha')) {
      return 'El servidor no pudo validar la comprobación de Cloudflare. Si el problema persiste, avisa al administrador.';
    }
    if(s.includes('error sending confirmation email'))return 'No se pudo enviar el correo de confirmación.';
    if(err?.status>=500)return 'El servidor no pudo completar la solicitud. Inténtalo de nuevo en un momento.';
    if(s.includes('rate limit')||s.includes('429'))return 'Se hicieron varios intentos. Espera un momento y vuelve a intentarlo.';
    return err?.message||'No se pudo completar la operación. Revisa tu conexión e inténtalo de nuevo.';
  }
  function captchaToken(){
    if(!window.turnstile||widgets[mode]===undefined)return '';
    return window.turnstile.getResponse(widgets[mode])||'';
  }
  function resetCaptcha(){if(window.turnstile&&widgets[mode]!==undefined)window.turnstile.reset(widgets[mode]);}
  function renderCaptcha(){
    const siteKey=auth.config.turnstileSiteKey;
    for(const name of ['login','signup','recover']){
      const host=$('#captcha'+name[0].toUpperCase()+name.slice(1));
      if(!siteKey||siteKey==='PENDIENTE'){
        host.innerHTML='<div class="captcha-note">Falta activar la verificación anti-bot de Cloudflare para habilitar el acceso.</div>';
        continue;
      }
      host.replaceChildren();
      if(scriptReady&&window.turnstile){widgets[name]=window.turnstile.render(host,{sitekey:siteKey,callback:()=>{captchaReady=true;},'expired-callback':()=>{captchaReady=false;},'error-callback':()=>{captchaReady=false;}});}
    }
    if(siteKey&&siteKey!=='PENDIENTE'&&!scriptReady){
      const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
      script.onload=()=>{scriptReady=true;renderCaptcha();};script.onerror=()=>message('No se pudo cargar la verificación anti-bot. Revisa la conexión.',true);document.head.append(script);
    }
  }
  function show(name){
    mode=name;clearMessage();Object.entries(forms).forEach(([key,form])=>form.classList.toggle('active',key===name));
    tabs.classList.toggle('hidden',name==='recover'||name==='reset');
    tabs.querySelectorAll('[data-mode]').forEach(button=>button.classList.toggle('active',button.dataset.mode===name));
    const copy={login:['Bienvenido','Ingresa a tu cuenta para continuar.'],signup:['Crea tu cuenta','Registra tu correo y confirma que puedes recibir mensajes.'],recover:['Recupera tu acceso','Te enviaremos un enlace para crear una nueva contraseña.'],reset:['Cambia tu contraseña','Elige una contraseña nueva para proteger tu cuenta.']};
    heading.textContent=copy[name][0];intro.textContent=copy[name][1];renderCaptcha();
  }
  tabs.addEventListener('click',e=>{const btn=e.target.closest('[data-mode]');if(btn)show(btn.dataset.mode);});
  document.addEventListener('click',e=>{const btn=e.target.closest('[data-mode]');if(btn&&!tabs.contains(btn))show(btn.dataset.mode);});
  async function submit(form,fn){
    const button=form.querySelector('button[type="submit"]');button.disabled=true;clearMessage();
    try{await fn();}catch(err){message(friendly(err),true);resetCaptcha();}finally{button.disabled=false;}
  }
  forms.login.addEventListener('submit',e=>{e.preventDefault();submit(forms.login,async()=>{
    const email=$('#loginEmail').value.trim(),password=$('#loginPassword').value;
    await auth.signIn(email,password,captchaToken());location.replace('/');
  });});
  forms.signup.addEventListener('submit',e=>{e.preventDefault();submit(forms.signup,async()=>{
    const email=$('#signupEmail').value.trim(),password=$('#signupPassword').value;
    if(password.length<8)throw Error('La contraseña debe tener al menos 8 caracteres.');
    if(password!==$('#signupConfirm').value)throw Error('Las contraseñas no coinciden.');
    const result=await auth.signUp(email,password,captchaToken());resetCaptcha();
    if(result?.access_token){message('Correo registrado. Ya puedes ingresar.');setTimeout(()=>location.replace('/'),900);return;}
    message('Revisa tu correo y abre el enlace de verificación para activar tu cuenta. Si no lo ves, revisa también la carpeta de spam.');
  });});
  forms.recover.addEventListener('submit',e=>{e.preventDefault();submit(forms.recover,async()=>{
    await auth.recover($('#recoverEmail').value.trim(),captchaToken());resetCaptcha();
    message('Si el correo corresponde a una cuenta, recibirás un enlace para restablecer la contraseña. Revisa también spam.');
  });});
  forms.reset.addEventListener('submit',e=>{e.preventDefault();submit(forms.reset,async()=>{
    const password=$('#resetPassword').value;
    if(password.length<8)throw Error('La contraseña debe tener al menos 8 caracteres.');
    if(password!==$('#resetConfirm').value)throw Error('Las contraseñas no coinciden.');
    await auth.updatePassword(password);await auth.signOut();show('login');message('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
  });});
  async function handleEmailLink(){
    const hash=new URLSearchParams(location.hash.replace(/^#/,''));
    const accessToken=hash.get('access_token'),refreshToken=hash.get('refresh_token'),hashType=hash.get('type');
    if(accessToken&&refreshToken){
      auth.acceptSession({access_token:accessToken,refresh_token:refreshToken,expires_in:Number(hash.get('expires_in')||3600),token_type:hash.get('token_type')||'bearer',user:null});
      history.replaceState(null,'',location.pathname+location.search);if(hashType==='recovery'){show('reset');message('Verificación correcta. Ahora crea tu contraseña nueva.');}else{message('Correo verificado. Abriendo tu cuenta.');setTimeout(()=>location.replace('/'),700);}return true;
    }
    const query=new URLSearchParams(location.search),tokenHash=query.get('token_hash'),type=query.get('type');
    if(tokenHash&&type){
      try{
        await auth.verify(tokenHash,type);history.replaceState(null,'',location.pathname);
        if(type==='recovery'){show('reset');message('Verificación correcta. Ahora crea tu contraseña nueva.');}
        else if(auth.session()?.access_token){message('Correo verificado. Abriendo tu cuenta.');setTimeout(()=>location.replace('/'),700);}
        else{show('login');message('Correo verificado. Ya puedes iniciar sesión.');}
      }catch(err){history.replaceState(null,'',location.pathname);show('login');message('No se pudo validar el enlace. Puede haber vencido; solicita uno nuevo.',true);}
      return true;
    }
    const error=query.get('error_description');if(error){show('login');message(decodeURIComponent(error.replaceAll('+',' ')),true);history.replaceState(null,'',location.pathname);return true;}
    return false;
  }
  handleEmailLink().then(async handled=>{
    if(handled||mode==='reset'||mode==='recover')return;
    if(auth.session()?.access_token){try{await auth.user();location.replace('/');}catch{auth.clearSession();}}
  });
  show('login');
  if(location.hash==='#recover'){history.replaceState(null,'',location.pathname);show('recover');}
})();
