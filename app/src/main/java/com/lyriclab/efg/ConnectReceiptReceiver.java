package com.lyriclab.efg;
import android.content.*;
import java.util.UUID;
public final class ConnectReceiptReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  String id=i.getStringExtra("transferId");try{if(id!=null&&UUID.fromString(id).toString().equals(id))c.getSharedPreferences("connectReceipts",Context.MODE_PRIVATE).edit().putBoolean(id,true).commit();}catch(Exception ignored){}
 }
}
