'use strict';
let records=[];
const unknown='Por asignar';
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
  const saved=aliases[k], market=tidy(saved.market);
  return {name:saved.name,market:!market||['POR ASIGNAR','CONTADO','LOCAL','MERCADO LOCAL','SIN MERCADO'].includes(norm(market))?'Mercado local':market};
 }
 if(/^(CONTADO|CONTDO|COTADO|CONTAD|CONTA)(\s+\d+)?$/.test(k)) return {name:'Contado'+(k.match(/\s+\d+$/)?.[0]||''),market:'Mercado local'};
 for(const [market,...ends] of marketAliases) for(const end of ends) {
  if(k.endsWith(' '+end)) return {name:label(tidy(raw).slice(0,-end.length).trim()),market};
 }
 return {name:label(raw),market:'Mercado local'};
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dec=v=>v==null?'—':Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=c=>'S/ '+dec(c/100);
const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0);
const count=rows=>new Set(rows.map(r=>r.id)).size;
const dateLabel=d=>new Date(d+'T12:00:00Z').toLocaleDateString('es-PE',{day:'numeric',month:'long',year:'numeric',weekday:'long',timeZone:'UTC'});
const localMarket = 'Mercado local';
const cashName = /^(?:CONTADO|CONTDO|COTADO|CONTAD|CONTA)(?:[\s-]*\d+)?$/;
function reportMarket(row) {
  const market = tidy(row.market);
  if (cashName.test(norm(row.name)) || cashName.test(norm(market)) ||
      ['', 'POR ASIGNAR', 'SIN ASIGNAR', 'SIN MERCADO', 'LOCAL', 'MERCADO LOCAL', '-', '—'].includes(norm(market))) return localMarket;
  return market;
}
function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = reportMarket(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups].sort(([a],[b]) => Number(a === localMarket) - Number(b === localMarket) || a.localeCompare(b,'es',{numeric:true}));
}
function header(title,date,category) {
  return '<div class="mast"><div class="brand"><span class="mark">J</span>Avícola Judá</div><span class="meta">'+'Control interno'+'</span></div><div class="hero"><div><span class="kicker">'+category+'</span><h1>'+esc(title)+'</h1><p class="date">'+dateLabel(date)+'</p></div></div>';
}
function cards(rows) {
  const fields=[['Pedidos',count(rows)],['Gallinas',sum(rows,'qty')],['Peso de cobro'+' (kg)',dec(sum(rows,'kg'))],['Importe despachado',money(sum(rows,'cents'))]];
  return '<div class="stats">'+fields.map(([label,value])=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>').join('')+'</div>';
}
function ths(cols){return '<thead><tr>'+cols.map((v,i)=>'<th scope="col"'+(i===0?' class="l"':'')+'>'+v+'</th>').join('')+'</tr></thead>'}
function totalsRow(label,rs) {
  const qty=sum(rs,'qty'),kg=sum(rs,'kg');
  return '<tr class="sub"><td class="l">'+label+'</td><td>'+qty+'</td><td>'+dec(kg)+'</td><td>'+dec(qty?kg/qty:0)+'</td><td></td><td>'+dec(sum(rs,'cents')/100)+'</td></tr>';
}
function marketSheet(market,rs,date) {
  const tickets=new Map();
  for (const row of rs) {
    if (!tickets.has(row.id)) tickets.set(row.id,[]);
    tickets.get(row.id).push(row);
  }
  const lines=[...tickets.values()].sort((a,b)=>a[0].name.localeCompare(b[0].name,'es'));
  const cols=['Cliente y pedido','Gallinas','Peso de cobro (kg)','Promedio kg/gallina','S/ por kg','Importe S/'];
  const body=lines.map(ticket=>{
    const detail=ticket.map(r=>'<tr><td class="l"><strong>'+esc(r.name)+'</strong><span class="muted">'+esc(r.ref)+'</span>'+(r.returnNote?'<small class="muted">'+esc(r.returnNote)+'</small>':'')+'</td><td>'+r.qty+'</td><td>'+dec(r.kg)+'</td><td>'+dec(r.qty?r.kg/r.qty:0)+'</td><td>'+dec(r.price)+'</td><td>'+dec(r.cents/100)+'</td></tr>').join('');
    return '<tbody>'+detail+(ticket.length>1?totalsRow('Total del pedido',ticket):'')+'</tbody>';
  }).join('');
  const notes = [];
  if (market===localMarket) notes.push('Incluye las ventas anotadas como Contado y los despachos sin mercado asignado.');
  return '<article class="sheet">'+header(market,date,'Reporte por mercado')+cards(rs)+'<h2 class="summarytitle">Detalle de pedidos por cliente</h2><div class="scroll"><table class="grid orders">'+ths(cols)+body+'<tbody>'+totalsRow('Total del mercado',rs)+'</tbody></table></div>'+(notes.length?'<p class="legend">'+notes.join(' ')+'</p>':'')+'</article>';
}
function summarySheet(groups,rows,date) {
  const summaryRow=(market,rs,total=false)=>{const qty=sum(rs,'qty'),kg=sum(rs,'kg');return '<tr'+(total?' class="sub"':'')+'><td class="l">'+esc(market)+'</td><td>'+count(rs)+'</td><td>'+qty+'</td><td>'+dec(kg)+'</td><td>'+dec(qty?kg/qty:0)+'</td><td>'+dec(sum(rs,'cents')/100)+'</td></tr>';};
  return '<article class="sheet">'+header('Resumen general',date,'Cierre de despachos')+cards(rows)+'<h2 class="summarytitle">Totales por mercado</h2><div class="scroll"><table class="grid summary">'+ths(['Mercado','Pedidos','Gallinas','Cobro kg','Promedio kg/gallina','Importe S/'])+'<tbody>'+groups.map(([m,rs])=>summaryRow(m,rs)).join('')+summaryRow('Total de la jornada',rows,true)+'</tbody></table></div></article>';
}

function dailyMessage(date,scope,groups){
 const selected=scope.startsWith('m')?groups.slice(Number(scope.slice(1)),Number(scope.slice(1))+1):groups;
 const text=['Avícola Judá · Despachos',dateLabel(date)];
 const stats=rs=>{
  const birds=sum(rs,'qty'),weight=sum(rs,'kg');
  return birds+(birds===1?' gallina':' gallinas')+' · '+dec(weight)+' kg · promedio '+dec(birds?weight/birds:0)+' kg/ave · '+money(sum(rs,'cents'));
 };
 for(const [market,rows] of selected){
  text.push('',market);
  if(scope!=='summary'){
   for(const row of rows){
    const rate=row.piece&&row.basePrice!=null?' · '+money(Math.round(row.basePrice*100))+'/ave'+(row.price==null?'':' · equiv. '+money(Math.round(row.price*100))+'/kg'):'';
    text.push(row.name+' · '+row.ref.split(' · ').slice(0,3).join(' · '),stats([row])+rate);
    if(row.returnNote)text.push(row.returnNote);
   }
  }
  text.push('Total del mercado · '+stats(rows));
 }
 if(scope==='all'||scope==='summary')text.push('','Total de la jornada · '+stats(selected.flatMap(([,rs])=>rs)));
 return text.join('\n');
}
function bindDailyMessage(){
 const dialog=document.querySelector('#message-dialog'),area=document.querySelector('#message-body'),status=document.querySelector('#copy-status');
 document.querySelector('#daily-message').onclick=()=>{
  const date=document.querySelector('#days').value;
  area.value=dailyMessage(date,document.querySelector('#scope').value,groupRows(records.filter(r=>r.date===date)));
  status.textContent='';dialog.showModal();
 };
 document.querySelector('#message-close').onclick=()=>dialog.close();
 document.querySelector('#message-copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(area.value);status.textContent='Mensaje copiado.';}
  catch{area.focus();area.select();status.textContent='Texto seleccionado. Usa la opción Copiar de tu dispositivo.';}
 };
}

function render(){
  const date=document.querySelector('#days').value;
  const rows=records.filter(r=>r.date===date);
  const groups=groupRows(rows);
  const select=document.querySelector('#scope');
  const wanted=select.value;
  select.innerHTML='<option value="all">Todos + resumen</option>'+groups.map(([m],i)=>'<option value="m'+i+'">'+esc(m)+'</option>').join('')+'<option value="summary">Resumen general</option>';
  select.value=wanted==='summary'||groups.some((g,i)=>'m'+i===wanted)?wanted:'all';
  const sheets=groups.flatMap(([m,rs],i)=>select.value==='all'||select.value==='m'+i?[marketSheet(m,rs,date)]:[]);
  if(select.value==='all'||select.value==='summary') sheets.push(summarySheet(groups,rows,date));
  packSheets(sheets);
}

function packSheets(sheets) {
 const target=document.querySelector('#pages');
 target.replaceChildren();
 const measure=document.createElement('div');
 measure.className='folio pack-measure';
 document.body.append(measure);
 const pages=[];
 const limit=269*96/25.4;
 for(const html of sheets){
   measure.innerHTML=html;
   const article=measure.firstElementChild;
   const height=article.getBoundingClientRect().height;
   const summary=article.querySelector('.summary')!==null;
   const candidates=summary?pages.slice(-1):pages;
   let page=candidates.find(p=>p.used+height+28<=limit);
   if(!page){page={items:[],used:0};pages.push(page);}
   if(height>limit)article.classList.add('long');
   page.used+=height+(page.items.length?28:0);
   page.items.push(article);
 }
 measure.remove();
 for(const page of pages){
   const wrap=document.createElement('div');wrap.className='folio';wrap.append(...page.items);target.append(wrap);
 }
}

async function initReport(){
 try{
  const auth=window.judaAuth;
  if(!auth.session()){location.replace('/acceso');return;}
  const user=await auth.user();
  const entries=await auth.db('/juda_ledgers?select=payload&user_id=eq.'+encodeURIComponent(user.id));
  const data=entries[0]?.payload;
  if(!data?.tickets?.length){document.querySelector('#error').textContent='Aún no hay despachos registrados.';return;}
  const notesByTicket=new Map();
  for(const r of data.returns||[]){
   if(!r.target)continue;
   const birds=sum(r.lines,'qty'),weight=sum(r.lines,'live'),value=sum(r.lines,'amount');
   const note='Devolución del '+r.date.split('-').reverse().join('/')+' · #'+r.no+' · '+birds+(birds===1?' gallina':' gallinas')+' · '+dec(weight)+' kg · '+money(value)+' (solo observación)';
   if(!notesByTicket.has(r.target))notesByTicket.set(r.target,[]);
   notesByTicket.get(r.target).push(note);
  }
  records=data.tickets.flatMap(t=>{
      if(!Array.isArray(t.lines)||!t.lines.length||typeof t.raw!=='string'||!t.key||!/^\d{4}-\d{2}-\d{2}$/.test(t.date))throw Error();
      const i=identity(t.raw,data.aliases||{});
      return t.lines.map((l,index)=>{
        if(!Number.isInteger(l.qty)||!Number.isFinite(l.live)||!Number.isSafeInteger(l.amount))throw Error();
        const live=t.kind==='viva';
        const product=tidy(l.product)||(live?'Gallina viva':'Gallina pelada');
        const extra=[];
        if(!live && Number.isFinite(l.net)) extra.push('Pelado '+dec(l.net)+' kg');
        if(!live && Number.isFinite(l.merma)) extra.push('Merma '+dec(l.merma)+' kg');
        const ref=['Ticket '+t.no,product,'Pesaje '+(l.item??index+1),tidy(l.time).slice(0,5),...extra].filter(Boolean).join(' · ');
        const piece=byBird(t.raw),cents=chargeCents(t.raw,l);
        const price=piece?perKilo(cents,l.live):l.price;
        return {returnNote:index===0?(notesByTicket.get(t.key)||[]).join(' / '):'',name:tidy(i.name)||'Sin nombre',market:i.market,date:t.date,id:t.key,kg:l.live,qty:l.qty,cents,price,piece,basePrice:l.price,ref:ref+(piece&&l.price!=null?' · S/ '+dec(l.price)+'/gallina':'')};
      });
    });
    
  const days=document.querySelector('#days');
  const dates=[...new Set(records.map(r=>r.date))].sort().reverse();
  days.innerHTML=dates.map(d=>'<option>'+esc(d)+'</option>').join('');
  const requested=new URLSearchParams(location.search).get('fecha');
  if(requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && !dates.includes(requested))days.add(new Option(requested,requested),0);
  days.value=requested&&[...days.options].some(o=>o.value===requested)?requested:dates[0];
  const refresh=()=>{const any=records.some(r=>r.date===days.value);document.querySelector('#error').textContent=any?'':'No hay despachos en esta jornada.';document.querySelector('#print').disabled=!any;document.querySelector('#daily-message').disabled=!any;document.querySelector('#scope').disabled=!any;if(any)render();else document.querySelector('#pages').replaceChildren();};
  bindDailyMessage();
  days.onchange=()=>{document.querySelector('#scope').value='all';refresh();};
  document.querySelector('#scope').onchange=refresh;
  document.querySelector('#print').onclick=()=>window.print();
  refresh();
 }catch(err){if(err.status===401){location.replace('/acceso');return;}document.querySelector('#error').textContent='No se pudo cargar la jornada. Vuelve a abrir el reporte desde Despachos.';}
}
initReport();
