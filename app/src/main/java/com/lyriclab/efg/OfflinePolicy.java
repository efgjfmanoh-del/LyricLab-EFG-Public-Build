package com.lyriclab.efg;
/** Native network update requests are separate; the WebView consumes bundled assets only. */
final class OfflinePolicy {
    static boolean asset(String scheme,String host,int port,String user,String path) {
        return "https".equals(scheme)&&"appassets.androidplatform.net".equals(host)&&(port==-1||port==443)&&user==null&&path!=null&&path.startsWith("/assets/");
    }
    static boolean externalLink(String scheme,String host,String user) {
        return ("https".equals(scheme)||"http".equals(scheme))&&host!=null&&!host.isEmpty()&&!"appassets.androidplatform.net".equals(host)&&user==null;
    }
}
