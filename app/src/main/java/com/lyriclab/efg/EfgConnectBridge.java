package com.lyriclab.efg;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import org.json.JSONObject;
import java.io.*;
import java.security.MessageDigest;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

public final class EfgConnectBridge {
    private static final String STUDIO="com.efg.studio", ACTION="com.efg.connect.action.IMPORT_PROJECT", MIME="application/vnd.efg.music-project+zip";
    private static final String STUDIO_CERT="0df714f507724b56c7b07df23f47bb16a24e46195a7920c3a4dc6fb40f936ccf";
    private static final long LIMIT=60L*1024*1024;
    private final Activity activity; private final WebView web; private final File directory;
    private JSONObject manifest; private File staging; private OutputStream output; private MessageDigest digest; private long expected,written;
    private volatile boolean closed=false;
    private boolean receiving=false;private android.app.PendingIntent returnAck;private final Object returnLock=new Object();
    private File pending(){return new File(activity.getFilesDir(),"efg-return-pending.json");}
    EfgConnectBridge(Activity a,WebView w){activity=a;web=w;directory=new File(a.getCacheDir(),"efg-connect");}
    @JavascriptInterface public String sourcePackage(){return activity.getPackageName();}
    private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte v:b)s.append(String.format(java.util.Locale.ROOT,"%02x",v&255));return s.toString();}
    private void checkStudio() throws Exception {
        PackageManager pm=activity.getPackageManager();
        PackageInfo p=pm.getPackageInfo(STUDIO,Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES);
        Signature[] signatures=Build.VERSION.SDK_INT>=28?p.signingInfo.getApkContentsSigners():p.signatures;
        if(signatures==null||signatures.length!=1||!STUDIO_CERT.equals(hex(MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray()))))throw new IOException("A assinatura do EFG Studio não corresponde ao canal QA esperado.");
        Intent probe=new Intent(ACTION).setPackage(STUDIO).setDataAndType(Uri.parse("content://"+activity.getPackageName()+".connect/efg-connect/project.efgproject"),MIME);
        if(probe.resolveActivity(pm)==null)throw new IOException("Atualize o EFG Studio para uma versão compatível com EFG Connect.");
    }
    private synchronized void cleanup(){try{if(output!=null)output.close();}catch(Exception ignored){}output=null;if(staging!=null)staging.delete();staging=null;manifest=null;digest=null;written=0;expected=0;}
    @JavascriptInterface public synchronized String begin(String payload){
        if(closed||output!=null)return "Outra transferência está em andamento.";
        try{
            checkStudio();
            if(payload==null||payload.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>2*1024*1024)throw new IOException("Manifesto excede o limite.");
            JSONObject o=new JSONObject(payload),beat=o.getJSONObject("assets").getJSONObject("beat");
            if(!"efg.music-project.v1".equals(o.getString("schema"))||o.getInt("protocolVersion")!=1||!"toStudio".equals(o.getString("direction"))||!activity.getPackageName().equals(o.getString("sourceApp")))throw new IOException("Protocolo incompatível.");
            UUID.fromString(o.getString("projectId"));UUID.fromString(o.getString("transferId"));UUID.fromString(o.getString("revisionId"));
            if(!beat.getString("path").matches("beat/audio\\.(wav|mp3|m4a|ogg|flac|aac)"))throw new IOException("Formato incompatível.");
            expected=beat.getLong("sizeBytes");if(expected<1||expected>LIMIT||o.getJSONObject("music").getDouble("durationSeconds")<=0||o.getJSONObject("music").getDouble("durationSeconds")>600||o.getJSONArray("bars").length()>2000||o.optJSONArray("markers")!=null&&o.getJSONArray("markers").length()>200)throw new IOException("Projeto excede o limite.");
            if(!directory.exists()&&!directory.mkdirs())throw new IOException("Sem acesso ao armazenamento temporário.");
            File[] old=directory.listFiles();if(old!=null)for(File f:old)if(f.isFile()&&System.currentTimeMillis()-f.lastModified()>86400000L)f.delete();
            if(directory.getUsableSpace()<expected*2+4L*1024*1024)throw new IOException("Espaço insuficiente.");
            staging=File.createTempFile("beat-",".part",directory);output=new BufferedOutputStream(new FileOutputStream(staging));digest=MessageDigest.getInstance("SHA-256");manifest=o;written=0;return "ok";
        }catch(PackageManager.NameNotFoundException e){cleanup();return "Instale o EFG Studio antes de enviar.";}catch(Exception e){cleanup();return e.getMessage()==null?"Não foi possível preparar o envio.":e.getMessage();}
    }
    @JavascriptInterface public synchronized String append(String encoded){
        try{if(closed||output==null||encoded==null||encoded.length()>262144)throw new IOException("Transferência inválida.");
            byte[] b=android.util.Base64.decode(encoded,android.util.Base64.DEFAULT);if(b.length<1||written+b.length>expected)throw new IOException("Tamanho inválido.");
            output.write(b);digest.update(b);written+=b.length;return "ok";
        }catch(Exception e){cleanup();return "Falha ao copiar o instrumental.";}
    }
    @JavascriptInterface public synchronized String finish(){
        File tmp=null,project=null;
        try{
            if(closed||output==null||written!=expected)throw new IOException("Instrumental incompleto.");
            output.close();output=null;JSONObject beat=manifest.getJSONObject("assets").getJSONObject("beat");beat.put("sha256",hex(digest.digest()));
            tmp=File.createTempFile("project-",".part",directory);
            try(ZipOutputStream zip=new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(tmp)))){
                zip.putNextEntry(new ZipEntry("manifest.json"));zip.write(manifest.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));zip.closeEntry();
                zip.putNextEntry(new ZipEntry(beat.getString("path")));try(InputStream in=new BufferedInputStream(new FileInputStream(staging))){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)zip.write(b,0,n);}zip.closeEntry();
            }
            project=new File(directory,UUID.randomUUID()+".efgproject");if(!tmp.renameTo(project))throw new IOException("Falha ao concluir pacote.");
            checkStudio();final Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".connect",project);
            final File sendFile=project;final String transfer=manifest.getString("transferId");activity.runOnUiThread(()->{
                if(closed||activity.isFinishing()||!"https://appassets.androidplatform.net/assets/index.html".equals(web.getUrl())){sendFile.delete();return;}
                try{Intent i=new Intent(ACTION).setPackage(STUDIO).setDataAndType(uri,MIME).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);i.setClipData(ClipData.newRawUri("EFG Connect",uri));i.putExtra(ConnectReturn.ACK,ConnectReturn.receipt(activity,transfer));activity.startActivity(i);}
                catch(Exception e){sendFile.delete();android.widget.Toast.makeText(activity,"Não foi possível abrir EFG Studio. Verifique a versão.",android.widget.Toast.LENGTH_LONG).show();}
            });cleanup();return "ok";
        }catch(Exception e){if(tmp!=null)tmp.delete();if(project!=null)project.delete();cleanup();return e.getMessage()==null?"Envio não concluído.":e.getMessage();}
    }
    @JavascriptInterface public synchronized void abort(){cleanup();}
    @JavascriptInterface public boolean receipt(String transfer){return activity.getSharedPreferences("connectReceipts",0).getBoolean(transfer,false);}
    @JavascriptInterface public String pendingReturn(){synchronized(returnLock){try{File f=pending();if(!f.isFile()||f.length()>ConnectReturn.META)return "";try(InputStream in=new FileInputStream(f)){ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}}catch(Exception e){return "";}}}
    @JavascriptInterface public String acceptReturn(String transfer){synchronized(returnLock){try{JSONObject o=new JSONObject(pendingReturn());if(!transfer.equals(o.getString("transferId")))return "Revisão divergente";if(!pending().delete())return "Não foi possível finalizar a revisão";if(returnAck!=null){try{returnAck.send();}catch(Exception ignored){}returnAck=null;}return "ok";}catch(Exception e){return "Revisão indisponível";}}}
    void notifyReturn(){activity.runOnUiThread(()->{if(!closed&&"https://appassets.androidplatform.net/assets/index.html".equals(web.getUrl()))web.evaluateJavascript("window.LyricConnect?.reviewReturn?.()",null);});}
    void receive(Intent i){
     if(i==null||!ACTION.equals(i.getAction())||!MIME.equals(i.getType()))return;
     Uri uri=i.getData();if(uri==null||!"content".equals(uri.getScheme())||!"com.efg.studio.connect".equals(uri.getAuthority())||!ConnectReturn.trusted(activity,STUDIO))return;
     android.content.pm.ProviderInfo provider=activity.getPackageManager().resolveContentProvider(uri.getAuthority(),0);
     if(provider==null||!STUDIO.equals(provider.packageName))return;
     synchronized(returnLock){if(receiving||pending().exists()){notifyReturn();return;}receiving=true;}
     final android.app.PendingIntent ack=ConnectReturn.ack(activity,i);
     new Thread(()->{File temp=null;try{
      JSONObject o;try(InputStream in=activity.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException("Pacote indisponível");o=ConnectReturn.read(in);}
      temp=File.createTempFile("efg-return-",".part",activity.getFilesDir());try(FileOutputStream out=new FileOutputStream(temp)){out.write(o.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));out.getFD().sync();}
      synchronized(returnLock){if(!temp.renameTo(pending()))throw new IOException("Falha ao guardar revisão");returnAck=ack;}notifyReturn();
     }catch(Exception e){if(temp!=null)temp.delete();activity.runOnUiThread(()->android.widget.Toast.makeText(activity,"Retorno EFG Connect: "+e.getMessage(),android.widget.Toast.LENGTH_LONG).show());}
     finally{synchronized(returnLock){receiving=false;}}},"EFG-return").start();
    }
    synchronized void close(){closed=true;cleanup();}
}
