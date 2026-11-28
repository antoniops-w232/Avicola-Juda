// Binary Excel and delimited files are decoded in a separate, time-limited worker.
self.onmessage=({data:{bytes,csv}})=>{
 try{
  const options={type:'array',cellHTML:false,cellStyles:false,bookVBA:false,raw:true};
  let input=bytes;
  if(csv){
   input=new TextDecoder('utf-8').decode(bytes);
   if(input.includes('\uFFFD'))input=new TextDecoder('windows-1252').decode(bytes);
   options.type='string';
  }
  const book=XLSX.read(input,options);
  const sheets=book.SheetNames.flatMap((name,i)=>{
   if(book.Workbook?.Sheets?.[i]?.Hidden)return [];
   const sheet=book.Sheets[name],rows=new Map();
   for(const address of Object.keys(sheet)){
    if(!/^[A-Z]+[1-9]\d*$/.test(address))continue;
    const cell=sheet[address],{r,c}=XLSX.utils.decode_cell(address);
    if(c>16383||r>=1048576||cell.v==null)continue;
    if(!rows.has(r))rows.set(r,{n:r+1,a:[]});
    rows.get(r).a[c]=cell.t==='e'?'#ERROR':cell.v;
   }
   return [{name,rows:[...rows.values()].sort((a,b)=>a.n-b.n),offset:book.Workbook?.WBProps?.date1904?1462:0}];
  });
  self.postMessage({sheets});
 }catch{self.postMessage({error:'No se pudo leer el archivo. Revisa que sea un Excel válido y esté sin contraseña.'});}
};
