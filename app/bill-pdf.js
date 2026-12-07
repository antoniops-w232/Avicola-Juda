'use strict';
async function billFile(d,includeWeights=false,compact=false){
 await loadLibrary('pdf');
 const {PDFDocument,StandardFonts,rgb}=PDFLib,pdf=await PDFDocument.create();
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.075,.16,.22),teal=rgb(.02,.38,.34),muted=rgb(.32,.39,.42),rule=rgb(.84,.88,.89),pale=rgb(.92,.96,.94),gold=rgb(.96,.77,.40),white=rgb(1,1,1);
 const W=compact?384:595.28,L=compact?20:38,R=W-L;let H=841.89,pg,y;
 const safe=(v,font)=>[...String(v)].map(c=>{try{font.encodeText(c);return c;}catch{return '?';}}).join('');
 const text=(value,x,top,size=10,opts={})=>{
  const font=opts.bold?bold:normal;let s=safe(value,font);
  if(opts.max)while(s.length>1&&font.widthOfTextAtSize(s,size)>opts.max){s=s.slice(0,-2)+'…';}
  const width=font.widthOfTextAtSize(s,size);pg.drawText(s,{x:opts.right?x-width:x,y:H-top-size,font,size,color:opts.color||ink});
 };
 const rect=(x,top,w,h,color)=>pg.drawRectangle({x,y:H-top-h,width:w,height:h,color});
 const hr=(top)=>pg.drawLine({start:{x:L,y:H-top},end:{x:R,y:H-top},color:rule,thickness:.6});
 if(compact){
  drawShareBill(d,{W,L,R,ink,teal,muted,rule,pale,gold,white,text,rect,hr,
   newPage(height){H=height;pg=pdf.addPage([W,H]);}});
 }else{
  const head=()=>{
   pg=pdf.addPage([W,H]);rect(0,0,W,5,teal);
   rect(L,32,35,35,ink);text('J',L+10,36,22,{bold:true,color:gold});text('Avícola Judá',L+45,30,19,{bold:true});text('E.I.R.L.',L+46,54,9,{color:muted});
   text(d.demo?'MUESTRA  /  CONTROL INTERNO':'CONTROL INTERNO',R,34,9,{right:true,bold:true,color:teal});text(d.code,R,51,11,{right:true,bold:true});
   hr(80);text(d.weekly?'Boleta semanal':'Boleta de venta',L,93,25,{bold:true});text(docStatus(d),R,104,12,{right:true,bold:true,color:teal});
   text('CLIENTE / MERCADO',L,141,8,{bold:true,color:muted});text(d.name+' · '+d.market,L,156,13,{bold:true,max:265});
   text(d.weekly?'PERIODO DE DESPACHOS':'FECHA DE DESPACHO',R,141,8,{right:true,bold:true,color:muted});text(short(d.start)+(d.weekly?' – '+short(d.end):''),R,156,11,{right:true,bold:true});
   y=196;
  };
  const room=(h)=>{if(y+h>H-66){head();return true;}return false;};
  const numericX=[334,408,477,R-7];
  const movementHead=()=>{
   rect(L,y,R-L,24,rgb(.965,.973,.977));
   text('Fecha',L+6,y+7,8,{bold:true,color:muted});
   text('Movimiento',137,y+7,8,{bold:true,color:muted});
   movementHeaders.slice(2).forEach((h,i)=>text(h.slice(1),numericX[i],y+7,8,{right:true,bold:true,color:muted}));
   y+=24;
  };
  head();movementHead();
  for(const m of d.movements){
   if(room(36))movementHead();
   text(short(m.date),L+6,y+5,9);text(hm(m.time),L+6,y+18,8,{color:muted});
   if(m.kind==='Abono')rect(134,y+3,37,15,pale);
   text(m.kind,137,y+5,9,{bold:true,color:teal});text(m.kind==='Venta'?m.ref.replace(' gallinas · promedio ',' aves · ').replace(' kg/gallina',' kg/ave'):m.ref,137,y+19,8,{color:muted,max:165});
   movementAmounts(m).forEach((v,i)=>text(v,numericX[i],y+11,9.5,{right:true,bold:i===3}));
   y+=36;hr(y);
  }
  room(d.credit?170:147);y+=12;
  for(const [label,value] of [['Importe de venta',d.total],['Abonos aplicados',d.paid],...(d.credit?[['Saldo a favor',d.credit]]:[])]){
   text(label,L+230,y,10);text(money(value),R-9,y,11,{right:true,bold:true});y+=23;
  }
  rect(L+218,y,R-L-218,39,pale);text('Saldo por pagar',L+230,y+12,12,{bold:true,color:teal});text(money(d.balance),R-9,y+9,16,{right:true,bold:true,color:teal});y+=57;
  if(pieceSummary(d)){
   room(45);rect(L,y,R-L,36,pale);
   text('Precio equivalente por kilo',L+8,y+4,8,{bold:true,color:teal});
   text(pieceSummary(d),L+8,y+15,11,{bold:true});y+=43;
  }
  if(d.returns?.length){
   const heading=()=>{text('Observaciones de devolución · sin efecto en el saldo',L,y,11,{bold:true,color:teal});y+=23;};
   room(48);heading();
   for(const r of d.returns){
    if(room(22))heading();
    text(short(r.date)+' · '+ticketRef(r),L+4,y,9,{max:195});
    text(returnText(r),R-4,y,10,{right:true});y+=22;
   }
  }
  if(includeWeights){
   const positions=[199,270,327,402,476,R-7],layout=weightLayout(d.lines);
   const weightHead=()=>{
    text('Detalle de pesajes y precios',L,y,12,{bold:true});y+=22;
    rect(L,y,R-L,23,pale);text('Fecha / ticket',L+7,y+7,8,{bold:true});
    layout.columns.forEach((h,i)=>text(h,positions[i],y+7,8,{right:true,bold:true}));y+=23;
   };
   room(80);weightHead();
   for(const l of d.lines){
    const rowHeight=l.manual?47:34;
    if(room(rowHeight))weightHead();
    text(short(l.date),L+7,y+5,9);text(ticketRef(l)+' · '+hm(l.time),L+7,y+18,8,{color:muted,max:142});
    weightValues(l).forEach((v,i)=>text(v,positions[i],y+10,9,{right:true,bold:i===4}));
    if(l.manual)text(manualWeightText(l.net,l.live,l.merma),L+7,y+31,8,{color:muted});
    y+=rowHeight;hr(y);
   }
   room(40);y+=5;text(layout.note+' '+d.qty+' gallinas.',L,y,9,{color:muted});
   if(missingMerma(d))text('Falta la merma en algún pesaje del reporte.',L,y+15,9,{color:muted});
  }
  const pages=pdf.getPages();pages.forEach((p,i)=>{pg=p;hr(H-48);text('Documento de control interno · Prototipo sin emisión SUNAT.',L,H-37,8,{color:muted});text((i+1)+' / '+pages.length,R,H-37,8,{right:true,color:muted});});
 }
 pdf.setTitle((d.demo?'Ejemplo · ':'')+d.code+' · '+d.name);pdf.setAuthor('Avícola Judá E.I.R.L.');
 const bytes=await pdf.save();const clean=v=>String(v).replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70);
 return new File([bytes],(d.demo?'Ejemplo-':'')+clean(d.code)+'-'+clean(d.name)+'.pdf',{type:'application/pdf'});
}
