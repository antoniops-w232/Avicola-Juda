'use strict';
const accountUI={demo:false,client:'',section:'mov',document:'',draft:null};
let simulated;
const oneDay=86400000;
const dayPlus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*oneDay).toISOString().slice(0,10);
function exampleLedger(){
 const s=empty();
 const rows=[['06','07:15','001',10,20,2,22,9,19800],['07','08:10','002',20,40,4,44,9,39600],['08','09:15','003',9,18,1.8,19.8,9.5,18810],['09','10:00','004',10,22,2,24,9,21600]];
 s.tickets=rows.map(([d,h,no,qty,net,merma,live,price,amount])=>({date:'2026-11-'+d,no,key:'2026-11-'+d+'#'+no,raw:'CLIENTE DE PRUEBA PERLA',lines:[{item:1,qty,net,merma,live,price,amount,time:h+':00',product:'Gallina pelada',status:'*'}]}));
 s.receipts=[['06','11:10',19800,0,0],['08','14:30',0,20000,1],['09','12:00',5000,0,1]].map(([d,h,c,y,idx],i)=>({id:'demo-'+i,date:'2026-11-'+d,time:h+':00',raw:'Cliente de prueba',cash:c,yape:y,source:'Ejemplo',alloc:[{key:s.tickets[idx].key,cents:c+y}]}));
 s.weeklies=[{id:'S-0001',start:'2026-11-06',end:'2026-11-12',created:'2026-11-12',keys:s.tickets.map(t=>t.key),name:'Cliente de prueba',market:'Perla'}];
 return s;
}
function accountState(){if(!accountUI.demo)return S;return simulated??=exampleLedger();}
function accountId(t,s){
 const i=identity(t.raw,s.aliases);
 return /^CONTADO(?:\s+\d+)?$/i.test(i.name)?'CONTADO|'+t.key:norm(i.market)+'|'+norm(i.name);
}
function clientPhone(s,id){
 const phone=s.contacts?.find(c=>c.id===id)?.phone;
 return validClientPhone(phone)?phone:'';
}
function assignClientIdentity(s,t,classification){
 const previous=accountId(t,s),raw=norm(t.raw);
 const oldAccount=s.tickets.filter(row=>accountId(row,s)===previous);
 const contact=s.contacts?.find(c=>c.id===previous);
 const aliases={...s.aliases,[raw]:classification};
 s.aliases=aliases;
 const next=accountId(t,s);
 if(!contact||previous===next||oldAccount.some(row=>accountId(row,s)!==next))return;
 const oldKeys=new Set(oldAccount.map(row=>row.key));
 if(!s.tickets.some(row=>!oldKeys.has(row.key)&&accountId(row,s)===next)&&!clientPhone(s,next))contact.id=next;
}
function editClientPhone(d=null){
 const {s,ts,i}=accountContext();
 if(accountUI.demo||!ts.length)return;
 const id=accountId(ts[0],s),phone=clientPhone(s,id);
 pop('Celular del cliente',`<form id="clientPhoneForm" class="form">
  <label>Celular de WhatsApp<input name="phone" type="tel" maxlength="32" autocomplete="off" value="${esc(phone?'+'+phone:'')}" placeholder="9 dígitos para Perú" required></label>
  <p class="sub">Para números de otro país, incluye + y el código de país.</p>
  <div class="btnrow">
  ${d?button('bill-share','Volver a compartir','','btn'):button('close','Cancelar','','btn')}
  ${phone?'<button type="submit" name="remove" class="btn" formnovalidate>Quitar número</button>':''}
  <button type="submit" class="btn primary">Guardar celular</button></div>
 </form>`,i.name+' · '+i.market);
 $('#clientPhoneForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const remove=event.submitter?.name==='remove';
  const value=remove?'':normalizeClientPhone(event.currentTarget.elements.phone.value);
  if(!remove&&!value){errorUI(Error('Ingresa un celular peruano de 9 dígitos que empiece con 9 o un número internacional con +.'));return;}
  await change(next=>{
   if(!next.tickets.some(t=>accountId(t,next)===id))throw Error('La cuenta del cliente cambió. Vuelve a abrirla.');
   next.contacts=(next.contacts||[]).filter(c=>c.id!==id);
   if(value)next.contacts.push({id,phone:value});
  },remove?'Celular retirado.':'Celular guardado.',d?()=>{shareDialog(d).catch(errorUI);}:undefined);
 });
}
function accountContext(){
 const s=accountState(),groups=getGroup(s.tickets,t=>accountId(t,s)).sort((a,b)=>a[0].localeCompare(b[0],'es'));
 if(!groups.some(([k])=>k===accountUI.client))accountUI.client=(groups.find(([k])=>k==='PERLA|CLIENTE DE PRUEBA')||groups[0]||[''])[0];
 const ts=groups.find(([k])=>k===accountUI.client)?.[1]||[];
 const i=ts.length?identity(ts[0].raw,s.aliases):{name:'',market:''};
 const keys=new Set(ts.map(t=>t.key));
 const docs=(s.weeklies||[]).filter(w=>w.keys.every(k=>keys.has(k)));
 return {s,groups,ts,i,keys,docs};
}
const saleId=t=>'V-'+t.key;
const codeOf=t=>(t.kind==='viva'?'VV-':'V-')+t.date.replaceAll('-','')+'-'+t.no;
function makeDoc(ctx,ts,weekly=null){
 const {s}=ctx,ordered=ts.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.lines[0].time.localeCompare(b.lines[0].time)||a.no.localeCompare(b.no));
 if(!ordered.length)return null;
 const keys=new Set(ordered.map(t=>t.key));
 const movements=ledgerRows({s,ts:ordered,keys});
 const lines=ordered.flatMap(t=>t.lines.map(l=>{const piece=isPieceTicket(t),amount=lineCharge(l,t);return {...l,date:t.date,no:t.no,kind:t.kind||'pelada',manual:t.source==='Manual',piece,amount,avgWeight:l.qty?l.live/l.qty:0,priceKg:piece?perKilo(amount,l.live):l.price};}));
 const total=sum(lines,l=>l.amount),paidRaw=sum(movements,m=>m.payment);
 return {demo:accountUI.demo,clientId:accountId(ordered[0],s),weekly:!!weekly,code:weekly?.id||codeOf(ordered[0]),name:weekly?.name||ctx.i.name,market:weekly?.market||ctx.i.market,start:weekly?.start||ordered[0].date,end:weekly?.end||ordered.at(-1).date,created:weekly?.created||ordered[0].date,returns:(s.returns||[]).filter(r=>keys.has(r.target)),lines,movements,total,paid:paidRaw,credit:Math.max(0,paidRaw-total),balance:Math.max(0,total-paidRaw),count:ordered.length,keys:[...keys],qty:sum(lines,l=>l.qty),weight:sum(lines,l=>l.live),average:sum(lines,l=>l.live)/Math.max(1,sum(lines,l=>l.qty))};
}
function selectedDoc(ctx){
 const draft=accountUI.draft;
 if(draft){const keys=new Set(draft.keys);return makeDoc(ctx,ctx.ts.filter(t=>keys.has(t.key)),draft);}
 const weekly=ctx.docs.find(w=>w.id===accountUI.document);
 if(weekly){const keys=new Set(weekly.keys);return makeDoc(ctx,ctx.ts.filter(t=>keys.has(t.key)),weekly);}
 const t=ctx.ts.find(t=>saleId(t)===accountUI.document)||orderTs(ctx.ts)[0];
 if(!t)return null;accountUI.document=saleId(t);return makeDoc(ctx,[t]);
}
function paymentLabel(p){return p.cash&&p.yape?'Efectivo + Yape':p.yape?'Yape':'Efectivo';}
function docStatus(d){return d.balance===0?'Pagado':d.paid?'Abono parcial':'Pendiente';}
function statusTag(d){return tag(docStatus(d),d.balance===0?'ok':'gold');}
function ledgerRows(ctx){
 const movements=ctx.ts.map(t=>({date:t.date,time:t.lines[0].time,kind:'Venta',ref:ticketRef(t)+' · '+sum(t.lines,l=>l.qty)+' gallinas · promedio '+kg(sum(t.lines,l=>l.live)/Math.max(1,sum(t.lines,l=>l.qty)))+' kg/gallina',weight:sum(t.lines,l=>l.live),charge:billed(t),payment:0,id:saleId(t)}));
 const ticketsByKey=new Map(ctx.ts.map(t=>[t.key,t]));
 for(const p of ctx.s.receipts){
  if(p.void)continue;
  const matching=p.alloc.filter(a=>ctx.keys.has(a.key));const n=sum(matching,a=>a.cents);
  if(n>0)movements.push({date:p.date,time:p.time,kind:'Abono',ref:paymentLabel(p)+' · '+matching.map(a=>ticketRef(ticketsByKey.get(a.key))).join(', '),weight:null,charge:0,payment:n});
 }
 movements.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||(a.kind===b.kind?0:a.kind==='Venta'?-1:1));
 let running=0;return movements.map(m=>({...m,balance:running+=m.charge-m.payment}));
}
const dash='—';
const movementHeaders=['Fecha','Movimiento','!Peso cobro kg','!Venta S/','!Abono S/','!Saldo S/'];
function movementAmounts(m){
 return [m.weight===null?dash:kg(m.weight),m.kind==='Venta'?kg(m.charge/100):dash,m.kind==='Abono'?kg(m.payment/100):dash,kg(m.balance/100)];
}
function movementTable(rows,interactive=false){
 return table(movementHeaders,rows.map(m=>{
  const sale=interactive?button('see-doc','Venta',m.id,'textbtn'):'<span class="sale-label">Venta</span>';
  const kind=m.kind==='Venta'?sale:tag('Abono','ok');
  const date=td(short(m.date)+'<small class="sub">'+hm(m.time)+'</small>');
  const movement=td(kind+'<small class="sub">'+esc(m.ref)+'</small>');
  const amounts=movementAmounts(m).map((v,i)=>td(v,i===3?'num name':'num')).join('');
  return '<tr>'+date+movement+amounts+'</tr>';
 }));
}
function historyTable(ctx){
 const docs=ctx.ts.map(t=>({id:saleId(t),d:makeDoc(ctx,[t])})).concat(ctx.docs.map(w=>({id:w.id,d:makeDoc(ctx,ctx.ts.filter(t=>w.keys.includes(t.key)),w)})));
 docs.sort((a,b)=>b.d.created.localeCompare(a.d.created)||Number(b.d.weekly)-Number(a.d.weekly)||b.d.code.localeCompare(a.d.code));
 return table(['Boleta','Fecha','!Gallinas','!Prom. kg/gallina','!Importe','!Pagado','!Saldo','Estado'],docs.map(({id,d})=>'<tr>'+td(button('see-doc',esc(d.code),id,'textbtn')+'<small class="sub">'+(d.weekly?'Semanal':d.lines[0].manual?'Manual':'Por venta')+'</small>')+td(short(d.created))+td(d.qty,'num')+td(kg(d.average),'num')+td(money(d.total),'num')+td(money(d.paid),'num')+td(money(d.balance),'num name')+td(statusTag(d))+'</tr>'));
}
function pieceSummary(d){
 const rows=d.lines.filter(l=>l.piece);
 if(!rows.length)return '';
 const cents=sum(rows,l=>l.amount), weight=sum(rows,l=>l.live);
 const rate=perKilo(cents,weight);
 return rate==null?'Sin peso registrado':money(cents)+' ÷ '+kg(weight)+' kg = aprox. S/ '+kg(rate)+'/kg';
}
function weightLayout(lines){
 return {columns:['Gallinas','Prom. kg/ave','Peso kg','Precio base','Equiv. S/kg','Total S/'],note:'Promedio = peso de cobro dividido entre gallinas.'};
}
function weightValues(l){
 return [String(l.qty),kg(l.avgWeight),kg(l.live),l.price==null?'—':kg(l.price)+(l.piece?'/ave':'/kg'),l.priceKg==null?dash:kg(l.priceKg),kg(l.amount/100)];
}
const missingMerma=d=>d.lines.some(l=>l.kind!=='viva'&&l.merma==null);
function paper(d){
 const layout=weightLayout(d.lines);
 const rows=d.lines.map(l=>'<tr>'+td(short(l.date)+'<small class="sub">'+esc(ticketRef(l))+' · '+hm(l.time)+'</small>'+
  (l.manual?'<small class="sub">'+esc(manualWeightText(l.net,l.live,l.merma))+'</small>':''))+weightValues(l).map((v,i)=>td(v,i===4?'num name':'num')).join('')+'</tr>');
 return `<article class="boleta"><div class="paperhead"><div class="paperbrand"><span class="logoprint">J</span><div><b>Avícola Judá</b><small>E.I.R.L.</small></div></div><span class="paperstate">${statusTag(d)}</span></div><div class="doctitle"><small>${d.demo?'MUESTRA · ':''}CONTROL INTERNO</small><h2>${d.weekly?'Boleta semanal':'Boleta de venta'}</h2><div class="doccode">${esc(d.code)}</div></div><div class="paperwho"><div><small>Cliente / mercado</small><b>${esc(d.name)} · ${esc(d.market)}</b></div><div><small>${d.weekly?'Periodo de despachos':'Fecha del despacho'}</small><b>${short(d.start)}${d.weekly?' – '+short(d.end):''}</b></div></div><div class="paper-movements">${movementTable(d.movements)}</div><div class="totalslip">${cashRow('Gallinas',d.qty)}${cashRow('Peso promedio',kg(d.average)+' kg/gallina')}${cashRow('Importe de venta',money(d.total))}${cashRow('Abonos aplicados',money(d.paid))}${d.credit?cashRow('Saldo a favor',money(d.credit)):''}<div class="finalbalance"><span>Saldo por pagar</span><strong>${money(d.balance)}</strong></div></div>${pieceSummary(d)?'<div class="piecebox"><small>Precio equivalente por kilo</small><strong>'+esc(pieceSummary(d))+'</strong></div>':''}<details open class="weight-detail"><summary>Detalle de pesajes y precios</summary><div class="paperlines">${table(['Fecha / ticket',...layout.columns.map(h=>'!'+h)],rows)}</div><div class="paperfootnote">${esc(layout.note)} ${d.qty} gallinas · ${d.count} ${d.count===1?'despacho':'despachos'}.</div>${missingMerma(d)?'<p class="notice">Falta la merma en algún pesaje guardado.</p>':''}</details>${returnBlock(d.returns||[])}<div class="paperlegal">${d.demo?'Datos de ejemplo · ':''}Documento de control interno · Prototipo sin emisión SUNAT.</div></article>`;
}
function receiptTools(d){
 return '<div class="docactions">'+button('bill-pdf',ic('backup')+'Descargar PDF','','btn')+button('bill-share','Enviar por WhatsApp','','btn primary')+'</div>';
}
function accountPage(){
 const ctx=accountContext();
 const manualButton=accountUI.demo?'':button('book-manual','Agregar boleta','','btn primary');
 if(!ctx.ts.length)return panel('Cuenta del cliente',emptyMsg('Agrega una boleta manual o importa un reporte de pesaje.'),manualButton);
 const full=makeDoc(ctx,ctx.ts),d=selectedDoc(ctx);
 const phone=clientPhone(ctx.s,accountUI.client);
 const phoneButton=accountUI.demo?'':button('client-phone',phone?'Editar celular':'Agregar celular','','btn small');
 const opts=ctx.groups.map(([k,ts])=>{const c=identity(ts[0].raw,ctx.s.aliases);return opt(k,c.name+' · '+c.market+(k.startsWith('CONTADO|')?' · #'+ts[0].no:''),k===accountUI.client);}).join('');
 return `<div class="bookbar"><label>Cliente y mercado<select id="accountPick">${opts}</select></label><div class="btnrow">${button('account-mode',accountUI.demo?'Volver a mis cuentas':'Ver ejemplo semanal','','btn small')}${button('weekly','Armar boleta semanal','','btn')}${manualButton}</div></div>${accountUI.demo?'<div class="demo-strip">Estás viendo un ejemplo de Cliente de prueba. Los abonos y despachos de esta vista son de prueba.</div>':''}<div class="accountstats"><div class="acctstat feature"><small>Saldo pendiente</small><b>${money(full.balance)}</b>${full.credit?'<small>A favor: '+money(full.credit)+'</small>':''}</div><div class="acctstat"><small>Total vendido</small><b>${money(full.total)}</b></div><div class="acctstat"><small>Peso promedio</small><b>${kg(full.average)} kg/ave</b></div><div class="acctstat"><small>Total abonado</small><b>${money(full.paid)}</b></div></div><div class="booklayout"><section class="bookmain"><div class="bookhead"><div><small>Cuenta corriente</small><h2>${esc(ctx.i.name)}</h2><p>Mercado ${esc(ctx.i.market)}</p>${phone?'<p>WhatsApp +'+esc(phone)+'</p>':''}</div><div class="btnrow">${phoneButton}${button('account-pay','Registrar abono','','btn small')}</div></div><div class="booktabs">${button('book-tab','Movimientos','mov',accountUI.section==='mov'?'booktab active':'booktab')}${button('book-tab','Historial de boletas','docs',accountUI.section==='docs'?'booktab active':'booktab')}</div>${accountUI.section==='mov'?movementTable(ledgerRows(ctx),true):historyTable(ctx)}${returnBlock(full.returns)}<p class="bookhint">${accountUI.section==='mov'?'El saldo acumula las ventas y descuenta los abonos aplicados en cada fecha.':'Cada venta tiene su boleta. Una boleta semanal agrupa las ventas elegidas y conserva sus importes originales.'}</p></section><section class="bookpreview"><div class="previewheading"><h2>Vista de la boleta</h2>${button('bill-expand','Ampliar','','textbtn')}</div>${paper(d)}${receiptTools(d)}</section></div>`;
}
function showAccount(t,showSale=false){
 if(dialog.open)dialog.close();accountUI.demo=false;accountUI.client=accountId(t,S);accountUI.draft=null;accountUI.document=showSale?saleId(t):'';accountUI.section=showSale?'docs':'mov';move('boletas');
}
function showWeekly(){
 const ctx=accountContext(),latest=orderTs(ctx.ts)[0].date,end=latest,start=dayPlus(end,-6);
 pop('Armar boleta semanal',`<form class="form" id="weeklyForm"><p class="callout">${esc(ctx.i.name)} · ${esc(ctx.i.market)}. Elige hasta siete días y marca los despachos que quieres reunir.</p><div class="two"><label>Desde<input required name="start" type="date" value="${start}"></label><label>Hasta<input required name="end" type="date" value="${end}"></label></div><div id="weekOptions"></div>${formEnd('Guardar boleta semanal')}</form>`,'Cuenta del cliente');updateWeekOptions();
}
function updateWeekOptions(){
 const f=$('#weeklyForm');if(!f)return;const {start,end}=scopedForm(f);const ctx=accountContext();
 const ok=dateCell(start)&&dateCell(end)&&end>=start&&end<=dayPlus(start,6);
 const ts=ok?orderTs(ctx.ts.filter(t=>t.date>=start&&t.date<=end)).reverse():[];
 $('#weekOptions').innerHTML=!ok?'<div class="notice">Elige un periodo de uno a siete días.</div>':ts.length?'<div class="weeklychecks">'+ts.map(t=>{const qty=sum(t.lines,l=>l.qty),weight=sum(t.lines,l=>l.live);return `<label><input type="checkbox" name="sale" value="${esc(t.key)}" checked><span>${short(t.date)} · ${esc(ticketRef(t))} <small>${qty} gallinas · ${kg(weight/Math.max(1,qty))} kg promedio · ${kg(weight)} kg total</small></span><b>${money(billed(t))}</b></label>`;}).join('')+'</div>':emptyMsg('Este cliente no tiene despachos en ese periodo.');
 f.querySelector('[type=submit]').disabled=!ts.length;
}
async function bookChange(mut,msg,after){
 if(!accountUI.demo){await change(mut,msg,after);return;}
 const next=structuredClone(accountState());mut(next);simulated=next;if(dialog.open)dialog.close();if(after)after();render();say(msg+' · Ejemplo');
}
function accountPay(){
 const ctx=accountContext(),pending=ctx.ts.filter(t=>left(ctx.s,t)>0);if(!pending.length){say('La cuenta está pagada.');return;}
 const date=accountUI.demo?orderTs(ctx.ts)[0].date:[day,orderTs(ctx.ts)[0].date].sort().at(-1);
 pop('Registrar abono a la cuenta',`<form class="form" id="accountPayForm"><div class="notice info">${esc(ctx.i.name)} · ${esc(ctx.i.market)}. Saldo de la cuenta: <b>${money(sum(pending,t=>left(ctx.s,t)))}</b></div><div class="two"><label>Fecha del abono<input type="date" name="date" value="${date}" required></label><label>Hora<input type="time" name="time" value="${tmNow()}" required></label></div><div class="two"><label>Efectivo (S/)<input name="cash" inputmode="decimal" placeholder="0.00"></label><label>Yape (S/)<input name="yape" inputmode="decimal" placeholder="0.00"></label></div><div class="sub">El abono se aplica primero a las ventas pendientes más antiguas hasta la fecha del pago.</div>${formEnd('Guardar abono')}</form>`,'Cuenta corriente');
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!['weeklyForm','accountPayForm'].includes(f.id))return;e.preventDefault();
 try{
 const ctx=accountContext(),v=scopedForm(f);
 if(f.id==='weeklyForm'){
  const keys=new FormData(f).getAll('sale').sort();
  if(!dateCell(v.start)||!dateCell(v.end)||v.end<v.start||v.end>dayPlus(v.start,6)||!keys.length||keys.some(k=>!ctx.ts.some(t=>t.key===k&&t.date>=v.start&&t.date<=v.end)))throw Error('Selecciona los despachos del cliente dentro de un periodo de hasta siete días.');
  const same=ctx.docs.find(w=>w.start===v.start&&w.end===v.end&&JSON.stringify([...w.keys].sort())===JSON.stringify(keys));
  if(same){dialog.close();accountUI.document=same.id;accountUI.section='docs';render();say('Se abrió la boleta que ya estaba guardada.');return;}
  let id;await bookChange(s=>{s.weeklies??=[];const n=s.weeklies.reduce((v,w)=>Math.max(v,Number(w.id.slice(2))||0),0)+1;id='S-'+String(n).padStart(4,'0');s.weeklies.push({id,start:v.start,end:v.end,created:dtNow(),keys,name:ctx.i.name,market:ctx.i.market});},'Boleta semanal guardada.',()=>{accountUI.document=id;accountUI.section='docs';});
 }else{
  const cash=inputMoney(v.cash),yape=inputMoney(v.yape),amt=cash+yape;
  if(!amt||!dateCell(v.date)||!timeCell(v.time))throw Error('Completa la fecha, la hora y el importe del abono.');
  await bookChange(s=>{const eligible=orderTs(s.tickets.filter(t=>ctx.keys.has(t.key)&&t.date<=v.date&&left(s,t)>0)).reverse();let rest=amt;const alloc=[];
   for(const t of eligible){const cents=Math.min(rest,left(s,t));if(cents)alloc.push({key:t.key,cents});rest-=cents;if(!rest)break;}
   if(rest)throw Error('El abono supera el saldo aplicable a esa fecha ('+money(amt-rest)+').');
   s.receipts.push({id:localID(),date:v.date,time:timeCell(v.time),raw:ctx.i.name,cash,yape,source:'Manual',alloc});},'Abono registrado en caja y en la cuenta.',()=>{accountUI.section='mov';});
 }
 }catch(err){errorUI(err);}
});
document.addEventListener('change',e=>{const el=e.target;if(el.id==='accountPick'){accountUI.client=el.value;accountUI.document='';accountUI.draft=null;render();}if(el.form?.id==='weeklyForm'&&['start','end'].includes(el.name))updateWeekOptions();});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,k=b.dataset.key;
 try{
 if(a==='account-mode'){move(accountUI.demo?'boletas':'muestra');return;}
 if(a==='book-tab'){accountUI.section=k;render();return;}
 if(a==='ticket-bill'){showAccount(canonTicket(k),true);return;}
 if(a==='see-doc'){accountUI.document=k;accountUI.draft=null;const d=selectedDoc(accountContext());render();if(matchMedia('(max-width:1100px)').matches)pop(d.weekly?'Boleta semanal':'Boleta de venta',paper(d)+receiptTools(d),'Vista del cliente');return;}
 if(a==='book-manual'){openManualBill();return;}
 if(a==='client-phone'){editClientPhone();return;}
 if(a==='weekly'){showWeekly();return;}if(a==='account-pay'){accountPay();return;}
 if(a==='bill-expand'){const d=selectedDoc(accountContext());pop(d.weekly?'Boleta semanal':'Boleta de venta',paper(d)+receiptTools(d),'Vista del cliente');return;}
 if(a==='bill-pdf'||a==='bill-share'){
  const d=selectedDoc(accountContext());
  if(a==='bill-share'){await shareDialog(d);return;}
  const file=await billFile(d,true);dl(file.name,file);say('PDF listo para descargar.');return;
 }
 }catch(err){errorUI(err);}
});

