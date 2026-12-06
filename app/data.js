'use strict';
const unknown = 'Por asignar';
const tidy = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const norm = v => tidy(v).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
const label = v => tidy(v).toLocaleLowerCase('es-PE').replace(/(^|\s)(\p{L})/gu, (m,s,c) => s+c.toUpperCase()).replace(/\bDe\b/g,'de');
const marketAliases = [
 ['3 Estrellas','3 ESTRELLAS','TRES ESTRELLAS'],['2 de Mayo','DOS DE MAYO','2 DE MAYO'],['3 de Octubre','3 DE OCTUBRE','TRES DE OCTUBRE'],
 ['La Victoria','LA VICTORIA'],['Buenos Aires','BUENOS AIRES','BUENOS AIRE','BB.AA','BB.AA.','BB AA'],['Perla','PERLA'],['Centro','CENTRO'],['Progreso','PROGRESO'],
 ['Santa','SANTA'],['Israelita','ISRAELITA'],['Miramar','MIRAMAR'],['Sierra','SIERRA']
];
function identity(raw, aliases) {
 const k=norm(raw);
 if (byBird(raw)) {
  const baseName=tidy(raw).replace(/\s+pieza$/i,'');
  return {name:aliases[k]?.name || label(baseName),market:'Pieza'};
 }
 if(Object.hasOwn(aliases,k)) {
  const saved=aliases[k];
  const market=['',unknown,'CONTADO','LOCAL','MERCADO LOCAL','SIN MERCADO','POR ASIGNAR'].includes(norm(saved.market))?'Mercado local':saved.market;
  return {name:saved.name,market};
 }
 if(/^(CONTADO|CONTDO|COTADO|CONTAD|CONTA)(\s+\d+)?$/.test(k)) return {name:'Contado'+(k.match(/\s+\d+$/)?.[0]||''),market:'Mercado local'};
 for(const [market,...ends] of marketAliases) for(const end of ends) {
  if(k.endsWith(' '+end)) return {name:label(tidy(raw).slice(0,-end.length).trim()),market};
 }
 return {name:label(raw),market:'Mercado local'};
}
function numberOf(v) {
 if(typeof v==='number') return Number.isFinite(v)?v:NaN;
 let s=tidy(v).replace(/^S\/\.?\s*/i,'');
 if(!s) return NaN;
 if(/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) s=s.replaceAll(',','');
 else if(/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s=s.replaceAll('.','').replace(',','.');
 else if(/^-?\d+,\d+$/.test(s)) s=s.replace(',','.');
 return /^-?\d+(\.\d+)?$/.test(s)?Number(s):NaN;
}
const cent=v=>Math.round((numberOf(v)+Number.EPSILON)*100);
const sum=(arr,fn)=>arr.reduce((n,x)=>n+fn(x),0);
const dayISO=(y,m,d)=>{let u=new Date(Date.UTC(+y,+m-1,+d));return u.getUTCFullYear()===+y&&u.getUTCMonth()===+m-1&&u.getUTCDate()===+d?u.toISOString().slice(0,10):'';};
function dateCell(v,offset=0) {
 if(typeof v==='number'&&v>20000&&v<100000) return new Date(Date.UTC(1899,11,30)+(Math.floor(v)+offset)*86400000).toISOString().slice(0,10);
 const s=tidy(v);let m=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
 if(m) return dayISO(m[3],m[2],m[1]);
 m=s.match(/^(\d{4})-(\d\d)-(\d\d)(?:T.*)?$/);return m?dayISO(m[1],m[2],m[3]):'';
}
function timeCell(v){
 if(typeof v==='number' && v>=0 && v<1){let s=Math.round(v*86400)%86400;return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');}
 let m=tidy(v).match(/^(\d{1,2}):(\d\d)(?::(\d\d))?$/);
 return m&&+m[1]<24&&+m[2]<60&&+(m[3]||0)<60?[m[1],m[2],m[3]||'00'].map(n=>n.padStart(2,'0')).join(':'):'';
}
const getTags=(n,t)=>Array.from(n.getElementsByTagNameNS('*',t));
const xml=text=>{let doc=new DOMParser().parseFromString(text,'application/xml');if(getTags(doc,'parsererror').length) throw Error('El Excel contiene datos XML ilegibles.');return doc;};
async function readExcel(file) {
 if(!/\.xls[xm]$/i.test(file.name)) throw Error('Selecciona un archivo de Excel con extensión .xlsx.');
 if(file.size>30*1024*1024) throw Error('La prueba admite archivos de hasta 30 MB.');
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const part=async p=>{let z=zip.file(p);if(!z)throw Error('Falta una hoja o una parte del Excel.');return xml(await z.async('string'));};
 const wb=await part('xl/workbook.xml'), rels=await part('xl/_rels/workbook.xml.rels');
 const targets=Object.fromEntries(getTags(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 const strings=zip.file('xl/sharedStrings.xml')?getTags(await part('xl/sharedStrings.xml'),'si').map(si=>getTags(si,'t').map(t=>t.textContent).join('')):[];
 const sheets=[];const offset=['1','true'].includes(getTags(wb,'workbookPr')[0]?.getAttribute('date1904'))?1462:0;
 for(const sh of getTags(wb,'sheet')){
  if(['hidden','veryHidden'].includes(sh.getAttribute('state')))continue;
  let target=targets[sh.getAttribute('r:id')];if(!target) continue;
  let path=new URL(target,'https://xlsx.local/xl/workbook.xml').pathname.slice(1);
  if(!path.includes('/worksheets/')) continue;
  const rows=getTags(await part(path),'row').map(row=>{
   const a=[];for(const c of getTags(row,'c')){
    const pos=c.getAttribute('r')?.match(/^[A-Z]+/);if(!pos)continue;
    const i=[...pos[0]].reduce((n,l)=>n*26+l.charCodeAt(0)-64,0)-1;
    const type=c.getAttribute('t'), v=getTags(c,'v')[0]?.textContent;
    if(type==='inlineStr') a[i]=getTags(c,'t').map(t=>t.textContent).join('');
    else if(v!==undefined) a[i]=type==='s'?strings[Number(v)]:!type||type==='n'?Number(v):v;
   }
   return {n:+row.getAttribute('r'),a};
  });sheets.push({name:sh.getAttribute('name'),rows,offset});
 }
 return sheets;
}
const header=v=>norm(v).replace(/[^A-Z0-9]/g,'');
const ticketKey=(date,no,kind)=>date+'#'+(kind==='viva'?'viva#':'')+no;
const ticketRef=t=>'#'+t.no+(t.kind==='viva'?' · Gallina viva':'');
const validWeight=v=>Number.isFinite(v)&&v>=0;
function validLiveWeights(line){
 return Number.isInteger(line.crates)&&line.crates>=0&&[line.gross,line.tare,line.live].every(validWeight)
  &&Math.abs(line.gross-line.tare-line.live)<=0.011;
}
function reportSheet(sheet) {
 const {rows,offset}=sheet;
 const top=rows.findIndex(r=>r.a.some(x=>header(x).includes('TICKET'))&&r.a.some(x=>header(x)==='CLIENTE'));
 if(top<0)return null;
 const h=rows[top].a.map(header);
 const idx=(...keys)=>h.findIndex(v=>keys.includes(v));
 const cols={ticket:h.findIndex(v=>v&&v.includes('TICKET')),client:idx('CLIENTE'),date:idx('FECHA'),item:idx('ITEN','ITEM'),qty:idx('CANT','CANTIDAD'),live:idx('PVIVO','PESOVIVO'),net:idx('PPELADO','PESOPELADO'),merma:idx('MERMA','AUMENTO'),price:idx('SXKG','PRECIOKG','SOKG'),total:idx('STOTAL','TOTAL'),time:idx('HORA'),product:idx('PRODUCTO'),status:idx('ESTADO')};
 const isLive=cols.net<0 && idx('NETO','PESONETO')>=0;
 if(isLive){
  cols.live=idx('NETO','PESONETO');
  cols.gross=idx('BRUTO','PESOBRUTO');cols.tare=idx('TARA');cols.crates=idx('NJABAS','NOJABAS','JABAS','NROJABAS');
 }
 const weightKeys=isLive?['gross','tare','crates','price']:['net'];
 for(const k of ['ticket','client','date','item','qty','live','total','time',...weightKeys]) if(cols[k]<0) throw Error('Faltan columnas del reporte de pesaje. Revisa los encabezados originales del Excel.');
 const tickets=[];let current=null;let footer=null;
 const checks=(row, lines, desc)=>{
  for(const k of ['qty','live','total',...(isLive?['gross','tare','crates']:['net'])]){
   const val=k==='total'?cent(row[cols[k]]):numberOf(row[cols[k]]);
   if(!Number.isFinite(val)||Math.abs(sum(lines,l=>k==='total'?l.amount:l[k])-val)>(k==='total'?0:0.011)) throw Error(desc+' no coincide con sus líneas de pesaje. Revisa la fila en el Excel.');
  }
 };
 for(const {n,a} of rows.slice(top+1)){
  const val=k=>a[cols[k]], item=tidy(val('item'));
  if(!a.some(x=>tidy(x)))continue;
  if(norm(item).startsWith('TOTAL')){
   if(current){checks(a,current.lines,'El subtotal del ticket '+current.no);current=null;}
   else{footer={n,a};}
   continue;
  }
  if(header(val('client'))==='CLIENTE') continue;
  if(!/^\d+$/.test(item)){
   if(tidy(val('ticket'))||tidy(val('total'))) throw Error('Fila '+n+' sin número de ítem válido.');
   continue;
  }
  if(tidy(val('ticket'))){
   let no=tidy(val('ticket')),raw=tidy(val('client')),date=dateCell(val('date'),offset);
   if(!raw||!date) throw Error('Falta cliente o fecha en la fila '+n+'.');
   const key=ticketKey(date,no,isLive?'viva':'pelada');
   current={key,no,raw,date,lines:[]};tickets.push(current);
   if(isLive)current.kind='viva';
  }
  if(!current)throw Error('La fila '+n+' tiene un pesaje sin ticket.');
  let status=tidy(val('status'));if(status&&!['*','EDITADO','ACTIVO','VIGENTE'].includes(norm(status))&&!(isLive&&norm(status)==='MANUAL'))throw Error('Revisa el estado «'+status+'» de la fila '+n+' antes de importar.');
  const l={item:+item,qty:numberOf(val('qty')),live:numberOf(val('live')),net:numberOf(val('net')),price:numberOf(val('price')),amount:cent(val('total')),time:timeCell(val('time')),product:tidy(val('product')),status};
  if(isLive){
   l.net=null;l.gross=numberOf(val('gross'));l.tare=numberOf(val('tare'));l.crates=numberOf(val('crates'));
   if(!validLiveWeights(l)||!validWeight(l.price))throw Error('Revisa las jabas, bruto, tara, neto y precio en la fila '+n+'.');
  }
  if(!Number.isInteger(l.qty)||l.qty<1||!validWeight(l.live)||!(isLive||validWeight(l.net))||!Number.isSafeInteger(l.amount)||l.amount<0||!l.time||current.lines.some(x=>x.item===l.item)) throw Error('Cantidad, peso, hora, importe o ítem inválido en la fila '+n+'.');
  if(!Number.isFinite(l.price))l.price=null;
  const merma=val('merma');
  if(tidy(merma)){l.merma=numberOf(merma);if(!Number.isFinite(l.merma)||l.merma<0)throw Error('Merma inválida en la fila '+n+'.');}
  current.lines.push(l);
 }
 if(!tickets.length)throw Error('El reporte no contiene tickets.');
 if(footer)checks(footer.a,tickets.flatMap(t=>t.lines),'El total general de la fila '+footer.n);
 return tickets;
}
const months=['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
function noteDate(v,year,offset){
 const d=dateCell(v,offset);if(d)return d;
 const s=norm(v).replace('SETIEMBRE','SEPTIEMBRE'),m=s.match(/(?:^|\s)(\d{1,2})\s*(?:DE\s*)?([A-Z]+)(?:\s+(?:DE[L]?\s+)?(\d{4}))?\s*$/);
 if(!m||!months.includes(m[2]))return '';
 return dayISO(m[3]||year,months.indexOf(m[2])+1,m[1]);
}
function noteSheet(sheet,year){
 const days={};let date='',activeDate='',active=null,h=null,yearHint=year,instances=new Map(),markerWarning='';
 for(const {n,a} of sheet.rows){
  const marker=noteDate(a[2],yearHint,sheet.offset);if(marker){
   date=marker;yearHint=+date.slice(0,4);active=null;h=null;
   const weekday=['DOMINGO','LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];
   const printed=[norm(a[2]).split(' ')[0],norm(a[3])].find(x=>weekday.includes(x));
   markerWarning=printed&&printed!==weekday[new Date(marker+'T12:00:00Z').getUTCDay()]?'Fila '+n+': el día de la semana escrito no coincide con la fecha. Verifica el encabezado en el Excel.':'';
   continue;
  }
  const keys=a.map(header);
  if(keys.some(x=>['NOMBRES','CLIENTE','NOMBRE'].includes(x))&&keys.includes('EFECTIVO')&&keys.includes('YAPE')){
   if(!date)continue;
   if(days[date]){days[date].warnings.push('Encabezado repetido para esta fecha en la fila '+n+'.');}
   active=days[date]??={receipts:[],expenses:[],notes:[],warnings:[]};h={name:keys.findIndex(v=>['NOMBRES','CLIENTE','NOMBRE'].includes(v)),cash:keys.indexOf('EFECTIVO'),yape:keys.indexOf('YAPE'),time:keys.indexOf('HORA'),desc:keys.indexOf('GASTOS'),expense:keys.indexOf('IMPORTE')};
   if(h.expense<0&&h.desc>=0&&keys[h.desc+1]==='GASTOS')h.expense=h.desc+1;
   if(h.time<0)h.time=h.name-1;
   if(markerWarning)active.warnings.push(markerWarning);
   activeDate=date;date='';continue;
  }
  if(!active||!h)continue;
  if(a.some(x=>norm(x)==='AVICOLA')){active=null;h=null;continue;}
  const raw=tidy(a[h.name]),time=timeCell(a[h.time]),d=activeDate;
  if(/^(SUB\s?TOTAL|TOTAL|ENTREGUE|ENTREGADO|A FAVOR|FALTANTE|SALDO FINAL)(\s|$)/.test(norm(raw)))continue;
  let desc=tidy(a[h.desc]),exp=a[h.expense];if(h.expense===h.desc+1&&Number.isFinite(numberOf(desc))&&!Number.isFinite(numberOf(exp))){[desc,exp]=[tidy(exp),desc];}
  const cash=a[h.cash],yape=a[h.yape];
  const amounts=[cash,yape].map(v=>tidy(v)?cent(v):0);
  const base=[d,time,norm(raw)].join('|');const seq=(instances.get(base)||0)+1;instances.set(base,seq);const key='n|'+base+'|'+seq;
  if((tidy(cash)||tidy(yape))&&amounts.some(c=>!Number.isSafeInteger(c)||c<0)) active.warnings.push('Fila '+n+': revisa los importes de efectivo o Yape.');
  else if(amounts[0]+amounts[1]>0) {
   active.receipts.push({id:key,date:d,time,raw:raw||'Sin nombre',cash:amounts[0],yape:amounts[1],alloc:[],source:'Anotación',row:n});
   if(!time||!raw)active.warnings.push('Fila '+n+': ingreso con nombre u hora incompletos.');
  }
  if(tidy(exp)&&Number.isSafeInteger(cent(exp))&&cent(exp)>0)active.expenses.push({id:key+'|g',date:d,time,desc:desc||'Gasto sin concepto',amount:cent(exp),row:n});
  else if(desc||tidy(exp)){active.notes.push({id:key+'|o',date:d,text:[desc,tidy(exp)].filter(Boolean).join(' · '),row:n});}
 }
 return days;
}
const isPieceTicket = t => byBird(t.raw);
const lineCharge = (line,ticket) => chargeCents(ticket.raw,line);
const billed = t => sum(t.lines, line => lineCharge(line,t));
const paymentIndexes=new WeakMap();
function paid(state,key){
 if(state!==S)return sum(state.receipts.filter(p=>!p.void),p=>sum(p.alloc.filter(a=>a.key===key),a=>a.cents));
 if(!paymentIndexes.has(state)){
  const byTicket=new Map();
  for(const p of state.receipts)if(!p.void)for(const a of p.alloc)byTicket.set(a.key,(byTicket.get(a.key)||0)+a.cents);
  paymentIndexes.set(state,byTicket);
 }
 return paymentIndexes.get(state).get(key)||0;
}
const left=(state,t)=>Math.max(0,billed(t)-paid(state,t.key));
const free=p=>p.cash+p.yape-sum(p.alloc,a=>a.cents);
const isReturn=t=>/(?:^|\s)ANA\s+DEV\.?(?=$|[\s,;:/()-])/.test(norm(t.raw));
function validClientPhone(value){
 return typeof value==='string' && (value.startsWith('51')?/^519\d{8}$/:/^[1-9]\d{7,14}$/).test(value);
}
function normalizeClientPhone(value){
 const input=value.trim();
 if(!/^\+?[\d ().-]+$/.test(input))return '';
 let digits=input.replace(/\D/g,'');
 if(!input.startsWith('+') && /^9\d{8}$/.test(digits))digits='51'+digits;
 else if(!input.startsWith('+') && !digits.startsWith('51'))return '';
 return validClientPhone(digits)?digits:'';
}
function empty(){return {version:1,revision:0,tickets:[],returns:[],contacts:[],receipts:[],expenses:[],notes:[],aliases:{},date:'2026-11-06'};}
function importTicketId(t){
 const no=t.no.replace(/^0+(?=\d+$)/,'');
 return ticketKey(t.date,no,t.kind);
}
function saleContents(t){
 const lines=t.lines.slice().sort((a,b)=>a.item-b.item);
 return JSON.stringify([norm(t.raw),lines.map(l=>[l.item,l.qty,l.live,l.net,l.price,l.amount,l.time,norm(l.product),l.gross,l.tare,l.crates])]);
}

function mergeCashRows(existing,incoming,groupKey,details,summary){
 if(!incoming.length)return [];
 const groups=new Map();
 function group(row){
  const id=groupKey(row);
  if(!groups.has(id))groups.set(id,{saved:0,counts:new Map(),unmatched:[]});
  return groups.get(id);
 }
 const ids=new Set(existing.map(row=>row.id));
 for(const row of existing){
  if(!row.id.startsWith('n|'))continue;
  const g=group(row),key=details(row);
  g.saved++;
  g.counts.set(key,(g.counts.get(key)||0)+1);
 }
 for(const row of incoming){
  const g=group(row),key=details(row),count=g.counts.get(key)||0;
  if(count){
   g.saved--;
   g.counts.set(key,count-1);
   summary.dups++;
  }else g.unmatched.push(row);
 }
 const added=[];
 for(const g of groups.values()){
  // If the export omits an old movement from this group, a different amount
  // could be a correction. Keep these rows for the operator to review.
  if(g.saved){
   summary.conflicts.push(...g.unmatched.map(row=>'Caja: fila '+row.row+' · '+row.date));
   continue;
  }
  for(const row of g.unmatched){
   let id=row.id,sequence=1;
   while(ids.has(id))id=row.id+'@'+(++sequence);
   ids.add(id);
   const entry={...row,id};
   existing.push(entry);
   added.push(entry);
  }
 }
 return added;
}

function merge(state,input){
 const summary={added:0,dups:0,conflicts:[],newRows:{tickets:[],receipts:[],expenses:[],notes:[]}};
 const map=new Map([...state.tickets,...(state.returns||[])].map(t=>[importTicketId(t),t]));
 for(const t of input.tickets||[]){
  const id=importTicketId(t),prev=map.get(id);
  if(prev){
   const oldMerma=new Map(prev.lines.map(l=>[l.item,l.merma]));
   const mermaChanged=t.lines.some(l=>oldMerma.get(l.item)!=null&&l.merma!=null&&oldMerma.get(l.item)!==l.merma);
   if(saleContents(prev)!==saleContents(t)||mermaChanged)
    summary.conflicts.push((t.kind==='viva'?'Vivo':'Pelado')+' · ticket '+t.no+' · '+t.date);
   else summary.dups++;
   continue;
  }
  const target=isReturn(t)?(state.returns??=[]):state.tickets;
  target.push(t);
  map.set(id,t);
  summary.newRows.tickets.push(t);
 }
 const receiptGroup=r=>JSON.stringify([r.date,r.time,norm(r.raw)]);
 const expenseGroup=r=>JSON.stringify([r.date,r.time,norm(r.desc)]);
 const noteGroup=r=>JSON.stringify([r.date,norm(r.text)]);
 summary.newRows.receipts=mergeCashRows(state.receipts,input.receipts||[],receiptGroup,r=>JSON.stringify([r.cash,r.yape]),summary);
 summary.newRows.expenses=mergeCashRows(state.expenses,input.expenses||[],expenseGroup,r=>r.amount,summary);
 summary.newRows.notes=mergeCashRows(state.notes,input.notes||[],noteGroup,()=>'',summary);
 summary.added=Object.values(summary.newRows).reduce((n,rows)=>n+rows.length,0);
 return summary;
}
