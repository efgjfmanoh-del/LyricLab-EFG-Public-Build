const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8'),workshop=fs.readFileSync('app/src/main/assets/workshop.js','utf8');
test('startup hides intermediate layout and has fail-open paths',()=>{assert.match(html,/class="ll-booting"/);assert.match(html,/ll-booting body\{visibility:hidden\}/);assert.match(html,/addEventListener\('load'/);assert.match(html,/choice\.js"><\/script><script src="motion-bind\.js"><\/script><script>requestAnimationFrame/)});
test('welcome is opt-in and news remains accessible',()=>{assert.doesNotMatch(workshop,/setTimeout\(startup,650\)/);assert.match(workshop,/Novidades',\(\)=>welcome\(true\)/)});
