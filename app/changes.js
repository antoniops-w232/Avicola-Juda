const recordKeys={tickets:'key',returns:'key',receipts:'id',expenses:'id',notes:'id',weeklies:'id',contacts:'id'};
function ledgerChanges(before,after){
 const changes={date:after.date,records:{}};
 for(const [name,key] of Object.entries(recordKeys)){
  const old=new Map((before[name]||[]).map(row=>[row[key],row]));
  const put=[];
  for(const row of after[name]||[]){
   if(JSON.stringify(old.get(row[key]))!==JSON.stringify(row))put.push(row);
   old.delete(row[key]);
  }
  if(put.length||old.size)changes.records[name]={put,remove:[...old.keys()]};
 }
 if(JSON.stringify(before.aliases)!==JSON.stringify(after.aliases))changes.aliases=after.aliases;
 return changes;
}
function applyLedgerChanges(state,changes){
 if(typeof changes?.records!=='object'||!changes.records||Array.isArray(changes.records)||!dateCell(changes.date))throw Error('Cambios no válidos.');
 state.date=changes.date;
 for(const [name,edit] of Object.entries(changes.records)){
  if(!Object.hasOwn(recordKeys,name)||!Array.isArray(edit.put)||!Array.isArray(edit.remove))throw Error('Registros no válidos.');
  const key=recordKeys[name],known=new Map((state[name]||[]).map(row=>[row[key],row]));
  for(const id of edit.remove)known.delete(id);
  for(const row of edit.put){if(typeof row?.[key]!=='string')throw Error('Identificador no válido.');known.set(row[key],row);}
  state[name]=[...known.values()];
 }
 if(changes.aliases!==undefined)state.aliases=changes.aliases;
}
