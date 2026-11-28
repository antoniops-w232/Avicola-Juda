const paymentHeaders={
 name:['CLIENTE','NOMBRES','NOMBRE','NOMBRECLIENTE','NOMBREDELCLIENTE','NOMBRESYAPELLIDOS','RAZONSOCIAL','CLIENTES'],
 cash:['EFECTIVO','CAJA','CASH'],yape:['YAPE','PAGOYAPE'],
 amount:['MONTO','IMPORTE','IMPORTEPAGO','MONTOABONADO','MONTOPAGADO','MONTOPAGO','MONTODEPAGO','PAGO','PAGADO','ABONO','ABONOS','COBRO','TOTALPAGADO','IMPORTEDEPAGO'],
 method:['MEDIODEPAGO','MEDIOPAGO','FORMAPAGO','FORMADEPAGO','METODODEPAGO','TIPODEPAGO'],
 date:['FECHA','FECHADEPAGO','FECHAPAGO','FECHADEABONO'],time:['HORA','HORADEPAGO','HORAPAGO'],
 desc:['GASTOS','GASTO','CONCEPTODEGASTO'],expense:['IMPORTEDEGASTO','MONTODEGASTO','IMPORTE','GASTOS']
};
function guessPaymentColumns(row){
 const keys=row.a.map(v=>header(tidy(v).replace(/S\/\.?/gi,'')).replace(/(?:ENSOLES|SOLES|PEN)$/,''));
 const cols={};
 for(const [key,labels] of Object.entries(paymentHeaders))cols[key]=keys.findIndex(v=>labels.includes(v));
 if(cols.desc>=0){cols.expense=keys.findIndex((v,i)=>i>cols.desc&&paymentHeaders.expense.includes(v));if(cols.expense===cols.amount)cols.amount=-1;}
 else cols.expense=-1;
 return cols;
}
function paymentBlock(sheets,day){
 let last=null;
 for(const [si,sheet] of sheets.entries()){
  let marker='',year=Number(day.slice(0,4));
  for(const [i,row] of sheet.rows.entries()){
   const cols=guessPaymentColumns(row);
   if(cols.name>=0&&[cols.cash,cols.yape,cols.amount].some(v=>v>=0)){last={si,i,cols,date:marker||day};marker='';continue;}
   // A dated title may sit in any column. Individual transaction rows carry other values.
   const values=row.a.filter(v=>tidy(v));
   if(values.length<=2){const found=values.map(v=>noteDate(v,year,sheet.offset)).find(Boolean);if(found){marker=found;year=+found.slice(0,4);}}
  }
 }
 return last;
}
async function readAnyExcel(file){
 if(file.size>30*1024*1024)throw Error('El archivo supera el límite de 30 MB.');
 if(/\.xls[xm]$/i.test(file.name)){await loadLibrary('zip');return readExcel(file);}
 if(!/\.(xlsb?|csv)$/i.test(file.name))throw Error('Elige un archivo .xlsx, .xlsm, .xls, .xlsb o .csv.');
 const bytes=await file.arrayBuffer();
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/assets/'+libraryFiles.legacy);
  const done=(err,sheets)=>{clearTimeout(timer);worker.terminate();if(err)reject(Error(err));else resolve(sheets);};
  const timer=setTimeout(()=>done('El archivo tardó demasiado en abrir. Divide el libro en archivos más pequeños.'),30000);
  worker.onmessage=e=>done(e.data.error,e.data.sheets);
  worker.onerror=()=>done('No se pudo abrir este archivo. Prueba guardarlo como .xlsx.');
  worker.postMessage({bytes,csv:/\.csv$/i.test(file.name)},[bytes]);
 });
}
function renderPaymentMap(){
 const {sheets,block}=pendingImport,sheet=sheets[block.si],row=sheet.rows[block.i];
 const labels={name:'Cliente',cash:'Efectivo',yape:'Yape',amount:'Monto del pago',method:'Forma de pago',date:'Fecha',time:'Hora',desc:'Concepto de gasto',expense:'Importe del gasto'};
 const opts=row.a.map((v,i)=>tidy(v)?[i,v]:null).filter(Boolean);
 const fields=Object.entries(labels).map(([k,t])=>'<label>'+t+'<select data-pay-col="'+k+'">'+opt('-1','Sin asignar',block.cols[k]<0)+opts.map(([i,v])=>opt(i,tidy(v),block.cols[k]===i)).join('')+'</select></label>').join('');
 $('#importResult').innerHTML='<h3 class="sectitle">'+esc(chosenFile)+'</h3><p class="callout">Cuadro de pagos · '+esc(sheet.name)+' · fila '+row.n+'</p><details '+(block.manual?'open':'')+'><summary>Revisar hoja y columnas</summary><div class="form"><label>Hoja<select id="paySheet">'+sheets.map((s,i)=>opt(i,s.name,i===block.si)).join('')+'</select></label><label>Fila de encabezados<input type="number" min="1" id="payHeader" value="'+row.n+'"></label>'+fields+'</div></details><div class="form"><label>Fecha para filas sin fecha<input type="date" id="payFallback" value="'+esc(block.date)+'"></label><label>Medio para montos sin forma de pago<select id="payDefault">'+opt('','Seleccionar')+opt('EFECTIVO','Efectivo',block.method==='EFECTIVO')+opt('YAPE','Yape',block.method==='YAPE')+'</select></label></div><div id="importSummary"></div>';
 refreshPaymentPreview();
}
function parsePaymentBlock(sheet,block){
 const c=block.cols,split=c.cash>=0||c.yape>=0;
 if(c.name<0||(!split&&c.amount<0))throw Error('Selecciona la columna del cliente y una de monto, efectivo o Yape.');
 const mapped=Object.values(c).filter(i=>i>=0);
 if(new Set(mapped).size!==mapped.length)throw Error('Asigna una columna diferente a cada campo.');
 const byDate=new Map();
 for(const row of sheet.rows.slice(block.i+1)){
  const v=k=>row.a[c[k]],raw=tidy(v('name'));
  if(/^(SUB\s?TOTAL|TOTAL|ENTREGUE|ENTREGADO|A FAVOR|FALTANTE|SALDO FINAL)(\s|$)/.test(norm(raw)))break;
  if(row.a.some(x=>norm(x)==='AVICOLA'))break;
  const next=guessPaymentColumns(row);
  if(next.name>=0&&[next.amount,next.cash,next.yape].some(i=>i>=0))break;
  if(!['cash','yape','amount','desc','expense'].some(k=>tidy(v(k))))continue;
  const date=tidy(v('date'))?noteDate(v('date'),Number(block.date.slice(0,4)),sheet.offset):block.date;
  if(!date||!dateCell(date))throw Error('Revisa la fecha en la fila '+row.n+'.');
  let cash=v('cash'),yape=v('yape');
  if(!tidy(cash)&&!tidy(yape)&&tidy(v('amount'))&&cent(v('amount'))!==0){
   const method=norm(v('method'))||block.method;
   if(['EFECTIVO','CASH','CONTADO'].includes(method))cash=v('amount');
   else if(method==='YAPE')yape=v('amount');
   else throw Error('Fila '+row.n+': indica si el monto es efectivo o Yape.');
  }
  if(!raw&&(tidy(cash)||tidy(yape)))throw Error('Falta el cliente en la fila '+row.n+'.');
  for(const amount of [cash,yape])if(tidy(amount)&&(!Number.isSafeInteger(cent(amount))||cent(amount)<0))throw Error('Revisa el importe en la fila '+row.n+'.');
  if(!byDate.has(date))byDate.set(date,[]);
  byDate.get(date).push({n:row.n,a:[,,v('time'),raw,cash,yape,v('desc'),v('expense')]});
 }
 const result={receipts:[],expenses:[],notes:[],warnings:[]};
 for(const [date,rows] of byDate){
  const normalized=[{n:0,a:[,,date]},{n:0,a:[,,'HORA','CLIENTE','EFECTIVO','YAPE','GASTOS','IMPORTE']},...rows];
  const parsed=noteSheet({offset:sheet.offset,rows:normalized},Number(date.slice(0,4)))[date];
  for(const key of Object.keys(result))result[key].push(...parsed[key]);
 }
 if(!result.receipts.length&&!result.expenses.length&&!result.notes.length)throw Error('Este cuadro está vacío. Revisa los encabezados y las columnas.');
 return result;
}
function refreshPaymentPreview(){
 const p=pendingImport,box=$('#importSummary');
 p.input=null;
 try{
  const data=parsePaymentBlock(p.sheets[p.block.si],p.block);p.input=data;
  p.date=[...data.receipts,...data.expenses,...data.notes].map(r=>r.date).sort().at(-1);
  previewImport();
  const examples=data.receipts.slice(0,5);
  if(examples.length)box.insertAdjacentHTML('afterbegin',table(['Primeros cobros','Fecha','!Efectivo','!Yape'],examples.map(r=>'<tr>'+td(esc(r.raw))+td(short(r.date))+td(money(r.cash),'num')+td(money(r.yape),'num')+'</tr>')));
 }catch(e){box.innerHTML='<p class="error">'+esc(e.message)+'</p>';}
}
document.addEventListener('change',e=>{
 const el=e.target,p=pendingImport;if(!p?.block)return;
 const b=p.block;
 if(el.id==='paySheet'||el.id==='payHeader'){
  if(el.id==='paySheet')b.si=Number(el.value);
  const sh=p.sheets[b.si],index=el.id==='paySheet'?0:sh.rows.findIndex(r=>r.n===Number(el.value));
  if(index<0){p.input=null;$('#importSummary').textContent='Esa fila no contiene encabezados.';return;}
  b.i=index;b.cols=guessPaymentColumns(sh.rows[index]);b.manual=true;renderPaymentMap();return;
 }
 if(el.dataset.payCol)b.cols[el.dataset.payCol]=Number(el.value);
 else if(el.id==='payFallback')b.date=el.value;
 else if(el.id==='payDefault')b.method=el.value;
 else return;
 refreshPaymentPreview();
});
