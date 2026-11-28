package com.lyriclab.efg;

import android.app.Activity;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class VaultBridge {
    private static final int MAX=6*1024*1024, CHUNK=96*1024, KEEP=5;
    private final Activity activity;
    private final WebView web;
    private final Store store;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile boolean closed;
    private static final class Store extends SQLiteOpenHelper {
        Store(Activity a){super(a,"lyriclab_vault.db",null,1);}
        @Override public void onConfigure(SQLiteDatabase db){db.setForeignKeyConstraintsEnabled(true);}
        @Override public void onCreate(SQLiteDatabase db){
            db.execSQL("CREATE TABLE snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, date INTEGER NOT NULL, bytes INTEGER NOT NULL, hash TEXT NOT NULL)");
            db.execSQL("CREATE TABLE chunks (snapshot_id INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE, seq INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(snapshot_id,seq))");
        }
        @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){throw new IllegalStateException("Migração SQLite não definida");}
    }
    VaultBridge(Activity a,WebView w){activity=a;web=w;store=new Store(a);}
    private boolean local(){return !closed&&"https://appassets.androidplatform.net/assets/index.html".equals(web.getUrl());}
    private void reply(String token,boolean ok,Object data,String error){
        activity.runOnUiThread(()->{if(!local())return;try{
            JSONObject o=new JSONObject().put("token",token).put("ok",ok).put("data",data==null?JSONObject.NULL:data).put("error",error);
            web.evaluateJavascript("window.lyricVaultEvent&&window.lyricVaultEvent("+JSONObject.quote(o.toString())+")",null);
        }catch(Exception ignored){}});
    }
    private interface Work{Object run()throws Exception;}
    private void submit(String token,Work work){
        activity.runOnUiThread(()->{if(!local()||token==null||!token.matches("[0-9]{1,12}"))return;
            worker.execute(()->{try{reply(token,true,work.run(),"");}catch(Exception e){reply(token,false,null,"Operação SQLite não concluída. Verifique o espaço e preserve seus backups externos.");}});
        });
    }
    private static String hash(byte[] bytes)throws Exception{
        byte[] d=MessageDigest.getInstance("SHA-256").digest(bytes);StringBuilder s=new StringBuilder();for(byte b:d)s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString();
    }
    @JavascriptInterface public void save(String token,String payload){
        submit(token,()->{
            if(payload==null||payload.length()>MAX)throw new IllegalArgumentException("Limite");byte[] data=payload.getBytes(StandardCharsets.UTF_8);if(data.length>MAX)throw new IllegalArgumentException("Limite");
            JSONObject obj=new JSONObject(payload);if(!"lyriclab-local-v2".equals(obj.getString("format"))||obj.getJSONArray("audio").length()!=0||obj.getJSONObject("values").length()==0)throw new IllegalArgumentException("Formato");
            String digest=hash(data);SQLiteDatabase db=store.getWritableDatabase();db.beginTransaction();try{
                try(Cursor c=db.rawQuery("SELECT id,hash FROM snapshots ORDER BY id DESC LIMIT 1",null)){if(c.moveToFirst()&&digest.equals(c.getString(1))){db.setTransactionSuccessful();return c.getLong(0);}}
                ContentValues v=new ContentValues();v.put("date",System.currentTimeMillis());v.put("bytes",data.length);v.put("hash",digest);long id=db.insertOrThrow("snapshots",null,v);
                for(int i=0,seq=0;i<data.length;i+=CHUNK,seq++){ContentValues part=new ContentValues();part.put("snapshot_id",id);part.put("seq",seq);part.put("data",Base64.encodeToString(Arrays.copyOfRange(data,i,Math.min(data.length,i+CHUNK)),Base64.NO_WRAP));db.insertOrThrow("chunks",null,part);}
                db.execSQL("DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY id DESC LIMIT "+KEEP+")");db.setTransactionSuccessful();return id;
            }finally{db.endTransaction();}
        });
    }
    @JavascriptInterface public void list(String token){
        submit(token,()->{JSONArray result=new JSONArray();try(Cursor c=store.getReadableDatabase().rawQuery("SELECT id,date,bytes FROM snapshots ORDER BY id DESC",null)){while(c.moveToNext())result.put(new JSONObject().put("id",c.getLong(0)).put("date",c.getLong(1)).put("bytes",c.getInt(2)));}return result;});
    }
    @JavascriptInterface public void read(String token,String id){
        submit(token,()->{
            if(id==null||!id.matches("[0-9]{1,18}"))throw new IllegalArgumentException("ID");
            SQLiteDatabase db=store.getReadableDatabase();int size;String digest;
            try(Cursor c=db.rawQuery("SELECT bytes,hash FROM snapshots WHERE id=?",new String[]{id})){if(!c.moveToFirst())throw new IllegalArgumentException("Ausente");size=c.getInt(0);digest=c.getString(1);}
            if(size<1||size>MAX)throw new IllegalArgumentException("Tamanho");ByteArrayOutputStream out=new ByteArrayOutputStream(size);
            try(Cursor c=db.rawQuery("SELECT seq,data FROM chunks WHERE snapshot_id=? ORDER BY seq",new String[]{id})){int seq=0;while(c.moveToNext()){if(c.getInt(0)!=seq++)throw new IllegalArgumentException("Bloco");byte[] bytes=Base64.decode(c.getString(1),Base64.DEFAULT);if(bytes.length<1||bytes.length>CHUNK||out.size()+bytes.length>size)throw new IllegalArgumentException("Tamanho");out.write(bytes);}}
            byte[] bytes=out.toByteArray();if(bytes.length!=size||!hash(bytes).equals(digest))throw new IllegalArgumentException("Integridade");return new String(bytes,StandardCharsets.UTF_8);
        });
    }
    void close(){closed=true;worker.execute(store::close);worker.shutdown();}
}
