'use strict';
const rateFormat=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:8});
const docPeriod=d=>short(d.start)+(d.weekly&&d.end!==d.start?' – '+short(d.end):'');
const docType=d=>d.weekly?'Boleta semanal':'Boleta de venta';
function priceGroups(lines,key){
 const groups=new Map();
 for(const line of lines){
  const id=key(line);
  if(!groups.has(id))groups.set(id,{...line,weight:0,qty:0,subtotal:0,adjustment:0});
  const entry=groups.get(id);
  entry.weight+=line.live;
  entry.qty+=line.qty;
  entry.subtotal+=line.amount;
  const adjustment=line.kind==='viva'?line.tare:line.merma;
  entry.adjustment=entry.adjustment==null||adjustment==null?null:entry.adjustment+adjustment;
 }
 return [...groups.values()];
}
function shareCaption(d){
 const rates=priceGroups(d.lines,l=>JSON.stringify([l.price,l.piece]));
 const qty=sum(d.lines,l=>l.qty),weight=sum(d.lines,l=>l.live),average=weight/Math.max(1,qty);
 const weightText='• *Gallinas:* '+qty+' · *Peso promedio:* '+kg(average)+' kg/gallina · *Peso total:* '+kg(weight)+' kg';
 const priceText=rates.map(g=>{
  const base=g.price==null?'Precio pendiente':money(Math.round(g.price*100))+(g.piece?' por gallina':'/kg');
  return g.piece?g.qty+' × '+base+' = '+money(g.subtotal):kg(g.weight)+' kg · '+base;
 }).join(' · ');
 const equivalent=pieceSummary(d);
 return [
  '*Avícola Judá*'+(d.demo?' · Muestra':''),
  docType(d)+' '+d.code+' · '+docPeriod(d),
  d.name+' · '+d.market,'',weightText,priceText,...(equivalent?['Equivalente por kilo: '+equivalent]:[]),
  'Venta: '+money(d.total)+' · Abonado: '+money(d.paid),
  ...(d.credit?['Saldo a favor: '+money(d.credit)]:[]),
  (d.balance===0?'• *Pagado · Saldo: ':'• *Saldo por pagar: ')+money(d.balance)+'*'
 ].join('\n');
}
function productName(l){
 const product=tidy(l.product);
 if(!product||['G.PELADO','GALLINA PELADA','GALLINA VIVA'].includes(norm(product)))return l.kind==='viva'?'Gallina viva':'Gallina pelada';
 return product;
}
function drawShareBill(d,canvas){
 const {W,L,R,ink,teal,muted,pale,gold,white,text,rect,hr,newPage}=canvas;
 const rows=priceGroups(d.lines,l=>JSON.stringify([l.date,productName(l),l.price,l.piece]));
 const perPage=15,pages=Math.ceil(rows.length/perPage);
 for(let n=0;n<pages;n++){
  const batch=rows.slice(n*perPage,(n+1)*perPage),last=n===pages-1;
  const height=201+batch.length*33+(last?119+(pieceSummary(d)?44:0)+(d.credit?22:0):0)+35;
  newPage(height);
  rect(0,0,W,63,ink);rect(L,16,32,32,teal);
  text('J',L+9,18,21,{color:gold,bold:true});
  text('Avícola Judá',L+41,16,17,{bold:true,color:white});
  text('E.I.R.L.',L+42,37,8,{color:white});
  text(d.demo?'MUESTRA':'CONTROL INTERNO',R,19,8,{right:true,color:white,bold:true});
  text(d.code,R,34,10,{right:true,color:white,bold:true});
  text(docType(d),L,77,19,{bold:true});
  text(docStatus(d),R,83,10,{right:true,bold:true,color:teal});
  text(d.name,L,108,14,{bold:true,max:R-L});
  text('Mercado '+d.market,L,128,10,{color:muted,max:R-L});
  text(docPeriod(d),L,151,10,{bold:true});
  text(d.qty+' gallinas · '+kg(d.average)+' kg promedio',R,151,10,{right:true,color:teal,bold:true});
  rect(L,175,R-L,22,pale);
  text('Fecha / producto',L+5,181,8,{bold:true});
  const positions=[204,276,R-5];
  ['Peso kg','Precio base','Importe S/'].forEach((v,i)=>text(v,positions[i],181,8,{right:true,bold:true}));
  let y=201;
  for(const row of batch){
   text(short(row.date)+' · '+productName(row),L+5,y+2,9,{bold:true,max:149});
   text(row.qty+(row.qty===1?' gallina':' gallinas')+' · '+kg(row.weight/Math.max(1,row.qty))+' kg/ave',L+5,y+15,8,{color:muted,max:145});
   text(kg(row.weight),positions[0],y+7,10,{right:true});
   const rate=row.price;
   text(rate==null?'Sin dato':kg(rate)+(row.piece?'/ave':'/kg'),positions[1],y+7,10,{right:true});
   text(kg(row.subtotal/100),positions[2],y+7,10,{right:true,bold:true});
   y+=33;hr(y-2);
  }
  if(last){
   y+=10;
   if(pieceSummary(d)){
    rect(L,y,R-L,37,pale);text('PRECIO EQUIVALENTE POR KILO',L+7,y+4,8,{bold:true,color:teal});
    text(pieceSummary(d),L+7,y+17,10,{bold:true});y+=44;
   }
   for(const [label,amount] of [['Importe de venta',d.total],['Abonos aplicados',d.paid],...(d.credit?[['Saldo a favor',d.credit]]:[])]){
    text(label,L+5,y,10,{color:muted});text(money(amount),R-5,y,11,{right:true,bold:true});y+=22;
   }
   rect(L,y+4,R-L,42,teal);text('Saldo por pagar',L+12,y+18,11,{color:white,bold:true});
   text(money(d.balance),R-12,y+13,18,{right:true,color:white,bold:true});
  }
  hr(height-31);text('Control interno · Sin emisión SUNAT',L,height-23,8,{color:muted});
  text((n+1)+' / '+pages,R,height-23,8,{right:true,color:muted});
 }
}
let shareReady=null;
function shareDialog(d){
 const caption=shareCaption(d);
 return billFile(d,false,true).then(file=>{
  const payload={files:[file],title:docType(d)+' '+d.code,text:caption};
  let native=false;
  try{native=!!navigator.share&&!!navigator.canShare?.(payload);}catch{}
  shareReady={file,payload};
  const preview=esc(caption).replace(/\*([^*\n]+)\*/g,'<strong>$1</strong>');
  const badge='<span class="filemark" aria-hidden="true">PDF</span>';
  const attached='<div class="share-document">'+badge+'<div><b>'+esc(docType(d)+' '+d.code)+'</b><small>Documento PDF</small></div></div>';
  const nativeButton=native?button('native-file','Compartir mensaje y PDF','','btn primary'):'';
  const web='<a class="btn '+(native?'':'primary')+'" data-action="share-web" href="https://wa.me/?text='+encodeURIComponent(caption)+'" target="_blank" rel="noopener noreferrer">Descargar PDF y abrir WhatsApp</a>';
  const hint=native?'Elige WhatsApp y el chat del cliente. Si solo aparece el documento, puedes copiar el mensaje.':'Se descargará la boleta y se abrirá el mensaje. En el chat del cliente, adjunta el PDF descargado.';
  pop('Enviar boleta por WhatsApp','<div class="share-message">'+preview+'</div>'+attached+'<div class="share-buttons">'+nativeButton+web+'</div><p class="sub share-hint">'+hint+'</p><div class="share-links">'+button('copy-caption','Copiar mensaje','','textbtn')+button('share-download','Descargar solo el PDF','','textbtn')+'</div><p class="share-status sub" role="status"></p>',d.name+' · '+d.market);
 });
}
document.addEventListener('click',async e=>{
 const action=e.target.closest('[data-action]')?.dataset.action;
 if(!shareReady||!['share-download','share-web','native-file','copy-caption'].includes(action))return;
 const {file,payload}=shareReady;
 const status=document.querySelector('.share-status');
 if(action==='share-download'||action==='share-web'){dl(file.name,file);return;}
 if(action==='copy-caption'){
  try{await navigator.clipboard.writeText(payload.text);status.textContent='Mensaje copiado.';}
  catch{const field=document.createElement('textarea');field.readOnly=true;field.value=payload.text;field.setAttribute('aria-label','Mensaje para copiar');status.replaceChildren('Selecciona Copiar en tu navegador.',field);field.select();}
  return;
 }
 try{await navigator.share(payload);}catch(err){if(err.name!=='AbortError')status.textContent='Usa «Descargar PDF y abrir WhatsApp» para adjuntar la boleta.';}
});
