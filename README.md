# LyricLab | EFG — Beat Lab
Prévia pública independente. Servir via HTTP local ou hospedagem estática; file:// pode impedir Web Worker. Importa áudio local, estima BPM e tonalidade via DSP, ajuste manual, grade, edição por compasso, loop e exportação JSON. Nada é enviado a servidor. Analisa primeiros 180 s; formatos dependem do decoder. 4/4 sugerido, não detectado. Scores heurísticos não são probabilidades. Prévia web com persistência local de áudio e letra por projeto; sem APK ou assinatura. Não contém código privado, chaves ou credenciais. Execute `node --test tests/*.test.cjs`.

Forma de onda, ajustes de BPM, marcação manual do início e seções. O JSON não inclui o áudio. A precisão de beats reais e a interface móvel não estão homologadas.

## APK Android
Workflow `public-apk.yml` compila candidato assinado com fonte privada temporária. Consulte `CONTEXTO_E_MEMORIA/PUBLIC_APK.md` para pré-requisitos, proteção e gate. Não confundir preview HTML com APK.
