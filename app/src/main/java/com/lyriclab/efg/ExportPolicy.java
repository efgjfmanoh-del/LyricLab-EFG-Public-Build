package com.lyriclab.efg;
/** Match exported content to the extensions offered by the offline UI. */
final class ExportPolicy {
    static boolean accepts(String mime,String filename) {
        if(filename==null||!filename.matches("[a-zA-Z0-9_-]+\\.(json|llenc|txt|md|docx)"))return false;
        if("application/json".equals(mime))return filename.endsWith(".json")||filename.endsWith(".llenc");
        if("text/plain".equals(mime))return filename.endsWith(".txt")||filename.endsWith(".md");
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document".equals(mime)&&filename.endsWith(".docx");
    }
}
