package com.lyriclab.efg;
public final class OfflineExportTest {
    private static void yes(boolean b){if(!b)throw new AssertionError("Esperado permitido");}
    private static void no(boolean b){if(b)throw new AssertionError("Esperado bloqueado");}
    public static void main(String[] args){
        yes(ExportPolicy.accepts("application/json","LyricLab-protegido.llenc"));
        yes(ExportPolicy.accepts("application/json","LyricLab-backup.json"));
        yes(ExportPolicy.accepts("text/plain","LyricLab-documento.md"));
        yes(ExportPolicy.accepts("text/plain","LyricLab-documento.txt"));
        yes(ExportPolicy.accepts("application/vnd.openxmlformats-officedocument.wordprocessingml.document","LyricLab-composicoes.docx"));
        no(ExportPolicy.accepts("text/plain","LyricLab-protegido.llenc"));no(ExportPolicy.accepts("application/json","../backup.json"));no(ExportPolicy.accepts("application/json","x.apk"));no(ExportPolicy.accepts(null,"x.json"));
        yes(OfflinePolicy.asset("https","appassets.androidplatform.net",-1,null,"/assets/own-pt.json"));
        no(OfflinePolicy.asset("http","appassets.androidplatform.net",-1,null,"/assets/index.html"));
        no(OfflinePolicy.asset("https","appassets.androidplatform.net",8080,null,"/assets/index.html"));
        no(OfflinePolicy.asset("https","appassets.androidplatform.net",-1,"user","/assets/index.html"));
        no(OfflinePolicy.asset("https","outside.example",-1,null,"/assets/index.html"));
        no(OfflinePolicy.asset("https","appassets.androidplatform.net",-1,null,"/other"));
        yes(OfflinePolicy.externalLink("https","example.org",null));no(OfflinePolicy.externalLink("intent","example.org",null));no(OfflinePolicy.externalLink("file",null,null));
        System.out.println("OK: exportações oferecidas pela interface e isolamento de origem offline.");
    }
}
