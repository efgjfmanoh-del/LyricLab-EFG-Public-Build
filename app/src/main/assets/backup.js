/* Backup de leitura: não altera armazenamento, nem restaura automaticamente. */
(function(root){
'use strict';
const MAX_BYTES=20*1024*1024;
async function shaText(text){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('')}
function manifestV2(o){return {format:o.format,createdAt:o.createdAt??null,values:o.values,audio:o.audio.map(({meta,mime,size,sha256})=>({meta,mime,size,sha256}))}}
async function addIntegrity(o,manifest){o.integrity={algorithm:'SHA-256',digest:await shaText(JSON.stringify(manifest(o)))};return o}
async function verifyIntegrity(o,manifest){if(!Object.hasOwn(o,'integrity'))return false;const i=o.integrity;if(!i||i.algorithm!=='SHA-256'||typeof i.digest!=='string'||!/^[a-f0-9]{64}$/.test(i.digest)||await shaText(JSON.stringify(manifest(o)))!==i.digest)throw Error('Integridade do manifesto inválida');return true}

function valuesOf(storage){
 const values=Object.create(null);
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key===null)throw Error('Armazenamento mudou durante a leitura');const value=storage.getItem(key);if(value===null)throw Error('Armazenamento mudou durante a leitura');values[key]=value}
 return values;
}
function encode(bytes){let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)}
async function build(storage,rows,now=Date.now()){
 const values=valuesOf(storage),audio=[],ids=new Set();let estimated=new TextEncoder().encode(JSON.stringify(values)).length;
 if(!Array.isArray(rows))throw Error('Lista de gravações inválida');
 for(const row of rows){
  if(!row||!Number.isSafeInteger(row.id)||ids.has(row.id)||!(row.b instanceof Blob))throw Error('Gravação local inválida; nenhuma cópia foi exportada');
  ids.add(row.id);estimated+=Math.ceil(row.b.size/3)*4;
  if(estimated>MAX_BYTES)throw Error('A cópia excede 20 MB. Não foi exportado um arquivo parcial. Preserve os dados originais.');
  const bytes=new Uint8Array(await row.b.arrayBuffer());
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const {b,u,...meta}=row;
  audio.push({meta,mime:b.type,size:b.size,sha256:Array.from(digest,x=>x.toString(16).padStart(2,'0')).join(''),base64:encode(bytes)});
 }
 if(JSON.stringify(values)!==JSON.stringify(valuesOf(storage)))throw Error('Dados mudaram durante a exportação. Tente novamente.');
 const payload=JSON.stringify(await addIntegrity({format:'lyriclab-local-v2',createdAt:now,values,audio},manifestV2));
 if(new TextEncoder().encode(payload).length>MAX_BYTES)throw Error('A cópia excede 20 MB; nenhum arquivo parcial foi exportado.');
 return payload;
}
async function readAudio(open){
 const db=await open();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('tk','readonly'),request=tx.objectStore('tk').getAll();
  tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error||Error('Leitura de áudio interrompida'));tx.onerror=()=>reject(tx.error||Error('Falha na leitura de áudio'));request.onerror=()=>reject(request.error||Error('Falha na leitura de áudio'));
 })}finally{db.close()}
}
let busy=false;
async function exportLocal(){
 if(busy)return;if(!root.LyricBackup?.saveText){alert('Exportação nativa indisponível');return}
 if(!confirm('Exportar textos, configurações e gravações locais em JSON v2? Limite de 20 MB. Referências a mídias externas do diário não incluem arquivos ausentes. Mantenha também o backup JSON v1 e os arquivos originais.'))return;
 if(root.lyricPrepareBackup&&!root.lyricPrepareBackup())return;
 busy=true;
 try{const rows=await readAudio(idb);const payload=await build(localStorage,rows);await parse(payload);root.LyricBackup.saveText(payload,'application/json','LyricLab-backup-v2.json')}
 catch(e){alert('Cópia não exportada: '+e.message)}finally{busy=false}
}

// One explicit, versioned contract for current backup readers. Never include unknown keys by default.
const compatibility=Object.freeze({
 legacy:Object.freeze(["th","last","ll","done","days","uw","aid","ucats","onb","lyriclab.appearance","lyriclab.composition.v1","lyriclab.voice.v1","lyriclab.lexicon.v1","lyriclab.workshop.v1","lyriclab.pro.v1","lyriclab.studio.v1","lyriclab.evolution.v1"]),
 sqlite:Object.freeze(["ll","lyriclab.diaro.v1","uw","aid","ucats","days","done","th","last","onb","lyriclab.appearance","lyriclab.composition.v1","lyriclab.voice.v1","lyriclab.lexicon.v1","lyriclab.workshop.v1","lyriclab.pro.v1","lyriclab.studio.v1","lyriclab.evolution.v1"]),
 full:Object.freeze(["th","last","ll","done","days","uw","aid","ucats","onb","lyriclab.appearance","lyriclab.composition.v1","lyriclab.voice.v1","lyriclab.diaro.v1","lyriclab.update.auto.v1","lyriclab.update.last.v1","lyriclab.lexicon.v1","lyriclab.workshop.v1","lyriclab.pro.v1","lyriclab.studio.v1","lyriclab.evolution.v1"])
});
const KEYS=new Set(compatibility.full);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeId=x=>Number.isSafeInteger(x)&&x>0;
function checkLyric(l){if(!object(l)||!safeId(l.id)||typeof l.t!=='string'||typeof l.x!=='string'||!Number.isFinite(new Date(l.d).getTime()))throw Error('Letra inválida');if(l.mt!=null&&(typeof l.mt!=='string'||!/^[0-9, -]*$/.test(l.mt)))throw Error('Meta de métrica inválida');if(l.bp!=null&&(!Number.isFinite(l.bp)||l.bp<30||l.bp>300))throw Error('BPM inválido');if(l.v!=null&&(!Array.isArray(l.v)||l.v.some(v=>!object(v)||typeof v.x!=='string'||!Number.isFinite(new Date(v.d).getTime()))))throw Error('Histórico inválido');return l}
function mergeRows(a,b,key){if(!Array.isArray(a)||!Array.isArray(b))throw Error('Coleção inválida');const map=new Map();for(const x of [...a,...b]){if(!object(x)||!(typeof x[key]==='string'&&x[key]||safeId(x[key])))throw Error('Identificador inválido');if(map.has(x[key])&&JSON.stringify(map.get(x[key]))!==JSON.stringify(x))throw Error('Conflito de conteúdo: '+key+' '+x[key]);map.set(x[key],x)}return [...map.values()]}
function checkValue(k,v){if(typeof v!=='string')throw Error('Valor inválido');if(k==='lyriclab.appearance'){if(!['original','light'].includes(v))throw Error('Aparência inválida');return}if(k==='lyriclab.update.auto.v1'){if(!['on','off'].includes(v))throw Error('Preferência inválida');return}
 const x=JSON.parse(v);if(k==='ll'){if(!Array.isArray(x))throw Error('Biblioteca inválida');x.forEach(checkLyric);mergeRows([],x,'id')}
 else if(k==='lyriclab.diaro.v1'){if(!object(x)||!Array.isArray(x.entries))throw Error('Diário inválido');for(const name of ['entries','folders','tags','locations','moods','attachments','templates']){if(x[name]!==undefined){if(!Array.isArray(x[name]))throw Error('Tabela inválida');mergeRows([],x[name],'uid')}}for(const e of x.entries){if((e.title!=null&&typeof e.title!=='string')||typeof e.text!=='string'||e.date==null||e.date===''||!Number.isFinite(new Date(Number(e.date)).getTime())||(e.tags!=null&&typeof e.tags!=='string'))throw Error('Anotação inválida')}}
 else if(['done','days','uw','ucats'].includes(k)&&!Array.isArray(x))throw Error('Lista inválida');
 else if(['th','aid','lyriclab.composition.v1','lyriclab.voice.v1','lyriclab.lexicon.v1','lyriclab.workshop.v1','lyriclab.pro.v1','lyriclab.studio.v1','lyriclab.evolution.v1'].includes(k)&&!object(x))throw Error('Configuração inválida');
 if(k==='ucats'&&x.some(c=>!Array.isArray(c)||typeof c[0]!=='string'||/['"<>\\]/.test(c[0])||typeof c[1]!=='string'||!/^#[0-9a-f]{3,8}$/i.test(c[1])))throw Error('Categoria inválida');
}
async function parse(raw){if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_BYTES)throw Error('Cópia acima do limite');const o=JSON.parse(raw);if(o.format!=='lyriclab-local-v2'||!object(o.values)||!Array.isArray(o.audio))throw Error('Formato v2 inválido');
 const verified=await verifyIntegrity(o,manifestV2);const values=Object.create(null),ignored=[];for(const [k,v] of Object.entries(o.values)){if(!KEYS.has(k)){ignored.push(k);continue}checkValue(k,v);values[k]=v}
 const rows=[],ids=new Set();for(const a of o.audio){if(!object(a)||!object(a.meta)||!safeId(a.meta.id)||ids.has(a.meta.id)||!(a.meta.lid==null||safeId(a.meta.lid))||typeof a.meta.n!=='string'||!Number.isFinite(a.meta.d)||typeof a.mime!=='string'||!/^[\w.+-]*\/?[\w.+-]*(;[\w= .+-]+)?$/.test(a.mime)||!Number.isSafeInteger(a.size)||a.size<0||typeof a.base64!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(a.base64)||!(/^[a-f0-9]{64}$/.test(a.sha256)))throw Error('Áudio inválido');ids.add(a.meta.id);const bytes=Uint8Array.from(atob(a.base64),c=>c.charCodeAt(0));if(bytes.length!==a.size||encode(bytes)!==a.base64)throw Error('Tamanho ou codificação de áudio inválido');const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(digest!==a.sha256)throw Error('Integridade de áudio inválida');const m=a.meta;rows.push({id:m.id,lid:m.lid??null,n:m.n,d:m.d,...(typeof m.kind==='string'?{kind:m.kind}:{}),b:new Blob([bytes],{type:a.mime})})}
 return {values,rows,ignored,verified};
}

const MERGE_MAPS={'lyriclab.studio.v1':['maps','marks','project','study'],'lyriclab.evolution.v1':['plans','variants','vocabulary','study']};
function mergeMissingMaps(local,incoming,fields){if(!object(local)||!object(incoming))throw Error('Configuração inválida');const result={...local};let conflicts=0,added=0;for(const field of fields){if(!Object.hasOwn(incoming,field))continue;const src=incoming[field],dst=Object.hasOwn(local,field)?local[field]:{};if(!object(src)||!object(dst))throw Error('Coleção inválida: '+field);const out={...dst};for(const [id,value] of Object.entries(src)){if(['__proto__','constructor','prototype'].includes(id))throw Error('Identificador inseguro');if(!Object.hasOwn(dst,id)){out[id]=value;added++}else if(JSON.stringify(dst[id])!==JSON.stringify(value))conflicts++}if(Object.keys(out).length||Object.hasOwn(local,field))result[field]=out}return {value:result,added,conflicts}}
function plan(storage,values){const changes=[],preserved=[];for(const [k,v] of Object.entries(values)){if(!KEYS.has(k))throw Error('Chave de recuperação não permitida');checkValue(k,v);const old=storage.getItem(k);if(old===v)continue;if(old===null){changes.push({k,old,next:v});continue}if(k==='ll'){const next=JSON.stringify(mergeRows(JSON.parse(old).map(checkLyric),JSON.parse(v),'id'));if(next!==old)changes.push({k,old,next});continue}if(k==='lyriclab.diaro.v1'){const a=JSON.parse(old),b=JSON.parse(v),merged={...b,...a};for(const name of ['entries','folders','tags','locations','moods','attachments','templates'])merged[name]=mergeRows(a[name]||[],b[name]||[],'uid');const next=JSON.stringify(merged);if(next!==old)changes.push({k,old,next});continue}if(Object.hasOwn(MERGE_MAPS,k)){const r=mergeMissingMaps(JSON.parse(old),JSON.parse(v),MERGE_MAPS[k]);if(r.added)changes.push({k,old,next:JSON.stringify(r.value)});if(r.conflicts||!r.added)preserved.push(k);continue}preserved.push(k)}return {changes,preserved}}
async function sameAudio(a,b){if((a.lid??null)!==(b.lid??null)||a.n!==b.n||a.d!==b.d||(a.kind||'')!==(b.kind||'')||a.b.type!==b.b.type||a.b.size!==b.b.size)return false;for(let i=0;i<a.b.size;i+=262144){const x=new Uint8Array(await a.b.slice(i,i+262144).arrayBuffer()),y=new Uint8Array(await b.b.slice(i,i+262144).arrayBuffer());if(!x.every((v,j)=>v===y[j]))return false}return true}
async function additions(existing,rows){const map=new Map(existing.map(x=>[x.id,x])),add=[];for(const r of rows){const old=map.get(r.id);if(!old)add.push(r);else if(!await sameAudio(old,r))throw Error('Conflito de gravação '+r.id)}return add}
let applying=false;
async function apply(storage,open,changes,rows){if(applying)throw Error('Outra restauração em andamento');applying=true;const written=[];let db;try{
 const keys=new Set();for(const c of changes){if(!KEYS.has(c.k)||keys.has(c.k))throw Error('Plano de recuperação inválido');keys.add(c.k);if(storage.getItem(c.k)!==c.old)throw Error('Dados locais mudaram')}
 db=await open();await new Promise((resolve,reject)=>{const tx=db.transaction('tk','readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Restauração interrompida'));tx.onerror=()=>{};try{for(const c of changes)if(storage.getItem(c.k)!==c.old)throw Error('Dados locais mudaram');for(const r of rows)tx.objectStore('tk').add(r);for(const c of changes){storage.setItem(c.k,c.next);written.push(c)}}catch(e){try{tx.abort()}catch(_){}reject(e)}})
 }catch(e){let failed=0;for(const c of written.reverse()){try{if(storage.getItem(c.k)===c.next){if(c.old===null)storage.removeItem(c.k);else storage.setItem(c.k,c.old)}}catch(_){failed++}}if(failed)throw Error('Recuperação interrompida; '+failed+' conjunto(s) não puderam ser revertidos. Não feche o aplicativo; preserve uma cópia externa e revise os dados.');throw e}finally{applying=false;db?.close()}}
async function inspectFile(file){if(!file||file.size<=0)throw Error('Arquivo vazio');const sig=await file.slice(0,4).text();if(sig==='LLV3'){if(!root?.LyricArchive)throw Error('Leitor LLV3 indisponível');return root.LyricArchive.parse(file,api)}if(file.size>MAX_BYTES)throw Error('Arquivo acima de 20 MiB');return parse(await file.text())}
function auditStorage(storage){const results=[];for(const key of compatibility.full){let value;try{value=storage.getItem(key);if(value===null)continue;checkValue(key,value);results.push({key,ok:true,bytes:new TextEncoder().encode(value).length})}catch(e){results.push({key,ok:false,reason:String(e.message||e)})}}return results}
function verifyLocal(){const input=document.createElement('input');input.type='file';input.accept='.json,.llv3,application/json,application/octet-stream';input.onchange=async()=>{const file=input.files?.[0];if(!file)return;try{const data=await inspectFile(file),lyrics=JSON.parse(data.values.ll||'[]'),diary=JSON.parse(data.values['lyriclab.diaro.v1']||'{"entries":[]}');alert('Verificação somente leitura concluída. '+lyrics.length+' composições · '+diary.entries.length+' anotações · '+data.rows.length+' áudios. '+(data.verified?'Manifesto e mídias conferidos por SHA-256.':'Formato legado sem checksum de manifesto; estrutura e mídias conferidas. Nenhuma garantia de integridade do texto.')+' Nenhum dado restaurado.')}catch(e){alert('Arquivo não validado: '+e.message)}};input.click()}
function restoreLocal(){if(busy)return;const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{const f=input.files?.[0];if(!f||busy)return;busy=true;try{if(f.size>MAX_BYTES)throw Error('Cópia acima de 20 MiB');if(typeof cur!=='undefined'&&cur)throw Error('Conclua a edição antes de restaurar');const data=await parse(await f.text());const existing=await readAudio(idb),add=await additions(existing,data.rows),p=plan(localStorage,data.values);if(!confirm((data.verified?'Manifesto verificado. ':'Formato legado sem checksum textual. ')+'Restaurar '+p.changes.length+' conjuntos de dados e '+add.length+' áudios novos? '+p.preserved.length+' configurações locais serão preservadas; '+data.ignored.length+' chaves não reconhecidas serão ignoradas. Conflitos de conteúdo impedem a restauração.'))return;await apply(localStorage,idb,p.changes,add);alert('Restauração concluída. O aplicativo será recarregado.');location.reload()}catch(e){alert('Restauração não concluída: '+e.message)}finally{busy=false}};input.click()}

const api={compatibility,build,readAudio,exportLocal,parse,plan,additions,apply,restoreLocal,MAX_BYTES,mergeMissingMaps,checkValue,addIntegrity,verifyIntegrity,manifestV2,verifyLocal,auditStorage};
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.LyricFullBackup=api;
})(typeof window==='object'?window:null);
