'use strict';
const $=q=>document.querySelector(q);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',truck:'M2 5h12v12H2z M14 9h4l4 4v4h-8 M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',store:'M3 9l2-6h14l2 6 M3 9v2a3 3 0 0 0 5 2 3 3 0 0 0 4 0 3 3 0 0 0 4 0 3 3 0 0 0 5-2V9z M5 14v7h14v-7 M10 21v-5h4v5',wallet:'M3 6h15v3 M3 7V5l13-3v4 M3 8h18v12H3z M16 12h5v4h-5z',calendar:'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4',backup:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',upload:'M12 16V3 M7 8l5-5 5 5 M3 16v5h18v-5',plus:'M12 4v16 M4 12h16',scale:'M4 8h16l2 12H2z M8 8a4 4 0 0 1 8 0 M12 8l2-2',ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M15 6v2 M15 11v2 M15 16v2',coins:'M3 8c0-5 16-5 16 0s-16 5-16 0 M3 8v5c0 4 10 5 15 2 M3 13v4c0 4 9 5 15 2',file:'M5 2h9l5 5v15H5z M14 2v6h5 M8 12h8 M8 16h8'};
const ic=k=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const money=n=>'S/ '+(n/100).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const kg=n=>n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateFmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString('es-PE',{day:'numeric',month:'long',year:'numeric'}):'';
const short=d=>d.split('-').reverse().join('/');
const hm=v=>v?.slice(0,5)||'—';
const dtNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const tmNow=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'America/Lima',hour:'2-digit',minute:'2-digit'}).format(new Date());
const navItems=[['resumen','Resumen','grid'],['despachos','Despachos','truck'],['mercados','Clientes y mercados','store'],['caja','Caja y pagos','wallet'],['boletas','Cuentas y boletas','file']];
let S,db,view='resumen',day,filter={q:'',market:'',status:'',all:false,page:0},cashTab='jornada',pendingImport=null,chosenFile='',timer,locked=false;
const dialog=$('#modal');
function say(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),5400);}
function pop(title,body,tag='Avícola Judá'){
 $('#dialogtitle').textContent=title;$('#dialogtag').textContent=tag;$('#dialogbody').innerHTML=body;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
function errorUI(e){let text=e.message||String(e);if(dialog.open){let el=$('#dialogErr');if(!el){el=document.createElement('div');el.id='dialogErr';el.className='error';el.setAttribute('role','alert');$('#dialogbody').prepend(el);}el.textContent=text;dialog.scrollTop=0;}else say(text);}
async function change(mut,ok,after,saveDay=day,{retryImport=false,resetLedger=false}={}){
 if(locked)return;
 locked=true;
 const save=async()=>{
  const next=resetLedger?{...empty(),weeklies:[]}:structuredClone(S);
  const result=mut(next);
  if(retryImport && result.added===0 && !result.updated)return false;
  next.date=saveDay;
  await saveAtomic(next,S.revision);
  S=next;
  return true;
 };
 try{
  if(!db)throw Error('Espera a que se conecte tu cuenta antes de guardar cambios.');
  let wrote;
  for(let attempt=0;;attempt++){
   try{wrote=await save();break;}
   catch(e){
    if(!(e instanceof LedgerConflict)||!retryImport||attempt>=2)throw e;
    S=(await getSaved())||{...empty(),date:day};
   }
  }
  if(dialog.open)dialog.close();
  if(after)after();
  render();connection('Sincronizado');
  if(ok)say(wrote?ok:'Los registros de este archivo ya estaban guardados.');
 }catch(e){
  if(db){
   try{
    const latest=await getSaved();
    if(latest && latest.revision!==S.revision){S=latest;if(!retryImport&&dialog.open)dialog.close();}
    render();
    if(retryImport && dialog.open && pendingImport)previewImport();
   }catch{}
  }
  errorUI(e);
 }finally{locked=false;}
}
const who=t=>identity(t.raw,S.aliases);
const keyWho=t=>{let i=who(t);return norm(i.market)+'|'+norm(i.name);};
const markets=()=>[...new Set(S.tickets.map(t=>who(t).market))].sort((a,b)=>a.localeCompare(b,'es'));
const txDay=()=>S.tickets.filter(t=>t.date===day);
const pDay=()=>S.receipts.filter(p=>p.date===day&&!p.void);
function getGroup(ts,key){const g=new Map();for(const t of ts){const k=key(t);if(!g.has(k))g.set(k,[]);g.get(k).push(t);}return [...g.entries()];}
const orderTs=ts=>ts.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.lines[0].time.localeCompare(a.lines[0].time)||b.no.localeCompare(a.no,undefined,{numeric:true}));
function button(action,txt,key='',cls='btn small'){return `<button class="${cls}" data-action="${action}" data-key="${esc(key)}">${txt}</button>`;}
const tag=(text,cls='')=>`<span class="tag ${cls}">${esc(text)}</span>`;
const emptyMsg=t=>'<div class="empty">'+t+'</div>';
const panel=(title,body,action='',sub='')=>`<section class="panel"><div class="panelhead"><div><h2>${title}</h2>${sub?'<div class="sub">'+sub+'</div>':''}</div>${action}</div>${body}</section>`;
const stat=(title,value,desc,icon,feature=false)=>`<div class="kpi ${feature?'feature':''}"><div class="klabel">${ic(icon)}${title}</div><div class="value">${value}</div><div class="ksub">${desc}</div></div>`;
const opt=(v,l,selected=false)=>`<option value="${esc(v)}" ${selected?'selected':''}>${esc(l)}</option>`;
function table(headers,rows){return `<div class="scroll"><table class="tbl"><thead><tr>${headers.map(h=>'<th scope="col" class="'+(h[0]==='!'?'num':'')+'">'+esc(h.replace(/^!/,''))+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;}
const td=(text,cls='')=>'<td class="'+cls+'">'+text+'</td>';
function ticketStatus(t){const bal=left(S,t);return bal===0?tag('Pagado','ok'):bal===billed(t)?tag('Por cobrar','gold'):tag('Abono parcial','grey');}
function ticketTable(ts,full=false){
 if(!ts.length)return emptyMsg('No se encontraron despachos con estos filtros.');
 return table(full?['Ticket y fecha','Cliente','Mercado','Hora','!Gallinas','!Peso cobro (kg)','!Promedio kg/gallina','!P. pelado (kg)','!Importe','!Saldo','Estado']:['Ticket','Cliente','Mercado','Hora','!Importe','Estado'],ts.map(t=>{
  let i=who(t),ls=t.lines,qty=sum(ls,l=>l.qty),weight=sum(ls,l=>l.live);return `<tr data-action="ticket" data-key="${esc(t.key)}">`+td(button('ticket',esc(ticketRef(t)),t.key,'textbtn')+(full?'<small class="sub">'+short(t.date)+'</small>':''))+td(esc(i.name),'name')+td(esc(i.market))+td(hm(ls[0].time)+(full?'':'<small class="sub">'+kg(weight/qty)+' kg/gallina</small>'))+(full?td(qty,'num')+td(kg(weight),'num')+td(kg(weight/Math.max(1,qty)),'num')+td(t.kind==='viva'?'—':kg(sum(ls,l=>l.net)),'num'):'')+td(money(billed(t)),'num name')+(full?td(money(left(S,t)),'num'):'')+td(ticketStatus(t))+'</tr>';
 }));
}
function cashInfo(){
 const ps=pDay(),cash=sum(ps,p=>p.cash),yape=sum(ps,p=>p.yape),expenses=sum(S.expenses.filter(x=>x.date===day),x=>x.amount);return {cash,yape,expenses,total:cash+yape,net:cash-expenses};
}
const cashRow=(t,v,cls='')=>`<div class="cashrow ${cls}"><span>${t}</span><strong>${v}</strong></div>`;
function overview(){
 const ts=txDay(),c=cashInfo(),ls=ts.flatMap(t=>t.lines),gs=getGroup(ts,t=>who(t).market).map(([m,ts])=>[m,sum(ts,billed)]).sort((a,b)=>b[1]-a[1]);
 const keys=new Set(ts.map(t=>t.key)),total=sum(ts,billed);
 const collected=sum(S.receipts.filter(p=>!p.void),p=>sum(p.alloc.filter(a=>keys.has(a.key)),a=>a.cents));
 const pending=sum(ts,t=>left(S,t)),percent=total?((total-pending)*100/total).toLocaleString('es-PE',{maximumFractionDigits:2}):0;
 const types=getGroup(ts,t=>t.kind==='viva'?'Gallina viva':'Gallina pelada').sort((a,b)=>sum(b[1],billed)-sum(a[1],billed));
 const products=types.map(([name,tickets])=>{const lines=tickets.flatMap(t=>t.lines),qty=sum(lines,l=>l.qty),weight=sum(lines,l=>l.live);return '<div class="product-line"><span>'+name+'<small>'+qty+' gallinas · '+kg(weight)+' kg · promedio '+kg(weight/Math.max(1,qty))+' kg/gallina</small></span><b>'+money(sum(tickets,billed))+'</b></div>';}).join('');
 const collection='<section class="collection-panel"><div class="collection-copy"><h2>Cobranza de los despachos</h2><strong>'+money(pending)+'</strong><span>Saldo pendiente de la jornada seleccionada</span></div><div class="collection-progress"><div><b>'+percent+'% cobrado</b><span>'+money(collected)+' aplicado</span></div><progress value="'+(total?collected:0)+'" max="'+(total||1)+'">'+percent+'%</progress>'+button('nav','Ver cuentas de clientes','boletas','collection-link')+'</div></section>';
 const unmatched=pDay().filter(p=>!p.other&&free(p)>0).length;
 const linkCash=unmatched?'<div class="reconcile">'+button('reconcile','Conciliar '+unmatched+' cobros','','textbtn')+'</div>':'';
 const bars=gs.slice(0,5).map(([m,n])=>`<button class="barrow" data-action="group" data-key="${esc(m)}"><span>${esc(m)}</span><span class="track"><span class="barfill" style="width:${gs[0][1]?100*n/gs[0][1]:0}%"></span></span><b>${money(n)}</b></button>`).join('');
 return collection+'<div class="kpis">'+stat('Total despachado',money(total),ts.length+' tickets de despacho','ticket',true)+stat('Cobros registrados',money(c.total),pDay().length+(pDay().length===1?' pago de la jornada':' pagos de la jornada'),'wallet')+stat('Gallinas despachadas',sum(ls,l=>l.qty).toLocaleString('es-PE'),kg(sum(ls,l=>l.live))+' kg de peso de cobro','scale')+'</div><div class="split">'+panel('Despachos por mercado',bars?'<div class="bars">'+bars+'</div>':emptyMsg('Todavía no hay despachos en esta jornada.'),button('nav','Ver todos','mercados','textbtn'),'Mayores importes de la jornada')+panel('Caja de la jornada','<div class="cashrows">'+cashRow('Efectivo recibido',money(c.cash))+cashRow('Yape recibido',money(c.yape))+cashRow('Gastos en efectivo',money(c.expenses))+cashRow('Efectivo neto',money(c.net),'total')+'</div>'+linkCash,button('nav','Ver caja','caja','textbtn'))+'</div>'+(products?'<div class="product-strip">'+products+'</div>':'')+panel('Últimos despachos',ticketTable(orderTs(ts).slice(0,6)),button('nav','Ver despachos','despachos','textbtn'));
}
function pager(count){
 const pages=Math.max(1,Math.ceil(count/35));filter.page=Math.min(filter.page,pages-1);if(pages===1)return '';
 return `<div class="pagebtns"><button class="btn small" data-action="prev" ${filter.page===0?'disabled':''}>Anterior</button>${filter.page+1} de ${pages}<button class="btn small" data-action="next" ${filter.page===pages-1?'disabled':''}>Siguiente</button></div>`;
}
function filterBar(kind){
 return `<div class="filters"><label>Buscar<input id="query" type="search" placeholder="${kind==='despachos'?'Nombre o ticket':'Nombre del cliente'}" value="${esc(filter.q)}"></label><label>Mercado<select id="marketFilter">${opt('','Todos los mercados')+markets().map(m=>opt(m,m,m===filter.market)).join('')}</select></label>${kind==='despachos'?'<label>Estado<select id="statusFilter">'+[['','Todos'],['open','Con saldo'],['done','Pagado']].map(([a,b])=>opt(a,b,a===filter.status)).join('')+'</select></label>':''}<label>Periodo<select id="periodFilter">${opt('day','Jornada seleccionada',!filter.all)+opt('all','Todo el historial',filter.all)}</select></label></div>`;
}
function filteredTs(){
 const ts=filter.all?S.tickets:txDay();return orderTs(ts.filter(t=>{let i=who(t),b=left(S,t);return (!filter.market||filter.market===i.market)&&(!filter.q||norm([i.name,t.no,t.raw].join(' ')).includes(norm(filter.q)))&&(!filter.status||(filter.status==='done'?b===0:b>0));}));
}
function refreshFiltered(){
 const list=filteredTs();let content;
 if(view==='despachos'){const p=pager(list.length);content=ticketTable(list.slice(filter.page*35,filter.page*35+35),true)+p+`<div class="summaryline">${list.length} tickets · Despachado ${money(sum(list,billed))} · Saldo de estos tickets ${money(sum(list,t=>left(S,t)))}</div>`;}
 else{
 const groups=getGroup(list,keyWho).sort((a,b)=>who(a[1][0]).name.localeCompare(who(b[1][0]).name,'es')),p=pager(groups.length);
 content=(groups.length?table(['Cliente','Mercado','!Tickets','!Gallinas','!Peso promedio kg/gallina','!Despachado','!Aplicado','!Saldo'],groups.slice(filter.page*35,filter.page*35+35).map(([k,ts])=>{const i=who(ts[0]),v=sum(ts,billed),b=sum(ts,t=>left(S,t)),ls=ts.flatMap(t=>t.lines),qty=sum(ls,l=>l.qty),weight=sum(ls,l=>l.live);return '<tr>'+td(button('client',esc(i.name),k,'textbtn'))+td(esc(i.market))+td(ts.length,'num')+td(qty,'num')+td(kg(weight/Math.max(1,qty)),'num')+td(money(v),'num')+td(money(sum(ts,t=>paid(S,t.key))),'num')+td(money(b),'num name')+'</tr>';})):emptyMsg('No hay clientes para esta selección.'))+p;
 }
 $('#filtered').innerHTML=content;
 if(view==='despachos'&&$('#returnList'))$('#returnList').innerHTML=returnsPanel();
}
function marketsPage(){
 const gs=getGroup(filter.all?S.tickets:txDay(),t=>who(t).market).sort((a,b)=>sum(b[1],billed)-sum(a[1],billed));return (gs.length?'<div class="groupgrid">'+gs.map(([m,ts])=>{const ls=ts.flatMap(t=>t.lines),qty=sum(ls,l=>l.qty),weight=sum(ls,l=>l.live);return `<button class="marketcard ${filter.market===m?'sel':''}" data-action="pick-market" data-key="${esc(m)}"><strong>${esc(m)}</strong><span>${money(sum(ts,billed))}</span><small>${ts.length} tickets · ${qty} gallinas · prom. ${kg(weight/Math.max(1,qty))} kg/gallina</small></button>`;}).join('')+'</div>':'')+panel('Cuentas por cliente',filterBar('mercados')+'<div id="filtered"></div>');
}
function dailyMovements(receipts){
 const rows=txDay().map(t=>{
  const client=who(t);
  const qty=sum(t.lines,l=>l.qty),weight=sum(t.lines,l=>l.live);
  return {time:t.lines[0].time,action:'ticket',key:t.key,name:client.name,detail:ticketRef(t)+' · '+client.market+' · '+qty+' gallinas · promedio '+kg(weight/Math.max(1,qty))+' kg/gallina',sale:billed(t)};
 });
 for(const p of receipts)rows.push({time:p.time,action:'receipt',key:p.id,name:p.raw,detail:paymentLabel(p),payment:p.cash+p.yape,other:p.other});
 if(!rows.length)return emptyMsg('Sin despachos ni pagos registrados el '+short(day)+'.');
 rows.sort((a,b)=>b.time.localeCompare(a.time));
 return table(['Hora','Movimiento','Cliente','!Venta','!Cobro'],rows.map(r=>{
  const sale=r.action==='ticket';
  return '<tr>'+td(hm(r.time))+td(tag(sale?'Despacho':r.other?'Otro ingreso':'Pago',sale?'grey':'ok'))+
   td(button(r.action,esc(r.name),r.key,'textbtn')+'<small class="sub">'+esc(r.detail)+'</small>')+
   td(sale?money(r.sale):'—','num')+td(sale?'—':money(r.payment),'num')+'</tr>';
 }));
}
function cashPage(){
 const ps=pDay(),c=cashInfo(),ex=S.expenses.filter(x=>x.date===day),notes=S.notes.filter(x=>x.date===day);
 const pending=ps.filter(p=>free(p)>0&&!p.other),current=cashTab==='pendientes'?pending:ps;
 const taps=[['jornada','Despachos y pagos'],['ingresos','Cobros ('+ps.length+')'],['pendientes','Por conciliar ('+pending.length+')'],['gastos','Gastos ('+ex.length+')'],['notas','Notas ('+notes.length+')']];
 let body;
 if(cashTab==='jornada')body=dailyMovements(ps);
 else if(cashTab==='gastos'){body=ex.length?table(['Concepto','Hora','!Importe'],ex.map(x=>'<tr>'+td(esc(x.desc))+td(hm(x.time))+td(money(x.amount),'num name')+'</tr>')):emptyMsg('Sin gastos registrados.');}
 else if(cashTab==='notas'){body=notes.length?table(['Anotación original','Fila de Excel'],notes.map(x=>'<tr>'+td(esc(x.text))+td(x.row??'—')+'</tr>')):emptyMsg('No hay notas sin importe.');}
 else {body=current.length?table(['Nombre anotado','Hora','!Efectivo','!Yape','!Sin aplicar','Estado'],current.slice().sort((a,b)=>b.time.localeCompare(a.time)).map(p=>'<tr data-action="receipt" data-key="'+esc(p.id)+'">'+td(button('receipt',esc(p.raw),p.id,'textbtn'))+td(hm(p.time))+td(money(p.cash),'num')+td(money(p.yape),'num')+td(money(p.other?0:free(p)),'num')+td(p.other?tag('Otro ingreso','grey'):free(p)===0?tag('Aplicado','ok'):p.alloc.length?tag('Parcial','gold'):tag('Por conciliar','gold'))+'</tr>')):emptyMsg('Sin cobros para esta selección.');}
 return '<div class="kpis">'+stat('Cobros registrados',money(c.total),ps.length+' cobros de la jornada','wallet',true)+stat('Efectivo neto',money(c.net),'Efectivo recibido menos gastos','coins')+stat('Yape recibido',money(c.yape),'Ingresos por billetera digital','wallet')+'</div><div class="tabs">'+taps.map(([k,t])=>button('tab',esc(t),k,'tab '+(cashTab===k?'on':''))).join('')+'</div>'+panel(cashTab==='jornada'?'Despachos y pagos del '+short(day):cashTab==='gastos'?'Gastos en efectivo':cashTab==='notas'?'Notas de las anotaciones':'Movimientos de caja',body,button('expense','Registrar gasto','','textbtn'),cashTab==='pendientes'?'Selecciona un cobro para aplicarlo a uno o más tickets.':'');
}
function render(){
 document.body.classList.toggle('account-screen',view==='boletas');
 $('#datePick').value=day;$('#nav').innerHTML=navItems.map(([k,t,i])=>button('nav',ic(i)+'<span class="navlong">'+t+'</span><span class="navshort">'+({mercados:'Mercados',caja:'Caja',boletas:'Boletas'}[k]||t)+'</span>',k,'navbtn '+(k===view?'active':''))).join('');$('#crumb').textContent=navItems.find(x=>x[0]===view)[1];
 $('#title').textContent={resumen:'Resumen de jornada',despachos:'Despachos',mercados:'Clientes y mercados',caja:'Caja y pagos',boletas:'Cuentas y boletas'}[view];$('#subtitle').textContent={resumen:dateFmt(day),despachos:'Pesajes, importes y saldos por ticket.',mercados:'Cuentas de clientes agrupadas por mercado.',caja:'Cobros, gastos y conciliación de la jornada.',boletas:'Historial de ventas, abonos y saldos de cada cliente.'}[view];
 $('#view').innerHTML=view==='boletas'?accountPage():view==='resumen'?overview():view==='caja'?cashPage():view==='mercados'?marketsPage():'<div id="returnList"></div>'+panel('Registro de despachos',filterBar('despachos')+'<div id="filtered"></div>','','El saldo se actualiza al aplicar cobros al ticket.');
 if(view==='despachos'||view==='resumen'){
  const link=document.createElement('a');link.className='btn';link.href='/reportes?fecha='+encodeURIComponent(day);link.textContent='Reporte por mercado';
  $('#view').prepend(link);
 }
 if(['despachos','mercados'].includes(view))refreshFiltered();
 if(view==='resumen')showStart();
}
function move(v,m=''){const route=v==='muestra'?'muestra':v;
 if(v==='muestra'||v==='boletas'){const demo=v==='muestra';if(accountUI.demo!==demo){accountUI.client='';accountUI.document=demo?'S-0001':'';accountUI.section='mov';accountUI.demo=demo;}v='boletas';}
 if(!navItems.some(n=>n[0]===v))v='resumen';view=v;filter={q:'',market:m,status:'',all:false,page:0};if(location.hash!=='#'+(route==='muestra'?route:v))history.replaceState(null,'','#'+(route==='muestra'?route:v));render();window.scrollTo(0,0);}

