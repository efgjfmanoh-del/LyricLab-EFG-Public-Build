package com.lyriclab.efg;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.util.Base64;
import java.io.*;
import org.json.JSONObject;

final class ArchiveBridge {
    static final int REQUEST = 31;
    private static final long LIMIT = 512L * 1024 * 1024;
    private final Activity activity;
    private final WebView web;
    private File file;
    private FileOutputStream stream;
    private String token;
    private long expected, written;
    private boolean choosing, copying, closed;
    ArchiveBridge(Activity activity, WebView web) { this.activity=activity; this.web=web; }
    private boolean local() { return !closed && "https://appassets.androidplatform.net/assets/index.html".equals(web.getUrl()); }
    private void event(String id, boolean ok, String error) {
        activity.runOnUiThread(() -> { if(!local()) return; try {
            JSONObject o=new JSONObject().put("token",id).put("ok",ok).put("error",error);
            web.evaluateJavascript("window.lyricArchiveEvent&&window.lyricArchiveEvent("+JSONObject.quote(o.toString())+")",null);
        } catch(Exception ignored){} });
    }
    @JavascriptInterface public void begin(String id,long size) {
        activity.runOnUiThread(() -> { synchronized(this) {
            if(!local() || id==null || !id.matches("[a-f0-9-]{36}") || size<8 || size>LIMIT || token!=null) {event(id,false,"Operação indisponível");return;}
            try {file=File.createTempFile("lyriclab-archive-",".tmp",activity.getCacheDir());stream=new FileOutputStream(file);token=id;expected=size;written=0;event(id,true,"");}
            catch(Exception e){clear();event(id,false,"Não foi possível preparar espaço local");}
        }});
    }
    @JavascriptInterface public synchronized boolean append(String id,String encoded) {
        if(closed||token==null||!token.equals(id)||stream==null||encoded==null||encoded.length()>350000||choosing||copying)return false;
        try {byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);if(bytes.length==0||bytes.length>262144||written+bytes.length>expected)return false;stream.write(bytes);written+=bytes.length;return true;}catch(Exception e){return false;}
    }
    @JavascriptInterface public void finish(String id) {
        activity.runOnUiThread(() -> { synchronized(this) {
            if(!local()||token==null||!token.equals(id)||stream==null||written!=expected){event(id,false,"Arquivo incompleto");return;}
            try{stream.close();stream=null;choosing=true;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/octet-stream");i.putExtra(Intent.EXTRA_TITLE,"LyricLab-biblioteca.llv3");activity.startActivityForResult(i,REQUEST);}
            catch(Exception e){clear();event(id,false,"Não foi possível abrir o destino");}
        }});
    }
    @JavascriptInterface public synchronized void cancel(String id){if(token!=null&&token.equals(id)&&!copying)clear();}
    synchronized void result(int code,Intent data){
        if(!choosing||token==null)return;choosing=false;final String id=token;
        if(code!=Activity.RESULT_OK||data==null||data.getData()==null){clear();event(id,false,"Exportação cancelada");return;}
        final Uri uri=data.getData();final File source=file;copying=true;
        new Thread(()->{boolean ok=false;try(InputStream in=new FileInputStream(source);OutputStream out=activity.getContentResolver().openOutputStream(uri,"wt")){
            if(out==null)throw new IOException("Sem acesso");byte[] buf=new byte[65536];int n;long count=0;while((n=in.read(buf))!=-1){out.write(buf,0,n);count+=n;}out.flush();if(count!=source.length())throw new IOException("Incompleto");
        }catch(Exception e){synchronized(this){copying=false;clear();}event(id,false,"Falha ao gravar destino; descarte o arquivo incompleto");return;}
        synchronized(this){copying=false;clear();}event(id,true,"");activity.runOnUiThread(()->{if(!closed)android.widget.Toast.makeText(activity,"Arquivo de backup exportado",android.widget.Toast.LENGTH_LONG).show();});},"LyricArchiveCopy").start();
    }
    private void clear(){if(stream!=null)try{stream.close();}catch(Exception ignored){}stream=null;if(file!=null)file.delete();file=null;token=null;choosing=false;expected=written=0;}
    synchronized void close(){closed=true;if(!copying)clear();}
}
