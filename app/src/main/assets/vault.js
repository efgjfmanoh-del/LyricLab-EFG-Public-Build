/* SQLite shadow store: localStorage remains authoritative; recovery is explicit. */
(function(root){
'use strict';
const MAX=6*1024*1024;
const contract=root?root.LyricFullBackup:require('./backup.js');
const KEYS=contract.compatibility.sqlite;
function snapshot(storage){
 const values=Object.create(null);
 for(const k of KEYS){const v=storage.getItem(k);if(v!==null)values[k]=v}
 const lyrics=JSON.parse(values.ll||'[]'),diary=JSON.parse(values['lyriclab.diaro.v1']||'{"entries":[]}');
 if(!Array.isArray(lyrics)||!diary||!Array.isArray(diary.entries))throw Error('Biblioteca local inválida');
 if(!lyrics.length&&!diary.entries.length)return null;
 const payload=JSON.stringify({format:'lyriclab-local-v2',values,audio:[]});
 if(new TextEncoder().encode(payload).length>MAX)throw Error('Biblioteca textual excede 6 MiB; use LLV3 externo');
 return payload;
}
function missingRows(existing,incoming,key){
 if(!Array.isArray(existing)||!Array.isArray(incoming))throw Error('Coleção inválida');
 const seen=new Map(),result=[...existing];let added=0,conflicts=0;
 for(const row of existing){if(!row||row[key]==null||seen.has(row[key]))throw Error('Identificadores locais inválidos');seen.set(row[key],row)}
 for(const row of incoming){if(!row||row[key]==null)throw Error('Identificador inválido');if(seen.has(row[key])){if(JSON.stringify(seen.get(row[key]))!==JSON.stringify(row))conflicts++;continue}seen.set(row[key],row);result.push(row);added++}
 return {result,added,conflicts};
}
function recoveryPlan(storage,values){
 const changes=[];let added=0,conflicts=0,preserved=0;
 for(const k of KEYS){if(!Object.hasOwn(values,k))continue;const next=values[k],old=storage.getItem(k);
  if(old===next)continue;
  if(k==='ll'){const m=missingRows(JSON.parse(old||'[]'),JSON.parse(next),'id');added+=m.added;conflicts+=m.conflicts;if(m.added)changes.push({k,old,next:JSON.stringify(m.result)});continue}
  if(k==='lyriclab.diaro.v1'){const a=old===null?{}:JSON.parse(old),b=JSON.parse(next),merged={...b,...a};let count=0;for(const table of ['entries','folders','tags','locations','moods','attachments','templates']){const m=missingRows(a[table]||[],b[table]||[],'uid');merged[table]=m.result;count+=m.added;conflicts+=m.conflicts}added+=count;if(count)changes.push({k,old,next:JSON.stringify(merged)});continue}
  if(old===null)changes.push({k,old,next});else if(root?.LyricFullBackup&&['lyriclab.studio.v1','lyriclab.evolution.v1'].includes(k)){const m=root.LyricFullBackup.plan(storage,{[k]:next});changes.push(...m.changes);preserved+=m.preserved.length}else preserved++;
 }return {changes,added,conflicts,preserved};
}
let last=null,timer=null,first=0,pending=false,retry=false,restoring=false,seq=0,waiters=new Map(),lastError='';
const bridge=root?.LyricVaultNative;
if(root)root.lyricVaultEvent=raw=>{try{const o=JSON.parse(raw),w=waiters.get(o.token);if(!w)return;waiters.delete(o.token);clearTimeout(w.timer);o.ok?w.resolve(o.data):w.reject(Error(o.error||'Falha SQLite'))}catch(e){}};
function request(method,...args){return new Promise((resolve,reject)=>{const token=String(++seq);const timer=setTimeout(()=>{waiters.delete(token);reject(Error('SQLite não respondeu'))},45000);waiters.set(token,{resolve,reject,timer});try{bridge[method](token,...args)}catch(e){clearTimeout(timer);waiters.delete(token);reject(e)}})}
async function flush(manual=false){
 if(!bridge||restoring)return false;
 if(timer!==null){clearTimeout(timer);timer=null;first=0}
 if(pending){retry=true;if(manual)alert('Uma cópia local já está em execução.');return false}
 pending=true;
 try{const payload=snapshot(localStorage);if(!payload){if(manual)alert('Não há composições ou anotações para proteger.');return false}
  if(payload===last){if(manual)alert('A cópia SQLite já está atualizada.');return true}
  await root.LyricFullBackup.parse(payload);
  await request('save',payload);last=payload;lastError='';if(manual)alert('Cópia de segurança SQLite confirmada.');return true;
 }catch(e){lastError=e.message;if(manual)alert('Cópia SQLite não concluída: '+lastError);return false}
 finally{pending=false;if(retry){retry=false;schedule()}}
}
function schedule(){if(!bridge||restoring)return;if(!first)first=Date.now();if(timer!==null)clearTimeout(timer);timer=setTimeout(()=>{timer=null;first=0;flush()},Math.min(1500,Math.max(0,8000-(Date.now()-first))))}
async function recover(id){
 if(restoring||pending){alert('Conclua a cópia em andamento antes de recuperar.');return}
 if(typeof cur!=='undefined'&&cur){alert('Conclua a edição antes de recuperar.');return}
 restoring=true;
 try{const raw=await request('read',String(id)),data=await root.LyricFullBackup.parse(raw),plan=recoveryPlan(localStorage,data.values);
  if(!plan.changes.length){alert('Nenhum dado ausente recuperável. '+plan.conflicts+' registros conflitantes foram preservados.');return}
  if(!confirm('Recuperar '+plan.added+' registros ausentes e '+plan.changes.length+' conjuntos de dados? '+plan.conflicts+' conflitos e '+plan.preserved+' configurações locais serão preservados. Áudios não fazem parte desta cópia.'))return;
  await root.LyricFullBackup.apply(localStorage,idb,plan.changes,[]);alert('Recuperação concluída. O aplicativo será recarregado.');location.reload();
 }catch(e){alert('Recuperação não concluída: '+e.message)}finally{restoring=false}
}
async function open(){
 if(!bridge){alert('Proteção SQLite disponível somente no APK Android.');return}
 try{const rows=await request('list'),dialog=document.createElement('dialog');dialog.className='ll-admin-modal';const title=document.createElement('h2');title.textContent='Proteção local SQLite';dialog.append(title);
  const info=document.createElement('p');info.textContent='Até 5 cópias textuais recentes. Recupera apenas registros ausentes; não substitui edições atuais. Não inclui áudios. '+(lastError?'Última falha: '+lastError:'');dialog.append(info);
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.style.cssText='display:block;width:100%;margin:8px 0';b.textContent=label;b.onclick=fn;dialog.append(b)};
  button('Criar cópia agora',()=>{dialog.close();flush(true)});
  for(const r of rows)button('Recuperar · '+new Date(r.date).toLocaleString('pt-BR')+' · '+Math.ceil(r.bytes/1024)+' KiB',()=>{dialog.close();recover(r.id)});
  if(!rows.length){const p=document.createElement('p');p.textContent='Nenhuma cópia disponível.';dialog.append(p)}
  button('Fechar',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 }catch(e){alert('Não foi possível consultar SQLite: '+e.message)}
}
const api={snapshot,recoveryPlan,missingRows,schedule,flush,open,MAX};
if(typeof module==='object'&&module.exports)module.exports=api;
if(root){root.LyricVault=api;if(bridge){schedule();setInterval(()=>flush(),15000);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})}}
})(typeof window==='object'?window:null);
