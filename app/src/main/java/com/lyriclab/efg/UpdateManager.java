package com.lyriclab.efg;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.Network;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.*;
import java.net.URL;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public final class UpdateManager {
    private static final String HOME="https://appassets.androidplatform.net/assets/index.html";
    private static final String REPO="https://github.com/efgjfmanoh-del/LyricLab-EFG-Updates/releases/";
    private static final long MAX=150L*1024*1024;
    private static final Object FILE_LOCK=new Object();
    private final Activity activity;
    private final WebView web;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean(false);
    private volatile JSONObject available;
    private volatile File verified;
    private volatile boolean closed;
    private final SharedPreferences cache;
    private ConnectivityManager connectivity;
    private ConnectivityManager.NetworkCallback networkCallback;
    UpdateManager(Activity a,WebView w){
        activity=a;web=w;cache=a.getSharedPreferences("lyriclab_update_cache",Context.MODE_PRIVATE);
        recordInstalled();
        try{String raw=cache.getString("manifest",null);if(raw!=null){JSONObject o=validate(new JSONObject(raw));if(o.getLong("versionCode")>version(current()))available=o;else cache.edit().remove("manifest").apply();}}catch(Exception e){cache.edit().remove("manifest").apply();}
        try{connectivity=(ConnectivityManager)a.getSystemService(Context.CONNECTIVITY_SERVICE);
            networkCallback=new ConnectivityManager.NetworkCallback(){@Override public void onAvailable(Network network){signal("lyricUpdateReconnect");}};
            if(connectivity!=null)connectivity.registerDefaultNetworkCallback(networkCallback);
        }catch(Exception e){networkCallback=null;}
    }
    void resume(){signal("lyricUpdateResume");}
    private void signal(String callback){
        activity.runOnUiThread(()->{if(!closed&&!activity.isFinishing()&&HOME.equals(web.getUrl()))web.evaluateJavascript("window."+callback+"&&window."+callback+"()",null);});
    }
    void close(){closed=true;if(connectivity!=null&&networkCallback!=null)try{connectivity.unregisterNetworkCallback(networkCallback);}catch(Exception ignored){}worker.shutdownNow();}
    @JavascriptInterface public String cachedUpdate(){JSONObject o=available;return o==null?"":withProgress(o).toString();}
    private void send(String state,JSONObject data){
        if(closed)return;
        try{
            JSONObject o=data==null?new JSONObject():new JSONObject(data.toString());
            o.put("state",state);
            String js="window.lyricUpdateEvent&&window.lyricUpdateEvent("+JSONObject.quote(o.toString())+")";
            activity.runOnUiThread(()->{if(!closed&&!activity.isFinishing()&&HOME.equals(web.getUrl()))web.evaluateJavascript(js,null);});
        }catch(Exception ignored){}
    }
    private JSONObject message(String msg){JSONObject o=new JSONObject();try{o.put("message",msg);}catch(Exception ignored){}return o;}
    private void error(String message){send("error",message(message));}
    private long version(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
    private PackageInfo current()throws Exception{return activity.getPackageManager().getPackageInfo(activity.getPackageName(),0);}
    @JavascriptInterface public boolean freshInstall(){try{PackageInfo p=current();return p.firstInstallTime==p.lastUpdateTime;}catch(Exception e){return false;}}
    @JavascriptInterface public String installedVersion(){try{return current().versionName;}catch(Exception e){return "";}}
    private void recordInstalled(){try{PackageInfo p=current();JSONArray old=new JSONArray(cache.getString("history","[]"));JSONObject last=old.optJSONObject(old.length()-1);if(last!=null&&last.optLong("code")==version(p)&&last.optLong("installedAt")==p.lastUpdateTime)return;JSONArray next=new JSONArray();for(int i=Math.max(0,old.length()-19);i<old.length();i++){JSONObject item=old.optJSONObject(i);if(item!=null)next.put(item);}JSONObject row=new JSONObject().put("code",version(p)).put("version",p.versionName).put("installedAt",p.lastUpdateTime);String previous=cache.getString("manifest",null);if(previous!=null){JSONObject o=new JSONObject(previous);if(o.optLong("versionCode")==version(p)&&p.versionName.equals(o.optString("versionName")))row.put("notes",o.optString("notes").substring(0,Math.min(6000,o.optString("notes").length())));}next.put(row);cache.edit().putString("history",next.toString()).apply();}catch(Exception ignored){}}
    @JavascriptInterface public String installedHistory(){return cache.getString("history","[]");}
    private File updateDir(){return new File(activity.getCacheDir(),"updates");}
    private File partial(JSONObject o){return new File(updateDir(),"download-"+o.optString("sha256").toLowerCase(java.util.Locale.ROOT)+".part.apk");}
    private JSONObject withProgress(JSONObject o){try{JSONObject copy=new JSONObject(o.toString());long total=o.getLong("size"),bytes=partial(o).length();if(bytes<=total)copy.put("partialBytes",bytes).put("progress",(int)(bytes*100/total));return copy;}catch(Exception ignored){return o;}}

    private void start(Runnable task){activity.runOnUiThread(()->{
        if(closed||!HOME.equals(web.getUrl()))return;
        if(!busy.compareAndSet(false,true)){send("busy",null);return;}
        worker.execute(()->{try{synchronized(FILE_LOCK){if(!closed)task.run();}}finally{busy.set(false);}});
    });}
    private HttpURLConnection connect(String address)throws IOException{return connect(address,0);}
    private HttpURLConnection connect(String address,long offset)throws IOException{
        URL u=new URL(address);
        for(int i=0;i<8;i++){
            String host=u.getHost();
            if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443)||!Arrays.asList("github.com","release-assets.githubusercontent.com","objects.githubusercontent.com").contains(host))throw new IOException("Destino não permitido");
            HttpURLConnection c=(HttpURLConnection)u.openConnection();
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache");c.setConnectTimeout(15000);c.setReadTimeout(30000);c.setRequestProperty("User-Agent","LyricLab-EFG-Updater");c.setRequestProperty("Accept-Encoding","identity");if(offset>0)c.setRequestProperty("Range","bytes="+offset+"-");
            int status=c.getResponseCode();
            if(status>=300&&status<400){String next=c.getHeaderField("Location");c.disconnect();if(next==null)throw new IOException("Redirecionamento inválido");u=new URL(u,next);continue;}
            if(status!=200&&!(offset>0&&status==206)){c.disconnect();throw new IOException("HTTP "+status);}
            return c;
        }
        throw new IOException("Excesso de redirecionamentos");
    }
    private JSONObject manifest()throws Exception{
        HttpURLConnection c=connect(REPO+"latest/download/update.json");
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[4096];int n;
            while((n=in.read(b))!=-1){if(out.size()+n>65536)throw new IOException("Manifesto excede limite");out.write(b,0,n);}
            JSONObject o=new JSONObject(out.toString("UTF-8"));
            return validate(o);
        }finally{c.disconnect();}
    }
    private JSONObject validate(JSONObject o)throws Exception{
            String name=o.getString("versionName"),tag=o.getString("tag"),hash=o.getString("sha256");
            long size=o.getLong("size"),code=o.getLong("versionCode");
            if(!name.matches("[0-9]+\\.[0-9]+\\.[0-9]+")||!tag.equals("v"+name)||!hash.matches("[a-fA-F0-9]{64}")||size<=0||size>MAX||code<=0||code>Integer.MAX_VALUE||!activity.getPackageName().equals(o.getString("packageName")))throw new IOException("Manifesto inválido");
            o.put("installedVersion",current().versionName);
            return o;
    }
    @JavascriptInterface public void check(){start(()->{
        send("checking",null);
        try{JSONObject o=manifest();if(o.getLong("versionCode")<=version(current())){available=null;verified=null;cache.edit().remove("manifest").apply();send("current",o);return;}
            if(available==null||!available.optString("sha256").equals(o.optString("sha256")))verified=null;
            o.put("confirmedAt",System.currentTimeMillis());available=o;cache.edit().putString("manifest",o.toString()).apply();send("available",withProgress(o));
        }catch(Exception e){send("check_failed",message("Não foi possível verificar agora. Conecte-se à internet para consultar novas versões."));}
    });}
    private Set<String> certs(PackageInfo p)throws Exception{
        Signature[] ss=Build.VERSION.SDK_INT>=28?(p.signingInfo==null?null:p.signingInfo.getApkContentsSigners()):p.signatures;
        if(ss==null||ss.length==0)throw new IOException("Assinatura ausente");
        Set<String> result=new HashSet<>();for(Signature sig:ss)result.add(hex(MessageDigest.getInstance("SHA-256").digest(sig.toByteArray())));return result;
    }
    private static String hex(byte[] bytes){StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString();}
    private void verify(File file,JSONObject o)throws Exception{
        if(file.length()!=o.getLong("size"))throw new IOException("Tamanho inválido");
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(file)){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)digest.update(b,0,n);}
        if(!hex(digest.digest()).equalsIgnoreCase(o.getString("sha256")))throw new IOException("Hash inválido");
        PackageManager pm=activity.getPackageManager();int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo apk=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags),installed=pm.getPackageInfo(activity.getPackageName(),flags);
        if(apk==null||!activity.getPackageName().equals(apk.packageName)||version(apk)!=o.getLong("versionCode")||!o.getString("versionName").equals(apk.versionName)||version(apk)<=version(installed)||!certs(apk).equals(certs(installed)))throw new IOException("Pacote, versão ou assinatura inválidos");
    }
    @JavascriptInterface public void download(){start(()->{
        JSONObject o=available;if(o==null){error("Verifique as atualizações primeiro.");return;}
        verified=null;File dir=updateDir(),temp=partial(o),dest=new File(dir,"LyricLab.apk");HttpURLConnection c=null;
        boolean discard=false;
        try{if(!dir.exists()&&!dir.mkdirs())throw new IOException("Sem acesso ao armazenamento");
            File[] files=dir.listFiles();if(files!=null)for(File other:files)if(other.getName().endsWith(".part.apk")&&!other.equals(temp))other.delete();
            long expected=o.getLong("size");
            if(dest.isFile()){try{verify(dest,o);verified=dest;send("ready",o);return;}catch(Exception invalid){if(!dest.delete())throw new IOException("Não foi possível remover APK antigo");}}
            long total=temp.length();if(total>expected){if(!temp.delete())throw new IOException("Não foi possível remover parcial inválido");total=0;}
            if(total<expected){
                c=connect(REPO+"download/"+o.getString("tag")+"/LyricLab.apk",total);
                long offset;
                try{offset=UpdateRange.start(c.getResponseCode(),c.getHeaderField("Content-Range"),total,expected);}catch(IOException invalid){discard=true;throw invalid;}
                total=offset;int last=(int)(total*100/expected);send("downloading",new JSONObject().put("progress",last).put("partialBytes",total));
                try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(temp,offset>0)){byte[] b=new byte[65536];int n;
                    while((n=in.read(b))!=-1){if(closed||Thread.currentThread().isInterrupted())throw new IOException("Interrompido");if(n>expected-total){discard=true;throw new IOException("Arquivo excede limite");}out.write(b,0,n);total+=n;int pct=(int)(total*100/expected);if(pct!=last){last=pct;send("downloading",new JSONObject().put("progress",pct).put("partialBytes",total));}}
                }
                if(total!=expected)throw new IOException("Download incompleto");
            }
            send("verifying",null);discard=true;verify(temp,o);if(!temp.renameTo(dest))throw new IOException("Falha ao concluir download");discard=false;verified=dest;send("ready",o);
        }catch(Exception e){if(discard)temp.delete();verified=null;
            JSONObject info=withProgress(o);try{info.put("message",discard?"Validação falhou. Baixe novamente. Nenhum APK foi instalado.":"Download interrompido. Os bytes válidos recebidos foram mantidos quando possível. Nenhum APK foi instalado.");}catch(Exception ignored){}
            send(!discard&&temp.length()>0?"paused":"error",info);}
        finally{if(c!=null)c.disconnect();}
    });}
    @JavascriptInterface public void install(){start(()->{
        File f=verified;JSONObject o=available;if(f==null||o==null){error("Baixe e verifique a atualização primeiro.");return;}
        try{verify(f,o);activity.runOnUiThread(()->{
            if(closed||activity.isFinishing()||!HOME.equals(web.getUrl()))return;
            try{
                if(!activity.getPackageManager().canRequestPackageInstalls()){
                    send("permission",null);
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName())));return;
                }
                Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".updates",f);
                Intent intent=new Intent(Intent.ACTION_VIEW);intent.setDataAndType(uri,"application/vnd.android.package-archive");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(intent);send("installer",null);
            }catch(Exception e){error("Não foi possível abrir o instalador do Android.");}
        });}catch(Exception e){verified=null;error("APK inválido. Baixe novamente.");}
    });}
}
