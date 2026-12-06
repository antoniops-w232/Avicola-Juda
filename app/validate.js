function bookBackupCheck(s){
 if(s.weeklies===undefined)return;
 if(!Array.isArray(s.weeklies))throw Error('Historial de boletas inválido.');
 const ids=new Set(),ts=new Map(s.tickets.map(t=>[t.key,t]));
 for(const w of s.weeklies){
  if(!w||!/^S-\d+$/.test(w.id)||ids.has(w.id)||!dateCell(w.created)||!dateCell(w.start)||!dateCell(w.end)||w.end<w.start||w.end>dayPlus(w.start,6)||typeof w.name!=='string'||typeof w.market!=='string'||!Array.isArray(w.keys)||!w.keys.length||new Set(w.keys).size!==w.keys.length||w.keys.some(k=>!ts.has(k)||ts.get(k).date<w.start||ts.get(k).date>w.end))throw Error('El respaldo contiene una boleta semanal inválida.');
  ids.add(w.id);
 }
}
function checkBackup(b){
 const array=x=>Array.isArray(x),int=x=>Number.isSafeInteger(x)&&x>=0,str=x=>typeof x==='string',validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dateCell(d)===d;
 if(!b||b.version!==1||!array(b.tickets)||!array(b.receipts)||!array(b.expenses)||!array(b.notes)||!b.aliases||typeof b.aliases!=='object'||array(b.aliases))throw Error('Formato de respaldo no reconocido.');
 bookBackupCheck(b);
 const contacts=b.contacts??[],contactIds=new Set();
 if(!array(contacts))throw Error('El respaldo contiene celulares de clientes inválidos.');
 for(const contact of contacts){
  if(!contact||!str(contact.id)||!contact.id||contactIds.has(contact.id)||!validClientPhone(contact.phone))throw Error('El respaldo contiene celulares de clientes inválidos.');
  contactIds.add(contact.id);
 }
 if(!validDay(b.date)||(b.weeklies||[]).some(w=>![w.created,w.start,w.end].every(validDay)))throw Error('Revisa la fecha de la jornada o de la boleta.');
 for(const row of [...b.expenses,...b.receipts,...b.notes]){
  if(row.row!=null&&!int(row.row)||row.time&&(!str(row.time)||!timeCell(row.time)))throw Error('Fila u hora inválida.');
 }
 const observations=b.returns??[];
 if(!array(observations))throw Error('Las devoluciones del respaldo son inválidas.');
 const allTickets=[...b.tickets,...observations];
 for(const t of allTickets)if(!Array.isArray(t.lines)||t.lines.some(l=>!int(l.item)||l.price!=null&&!validWeight(l.price)||!str(l.time)))throw Error('Línea de pesaje inválida.');
 const ids=new Set(),ts=new Map();
 for(const t of allTickets){if(!str(t.raw)||!str(t.no)||!validDay(t.date)||(t.kind!=null&&!['pelada','viva'].includes(t.kind))||t.key!==ticketKey(t.date,t.no,t.kind)||ts.has(t.key)||!array(t.lines)||!t.lines.length||!t.lines.every(l=>int(l.amount)&&Number.isInteger(l.qty)&&l.qty>0&&(t.kind==='viva'?validLiveWeights(l)&&l.net==null&&l.merma==null&&validWeight(l.price):[l.live,l.net].every(validWeight))&&timeCell(l.time)&&(l.merma==null||(Number.isFinite(l.merma)&&l.merma>=0))))throw Error('El respaldo contiene un ticket inválido.');ts.set(t.key,{date:t.date,bal:Math.max(billed(t),sum(t.lines,l=>l.amount))});}
 for(const r of observations)ts.delete(r.key);
 const sales=new Map(b.tickets.map(t=>[t.key,t]));
 for(const r of observations)if(!isReturn(r)||(r.target!=null&&(!sales.has(r.target)||isReturn(sales.get(r.target)))))throw Error('Revisa el vínculo de la devolución.');
 for(const p of b.receipts){if(!str(p.id)||ids.has(p.id)||!validDay(p.date)||!str(p.raw)||!str(p.time)||!int(p.cash)||!int(p.yape)||!array(p.alloc)||p.cash+p.yape<=0||(p.other&&p.alloc.length))throw Error('El respaldo contiene un pago inválido.');ids.add(p.id);for(const a of p.alloc){const t=ts.get(a.key);if(!t||!int(a.cents)||a.cents<=0||p.date<t.date)throw Error('Vínculo de pago inválido.');if(!p.void)t.bal-=a.cents;}if(free(p)<0)throw Error('El respaldo tiene un cobro aplicado en exceso.');}
 if([...ts.values()].some(t=>t.bal<0))throw Error('Un ticket tiene más pagos que su importe.');
 for(const x of [...b.expenses,...b.notes]){if(!validDay(x.date)||!str(x.id)||ids.has(x.id))throw Error('Movimiento duplicado o fecha inválida.');ids.add(x.id);}
 if(!b.expenses.every(x=>int(x.amount)&&x.amount>0&&str(x.desc)&&str(x.time))||!b.notes.every(x=>str(x.text))||!Object.values(b.aliases).every(x=>x&&str(x.name)&&str(x.market)))throw Error('El respaldo contiene anotaciones o mercados inválidos.');
}
