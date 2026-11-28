#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$RUNNER_TEMP/update-range-test"
javac -d "$RUNNER_TEMP/update-range-test" app/src/main/java/com/lyriclab/efg/UpdateRange.java tests/UpdateRangeTest.java
java -cp "$RUNNER_TEMP/update-range-test" com.lyriclab.efg.UpdateRangeTest
mkdir -p "$RUNNER_TEMP/offline-test"
javac -d "$RUNNER_TEMP/offline-test" app/src/main/java/com/lyriclab/efg/OfflinePolicy.java app/src/main/java/com/lyriclab/efg/ExportPolicy.java tests/OfflineExportTest.java
java -cp "$RUNNER_TEMP/offline-test" com.lyriclab.efg.OfflineExportTest
node tests/offline-export-regression.cjs
node --test tests/verse-profile-regression.cjs tests/beat-lab-regression.cjs tests/beat-ruler.test.cjs tests/beat-handoff.test.cjs
for f in app/src/main/assets/beat-*.js; do node --check "$f" || exit 1; done
node tests/motion-regression.cjs
node --test tests/startup-regression.cjs
node tests/knowledge-regression.cjs
node tests/voice-regression.cjs
node tests/refinement-regression.cjs
node tests/calendar-help-regression.cjs
node tests/layout-regression.cjs
node tests/settings-modal-regression.cjs
node tests/structure-regression.cjs
node tests/semantic-regression.cjs
node tests/analysis-review-regression.cjs
node --test tests/foundation-regression.cjs
node --test tests/lexicon-regression.cjs
node --test tests/workshop-regression.cjs
npm install --no-save --no-package-lock jsdom@26.1.0 docx@9.5.1
node --test tests/choice-regression.cjs tests/importers.test.cjs tests/compact-regression.cjs tests/pro-regression.cjs tests/studio-regression.cjs tests/evolution-regression.cjs
python3 scripts/bundle-own-pt.py
gradle assembleDebug --no-daemon
python3 - <<'PY'
import pathlib, zipfile, json
root=pathlib.Path('app/src/main/assets')
apk=pathlib.Path('app/build/outputs/apk/debug/app-debug.apk')
with zipfile.ZipFile(apk) as z:
    names=set(z.namelist())
    for f in root.glob('*.js'):
        assert 'assets/'+f.name in names, f'Asset ausente: {f.name}'
    for name in ['index.html','own-pt.json','OWN-PT-LICENSE.txt']:
        assert 'assets/'+name in names, f'Asset ausente: {name}'
    data=json.loads(z.read('assets/own-pt.json'))
    assert len(data['words'])>10000 and len(data['senses'])>10000
print('OK: interface, módulos e base lexical empacotados no APK.')
PY
