#!/usr/bin/env python3
"""Apply QA-only identity and updater routing to a temporary, complete checkout."""
import pathlib,sys,re
root=pathlib.Path(sys.argv[1])
def modify(path, replacements):
 p=root/path;s=p.read_text(encoding='utf-8')
 for old,new in replacements:
  if s.count(old)!=1: raise RuntimeError("QA patch anchor mismatch: "+str(path))
  s=s.replace(old,new)
 p.write_text(s,encoding='utf-8')
modify("app/build.gradle",[("applicationId 'com.lyriclab.efg'","applicationId 'com.lyriclab.efg.qa'"),("versionCode 48","versionCode 112"),("versionName '2.1.0'","versionName '2.1.11'")])
modify("app/src/main/AndroidManifest.xml",[('android:label="LyricLab"','android:label="LyricLab | EFG Teste"'),('android:allowBackup="true"','android:allowBackup="false"')])
path="app/src/main/java/com/lyriclab/efg/UpdateManager.java"
p=root/path;s=p.read_text(encoding='utf-8')
old='private static final String REPO="https://github.com/efgjfmanoh-del/LyricLab-EFG-Updates/releases/";'
new='private static final String REPO="https://github.com/efgjfmanoh-del/LyricLab-EFG-Public-Build/releases/";\n    private static final String QA_API="https://api.github.com/repos/efgjfmanoh-del/LyricLab-EFG-Public-Build/releases?per_page=100";'
assert s.count(old)==1;s=s.replace(old,new)
assert s.count('Arrays.asList("github.com",')==1;s=s.replace('Arrays.asList("github.com",','Arrays.asList("api.github.com","github.com",')
old='HttpURLConnection c=connect(REPO+"latest/download/update.json");'
new='''String tag=null;long best=0;
        HttpURLConnection listing=connect(QA_API);
        try(InputStream in=listing.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>4194304)throw new IOException("Lista QA excede limite");out.write(b,0,n);}
            JSONArray releases=new JSONArray(out.toString("UTF-8"));
            for(int i=0;i<releases.length();i++){JSONObject r=releases.getJSONObject(i);String t=r.optString("tag_name");if(r.optBoolean("draft")||!r.optBoolean("prerelease")||!t.matches("qa-v[0-9]{3,10}"))continue;
                long code=Long.parseLong(t.substring(4));if(code<=best||code>Integer.MAX_VALUE)continue;boolean manifest=false,apk=false;JSONArray assets=r.optJSONArray("assets");if(assets!=null)for(int j=0;j<assets.length();j++){JSONObject item=assets.getJSONObject(j);if(!"uploaded".equals(item.optString("state")))continue;manifest|="update.json".equals(item.optString("name"));apk|="LyricLab-QA.apk".equals(item.optString("name"));}
                if(manifest&&apk){best=code;tag=t;}
            }
        }finally{listing.disconnect();}
        if(tag==null)throw new IOException("Nenhuma atualização QA publicada");
        HttpURLConnection c=connect(REPO+"download/"+tag+"/update.json");'''
assert s.count(old)==1;s=s.replace(old,new)
old='JSONObject o=new JSONObject(out.toString("UTF-8"));\n            return validate(o);'
new='JSONObject o=new JSONObject(out.toString("UTF-8"));\n            if(!tag.equals("qa-v"+o.getLong("versionCode"))||!activity.getPackageName().equals(o.getString("package"))||!"LyricLab-QA.apk".equals(o.getString("file")))throw new IOException("Manifesto QA inválido");\n            o.put("tag",tag).put("packageName",o.getString("package"));\n            return validate(o);'
assert s.count(old)==1;s=s.replace(old,new)
assert s.count('!tag.equals("v"+name)')==1;s=s.replace('!tag.equals("v"+name)','!tag.equals("qa-v"+code)')
assert s.count('+"/LyricLab.apk"')==1;s=s.replace('+"/LyricLab.apk"','+"/LyricLab-QA.apk"')
assert "LyricLab-EFG-Updates" not in s
p.write_text(s,encoding='utf-8')
print("QA identity and update channel patched; official checkout never changed remotely.")
