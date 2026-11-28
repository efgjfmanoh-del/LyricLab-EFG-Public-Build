package com.lyriclab.efg;

import android.app.PendingIntent;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
import java.io.*;
import java.security.MessageDigest;
import java.util.UUID;
import java.util.zip.*;

final class ConnectReturn {
 static final String ACK="efgConnectReceipt", STUDIO="com.efg.studio";
 static final String CERT="0df714f507724b56c7b07df23f47bb16a24e46195a7920c3a4dc6fb40f936ccf";
 static final long LIMIT=60L*1024*1024, META=2L*1024*1024;
 static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte v:b)s.append(String.format(java.util.Locale.ROOT,"%02x",v&255));return s.toString();}
 static void check(boolean ok,String msg)throws IOException{if(!ok)throw new IOException(msg);}
 static boolean trusted(Context c,String pkg){try{
  if(!STUDIO.equals(pkg))return false;
  PackageInfo p=c.getPackageManager().getPackageInfo(pkg,Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES);
  Signature[] s=Build.VERSION.SDK_INT>=28?p.signingInfo.getApkContentsSigners():p.signatures;
  return s!=null&&s.length==1&&CERT.equals(hex(MessageDigest.getInstance("SHA-256").digest(s[0].toByteArray())));
 }catch(Exception e){return false;}}
 static PendingIntent receipt(Context c,String transfer){
  Intent i=new Intent(c,ConnectReceiptReceiver.class).setData(Uri.parse("efgreceipt://lyriclab/"+transfer)).putExtra("transferId",transfer);
  return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_ONE_SHOT);
 }
 static PendingIntent ack(Context c,Intent i){
  PendingIntent p=Build.VERSION.SDK_INT>=33?i.getParcelableExtra(ACK,PendingIntent.class):i.getParcelableExtra(ACK);
  return p!=null&&trusted(c,p.getCreatorPackage())?p:null;
 }
 private static long copy(InputStream in,OutputStream out,long max,MessageDigest d)throws Exception{
  long total=0;byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1){if(n==0)continue;total+=n;check(total<=max,"Pacote acima do limite");if(d!=null)d.update(b,0,n);if(out!=null)out.write(b,0,n);}return total;
 }
 static JSONObject read(InputStream input)throws Exception{
  try(ZipInputStream z=new ZipInputStream(new BufferedInputStream(input))){
   ZipEntry e=z.getNextEntry();check(e!=null&&!e.isDirectory()&&"manifest.json".equals(e.getName()),"Manifesto inválido");
   ByteArrayOutputStream out=new ByteArrayOutputStream();copy(z,out,META,null);z.closeEntry();
   JSONObject o=new JSONObject(out.toString("UTF-8"));
   check("efg.music-project.v1".equals(o.getString("schema"))&&o.getInt("protocolVersion")==1&&"toLyricLab".equals(o.getString("direction"))&&STUDIO.equals(o.getString("sourceApp")),"Protocolo inválido");
   for(String k:new String[]{"transferId","projectId","revisionId","parentRevisionId"})check(UUID.fromString(o.getString(k)).toString().equalsIgnoreCase(o.getString(k)),"UUID inválido");
   JSONObject m=o.getJSONObject("music"),b=o.getJSONObject("assets").getJSONObject("beat");
   double d=m.getDouble("durationSeconds"),bpm=m.getDouble("bpm"),offset=m.getDouble("firstBarOffsetSeconds");
   check(Double.isFinite(d)&&d>0&&d<=600&&Double.isFinite(bpm)&&bpm>=30&&bpm<=300&&Double.isFinite(offset)&&offset>=0&&offset<d,"Grade inválida");
   check(m.getJSONObject("meter").getInt("denominator")==4&&m.getJSONObject("meter").getInt("numerator")>=1&&m.getJSONObject("meter").getInt("numerator")<=16,"Compasso inválido");
   check(o.getString("freeLyrics").length()<=100000&&o.getString("title").length()<=200&&o.getJSONArray("bars").length()<=2000&&(o.optJSONArray("markers")==null||o.getJSONArray("markers").length()<=200),"Metadados excedem limite");
   String path=b.getString("path"),hash=b.getString("sha256");long bytes=b.getLong("sizeBytes");
   check(path.matches("beat/audio\\.(wav|mp3|m4a|ogg|flac|aac)")&&bytes>0&&bytes<=LIMIT&&hash.matches("[a-f0-9]{64}")&&!hash.matches("0+"),"Beat inválido");
   e=z.getNextEntry();check(e!=null&&!e.isDirectory()&&path.equals(e.getName()),"Beat ausente");
   MessageDigest md=MessageDigest.getInstance("SHA-256");check(copy(z,null,bytes,md)==bytes&&hash.equals(hex(md.digest())),"Hash/tamanho divergente");
   z.closeEntry();check(z.getNextEntry()==null,"Entradas extras");return o;
  }
 }
}
