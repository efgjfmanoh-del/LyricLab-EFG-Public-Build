package com.lyriclab.efg;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import java.io.*;
import java.util.concurrent.*;
import java.util.zip.*;

/** Local file-only recognition. No microphone, no network, no audio leaves the app. */
public final class VocalFileBridge {
    private static final String HOME="https://appassets.androidplatform.net/assets/index.html";
    private static final int MAX=16000*2*600;
    private final Activity activity;
    private final WebView web;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile boolean local=false,closed=false,cancelled=false;
    private int session,expected,written;
    private File pcm;
    private OutputStream output;
    private boolean running=false;
    private String grammar=null;
    private boolean alignmentOnly=false;
    public VocalFileBridge(Activity a,WebView w){activity=a;web=w;}
    public void page(String url){local=HOME.equals(url);if(!local)cancelAll();}
    private boolean allowed(){return local&&!closed;}
    @JavascriptInterface public synchronized String begin(int id,int size){
        if(!allowed()||running||output!=null||size<=0||size>MAX||(size&1)!=0)return "Arquivo de voz inválido ou análise em andamento.";
        try{session=id;expected=size;written=0;cancelled=false;grammar=null;alignmentOnly=false;pcm=File.createTempFile("vocal-", ".pcm",activity.getCacheDir());output=new BufferedOutputStream(new FileOutputStream(pcm));return "ok";}
        catch(Exception e){cleanup();return "Não foi possível preparar o arquivo de voz.";}
    }
    @JavascriptInterface public synchronized String append(int id,String chunk){
        if(!allowed()||id!=session||output==null||cancelled||chunk==null||chunk.length()>180000)return "Análise interrompida.";
        try{byte[] bytes=Base64.decode(chunk,Base64.DEFAULT);if(bytes.length==0||written+bytes.length>expected)throw new IOException("size");output.write(bytes);written+=bytes.length;return "ok";}
        catch(Exception e){cleanup();return "Falha ao receber a voz.";}
    }
    @JavascriptInterface public synchronized String guide(int id,String json){
        if(!allowed()||id!=session||output==null||json==null||json.length()>40000)return "ok";
        try{JSONArray phrases=new JSONArray(json);if(phrases.length()>1&&phrases.length()<=201)grammar=phrases.toString();}catch(Exception ignored){}
        return "ok";
    }
    @JavascriptInterface public synchronized String align(int id,String json){
        if(!allowed()||id!=session||output==null||json==null||json.length()>40000)return "Letra inválida.";
        try{JSONArray phrases=new JSONArray(json);if(phrases.length()<2||phrases.length()>201)return "Letra inválida.";grammar=phrases.toString();alignmentOnly=true;return "ok";}catch(Exception e){return "Letra inválida.";}
    }
    @JavascriptInterface public synchronized String finish(int id){
        if(!allowed()||id!=session||output==null||written!=expected)return "Áudio incompleto.";
        try{output.close();output=null;running=true;final File file=pcm;worker.execute(()->analyze(id,file));return "ok";}
        catch(Exception e){running=false;cleanup();return "Não foi possível iniciar a análise.";}
    }
    private void check() throws IOException{if(cancelled||closed||!local||Thread.currentThread().isInterrupted())throw new IOException("cancelled");}
    private static boolean validModel(File dir){
        for(String file:new String[]{"final.mdl","mfcc.conf","HCLr.fst","Gr.fst","disambig_tid.int","word_boundary.int"}){
            File f=new File(dir,file);if(!f.isFile()||f.length()==0)return false;
        }
        return true;
    }
    private File model() throws IOException{
        File dest=new File(activity.getFilesDir(),"vosk-pt-0.3-verified"),done=new File(dest,".complete");
        if(done.isFile()&&validModel(dest))return dest;
        delete(dest);if(!dest.mkdirs())throw new IOException("model dir");
        long total=0;
        try(ZipInputStream zip=new ZipInputStream(activity.getAssets().open("vosk-model-small-pt-0.3.zip"))){
            ZipEntry entry;byte[] buf=new byte[65536];String root=dest.getCanonicalPath()+File.separator;
            while((entry=zip.getNextEntry())!=null){check();String name=entry.getName();String prefix="vosk-model-small-pt-0.3/";if(!name.startsWith(prefix))throw new IOException("model path");String rel=name.substring(prefix.length());if(rel.isEmpty())continue;File out=new File(dest,rel);if(!out.getCanonicalPath().startsWith(root))throw new IOException("model path");
                if(entry.isDirectory()){if(!out.isDirectory()&&!out.mkdirs())throw new IOException("model directory");continue;}
                File parent=out.getParentFile();if(!parent.isDirectory()&&!parent.mkdirs())throw new IOException("model parent");
                try(OutputStream f=new BufferedOutputStream(new FileOutputStream(out))){int n;while((n=zip.read(buf))!=-1){check();total+=n;if(total>200L*1024*1024)throw new IOException("model size");f.write(buf,0,n);}}
            }
            if(!validModel(dest)||!done.createNewFile())throw new IOException("model incomplete");
            return dest;
        }catch(IOException e){delete(dest);throw e;}
    }
    private void collect(JSONArray words,String json) throws Exception{
        JSONArray arr=new JSONObject(json).optJSONArray("result");if(arr==null)return;
        for(int i=0;i<arr.length();i++){JSONObject w=arr.getJSONObject(i);if(words.length()>=3000)throw new IOException("word limit");double start=w.getDouble("start"),end=w.getDouble("end");if(Double.isFinite(start)&&Double.isFinite(end)&&start>=0&&end>start)words.put(new JSONObject().put("text",w.getString("word")).put("ms",Math.round(start*1000)).put("endMs",Math.round(end*1000)).put("confidence",w.optDouble("conf",0)));}
    }
    private JSONArray decode(int id,File file,Model m,String guide,String name) throws Exception{
        JSONArray words=new JSONArray();
        try(Recognizer r=guide==null?new Recognizer(m,16000.0f):new Recognizer(m,16000.0f,guide);InputStream in=new BufferedInputStream(new FileInputStream(file))){
            r.setWords(true);byte[] buf=new byte[8000];int n;long read=0,last=0;
            while((n=in.read(buf))!=-1){check();if(r.acceptWaveForm(buf,n))collect(words,r.getResult());read+=n;long percent=read*100/file.length();if(percent>=last+5){last=percent;send(id,"progress",name+" · "+percent+"%");}}
            collect(words,r.getFinalResult());
        }
        return words;
    }
    private void analyze(int id,File file){
        try{send(id,"progress","Preparando reconhecimento local…");check();File path=model();check();
            JSONArray free,guided=new JSONArray();
            try(Model m=new Model(path.getAbsolutePath())){
                free=alignmentOnly?new JSONArray():decode(id,file,m,null,"Reconhecendo voz");
                if(grammar!=null){check();if(alignmentOnly)guided=decode(id,file,m,grammar,"Alinhando letra pronta");else try{guided=decode(id,file,m,grammar,"Conferindo com a letra");}catch(Exception ignored){check();}}
            }
            check();send(id,"result",new JSONObject().put("free",free).put("guided",guided).toString());
        }catch(Throwable e){if(!cancelled&&!closed)send(id,"error","Não foi possível reconhecer o arquivo localmente. Confira o áudio e tente novamente.");}
        finally{synchronized(this){running=false;cleanup();}}
    }
    private void send(int id,String type,String value){activity.runOnUiThread(()->{if(!allowed()||cancelled||id!=session||!HOME.equals(web.getUrl()))return;try{JSONObject obj=new JSONObject().put("session",id).put("type",type).put("text",value);web.evaluateJavascript("window.lyricVocalFileEvent&&window.lyricVocalFileEvent("+JSONObject.quote(obj.toString())+")",null);}catch(Exception ignored){}});}
    @JavascriptInterface public synchronized void cancel(int id){if(id==session)cancelAll();}
    public synchronized void cancelAll(){cancelled=true;if(!running)cleanup();}
    public synchronized void close(){closed=true;cancelAll();worker.shutdownNow();}
    private void cleanup(){if(output!=null){try{output.close();}catch(IOException ignored){}output=null;}if(pcm!=null){pcm.delete();pcm=null;}written=expected=0;}
    private static void delete(File f){if(f.isDirectory()){File[] children=f.listFiles();if(children!=null)for(File child:children)delete(child);}f.delete();}
}
