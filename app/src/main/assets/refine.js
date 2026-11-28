/* LyricLab 1.9 — análise explicável local, sem IA remota. */
(function(root){
'use strict';
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
const words=s=>norm(s).match(/[a-z]+/g)||[];
const identity=s=>String(s).normalize('NFC').toLocaleLowerCase('pt-BR');
const exactWords=s=>identity(s).match(/[\p{L}]+/gu)||[];
const verseKey=s=>exactWords(s).join(' ');
function contextualGrammar(text){
 const out=[];
 for(const row of collect(text)){
  const raw=row.text;
  const add=(rule,m,proposal,why)=>out.push({...row,rule,term:m[0],proposal,why});
  for(const m of raw.matchAll(/\b(?:cometer|cometi|cometeu|cometendo|fazer|fiz|fez|fazendo|dar|dei|deu|dando|ter|tive|teve|tendo)\s+mas\s+(?:um|uma)\s+[\p{L}]+/giu)){
   add('mas-mais',m,m[0].replace(/\bmas\b/i,'mais'),'Se a intenção for quantidade ou repetição, use “mais”. “Mas” introduz oposição; confirme a intenção e a pontuação.');
  }
  for(const m of raw.matchAll(/\b(?:daqui|dentro de)\s+h[aá]\s+(?:\d+|um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:minuto|hora|dia|semana|mês|meses|ano)s?\b/giu)){
   if(/^daqui\s/i.test(m[0]))add('tempo-futuro',m,m[0].replace(/\s+h[aá]\s+/iu,' a '),'“Daqui a” indica tempo futuro; “há” indica tempo decorrido. Confira o sentido.');
  }
  for(const m of raw.matchAll(/\b(?:há|havia|houve)\s+(?:\d+|um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:minutos?|horas?|dias?|semanas?|mês|meses|anos?)\s+atrás\b/giu)){
   add('tempo-redundante',m,m[0].replace(/\s+atrás$/iu,''),'“Há” e “atrás” podem repetir a indicação de passado. É uma sugestão de concisão, não um erro obrigatório.');
  }
 }
 return out
}

const labels={
 comp:['Comparações','Comparação explícita entre elementos por uma expressão como “feito”, “tal qual” ou “como”. Ex.: “Corri como o vento”. Nem todo uso de “como” representa comparação.'],
 met:['Possíveis metáforas','Transferência figurada de sentido, sem comparação explícita. Ex.: “Minha dor é uma tempestade”. A regra busca construções indicativas; também pode encontrar frases literais.'],
 ant:['Antíteses','Aproximação de ideias opostas para criar contraste. Ex.: “Entre a luz e a sombra”. A regra procura pares de opostos no mesmo verso.'],
 ana:['Anáforas','Repetição intencional do começo de versos consecutivos da mesma estrofe. Ex.: “Eu sonho com a paz / Eu sonho com a liberdade”. A repetição pode ser apenas casual.'],
 ali:['Possíveis aliterações','Repetição de sons consonantais para efeito rítmico ou expressivo. Ex.: “Ventos varrem velhas vidas”. O detector usa iniciais consonantais como aproximação, não análise fonética completa.'],
 hip:['Possíveis hipérboles','Exagero expressivo que intensifica a emoção. Ex.: “Esperei mil anos”. A presença de palavras intensificadoras é só um indício.'],
 per:['Possível personificação','Atribuição de ação humana a objetos ou fenômenos. O detector reconhece apenas algumas construções explícitas.'],
 ep:['Possível epífora','Repetição de uma expressão no final de versos consecutivos. Pode criar ênfase ou unidade sonora.'],
 rep:['Versos repetidos','Linhas com o mesmo conteúdo normalizado, em diferentes posições. Podem indicar refrão ou repetição artística, mas não comprovam a função musical.']
};
const help={
 'Resumo':'Síntese de indícios lexicais, expressões e versos de apoio. O sistema considera conceitos distintos, reduz o peso das repetições e admite incerteza. Não substitui a interpretação do artista.',
 'Método EFG':'Painel de observações: Essence reúne evidências de tema e intenção; Flow mede aspectos textuais, não a performance; Grammar mostra candidatos a revisão no banco local. Sem nota geral arbitrária.',
 'Essence · intenção e tema':'Mostra a evidência temática disponível. Não mede sinceridade, autenticidade ou valor artístico.',
 'Flow · métrica textual':'Mostra regularidade silábica e, quando configurada, adequação à meta. Flow, respiração e encaixe musical dependem da execução.',
 'Grammar · revisão local':'Mostra candidatos de ortografia e sugestões contextuais limitadas, não uma prova de correção gramatical. Gírias e estilo não devem ser tratados como erro.',
 'Revisão contextual':'Reúne observações localizadas sobre métrica, finais, refrões, rimas e ortografia. Abra um item para ver os versos que motivaram a sugestão. São hipóteses e possibilidades de revisão, não exigências de estilo.',
 'Palavras sem versos duplicados':'Contagem de palavras e formas distintas após excluir linhas textualmente repetidas. Ajuda a separar variedade lexical de refrões repetidos.',
 'Estrutura':'Organização das partes da composição. Seções são títulos como [Intro] ou [Refrão]; estrofes são grupos de versos.',
 'Seções marcadas':'Títulos entre colchetes que organizam os versos em partes musicais.',
 'Compassos (1 verso = 1 compasso)':'Estimativa que assume quatro tempos por verso. Um verso pode ocupar mais ou menos de um compasso.',
 'Duração estimada':'Projeção baseada no BPM e na hipótese de quatro tempos por verso. Não inclui pausas, instrumental ou repetições não escritas.',
 'Métrica (sílabas poéticas)':'Medida aproximada das sílabas pronunciadas no verso. Em poesia, a contagem costuma ir até a última sílaba tônica. Sinalefas, sotaque e interpretação podem alterar a contagem.',
 'Média · mín–máx':'Média e extremos das estimativas de sílabas nos versos.',
 'Regularidade':'Percentual de versos próximos da mediana silábica ou da meta configurada. Versos livres não precisam ter regularidade.',
 'Desvio padrão':'Indica a dispersão da quantidade estimada de sílabas. Quanto menor, mais próximos os tamanhos dos versos.',
 'Versos na meta':'Percentual de versos cuja contagem estimada corresponde à meta configurada em Detalhes.',
 'Rimas (a partir da tônica)':'Correspondências sonoras no fim dos versos, aproximadas por regras ortográficas e tônicas. Pronúncia, sotaque e interpretação podem mudar o resultado.',
 'Esquema predominante':'Letras representam famílias de rimas; AABB é emparelhada, ABAB alternada, ABBA interpolada. É uma aproximação.',
 'Versos que rimam':'Percentual de versos ligados a pelo menos outro verso no mesmo bloco por uma correspondência sonora estimada.',
 'Rimas internas (versos)':'Quantidade de versos com indícios de rima entre palavras dentro do próprio verso.',
 'Rima multissilábica':'Correspondência que abrange mais de uma sílaba ou grupo sonoro. O detector usa aproximações ortográficas.',
 'Rima consoante':'Correspondência de vogais e consoantes a partir da última vogal tônica, como “coração / oração”.',
 'Rima toante':'Correspondência principalmente vocálica, sem identidade completa das consoantes.',
 'Rima idêntica':'Repetição da mesma palavra ou terminação idêntica; pode ser recurso expressivo.',
 'Pares previsíveis':'Combinações frequentes cadastradas no banco local. Não são erros; considere variar se desejar.',
 'Vocabulário':'Indicadores de variedade de palavras. Repetições podem ser intencionais, especialmente em refrões.',
 'Palavras / únicas':'Total de palavras e formas distintas normalizadas. Não equivale ao número de conceitos diferentes.',
 'Riqueza lexical':'Relação entre formas distintas e total de palavras. Textos longos e refrões podem reduzir esse índice sem perda de qualidade.',
 'Mais repetidas':'Palavras de conteúdo frequentes, desconsiderando parte das palavras funcionais.',
 'Figuras de linguagem':'Recursos expressivos. Os indícios são regras locais de texto; não constituem interpretação semântica definitiva. Toque em um resultado para ver os versos e a justificativa.',
 'Tema e emoção':'Hipóteses de tema e emoção baseadas em palavras completas e expressões cadastradas, com evidências por verso. A negação simples é considerada; ironia, metáforas e contexto complexo ainda podem escapar.',
 'Humor escolhido':'Humor informado pelo compositor, comparado com a aproximação obtida pelas palavras-chave.',
 'Sugestões':'Orientações opcionais para experimentar novas soluções. Nenhuma mudança é aplicada automaticamente.',
 'Versos · sílabas poéticas e rimas':'Cada linha exibe a estimativa silábica e a família de rima. Verde indica meta atingida, amarelo indica proximidade e vermelho indica diferença. Não é correção obrigatória.',
 'Editor inteligente':'Mostra contagens, numeração de versos e meta de estrofe. As opções são configuráveis e a separação automática só funciona quando ativada.',
 'Modelos':'Estruturas prontas para organizar uma composição; você pode adaptá-las livremente.',
 'Consultar':'Busca palavras, rimas e referências do banco local sem sair da escrita.',
 'Digitação por voz':'O LyricVoice usa o reconhecimento local do Android, quando o aparelho e o idioma são compatíveis. Revise a transcrição antes de finalizar.',
 'Metrônomo':'Pulso regular medido em BPM (batidas por minuto). Use para praticar o encaixe da voz no ritmo.',
 'Beat':'Base rítmica para acompanhar a composição. Escolha um padrão ou importe um áudio do aparelho.',
 'Harmonia':'Acordes organizados por tom e escala. Experimente progressões para orientar a melodia.',
 'Gravar voz':'Registra um take de áudio no aparelho, associado à composição. Não é o mesmo recurso que transforma fala em texto.',
 'Estúdio':'Metrônomo, beats, harmonia e gravação de voz. O áudio é armazenado localmente; use fones para evitar vazamento do beat no microfone.',
 'Meta de sílabas poéticas':'Defina um tamanho de verso para guiar a revisão. A meta não limita o que você pode escrever.',
 'Intenção (Essence)':'Descreva a mensagem ou sensação que deseja transmitir. A intenção ajuda a orientar a composição.',
 'Versões':'Guarda instantâneos do texto para comparar ou restaurar rascunhos. A restauração preserva uma cópia do texto atual quando possível.'
};
/* Estrutura musical: fonte única, sem modificar as letras armazenadas. */
const sectionTypes={
 intro:['Introdução','intro'],verso:['Verso','verse'],pre:['Pré-refrão','pre'],refrao:['Refrão','chorus'],ponte:['Ponte','bridge'],outro:['Encerramento','outro'],chamada:['Chamada','call'],resposta:['Resposta','response'],other:['Seção','other'],unmarked:['Sem seção','unmarked']
};
function classifySection(name){
 const n=norm(name).trim().replace(/\s*[-:·]?\s*\d+$/,'').trim().replace(/[\s_-]+/g,' ');
 if(/^(intro|introducao|introduction)$/.test(n))return 'intro';
 if(/^(verso|verse|estrofe)$/.test(n))return 'verso';
 if(/^(pre refrao|pre chorus|prerefrao)$/.test(n))return 'pre';
 if(/^(refrao|chorus|hook|estribilho)$/.test(n))return 'refrao';
 if(/^(ponte|bridge|interludio|interlude)$/.test(n))return 'ponte';
 if(/^(outro|encerramento|final|conclusao)$/.test(n))return 'outro';
 if(n==='chamada')return 'chamada';if(n==='resposta')return 'resposta';return 'other';
}
function parseSections(text){
 const sections=[],counts=Object.create(null);let offset=0,verse=0,block=0,part=null;
 function open(raw,name,type,start){
  const occurrence=counts[type]=(counts[type]||0)+1;
  const label=type==='other'?name: type==='unmarked'?sectionTypes[type][0]:sectionTypes[type][0]+(type==='verso'||type==='refrao'||type==='pre'||occurrence>1?' '+occurrence:'');
  part={id:sections.length,type,style:sectionTypes[type][1],label,original:name,marked:type!=='unmarked',start,bodyStart:Math.min(String(text).length,start+(raw==null?0:raw.length+1)),end:start,rows:[]};sections.push(part);
 }
 for(const raw of String(text).split('\n')){
  const start=offset,t=raw.trim();offset+=raw.length+1;
  if(/^\[.*\]$/.test(t)){if(part)part.end=start;open(raw,t.slice(1,-1).trim(),classifySection(t.slice(1,-1)),start);block++;continue}
  if(!t){block++;continue}
  if(!part)open(null,'','unmarked',start);
  part.rows.push({verse:++verse,sectionVerse:part.rows.length+1,block,text:t,start,end:start+raw.length});
 }
 if(part)part.end=String(text).length;
 return sections;
}
function nextSectionName(text,name){
 const type=classifySection(name);if(!['verso','refrao','pre'].includes(type))return name;
 const matching=parseSections(text).filter(s=>s.type===type);let max=matching.length;
 for(const s of matching){const m=s.original.match(/(\d+)$/);if(m)max=Math.max(max,+m[1])}
 return name+' '+(max+1);
}
function scopeOptions(text){return parseSections(text).filter(p=>p.rows.length)}
function scopedText(text,id){
 const p=scopeOptions(text).find(s=>String(s.id)===String(id));return p?{text:String(text).slice(p.start,p.end),offset:p.start,verseOffset:p.rows[0].verse-1,part:p}:{text:String(text),offset:0,verseOffset:0,part:null};
}
function remapFigures(groups,scope){
 if(!scope.part)return groups;
 return Object.fromEntries(Object.entries(groups).map(([k,list])=>[k,list.map(r=>({...r,verse:r.verse+scope.verseOffset,start:r.start+scope.offset,end:r.end+scope.offset,section:scope.part.label,why:r.why.replace(/(versos?\s+)(\d+(?:,\s*\d+)*)/gi,(_,prefix,n)=>prefix+n.replace(/\d+/g,x=>String(+x+scope.verseOffset)))}))]));
}
function rhymeLetter(n){let out='';for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out}
function rhymeRank(k,mode='strict'){return k==='idêntica'?4:k==='multissilábica'||k==='multissilabica'?3:k==='consoante'?2:k==='toante'&&mode==='flexible'?1:0}
function rhymeFamilies(endings,rhyme,mode='strict'){
 const groups=[],rows=[];
 for(const [i,word] of endings.entries()){
  if(!word){rows.push({group:null,letter:'—',kind:'',paired:false,word,peers:[]});continue}
  let best=0,found=-1,kind='';
  for(let j=0;j<groups.length;j++){let rank=Infinity,strongest=0,type='';for(const index of groups[j].unique.values()){const k=rhyme(word,endings[index]),weight=rhymeRank(k,mode);rank=Math.min(rank,weight);if(weight>strongest){strongest=weight;type=k}if(!rank)break}if(rank>0&&strongest>best){found=j;best=strongest;kind=type}}
  if(found<0){found=groups.length;groups.push({indices:[],unique:new Map()})}
  groups[found].indices.push(i);if(!groups[found].unique.has(word))groups[found].unique.set(word,i);rows.push({group:found,letter:rhymeLetter(found),kind,paired:false,word,peers:[]});
 }
 for(const {indices} of groups){const sample=indices.slice(0,6);for(const i of indices){const row=rows[i];row.paired=indices.length>1;row.peers=sample.filter(j=>j!==i).slice(0,5).map(j=>({word:endings[j],kind:rhyme(row.word,endings[j])}))}}
 return rows
}
function rhymeBlocks(part,lastWord,rhyme,mode='strict'){
 const blocks=[];let prev=null;
 for(const row of part.rows){if(row.block!==prev){blocks.push([]);prev=row.block}blocks[blocks.length-1].push(row)}
 return blocks.map(rows=>{const families=rhymeFamilies(rows.map(r=>lastWord(r.text)),rhyme,mode);return {scheme:families.map(x=>x.letter).join(' '),rows:rows.map((r,i)=>({...r,...families[i]}))}});
}
function rhymeExplanation(row){if(!row.word)return 'Sem palavra final analisável.';if(!row.paired)return 'Final: '+row.word+'. Sem par consoante neste bloco. Isso não é erro de composição.';return 'Final: '+row.word+'. '+row.peers.map(p=>p.word+' — '+(p.kind==='idêntica'?'palavra repetida':p.kind==='multissilábica'?'correspondência multissilábica estimada':p.kind==='consoante'?'rima consoante estimada':'rima toante estimada')).join('; ')+'. Critério por regras; a pronúncia real pode variar.'}
function sectionSummary(part,lastWord,rhyme,syllables,mode='strict'){
 const blocks=rhymeBlocks(part,lastWord,rhyme,mode),rows=blocks.flatMap(b=>b.rows),n=rows.map(r=>syllables(r.text));
 return {blocks,verses:rows.length,avg:n.length?n.reduce((a,b)=>a+b,0)/n.length:0,paired:rows.filter(r=>r.paired).length};
}
function renderSectionRows(text,lastWord,rhyme,syllables,metricColor){
 const parts=parseSections(text);return parts.filter(p=>p.rows.length||p.marked).map(p=>{
 const summary=sectionSummary(p,lastWord,rhyme,syllables),flex=sectionSummary(p,lastWord,rhyme,syllables,'flexible'),strictScheme=summary.blocks.map(b=>b.scheme).join(' / '),flexScheme=flex.blocks.map(b=>b.scheme).join(' / ');
 return '<section class="ll-section-card ll-section-'+p.style+'"><header><strong>'+esc(p.label)+'</strong><small>'+p.rows.length+' versos</small></header>'+(p.rows.length?'<div class="ll-section-scheme">Esquema por estrofe · consoantes: '+esc(strictScheme)+'</div>'+(flexScheme!==strictScheme?'<div class="ll-section-scheme">Flexível (inclui toantes): '+esc(flexScheme)+'</div>':'')+'<p class="meta">Toque na letra do esquema para conferir a relação sonora.</p><div class="ll-section-legend"><span>Nº</span><span>Síl.</span><span>Verso</span><span>Rima</span></div>'+summary.blocks.map(b=>b.rows.map(r=>{const n=syllables(r.text),c=metricColor(n,r.verse-1);return '<div class="ll-section-row"><span class="ll-verse-index">'+r.verse+'</span><b class="ll-syllables"'+(c?' style="background:'+c+';color:#000;border-color:'+c+'"':'')+'>'+n+'</b><span class="ll-verse-text">'+esc(r.text)+'</span><button type="button" class="ll-rhyme-letter'+(r.paired?' is-paired':'')+'" data-rhyme-info="'+esc(rhymeExplanation(r))+'" aria-label="'+esc('Rima '+r.letter+': '+r.word)+'">'+esc(r.letter)+'</button></div>'}).join('')).join('<div class="ll-stanza-gap"></div>'):'<p class="meta">Seção pronta para escrever.</p>')+'</section>';
 }).join('');
}
function structureCards(text){return parseSections(text).map(p=>'<button type="button" class="ll-section-chip ll-section-'+p.style+'" data-section-id="'+p.id+'"><strong>'+esc(p.label)+'</strong><small>'+p.rows.length+' versos</small></button>').join('')}
function collect(text){
 let offset=0,verse=0,block=0,section='',previous=null;const rows=[];
 for(const raw of String(text).split('\n')){
  const t=raw.trim(),start=offset;offset+=raw.length+1;
  if(!t){block++;previous=null;continue}
  if(/^\[.*\]$/.test(t)){section=t.slice(1,-1);block++;previous=null;continue}
  const row={verse:++verse,block,section,text:t,start,end:start+raw.length,previous:previous?previous.verse:null};rows.push(row);previous=row;
 }
 return rows;
}
function detect(text,pairs=[]){
 const rows=collect(text),groups=Object.fromEntries(Object.keys(labels).map(k=>[k,[]])),byText=new Map(),opposites=pairs.filter(p=>Array.isArray(p)&&p.length>=2).map(p=>[norm(p[0]),norm(p[1])]);
 const add=(k,r,why)=>groups[k].push({...r,why});
 for(let i=0;i<rows.length;i++){
  const r=rows[i],t=norm(r.text),w=exactWords(r.text),set=new Set(words(r.text));
  if(/\b(?:tal qual|feito|assim como|como)\s+[a-z]+/.test(t)&&! /^(?:como|feito)\b/.test(t)&&!/\b(?:sei|sabe|saber|veja|ver|explica|explicar|ensina|entender|aprendi|aprenda|mostra|mostrou|perguntou|pergunto|descobri)\s+como\b/.test(t)&&!/\bcomo\s+(?:fazer|usar|funciona|funcionar|chegar|resolver|instalar|abrir|configurar)\b/.test(t))add('comp',r,'Expressão de comparação possível; verifique se aproxima dois elementos.');
  const metaphor=t.match(/\b(e|sao|era|virou|vira|foi)\s+(um|uma|o|a|meu|minha|teu|tua)\s+([a-z]+)/);
  const abstract=/\b(dor|saudade|amor|odio|medo|esperanca|vida|tempo|silencio|palavra|voz|alma|sonho|coracao|memoria|solidao|tristeza|raiva|fe|pensamento|lembranca)\b/;
  const image=/^(tempestade|bussola|oceano|mar|fogo|chama|cinza|ponte|muralha|prisao|gaiola|corrente|labirinto|deserto|ferida|veneno|espinho|abrigo|porto|farol|abismo|montanha|caminho|guerra|escudo|espada|pedra|sombra|luz|peso|rocha|flor|cicatriz|furacao|turbilhao|rio|espelho|casa|naufragio|caravela|poesia|musica|melodia|ancora|asa)$/;
  if(metaphor&&image.test(metaphor[3])&&abstract.test(t.slice(0,metaphor.index))&&!/\b(?:nao|nunca|jamais)\s*$/.test(t.slice(0,metaphor.index)))add('met',r,'Associação entre uma ideia abstrata e uma imagem concreta: “'+metaphor[3]+'”. Possível sentido figurado.');
  const pair=opposites.find(p=>set.has(p[0])&&set.has(p[1]));if(pair)add('ant',r,'Par de opostos: '+pair.join(' / ')+'.');
  const prev=i?rows[i-1]:null;if(prev&&prev.block===r.block){const pw=exactWords(prev.text);let prefix=[];for(let j=0;j<Math.min(w.length,pw.length,5)&&w[j]===pw[j];j++)prefix.push(w[j]);if(prefix.length>=2||(prefix.length===1&&prefix[0].length>=4&&!['quando','entao','depois','sobre','aquele','aquela'].includes(prefix[0])))add('ana',r,'Repete o início do verso '+prev.verse+': “'+prefix.join(' ')+'”.');}
  const counts=new Map();for(const a of new Set(w))if(a.length>2&&/^[bcdfghjklmnpqrstvwxyz]/.test(a))counts.set(a[0],(counts.get(a[0])||0)+1);
  const initial=[...counts].find(([,v])=>v>=3);if(initial)add('ali',r,'Inicial consonantal “'+initial[0]+'” em '+initial[1]+' palavras; confirme a repetição pelo som, não apenas pela grafia.');
  const marker=t.match(/\b(?:mil(?:hoes|hao)?\s+(?:anos|seculos|vezes|vidas|lagrimas)|morrer de (?:saudade|rir|vergonha)|chorei um rio|choro um rio|mundo inteiro (?:desabou|caiu)|(?:esperei|esperando) (?:uma eternidade|seculos))\b/);if(marker)add('hip',r,'Expressão de exagero possível: “'+marker[0]+'”. Confira se a intenção é literal ou figurada.');
  const person=t.match(/\b(?:vento|mar|noite|silencio|tempo|lua|sol|cidade|chuva|rio|floresta|parede|estrada)\s+(?:me\s+|te\s+|nos\s+)?(?:sussurra|sussurrou|grita|gritou|conversa|conversou|chora|chorou|abraca|abracou|promete|prometeu|confessa|confessou|perdoa|perdoou|implora|implorou)\b/);if(person)add('per',r,'Ação humana associada a elemento não humano: “'+person[0]+'”.');
  if(prev&&prev.block===r.block){const pw=exactWords(prev.text),suffix=[];for(let j=1;j<=Math.min(w.length,pw.length,5)&&w[w.length-j]===pw[pw.length-j];j++)suffix.unshift(w[w.length-j]);if(suffix.length>=2&&w.join(' ')!==pw.join(' '))add('ep',r,'Final repetido em relação ao verso '+prev.verse+': “'+suffix.join(' ')+'”.')}
  const key=verseKey(r.text);if(key){if(!byText.has(key))byText.set(key,[]);byText.get(key).push(r)}
 }
 for(const list of byText.values())if(list.length>1)for(const r of list)add('rep',r,'Mesmo conteúdo nos versos '+list.map(x=>x.verse).join(', ')+'.');
 groups.rep.sort((a,b)=>a.verse-b.verse);
 return groups;
}

/* Léxico explícito PT-BR: sem prefixos arbitrários, sem inferência de sentimento do autor.
   Cada grupo contém expressões ou flexões de um conceito; repetições não acumulam peso. */
const thematicLexicon={
 'Superação e persistência':[
  'persistir|persistencia|persisto|persistente','superar|superei|superacao|superando','resistir|resistencia|resisti','recomecar|recomeco|recomecei','nao desisto|nao vou desistir|sem desistir','venci|vencer|vitoria|vitorias','lutar|lutei|lutando|luta','obstaculo|obstaculos|dificuldades','conquista|conquistei|conquistar'],
 'Amor e relacionamento':['amor|amores|amar|amei|amo|amada|amado','paixao|apaixonado|apaixonada','beijo|beijos|beijar|beijei','abraco|abracos|abracei','namoro|namorada|namorado|casal','carinho|carinhos','ciume|ciumes','te encontrar|te reencontrar','te quero|quero voce','coracao partido|termino do namoro|separacao','traicao|traido|traida'],
 'Dor, luto e perda':['luto|enlutado','velorio|enterro|sepultura','morte|morreu|falecimento','saudade|saudades','perda|perdas|perdi','dor|dores|sofrimento|sofri|sofrer','choro|chorei|chorando|lagrima|lagrimas','ferida|feridas|cicatriz|cicatrizes','ausencia|despedida|adeus','abandono|abandonado|abandonada'],
 'Fé e espiritualidade':['deus|jesus|cristo','oracao|oracoes|orar|orei','rezar|rezei|reza','fe|crenca|crer','igreja|templo|culto','bencao|bencaos|abencoado','milagre|milagres','espiritualidade|espiritual','perdao divino|graca divina','alma|almas'],
 'Rua, quebrada e periferia':['quebrada|periferia|periferias','favela|favelas|gueto','bairro|bairros|comunidade','beco|becos|viela|vielas','asfalto|calcada|rua|ruas','moradores|vizinhanca','suburbio|suburbios'],
 'Dinheiro e ostentação':['dinheiro|grana|cash','salario|renda|pagamento','lucro|lucros|riqueza|fortuna','luxo|luxuoso|ostentacao|ostentar','milionario|milionaria|bilionario','conta bancaria|saldo bancario','joias|diamantes|corrente de ouro','divida|dividas|boleto|boletos'],
 'Violência e conflito':['tiro|tiros|disparo|disparos','arma|armas|armado','guerra|guerras|conflito','crime|crimes|assalto|assaltos','policia|policial|policiais','violencia|violento','agressao|agressoes|agressor','ameaca|ameacas'],
 'Festa e celebração':['festa|festas|festanca','baile|bailes|balada','danca|dancar|dancando|dancei','pista de danca|pista lotada','paredao|paredoes','bebida|bebidas|cerveja','celebracao|celebrar|comemorar|comemoracao','rebola|rebolar|rebolando'],
 'Identidade e pertencimento':['raizes|minhas raizes','origem|origens|ancestralidade','heranca cultural|tradicao|tradicoes','identidade|pertencimento','meu povo|nossa gente','orgulho de ser|orgulho das raizes','nordeste|nordestino|nordestina|bahia','cultura|cultural'],
 'Crítica social':['governo|governante|politicos|politica','racismo|racista|racistas','preconceito|discriminacao','desigualdade|desigualdades','injustica|injusticas|opressao','pobreza|miséria|miseria|fome','corrupcao|corrupto','direitos humanos|direitos sociais','protesto|manifestacao|reivindicacao'],
 'Mar, navegação e travessia':['mar|mares|oceano|oceanos','caravela|caravelas|navio|navios|barco|barcos|embarcacao','navegar|navegando|naveguei|navegacao','remada|remadas|remo|remar','bussola|bussolas|ancora|ancoras','mar agitado|alto mar|mare|maresia','ondas|onda|naufragio|naufrago','porto|portos|farol|farois','marinheiro|tripulacao'],
 'Natureza e paisagem':['floresta|florestas|mata','arvore|arvores|folhagem','rio|rios|riacho|cachoeira','montanha|montanhas|serra','chuva|chuvisco|tempestade','vento|ventos|brisa','jardim|jardins|flores','animais|passaros|borboleta','natureza|ecossistema'],
 'Família e vínculos':['familia|familias|familiar','mae|mamae|pai|papai','filho|filha|filhos|filhas','irmao|irma|irmaos|irmas','avo|avó|avós|avos|vovo','lar|meu lar','criacao dos filhos|cuidar da familia'],
 'Memória e passagem do tempo':['lembranca|lembrancas|lembro|recordo|recordacao','infancia|adolescencia','passado|antigamente|outrora','fotografia|fotografias|fotos|foto','memoria|memorias','tempo perdido|anos atras|velhos tempos','envelhecer|envelhecimento'],
 'Vida cotidiana e trabalho':['trabalho|trabalhar|trabalhei|trampo','emprego|desemprego|empregado','onibus|metro|trem|transporte','mercado|supermercado|compras','cozinha|cozinhar|panela|panelas','cafe|almoco|jantar','relogio de ponto|turno|expediente','rotina|tarefas|faxina'],
 'Tecnologia e mundo digital':['computador|computadores|notebook','codigo|codigos|programacao|programar','internet|rede social|redes sociais','aplicativo|aplicativos|software','celular|smartphone','algoritmo|algoritmos|dados digitais','robot|robo|robos|inteligencia artificial','servidor|servidores|banco de dados'],
 'Arte, música e criação':['poesia|poema|poemas|poeta','musica|musicas|melodia|melodias','rima|rimas|rimando','composicao|compositor|compondo','palco|microfone|estudio','beat|beats|instrumental','cantar|cantando|cantei|canto','pintura|pintor|desenho'],
 'Liberdade e escolhas':['liberdade|livre|libertacao','escolha|escolhas|decisao|decisoes','independencia|autonomia','prisao|cela|cativeiro','correntes quebradas|romper correntes','direito de escolher|livre para escolher']
};
const emotionLexicon={
 'Tristeza':['triste|tristeza|entristecido','chorar|chorei|chorando|choro|lagrimas','desolado|desolada|desolacao','sofro|sofri|sofrimento','desanimado|desanimo','coracao partido|sem alegria'],
 'Saudade e nostalgia':['saudade|saudades|sinto falta','sinto sua falta|falta de voce','lembro|relembro|recordo|recordacao','queria voltar|voltar no tempo','velhos tempos|infancia','nostalgia|nostalgico'],
 'Alegria':['feliz|felicidade','alegre|alegria','sorriso|sorrisos|sorrio|sorri','risada|risadas|gargalhada','euforia|euforico|euforica','me divirto|diversao'],
 'Raiva':['raiva|raivoso','odio|odeio|odiar','furia|furioso|furiosa','revolta|revoltado|revoltada','irritado|irritada|irritacao','indignado|indignada|indignacao'],
 'Medo e insegurança':['medo|medos|assustado|assustada','receio|temor|temores','apavorado|apavorada|panico','inseguro|insegura|inseguranca','ameacado|ameacada','tenho medo|nao sei se consigo'],
 'Esperança e determinação':['esperanca|esperancas|esperancoso','acredito|acreditar|acreditei','determinado|determinacao','nao desisto|nao vou desistir|sem desistir','vou conseguir|vou vencer|vai dar certo','confio|confianca'],
 'Afeto e ternura':['te amo|eu amo voce|amo voce','carinho|ternura','abraco|abracos|abracei','afeto|afetivo','querido|querida','adoro voce|te adoro'],
 'Solidão':['solidao|solitario|solitaria','sozinho|sozinha','sem companhia|ninguem comigo','isolado|isolada|isolamento','me sinto sozinho|me sinto sozinha'],
 'Ansiedade e tensão':['ansiedade|ansioso|ansiosa','nervoso|nervosa|nervosismo','angustia|angustiado|angustiada','preocupado|preocupada|preocupacao','inquieto|inquieta|inquietacao','desespero|desesperado'],
 'Paz e alívio':['paz|tranquilidade|tranquilo|tranquila','sereno|serena|serenidade','alivio|aliviado|aliviada','descanso|descansado','calma|calmo','sossego'],
 'Arrependimento e culpa':['arrependimento|arrependido|arrependida','culpa|culpado|culpada','remorso|remorsos','me arrependo|me arrependi','peço perdao|peco perdao'],
 'Orgulho e confiança':['orgulho|orgulhoso|orgulhosa','confiante|confianca','autoconfianca|seguro de mim','sou capaz|eu consigo','tenho orgulho|me orgulho']
};
function semanticSignals(text,verseOffset=0,offset=0){
 const unique=new Map();
 for(const row of collect(text)){const key=verseKey(row.text);if(key&&!unique.has(key)){const source=identity(row.text),matches=[...source.matchAll(/[\p{L}]+/gu)],tokens=matches.map(m=>norm(m[0]));unique.set(key,{...row,verse:row.verse+verseOffset,start:row.start+offset,end:row.end+offset,tokens,matches,source})}}
 const rows=[...unique.values()];
 const negators=new Set(['nao','nunca','nem','sem','jamais']);
 function scan(lexicon){
  const found=[];
  for(const [name,groups] of Object.entries(lexicon)){
   const concepts=new Set(),signals=[],lines=new Set();let score=0;
   for(let gi=0;gi<groups.length;gi++){
    const aliases=groups[gi].split('|').map(x=>words(x)).sort((a,b)=>b.length-a.length);
    let best=null;
    for(const row of rows)for(const phrase of aliases){
     for(let j=0;j<=row.tokens.length-phrase.length;j++){
      if(!phrase.every((w,k)=>row.tokens[j+k]===w))continue;
      const before=[];for(let k=j-1;k>=Math.max(0,j-3);k--){const left=row.matches[k],right=row.matches[k+1];if(/[,.!?;:—–]/.test(row.source.slice(left.index+left[0].length,right.index))||['mas','porem','contudo','entretanto','todavia'].includes(row.tokens[k]))break;before.unshift(row.tokens[k])}
      const negated=before.some(w=>negators.has(w))&&!negators.has(phrase[0]);
      if(negated)continue;
      const weight=phrase.length>1?3:1;
      if(!best||weight>best.weight)best={row,term:phrase.join(' '),weight};
     }
    }
    if(best&&!signals.some(s=>s.term===best.term)){concepts.add(gi);score+=best.weight;lines.add(best.row.verse);signals.push({verse:best.row.verse,text:best.row.text,start:best.row.start,end:best.row.end,term:best.term})}
   }
   if(score)found.push({name,score,concepts:concepts.size,lineCount:lines.size,signals});
  }
  return found.sort((a,b)=>b.score-a.score||b.lineCount-a.lineCount||a.name.localeCompare(b.name,'pt-BR'));
 }
 const themes=scan(thematicLexicon),emotions=scan(emotionLexicon);
 const qualified=list=>list.filter(x=>x.concepts>=2||x.score>=3);
 const verdict=list=>{const eligible=qualified(list);if(!eligible.length)return {kind:'uncertain',items:[]};const top=eligible[0],near=eligible.filter(x=>x.score>=top.score*.75);return {kind:near.length>1?'mixed':top.concepts>=3&&top.lineCount>=2?'supported':'tentative',items:near.slice(0,3)}};
 return {themes,emotions,theme:verdict(themes),emotion:verdict(emotions),uniqueVerses:rows.length,totalVerses:collect(text).length};
}
function renderSemanticEvidence(result){
 function group(title,list,verdict){
  if(!list.length)return '<h3>'+title+'</h3><p class="meta">Nenhum indício específico encontrado no vocabulário local.</p>';
  return '<h3>'+title+'</h3>'+list.slice(0,6).map(x=>{
   const strong=verdict.items.some(y=>y.name===x.name);
   const rows=new Map();for(const a of x.signals){if(!rows.has(a.verse))rows.set(a.verse,{...a,terms:[]});rows.get(a.verse).terms.push(a.term)}
   return '<details class="ll-figure"><summary><span>'+esc(x.name)+'</span><small>'+x.concepts+' indício(s)</small></summary><p class="ll-explain">'+(strong?'Hipótese de leitura; confirme pelo contexto.':'Indícios isolados ou secundários; não estabelecem predominância.')+'</p><ol class="ll-evidence">'+[...rows.values()].map(a=>'<li><small>Verso '+a.verse+' · '+esc(a.terms.join(', '))+'</small><p>'+esc(a.text)+'</p><button type="button" class="g ll-jump" data-start="'+a.start+'" data-end="'+a.end+'">Ir ao verso</button></li>').join('')+'</ol></details>'
  }).join('');
 }
 return group('Temas e imagens',result.themes,result.theme)+group('Emoções sugeridas',result.emotions,result.emotion);
}
function semanticSummary(result,perspective){
 function desc(v,kind){const names=v.items.map(x=>esc(x.name.toLocaleLowerCase('pt-BR'))).join(' e ');if(v.kind==='uncertain')return kind==='tema'?'Não há indícios suficientes para apontar um tema dominante.':'A emoção predominante não pôde ser determinada.';if(v.kind==='mixed')return (kind==='tema'?'Há temas concorrentes: ':'Há emoções concorrentes: ')+'<b>'+names+'</b>. Não há predominância clara.';return (kind==='tema'?'A leitura sugere ':'Há indícios de ')+'<b>'+names+'</b>'+(v.kind==='tentative'?' (evidência limitada).':'.')}
 const evidence=[...result.theme.items,...result.emotion.items].flatMap(x=>x.signals);
 const examples=[...new Map(evidence.map(x=>[x.verse,x])).values()].slice(0,2);
 return '<p>'+desc(result.theme,'tema')+' '+desc(result.emotion,'emocao')+'</p><p class="meta">Perspectiva gramatical: '+esc(perspective)+'. '+result.uniqueVerses+' versos distintos de '+result.totalVerses+' analisados; repetições idênticas não multiplicam os indícios.</p>'+(examples.length?'<div class="meta">Trechos que sustentam a leitura:</div>'+examples.map(x=>'<p>Verso '+x.verse+': “'+esc(x.text)+'”</p>').join(''):'<p class="meta">O texto pode tratar de outro assunto, usar metáforas, ironia ou termos ausentes do banco. Não é possível concluir só pelas palavras.</p>')+'<p class="meta">Interpretação lexical local, não leitura semântica completa. Confira as evidências em Tema e emoção.</p>';
}

/* Revisão por evidências: métricas observáveis, sem nota artística nem duração obrigatória. */
function reviewComposition(text,{syllables,lastWord,rhyme,corrections,metricColor,goal='',verseOffset=0,offset=0,scopeType='',wordTokenizer=words}){
 const parts=parseSections(text),raw=parts.flatMap(p=>p.rows.map(r=>({...r,type:p.type,label:p.label})));
 const rows=raw.filter(r=>wordTokenizer(r.text).length>0).map(r=>({...r,verse:r.verse+verseOffset,start:r.start+offset,end:r.end+offset,n:syllables(r.text)}));
 const valid=new Map(rows.map(r=>[r.verse-verseOffset,r])),sections=[],findings=[],unique=new Map();
 const add=(title,body,evidence=[])=>findings.push({title,body,rows:evidence.slice(0,5)});
 for(const p of parts){
  const local=p.rows.map(r=>valid.get(r.verse)).filter(Boolean);if(!local.length)continue;
  const n=local.map(r=>r.n).sort((a,b)=>a-b),middle=n.length%2?n[(n.length-1)/2]:(n[n.length/2-1]+n[n.length/2])/2;
  const outliers=n.length>=4?local.filter(r=>Math.abs(r.n-middle)>=3):[];
  sections.push({label:p.label,type:p.type,rows:local,median:middle,outliers,avg:n.reduce((a,b)=>a+b,0)/n.length});
  if(goal){const misses=local.filter(r=>metricColor(r.n,goal,r.verse-1)!=='#2ecc71');if(misses.length)add('Meta métrica · '+p.label,'Compare estes versos com a meta escolhida. A pronúncia e o encaixe no beat podem mudar a contagem.',misses)}
  else if(outliers.length)add('Variação de métrica · '+p.label,'Estes versos diferem em pelo menos 3 sílabas da mediana da seção ('+middle+'). Pode ser uma variação intencional; experimente a interpretação em voz alta.',outliers);
  if(lastWord&&rhyme){
   const rb=rhymeBlocks(p,lastWord,rhyme),paired=rb.flatMap(b=>b.rows).filter(r=>r.paired);
   const enough=local.length>=4;
   if(enough&&paired.length===0&&p.type==='refrao')add('Rimas do refrão · '+p.label,'Nenhuma família compartilhada foi encontrada nas estrofes desta seção. Se quiser um hook mais sonoro, experimente finais próximos; refrões sem rima também são válidos.',local.slice(-3));
   const weak=rhymeBlocks(p,lastWord,rhyme,'flexible').flatMap(b=>b.rows).filter(r=>r.peers.some(p=>p.kind==='toante')).map(r=>valid.get(r.verse)).filter(Boolean);
   if(weak.length>=2)add('Correspondências vocálicas · '+p.label,'Os versos indicados têm pares classificados como rimas toantes. Compare a pronúncia real; se quiser uma ligação mais forte, experimente uma rima consoante.',weak);
  }
  for(const r of local){const key=verseKey(r.text);if(!unique.has(key))unique.set(key,r)}
 }
 const sameEnd=new Map();for(const r of unique.values()){if(r.type==='refrao')continue;const k=identity(lastWord(r.text));if(k){if(!sameEnd.has(k))sameEnd.set(k,[]);sameEnd.get(k).push(r)}}
 for(const [word,list] of [...sameEnd].filter(([,v])=>v.length>=3).slice(0,3))add('Final recorrente: '+word,'A mesma palavra termina '+list.length+' versos distintos fora de refrões marcados. Não é um erro; revise se a repetição produz o efeito desejado.',list);
 const repeated=new Map();for(const r of rows){const k=verseKey(r.text);if(!repeated.has(k))repeated.set(k,[]);repeated.get(k).push(r)}
 const repeats=[...repeated.values()].filter(x=>x.length>=2).sort((a,b)=>b.length-a.length);
 const chorus=sections.filter(p=>p.type==='refrao');
 if(chorus.length>=2){const first=chorus[0],key=p=>p.rows.map(r=>verseKey(r.text)).join('\n');const diff=chorus.slice(1).filter(p=>key(p)!==key(first));add(diff.length?'Variações entre refrões':'Refrão recorrente',diff.length?'Há '+diff.length+' ocorrência(s) com texto diferente do primeiro refrão. Compare se as mudanças são propositais.':'Os refrões marcados têm o mesmo texto normalizado. A repetição pode reforçar a identidade musical.',[first.rows[0],...(diff.length?diff:chorus.slice(1)).map(p=>p.rows[0])])}
 else if(!chorus.length&&repeats.length){const repeatedLines=repeats[0];add('Linha recorrente','O texto reaparece em '+repeatedLines.length+' posições. Uma linha repetida não basta para confirmar um refrão.',repeatedLines)}
 const reviewRows=[];for(const r of rows){const hits=corrections(r.text);if(hits.length)reviewRows.push({...r,note:hits.map(x=>x[0]+' → '+x[1]).join('; ')})}
 if(reviewRows.length)add('Ortografia: candidatos à revisão','Compare com a intenção artística. O banco é limitado e algumas formas são válidas em outros contextos.',reviewRows);
 const contextHits=contextualGrammar(text).map(x=>({...x,verse:x.verse+verseOffset,start:x.start+offset,end:x.end+offset}));
 const contextRows=rows.filter(r=>contextHits.some(x=>x.verse===r.verse)).map(r=>({...r,note:contextHits.filter(x=>x.verse===r.verse).map(x=>x.term+' → '+x.proposal+' · '+x.why).join('; ')}));
 if(contextRows.length)add('Gramática contextual · sugestões','Possibilidades de revisão baseadas em construções específicas. Nenhuma substituição é aplicada automaticamente.',contextRows);
 const semanticSections=sections.filter(p=>p.rows.length>=2).map(p=>{const q=semanticSignals(p.rows.map(r=>r.text).join('\n'));return {label:p.label,theme:q.theme.items.map(x=>x.name),emotion:q.emotion.items.map(x=>x.name)}});
 const lexRows=[...unique.values()],tokens=wordTokenizer(lexRows.map(r=>r.text).join(' ')),vocabulary={total:tokens.length,unique:new Set(tokens.map(identity)).size};
 return {sections,findings,semanticSections,vocabulary,reviewRows,contextRows,contextHits,rows,uniqueVerses:unique.size,repeatedVerses:rows.length-unique.size,scopeType,hasGoal:!!goal,hasRhyme:rhyme!=null};
}
function renderReview(review){
 const rowLink=r=>'<li><small>Verso '+r.verse+' · '+r.n+' síl. estimadas</small><p>'+esc(r.text)+'</p>'+(r.note?'<small>'+esc(r.note)+'</small>':'')+'<button type="button" class="g ll-jump" data-start="'+r.start+'" data-end="'+r.end+'">Ir ao verso</button></li>';
 return '<div class="card"><div class="h">Revisão contextual</div><p class="meta">Observações verificáveis, não regras obrigatórias de composição.</p>'+
 (review.findings.length?review.findings.map(f=>'<details class="ll-figure"><summary><span>'+esc(f.title)+'</span></summary><p class="ll-explain">'+esc(f.body)+'</p><ol class="ll-evidence">'+f.rows.map(rowLink).join('')+'</ol></details>').join(''):'<p class="meta">Nenhuma observação específica pelas regras disponíveis. Isso não comprova que a composição esteja livre de problemas.</p>')+
 (review.semanticSections.length>1?'<details class="ll-figure"><summary>Variação temática por seção</summary><p class="ll-explain">Compara indícios lexicais, não deduz a história ou intenção.</p><ol class="ll-evidence">'+review.semanticSections.map(p=>'<li><strong>'+esc(p.label)+'</strong><p>'+esc(p.theme.join(' / ')||'Tema indeterminado')+'</p><small>'+esc(p.emotion.join(' / ')||'Emoção indeterminada')+'</small></li>').join('')+'</ol></details>':'')+'</div>';
}
function stanzaEdit(text,pos){
 const b=text.slice(0,pos),a=text.slice(pos),left=(b.match(/\n*$/)||[''])[0].length,right=(a.match(/^\n*/)||[''])[0].length;
 const insert='\n'.repeat(Math.max(0,2-left-right));return {text:b+insert+a,pos:pos+insert.length};
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function helpText(label){return help[label]||Object.entries(help).find(([k])=>label.startsWith(k))?.[1]||null}
function renderFigures(groups){
 return '<div class="card ll-figures"><div class="h">Figuras de linguagem</div><p class="meta">Indícios automáticos, não diagnósticos. Abra um item para conferir os versos.</p>'+Object.entries(labels).map(([key,[name,desc]])=>{
 const rows=groups[key];return '<details class="ll-figure"><summary><span>'+esc(name)+'</span><b>'+rows.length+'</b></summary><p class="ll-explain">'+esc(desc)+'</p>'+(rows.length?'<ol class="ll-evidence">'+rows.map(r=>'<li><small>Verso '+r.verse+(r.section?' · '+esc(r.section):'')+'</small><p>'+esc(r.text)+'</p><small>'+esc(r.why)+'</small><button type="button" class="g ll-jump" data-start="'+r.start+'" data-end="'+r.end+'">Ir ao verso</button></li>').join('')+'</ol>':'<p class="meta">Nenhum indício encontrado pela regra local.</p>')+'</details>'
 }).join('')+'</div>';
}
function helpPosition(anchor,w,h,vw,vh){const margin=10,gap=7,maxX=Math.max(margin,vw-w-margin),x=Math.min(maxX,Math.max(margin,anchor.right-w));let y=anchor.bottom+gap;if(y+h>vh-margin)y=anchor.top-h-gap;return {x,y:Math.max(margin,Math.min(y,Math.max(margin,vh-h-margin)))}}
function metricRow(label,value){const long=String(value).length>26||['Mais repetidas','Pares previsíveis','Esquema predominante'].includes(label);return '<div class="ln ll-metric'+(long?' ll-metric-stack':'')+'"><span class="t">'+label+'</span><b class="ll-metric-value">'+esc(value)+'</b></div>'}
root.LyricRefine={collect,detect,contextualGrammar,verseKey,stanzaEdit,renderFigures,helpText,helpPosition,metricRow,parseSections,classifySection,nextSectionName,scopeOptions,scopedText,remapFigures,rhymeBlocks,rhymeFamilies,rhymeRank,rhymeExplanation,sectionSummary,renderSectionRows,structureCards,semanticSignals,semanticSummary,renderSemanticEvidence,reviewComposition,renderReview};
if(typeof module!=='undefined')module.exports=root.LyricRefine;
if(typeof document==='undefined')return;
let activeHelp=null,helpAnchor=null;
function closeHelp(){if(activeHelp){const d=activeHelp;activeHelp=null;helpAnchor=null;if(d.open)d.close();d.remove()}}

function openHelp(anchor,label,description){
 if(helpAnchor===anchor&&activeHelp?.open){closeHelp();return}closeHelp();
 const d=document.createElement('dialog');d.className='ll-help-dialog';d.setAttribute('aria-label',label);const h=document.createElement('strong'),p=document.createElement('p'),ok=document.createElement('button');h.textContent=label;p.textContent=description;ok.type='button';ok.className='ll-help-close';ok.textContent='×';ok.setAttribute('aria-label','Fechar explicação');ok.onclick=closeHelp;d.append(h,ok,p);document.body.append(d);activeHelp=d;helpAnchor=anchor;
 d.addEventListener('close',()=>{if(activeHelp===d){activeHelp=null;helpAnchor=null}d.remove()},{once:true});d.show();const r=anchor.getBoundingClientRect(),pos=helpPosition(r,d.offsetWidth,d.offsetHeight,window.innerWidth,window.innerHeight);d.style.left=pos.x+'px';d.style.top=pos.y+'px';
}
document.addEventListener('pointerdown',e=>{if(activeHelp&&!activeHelp.contains(e.target)&&!helpAnchor?.contains(e.target))closeHelp()},{capture:true});
document.addEventListener('keydown',e=>{if(activeHelp&&e.key==='Escape'){e.preventDefault();closeHelp()}});
window.addEventListener('resize',closeHelp);
document.addEventListener('scroll',e=>{if(activeHelp&&!activeHelp.contains(e.target))closeHelp()},{capture:true,passive:true});
function helpButton(label,description){
 const b=document.createElement('button');b.type='button';b.className='ll-help';const mark=document.createElement('span');mark.textContent='?';mark.setAttribute('aria-hidden','true');b.append(mark);b.setAttribute('aria-label','Entenda: '+label);b.onclick=e=>{e.preventDefault();e.stopPropagation();openHelp(b,label,description)};return b;
}
function groupHelp(node,label,description){
 node.dataset.llHelp='1';const wrap=document.createElement('span');wrap.className='ll-tool-help';if(node.id==='llvoice-toggle')wrap.classList.add('ll-voice-help');node.before(wrap);wrap.append(node,helpButton(label,description));
}
function attachHelp(scope){
 for(const node of scope.querySelectorAll('.h,h2,.ln .t,.ll-editor-tools button:not(.ll-help)')){
  if(node.dataset.llHelp||node.classList.contains('ll-help'))continue;
  const label=node.textContent.trim(),description=helpText(label);if(!description)continue;
  if(node.tagName==='BUTTON')groupHelp(node,label,description);else{node.dataset.llHelp='1';node.append(helpButton(label,description))}
 }
}
let analyzedText='';
root.lyricRefineAnalysis=()=>{const out=document.getElementById('ap'),t=document.getElementById('tx');if(!out||!t)return;analyzedText=t.value;attachHelp(out);for(const b of out.querySelectorAll('.ll-jump'))b.onclick=()=>{if(t.value!==analyzedText){toast('A letra mudou. Analise novamente.');return}sw('w');t.focus();t.setSelectionRange(+b.dataset.start,+b.dataset.end);t.scrollIntoView({block:'center',behavior:'smooth'})}};
root.lyricRefineStanza=()=>{const t=document.getElementById('tx');if(!t||t.readOnly)return;const result=stanzaEdit(t.value,t.selectionEnd);t.value=result.text;t.focus();t.setSelectionRange(result.pos,result.pos);save();root.lyricCompositionRefresh?.()};
const style=document.createElement('style');style.textContent=String.raw`
#v{overflow-wrap:normal;word-break:normal}button:focus-visible,.chip:focus-visible,summary:focus-visible{outline:2px solid var(--bar);outline-offset:3px}
#bar button,#ft button,#nv button{min-height:44px}#bar b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#p-w .ll-sections{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}#p-w .ll-sections button{margin:0;padding:7px 10px;min-height:40px;box-shadow:none;font:600 .82em var(--fb);text-transform:none;letter-spacing:0}
.ll-editor-tools{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px!important;align-items:stretch;margin:10px 0}
.ll-tool-help{position:relative;display:flex;min-width:0;width:100%;align-items:stretch}
.ll-editor-tools .ll-tool-help>button:not(.ll-help){width:100%;min-width:0;min-height:42px;margin:0;padding:7px 25px 7px 6px;background:transparent;color:var(--fg);border:1px solid var(--ln);border-radius:var(--r);font:600 clamp(11px,3.3vw,14px) var(--fb);letter-spacing:0;text-transform:none;box-shadow:none;white-space:normal;overflow-wrap:normal;word-break:normal;line-height:1.2}
.ll-help{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 32px!important;width:32px!important;height:32px!important;min-width:32px!important;min-height:32px!important;max-width:32px!important;padding:0!important;margin:0!important;vertical-align:middle;border:0!important;background:transparent!important;color:var(--bar)!important;box-shadow:none!important;text-transform:none;letter-spacing:0!important}
.ll-help span{display:grid;place-items:center;border:1px solid currentColor;border-radius:50%;width:16px;height:16px;font:700 10px/1 var(--fb);opacity:.9}
.ll-tool-help>.ll-help{position:absolute;right:0;top:0;z-index:1}.ll-voice-help{display:block;margin:0 0 8px}.ll-voice-help>#llvoice-toggle{width:100%;margin:0;padding-right:34px}
.ll-help-dialog{position:fixed;inset:auto;margin:0;box-sizing:border-box;width:min(290px,calc(100vw - 20px));max-width:calc(100vw - 20px);max-height:min(44vh,235px);overflow:auto;background:var(--cd);background:color-mix(in srgb,var(--cd) 92%,transparent);backdrop-filter:blur(10px);color:var(--fg);border:1px solid var(--ln);border-radius:10px;padding:12px 14px;box-shadow:0 6px 22px #0005;z-index:10000;font:400 13px/1.5 var(--fb)}
.ll-help-dialog strong{display:block;padding-right:26px;font-size:13px}.ll-help-dialog p{margin:5px 0 0;font-size:13px;line-height:1.5}.ll-help-dialog .ll-help-close{position:absolute;right:3px;top:2px;width:30px;height:30px;min-height:30px;padding:0;background:transparent;border:0;box-shadow:none;color:var(--fg);font:500 20px/1 var(--fb)}
.ll-figure{padding:0!important;margin:6px 0!important;border:1px solid var(--ln)!important;background:var(--bg)!important}.ll-figure summary{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px;min-height:44px;font-size:.9em;cursor:pointer}.ll-figure summary::after{content:'⌄';color:var(--bar)}.ll-figure[open] summary::after{content:'⌃'}.ll-figure summary b{margin-left:auto;color:var(--bar)}.ll-explain{padding:0 12px;font-size:.9em;line-height:1.55;color:var(--mu)}
.ll-evidence{list-style:none;padding:0 12px;margin:0 0 12px}.ll-evidence li{border-top:1px solid var(--ln);padding:12px 0}.ll-evidence li p{white-space:pre-wrap;margin:6px 0;line-height:1.5}.ll-evidence small{display:block;color:var(--mu)}.ll-evidence button{margin-top:8px;min-height:40px;box-shadow:none;font:600 .85em var(--fb);text-transform:none;letter-spacing:0}
#p-a>.row>button{min-height:44px;flex:1 1 auto}#p-a .ln .t{white-space:normal;overflow:visible}.llvoice-btn{min-height:44px!important}.llstats{grid-template-columns:repeat(4,minmax(0,1fr))}.llstats small{overflow-wrap:normal;word-break:normal}
@media(max-width:400px){#v{padding-left:12px;padding-right:12px}#p-w .ll-editor-tools{gap:4px!important}#p-w .ll-sections button{padding:7px 8px}.llstats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:340px){.ll-editor-tools{grid-template-columns:repeat(2,minmax(0,1fr))}}

/* Hotfix: regras de análise locais, sem alterar a geometria das outras telas. */
#p-a .ll-metric{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px;padding:10px 0}
#p-a .ll-metric>.t{flex:0 1 auto;min-width:min(100%,9ch);max-width:100%;white-space:normal;word-break:normal;overflow-wrap:normal;overflow:visible;text-overflow:clip}
#p-a .ll-metric>.ll-metric-value{flex:0 1 auto;max-width:100%;min-width:0;text-align:right;white-space:normal;word-break:normal;overflow-wrap:normal;background:none;color:var(--fg);border:0;padding:0;font-weight:600}
#p-a .ll-metric-stack>.t,#p-a .ll-metric-stack>.ll-metric-value{flex:0 0 100%;width:100%;text-align:left}
#p-a .ll-metric-stack>.ll-metric-value{line-height:1.55;padding-top:3px;font-weight:500}
#p-a .ln .t .ll-help{vertical-align:middle}
#v .ln:not(.ll-metric)>.t{min-width:0;white-space:normal;overflow:visible;text-overflow:clip;word-break:normal;overflow-wrap:break-word}
#v .ln:not(.ll-metric)>b,#v .ln>.k{flex-shrink:0}
html,body{width:100%;max-width:100%;overflow-x:hidden}
#bar,#nv,#ft{width:100%;max-width:100%;box-sizing:border-box}
#v{width:100%;max-width:640px;min-width:0;margin:0 auto;overflow-wrap:break-word}
#diaroPanel.embedded{display:block;width:100%;max-width:100%;min-width:0;overflow-x:clip}
#diaroPanel.embedded[hidden]{display:none}
#diaroPanel .de{display:flex;align-items:flex-start;min-width:0;width:100%}
#diaroPanel .de>.dd{flex:0 0 64px;width:64px;min-width:64px}
#diaroPanel .de>.dt{display:block;flex:1 1 0;min-width:0;max-width:100%;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal}
#diaroPanel .de>.dt>strong{display:block;margin-bottom:4px}
#p-a .ll-metric>.t,#p-a .ll-metric>.ll-metric-value{overflow-wrap:break-word;word-break:normal}

/* Componentes locais de estrutura, sem alterar o viewport ou os modais. */
.ll-section-verse{--ll-section:#4fb0d8}.ll-section-chorus{--ll-section:#c2a2fa}.ll-section-pre{--ll-section:#f3bd65}.ll-section-intro{--ll-section:#6ccab2}.ll-section-bridge{--ll-section:#e5a4bc}.ll-section-outro{--ll-section:#aab6c7}.ll-section-call,.ll-section-response{--ll-section:#b6c86d}.ll-section-other,.ll-section-unmarked{--ll-section:var(--mu)}
#p-w .ll-structure-map{margin:8px 0 10px;padding:8px 0;background:transparent;border:0}
#p-w .ll-structure-map summary{font:600 12px/1.4 var(--fb);letter-spacing:0;text-transform:none;color:var(--mu)}
.ll-section-map-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px}
#p-w .ll-section-chip{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;width:100%;min-height:44px;border:1px solid var(--ln);border-left:3px solid var(--ll-section);background:var(--cd);color:var(--fg);padding:8px;text-transform:none;letter-spacing:0;text-align:left;font:inherit;white-space:normal;overflow-wrap:break-word}
.ll-section-chip strong{font-size:13px}.ll-section-chip small{font-size:11px;color:var(--mu)}
#an .ll-section-card{border:1px solid var(--ln);border-left:3px solid var(--ll-section);border-radius:6px;margin:8px 0;padding:10px;min-width:0}
.ll-section-card header{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;justify-content:space-between}
.ll-section-card header strong{font-size:14px;color:var(--fg);overflow-wrap:break-word}.ll-section-card header small,.ll-section-scheme{font-size:11px;color:var(--mu)}
.ll-section-scheme{margin:4px 0 8px;overflow-wrap:anywhere}
.ll-section-row,.ll-section-legend{display:grid;grid-template-columns:24px 30px minmax(0,1fr) 30px;gap:5px;align-items:center}
.ll-section-legend{font-size:10px;color:var(--mu);text-align:center;padding:4px 0}.ll-section-legend span:nth-child(3){text-align:left}
.ll-section-row{padding:9px 0;border-bottom:1px solid var(--ln);font-size:14px}
.ll-verse-index{font-size:11px;color:var(--mu);text-align:center}.ll-syllables{font-size:13px;color:var(--bar);border:1px solid var(--bar);border-radius:4px;text-align:center;padding:3px 0}
.ll-verse-text{min-width:0;white-space:pre-wrap;word-break:normal;overflow-wrap:break-word}
.ll-rhyme-letter{margin:0;min-width:0;min-height:36px;box-shadow:none;background:transparent;font:600 12px var(--fb);text-align:center;color:var(--mu);border-radius:4px;padding:4px 0;border:1px solid var(--ln)}.ll-rhyme-letter.is-paired{background:var(--ll-section);color:#10232b;border-color:transparent}
.ll-stanza-gap{height:8px;border-bottom:1px dashed var(--ln)}
#p-a .ll-scope{display:flex;flex-direction:column;gap:6px;margin:8px 0 12px}#p-a .ll-scope select{width:100%;max-width:100%;min-width:0;font-size:14px}
#p-a .ll-scope label{font-size:12px;color:var(--mu)}
#llnumbers .ll-gutter-section{border-left:3px solid var(--ll-section);color:var(--ll-section);text-align:center;font-weight:700}
#llnumbers .ll-gutter-verse{border-left:2px solid var(--ll-section)}
@media(max-width:360px){#an{padding:8px}#an .ll-section-card{padding:7px}.ll-section-row,.ll-section-legend{grid-template-columns:20px 26px minmax(0,1fr) 25px;gap:4px}}
`;document.head.append(style);
root.lyricStructureRefresh=()=>{
 const t=document.getElementById('tx'),map=document.getElementById('llStructureMap');if(!t||!map)return;
 const key=t.value;if(map._llLastText!==key){map._llLastText=key;const grid=map.querySelector('.ll-section-map-grid');grid.innerHTML=structureCards(key)||'<small class="meta">Adicione uma seção para organizar a letra.</small>';grid.onclick=e=>{const b=e.target.closest('button[data-section-id]');if(!b||t.readOnly)return;const p=parseSections(t.value).find(s=>String(s.id)===b.dataset.sectionId);if(!p)return;t.focus();t.setSelectionRange(p.marked?p.start:p.bodyStart,Math.min(t.value.length,p.marked?p.bodyStart:p.bodyStart));t.scrollIntoView({block:'center',behavior:'smooth'})};}
 const sel=document.getElementById('llAnalysisScope');if(sel){const prev=sel.value;const opts='<option value="all">Música completa</option>'+scopeOptions(key).map(p=>'<option value="'+p.id+'">'+esc(p.label)+' · '+p.rows.length+' versos</option>').join('');if(sel.dataset.options!==opts){sel.innerHTML=opts;sel.dataset.options=opts;if([...sel.options].some(o=>o.value===prev))sel.value=prev;else sel.value='all'}}
};
function decorate(){root.lyricStructureRefresh();const v=document.getElementById('v');if(v)attachHelp(v);const b=document.getElementById('llvoice-toggle');if(b&&!b.dataset.llHelp){groupHelp(b,'Digitação por voz',help['Digitação por voz'])}}
const oldStudio=stDraw;stDraw=function(){oldStudio();const st=document.getElementById('st');if(st)attachHelp(st)};
const oldDraw=draw;draw=function(){closeHelp();oldDraw();decorate()};decorate();
})(typeof window!=='undefined'?window:globalThis);
