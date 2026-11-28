const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync('app/src/main/assets/diaro.js','utf8');
function setup(approve=()=>true,extras={}){
 const store=new Map(), alerts=[];
 const node=()=>({style:{},append(){},replaceChildren(){},setAttribute(){},addEventListener(){}});
 const ctx=vm.createContext({document:{createElement:node,body:node(),head:node(),addEventListener(){}},window:{},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},draw(){},tab:'test',alert:x=>alerts.push(x),confirm:approve,crypto:webcrypto,TextDecoder,TextEncoder,Uint8Array,Date,DataView,Blob,DecompressionStream,btoa,...extras});
 vm.runInContext(source.replace('const oldDraw=draw;','window.qa={importFile,readImport,readTextFile,readDocx,readLegacyDoc,exportJson,exportTxt,exportDocx,diaryResults,diarySorted,diaryPage,linkedEntries,library,prepareBackup,fmt,searchTerms,highlightParts,navigationPrefs,resumePage};const oldDraw=draw;'),ctx);
 return {qa:ctx.window.qa,store,alerts};
}
const file=(name,text)=>({name,size:Buffer.byteLength(text),text:async()=>text,arrayBuffer:async()=>Uint8Array.from(Buffer.from(text)).buffer});
test('JSON válido e formato desconhecido',()=>{const {qa}=setup();assert.equal(qa.readImport('{"format":"lyriclab-diary-v1","data":{"entries":[]}}').format,'JSON LyricLab');assert.throws(()=>qa.readImport('{"format":"unknown"}'));});
test('TXT preserva acentos e estrofes',async()=>{const {qa}=setup();const body='Canção\n\nVerso com emoção';const x=await qa.readTextFile(file('letra.txt',body));assert.equal(x.tables.entries[0].text,body);});
test('TXT coletivo e binário recusados',async()=>{const {qa}=setup();await assert.rejects(qa.readTextFile(file('a.txt','LYRICLAB-TXT-V1\ntexto')));await assert.rejects(qa.readTextFile(file('b.txt','a\0b')));});
test('extensão desconhecida não grava dados',async()=>{const {qa,store,alerts}=setup();await qa.importFile(file('a.pdf','texto'));assert.equal(store.size,0);assert.match(alerts[0],/Formato não suportado/);});
test('JSON inválido não grava dados',async()=>{const {qa,store}=setup();await qa.importFile(file('a.json','{"format":"lyriclab-diary-v1","data":{"entries":[{"uid":"x"}]}}'));assert.equal(store.size,0);});

const record=(uid,text)=>({uid,title:'Teste',text,date:'1700000000000',tz_offset:'+00:00'});
const backup=(...entries)=>file('backup.json',JSON.stringify({format:'lyriclab-diary-v1',data:{entries}}));
const key='lyriclab.diaro.v1';
test('duplicata idêntica não aumenta biblioteca',async()=>{const {qa,store}=setup();const e=record('a','Verso');await qa.importFile(backup(e));assert.equal(JSON.parse(store.get(key)).entries.length,1);await qa.importFile(backup(e));assert.equal(JSON.parse(store.get(key)).entries.length,1);});
test('conflito preserva integralmente armazenamento',async()=>{const {qa,store,alerts}=setup();await qa.importFile(backup(record('a','Original')));const before=store.get(key);assert.ok(before);await qa.importFile(backup(record('b','Novo'),record('a','Alterado')));assert.equal(store.get(key),before);assert.match(alerts.at(-1),/Conflito/);});
test('cancelamento não grava',async()=>{const {qa,store}=setup(()=>false);await qa.importFile(backup(record('a','Verso')));assert.equal(store.size,0);});
test('registro inválido após registro válido não grava parcialmente',async()=>{const {qa,store}=setup();await qa.importFile(backup(record('a','Verso'),{uid:'b'}));assert.equal(store.size,0);});
test('importação adicional preserva texto anterior',async()=>{const {qa,store}=setup();await qa.importFile(backup(record('a','Original\n\nEstrofe')));await qa.importFile(backup(record('b','Novo')));const entries=JSON.parse(store.get(key)).entries;assert.equal(entries.length,2);assert.equal(entries[0].text,'Original\n\nEstrofe');});

test('XML com entidade externa recusado antes do parser',()=>{const {qa}=setup();assert.throws(()=>qa.readImport('<!DOCTYPE data [<!ENTITY x SYSTEM "file:///secret">]><data>&x;</data>'),/XML não permitido/);});
test('DOCX truncado não grava dados',async()=>{const {qa,store,alerts}=setup();await qa.importFile(file('truncado.docx','PK'));assert.equal(store.size,0);assert.match(alerts.at(-1),/DOCX inválido/);});
test('DOC sem ponte nativa não grava dados',async()=>{const {qa,store,alerts}=setup();await qa.importFile(file('antigo.doc','texto'));assert.equal(store.size,0);assert.match(alerts.at(-1),/Leitor DOC indisponível/);});

test('DOC ponte simulada preserva texto e título',async()=>{
 const {qa}=setup(()=>true,{window:{LyricDoc:{readDoc:()=>JSON.stringify({text:'Canção\n\nEmoção'})}}});
 const bytes=Uint8Array.from([208,207,17,224,161,177,26,225]);
 const result=await qa.readLegacyDoc({name:'Canção.doc',size:8,arrayBuffer:async()=>bytes.buffer});
 assert.equal(result.tables.entries[0].title,'Canção');
 assert.equal(result.tables.entries[0].text,'Canção\n\nEmoção');
});
test('TXT UTF-16 preserva caracteres',async()=>{
 const {qa}=setup();const b=Buffer.concat([Buffer.from([255,254]),Buffer.from('Coração\n\nVersão','utf16le')]);
 const result=await qa.readTextFile({name:'letra.txt',size:b.length,arrayBuffer:async()=>Uint8Array.from(b).buffer});
 assert.equal(result.tables.entries[0].text,'Coração\n\nVersão');
});

test('XML e DOCX válidos com parser DOM real',async()=>{
 const {JSDOM}=require('jsdom');
 const {DOMParser}=new JSDOM('').window;
 const {qa,store}=setup(()=>true,{DOMParser});
 const xml='<data><table name="diaro_entries"><row><uid>x</uid><title>Canção</title><text>Verso&#10;&#10;Emoção</text><date>1700000000000</date><folder_uid>f</folder_uid></row></table><table name="diaro_folders"><row><uid>f</uid><title>Música</title></row></table></data>';
 await qa.importFile(file('diaro.xml',xml));
 const saved=JSON.parse(store.get(key));
 assert.equal(saved.entries[0].text,'Verso\n\nEmoção');
 assert.equal(saved.entries[0].title,'Canção');
 assert.equal(saved.folders[0].title,'Música');
 assert.equal(saved.entries[0].folder_uid,'f');
 const {Document,Packer,Paragraph}=require('docx');
 const doc=new Document({sections:[{children:[new Paragraph('Verso'),new Paragraph(''),new Paragraph('Emoção')]}]});
 const b=await Packer.toBuffer(doc);
 const result=await qa.readDocx({name:'Canção.docx',size:b.length,arrayBuffer:async()=>Uint8Array.from(b).buffer});
 assert.equal(result.tables.entries[0].title,'Canção');
 assert.equal(result.tables.entries[0].text,'Verso\n\nEmoção');
});

function exportSetup(approve=()=>true){
 const calls=[];const env=setup(approve,{window:{LyricBackup:{save:(payload)=>calls.push({payload}),saveText:(payload,mime,filename)=>calls.push({payload,mime,filename})}}});return {...env,calls};
}
test('JSON exportado restaura títulos, textos e datas',async()=>{
 const {qa,calls}=exportSetup();const rows=[record('a','Coração\n\nVerso'),record('b','Emoção')];await qa.importFile(backup(...rows));qa.exportJson(rows);
 assert.equal(calls.length,1);const fresh=setup();await fresh.qa.importFile(file('backup.json',calls[0].payload));assert.deepEqual(JSON.parse(fresh.store.get(key)).entries,rows);
});
test('TXT individual preserva texto e coletivo mantém separadores',async()=>{
 const {qa,calls}=exportSetup();const a=record('a','Coração\n\nVerso'),b=record('b','Emoção');qa.exportTxt([a]);assert.equal(calls[0].payload,a.text);assert.equal(calls[0].mime,'text/plain');qa.exportTxt([a,b]);assert.match(calls[1].payload,/LYRICLAB-TXT-V1\n/);assert.match(calls[1].payload,/=== COMPOSIÇÃO 2 ===/);await assert.rejects(qa.readTextFile(file('coletivo.txt',calls[1].payload)));
});
test('DOCX envia títulos e textos intactos à ponte nativa',()=>{
 const {qa,calls}=exportSetup();const rows=[record('a','Coração\n\nVerso & emoção'),record('b','<texto>')];qa.exportDocx(rows);assert.equal(calls[0].mime,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');assert.deepEqual(JSON.parse(calls[0].payload),rows.map(({title,text})=>({title,text})));
});
test('exportação cancelada não chama ponte',()=>{
 const {qa,calls}=exportSetup(()=>false);const rows=[record('a','Verso')];qa.exportJson(rows);qa.exportTxt(rows);qa.exportDocx(rows);assert.equal(calls.length,0);
});
test('DOCX com controle XML inválido não chama ponte',()=>{
 const {qa,calls}=exportSetup();qa.exportDocx([record('a','a\0b')]);assert.equal(calls.length,0);
});

function recoverySetup(initial={},approve=()=>true,failKey=null){
 const store=new Map(Object.entries(initial)),alerts=[];let input,reloads=0;
 const node=()=>({style:{},append(){},click(){},addEventListener(){}});
 const ctx=vm.createContext({document:{getElementById:()=>null,head:node(),createElement(tag){const n=node();if(tag==='input')input=n;return n;}},localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem(k,v){if(k===failKey)throw Error('Quota');store.set(k,v)},removeItem:k=>store.delete(k)},draw(){},tab:'test',alert:x=>alerts.push(x),confirm:approve,location:{reload(){reloads++}},window:{}});
 vm.runInContext(fs.readFileSync('app/src/main/assets/backup.js','utf8'),ctx);
 const src=fs.readFileSync('app/src/main/assets/updates.js','utf8');
 vm.runInContext(src.replace('const previous=draw;','window.restoreQA=restoreMissing;const previous=draw;'),ctx);
 return {store,alerts,reloads:()=>reloads,async restore(values){ctx.window.restoreQA();input.files=[file('backup.json',JSON.stringify({format:'lyriclab-local-v1',values}))];await input.onchange();}};
}
test('recuperação preserva conflito e restaura somente chave ausente',async()=>{const q=recoverySetup({ll:'[]'});await q.restore({ll:JSON.stringify([{id:1,t:'A',x:'Verso',d:1}]),days:'[]','lyriclab.diaro.v1':'{}'});assert.equal(q.store.get('ll'),'[]');assert.equal(q.store.get('days'),'[]');assert.equal(q.store.has('lyriclab.diaro.v1'),false);assert.equal(q.reloads(),1);});
test('backup com JSON inválido não grava parcialmente',async()=>{const q=recoverySetup();await q.restore({days:'[]',ll:'{'});assert.equal(q.store.size,0);assert.equal(q.reloads(),0);});
test('cancelamento de recuperação preserva armazenamento',async()=>{const q=recoverySetup({ll:'[]'},()=>false);await q.restore({days:'[]'});assert.deepEqual([...q.store],[['ll','[]']]);assert.equal(q.reloads(),0);});
test('falha de gravação desfaz chaves novas',async()=>{const q=recoverySetup({ll:'[]'},()=>true,'days');await q.restore({th:'{}',days:'[]'});assert.deepEqual([...q.store],[['ll','[]']]);assert.equal(q.reloads(),0);assert.match(q.alerts.at(-1),/Quota/);});
test('aparência inválida bloqueia recuperação',async()=>{const q=recoverySetup();await q.restore({days:'[]','lyriclab.appearance':'invalid'});assert.equal(q.store.size,0);});

test('Diaro 925 registros com 10 vazios preserva metadados e reimportação',async()=>{
 const {DOMParser}=new (require('jsdom').JSDOM)('').window;
 const {qa,store}=setup(()=>true,{DOMParser});
 const rows=Array.from({length:925},(_,i)=>'<row><uid>synthetic-'+i+'</uid><title>'+(i<10?'':'Teste')+'</title><text>'+(i<10?'':'Verso&#10;Emoção')+'</text><date>1700000000000</date><folder_uid>f</folder_uid></row>').join('');
 const xml='<data version="2"><table name="diaro_entries">'+rows+'</table><table name="diaro_folders"><row><uid>f</uid><title>Teste</title></row></table></data>';
 await qa.importFile(file('DiaroBackup.xml',xml));
 const saved=JSON.parse(store.get(key));assert.equal(saved.entries.length,925);assert.equal(saved.entries.filter(e=>!e.title&&!e.text).length,10);assert.equal(saved.entries[0].folder_uid,'f');assert.equal(saved.entries[924].text,'Verso\nEmoção');
 await qa.importFile(file('DiaroBackup.xml',xml));assert.equal(JSON.parse(store.get(key)).entries.length,925);
});

test('JSON v1 rejeita estrutura de letras ou dias inválida, inclusive chaves já existentes',async()=>{const q=recoverySetup({ll:'[]'});await q.restore({th:'{}',ll:'[1]'});assert.deepEqual([...q.store],[['ll','[]']]);assert.match(q.alerts.at(-1),/Letra inválida/);await q.restore({days:'{}'});assert.deepEqual([...q.store],[['ll','[]']]);assert.match(q.alerts.at(-1),/Lista inválida/);});

test('diário pagina 10 mil registros sem perder resultados e pesquisa todo o acervo',()=>{const {qa}=setup();const rows=Array.from({length:10000},(_,i)=>({uid:String(i),title:'Letra '+i,text:i===0?'Coração distante':'Verso',date:String(i+1)}));const results=qa.diaryResults(rows,'');assert.equal(results.length,10000);assert.equal(qa.diaryPage(results,0).rows.length,80);assert.equal(qa.diaryPage(results,124).rows.at(-1).uid,'0');assert.equal(qa.diaryResults(rows,'coracao')[0].uid,'0');rows[0].text='Mudança';assert.equal(qa.diaryResults(rows,'coracao').length,0);assert.equal(qa.diaryResults(rows,'mudanca').length,1)});

test('diário integrado preserva metadados e projeta texto salvo sem duplicar vínculos',async()=>{
 const lyrics=[{id:5,diaroUid:'a',t:'Novo',x:'Letra revisada',d:1},{id:6,t:'Nativa',x:'Verso',d:2}],{qa,store}=setup(()=>true,{lt:lyrics});
 const rows=[{uid:'a',title:'Antigo',text:'Original',date:'1',folder_uid:'p',tags:'t'}];
 const current=qa.linkedEntries(rows,lyrics,123);
 assert.equal(current[0].text,'Letra revisada');assert.equal(current[0].folder_uid,'p');assert.equal(current[0].modified_at,'123');assert.equal(rows[0].text,'Original');
 assert.deepEqual(Array.from(qa.library(),x=>x.uid),['local-6']);
 await qa.importFile(backup(rows[0]));
 assert.equal(JSON.parse(store.get(key)).entries[0].text,'Original');
 const all=qa.library();assert.deepEqual(Array.from(all,x=>x.uid),['a','local-6']);assert.equal(all[0].text,'Letra revisada');assert.equal(all[0].folder_uid,'p');assert.equal(all[0].tags,'t');assert.equal(all[1].nativeId,6);
 assert.equal(qa.prepareBackup(),true);assert.equal(JSON.parse(store.get(key)).entries[0].text,'Letra revisada');assert.equal(JSON.parse(store.get(key)).entries.length,1);
});

test('ordenação reutilizável conserva resultados, filtros e ordem estável sem alterar fonte',()=>{const {qa}=setup();const rows=[{uid:'a',title:'Coração',text:'A',date:'2',folder_uid:'p',tags:'x'},{uid:'b',title:'Coração',text:'B',date:'5',folder_uid:'p',tags:'x'},{uid:'c',title:'Coração',text:'C',date:'5',folder_uid:'q',tags:'y'}];const sorted=qa.diarySorted(rows);assert.deepEqual(Array.from(sorted,x=>x.uid),['b','c','a']);assert.deepEqual(rows.map(x=>x.uid),['a','b','c']);for(const [q,f,tag] of [['','', ''],['coracao','p','x'],['inexistente','','']])assert.deepEqual(Array.from(qa.diaryResults(sorted,q,f,'',tag,true),x=>x.uid),Array.from(qa.diaryResults(rows,q,f,'',tag),x=>x.uid));});
test('formatação reutilizada respeita fuso importado e opções de data',()=>{const {qa}=setup();const e={date:String(Date.UTC(2025,0,2,2,30)),tz_offset:'-03:00'};for(const opts of [{day:'2-digit'},{month:'long',year:'numeric'},{hour:'2-digit',minute:'2-digit'}]){const expected=new Date(Number(e.date)-3*3600000).toLocaleString('pt-BR',{...opts,timeZone:'UTC'});assert.equal(qa.fmt(e,opts),expected);assert.equal(qa.fmt(e,opts),expected)}});

test('pesquisa inteligente combina palavras, frases, escopo, data, etiqueta e ordem',()=>{const {qa}=setup();const rows=[{uid:'a',title:'Coração livre',text:'Caminho de luz',date:String(Date.UTC(2026,10,25)),folder_uid:'p',tags:'x'},{uid:'b',title:'Luz',text:'Coração distante e livre',date:String(Date.UTC(2026,10,26)),folder_uid:'q',tags:'y'},{uid:'c',title:'Coração livre',text:'Luz',date:String(Date.UTC(2026,10,24)),folder_uid:'p',tags:'x'}];const ids=r=>Array.from(r,x=>x.uid);assert.deepEqual(ids(qa.diaryResults(rows,'luz coracao')),['b','a','c']);assert.deepEqual(ids(qa.diaryResults(rows,'"coração livre"')),['a','c']);assert.deepEqual(ids(qa.diaryResults(rows,'coracao','p','2026-11-25','x',false,'title')),['a']);assert.deepEqual(ids(qa.diaryResults(rows,'coracao','','','',false,'body')),['b']);assert.deepEqual(ids(qa.diaryResults(rows,'','','','',false,'all','oldest')),['c','a','b']);});
test('destaque preserva caracteres originais, acentos e texto literal sem HTML',()=>{const {qa}=setup();const raw='Coração e cafe\u0301 <script>😀';const parts=qa.highlightParts(raw,['coracao','cafe','<script>']);assert.equal(parts.map(p=>p.text).join(''),raw);assert.deepEqual(Array.from(parts.filter(p=>p.match),p=>p.text),['Coração','cafe\u0301','<script>']);assert.equal(qa.highlightParts('abc',['zzz']).map(p=>p.text).join(''),'abc');});

test('navegação restaura página e encontra anotação deslocada, sem alterar acervo',()=>{const {qa}=setup();const rows=Array.from({length:240},(_,i)=>({uid:String(i)}));assert.equal(qa.resumePage(rows,'same',{key:'same',page:2},null),2);assert.equal(qa.resumePage(rows,'new',{key:'same',page:2},null),0);assert.equal(qa.resumePage(rows,'same',{key:'same',page:0},{key:'same',uid:'160'}),2);assert.equal(qa.resumePage(rows.slice(0,81),'same',{key:'same',page:9},{key:'same',uid:'missing'}),1);assert.equal(qa.resumePage(rows,'new',{key:'same',page:2},{key:'same',uid:'160'}),0)});
test('preferências de navegação toleram corrupção e não gravam dados na inicialização',()=>{const {qa,store}=setup();const valid=qa.navigationPrefs('{"scope":"title","order":"oldest"}');assert.equal(valid.scope,'title');assert.equal(valid.order,'oldest');for(const raw of ['{bad','null','{"scope":"invalid","order":7}']){const p=qa.navigationPrefs(raw);assert.equal(p.scope,'all');assert.equal(p.order,'recent')}assert.equal(store.size,0)});
