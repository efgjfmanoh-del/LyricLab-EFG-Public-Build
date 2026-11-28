(()=>{'use strict';
const pref='lyriclab.update.auto.v1',lastCheck='lyriclab.update.last.v1';
let updateState={state:'idle'},updateBox=null,notice=null,autoCheck=false;
const updater=window.LyricUpdater;
let knownUpdate=null,lastAttempt=0,lastNotice='',scheduled=null;
try{const cached=JSON.parse(updater?.cachedUpdate?.()||'null');if(cached&&cached.versionName){knownUpdate=cached;updateState={...cached,state:cached.partialBytes>0?'paused':'cached'}}}catch(e){}
const element=(tag,txt,parent)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(parent)parent.append(n);return n};

/* Only administrative screens use this centered viewport modal. Contextual
   help keeps its independent anchored .ll-help-dialog implementation. */
const adminStyle=element('style',null,document.head);
adminStyle.textContent=String.raw`
dialog.ll-admin-modal{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:calc(100% - 32px);max-width:420px;height:fit-content;max-height:calc(100% - 32px);max-height:calc(100dvh - 32px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;transform:none;background:var(--cd);color:var(--fg);font:var(--fs)/1.5 var(--fb);border:1px solid var(--ln);border-radius:12px;padding:18px;overflow-wrap:break-word;word-break:normal}
dialog.ll-admin-modal::backdrop{background:#0009}
dialog.ll-admin-modal h2{margin:0 0 12px}
dialog.ll-admin-modal button{box-sizing:border-box;max-width:100%;white-space:normal;word-break:normal;overflow-wrap:break-word;letter-spacing:normal;min-height:44px}
dialog.ll-admin-modal input[type=checkbox]{width:20px;height:20px;vertical-align:middle}
html.ll-admin-open,html.ll-admin-open body{overflow:hidden!important;overscroll-behavior:none}
.ll-data-menu .ll-menu-heading{margin:0 0 4px;font-size:1.15em;letter-spacing:0}
.ll-data-menu .ll-menu-intro{margin:0 0 12px;opacity:.8;font-size:.86em}
.ll-data-menu .ll-menu-group{border:1px solid var(--ln);border-radius:9px;margin:7px 0;overflow:hidden}
.ll-data-menu .ll-menu-group summary{display:flex;align-items:center;gap:9px;min-height:48px;padding:8px 11px;box-sizing:border-box;cursor:pointer;list-style:none;font-weight:600;line-height:1.35}
.ll-data-menu .ll-menu-group summary::-webkit-details-marker{display:none}
.ll-data-menu .ll-menu-group summary:after{content:'›';margin-left:auto;font-size:1.5em;line-height:1;opacity:.75}
.ll-data-menu .ll-menu-group[open] summary:after{transform:rotate(90deg)}
.ll-data-menu .ll-menu-group[open] summary{border-bottom:1px solid var(--ln)}
.ll-data-menu .ll-menu-actions{padding:4px 9px 8px}
.ll-data-menu .ll-menu-actions button{display:block;width:100%;margin:5px 0;padding:10px 8px;text-align:left;background:transparent;color:var(--fg);border:1px solid var(--ln);border-radius:6px;font:inherit;font-size:.94em;text-transform:none;box-shadow:none;letter-spacing:0}
.ll-data-menu .ll-menu-close{margin-top:10px;width:100%;font:inherit;text-transform:none}
#bar .ll-upgrade-icon{position:relative;flex:0 0 44px;min-width:44px;width:44px;height:44px;display:grid;place-items:center;padding:0;margin:0}
#bar .ll-upgrade-icon svg{width:23px;height:23px}
#bar .ll-upgrade-icon[data-available="true"]:after{content:'';position:absolute;top:5px;right:5px;width:8px;height:8px;border-radius:50%;background:#42c58a;box-shadow:0 0 0 2px var(--bg)}

`;
let adminModal=null;
function createAdminModal(label){
 if(adminModal?.open)return null;
 const d=element('dialog',null,document.body);
 d.className='ll-admin-modal';d.setAttribute('aria-label',label);
 const opener=document.activeElement;
 const x=window.scrollX,y=window.scrollY;
 adminModal=d;
 d.addEventListener('close',()=>{
   d.remove();
   if(adminModal===d){adminModal=null;document.documentElement.classList.remove('ll-admin-open');
     if(opener?.isConnected&&typeof opener.focus==='function')opener.focus({preventScroll:true});
     window.scrollTo(x,y);
   }
 },{once:true});
 return d;
}
function showAdminModal(d){
 document.documentElement.classList.add('ll-admin-open');
 try{d.showModal()}catch(e){document.documentElement.classList.remove('ll-admin-open');adminModal=null;d.remove();throw e}
}

function autoEnabled(){try{return localStorage.getItem(pref)!=='off'}catch(e){return true}}
function hasPendingUpdate(){return Boolean(knownUpdate)}
function requestCheck(force=false){if(!updater||(!force&&(!autoEnabled()||document.hidden)))return false;if(['checking','downloading','verifying'].includes(updateState.state)||(!force&&['ready','permission','installer','paused'].includes(updateState.state)))return false;const now=Date.now();if(!force&&now-lastAttempt<30000)return false;lastAttempt=now;autoCheck=!force;updater.check();return true}
function scheduleCheck(reconnect=false){if(!updater||!autoEnabled()||document.hidden)return;if(scheduled!==null)clearTimeout(scheduled);scheduled=setTimeout(()=>{scheduled=null;if(reconnect&&updateState.state==='check_failed')lastAttempt=0;requestCheck()},900)}
function updateButton(p,label,fn){const b=element('button',label,p);b.type='button';b.style.cssText='display:block;width:100%;margin:8px 0;padding:9px;background:transparent;color:var(--fg);border:1px solid var(--ln);border-radius:4px;font:inherit;text-transform:none;box-shadow:none';b.onclick=fn;return b}
function showNotice(){if(!knownUpdate||lastNotice===knownUpdate.versionName||notice?.isConnected||document.querySelector?.('dialog[open]'))return;lastNotice=knownUpdate.versionName;notice=element('div',null,document.body);notice.setAttribute('role','status');notice.style.cssText='position:fixed;z-index:9999;left:10px;right:10px;bottom:12px;background:var(--cd);color:var(--fg);border:1px solid var(--ln);border-radius:8px;padding:10px;font:inherit;box-shadow:0 3px 14px #0005';element('b','Nova versão disponível: '+(knownUpdate.versionName||''),notice);updateButton(notice,'Ver atualização',()=>{notice.remove();openUpdater()});updateButton(notice,'Mais tarde',()=>notice.remove())}
window.lyricUpdateEvent=raw=>{try{const data=JSON.parse(raw);if(data.state==='busy'){autoCheck=false;return}if(data.state==='available'){knownUpdate={...data};if(data.partialBytes>0)data.state='paused';try{localStorage.setItem(lastCheck,String(Date.now()))}catch(e){}}else if(data.state==='current'){knownUpdate=null;lastNotice='';notice?.remove();try{localStorage.setItem(lastCheck,String(Date.now()))}catch(e){}}updateState={...(knownUpdate||{}),...updateState,...data};refreshUpgradeIcon();if(updateBox?.open)renderUpdater();else if(autoCheck&&['available','paused'].includes(data.state))showNotice();if(['available','current','check_failed','error','paused'].includes(data.state))autoCheck=false}catch(e){}};
function renderUpdater(){
 const d=updateBox;if(!d||!d.open)return;
 d.replaceChildren();element('h2','Central de atualizações',d);
 element('p','Versão instalada: '+(updater?.installedVersion()||'indisponível'),d);
 const label=element('label',null,d);const toggle=element('input',null,label);toggle.type='checkbox';toggle.checked=autoEnabled();toggle.onchange=()=>{try{localStorage.setItem(pref,toggle.checked?'on':'off')}catch(e){}if(toggle.checked){lastAttempt=0;scheduleCheck()}};label.append(' Verificar automaticamente ao abrir, voltar ao app e durante o uso com internet');
 const status=updateState.state;const descriptions={idle:'Verifique se há uma nova versão.',cached:'Nova versão identificada anteriormente. Conecte-se para confirmar ou baixar.',check_failed:knownUpdate?'Há uma atualização identificada anteriormente. Não foi possível consultar agora.':'Sem confirmação de novas versões. Confira sua conexão.',checking:'Verificando atualizações…',current:'Você já está na versão mais recente.',available:'Nova versão disponível',downloading:'Baixando atualização…',paused:'Download interrompido ou parcial disponível. Retome sem baixar novamente os bytes já recebidos quando o servidor permitir.',verifying:'Verificando integridade e assinatura…',ready:'APK verificado. Pronto para instalar.',permission:'Autorize a instalação pelo LyricLab nas configurações do Android. Volte aqui e toque em Instalar atualização.',installer:'Confirme a atualização no instalador do Android.',error:updateState.message||'Não foi possível concluir.'};
 element('p',descriptions[status]||descriptions.idle,d);
 if(hasPendingUpdate()){
  element('b','Versão '+knownUpdate.versionName,d);if(knownUpdate.size)element('p',(knownUpdate.size/1048576).toFixed(1)+' MB',d);
  if(knownUpdate.confirmedAt)element('p','Última confirmação: '+new Date(knownUpdate.confirmedAt).toLocaleString('pt-BR'),d);
  if(knownUpdate.notes){const n=element('p',String(knownUpdate.notes).slice(0,6000),d);n.style.whiteSpace='pre-wrap'}
 }
 if(['downloading','paused'].includes(status)){const n=element('progress',null,d);n.max=100;n.value=Math.max(0,Math.min(100,Number(updateState.progress)||0));n.style.cssText='width:100%;accent-color:var(--bar)';element('p',n.value+'%',d)}
 if(hasPendingUpdate()&&['available','cached','check_failed','error','paused'].includes(status))updateButton(d,status==='paused'||updateState.partialBytes>0?'Retomar download':'Baixar atualização',()=>updater.download());
 if(['ready','permission','installer'].includes(status))updateButton(d,'Instalar atualização',()=>updater.install());
 if(!['checking','downloading','verifying'].includes(status))updateButton(d,'Verificar atualizações',()=>{if(!updater)return alert('Atualizador disponível somente no APK Android oficial.');requestCheck(true)});
 const history=element('details',null,d);element('summary','Histórico de versões neste dispositivo',history);
 try{const rows=JSON.parse(updater?.installedHistory?.()||'[]');if(!Array.isArray(rows)||!rows.length)element('p','Histórico ainda indisponível.',history);else for(const r of rows.slice(-20).reverse()){if(typeof r.version!=='string')continue;const item=element('div',null,history);element('b','Versão '+r.version,item);if(Number.isFinite(r.installedAt))element('small',' · '+new Date(r.installedAt).toLocaleString('pt-BR'),item);if(r.notes)element('p',String(r.notes).slice(0,6000),item)}}catch(e){element('p','Histórico indisponível.',history)}
 updateButton(d,'Fechar',()=>d.close());
}
function openUpdater(check=true){if(updateBox?.open)return;autoCheck=false;if(notice)notice.remove();const d=createAdminModal('Central de atualizações');if(!d)return;updateBox=d;d.addEventListener('close',()=>{if(updateBox===d)updateBox=null},{once:true});showAdminModal(d);renderUpdater();if(check&&updater&&['idle','current','cached','check_failed','error'].includes(updateState.state))requestCheck(true)}
if(updater){
 window.lyricUpdateResume=()=>scheduleCheck();
 window.lyricUpdateReconnect=()=>scheduleCheck(true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleCheck()});
 window.addEventListener('online',()=>scheduleCheck(true));
 scheduleCheck();
 setInterval(()=>requestCheck(),120000);
}


function restoreMissing(){
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
 input.onchange=async()=>{try{
 const file=input.files[0];if(!file)return;if(typeof cur!=='undefined'&&cur)throw Error('Conclua a edição antes de restaurar');if(file.size>30*1024*1024)throw Error('Backup muito grande');
 const obj=JSON.parse(await file.text());if(obj?.format!=='lyriclab-local-v1'||!obj.values||Array.isArray(obj.values)||typeof obj.values!=='object')throw Error('Backup completo não reconhecido');
 if(!window.LyricFullBackup?.compatibility)throw Error('Contrato de recuperação indisponível');
 const allowed=new Set(window.LyricFullBackup.compatibility.legacy);
 const pending=[],conflicts=[],ignored=[];
 for(const [k,v] of Object.entries(obj.values)){
 if(!allowed.has(k)){ignored.push(k);continue}
 if(!window.LyricFullBackup)throw Error('Validador de backup indisponível');window.LyricFullBackup.checkValue(k,v);
 const old=localStorage.getItem(k);if(old===null)pending.push([k,v]);else if(old!==v)conflicts.push(k);
 }
 if(!pending.length){alert('Nenhum dado ausente recuperável. Conflitos preservados: '+conflicts.length+'. Para recuperar o diário, use Restaurar diário.');return}
 if(!confirm('Recuperar '+pending.length+' conjuntos ausentes? '+conflicts.length+' conflitos serão preservados; '+ignored.length+' conjuntos não serão restaurados por esta função. O diário possui restauração própria.'))return;
 const written=[];try{for(const [k,v] of pending){if(localStorage.getItem(k)!==null)throw Error('Dados mudaram durante a restauração');localStorage.setItem(k,v);written.push(k)}}catch(e){for(const k of written)localStorage.removeItem(k);throw e}
 alert('Dados ausentes recuperados. O aplicativo será recarregado.');location.reload();
 }catch(e){alert('Restauração não concluída: '+e.message)}};input.click();
}
function exportTextBackup(){
 if(window.lyricPrepareBackup&&!window.lyricPrepareBackup())return;const values=Object.create(null);for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);values[k]=localStorage.getItem(k)}
 const payload=JSON.stringify({format:'lyriclab-local-v1',values});
 if(window.LyricBackup){if(confirm('Exportar textos e configurações? Este formato não inclui gravações.'))window.LyricBackup.save(payload)}else alert('Exportação nativa indisponível');
}
function open(){
 const box=createAdminModal('Configurações');if(!box)return;box.classList.add('ll-data-menu');
 const title=element('h2','Configurações',box);title.className='ll-menu-heading';
 const intro=element('p','Dados e armazenamento',box);intro.className='ll-menu-intro';
 const groups=[];
 function run(fn){box.addEventListener('close',fn,{once:true});box.close()}
 function group(label,items){const d=element('details',null,box);d.className='ll-menu-group';groups.push(d);element('summary',label,d);const body=element('div',null,d);body.className='ll-menu-actions';
  d.addEventListener('toggle',()=>{if(d.open)for(const other of groups)if(other!==d)other.open=false});
  for(const [name,fn] of items){const b=element('button',name,body);b.type='button';b.onclick=()=>run(fn)}return d;
 }
 group('Importar',[
  ['Documentos e diário (XML, JSON, TXT, DOC, DOCX)',()=>window.lyricImport?.()],
  ['Colar backup de letras',()=>imp()]
 ]);
 group('Exportar',[
  ['Composições e diário (TXT, DOCX)',()=>window.lyricExport?.()],
  ['Textos e configurações (JSON v1)',exportTextBackup],
  ['Cópia com gravações (JSON v2)',()=>window.LyricFullBackup?.exportLocal()],
  ['Biblioteca grande (LLV3)',()=>window.LyricArchive?.exportLocal()],
  ['Copiar backup de letras',()=>exp()],
  ['Copiar todas as letras em texto',()=>expAll()]
 ]);
 group('Recuperação e restauração',[
  ['Recuperar dados locais ausentes (JSON v1)',restoreMissing],
  ['Restaurar diário de backup JSON',()=>window.lyricImport?.()],
  ['Verificar integridade de backup (JSON v2 / LLV3)',()=>window.LyricFullBackup?.verifyLocal()],
  ['Restaurar cópia com gravações (JSON v2)',()=>window.LyricFullBackup?.restoreLocal()],
  ['Restaurar biblioteca grande (LLV3)',()=>window.LyricArchive?.restoreLocal()]
 ]);
 group('Proteção e backup (Backup Guard)',[
  ['Proteção local SQLite • gerenciar cópias',()=>window.LyricVault?.open()]
 ]);
 group('Sobre o aplicativo',[
  ['Informações e versão instalada',()=>alert('LyricLab | EFG\nEssence • Flow • Grammar\nVersão: '+(updater?.installedVersion()||'indisponível')+'\nComposição e armazenamento local. Atualizações opcionais pelo aplicativo.\nAndroid 8 ou superior.')]
 ]);
 const close=element('button','Fechar',box);close.className='ll-menu-close';close.type='button';close.onclick=()=>box.close();
 showAdminModal(box);
}
function refreshUpgradeIcon(){
 const b=document.getElementById('ll-upgrade-icon');if(!b)return;
 const available=hasPendingUpdate();
 b.dataset.available=String(available);b.setAttribute('aria-label',available?'Atualizações: nova versão disponível':'Central de atualizações');b.title=available?'Nova versão disponível':'Central de atualizações';
}
function attachUpgradeIcon(){
 if(tab!=='inicio')return;const bar=document.getElementById('bar');if(!bar)return;
 let b=document.getElementById('ll-upgrade-icon');if(!b){b=element('button',null,bar);b.id='ll-upgrade-icon';b.className='ll-upgrade-icon';b.type='button';b.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>';b.onclick=()=>openUpdater();const settings=bar.querySelector('[aria-label="Personalizar interface"]');if(settings)settings.before(b)}
 refreshUpgradeIcon();
}
window.lyricSettings=open;
const previous=draw;draw=function(){previous();if(tab==='inicio'){const bar=document.getElementById('bar');if(bar){const b=bar.lastElementChild;if(b&&b.tagName==='BUTTON'&&b.id!=='ll-upgrade-icon'){b.onclick=()=>go('cfg');b.setAttribute('aria-label','Personalizar interface')}attachUpgradeIcon()}}};draw();
})();