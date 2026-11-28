/* EFG — composition timing and evidence-based instrumental structure. */
(function(root){'use strict';
const finite=Number.isFinite, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function structure(pcm,sr,tempo){
 const bpm=tempo?.bpm,offset=tempo?.offset??0,unknown={entrySeconds:null,entryBar:null,evidence:'Ritmo indeterminado; escolha a entrada manualmente.',quality:'unknown',changes:[],analyzedSeconds:pcm.length/sr};
 if(!finite(bpm)||bpm<30||bpm>300||!finite(sr)||sr<8000||!finite(offset))return unknown;
 const span=240/bpm,seconds=pcm.length/sr,hop=Math.max(1,Math.round(sr*.02)),features=[];let prior=0,low=0;
 for(let i=0;i+hop<=pcm.length;i+=hop){let sum=0,bass=0;for(let j=i;j<i+hop;j++){const v=pcm[j];low+=.07*(v-low);sum+=v*v;bass+=low*low;}const rms=Math.sqrt(sum/hop);features.push({time:i/sr,rms,bass:Math.sqrt(bass/hop),flux:Math.max(0,rms-prior)});prior=rms;}
 const count=Math.floor((seconds-offset)/span),bars=[];
 if(count<1||!features.length)return unknown;
 const peak=Math.max(...features.map(x=>x.rms));if(peak<.0001)return unknown;
 let j=0;for(let b=0;b<count;b++){const start=offset+b*span,end=start+span;while(j<features.length&&features[j].time<start)j++;let e=0,f=0,l=0,n=0;while(j<features.length&&features[j].time<end){const q=features[j++];e+=q.rms;f+=q.flux;l+=q.bass;n++;}bars.push({bar:b+1,start,energy:e/Math.max(1,n)/peak,flux:f/Math.max(1,n)/peak,bass:l/Math.max(1,n)/peak});}
 const avg=(a,k)=>a.reduce((s,x)=>s+x[k],0)/Math.max(1,a.length),contrast=(a,b,k)=>Math.log((avg(b,k)+.012)/(avg(a,k)+.012));
 const audible=bars.findIndex(b=>b.energy>=.018);if(audible<0)return unknown;
 let best=null,changes=[];
 for(let i=1;i+1<bars.length;i++){const before=bars.slice(Math.max(0,i-2),i),after=bars.slice(i,i+2);const e=contrast(before,after,'energy'),f=contrast(before,after,'flux'),l=contrast(before,after,'bass'),rise=.5*e+.35*f+.15*l,delta=.5*Math.abs(e)+.35*Math.abs(f)+.15*Math.abs(l);
   if(i<=16&&i>=audible&&avg(after,'energy')>.035&&rise>.48&&(!best||rise>best.score))best={i,score:rise};
   const instant=.5*Math.abs(contrast([bars[i-1]],[bars[i]],'energy'))+.35*Math.abs(contrast([bars[i-1]],[bars[i]],'flux'))+.15*Math.abs(contrast([bars[i-1]],[bars[i]],'bass'));if(delta>.55&&instant>.50&&(!changes.length||i+1-changes.at(-1).bar>=2))changes.push({bar:i+1,timeSeconds:bars[i].start,kind:rise>0?'rise':'change',strength:Math.round(instant*100)/100});
 }
 const idx=best?best.i:audible;
 return {entrySeconds:bars[idx].start,entryBar:idx+1,quality:best?'suggested':'low',evidence:best?'Aumento sustentado de energia e atividade rítmica após a introdução.':'Primeiro compasso audível; sem transição forte. Confirme a entrada.',changes:changes.slice(0,24),analyzedSeconds:seconds};
}
function parse(text){const lines=String(text??'').split('\n'),verses=[];let pos=0,section='';for(let i=0;i<lines.length;i++){const raw=lines[i],trim=raw.trim();if(/^\[.*\]$/.test(trim)){section=trim.slice(1,-1);}else if(trim){verses.push({index:verses.length,line:i,start:pos,end:pos+raw.length,text:raw,section});section='';}pos+=raw.length+1;}return {verses,freeLyrics:String(text??''),trailingSection:section};}
function validGrid(m){return !!m&&finite(m.duration)&&m.duration>0&&m.duration<=900&&finite(m.bpm)&&m.bpm>=30&&m.bpm<=300&&finite(m.offset)&&m.offset>=0&&m.offset<m.duration&&Number.isInteger(m.meter)&&m.meter>=1&&m.meter<=16;}
function timeline(text,m){const parsed=parse(text);if(!validGrid(m))return {...parsed,bars:[],unmapped:parsed.verses,ignoredAnchors:0};const span=m.meter*60/m.bpm,n=Math.ceil((m.duration-m.offset)/span);if(n>2000)return {...parsed,bars:[],unmapped:parsed.verses,ignoredAnchors:0};const bars=Array.from({length:n},(_,i)=>({bar:i+1,startSeconds:m.offset+i*span,endSeconds:Math.min(m.duration,m.offset+(i+1)*span),verses:[],section:'',text:''}));let prev=0,ignored=0;const unmapped=[],entry=clamp(Number.isInteger(m.entryBar)?m.entryBar:1,1,n);
 for(const v of parsed.verses){const a=(m.anchors||{})[v.line],valid=a&&a.text===v.text&&Number.isInteger(a.bar)&&a.bar>=1&&a.bar<=n;let bar=valid&&a.bar>=prev?a.bar:(prev?prev+1:entry);if(a&&(!valid||a.bar<prev))ignored++;if(bar>n){unmapped.push(v);prev=bar;continue;}const b=bars[bar-1];if(v.section)b.section=b.section?b.section+' / '+v.section:v.section;b.verses.push(v);b.text=b.verses.map(x=>x.text).join('\n');prev=bar;}
 if(parsed.trailingSection){const b=bars[Math.min(n-1,Math.max(0,prev))];if(b&&!b.section)b.section=parsed.trailingSection;}
 return {...parsed,bars,unmapped,ignoredAnchors:ignored};
}
function assign(text,m,line,bar){const old=timeline(text,m),v=old.verses.find(x=>x.line===line);if(!v||!Number.isInteger(bar)||bar<1||bar>old.bars.length)throw Error('Compasso inválido');const prior=old.bars.find(b=>b.verses.some(x=>x.index===v.index-1));const nextAnchor=old.verses.slice(v.index+1).find(x=>m.anchors?.[x.line]?.text===x.text);if(prior&&bar<prior.bar||nextAnchor&&bar>m.anchors[nextAnchor.line].bar)throw Error('A marcação deve manter a ordem dos versos.');return {...m,anchors:{...(m.anchors||{}),[line]:{text:v.text,bar}}};}
function activeBar(time,m){if(!validGrid(m)||!finite(time)||time<m.offset||time>=m.duration)return 0;return Math.floor((time-m.offset)*m.bpm/(60*m.meter)+1e-8)+1;}
function timeLabel(t){const n=Math.max(0,Math.round(t*100));return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');}
function musicKey(s){const m=/^(C#?|D#?|E|F#?|G#?|A#?|B) (major|minor)$/.exec(s||'');return m?{root:m[1],mode:m[2]}:null;}
function markerList(m){return Array.isArray(m?.markers)?m.markers.filter(x=>x&&typeof x.id==='string'&&typeof x.label==='string'&&finite(x.start)&&x.start>=0&&x.start<=m.duration&&(x.end==null||finite(x.end)&&x.end>x.start&&x.end<=m.duration)).sort((a,b)=>a.start-b.start):[];}
function mark(m,id,label,edge,seconds){if(!finite(m?.duration)||!finite(seconds)||seconds<0||seconds>m.duration||typeof id!=='string'||!id||typeof label!=='string'||!label.trim()||label.length>80)throw Error('Marcação inválida');const markers=markerList(m).map(x=>({...x})),at=Math.round(seconds*1000)/1000,t=Math.min(m.duration,at);const old=markers.find(x=>x.id===id);if(edge==='start'){if(markers.length>=200)throw Error('Limite de 200 marcações');if(old)throw Error('Identificador já utilizado');markers.push({id,label:label.trim(),start:t,end:null});}else if(edge==='end'){if(!old||t<=old.start)throw Error('O fim deve estar depois do início.');old.end=t;}else throw Error('Tipo de marcação inválido');return {...m,markers:markers.sort((a,b)=>a.start-b.start)};}
function exportTiming(title,text,m){if(!validGrid(m))throw Error('Confirme a grade musical');const r=timeline(text,m);return {schema:'efg.lyric-timing.v1',title:String(title||''),filename:m.filename,durationSeconds:m.duration,bpm:m.bpm,key:m.key||null,meter:{numerator:m.meter,denominator:4},firstBarSeconds:m.offset,entryBar:m.entryBar,lyrics:text,bars:r.bars.map(({bar,startSeconds,endSeconds,section,text})=>({bar,startSeconds,endSeconds,section,text})),unmapped:r.unmapped.map(v=>v.text),markers:markerList(m).map(x=>({...x,startBar:activeBar(x.start,m)||null,endBar:x.end==null?null:activeBar(Math.max(0,x.end-1e-6),m)||null}))};}
const api={structure,parse,timeline,assign,activeBar,timeLabel,musicKey,validGrid,mark,markerList,exportTiming};if(typeof module==='object'&&module.exports)module.exports=api;else root.EFGSyncModel=api;
})(globalThis);
