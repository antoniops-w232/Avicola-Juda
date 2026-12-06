const details=arr=>'<div class="detailsgrid">'+arr.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>';
const formEnd=t=>'<div class="btnrow">'+button('close','Cancelar','','btn')+'<button class="btn primary" type="submit">'+esc(t)+'</button></div>';
const canonTicket=k=>S.tickets.find(t=>t.key===k);
const canonPay=k=>S.receipts.find(p=>p.id===k);
function openTicket(k){
 const t=canonTicket(k),i=who(t),ls=t.lines,bal=left(S,t),ps=S.receipts.filter(p=>!p.void&&p.alloc.some(a=>a.key===k));
 const qty=sum(ls,l=>l.qty),weight=sum(ls,l=>l.live),piece=isPieceTicket(t);
 const lines=table(['Ítem','Hora','Producto','!Gallinas','!Peso cobro kg','!Promedio kg/gallina','!S/ por kg','!Importe'],ls.map(l=>{const amount=lineCharge(l,t),rate=piece?perKilo(amount,l.live):l.price;return '<tr>'+td(l.item)+td(hm(l.time))+td(esc(l.product))+td(l.qty,'num')+td(kg(l.live),'num')+td(kg(l.live/Math.max(1,l.qty)),'num')+td(rate==null?'—':kg(rate),'num')+td(money(amount),'num')+'</tr>';}));
 const payments=ps.length?table(['Pago','Fecha','!Aplicado'],ps.map(p=>'<tr>'+td(button('receipt',esc(p.raw),p.id,'textbtn'))+td(short(p.date))+td(money(sum(p.alloc.filter(a=>a.key===k),a=>a.cents)),'num')+'</tr>')):'<p class="callout">Todavía no se han aplicado pagos a este ticket.</p>';
 pop(i.name+' · '+i.market,details([['Fecha y hora',short(t.date)+' · '+hm(ls[0].time)],['Gallinas',qty],['Peso promedio',kg(weight/Math.max(1,qty))+' kg/gallina'],['Importe',money(billed(t))],['Saldo del ticket',money(bal)]])+lines+returnBlock((S.returns||[]).filter(r=>r.target===k))+'<p class="sub">Nombre en la balanza: '+esc(t.raw)+'. Si termina en «Pieza», el total se calcula por gallina entera; el precio por kilo es equivalente al peso registrado.</p><h3 class="sectitle">Pagos aplicados</h3>'+payments+'<div class="flow">'+button('ticket-bill','Ver boleta de venta',k,'btn')+button('assign','Editar cliente o mercado',k,'btn')+(bal>0?button('pay','Registrar pago',k,'btn primary'):'')+'</div>','Ticket '+ticketRef(t));
}
function openClient(key){const t=S.tickets.find(t=>keyWho(t)===key);if(t)showAccount(t);}
function openAssign(k){
 const t=canonTicket(k),i=who(t),ms=[...new Set([...markets(),...marketAliases.map(m=>m[0]),'Contado',unknown])].sort();
 pop('Editar cliente y mercado',`<p class="callout">Esta clasificación se usará para todos los despachos con el nombre de balanza <b>${esc(t.raw)}</b>, incluidos los próximos reportes.</p><form id="assignForm" class="form" data-key="${esc(k)}"><label>Nombre del cliente<input name="name" required maxlength="100" value="${esc(i.name)}"></label><label>Mercado<input name="market" required list="marketList" maxlength="80" value="${esc(i.market)}"></label><datalist id="marketList">${ms.map(m=>opt(m,m)).join('')}</datalist>${formEnd('Guardar clasificación')}</form>`,'Clasificación de la balanza');
}
function localID(){return crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function dayTickets(date){
 return orderTs(S.tickets.filter(t=>t.date===date&&left(S,t)>0));
}
function ticketOption(t,selected){
 const person=who(t);
 const birds=sum(t.lines,l=>l.qty);
 return opt(t.key,[ticketRef(t),person.name,person.market,money(left(S,t)),kg(sum(t.lines,l=>l.live)/birds)+' kg/ave'].join(' · '),t.key===selected);
}
function paymentTicketOptions(date,selected){
 const groups=getGroup(dayTickets(date),t=>who(t).market).sort(([a],[b])=>a.localeCompare(b,'es',{numeric:true}));
 return opt('','Cobro sin ticket asignado')+groups.map(([market,ts])=>'<optgroup label="'+esc(market)+'">'+ts.map(t=>ticketOption(t,selected)).join('')+'</optgroup>').join('');
}
function newPay(k=''){
 const requested=k?canonTicket(k):null,payDay=requested&&requested.date>day?requested.date:day;
 const t=requested?.date===payDay?requested:null;
 const ops=paymentTicketOptions(payDay,t?.key);
 pop('Registrar pago',`<form id="payForm" class="form"><label>Ticket de la fecha del pago<select name="ticket" id="payTicket">${ops}</select></label><label>Nombre o referencia del cobro<input name="raw" required maxlength="160" value="${esc(requested?who(requested).name:'')}" placeholder="Ej. Miñano"></label><div class="two"><label>Fecha del pago<input id="payDate" name="date" type="date" required value="${payDay}"></label><label>Hora del pago<input name="time" type="time" required value="${tmNow()}"></label></div><div class="two"><label>Efectivo (S/)<input name="cash" inputmode="decimal" placeholder="0.00"></label><label>Yape (S/)<input name="yape" inputmode="decimal" placeholder="0.00"></label></div><div id="payHint" class="sub">${t?'Saldo del ticket: '+money(left(S,t)):requested?'Este despacho es de otra jornada. Para registrar un abono a una deuda anterior, abre la cuenta del cliente.':'Puedes combinar efectivo y Yape en el mismo cobro.'}</div>${formEnd('Guardar pago')}</form>`,'Movimiento de caja');
}
function newExpense(){
 pop('Registrar gasto en efectivo',`<form id="expenseForm" class="form"><label>Concepto<input name="desc" required maxlength="160" placeholder="Ej. Entrada al mercado"></label><div class="two"><label>Fecha<input name="date" type="date" required value="${day}"></label><label>Hora<input name="time" type="time" required value="${tmNow()}"></label></div><label>Importe (S/)<input name="amount" inputmode="decimal" required placeholder="0.00"></label>${formEnd('Guardar gasto')}</form>`,'Movimiento de caja');
}
function inputMoney(v){
 const s=tidy(v);if(!s)return 0;
 if(!/^\d{1,9}([.,]\d{1,2})?$/.test(s))throw Error('Escribe un importe positivo en soles con hasta dos decimales.');return cent(s);
}
function openReceipt(id){
 const p=canonPay(id),available=free(p),options=dayTickets(p.date);
 const sameName=t=>{const {name,market}=who(t);return !/^contado(?:\s+\d+)?$/i.test(name)&&[norm(name),norm(t.raw)].includes(norm(p.raw));};
 const rank=t=>(sameName(t)?8:0)+(left(S,t)===available?2:0);
 options.sort((a,b)=>rank(b)-rank(a));const suggest=options.filter(sameName);
 const applied=p.alloc.length?table(['Ticket y cliente','!Importe',''],p.alloc.map(a=>{let t=canonTicket(a.key);return '<tr>'+td(button('ticket',esc(ticketRef(t))+' · '+esc(who(t).name)+' · '+esc(who(t).market),t.key,'textbtn'))+td(money(a.cents),'num')+td(button('unlink','Desvincular',JSON.stringify([p.id,t.key]),'textbtn'))+'</tr>';})):'';
 let assign='';
 if(available>0&&!p.other&&options.length){
 const selected=suggest.length===1?suggest[0]:null;
 const grouped=getGroup(options,t=>who(t).market).sort(([a],[b])=>a.localeCompare(b,'es',{numeric:true}));
 assign=`<form id="linkForm" class="form linegap" data-key="${esc(p.id)}"><label>Tickets con saldo del ${short(p.date)}<select name="ticket" id="linkTicket" required>${opt('','Selecciona un despacho')+grouped.map(([market,ts])=>'<optgroup label="'+esc(market)+'">'+ts.map(t=>ticketOption(t,selected?.key)).join('')+'</optgroup>').join('')}</select></label>${selected?'<div class="sub">Coincidencia sugerida por nombre y fecha. Confirma el ticket antes de aplicar.</div>':''}<label>Importe a aplicar (S/)<input name="amount" inputmode="decimal" required value="${selected?(Math.min(available,left(S,selected))/100).toFixed(2):''}"></label><div><button class="btn primary" type="submit">Aplicar al ticket</button></div></form>`;
 }else if(available>0&&!p.other){assign='<p class="callout">No hay tickets con saldo el '+short(p.date)+'. El cobro sigue disponible en Caja y pagos.</p>';}
 pop(p.raw,details([['Fecha y hora',short(p.date)+' · '+hm(p.time)],['Origen',p.source+(p.row?' · fila '+p.row:'')],['Efectivo',money(p.cash)],['Yape',money(p.yape)]])+cashRow(p.other?'Otro ingreso':'Disponible para aplicar',money(available),'total')+applied+assign+'<div class="flow">'+(!p.alloc.length?button('other',p.other?'Volver a conciliación':'Marcar como otro ingreso',p.id,'btn small'):'')+(p.source==='Manual'?button('void','Anular pago',p.id,'textbtn'):'')+'</div>','Detalle del cobro');
}
function openImport(){
 pendingImport=null;chosenFile='';
 pop('Importar Excel',`<p class="callout">Selecciona el reporte de gallina viva, el de gallina pelada o tu cuaderno de pagos. En los archivos de pagos se propone el último cuadro. Revisa sus columnas y totales antes de guardar.</p><div id="drop" class="filearea">${ic('upload')}<strong>Arrastra tu archivo Excel aquí</strong><small>Excel o CSV de la balanza o de caja</small><button class="btn primary" data-action="choose-file">Elegir archivo</button><input type="file" id="xlsxFile" hidden accept=".xlsx,.xlsm,.xls,.xlsb,.csv"></div><div id="importResult" aria-live="polite"></div>`,'Importación de datos');
}
async function loadFile(file){
 if(!file)return;const result=$('#importResult');if(!result)return;chosenFile=file.name;pendingImport=null;result.innerHTML='<p class="sub">Leyendo '+esc(file.name)+'…</p>';const token=localID();result.dataset.token=token;
 try{
 const sheets=(await readAnyExcel(file)).filter(s=>s.rows.length);if(!result.isConnected||result.dataset.token!==token)return;
 if(!sheets.length)throw Error('El libro está vacío.');
 const block=paymentBlock(sheets,day);
 const tickets=block?[]:sheets.flatMap(s=>reportSheet(s)||[]);
 pendingImport={tickets,sheets};
 if(tickets.length){
  result.innerHTML='<h3 class="sectitle">'+esc(file.name)+'</h3><div id="importSummary"></div>';previewImport();
 }else{
  pendingImport.block=block||{si:0,i:0,cols:guessPaymentColumns(sheets[0].rows[0]),date:day,manual:true};
  renderPaymentMap();
 }
 }catch(e){if(result.isConnected&&result.dataset.token===token){pendingImport=null;result.innerHTML='<p class="error">'+esc(e.message||'No se pudo leer este archivo.')+'</p>';}}
}
function importData(){
 if(!pendingImport)throw Error('Selecciona un Excel.');
 if(pendingImport.tickets.length)return {tickets:pendingImport.tickets};
 if(!pendingImport.input)throw Error('Revisa el cuadro de pagos.');
 return pendingImport.input;
}
function previewImport(){
 const input=importData(),box=$('#importSummary'),s=structuredClone(S);try{
 const {added,dups,updated}=merge(s,input);let facts=[],warn='';
 if(input.tickets){
 const sales=input.tickets.filter(t=>!isReturn(t)),observations=input.tickets.filter(isReturn);
 const ls=sales.flatMap(t=>t.lines),liveTickets=sales.filter(t=>t.kind==='viva');
 const onlyLive=liveTickets.length>0&&liveTickets.length===sales.length;
 facts=[['Tipo de pesaje',onlyLive?'Gallina viva':liveTickets.length?'Gallina viva y pelada':'Gallina pelada'],['Tickets de venta',sales.length],['Gallinas',sum(ls,l=>l.qty)]];
 facts.push(['Peso promedio',kg(sum(ls,l=>l.live)/Math.max(1,sum(ls,l=>l.qty)))+' kg/gallina']);
 if(onlyLive)facts.push(['Jabas',sum(ls,l=>l.crates)],['Peso neto de cobro',kg(sum(ls,l=>l.live))+' kg']);
 else if(liveTickets.length)facts.push(['Peso de cobro',kg(sum(ls,l=>l.live))+' kg']);
 else facts.push(['Peso vivo / pelado',kg(sum(ls,l=>l.live))+' / '+kg(sum(ls,l=>l.net))+' kg']);
 facts.push(['Importe de venta',money(sum(sales,billed))]);
 if(observations.length){facts.push(['Devoluciones informativas',observations.length]);warn='Al confirmar podrás elegir el cliente y la boleta de cada devolución pendiente.';}
 const u=sales.filter(t=>identity(t.raw,S.aliases).market===unknown).length;if(u)warn=u+' tickets quedarán en «Por asignar». Puedes completar el mercado desde el detalle del despacho.';}
 else{facts=[['Cobros',input.receipts.length],['Efectivo',money(sum(input.receipts,p=>p.cash))],['Yape',money(sum(input.receipts,p=>p.yape))],['Gastos en efectivo',money(sum(input.expenses,x=>x.amount))]];warn=input.warnings.length?'Revisa estas filas antes de confirmar. '+input.warnings.join(' '):'Los cobros entran a caja y quedan disponibles para conciliar con los tickets.';}
 box.innerHTML='<div class="linegap">'+details(facts)+'</div>'+ (warn?'<div class="notice">'+esc(warn)+'</div>':'')+`<p class="sub">${added} registros nuevos · ${dups} ya guardados${updated?' · '+updated+' con merma recuperada':''}</p><button class="btn primary" data-action="confirm-import" ${added||updated?'':'disabled'}>${added||updated?'Confirmar importación':'Archivo ya registrado'}</button>`;
 }catch(e){box.innerHTML='<p class="error">'+esc(e.message)+'</p>';}
}
function dl(name,blob){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
function backupMenu(){
 pop('Respaldo',`<p class="callout">Guarda una copia de tus despachos, pagos, gastos y mercados. Puedes recuperarla en otro navegador o dispositivo.</p><div class="btnrow">${button('export','Descargar respaldo JSON','','btn primary')}${button('restore-select','Abrir respaldo','','btn')}</div><input id="restoreFile" type="file" hidden accept=".json,application/json"><div id="restoreInfo"></div>`,'Datos de la cuenta');
}
let restoreCandidate=null;
function scopedForm(f){return Object.fromEntries(new FormData(f));}
async function submitForm(e){
 const f=e.target;if(!['payForm','expenseForm','linkForm','assignForm'].includes(f.id))return;e.preventDefault();const v=scopedForm(f),k=f.dataset.key;
 try{
 if(f.id==='assignForm'){const t=canonTicket(k),name=tidy(v.name),market=tidy(v.market);if(!name||!market)throw Error('Completa el nombre y el mercado.');await change(n=>{const match=[...new Set([...markets(),...marketAliases.map(m=>m[0]),unknown,'Contado'])].find(m=>norm(m)===norm(market));assignClientIdentity(n,t,{name,market:match||market});},'Clasificación guardada.');}
 if(f.id==='expenseForm'){let amount=inputMoney(v.amount);if(!amount||!tidy(v.desc)||!dateCell(v.date)||!timeCell(v.time))throw Error('Completa concepto, fecha, hora e importe del gasto.');await change(n=>{n.expenses.push({id:localID(),date:v.date,time:timeCell(v.time),desc:tidy(v.desc),amount});},'Gasto registrado.');}
 if(f.id==='payForm'){
 const cash=inputMoney(v.cash),yape=inputMoney(v.yape),raw=tidy(v.raw);if(!raw||cash+yape<=0||!dateCell(v.date)||!timeCell(v.time))throw Error('Completa nombre, fecha, hora y el importe recibido.');
 await change(n=>{const p={id:localID(),date:v.date,time:timeCell(v.time),raw,cash,yape,source:'Manual',alloc:[]};if(v.ticket){const t=n.tickets.find(x=>x.key===v.ticket);if(!t||t.date!==p.date)throw Error('Selecciona un ticket de la fecha del pago.');const b=left(n,t);if(b<=0)throw Error('Este ticket ya está pagado.');p.alloc.push({key:t.key,cents:Math.min(b,cash+yape)});}n.receipts.push(p);},v.ticket&&cash+yape>left(S,canonTicket(v.ticket))?'Pago guardado. El excedente queda disponible en Caja y pagos.':'Pago guardado.');}
 if(f.id==='linkForm'){const amount=inputMoney(v.amount);await change(n=>{let p=n.receipts.find(x=>x.id===k),t=n.tickets.find(x=>x.key===v.ticket);if(!p||p.void||p.other||!t||p.date!==t.date||!amount||amount>Math.min(free(p),left(n,t)))throw Error('El importe debe estar disponible en el cobro y en el saldo del ticket.');let a=p.alloc.find(x=>x.key===t.key);if(a)a.cents+=amount;else p.alloc.push({key:t.key,cents:amount});},'Cobro aplicado al ticket.');}
 }catch(err){errorUI(err);}
}
async function action(e){
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,k=b.dataset.key||'';if(b.tagName==='BUTTON')e.preventDefault();
 try{
 if(a==='close'){dialog.close();return;}
 if(a==='nav'){move(k);return;}
 if(a==='group'){move('despachos',k);return;}
 if(a==='pick-market'){filter.market=filter.market===k?'':k;filter.page=0;render();return;}
 if(a==='prev'||a==='next'){filter.page+=a==='next'?1:-1;refreshFiltered();return;}
 if(a==='tab'){cashTab=k;render();return;}
 if(a==='reconcile'){cashTab='pendientes';move('caja');return;}
 if(a==='ticket'){openTicket(k);return;}if(a==='receipt'){openReceipt(k);return;}if(a==='client'){openClient(k);return;}if(a==='assign'){openAssign(k);return;}
 if(a==='assign-return'){openReturn(k);return;}
 if(a==='pay'){newPay(k);return;}if(a==='expense'){newExpense();return;}
 if(a==='import'){openImport();return;}if(a==='choose-file'){$('#xlsxFile').click();return;}
 if(a==='confirm-import'){const input=importData();const nextDay=input.tickets?input.tickets.map(t=>t.date).sort().at(-1):pendingImport.date;await change(n=>merge(n,input),'Importación guardada.',()=>{day=nextDay;if(input.tickets){
   const keys=new Set(input.tickets.filter(isReturn).map(t=>t.key));
   const pending=(S.returns||[]).filter(r=>keys.has(r.key)&&!r.target);
   if(pending.length){move('despachos');openReturn(pending[0].key,pending.slice(1).map(r=>r.key));}
   else if(view==='boletas'){const first=input.tickets.find(t=>!isReturn(t));if(first)showAccount(canonTicket(first.key),true);}
  }},nextDay,{retryImport:true});return;}
 if(a==='unlink'){const [pid,key]=JSON.parse(k);await change(n=>{const p=n.receipts.find(x=>x.id===pid);p.alloc=p.alloc.filter(x=>x.key!==key);},'Importe devuelto al cobro para conciliar.');return;}
 if(a==='other'){await change(n=>{const p=n.receipts.find(x=>x.id===k);if(p.alloc.length)throw Error('Desvincula primero los tickets.');p.other=!p.other;},'Clasificación de caja actualizada.');return;}
 if(a==='void'){pop('Anular este pago',`<p class="callout">Se retirarán ${esc(money(canonPay(k).cash+canonPay(k).yape))} de caja y se reabrirán los saldos aplicados.</p><div class="btnrow">${button('receipt','Volver',k,'btn')}${button('confirm-void','Confirmar anulación',k,'btn primary')}</div>`);return;}
 if(a==='confirm-void'){await change(n=>{const p=n.receipts.find(x=>x.id===k);if(p.source!=='Manual')throw Error('Solo se pueden anular pagos manuales.');p.void=true;},'Pago anulado.');return;}
 if(a==='export'){dl('Juda-respaldo-'+dtNow()+'.json',new Blob([JSON.stringify(S)],{type:'application/json'}));say('Respaldo listo para descargar.');return;}
 if(a==='restore-select'){$('#restoreFile').click();return;}
 if(a==='restore'&&restoreCandidate){let candidate=restoreCandidate;await change(n=>Object.assign(n,{weeklies:[],returns:[],contacts:[]},structuredClone(candidate)),'Respaldo recuperado.',()=>{day=candidate.date||day;restoreCandidate=null;},candidate.date||day);return;}
 }catch(err){errorUI(err);}
}
document.addEventListener('click',action);
document.addEventListener('submit',submitForm);
document.addEventListener('input',e=>{if(e.target.id==='query'){filter.q=e.target.value;filter.page=0;refreshFiltered();}});
document.addEventListener('change',async e=>{const el=e.target;
 try{
 if(el.id==='datePick'&&dateCell(el.value)){day=el.value;filter.page=0;render();}
 if(el.id==='marketFilter'||el.id==='statusFilter'||el.id==='periodFilter'){if(el.id==='marketFilter')filter.market=el.value;if(el.id==='statusFilter')filter.status=el.value;if(el.id==='periodFilter')filter.all=el.value==='all';filter.page=0;render();}
 if(el.id==='xlsxFile')await loadFile(el.files[0]);

 if(el.id==='payDate'){
  const form=el.form,previous=canonTicket(form.elements.ticket.value);
  if(previous && form.elements.raw.value===who(previous).name)form.elements.raw.value='';
  form.elements.ticket.innerHTML=paymentTicketOptions(el.value);
  $('#payHint').textContent='Selecciona un ticket de esta fecha o guarda el cobro sin asignar.';
 }
 if(el.id==='payTicket'){const t=canonTicket(el.value);if(t){el.form.elements.raw.value=who(t).name;$('#payHint').textContent='Saldo del ticket: '+money(left(S,t));}else $('#payHint').textContent='El cobro quedará disponible para conciliar.';}
 if(el.id==='linkTicket'){const t=canonTicket(el.value);el.form.elements.amount.value=t?(Math.min(left(S,t),free(canonPay(el.form.dataset.key)))/100).toFixed(2):'';}
 if(el.id==='restoreFile'&&el.files[0]){restoreCandidate=null;$('#restoreInfo').innerHTML='';const c=JSON.parse(await el.files[0].text());checkBackup(c);restoreCandidate=c;$('#restoreInfo').innerHTML='<div class="notice linegap">Se reemplazarán los datos de esta cuenta por '+c.tickets.length+' tickets y '+c.receipts.length+' cobros del respaldo.</div>'+button('restore','Confirmar reemplazo','','btn');}
 }catch(err){errorUI(err);}
});
for(const event of ['dragover','dragleave','drop'])document.addEventListener(event,e=>{let drop=e.target.closest('#drop');if(!drop)return;e.preventDefault();drop.classList.toggle('over',event==='dragover');if(event==='drop')loadFile(e.dataTransfer.files[0]);});
dialog.addEventListener('close',()=>{pendingImport=null;restoreCandidate=null;});
window.addEventListener('hashchange',()=>move(location.hash.slice(1)));
$('#backupBtn').innerHTML=ic('backup')+'Respaldo';$('#backupBtn').onclick=backupMenu;$('#calendarIcon').innerHTML=ic('calendar');$('.actions [data-action="pay"]').innerHTML=ic('plus')+'Registrar pago';$('.actions [data-action="import"]').innerHTML=ic('upload')+'Importar Excel';
