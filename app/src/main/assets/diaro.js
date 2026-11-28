(()=> {
'use strict';
const key='lyriclab.diaro.v1';
let data={entries:[],folders:[],tags:[],locations:[],moods:[],attachments:[],templates:[]};
try{data=JSON.parse(localStorage.getItem(key))||data}catch(e){}
let filter='',day='',query='',month=new Date(),selected=null;
const el=(tag,txt,parent)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(parent)parent.append(n);return n};
const btn=(p,t,f)=>{const n=el('button',t,p);n.onclick=f;return n};
const localDayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const date=e=>{const m=/^([+-])(\d\d):(\d\d)$/.exec(e.tz_offset||'');return new Date(Number(e.date)+(m?(m[1]==='-'?-1:1)*(+m[2]*60+ +m[3])*60000:0))};
const dateFormatters=new Map();
const fmt=(e,o)=>{const opts=e.nativeId!=null?o:{...o,timeZone:'UTC'},k=JSON.stringify(opts);let formatter=dateFormatters.get(k);if(!formatter){formatter=new Intl.DateTimeFormat('pt-BR',opts);if(dateFormatters.size>=16)dateFormatters.delete(dateFormatters.keys().next().value);dateFormatters.set(k,formatter)}const value=date(e);return Number.isFinite(value.getTime())?formatter.format(value):value.toLocaleString('pt-BR',opts)};
const dayKey=e=>e.nativeId!=null?localDayKey(date(e)):date(e).toISOString().slice(0,10);
const calendarDays=(y,m,entries,selected,today)=>{const counts=new Map();for(const e of entries){if(!Number.isFinite(date(e).getTime()))continue;const k=dayKey(e);counts.set(k,(counts.get(k)||0)+1)}return Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{const d=i+1,k=localDayKey(new Date(y,m,d));return {d,k,today:k===today,selected:k===selected,count:counts.get(k)||0}})};
const lookup=(table,id)=>data[table].find(x=>x.uid===id);
const tags=e=>(e.tags||'').split(',').filter(Boolean).map(id=>lookup('tags',id)?.title||id);
const panel=el('section',null,document.body);panel.id='diaroPanel';panel.hidden=true;
const style=el('style',null,document.head);style.textContent='#diaroPanel{position:fixed;inset:0;z-index:100;background:var(--bg);color:var(--fg);overflow:auto;padding:16px 16px 80px}#diaroPanel[hidden]{display:none}#diaroPanel header{display:flex;gap:8px;align-items:center;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}#diaroPanel header strong{flex:1}#diaroPanel button{margin:3px;min-height:38px}#diaroPanel input{width:100%;margin:8px 0}#diaroPanel .de{display:flex;gap:14px;border-bottom:1px solid var(--ln);padding:14px 0;cursor:pointer}#diaroPanel .dd{min-width:58px;text-align:center;color:var(--mu)}#diaroPanel .dd b{display:block;font-size:30px;color:var(--bar)}#diaroPanel .dt{flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}#diaroPanel small{display:block;color:var(--mu)}#diaroPanel aside{background:var(--cd);padding:12px;margin:8px 0}#diaroPanel .calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}#diaroPanel .calendar button{padding:3px;margin:0;min-width:0}';
function close(){panel.hidden=true}
window.diaroClose=()=>{if(panel.hidden)return false;if(selected){selected=null;render()}else close();return true};
window.openDiaro=()=>{selected=null;panel.hidden=false;render()};
const NAV_KEY='lyriclab.diary.navigation.v1';
function navigationPrefs(raw){let v;try{v=JSON.parse(raw||'{}')}catch(_){v={}}return {scope:['all','title','body'].includes(v?.scope)?v.scope:'all',order:['recent','oldest'].includes(v?.order)?v.order:'recent'}}
let prefs=navigationPrefs(null);try{prefs=navigationPrefs(localStorage.getItem(NAV_KEY))}catch(_){}
let menu=false,tagFilter='',searchScope=prefs.scope,sortOrder=prefs.order;
function saveNavigationPrefs(){try{localStorage.setItem(NAV_KEY,JSON.stringify({scope:searchScope,order:sortOrder}))}catch(_){}}
const navigationKey=()=>JSON.stringify([query,filter,day,tagFilter,searchScope,sortOrder]);
let pageState={key:'',page:0},returnAnchor=null;
function resumePage(rows,key,state,anchor){if(anchor&&anchor.key===key){const i=rows.findIndex(e=>e.uid===anchor.uid);if(i>=0)return Math.floor(i/PAGE_SIZE)}return state.key===key?diaryPage(rows,state.page).index:0}
function rememberAnchor(e,row){if(!panel.classList?.contains('embedded'))return;returnAnchor={uid:e.uid,key:navigationKey(),offset:row.getBoundingClientRect().top,scrollY:window.scrollY||0}}
function restoreAnchor(out,key){const target=returnAnchor;if(!target||target.key!==key||!panel.classList?.contains('embedded')||typeof window.requestAnimationFrame!=='function')return;window.requestAnimationFrame(()=>{if(returnAnchor!==target||tab!=='inicio'||!out.isConnected||navigationKey()!==key)return;const row=[...out.querySelectorAll('article.de')].find(n=>n.dataset.diaryUid===target.uid);returnAnchor=null;if(row){const bar=document.getElementById('bar'),min=(bar?.getBoundingClientRect().bottom||0)+4,offset=Math.max(min,Math.min(target.offset,window.innerHeight-60));window.scrollBy(0,row.getBoundingClientRect().top-offset)}else window.scrollTo(0,target.scrollY)})}

function exportDiary(entries){
 if(!entries.length){alert('Nenhuma composição para exportar');return}
 const d=el('dialog',null,document.body);d.style.cssText='max-width:85%;background:var(--cd);color:var(--fg);padding:16px;border-radius:12px';
 el('h2','Formato de exportação',d);
 btn(d,'JSON — Backup estruturado',()=>{d.close();exportJson(entries)});
 btn(d,'TXT — Texto simples',()=>{d.close();exportTxt(entries)});
 btn(d,'DOCX — Microsoft Word',()=>{d.close();exportDocx(entries)});
 btn(d,'Cancelar',()=>d.close());d.addEventListener('close',()=>d.remove());d.showModal();
}
function exportDocx(entries){
 if(!window.LyricBackup?.saveText){alert('Exportação DOCX indisponível');return}
 const rows=entries.map(e=>({title:e.title||'Sem título',text:e.text||''}));
 if(rows.some(e=>/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(e.title+e.text))){alert('Documento contém caracteres incompatíveis');return}
 if(!confirm('Exportar '+rows.length+' composições em DOCX? Para restaurar registros e metadados, utilize JSON.'))return;
 window.LyricBackup.saveText(JSON.stringify(rows),'application/vnd.openxmlformats-officedocument.wordprocessingml.document','LyricLab-composicoes.docx');
}
function exportTxt(entries){
 if(!window.LyricBackup?.saveText){alert('Exportação TXT indisponível');return}
 const body=entries.map((e,i)=>'=== COMPOSIÇÃO '+(i+1)+' ===\nTítulo: '+(e.title||'Sem título')+'\nCategoria: '+(lookup('folders',e.folder_uid)?.title||'Sem categoria')+'\n\n'+(e.text||''));
 const content=entries.length===1?(entries[0].text||''):'LYRICLAB-TXT-V1\n'+body.join('\n\n');
 if(!confirm('Exportar '+entries.length+' composições em TXT? '+(entries.length===1?'O texto será preservado integralmente; metadados não serão incluídos.':'O arquivo coletivo é destinado à leitura; para reimportação organizada, prefira JSON.')))return;
 window.LyricBackup.saveText(content,'text/plain','LyricLab-composicoes.txt');
}
function exportJson(entries){
 if(!entries.length){alert('Nenhuma composição para exportar');return}
 if(!window.LyricBackup){alert('Exportação nativa indisponível');return}
 const ids=new Set(entries.map(e=>e.uid)),subset={...data,entries:entries.map(({nativeId,...entry})=>entry),attachments:data.attachments.filter(a=>ids.has(a.entry_uid))};
 if(!confirm('Exportar '+entries.length+' composições em JSON? Os textos e metadados serão preservados. Arquivos de mídia não serão incluídos, apenas suas referências.'))return;
 window.LyricBackup.save(JSON.stringify({format:'lyriclab-diary-v1',data:subset},null,2));
}
function exportMenu(){
 if(!prepareBackup())return;const all=library();const d=el('dialog',null,document.body);d.style.cssText='max-width:85%;background:var(--cd);color:var(--fg);padding:16px;border-radius:12px';
 el('h2','Exportar composições',d);
 btn(d,'Toda a biblioteca ('+all.length+')',()=>{d.close();exportDiary(library())});
 for(const f of data.folders){const entries=all.filter(e=>e.folder_uid===f.uid);if(entries.length)btn(d,(f.title||'Categoria')+' ('+entries.length+')',()=>{d.close();exportDiary(entries)})}
 btn(d,'Cancelar',()=>d.close());d.addEventListener('close',()=>d.remove());d.showModal();
}
const PAGE_SIZE=80;
const searchCache=new WeakMap();
const normalizeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function searchText(e,scope='all'){const title=e.title||'',text=e.text||'';let prior=searchCache.get(e);if(!prior||prior.title!==title||prior.text!==text){prior={title,text,normalized:normalizeSearch(title+' '+text),titleOnly:normalizeSearch(title),bodyOnly:normalizeSearch(text)};searchCache.set(e,prior)}return scope==='title'?prior.titleOnly:scope==='body'?prior.bodyOnly:prior.normalized}
function searchTerms(query){return (String(query||'').match(/"[^"]+"|[^\s"]+/g)||[]).map(t=>normalizeSearch(t.replace(/^"|"$/g,'')).trim()).filter(Boolean)}
function diarySorted(entries,order='recent'){return entries.slice().sort((a,b)=>order==='oldest'?Number(a.date)-Number(b.date):Number(b.date)-Number(a.date))}
function diaryResults(entries,query,folder='',date='',tag='',alreadySorted=false,scope='all',order='recent'){const terms=searchTerms(query);const filtered=entries.filter(e=>(!folder||e.folder_uid===folder)&&(!date||dayKey(e)===date)&&(!tag||(e.tags||'').split(',').includes(tag))&&(!terms.length||terms.every(q=>searchText(e,scope).includes(q))));return alreadySorted?filtered:diarySorted(filtered,order)}
function highlightParts(value,terms){const raw=String(value??'');if(!terms.length||!raw)return [{text:raw,match:false}];let folded='',map=[];for(const part of raw.matchAll(/.\p{M}*|\n|\r/gu)){const n=normalizeSearch(part[0]);folded+=n;for(let i=0;i<n.length;i++)map.push([part.index,part.index+part[0].length])}const ranges=[];for(const term of terms){if(!term)continue;let i=folded.indexOf(term);while(i>=0){ranges.push([map[i][0],map[i+term.length-1][1]]);i=folded.indexOf(term,i+term.length)}}ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const merged=[];for(const r of ranges){const p=merged.at(-1);if(p&&r[0]<=p[1])p[1]=Math.max(p[1],r[1]);else merged.push(r)}let offset=0;const out=[];for(const [a,b] of merged){if(a>offset)out.push({text:raw.slice(offset,a),match:false});out.push({text:raw.slice(a,b),match:true});offset=b}if(offset<raw.length)out.push({text:raw.slice(offset),match:false});return out}
function highlight(node,value,terms){for(const part of highlightParts(value,terms)){if(part.match)el('mark',part.text,node);else node.append(document.createTextNode(part.text))}}
function diaryPage(rows,page){const count=Math.max(1,Math.ceil(rows.length/PAGE_SIZE)),index=Math.max(0,Math.min(count-1,Math.floor(Number(page)||0)));return {index,count,rows:rows.slice(index*PAGE_SIZE,(index+1)*PAGE_SIZE),total:rows.length}}
function render(){panel.replaceChildren();const h=el('header',null,panel);h.hidden=tab==='inicio';btn(h,'☰',()=>{menu=!menu;render()});el('strong','LYRICLAB | EFG · Diário',h);btn(h,'×',close);
if(selected){btn(panel,'Exportar composição',()=>exportDiary([selected]));btn(panel,'← Voltar',()=>{selected=null;render()});el('h2',selected.title||'Sem título',panel);el('small',fmt(selected,{dateStyle:'full',timeStyle:'short'}),panel);el('small',[lookup('folders',selected.folder_uid)?.title,...tags(selected)].filter(Boolean).join(' · '),panel);const loc=lookup('locations',selected.location_uid);if(loc)el('small',[loc.title,loc.address].filter(Boolean).join(' · '),panel);const body=el('div',selected.text||'',panel);body.className='dt';const at=data.attachments.filter(a=>a.entry_uid===selected.uid);if(at.length)el('small','Anexos referenciados (arquivos não incluídos no XML): '+at.map(a=>a.filename).join(', '),panel);return}
const currentLibrary=library();
const imp=el('input',null,panel);imp.type='file';imp.accept='.xml,.json,.txt,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/xml,application/xml,application/json';imp.hidden=true;imp.onchange=async()=>{if(imp.files[0])await importFile(imp.files[0])};if(!menu)el('small',currentLibrary.length+' anotações',panel).className='ll-diary-count';
const searchWrap=el('div',null,panel);searchWrap.className='ll-diary-search-wrap';searchWrap.hidden=menu;const search=el('input',null,searchWrap);search.className='ll-diary-search';search.placeholder='Pesquisar títulos e textos';search.setAttribute('aria-label','Pesquisar todas as anotações');search.value=query;let searchTimer=null;search.oninput=()=>{query=search.value;returnAnchor=null;pageState={key:'',page:0};clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(search.isConnected)list()},180)};
if(menu){const a=el('aside',null,panel);a.className='diaro-navigation';btn(a,'Todas as anotações',()=>{filter='';day='';tagFilter='';query='';searchScope='all';sortOrder='recent';saveNavigationPrefs();pageState={key:'',page:0};returnAnchor=null;menu=false;render()});el('h3','Pesquisa e ordenação',a);const scopeLabel=el('label','Pesquisar em ',a),scope=el('select',null,scopeLabel);scope.setAttribute('aria-label','Pesquisar em');for(const [v,l] of [['all','Títulos e textos'],['title','Somente títulos'],['body','Somente textos']])el('option',l,scope).value=v;scope.value=searchScope;scope.onchange=()=>{searchScope=scope.value;saveNavigationPrefs();returnAnchor=null};const orderLabel=el('label','Ordenar por ',a),order=el('select',null,orderLabel);order.setAttribute('aria-label','Ordenar anotações');for(const [v,l] of [['recent','Mais recentes'],['oldest','Mais antigas']])el('option',l,order).value=v;order.value=sortOrder;order.onchange=()=>{sortOrder=order.value;saveNavigationPrefs();returnAnchor=null};el('small','Use várias palavras ou uma frase entre aspas. Combine data, categoria e etiqueta.',a);el('h3','Calendário',a);const head=el('div',null,a);head.className='diaro-cal-head';const prev=btn(head,'‹',()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);render()});prev.setAttribute('aria-label','Mês anterior');el('span',month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}),head);const next=btn(head,'›',()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);render()});next.setAttribute('aria-label','Próximo mês');const today=localDayKey(new Date());const g=el('div',null,a);g.className='calendar';for(const d of ['D','S','T','Q','Q','S','S'])el('small',d,g);const y=month.getFullYear(),m=month.getMonth();for(let i=0;i<new Date(y,m,1).getDay();i++)el('span','',g);for(const item of calendarDays(y,m,currentLibrary,day,today)){const b=btn(g,String(item.d),()=>{day=day===item.k?'':item.k;menu=false;render()});b.className='diaro-day'+(item.today?' is-today':'')+(item.selected?' is-selected':'');b.setAttribute('aria-pressed',String(item.selected));if(item.today)b.setAttribute('aria-current','date');b.setAttribute('aria-label',item.k+(item.today?', hoje':'')+', '+item.count+' anotações');if(item.count){const dot=el('i',null,b);dot.setAttribute('aria-hidden','true')}}const legend=el('div',null,a);legend.className='diaro-cal-legend';const todayBtn=btn(legend,'Hoje · '+new Date().getDate(),()=>{month=new Date();day=localDayKey(month);menu=false;render()});todayBtn.className='g';el('small','• Com anotações',legend);el('h3','Categorias',a);const folderCounts=new Map();for(const e of data.entries)folderCounts.set(e.folder_uid,(folderCounts.get(e.folder_uid)||0)+1);for(const f of data.folders){const b=btn(a,f.title+' · '+(folderCounts.get(f.uid)||0),()=>{filter=filter===f.uid?'':f.uid;menu=false;render()});if(/^#[0-9a-f]{6}$/i.test(f.color))b.style.borderLeft='5px solid '+f.color}el('h3','Etiquetas',a);for(const t of data.tags)btn(a,t.title||t.uid,()=>{tagFilter=tagFilter===t.uid?'':t.uid;menu=false;render()});btn(a,'⚙ Configurações',()=>{menu=false;render();window.lyricSettings?.()});btn(a,'Fechar menu',()=>{menu=false;render()});return}
const out=el('div',null,panel),sortedLibrary=diarySorted(currentLibrary,sortOrder);let results=[],page=0;
function list(){const key=navigationKey();if(returnAnchor&&returnAnchor.key!==key)returnAnchor=null;results=diaryResults(sortedLibrary,query,filter,day,tagFilter,true,searchScope,sortOrder);page=resumePage(results,key,pageState,returnAnchor);showPage();restoreAnchor(out,key)}
function showPage(){out.replaceChildren();let last='';const current=diaryPage(results,page);page=current.index;pageState={key:navigationKey(),page};el('small',current.total+' resultados'+(day?' · '+day.split('-').reverse().join('/') : ''),out).className='ll-diary-results';if(day||filter||tagFilter||searchScope!=='all'){const reset=btn(out,'Limpar filtros',()=>{day='';filter='';tagFilter='';searchScope='all';saveNavigationPrefs();returnAnchor=null;pageState={key:'',page:0};render()});reset.className='g'}
const terms=searchTerms(query);for(const e of current.rows){const m=fmt(e,{month:'long',year:'numeric'});if(m!==last){el('h3',m,out).className='ll-diary-month';last=m}const row=el('article',null,out);row.className='de';row.dataset.diaryUid=e.uid;row.setAttribute('role','button');row.setAttribute('tabindex','0');row.setAttribute('aria-label','Abrir anotação: '+(e.title||'Sem título'));row.onclick=()=>{rememberAnchor(e,row);openEditor(e);if(tab==='inicio')returnAnchor=null};row.onkeydown=k=>{if(k.target===row&&!k.repeat&&(k.key==='Enter'||k.key===' ')){k.preventDefault();row.click()}};const dt=el('div',null,row);dt.className='dd';el('small',fmt(e,{weekday:'short'}),dt);el('b',fmt(e,{day:'2-digit'}),dt);el('small',fmt(e,{hour:'2-digit',minute:'2-digit'}),dt);const t=el('div',null,row);t.className='dt'+(e.title?' has-title':'');if(e.title)highlight(el('strong',null,t),e.title,searchScope==='body'?[]:terms);if(e.text){const preview=el('div',null,t);preview.className='ll-diary-preview';highlight(preview,e.text.slice(0,220),searchScope==='title'?[]:terms)}else if(!e.title)el('small','Sem título',t).className='ll-diary-empty';const meta=[lookup('folders',e.folder_uid)?.title,...tags(e)].filter(Boolean).join(' · ');if(meta)el('small',meta,t)}
if(current.count>1)navigation(current);}
function navigation(current){const nav=el('div',null,out);nav.className='ll-page-nav';nav.setAttribute('role','group');nav.setAttribute('aria-label','Navegação das anotações');const jump=n=>{returnAnchor=null;page=n;showPage();out.scrollIntoView?.({block:'start'})};const prev=btn(nav,'‹ Anterior',()=>jump(page-1));prev.disabled=page===0;prev.setAttribute('aria-label','Página anterior');const label=el('label',null,nav),field=el('input',null,label);field.type='number';field.inputMode='numeric';field.min='1';field.max=String(current.count);field.step='1';field.value=String(page+1);field.setAttribute('aria-label','Página de destino, de 1 a '+current.count);el('small','de '+current.count,label);const submit=()=>{const n=Number(field.value);if(Number.isInteger(n)&&n>=1&&n<=current.count)jump(n-1);else{field.value=String(page+1);field.focus()}};btn(nav,'Ir',submit);field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};const next=btn(nav,'Próxima ›',()=>jump(page+1));next.disabled=page+1>=current.count;next.setAttribute('aria-label','Próxima página')}
list()}
const tables=['entries','folders','tags','locations','moods','attachments','templates'];
function readImport(raw){
 const sig=raw.replace(/^\uFEFF/,'').trimStart();
 if(sig.startsWith('{')){
  const obj=JSON.parse(sig);
  let diary;
  if(obj.format==='lyriclab-local-v1'&&typeof obj.values?.[key]==='string')diary=JSON.parse(obj.values[key]);
  else if(obj.format==='lyriclab-diary-v1')diary=obj.data;
  else throw Error('Estrutura JSON não reconhecida');
  if(!diary||!Array.isArray(diary.entries))throw Error('Biblioteca JSON inválida');
  return {format:'JSON LyricLab',tables:diary};
 }
 if(!sig.startsWith('<'))throw Error('Formato ainda não compatível');
 if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('XML não permitido');
 const doc=new DOMParser().parseFromString(raw,'application/xml');
 if(doc.querySelector('parsererror')||doc.documentElement.tagName!=='data')throw Error('XML inválido');
 const result={};
 for(const name of tables){
  const matches=Array.from(doc.documentElement.children).filter(t=>t.tagName==='table'&&t.getAttribute('name')==='diaro_'+name);
  if(matches.length>1||(!matches.length&&name==='entries'))throw Error('Estrutura XML não reconhecida');
  result[name]=Array.from(matches[0]?.children||[]).map(row=>Object.fromEntries(Array.from(row.children).map(c=>[c.tagName,c.textContent])));
 }
 return {format:'XML Diaro',tables:result};
}
async function readTextFile(file){
 const bytes=new Uint8Array(await file.arrayBuffer());
 let encoding='utf-8',offset=0;
 if(bytes[0]===255&&bytes[1]===254){encoding='utf-16le';offset=2}
 else if(bytes[0]===254&&bytes[1]===255){encoding='utf-16be';offset=2}
 const body=new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(offset)).replace(/^\uFEFF/,'');
 if(body.startsWith('LYRICLAB-TXT-V1\n'))throw Error('TXT coletivo destinado à leitura. Use o backup JSON para reimportar as composições separadamente.');
 if(!body.trim()||/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(body)||/^\s*(?:<\?xml|<!DOCTYPE|<html|\{\\rtf|%PDF-|\{\s*"|\[\s*\{)/i.test(body))throw Error('TXT vazio, binário ou estruturado incompatível');
 const title=file.name.replace(/\.txt$/i,'');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
 const uid='txt-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const previous=data.entries.find(e=>e.uid===uid);
 const entry=previous||{uid,title,text:body,date:String(Date.now()),tz_offset:'+00:00',source_format:'TXT',date_origin:'importacao'};
 if(!previous&&!confirm('Prévia TXT — '+title+'\n\n'+body.slice(0,1200)+'\n\nO arquivo será mantido como uma única composição, sem divisão automática. A data será a da importação. Continuar?'))return null;
 return {format:'TXT',tables:{entries:[entry]}};
}
async function readDocx(file){
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break}
 if(end<0||u16(end+4)||u16(end+6))throw Error('DOCX inválido');
 let pos=u32(end+16);const files=new Map();
 for(let i=0;i<u16(end+10);i++){
 if(pos+46>b.length||u32(pos)!==0x02014b50)throw Error('Diretório DOCX inválido');
 const n=u16(pos+28),x=u16(pos+30),c=u16(pos+32),name=new TextDecoder().decode(b.subarray(pos+46,pos+46+n));
 if(files.has(name))throw Error('Partes duplicadas');
 files.set(name,{flags:u16(pos+8),method:u16(pos+10),size:u32(pos+24),compressed:u32(pos+20),offset:u32(pos+42)});pos+=46+n+x+c;
 }
 async function part(name){
 const e=files.get(name);if(!e||e.flags&1||e.size>8*1024*1024||![0,8].includes(e.method))throw Error('Parte DOCX incompatível');
 const p=e.offset;if(p+30>b.length||u32(p)!==0x04034b50)throw Error('Parte inválida');
 const start=p+30+u16(p+26)+u16(p+28);if(start+e.compressed>b.length)throw Error('Parte truncada');
 let out=b.subarray(start,start+e.compressed);
 if(e.method===8){const reader=new Blob([out]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>e.size||total>8*1024*1024)throw Error('Limite de descompressão');chunks.push(value)}}finally{await reader.cancel()}out=new Uint8Array(total);let j=0;for(const c of chunks){out.set(c,j);j+=c.length}}
 if(out.length!==e.size)throw Error('Parte truncada');
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(out);if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('XML não permitido');const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.querySelector('parsererror'))throw Error('XML inválido');return doc;
 }
 const types=await part('[Content_Types].xml');if(!Array.from(types.documentElement.children).some(e=>e.getAttribute('PartName')==='/word/document.xml'&&e.getAttribute('ContentType')==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'))throw Error('Não é um DOCX reconhecido');
 const doc=await part('word/document.xml'),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main',body=doc.getElementsByTagNameNS(ns,'body')[0];
 if(!body||body.getElementsByTagNameNS(ns,'br').length&&Array.from(body.getElementsByTagNameNS(ns,'br')).some(e=>e.getAttributeNS(ns,'type')==='page')||['tbl','drawing','object','altChunk','del','ins','txbxContent','footnoteReference','endnoteReference','sdt','fldSimple','fldChar'].some(n=>body.getElementsByTagNameNS(ns,n).length)||[...files.keys()].some(n=>/^word\/(header|footer)/.test(n)))throw Error('Documento contém estruturas ainda não suportadas');
 for(const [name,tag] of [['word/footnotes.xml','footnote'],['word/endnotes.xml','endnote']]){
 if(!files.has(name))continue;
 const notes=await part(name);
 if(notes.documentElement.namespaceURI!==ns||notes.documentElement.localName!==tag+'s'||Array.from(notes.documentElement.children).some(e=>e.namespaceURI!==ns||e.localName!==tag||!['separator','continuationSeparator'].includes(e.getAttributeNS(ns,'type'))||Array.from(e.getElementsByTagNameNS(ns,'t')).some(t=>t.textContent.trim())||['drawing','object','tbl','altChunk'].some(n=>e.getElementsByTagNameNS(ns,n).length)))throw Error('Documento contém notas ainda não suportadas');
 }
 const paragraphs=Array.from(body.children).filter(e=>e.namespaceURI===ns&&e.localName==='p');
 if(Array.from(body.children).some(e=>e.namespaceURI!==ns||!['p','sectPr'].includes(e.localName)))throw Error('Estrutura de documento incompatível');
 const content=paragraphs.map(p=>Array.from(p.getElementsByTagNameNS(ns,'*')).map(e=>e.localName==='t'?e.textContent:e.localName==='tab'?'\t':['br','cr'].includes(e.localName)?'\n':'').join('')).join('\n');
 if(!content.trim())throw Error('Documento sem texto');
 const title=file.name.replace(/\.docx$/i,'');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));
 const uid='docx-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const previous=data.entries.find(e=>e.uid===uid);
 if(!previous&&!confirm('Prévia DOCX — '+title+'\n\n'+content.slice(0,1200)+'\n\nImportar como uma única composição? A data será a da importação.'))return null;
 return {format:'DOCX',tables:{entries:[previous||{uid,title,text:content,date:String(Date.now()),tz_offset:'+00:00',source_format:'DOCX',date_origin:'importacao'}]}};
}
async function readLegacyDoc(file){
 if(!window.LyricDoc||file.size>10*1024*1024)throw Error('Leitor DOC indisponível ou arquivo muito grande');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if([208,207,17,224,161,177,26,225].some((v,i)=>bytes[i]!==v))throw Error('Assinatura DOC inválida');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const result=JSON.parse(window.LyricDoc.readDoc(btoa(binary)));
 if(result.error||typeof result.text!=='string'||!result.text.trim())throw Error(result.error||'DOC sem texto');
 const content=result.text,title=file.name.replace(/\.doc$/i,'');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));
 const uid='doc-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const previous=data.entries.find(e=>e.uid===uid);
 if(!previous&&!confirm('Prévia DOC — '+title+'\n\n'+content.slice(0,1200)+'\n\nImportar como uma única composição? A data será a da importação.'))return null;
 return {format:'DOC',tables:{entries:[previous||{uid,title,text:content,date:String(Date.now()),tz_offset:'+00:00',source_format:'DOC',date_origin:'importacao'}]}};
}
async function importFile(file){try{
 if(file.size>30*1024*1024)throw Error('Arquivo muito grande');
 if(!/\.(xml|json|txt|doc|docx)$/i.test(file.name))throw Error('Formato não suportado');
 const parsed=/\.doc$/i.test(file.name)?await readLegacyDoc(file):/\.docx$/i.test(file.name)?await readDocx(file):/\.txt$/i.test(file.name)?await readTextFile(file):readImport(await file.text());if(!parsed)return;const next={};let added=0;
 if(!parsed.tables.entries.length)throw Error('Nenhuma anotação encontrada');
 for(const name of tables){
  const rows=parsed.tables[name]??[];
  if(!Array.isArray(rows))throw Error('Tabela inválida: '+name);
  const map=new Map(data[name].map(e=>[e.uid,e]));
  for(const obj of rows){
   if(!obj||typeof obj.uid!=='string'||!obj.uid.trim()||Object.values(obj).some(v=>v!==null&&typeof v!=='string'&&typeof v!=='number'))throw Error('Registro inválido em '+name);
   if(name==='entries'&&(typeof obj.text!=='string'||(obj.title!=null&&typeof obj.title!=='string')||!obj.date||!Number.isFinite(+obj.date)||!Number.isFinite(date(obj).getTime())||(obj.tags!=null&&typeof obj.tags!=='string')))throw Error('Anotação inválida');
   if(map.has(obj.uid)){
    const prev=map.get(obj.uid);
    if([...new Set([...Object.keys(prev),...Object.keys(obj)])].some(k=>String(prev[k]??'')!==String(obj[k]??'')))throw Error('Conflito de identificador em '+name);
   }else{map.set(obj.uid,obj);if(name==='entries')added++}
  }
  next[name]=Array.from(map.values());
 }
 if(!confirm('Formato: '+parsed.format+'\nRegistros encontrados: '+parsed.tables.entries.length+'\nNovas anotações: '+added+'\nImportar sem substituir os registros existentes?'))return;
 localStorage.setItem(key,JSON.stringify(next));window.LyricVault?.schedule();data=next;render();alert(added+' anotações importadas.');
 }catch(e){alert('Importação não concluída: '+e.message)}}
window.lyricExport=exportMenu;
window.lyricImport=()=>{const input=document.createElement('input');input.type='file';input.accept='.xml,.json,.txt,.doc,.docx';input.onchange=()=>{if(input.files[0])importFile(input.files[0])};input.click()};
function linkedEntries(entries,lyrics,now=Date.now()){const byUid=new Map(lyrics.filter(x=>x.diaroUid).map(x=>[x.diaroUid,x]));return entries.map(e=>{const l=byUid.get(e.uid);return l&&(l.t!==e.title||l.x!==e.text)?{...e,title:l.t||'',text:l.x||'',modified_at:String(now)}:e})}
function library(){
 const lyrics=typeof lt==='undefined'?[]:lt,native=lyrics.filter(l=>!l.diaroUid).map(l=>({uid:'local-'+l.id,nativeId:l.id,title:l.t||'',text:l.x||'',date:String(l.d),tz_offset:'',folder_uid:'',tags:''}));
 // Imported records keep their metadata; the saved linked composition is the authoritative text.
 return [...linkedEntries(data.entries,lyrics),...native];
}
let syncWarned=false;
function syncEditor(){
 if(typeof lt==='undefined')return true;
 const next=linkedEntries(data.entries,lt);
 if(!next.some((e,i)=>e!==data.entries[i])){syncWarned=false;return true}
 try{const value={...data,entries:next};localStorage.setItem(key,JSON.stringify(value));data=value;window.LyricVault?.schedule();syncWarned=false;return true}catch(e){if(!syncWarned){syncWarned=true;alert('A composição está salva na biblioteca, mas a cópia vinculada do diário não foi atualizada. O aplicativo tentará sincronizar novamente; não apague os dados.')}return false}
}
function prepareBackup(){if(typeof cur!=='undefined'&&cur&&typeof save==='function'&&document.getElementById('tx')){if(document.getElementById('tx').readOnly||!save())return false}if(!syncEditor()){alert('Backup não iniciado: sincronize a cópia do diário antes de exportar.');return false}return true}
window.lyricPrepareBackup=prepareBackup;
function openEditor(e){
 if(e.nativeId!=null){op(e.nativeId);return}
 if(typeof prepareSwitch==='function'&&!prepareSwitch())return;
 let l=lt.find(x=>x.diaroUid===e.uid);
 if(!l){let id=Date.now();while(lt.some(x=>x.id===id))id++;l={id,diaroUid:e.uid,t:e.title||'',x:e.text||'',d:Number(e.date),c:lookup('folders',e.folder_uid)?.title||'',m:''};const next=[l,...lt];try{localStorage.setItem('ll',JSON.stringify(next));window.LyricVault?.schedule();lt=next}catch(err){alert('Não foi possível abrir o editor: '+err.message);return}}
 if(op(l.id)!==false)panel.hidden=true;
}
if(typeof save==='function'){const originalSave=save;save=function(){const ok=originalSave();if(ok)syncEditor();return ok}}
if(typeof done==='function'){const originalDone=done;done=function(){if(originalDone()===false)return false;syncEditor();go('inicio');return true}}
if(typeof del==='function'){const originalDel=del;del=function(id){if(lt.some(l=>l.id===id&&l.diaroUid)){alert('Exclusão de anotação importada indisponível nesta versão para proteger o backup.');return}originalDel(id)}}
style.textContent+='#diaroPanel.embedded{position:static;inset:auto;z-index:auto;padding:0;overflow:visible}#diaroPanel header[hidden]{display:none}#diaroPanel .dd{width:72px;min-width:72px}#diaroPanel .dd small{font-size:13px}#diaroPanel .dt{font-size:15px;line-height:1.45}';
style.textContent+="#diaroPanel .diaro-cal-head{display:grid;grid-template-columns:40px minmax(0,1fr) 40px;align-items:center;gap:6px;text-align:center;margin:6px 0}#diaroPanel .diaro-cal-head button{font:600 20px var(--fb);margin:0;padding:0;min-height:36px;box-shadow:none}#diaroPanel .calendar{gap:4px;text-align:center}#diaroPanel .calendar small{padding:4px 0}#diaroPanel .calendar .diaro-day{position:relative;min-height:38px;height:auto;aspect-ratio:1.1;display:grid;place-items:center;font:500 14px var(--fb);letter-spacing:0;text-transform:none;background:var(--bg);color:var(--fg);border:1px solid var(--ln);border-radius:6px;box-shadow:none}#diaroPanel .calendar .diaro-day.is-today{border:2px solid var(--bar);color:var(--bar);font-weight:800}#diaroPanel .calendar .diaro-day.is-selected{background:var(--bar);color:var(--bt);border-color:var(--bar);font-weight:800}#diaroPanel .calendar .diaro-day i{position:absolute;width:4px;height:4px;border-radius:50%;background:currentColor;bottom:4px;left:calc(50% - 2px)}#diaroPanel .diaro-cal-legend{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0}#diaroPanel .diaro-cal-legend button{font:600 12px var(--fb);letter-spacing:0;text-transform:none;box-shadow:none;padding:6px 10px;margin:0;border-width:1px;min-height:32px}";
let lastCalendarDay=localDayKey(new Date());document.addEventListener('visibilitychange',()=>{if(!document.hidden&&menu&&tab==='inicio'&&lastCalendarDay!==localDayKey(new Date())){lastCalendarDay=localDayKey(new Date());render()}});
style.textContent+='#diaroPanel mark{color:var(--fg);background:transparent;text-decoration:underline 2px var(--bar);text-underline-offset:2px}#diaroPanel .diaro-navigation label{display:block;margin:5px 0}#diaroPanel .diaro-navigation select{max-width:100%}';
const oldDraw=draw;draw=function(){syncEditor();if(panel.parentNode!==document.body)document.body.append(panel);panel.hidden=true;panel.className='';oldDraw();if(tab==='inicio'){const bar=document.getElementById('bar'),v=document.getElementById('v');if(!bar||!v)return;const b=document.createElement('button');b.textContent='☰';b.setAttribute('aria-label','Calendário e filtros');b.onclick=()=>{menu=!menu;render()};bar.prepend(b);v.replaceChildren();v.append(panel);panel.className='embedded';panel.hidden=false;selected=null;render();const fab=document.getElementById('fab');if(fab)fab.style.display='block'}else if(tab==='edit'&&typeof cur!=='undefined'&&cur){const l=lt.find(x=>x.id===cur),e=l&&data.entries.find(x=>x.uid===l.diaroUid);if(e){const v=document.getElementById('v');if(v)btn(v,'Exportar composição',()=>{if(!prepareBackup())return;const current=library().find(x=>x.uid===l.diaroUid);if(current)exportDiary([current])})}}};
draw();
})();