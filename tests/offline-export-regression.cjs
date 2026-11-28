const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root='app/src/main/assets',html=fs.readFileSync(root+'/index.html','utf8');
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m=>m[1]);
assert.ok(scripts.length>=14);for(const src of scripts){assert.match(src,/^[\w-]+\.js$/);assert.ok(fs.existsSync(path.join(root,src)),src)}
assert.ok(html.includes("frame-src 'none'"));assert.ok(html.includes("connect-src 'self'"));
const java=fs.readFileSync('app/src/main/java/com/lyriclab/efg/MainActivity.java','utf8');
assert.ok(java.includes('OfflinePolicy.asset('));assert.ok(java.includes('request.isForMainFrame() && request.hasGesture()'));assert.ok(java.includes('ExportPolicy.accepts(mime,filename)'));
assert.ok(fs.readFileSync(root+'/studio.js','utf8').includes("'LyricLab-protegido.llenc'"));assert.ok(fs.readFileSync(root+'/evolution.js','utf8').includes("['Markdown','md']"));
console.log('OK: scripts locais, ponte de exportação e política offline.');
