/* EFG Connect v1 — optional marker extension; no network and no manual download. */
(function(root){'use strict';
const M=root.EFGSyncModel,MAX=60*1024*1024;
function makeManifest(l,row,text,ids,source='com.lyriclab.efg.qa'){const m=l.beatSync;if(!M.validGrid(m)||row.id!==m.refId||row.b.size<=0||row.b.size>MAX||m.duration>600)throw Error('Beat incompatível com o limite atual do Studio (60 MiB / 10 min).');
 const ext=/\.(wav|mp3|m4a|ogg|flac|aac)$/i.exec(row.n||'')?.[1].toLowerCase();if(!ext)throw Error('Formato de áudio ainda não suportado pelo EFG Connect.');
 const r=M.timeline(text,m);
 if(text.length>100000)throw Error('Letra excede o limite de intercâmbio.');
 return {schema:'efg.music-project.v1',protocolVersion:1,transferId:ids.transferId,projectId:ids.projectId,revisionId:ids.revisionId,parentRevisionId:m.revisionId||null,sourceApp:source,direction:'toStudio',title:String(l.t||'Sem título').slice(0,200),music:{durationSeconds:m.duration,bpm:m.bpm,bpmSource:m.bpmSource||'manual',key:M.musicKey(m.key),keySource:m.key?m.keySource||'manual':'unknown',meter:{numerator:m.meter,denominator:4},firstBarOffsetSeconds:m.offset,offsetSource:m.offsetSource||'manual'},bars:r.bars.map(({bar,startSeconds,endSeconds,section,text})=>({bar,startSeconds,endSeconds,section,text})),assets:{beat:{path:'beat/audio.'+ext,originalName:String(row.n).slice(0,256),mime:row.b.type||'application/octet-stream',sizeBytes:row.b.size,sha256:'0'.repeat(64)}},freeLyrics:text,vocalLines:M.vocalExport(text,m),lineStarts:M.needleExport(text,m),wordTimings:M.wordExport(text,m),blockPlacements:M.placements(text,m).filter(b=>b.structured&&b.start!=null).map(b=>({key:b.key,label:b.label,startSeconds:b.start,locked:b.locked,confirmed:b.confirmed,lyricRange:{firstLine:b.firstLine,lastLine:b.lastLine,text:b.text}})),markers:M.markerList(m).map(x=>({id:x.id,label:x.label,startSeconds:x.start,endSeconds:x.end,...(M.rangeMatches(text,x.lyricRange)?{lyricRange:x.lyricRange}:{})}))};}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function ok(response){if(response!=='ok')throw Error(response||'Ponte Android indisponível.');}
async function send(l,row,text){const bridge=root.EfgConnectNative;if(!bridge)throw Error('Envio direto disponível no aplicativo Android.');if(cur!==l.id||!save()||!snap(1))throw Error('Salve a composição antes de enviar.');
 const ids={transferId:crypto.randomUUID(),projectId:l.beatSync.projectId||crypto.randomUUID(),revisionId:crypto.randomUUID()},manifest=makeManifest(l,row,text,ids,bridge.sourcePackage());const meta=l.beatSync;let begun=false;
 try{ok(bridge.begin(JSON.stringify(manifest)));begun=true;toast('Preparando projeto para o EFG Studio…');for(let i=0;i<row.b.size;i+=196608){const part=new Uint8Array(await row.b.slice(i,i+196608).arrayBuffer());if(cur!==l.id||l.beatSync!==meta||document.getElementById('tx')?.value!==text)throw Error('A composição mudou durante o envio; tente novamente.');ok(bridge.append(base64(part)));await new Promise(resolve=>setTimeout(resolve,0));}
 ok(bridge.finish());begun=false;
 const old=l.beatSync;l.beatSync={...old,projectId:ids.projectId,lastSentRevisionId:ids.revisionId,lastTransferId:ids.transferId};if(!S('ll',lt))l.beatSync=old;toast('Projeto preparado. Confirme a importação no EFG Studio.');
 }finally{if(begun)bridge.abort();}
}
const api={makeManifest,send};if(typeof module==='object'&&module.exports)module.exports=api;else root.LyricConnect=api;
})(globalThis);
