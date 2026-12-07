'use strict';

const manualIncreases=[20,30]; // Hundredths of a kilogram.

function manualWeightText(net,live,increase){
 return 'Sin aumento: '+kg(net)+' kg · Aumento: '+kg(increase)+' kg · Con aumento: '+kg(live)+' kg';
}

function manualBillAmounts(values,piece){
 const qty=Number(values.qty),increase=Number(values.increase);
 const weightPattern=/^\d+(?:[.,]\d{1,2})?$/;
 if(!/^\d+$/.test(values.qty)||!Number.isSafeInteger(qty)||qty<1||qty>99999)
  throw Error('Ingresa una cantidad de gallinas entre 1 y 99 999.');
 if([values.net,values.price].some(v=>!weightPattern.test(tidy(v))))
  throw Error('Ingresa los pesos y el precio con hasta dos decimales.');
 if(!manualIncreases.includes(increase))throw Error('Selecciona un aumento de 0.20 kg o 0.30 kg.');
 const net=cent(values.net),live=net+increase,price=cent(values.price);
 if(![net,price].every(v=>Number.isSafeInteger(v)&&v>0&&v<=99999999))
  throw Error('Ingresa pesos y precio mayores que cero y menores que un millón.');
 const amount=piece?qty*price:Math.round(live*price/100);
 return {qty,net:net/100,live:live/100,merma:increase/100,price:price/100,amount};
}

function openManualBill(){
 const clients=getGroup(S.tickets.filter(t=>!isReturn(t)),t=>accountId(t,S))
  .map(([id,ts])=>({id,t:ts[0],...who(ts[0])}))
  .sort((a,b)=>a.market.localeCompare(b.market,'es')||a.name.localeCompare(b.name,'es'));
 const selected=clients.some(c=>c.id===accountUI.client)?accountUI.client:clients.length?'':'_new';
 const options=getGroup(clients,c=>c.market).map(([market,entries])=>
  '<optgroup label="'+esc(market)+'">'+entries.map(c=>opt(c.id,c.name+(c.id.startsWith('CONTADO|')?' · '+ticketRef(c.t):''),c.id===selected)).join('')+'</optgroup>'
 ).join('');
 const marketOptions=[...new Set(['Mercado local','Pieza',...markets(),...marketAliases.map(m=>m[0])])];
 pop('Agregar boleta manual',`<form class="form" id="manualBillForm">
  <label>Cliente<select name="client" required>${opt('','Selecciona un cliente',selected==='')}${options}${opt('_new','Nuevo cliente',selected==='_new')}</select></label>
  <div id="manualClientFields">
   <div class="two"><label>Nombre<input name="name" maxlength="100" required></label>
   <label>Mercado<input name="market" list="manualMarkets" value="Mercado local" maxlength="80" required></label></div>
   <datalist id="manualMarkets">${marketOptions.map(m=>opt(m,m)).join('')}</datalist>
  </div>
  <div class="two"><label>Fecha de la venta<input name="date" type="date" value="${esc(day||dtNow())}" required></label>
  <label>Cantidad de gallinas<input name="qty" inputmode="numeric" maxlength="5" required></label></div>
  <div class="two"><label>Peso sin aumento (kg)<input name="net" inputmode="decimal" maxlength="10" required></label>
  <label>Aumento total<select name="increase" required>${opt('','Selecciona el aumento')}${manualIncreases.map(value=>opt(value,kg(value/100)+' kg')).join('')}</select></label></div>
  <label><span id="manualPriceLabel">Precio por kilo (S/)</span><input name="price" inputmode="decimal" maxlength="10" required></label>
  <div id="manualBillPreview" aria-live="polite"></div>
  ${formEnd('Guardar boleta')}
 </form>`,'Cuentas y boletas');
 const form=$('#manualBillForm'),fields=$('#manualClientFields'),submit=form.querySelector('[type="submit"]');
 const selectedClient=()=>clients.find(c=>c.id===form.elements.client.value);
 const isPiece=()=>form.elements.client.value==='_new'?norm(form.elements.market.value)==='PIEZA':byBird(selectedClient()?.t.raw||'');
 function update(){
  const newClient=form.elements.client.value==='_new';
  fields.hidden=!newClient;
  form.elements.name.disabled=form.elements.market.disabled=!newClient;
  const piece=isPiece();
  $('#manualPriceLabel').textContent=piece?'Precio por gallina (S/)':'Precio por kilo (S/)';
  const values=scopedForm(form),preview=$('#manualBillPreview');
  if(![values.qty,values.net,values.increase,values.price].every(v=>tidy(v))){
   preview.innerHTML='';
   return;
  }
  try{
   const line=manualBillAmounts(values,piece);
   preview.innerHTML=details([['Peso con aumento',kg(line.live)+' kg'],['Promedio con aumento',kg(line.live/line.qty)+' kg/gallina'],['Importe de venta',money(line.amount)]]);
  }catch(err){preview.textContent=err.message;}
 }
 form.addEventListener('input',update);
 form.addEventListener('change',update);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(locked)return;
  const values=scopedForm(form);
  try{
   const customer=selectedClient(),creating=values.client==='_new';
   const name=tidy(values.name),market=tidy(values.market);
   if(!dateCell(values.date)||(!customer&&!creating))throw Error('Selecciona la fecha y el cliente.');
   if(creating&&(!name||!market))throw Error('Completa el nombre y el mercado del cliente.');
   const piece=isPiece();
   const line=manualBillAmounts(values,piece);
   if(!line.amount)throw Error('El importe redondeado debe ser mayor que cero.');
   let ticket;
   submit.disabled=true;
   await change(next=>{
    const existing=customer&&next.tickets.find(t=>t.key===customer.t.key&&accountId(t,next)===customer.id);
    if(customer&&!existing)throw Error('La cuenta del cliente cambió. Vuelve a seleccionarla.');
    const date=values.date;
    const lastNumber=next.tickets.reduce((last,t)=>{
     const match=t.date===date&&/^M-(\d+)$/.exec(t.no);
     return match?Math.max(last,Number(match[1])):last;
    },0);
    const no='M-'+String(lastNumber+1).padStart(4,'0');
    const key=ticketKey(date,no,'pelada');
    const raw=existing?.raw||'Cliente manual '+key+(piece?' Pieza':'');
    if(creating){
     const canonicalMarket=marketOptions.find(m=>norm(m)===norm(market))||market;
     next.aliases[norm(raw)]={name,market:canonicalMarket};
    }
    ticket={key,no,raw,date,kind:'pelada',source:'Manual',lines:[{...line,item:1,time:timeCell(tmNow()),product:'Gallina pelada',status:'MANUAL'}]};
    next.tickets.push(ticket);
   },'Boleta manual guardada.',()=>{day=values.date;showAccount(ticket,true);},values.date);
  }catch(err){errorUI(err);}
  finally{if(submit.isConnected)submit.disabled=false;}
 });
 update();
}
