/* EFG Connect v1 — optional marker extension; no network and no manual download. */
(function(root){'use strict';
const M=root.EFGSyncModel,MAX=60*1024*1024;
function makeManifest(l,row,text,ids,source='com.lyriclab.efg.qa'){const m=l.beatSync;if(!M.validGrid(m)||row.id!==m.refId||row.b.size<=0||row.b.size>MAX||m.duration>600)throw Error('Beat incompatível com o limite atual do Studio (60 MiB / 10 min).');
 const ext=/\.(wav|mp3|m4a|ogg|flac|aac)$/i.exec(row.n||'')?.[1].toLowerCase();if(!ext)throw Error('Formato de áudio ainda não suportado pelo EFG Connect.');
 const r=M.timeline(text,m);
 if(text.length>100000)throw Error('Letra excede o limite de intercâmbio.');
 return {schema:'efg.music-project.v1',protocolVersion:1,transferId:ids.transferId,projectId:ids.projectId,revisionId:ids.revisionId,parentRevisionId:m.revisionId||null,sourceApp:source,direction:'toStudio',title:String(l.t||'Sem título').slice(0,200),music:{durationSeconds:m.duration,bpm:m.bpm,bpmSource:m.bpmSource||'manual',key:M.musicKey(m.key),keySource:m.key?m.keySource||'manual':'unknown',meter:{numerator:m.meter,denominator:4},firstBarOffsetSeconds:m.offset,offsetSource:m.offsetSource||'manual'},bars:r.bars.map(({bar,startSeconds,endSeconds,section,text})=>({bar,startSeconds,endSeconds,section,text})),assets:{beat:{path:'beat/audio.'+ext,originalName:String(row.n).slice(0,256),mime:row.b.type||'application/octet-stream',sizeBytes:row.b.size,sha256:'0'.repeat(64)}},freeLyrics:text,vocalLines:M.vocalExport(text,m),lineStarts:M.needleExport(text,m),wordTimings:M.wordExport(text,m),blockPlacements:M.placements(text,m).filter(b=>b.structured&&b.start!=null).map(b=>({key:b.key,label:b.label,startSeconds:b.start,locked:b.locked,confirmed:b.confirmed,lyricRange:{firstLine:b.firstLine,lastLine:b.lastLine,text:b.text}})),markers:M.markerList(m).map(x=>({id:x.id,label:x.label,startSeconds:x.start,endSeconds:x.end,...(M.rangeMatches(text,x.lyricRange)?{lyricRange:x.lyricRange}:{})}))};}
function snapshot(m){const {transferId,projectId,revisionId,parentRevisionId,sourceApp,direction,...body}=m;return JSON.stringify(body);}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
async function fingerprint(m){return digest(new TextEncoder().encode(snapshot(m)));}
function returnMeta(o,old){
 const m=o.music,t=o.freeLyrics,rows=t.split('\n'),verses=new Map(M.parse(t).verses.map(v=>[v.line,v.text]));
 const validTime=(x,end=false)=>Number.isFinite(x)&&x>=0&&(end?x<=m.durationSeconds:x<m.durationSeconds);
 const range=r=>M.rangeMatches(t,r);
 const check=(ok)=>{if(!ok)throw Error('Marcação ou vínculo inválido na revisão.');};
 const spans=(o.vocalLines||[]).map(q=>{check(verses.get(q.line)===q.text&&validTime(q.startSeconds)&&validTime(q.endSeconds,true)&&q.endSeconds>q.startSeconds&&['manual','voice'].includes(q.source)&&typeof q.locked==='boolean');return {line:q.line,text:q.text,start:q.startSeconds,end:q.endSeconds,source:q.source,locked:q.locked};});
 const sorted=[...spans].sort((a,b)=>a.start-b.start);check(sorted.every((q,i)=>!i||sorted[i-1].end<=q.start));
 const starts=(o.lineStarts||[]).map(q=>{check(verses.get(q.line)===q.text&&validTime(q.startSeconds));return {line:q.line,text:q.text,start:q.startSeconds};});check(new Set([...spans,...starts].map(q=>q.line)).size===spans.length+starts.length);
 const tokens=new Map(M.wordTokens(t).map(q=>[M.wordKey(q),q]));
 const words=(o.wordTimings||[]).map(q=>{const v=tokens.get(M.wordKey(q));check(v&&q.text===v.text&&q.lineText===v.lineText&&validTime(q.startSeconds)&&['manual','recognition'].includes(q.source)&&(q.endSeconds==null||validTime(q.endSeconds,true)&&q.endSeconds>q.startSeconds)&&(q.confidence==null||Number.isFinite(q.confidence)&&q.confidence>=0&&q.confidence<=1));return {line:q.line,word:q.word,text:q.text,lineText:q.lineText,start:q.startSeconds,source:q.source,...(q.endSeconds==null?{}:{end:q.endSeconds}),...(q.confidence==null?{}:{confidence:q.confidence})};});check(new Set(words.map(M.wordKey)).size===words.length);
 const blocks=(o.blockPlacements||[]).map(q=>{check(range(q.lyricRange)&&q.key===q.lyricRange.firstLine+':'+q.lyricRange.lastLine&&validTime(q.startSeconds)&&typeof q.locked==='boolean'&&typeof q.confirmed==='boolean');return {key:q.key,label:q.label,start:q.startSeconds,locked:q.locked,confirmed:q.confirmed,lyricRange:q.lyricRange};});check(new Set(blocks.map(q=>q.key)).size===blocks.length);
 const markers=(o.markers||[]).map(q=>{check(typeof q.id==='string'&&typeof q.label==='string'&&validTime(q.startSeconds,true)&&(q.endSeconds==null||validTime(q.endSeconds,true)&&q.endSeconds>q.startSeconds));return {id:q.id,label:q.label,start:q.startSeconds,end:q.endSeconds??null,...(range(q.lyricRange)?{lyricRange:q.lyricRange}:{})};});check(new Set(markers.map(q=>q.id)).size===markers.length);
 const next={...old,duration:m.durationSeconds,bpm:m.bpm,bpmSource:m.bpmSource,key:m.key?m.key.root+' '+m.key.mode:null,keySource:m.keySource,meter:m.meter.numerator,offset:m.firstBarOffsetSeconds,offsetSource:m.offsetSource,vocalLines:spans,vocalDrafts:starts,wordTimings:words,blockPlacements:blocks,markers,anchors:{},revisionId:o.revisionId,connectReturnManifest:o};check(M.validGrid(next));return next;
}
let reviewing=false;
async function reviewReturn(){
 const bridge=root.EfgConnectNative;if(!bridge?.pendingReturn||reviewing)return;reviewing=true;
 try{const pending=bridge.pendingReturn();if(!pending)return;const o=JSON.parse(pending);
  const l=lt.find(x=>x.beatSync?.projectId===o.projectId);if(!l)throw Error('Projeto original não encontrado; revisão preservada para recuperação.');
  if(l.beatSync.revisionId===o.revisionId){ok(bridge.acceptReturn(o.transferId));return;}
  if(cur===l.id&&!save())throw Error('Salve a composição primeiro.');
  const old=l.beatSync,text=l.x||'',row=(await tkAll()).find(x=>x.id===old.refId&&x.lid===l.id&&x.kind==='reference');
  if(!row||!(row.b instanceof Blob))throw Error('Instrumental original indisponível.');
  if((old.connectBaseRevisionId||old.lastSentRevisionId)!==o.parentRevisionId||!(old.connectBaseFingerprint||old.lastSentFingerprint)||await fingerprint(makeManifest(l,row,text,{transferId:'',projectId:'',revisionId:''},bridge.sourcePackage()))!==(old.connectBaseFingerprint||old.lastSentFingerprint))throw Error('Conflito: composição alterada desde o envio. Nenhum dado sobrescrito; revisão preservada.');
  if(row.b.size!==o.assets.beat.sizeBytes||await digest(await row.b.arrayBuffer())!==o.assets.beat.sha256)throw Error('Instrumental divergente; revisão preservada.');
  const next=returnMeta(o,old);next.lastAcknowledgedTransferId=old.lastTransferId;next.connectBaseRevisionId=o.revisionId;next.connectBaseFingerprint=await fingerprint(makeManifest({...l,t:o.title,beatSync:next},row,o.freeLyrics,{transferId:'',projectId:'',revisionId:''},bridge.sourcePackage()));
  if(!confirm('Receber revisão do EFG Studio? A letra e os horários serão atualizados após confirmação. O instrumental e as gravações locais serão preservados.'))return;
  if((cur===l.id&&!save())||l.beatSync!==old||l.x!==text)throw Error('A composição mudou durante a revisão.');
  if(!op(l.id)||!snap(1))throw Error('Não foi possível salvar a versão anterior.');
  const tx=document.getElementById('tx'),tt=document.getElementById('tt'),priorTitle=l.t;
  if(!tx||!tt)throw Error('Editor indisponível.');
  next.connectReturnBackup={text,title:priorTitle,meta:{...old,connectReturnBackup:undefined,connectReturnManifest:undefined}};
  l.beatSync=next;tx.value=o.freeLyrics;tt.value=o.title;
  if(!save()){l.beatSync=old;l.x=text;l.t=priorTitle;tx.value=text;tt.value=priorTitle;throw Error('Falha ao salvar revisão.');}
  ok(bridge.acceptReturn(o.transferId));root.LyricBeatSync?.mount(true);toast('Revisão do Studio importada e confirmada.');
 }catch(e){toast(String(e.message||e));}finally{reviewing=false;}
}
function receiptStatus(){const b=root.EfgConnectNative;if(!b?.receipt)return;const changed=[];for(const l of lt){const m=l.beatSync;if(m?.lastTransferId&&m.lastAcknowledgedTransferId!==m.lastTransferId&&b.receipt(m.lastTransferId)){changed.push([l,m]);l.beatSync={...m,revisionId:m.lastSentRevisionId,lastAcknowledgedTransferId:m.lastTransferId};}}if(changed.length){if(S('ll',lt))toast('EFG Studio confirmou a importação.');else for(const [l,old] of changed)l.beatSync=old;}}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function ok(response){if(response!=='ok')throw Error(response||'Ponte Android indisponível.');}
async function send(l,row,text){const bridge=root.EfgConnectNative;if(!bridge)throw Error('Envio direto disponível no aplicativo Android.');if(cur!==l.id||!save()||!snap(1))throw Error('Salve a composição antes de enviar.');
 const ids={transferId:crypto.randomUUID(),projectId:l.beatSync.projectId||crypto.randomUUID(),revisionId:crypto.randomUUID()},manifest=makeManifest(l,row,text,ids,bridge.sourcePackage());const meta=l.beatSync;let begun=false;
 try{ok(bridge.begin(JSON.stringify(manifest)));begun=true;toast('Preparando projeto para o EFG Studio…');for(let i=0;i<row.b.size;i+=196608){const part=new Uint8Array(await row.b.slice(i,i+196608).arrayBuffer());if(cur!==l.id||l.beatSync!==meta||document.getElementById('tx')?.value!==text)throw Error('A composição mudou durante o envio; tente novamente.');ok(bridge.append(base64(part)));await new Promise(resolve=>setTimeout(resolve,0));}
 const baseline=await fingerprint(manifest);if(cur!==l.id||l.beatSync!==meta||document.getElementById('tx')?.value!==text)throw Error('A composição mudou durante o envio.');
 const old=l.beatSync;l.beatSync={...old,projectId:ids.projectId,lastSentRevisionId:ids.revisionId,lastTransferId:ids.transferId,lastSentFingerprint:baseline,connectBaseRevisionId:ids.revisionId,connectBaseFingerprint:baseline};if(!S('ll',lt)){l.beatSync=old;throw Error('Não foi possível salvar a revisão antes do envio.');}
 try{ok(bridge.finish());begun=false;}catch(e){l.beatSync=old;S('ll',lt);throw e;}toast('Projeto preparado. Confirme a importação no EFG Studio.');
 }finally{if(begun)bridge.abort();}
}
const api={makeManifest,send,returnMeta,snapshot,reviewReturn};if(typeof module==='object'&&module.exports)module.exports=api;else{root.LyricConnect=api;document.addEventListener('visibilitychange',()=>{if(!document.hidden){receiptStatus();reviewReturn();}});setTimeout(()=>{receiptStatus();reviewReturn();},1000);}
})(globalThis);
