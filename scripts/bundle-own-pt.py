"""Bundle Portuguese Wordnet for local-only use. Original license retained."""
import json, pathlib, tarfile, urllib.request, xml.etree.ElementTree as ET
from collections import defaultdict
url="https://github.com/own-pt/openWordnet-PT/releases/download/v1.0.0/own-pt.tar.gz"
target=pathlib.Path("app/src/main/assets")
temp=pathlib.Path("own-pt-release.tar.gz")
urllib.request.urlretrieve(url,temp)
def tag(e): return e.tag.rsplit("}",1)[-1]
with tarfile.open(temp,"r:gz") as archive:
    xml=[m for m in archive.getmembers() if m.isfile() and m.name.lower().endswith(".xml") and m.size<100_000_000]
    licenses=[m for m in archive.getmembers() if m.isfile() and pathlib.PurePosixPath(m.name).name.lower().startswith("license")]
    assert xml and licenses,"Missing LMF or license"
    tree=ET.parse(archive.extractfile(max(xml,key=lambda m:m.size)))
    (target/"OWN-PT-LICENSE.txt").write_bytes(archive.extractfile(licenses[0]).read())
    lexicons=[e for e in tree.getroot().iter() if tag(e)=="Lexicon" and e.attrib.get("language","").lower().startswith("pt")]
    assert lexicons,"Missing Portuguese lexicon"
    words=defaultdict(set); senses=[]; definitions=0
    for lexicon in lexicons:
        synsets={e.attrib["id"]:e for e in lexicon if tag(e)=="Synset"}
        links=defaultdict(set)
        for entry in lexicon:
            if tag(entry)!="LexicalEntry":continue
            lemma=next((e for e in entry if tag(e)=="Lemma"),None)
            if lemma is None:continue
            word=lemma.attrib.get("writtenForm","").replace("_"," ").strip()
            if not word or len(word)>200:continue
            for s in entry:
                if tag(s)=="Sense" and s.attrib.get("synset") in synsets:links[s.attrib["synset"]].add(word)
        for key,items in links.items():
            synset=synsets[key]
            ds=[("".join(e.itertext())).strip() for e in synset if tag(e)=="Definition" and e.attrib.get("{http://www.w3.org/XML/1998/namespace}lang","pt").startswith("pt")]
            meaning=" / ".join(x for x in ds if x)
            definitions+=bool(meaning)
            idx=len(senses); senses.append([synset.attrib.get("partOfSpeech",""),meaning,sorted(items)])
            for word in items:words[word].add(idx)
    assert len(words)>10000 and len(senses)>10000,"Lexicon suspiciously small"
    data={"source":url,"license":"CC BY 4.0","words":[[k,sorted(v)] for k,v in sorted(words.items())],"senses":senses}
    (target/"own-pt.json").write_text(json.dumps(data,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    print("OWN-PT:",len(words),"lexical forms;",len(senses),"synsets;",definitions,"synsets with Portuguese definitions")
temp.unlink()
