(()=>{'use strict';
const native=window.LyricVoice, key='lyriclab.voice.v1';
let prefs={mode:'verse',commands:true,capital:true,punctuation:false,goal:4,autoStanza:false};
try{const p=JSON.parse(localStorage.getItem(key)||'{}');if(p&&typeof p==='object'){for(const k of ['commands','capital','punctuation','autoStanza'])if(typeof p[k]==='boolean')prefs[k]=p[k];if(['verse','text'].includes(p.mode))prefs.mode=p.mode;if([2,3,4,5,6,8,12,16].includes(p.goal))prefs.goal=p.goal}}catch(e){}
function persist(){localStorage.setItem(key,JSON.stringify(prefs))}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.!?,;:]+$/,'').trim();
const commands={'comando novo verso':'\n','comando nova estrofe':'\n\n','comando refrao':'\n\n[Refrão]\n','comando novo refrao':'\n\n[Refrão]\n','comando virgula':',','comando ponto':'.','comando interrogacao':'?','comando exclamacao':'!','comando dois pontos':':','comando ponto e virgula':';'};
function formatVoice(before,raw,settings){
 const text=String(raw||'').trim().replace(/[ \t]+/g,' ');if(!text)return '';
 const cmd=settings.commands?commands[norm(text)]:undefined;
 if(cmd!==undefined){
  if(cmd.startsWith('\n')){
   const trailing=(before.match(/\n*$/)||[''])[0].length;
   const initial=(cmd.match(/^\n*/)||[''])[0].length;
   return '\n'.repeat(Math.max(0,initial-trailing))+cmd.slice(initial);
  }
  return cmd;
 }
 let out=text;
 const newLine=!before||/\n\s*$/.test(before),newSentence=newLine||/[.!?]\s*$/.test(before);
 if(settings.capital&&newSentence)out=out.charAt(0).toLocaleUpperCase('pt-BR')+out.slice(1);
 if(settings.mode==='text'){
  if(before&&!/\s$/.test(before)&&!newLine)out=' '+out;
  if(settings.punctuation&&!/[.!?,;:]$/.test(out))out+='.';
 }else{
  if(before&&!/\n$/.test(before))out='\n'+(settings.capital?out.charAt(0).toLocaleUpperCase('pt-BR')+out.slice(1):out);
  if(settings.punctuation&&!/[.!?,;:]$/.test(out))out+='.';
  if(settings.autoStanza){
   const full=before+out,block=full.split(/\n[ \t]*\n|^\s*\[.*\]\s*$/m).pop()||'';
   const count=block.split('\n').filter(l=>l.trim()&&!/^\[.*\]$/.test(l.trim())).length;
   if(count>=settings.goal)out+='\n\n';
  }
 }
 return out;
}
let panel=null,target=null,id=0,active=false,stopping=false,partial='',uncertain='',undo=null,position=0,sessionText='',status='Pronto para ditar.',notice=null;
const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n};
const style=el('style',null,document.head);
style.textContent='.llvoice-btn{display:block;width:100%;margin:6px 0;padding:8px 10px;background:transparent!important;color:var(--fg)!important;border:1px solid var(--ln)!important;border-radius:4px;font:inherit;text-transform:none;letter-spacing:normal;box-shadow:none;min-height:36px}.llvoice-panel{border:1px solid var(--ln);border-radius:8px;padding:10px;margin:6px 0;background:var(--cd);color:var(--fg);font:inherit}.llvoice-panel[hidden]{display:none!important}.llvoice-panel label{display:block;margin:6px 0}.llvoice-panel select{max-width:100%;background:var(--bg);color:var(--fg);border:1px solid var(--ln);padding:5px}.llvoice-panel small{display:block;color:var(--mu);overflow-wrap:anywhere;white-space:pre-wrap}.llvoice-row{display:flex;gap:6px;flex-wrap:wrap}.llvoice-row button{flex:1 1 90px;width:auto}.llvoice-panel [hidden]{display:none!important}';
function btn(p,label,fn){const b=el('button',label,p);b.className='llvoice-btn';b.type='button';b.onclick=fn;return b}
function valid(){return target&&target.isConnected&&target===document.getElementById('tx')}
function syncText(){if(!valid())return;sessionText=target.value;save();window.lyricCompositionRefresh?.();}
function insert(raw){if(!valid())return false;
 if(!active&&!stopping&&target.value===sessionText)position=target.selectionEnd;
 if(target.value!==sessionText){position=target.selectionEnd;sessionText=target.value;undo=null;}
 const before=target.value.slice(0,position),after=target.value.slice(position),piece=formatVoice(before,raw,prefs);if(!piece)return false;
 const old=target.value,oldPos=position;let addition=piece;
 if(after&&!/^[\s.,;:!?]/.test(after)&&!/[\s]$/.test(addition))addition+=' ';
 target.setRangeText(addition,position,position,'end');position+=addition.length;undo={before:old,after:target.value,pos:oldPos};syncText();return true;
}
function unlock(){active=false;stopping=false;if(valid())target.readOnly=false;}
function stop(){if(!active&&!stopping)return;stopping=true;status='Finalizando o último trecho…';native?.stop(id);render()}
function detach(){if(active||stopping)native?.cancel(id);unlock();panel=null;target=null;partial='';uncertain='';undo=null;}
function begin(){
 if(!valid())return;if(typeof rc!=='undefined'&&(rc||recStarting||recFinishing)){status='Encerre a gravação do estúdio antes do ditado.';render();return;}if(!native){status='Ditado disponível somente no APK Android oficial.';render();return;}
 if(uncertain){status='Revise ou descarte o trecho pendente antes de iniciar.';render();return;}
 id++;position=target.selectionEnd;sessionText=target.value;target.readOnly=true;active=true;stopping=false;partial='';status='Preparando microfone local…';render();native.start(id);
}
function render(){if(!panel||!panel.isConnected)return;const u=panel._ui;
 u.status.textContent=status;u.preview.textContent=partial?'Prévia: '+partial:'';
 u.preview.hidden=!partial;u.pending.hidden=!uncertain;if(u.pendingText.value!==uncertain)u.pendingText.value=uncertain;
 u.start.disabled=stopping;u.start.textContent=stopping?'Finalizando…':active?'Parar ditado':'Iniciar ditado';
 u.undo.disabled=active||stopping||!undo||!valid()||target.value!==undo.after;
 u.settings.disabled=active||stopping;u.prepare.disabled=active||stopping;
 u.start.setAttribute('aria-pressed',String(active));u.status.setAttribute('role','status');
}
window.lyricVoiceEvent=raw=>{try{const e=JSON.parse(raw);if(e.session!==id||!valid())return;
 switch(e.type){
 case 'permission':status=e.text;break;
 case 'starting':status='Preparando escuta…';break;
 case 'listening':status='Ouvindo · fale naturalmente';break;
 case 'speaking':status='Ouvindo sua voz…';break;
 case 'processing':status='Reconhecendo trecho…';break;
 case 'waiting':status=e.text;break;
 case 'partial':partial=e.text;break;
 case 'final':partial='';insert(e.text);status='Trecho inserido. Continue falando.';break;
 case 'unconfirmed':partial='';uncertain=uncertain?uncertain+'\n'+e.text:e.text;status='Trecho não confirmado: revise antes de inserir.';break;
 case 'stopped':unlock();partial='';status=uncertain?'Ditado parado. Revise o trecho pendente.':'Ditado encerrado. Texto salvo.';break;
 case 'error':unlock();partial='';status=e.text;break;
 case 'model':status=e.text;break;
 }render();
}catch(e){unlock();status='O ditado foi interrompido. Seu texto confirmado foi preservado.';render();}}
function attach(){const t=document.getElementById('tx');if(!t){if(target)detach();return;}if(target===t&&panel?.isConnected)return;if(target)detach();
 target=t;sessionText=t.value;status='Pronto para ditar.';partial='';uncertain='';undo=null;
 const toggle=btn(document.createDocumentFragment(),'🎙 Digitação por voz',()=>{panel.hidden=!panel.hidden;if(panel.hidden&&(active||stopping)){panel.hidden=false;stop();}if(!panel.hidden)render()});toggle.id='llvoice-toggle';const anchor=t.parentElement?.id==='llnumbers'?t:t.parentElement; (anchor||t).before(toggle);
 const p=el('div');p.className='llvoice-panel';p.hidden=true;toggle.after(p);panel=p;
 el('b','LyricVoice · Português brasileiro',p);const stat=el('small',status,p);const preview=el('small','',p);preview.hidden=true;
 const row=el('div',null,p);row.className='llvoice-row';
 const start=btn(row,'Iniciar ditado',()=>active?stop():begin());
 const undoButton=btn(row,'Desfazer trecho',()=>{if(!valid()||active||!undo||target.value!==undo.after)return;target.value=undo.before;position=undo.pos;target.setSelectionRange(position,position);undo=null;syncText();status='Último trecho desfeito.';render()});
 const pending=el('div',null,p);pending.hidden=true;el('b','Trecho pendente de revisão',pending);const pendingText=el('textarea',null,pending);pendingText.rows=3;pendingText.style.cssText='width:100%;min-height:65px;font:inherit;background:var(--bg);color:var(--fg)';pendingText.oninput=()=>{uncertain=pendingText.value};btn(pending,'Inserir trecho revisado',()=>{if(active||stopping)return;if(insert(uncertain)){uncertain='';status='Trecho revisado inserido.';render()}});btn(pending,'Descartar trecho pendente',()=>{if(active||stopping)return;uncertain='';status='Trecho pendente descartado.';render()});
 const settings=el('fieldset',null,p);settings.style.cssText='border:0;padding:0;margin:8px 0';const detail=el('details',null,settings);el('summary','Opções de ditado',detail);
 const l=el('label','Modo: ',detail);const select=el('select',null,l);for(const [value,name] of [['verse','Versos por trecho reconhecido'],['text','Texto contínuo']]){const o=el('option',name,select);o.value=value}select.value=prefs.mode;select.onchange=()=>{prefs.mode=select.value;persist()};
 for(const [k,label] of [['commands','Comandos de voz (diga “comando” antes)'],['capital','Maiúscula no início'],['punctuation','Ponto ao final de cada trecho'],['autoStanza','Separar estrofes pela meta (modo versos)']]){const l=el('label',null,detail);const c=el('input',null,l);c.type='checkbox';c.checked=prefs[k];c.onchange=()=>{prefs[k]=c.checked;persist()};l.append(' '+label)}
 const goal=el('label','Meta de versos: ',detail);const gs=el('select',null,goal);for(const v of [2,3,4,5,6,8,12,16]){const o=el('option',String(v),gs);o.value=v}gs.value=String(prefs.goal);gs.onchange=()=>{prefs.goal=Number(gs.value);persist()};
 el('small','Comandos isolados: comando novo verso, comando nova estrofe, comando refrão, comando vírgula, comando ponto, comando interrogação, comando exclamação. Desative comandos para escrever essas expressões literalmente.',detail);
 el('small','Reconhecimento no dispositivo; sem envio de áudio pelo LyricLab. O modelo local do Android pode precisar de preparação inicial. Acentos e pontuação reconhecidos dependem do serviço. Áudio bruto não é gravado.',detail);
 const prepare=btn(detail,'Preparar idioma offline',()=>{if(!native){status='Indisponível fora do APK.';render();return;}if(confirm('Solicitar ao Android a preparação do idioma português brasileiro? Pode precisar de internet para baixar o modelo.'))native.prepareLanguage()});
 p._ui={status:stat,preview,pending,pendingText,start,undo:undoButton,settings,prepare};
 render(); 
}
const originalDone=done;done=function(){if(uncertain&&!confirm('Há um trecho de voz pendente de revisão. Sair sem inseri-lo?'))return false;return originalDone()};
window.lyricVoiceBack=()=>{if(active||stopping){stop();return true}if(panel&&!panel.hidden){panel.hidden=true;return true}return false};
const old=draw;draw=function(){old();attach()};attach();
window.lyricVoiceFormat=formatVoice;
})();
