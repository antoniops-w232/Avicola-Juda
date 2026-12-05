'use strict';

function returnText(ticket){
 const birds=sum(ticket.lines,line=>line.qty);
 const weight=sum(ticket.lines,line=>line.live);
 const value=sum(ticket.lines,line=>line.amount);
 return birds+(birds===1?' gallina':' gallinas')+' · '+kg(weight)+' kg · '+money(value);
}

function returnBlock(records){
 if(!records.length)return '';
 return '<section class="return-notes"><h3>Observaciones de devolución</h3>'+records.map(r=>
  '<p>'+esc(short(r.date)+' · '+ticketRef(r))+'<br><strong>'+esc(returnText(r))+'</strong></p>'
 ).join('')+'<small>Valores informativos, sin efecto en el saldo.</small></section>';
}

function returnCustomers(state){
 const sales=state.tickets.filter(t=>!isReturn(t));
 return getGroup(sales,t=>accountId(t,state)).map(([id,ts])=>{
  const person=identity(ts[0].raw,state.aliases);
  const name=person.name+' · '+person.market+(id.startsWith('CONTADO|')?' · '+short(ts[0].date)+' · '+ticketRef(ts[0]):'');
  return {id,name,market:person.market,tickets:orderTs(ts)};
 }).sort((a,b)=>a.market.localeCompare(b.market,'es',{numeric:true})||a.name.localeCompare(b.name,'es',{numeric:true}));
}

function returnsPanel(){
 const observations=(S.returns||[]).filter(r=>filter.all||r.date===day||!r.target);
 const old=S.tickets.filter(t=>isReturn(t)&&(filter.all||t.date===day));
 if(!observations.length&&!old.length)return '';
 const sales=new Map(S.tickets.map(t=>[t.key,t]));
 const rows=orderTs([...observations,...old]).map(r=>{
  const target=sales.get(r.target),legacy=sales.has(r.key);
  const person=target&&who(target);
  const status=legacy?'Venta anterior':target?person.name+' · '+person.market:'Por asignar';
  return '<tr>'+td(short(r.date)+'<small class="sub">'+esc(ticketRef(r))+'</small>')+
   td(esc(returnText(r)))+td(esc(status))+td(button('assign-return',legacy?'Revisar':target?'Editar asignación':'Agregar a cliente',r.key,'textbtn'))+'</tr>';
 });
 return panel('Observaciones de devolución',table(['Fecha / ticket de balanza','Gallinas, peso y valor','Cliente',''],rows),'','Incluye las devoluciones pendientes de otras jornadas.');
}

function assignReturn(state,key,targetKey){
 const target=state.tickets.find(t=>t.key===targetKey&&!isReturn(t));
 if(!target)throw Error('Selecciona la boleta del cliente.');
 let item=state.returns?.find(r=>r.key===key);
 if(!item){
  const previous=state.tickets.find(t=>t.key===key&&isReturn(t));
  if(!previous)throw Error('La devolución ya no está disponible.');
  if(state.receipts.some(p=>p.alloc.some(a=>a.key===key))||(state.weeklies||[]).some(w=>w.keys.includes(key)))
   throw Error('El ticket antiguo tiene pagos vinculados o una boleta semanal. Revisa sus vínculos antes de convertirlo.');
  state.tickets=state.tickets.filter(t=>t.key!==key);
  item=previous;
  (state.returns??=[]).push(item);
 }
 item.target=target.key;
}

function openReturn(key,queue=[]){
 const pending=(S.returns||[]).find(r=>r.key===key);
 const item=pending||S.tickets.find(t=>t.key===key&&isReturn(t));
 if(!item)return;
 const customers=returnCustomers(S);
 const options=getGroup(customers,c=>c.market).map(([market,clients])=>
  '<optgroup label="'+esc(market)+'">'+clients.map(c=>opt(c.id,c.name)).join('')+'</optgroup>').join('');
 const note=pending?'El peso y el valor quedarán como observación en la boleta elegida.':
  'Este pesaje antiguo figura como venta. Al confirmar se retirará su importe de las ventas y quedará como observación. Solo se puede convertir si está libre de pagos y boletas semanales vinculadas.';
 pop('Agregar a cliente','<p class="callout">'+esc(short(item.date)+' · '+ticketRef(item)+' · '+item.raw)+'</p>'+
  returnBlock([item])+'<p>'+note+'</p><form class="form" id="returnForm">'+
  '<label>Cliente por mercado<select required name="client">'+opt('','Elige un cliente')+options+'</select></label>'+
  '<label>Boleta del cliente<select required name="ticket" disabled>'+opt('','Primero elige el cliente')+'</select></label>'+
  (!customers.length?'<p class="notice">Importa un despacho de venta para poder elegir un cliente. La devolución queda pendiente.</p>':'')+
  '<div class="btnrow"><button type="button" class="btn" data-action="close">'+(pending&&!item.target?'Dejar pendiente':'Cerrar')+'</button>'+
  '<button class="btn primary" type="submit" disabled>'+(pending?'Guardar observación':'Convertir venta en observación')+'</button></div></form>','Devolución de balanza');
 const form=$('#returnForm'),client=form.elements.client,ticket=form.elements.ticket,submit=form.querySelector('[type=submit]');
 function chooseClient(){
  const c=customers.find(c=>c.id===client.value);
  ticket.disabled=!c;
  ticket.innerHTML=opt('','Elige la boleta')+(c?.tickets||[]).map(t=>opt(t.key,short(t.date)+' · '+ticketRef(t)+' · '+money(billed(t)),t.key===item.target)).join('');
  submit.disabled=!ticket.value;
 }
 if(item.target){client.value=customers.find(c=>c.tickets.some(t=>t.key===item.target))?.id||'';chooseClient();}
 client.onchange=chooseClient;
 ticket.onchange=()=>{submit.disabled=!ticket.value;};
 form.onsubmit=async e=>{
  e.preventDefault();
  const target=ticket.value;
  if(!customers.find(c=>c.id===client.value)?.tickets.some(t=>t.key===target))return;
  await change(s=>assignReturn(s,key,target),'Observación guardada.',()=>{
   const rest=queue.filter(k=>(S.returns||[]).some(r=>r.key===k&&!r.target));
   if(rest.length)openReturn(rest[0],rest.slice(1));
  });
 };
}
