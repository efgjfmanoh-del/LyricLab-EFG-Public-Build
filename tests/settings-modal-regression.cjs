const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('app/src/main/assets/updates.js','utf8'),help=fs.readFileSync('app/src/main/assets/refine.js','utf8');
const segment=source.slice(source.indexOf('/* Only administrative'),source.indexOf('function autoEnabled()'));
const classes=new Set(),scrolls=[],dialogs=[];let focusCount=0;
const opener={isConnected:true,focus(opts){assert.equal(opts.preventScroll,true);focusCount++}};
const doc={head:{},body:{},activeElement:opener,documentElement:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}}};
const win={scrollX:0,scrollY:7200,scrollTo:(x,y)=>scrolls.push([x,y])};
function element(tag){const listeners={};const node={open:false,removed:false,setAttribute(){},addEventListener(k,f){(listeners[k]??=[]).push(f)},showModal(){this.open=true},close(){this.open=false;for(const cb of listeners.close||[])cb()},remove(){this.removed=true}};if(tag==='dialog')dialogs.push(node);return node}
const api=new Function('element','document','window',segment+';return {createAdminModal,showAdminModal}')(element,doc,win);
let d=api.createAdminModal('Configurações');assert.equal(d.className,'ll-admin-modal');api.showAdminModal(d);assert.ok(d.open);assert.ok(classes.has('ll-admin-open'));assert.equal(api.createAdminModal('Outra'),null);d.close();assert.ok(d.removed);assert.ok(!classes.has('ll-admin-open'));assert.deepEqual(scrolls,[[0,7200]]);assert.equal(focusCount,1);
d=api.createAdminModal('Central de atualizações');api.showAdminModal(d);d.close();assert.equal(dialogs.length,2);
assert.ok(source.includes('dialog.ll-admin-modal{position:fixed;inset:0;margin:auto'));
assert.ok(source.includes('max-height:calc(100dvh - 32px)'));
assert.ok(source.includes('overflow-y:auto'));
assert.ok(source.includes("createAdminModal('Configurações')"));
assert.ok(source.includes("createAdminModal('Central de atualizações')"));
assert.ok(source.includes("b.onclick=()=>openUpdater()"));
const menu=source.slice(source.indexOf('function open(){'),source.indexOf('function refreshUpgradeIcon()'));
assert.ok(!menu.includes('openUpdater('),'Atualizador fora do menu de dados');
assert.deepEqual([...menu.matchAll(/group\('([^']+)'/g)].map(m=>m[1]),['Importar','Exportar','Recuperação e restauração','Proteção e backup (Backup Guard)','Sobre o aplicativo']);
for(const action of ['lyricImport','lyricExport','exportTextBackup','restoreMissing','LyricFullBackup?.exportLocal','LyricFullBackup?.restoreLocal','LyricArchive?.exportLocal','LyricArchive?.restoreLocal','LyricVault?.open','imp()','exp()','expAll()'])assert.ok(menu.includes(action),action);
assert.ok(menu.includes("element('details'"));
assert.ok(menu.includes('if(other!==d)other.open=false'));
assert.ok(menu.includes("box.addEventListener('close',fn,{once:true})"));
assert.ok(source.includes('data-available="true"'));
assert.ok(source.includes("if(tab!=='inicio')return"));
assert.ok(help.includes("d.className='ll-help-dialog'"));
assert.ok(help.includes('d.show();'));
assert.ok(!source.includes('helpPosition('));
console.log('OK: modal administrativo separado, centralizado, rolagem restaurada e ajuda preservada.');

const vm=require('node:vm');
function notificationHarness(cached=null){
 const nodes=new Map(),timers=[],listeners={},state={checks:0,downloads:0};let now=100000;
 const icon={dataset:{},setAttribute(k,v){this[k]=v}};
 const node=()=>({style:{},append(){},addEventListener(){},setAttribute(){},remove(){},dataset:{}});
 const window={LyricUpdater:{cachedUpdate:()=>cached?JSON.stringify(cached):'',check(){state.checks++},download(){state.downloads++}},addEventListener(k,f){listeners[k]=f}};
 const ctx={window,document:{head:node(),body:node(),hidden:false,createElement:node,getElementById:k=>k==='ll-upgrade-icon'?icon:null,addEventListener(k,f){listeners[k]=f}},localStorage:{getItem:()=>null,setItem(){}},setTimeout:f=>{timers.push(f);return timers.length},clearTimeout(){},setInterval:f=>{state.interval=f},Date:{now:()=>now},draw(){},tab:'test'};
 vm.runInNewContext(source.replace('const previous=draw;','window.qa={requestCheck,refreshUpgradeIcon,hasPendingUpdate,scheduleCheck};const previous=draw;'),ctx);
 return {window,ctx,icon,state,listeners,timers,advance:n=>now+=n,emit:o=>window.lyricUpdateEvent(JSON.stringify(o))};
}
const cached={versionName:'1.12.3',versionCode:23,size:100,confirmedAt:1};
const q=notificationHarness(cached);q.window.qa.refreshUpgradeIcon();assert.equal(q.icon.dataset.available,'true');
q.timers.shift()();assert.equal(q.state.checks,1);q.emit({state:'checking'});q.emit({state:'check_failed'});assert.equal(q.icon.dataset.available,'true');
q.window.lyricUpdateReconnect();q.timers.pop()();assert.equal(q.state.checks,2);q.emit({state:'current'});assert.equal(q.icon.dataset.available,'false');
q.ctx.document.hidden=true;q.advance(180000);q.state.interval();assert.equal(q.state.checks,2);
q.ctx.document.hidden=false;q.window.lyricUpdateResume();q.timers.pop()();assert.equal(q.state.checks,3);
const fresh=notificationHarness();fresh.window.qa.refreshUpgradeIcon();assert.equal(fresh.icon.dataset.available,'false');fresh.emit({state:'available',...cached});assert.equal(fresh.icon.dataset.available,'true');fresh.emit({state:'error'});assert.equal(fresh.icon.dataset.available,'true');
console.log('OK: indicador persistente, reconexão, retomada, limite de consultas e limpeza após atualização.');
