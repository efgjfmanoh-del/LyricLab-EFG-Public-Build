/* Compact in-flow disclosure panels; preserve the existing DOM controls. */
(function(root){
'use strict';
const scopes=new Map();
function context(tab,id,sub){return tab+'|'+(id??'')+'|'+(sub??'')}
function stateFor(key){if(!scopes.has(key)){if(scopes.size>=40)scopes.delete(scopes.keys().next().value);scopes.set(key,new Set())}return scopes.get(key)}
function panel(doc,label,key,nodes,options={}){
 const items=nodes.filter(Boolean);if(!items.length)return null;
 const d=doc.createElement('details');d.className='ll-compact '+(options.className||'');d.dataset.compactKey=key;
 const s=doc.createElement('summary');s.textContent=label;d.append(s);
 const body=doc.createElement('div');body.className='ll-compact-body';d.append(body);
 items[0].before(d);for(const n of items)body.append(n);
 const saved=options.state||new Set();d.open=saved.has(key);
 d.addEventListener('toggle',()=>{if(d.open)saved.add(key);else saved.delete(key);
  if(d.open&&options.exclusive){for(const other of d.parentElement?.children||[]){if(other!==d&&other.classList.contains('ll-compact')&&other.open){saved.delete(other.dataset.compactKey);other.open=false}}}
 });return d
}
function headings(doc,parent,state,prefix,allowed=null){
 if(!parent||parent.dataset.compactHeadings)return;parent.dataset.compactHeadings='1';
 const children=[...parent.children];for(let i=0;i<children.length;i++){const n=children[i];if(n.tagName!=='H2')continue;const batch=[n];let j=i+1;while(j<children.length&&children[j].tagName!=='H2'){batch.push(children[j]);j++}
 const label=(n.firstChild?.textContent||n.textContent).trim();if(batch.length>1&&(!allowed||allowed.test(label)))panel(doc,label,prefix+'-'+i,batch,{state});i=j-1}
}
function analysis(doc,parent,state){
 if(!parent)return;const occurrences=new Map();for(const n of [...parent.children]){
  if(n.classList.contains('ll-compact'))continue;const title=n.querySelector(':scope > .h,:scope > h2,:scope > h3');if(!title)continue;
  const label=(title.firstChild?.textContent||title.textContent).trim();if(['Escopo da análise','Resumo','Método EFG'].includes(label))continue;
  const count=(occurrences.get(label)||0)+1;occurrences.set(label,count);panel(doc,label,'analysis-'+label+'-'+count,[n],{state})
 }
}
function arrangeEditor(doc,area,state){
 if(!area||area.dataset.compactEditor)return;
 const tx=area.querySelector('#tx');if(!tx)return;area.dataset.compactEditor='1';
 const tools=area.querySelector('.ll-workshop-tools'),smart=area.querySelector('.ll-editor-tools'),met=area.querySelector('#llWritingMet')?.parentElement,sections=area.querySelector('.ll-sections'),map=area.querySelector('#llStructureMap'),voice=area.querySelector('.ll-voice-help')||area.querySelector('#llvoice-toggle');
 const wrapper=doc.createElement('div');wrapper.className='ll-compact-editor';area.prepend(wrapper);
 function group(label,key,nodes){const valid=nodes.filter(Boolean);if(!valid.length)return;for(const n of valid)wrapper.append(n);panel(doc,label,key,valid,{state,exclusive:true})}
 group('Ferramentas de escrita','writing',[tools,smart]);
 group('Estrutura da letra','structure',[sections,map]);
 group('Ritmo e áudio','rhythm',[met]);
 // Active speech controls remain outside disclosure; user can always stop/review dictation.
 group('Digitação por voz','voice',[voice]);
 const an=area.querySelector('#an'),heading=an?.previousElementSibling;
 if(an&&heading?.tagName==='H2')panel(doc,'Sílabas e rimas por verso','metrics',[heading,an],{state});
}
function studio(doc,state,active=false,recording=false){
 const host=doc.getElementById('st');if(!host)return;
 for(const [i,n] of [...host.children].entries()){if(!n.classList.contains('card'))continue;const title=n.querySelector(':scope > .h');if(!title)continue;
 const key='studio-'+i,live=i===0?active:recording;if(live)state.add(key);
 const d=panel(doc,title.textContent.trim()+(live?' · ativo':''),key,[n],{state});
 if(live)d.addEventListener('toggle',()=>{if(!d.open)d.open=true});
 }
}
function lab(doc,area,state){
 const tiles=area.querySelector(':scope > .tiles');if(!tiles||tiles.dataset.compactLab)return;const nodes=[...tiles.children];if(nodes.length!==9)return;
 tiles.dataset.compactLab='1';tiles.classList.add('ll-compact-lab');
 for(const [i,[label,ids]] of [['Treinos e desafios',[0,1,2,4,5]],['Rimas e formas',[3,6]],['Ritmo e atmosfera',[7,8]]].entries())panel(doc,label,'lab-'+i,ids.map(n=>nodes[n]),{state,exclusive:true});
}

function home(doc,area,state){
 const shortcuts=area.querySelector(':scope > .ll-evo-home');
 const tools=area.querySelector(':scope > .ll-workshop-tools');
 if(!tools){if(shortcuts&&!shortcuts.closest('details'))panel(doc,'Seu espaço criativo','home-shortcuts',[shortcuts],{state});return;}
 const groups=[
 ['Acervo e projetos','home-library',/^(Biblioteca artística|Projetos e acervo|Projetos profissionais|Exportação artística)$/],
 ['Inspiração e criação','home-creative',/^(Caderno de inspiração|Central criativa|Ferramentas autorais)$/],
 ['Estudo e evolução','home-learning',/^(Perfil artístico|Enciclopédia EFG|Treino recomendado)$/],
 ['Proteção dos dados','home-security',/^(Proteção e diagnóstico|Backup Guard 2.0|Rascunhos de emergência)$/],
 ['Preferências e novidades','home-settings',/^(Preferências da oficina|Configurações e dados|Novidades)$/]
 ];
 const holder=doc.createElement('div');holder.className='ll-compact-home-tools';tools.before(holder);
 const buttons=[...tools.children];const used=new Set();
 for(const [label,key,rx] of groups){const matches=buttons.filter(n=>!used.has(n)&&rx.test(n.textContent.trim()));if(key==='home-creative'&&shortcuts){matches.push(shortcuts)}if(!matches.length)continue;for(const n of matches){used.add(n);holder.append(n)}panel(doc,label,key,matches,{state,exclusive:true})}
 const remaining=buttons.filter(n=>!used.has(n));if(remaining.length){for(const n of remaining)holder.append(n);panel(doc,'Outras ferramentas','home-other',remaining,{state,exclusive:true})}
 if(!tools.children.length)tools.remove();
}
function arrange(doc,tab,id,sub){
 const area=doc.getElementById('v');if(!area)return;
 const state=stateFor(context(tab,id,sub));
 if(tab==='edit'&&id){arrangeEditor(doc,doc.getElementById('p-w'),state);headings(doc,doc.getElementById('p-d'),state,'details');analysis(doc,doc.getElementById('ap'),state);return}
 const tools=area.querySelector(':scope > .ll-workshop-tools');
 if(tab==='inicio')home(doc,area,state);
 if(tab==='dic'){
  if(tools)panel(doc,'Ferramentas do dicionário','dic-tools',[tools],{state});
  if(sub==='az'){const filter=area.querySelector(':scope > .ll-lex-tools');if(filter)panel(doc,'Filtros e favoritos','dic-filter',[filter],{state});headings(doc,area,state,'word',/^(Sinônimos|Antônimos|Rimas estimadas)/)}
  if(sub==='rimas'){const select=area.querySelector(':scope > .ll-lex-select'),quick=select?.nextElementSibling,chips=quick?.nextElementSibling;if(select)panel(doc,'Filtros de rima e terminações','rhyme-filter',[select,quick?.classList.contains('sub')?quick:null,quick?.classList.contains('sub')?chips:null],{state});headings(doc,area,state,'rhymes',/^(Multissilábicas|Consoantes|Toantes)/);}
  if(sub==='ideias'){const heading=[...area.children].find(x=>x.tagName==='H2'&&x.textContent.startsWith('Banco de ideias'));if(heading){const items=[];for(let n=heading;n;n=n.nextElementSibling)items.push(n);panel(doc,'Banco de ideias e favoritas','idea-bank',items,{state})}}
 }
 if(tab==='edit'&&!id&&tools)panel(doc,'Biblioteca e lixeira','library-tools',[tools],{state});
 if(tab==='acad'){
  const a=area.querySelector(':scope > #llacademy'),b=a?.nextElementSibling;
  const nodes=[tools,a,b?.tagName==='BUTTON'?b:null].filter(Boolean);if(nodes.length){const holder=doc.createElement('div');area.prepend(holder);for(const n of nodes)holder.append(n);panel(doc,'Ferramentas de estudo','academy-tools',nodes,{state})}
  if(sub==='gen')for(const [i,n] of [...area.children].entries()){if(n.classList.contains('card')&&n.querySelector(':scope > .h'))panel(doc,n.querySelector(':scope > .h').textContent.trim(),'genre-'+i,[n],{state})}
 }
 if(tab==='acad'&&sub==='guia')headings(doc,area,state,'guide');
 if(tab==='lab'&&!sub)lab(doc,area,state);
 if(tab==='cfg')headings(doc,area,state,'personalize',/^(Temas prontos|Cores|Ícones da navegação|Letras|Formato|Instalar|Dados e armazenamento)/);
}
function accessibleControls(doc){
 for(const node of doc.querySelectorAll('.chip[onclick]:not(button),.tile[onclick],.en[onclick],.rw[onclick],.mi[onclick],.cal .d[onclick]')){
  if(node.matches('button,a,input,select,textarea,label')||node.querySelector('button,a,input,select,textarea'))continue;
  node.setAttribute('role','button');node.setAttribute('tabindex','0');
  if(node.matches('.chip,.mi,.cal .d')&&(node.closest('.seg,.et,.az,.cal,.pn')||node.classList.contains('on')))node.setAttribute('aria-pressed',String(node.classList.contains('on')||node.classList.contains('sel')));
  if(node.dataset.llKeyReady)continue;node.dataset.llKeyReady='1';
  node.addEventListener('keydown',e=>{if(e.target!==node||e.repeat||!['Enter',' '].includes(e.key))return;e.preventDefault();node.click()});
 }
}
const api={arrange,arrangeEditor,analysis,headings,panel,context,stateFor,studio,lab,home,accessibleControls};if(typeof module==='object'&&module.exports)module.exports=api;if(!root)return;root.LyricCompact=api;
const style=document.createElement('style');style.textContent="\n.ll-compact{box-sizing:border-box;min-width:0;width:100%;margin:6px 0;padding:0!important;border:1px solid var(--ln)!important;border-radius:8px!important;background:var(--cd);color:var(--fg);overflow:visible}\n.ll-compact>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;box-sizing:border-box;padding:8px 10px;list-style:none;cursor:pointer;font:600 .87em/1.3 var(--fb);letter-spacing:0;text-transform:none;color:var(--fg)}\n.ll-compact>summary::-webkit-details-marker{display:none}.ll-compact>summary:after{content:'›';font-size:1.3em;color:var(--bar);flex:none;line-height:1}.ll-compact[open]>summary:after{transform:rotate(90deg)}\n.ll-compact[open]>summary{border-bottom:1px solid var(--ln);color:var(--bar)}\n.ll-compact-body{padding:8px;min-width:0;box-sizing:border-box}.ll-compact:not([open])>.ll-compact-body{display:none!important}\n.ll-compact-body>.card{margin:4px 0}.ll-compact-body>h2:first-child{font-size:1em;margin:4px 0 8px}.ll-compact-body>.row{gap:5px}\n.ll-compact-body button:not(.ll-help){text-transform:none;letter-spacing:0;white-space:normal;min-height:44px;font-size:.85em;line-height:1.3}\n.ll-compact-editor{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:4px 0 10px}.ll-compact-editor>.ll-compact{margin:0}.ll-compact-editor>.ll-compact[open]{grid-column:1/-1}\n.ll-compact-editor .ll-workshop-tools,.ll-compact-editor .ll-editor-tools,.ll-compact-editor .ll-sections{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px!important;margin:4px 0}\n.ll-compact-editor .ll-workshop-tools>button,.ll-compact-editor .ll-sections>button{width:100%;margin:0;min-width:0;padding:7px 5px;box-sizing:border-box;white-space:normal}\n.ll-compact-editor .ll-editor-tools .ll-tool-help>button:not(.ll-help){min-height:44px}.ll-compact-editor .ll-voice-help{margin:0}\n.ll-compact-body>.ll-lex-tools{margin:0}.ll-compact-body .ll-lex-select{margin:0}.ll-compact-editor .ll-structure-map{margin:6px 0 0}\n.ll-focus .ll-compact-editor>.ll-compact[data-compact-key=\"structure\"]{display:none}.ll-focus .ll-compact-editor .ll-editor-tools{display:none!important}\n@media(max-width:340px){.ll-compact-editor>details>summary{font-size:.78em;padding:7px}.ll-compact-editor .ll-editor-tools{grid-template-columns:1fr}}\n";style.textContent+='\n.ll-compact-lab{display:block!important}.ll-compact-lab .ll-compact-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.ll-compact-lab .tile{min-width:0;margin:0;padding:10px}.ll-compact-editor .ll-compact-body{max-height:min(42dvh,340px);overflow:auto;overscroll-behavior:contain}\n';style.textContent+='\n.ll-compact-home-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:5px 0 9px}.ll-compact-home-tools>.ll-compact{margin:0}.ll-compact-home-tools>.ll-compact[open]{grid-column:1/-1}.ll-compact-home-tools .ll-compact-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.ll-compact-home-tools .ll-compact-body>button{width:100%;margin:0;min-width:0;padding:7px 5px}.ll-compact-body>.ll-evo-home{margin:0;border:none;padding:0}.ll-compact-body>.ll-evo-home>button{margin-top:6px}.ll-dialog-group{border:1px solid var(--ln);border-radius:8px;margin:6px 0;padding:8px}.ll-dialog-group>summary{cursor:pointer;min-height:35px;font-weight:600}.ll-dialog-group button{white-space:normal;min-height:44px}@media(max-width:340px){.ll-compact-home-tools>details>summary{font-size:.8em}}\n';style.textContent+='\nbutton:focus-visible,summary:focus-visible,[role=button]:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--bar);outline-offset:2px}.ll-compact-body,.ll-dialog-group{overflow-wrap:anywhere}.ll-compact>summary{min-height:48px}.ll-dialog-group>summary{min-height:44px;display:flex;align-items:center}.seg .chip[role=button],.et button.chip{min-height:44px;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}.et button.chip{box-shadow:none;text-transform:none}.et button.chip:not(.on){color:var(--fg);background:transparent}.ll-page-nav{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin:8px 0}.ll-page-nav button{min-height:44px;min-width:44px;margin:0;letter-spacing:0;text-transform:none}.ll-page-nav label{display:flex;align-items:center;gap:6px;flex:1;min-width:110px}.ll-page-nav input{width:70px;max-width:100%;margin:0;min-height:44px}.ll-page-nav button:disabled{opacity:.45;cursor:default}#ft button{min-width:44px;min-height:44px;flex-shrink:0;padding:6px}#ft span{min-width:0;white-space:pre-line;overflow-wrap:anywhere;padding-left:5px;line-height:1.2;font-size:11px}@media(max-width:340px){.ll-compact-editor,.ll-compact-home-tools{grid-template-columns:1fr}.ll-compact-home-tools .ll-compact-body,.ll-compact-editor .ll-workshop-tools,.ll-compact-editor .ll-sections{grid-template-columns:1fr}#ft{padding-left:3px;padding-right:3px;gap:2px}#ft button{padding:4px;min-width:44px}#ft span{font-size:10px}}@media(prefers-reduced-motion:reduce){.ll-compact,.ll-compact>summary,.ll-compact>summary:after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}\n';style.textContent+="\n/* Compact identity and annotation footer. Explicit selectors override older generic input rules. */\n#bar.ll-brand-bar{gap:2px;height:52px;padding:0 4px}\n#bar.ll-brand-bar button,#bar.ll-brand-bar .ll-upgrade-icon{flex:0 0 44px;width:44px;min-width:44px;height:44px;margin:0;padding:0}\n#bar .ll-brand{display:flex;align-items:center;gap:5px;flex:1;min-width:0;padding:0;font:600 clamp(14px,4.3vw,21px)/1.15 var(--fb);letter-spacing:0;text-transform:none;color:var(--fg);white-space:nowrap}\n.ll-brand-feather{width:23px;height:23px;flex:0 0 23px;color:var(--bar);display:block}\n.ll-brand-name{min-width:0;overflow:hidden;text-overflow:ellipsis}\n.ll-brand-ly{color:var(--bar)}\n@supports (-webkit-background-clip:text){.ll-brand-ly{background:linear-gradient(100deg,var(--bar) 0%,var(--bar) 28%,var(--fg) 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}}\n.ll-brand-efg{font-weight:400;color:var(--fg)}\n#nv button[data-nav=inicio]{--ll-nav-color:var(--ll-nav-inicio,var(--bar))}\n#nv button[data-nav=edit]{--ll-nav-color:var(--ll-nav-edit,var(--bar))}\n#nv button[data-nav=dic]{--ll-nav-color:var(--ll-nav-dic,var(--bar))}\n#nv button[data-nav=acad]{--ll-nav-color:var(--ll-nav-acad,var(--bar))}\n#nv button[data-nav=lab]{--ll-nav-color:var(--ll-nav-lab,var(--bar))}\n#nv button[data-nav] svg{color:var(--ll-nav-color);opacity:.78}#nv button[data-nav].on{color:var(--ll-nav-color)}#nv button[data-nav].on svg{opacity:1}\n#nv button[data-nav]{padding:6px 0 5px;gap:2px;min-width:0}#nv button[data-nav] span{letter-spacing:.2px}\n#diaroPanel .ll-diary-search{box-sizing:border-box;width:100%;min-height:44px;padding:7px 11px;margin:5px 0 7px;font-size:14px;line-height:1.4;border-radius:8px}\n#diaroPanel .de{gap:10px;padding:9px 0}\n#diaroPanel .de>.dd{flex:0 0 53px;width:53px;min-width:53px}\n#diaroPanel .de>.dd b{font-size:26px;line-height:1.1}\n#diaroPanel .de>.dd small{font-size:11px;line-height:1.3}\n#diaroPanel .de>.dt{font-size:14px;line-height:1.4}\n#diaroPanel .de>.dt>strong{margin-bottom:2px}\n#diaroPanel .ll-page-nav{display:flex;justify-content:center;align-items:center;flex-wrap:nowrap;gap:4px;margin:10px 0 12px;min-width:0}\n#diaroPanel .ll-page-nav button{flex:0 0 auto;min-height:44px;min-width:44px;width:auto;margin:0;padding:3px 6px;font:600 11px/1.2 var(--fb);letter-spacing:0;text-transform:none;border:1px solid var(--ln);border-radius:6px;background:var(--cd);color:var(--fg);box-shadow:none}\n#diaroPanel .ll-page-nav label{display:flex;flex:0 0 auto;min-width:0;align-items:center;gap:4px;white-space:nowrap}\n#diaroPanel .ll-page-nav input{box-sizing:border-box;flex:0 0 38px;width:38px;min-width:0;max-width:38px;height:44px;min-height:44px;margin:0;padding:3px 2px;text-align:center;font:600 13px/1 var(--fb);border-radius:6px;appearance:textfield;-moz-appearance:textfield}\n#diaroPanel .ll-page-nav input::-webkit-inner-spin-button,#diaroPanel .ll-page-nav input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}\n#diaroPanel .ll-page-nav small{font-size:11px;white-space:nowrap}\n.ll-compact-home-tools{gap:4px;margin:4px 0 6px}\n.ll-compact-home-tools>.ll-compact>summary,.ll-compact[data-compact-key=home-shortcuts]>summary{min-height:44px;padding:6px 8px;line-height:1.2;font-size:.82em}\n.ll-compact-home-tools .ll-compact-body{padding:5px;gap:4px}\n.ll-compact-body{padding:6px}\n.ll-nav-colors .set{padding:6px 0}.ll-nav-colors input[type=color]{width:44px;height:32px;padding:0}\n#fab{width:48px;height:48px;font-size:28px;right:14px;border-radius:10px}\n@media(max-width:340px){#bar .ll-brand{font-size:14px;gap:3px}.ll-brand-feather{width:20px;height:20px;flex-basis:20px}#diaroPanel .ll-page-nav{gap:2px}#diaroPanel .ll-page-nav button{padding:3px 4px;font-size:10px}#diaroPanel .ll-page-nav input{width:34px;max-width:34px;flex-basis:34px}.ll-compact-home-tools>.ll-compact>summary{font-size:.8em}}\n";style.textContent+="\n/* Reference home: scope only to the initial screen and diary list. */\n#bar.ll-brand-bar{height:48px;padding:0 8px;gap:4px}\n#bar.ll-brand-bar .ll-brand{gap:6px;font-weight:700}\n#bar.ll-brand-bar~#v{padding:9px 13px 90px}\n#bar.ll-brand-bar~#v .ll-compact-home-tools{gap:5px 7px;margin:0 0 6px;grid-template-columns:repeat(2,minmax(0,1fr))}\n#bar.ll-brand-bar~#v .ll-compact-home-tools>.ll-compact{border-radius:6px!important}\n#bar.ll-brand-bar~#v .ll-compact-home-tools>.ll-compact>summary{min-height:36px;padding:5px 9px;font:500 .83em/1.2 var(--fb)}\n.ll-compact-home-tools .ll-evo-home{grid-column:1/-1}\n#diaroPanel.embedded .ll-diary-search-wrap{position:relative;margin:5px 0 6px}\n#diaroPanel.embedded .ll-diary-search{min-height:38px;margin:0;padding:5px 35px 5px 10px;font:400 .88em/1.35 var(--fb);border-radius:6px}\n#diaroPanel.embedded .ll-diary-search-wrap:after{content:'';position:absolute;right:13px;top:50%;width:12px;height:12px;border:1.6px solid var(--mu);border-radius:50%;transform:translateY(-65%);pointer-events:none}\n#diaroPanel.embedded .ll-diary-search-wrap:before{content:'';position:absolute;right:10px;top:calc(50% + 4px);width:7px;height:1.6px;background:var(--mu);transform:rotate(45deg);pointer-events:none}\n#diaroPanel.embedded .ll-diary-count,#diaroPanel.embedded .ll-diary-results{font:400 .8em/1.4 var(--fb)}\n#diaroPanel.embedded .ll-diary-month{font:700 1.12em/1.25 var(--fb);text-transform:none;letter-spacing:0;margin:9px 0 5px}\n#diaroPanel.embedded .de{gap:8px;padding:7px 0;align-items:flex-start}\n#diaroPanel.embedded .de>.dd{font-family:var(--fb);flex:0 0 61px;width:61px;min-width:61px}\n#diaroPanel.embedded .de>.dd b{font:700 1.35rem/1.12 var(--fb)}\n#diaroPanel.embedded .de>.dd small{font:400 .7rem/1.3 var(--fb)}\n#diaroPanel.embedded .de>.dt{display:block;min-width:0;font:400 .84em/1.25 var(--fb);color:var(--mu)}\n#diaroPanel.embedded .de>.dt>strong{display:block;color:var(--fg);font-weight:600;margin:0 0 2px;overflow-wrap:anywhere}\n#diaroPanel.embedded .ll-diary-preview{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere}\n#diaroPanel.embedded .de>.dt.has-title>.ll-diary-preview{-webkit-line-clamp:2}\n#diaroPanel.embedded .ll-diary-empty{font-style:italic}\n#diaroPanel.embedded .ll-page-nav{gap:5px;margin:12px 0 10px}\n#diaroPanel.embedded .ll-page-nav button,#diaroPanel.embedded .ll-page-nav input{min-height:36px}\n#diaroPanel.embedded .ll-page-nav input{height:36px;width:38px}\n#bar.ll-brand-bar~#fab{width:44px;height:44px;right:13px;border-radius:10px}\n@media(max-width:340px){#bar.ll-brand-bar~#v{padding-left:9px;padding-right:9px}#diaroPanel.embedded .de>.dd{flex-basis:49px;width:49px;min-width:49px}#bar.ll-brand-bar~#v .ll-compact-home-tools>.ll-compact>summary{font-size:.76em}}\n";style.textContent+='\n@media(prefers-reduced-motion:no-preference){.ll-compact>summary:after{transition:transform 120ms ease}}\n';document.head.append(style);
function subKey(){return tab==='dic'?ds:tab==='acad'?ak:tab==='lab'?lb||'':''}
function applyStudio(){studio(document,stateFor(context(tab,cur,subKey())),Boolean(mt),Boolean(rc||recStarting||recFinishing))}
function apply(){arrange(document,tab,cur,subKey());applyStudio();accessibleControls(document)}
const oldDraw=draw;draw=function(){const v=document.getElementById('v');if(v)delete v.dataset.compactHeadings;oldDraw();apply();window.LyricBeatSync?.layout?.()};apply();
const oldStudio=stDraw;stDraw=function(){oldStudio();applyStudio();accessibleControls(document)};
const oldAnalysis=root.lyricRefineAnalysis;root.lyricRefineAnalysis=function(){oldAnalysis?.();analysis(document,document.getElementById('ap'),stateFor(context('edit',cur,'')))};
})(typeof window==='object'?window:null);