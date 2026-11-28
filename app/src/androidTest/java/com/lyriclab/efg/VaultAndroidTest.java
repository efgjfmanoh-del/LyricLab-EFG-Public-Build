package com.lyriclab.efg;

import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class VaultAndroidTest {
    private static WebView findWeb(View v) {
        if (v instanceof WebView) return (WebView)v;
        if(v instanceof ViewGroup){ViewGroup group=(ViewGroup)v;for(int i=0;i<group.getChildCount();i++){WebView w=findWeb(group.getChildAt(i));if(w!=null)return w;}}
        return null;
    }
    private static String eval(ActivityScenario<MainActivity> scene,String js)throws Exception{
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
        scene.onActivity(a->{WebView w=findWeb(a.getWindow().getDecorView());assertNotNull(w);w.evaluateJavascript(js,v->{result.set(v);done.countDown();});});
        assertTrue("WebView não respondeu",done.await(20,TimeUnit.SECONDS));return result.get();
    }
    private static String await(ActivityScenario<MainActivity> scene,String js,String expected)throws Exception{
        String value="";for(int i=0;i<100;i++){value=eval(scene,js);if(expected.equals(value))return value;Thread.sleep(300);}fail("Esperado "+expected+"; recebido "+value);return value;
    }
    @Test public void nativeSQLiteRoundTripAndNonDestructiveRecovery()throws Exception{
        try(ActivityScenario<MainActivity> scene=ActivityScenario.launch(MainActivity.class)){
            await(scene,"Boolean(window.LyricVault && window.LyricVaultNative && window.LyricFullBackup)","true");
            eval(scene,"(()=>{const rows=[{id:1700000000001,t:'Teste SQLite',x:'Coração e emoção',d:1700000000001}];const payload=JSON.stringify({format:'lyriclab-local-v2',values:{ll:JSON.stringify(rows)},audio:[]});window.__vaultQA='pending';const old=window.lyricVaultEvent;window.lyricVaultEvent=raw=>{const e=JSON.parse(raw);if(e.token==='987654321'){if(!e.ok){window.__vaultQA='save-failed';return}window.LyricVaultNative.read('987654322',String(e.data));return}if(e.token==='987654322'){try{window.__vaultQA=e.ok&&e.data===payload?'verified':'read-failed'}catch(x){window.__vaultQA='error'}return}old(raw)};window.LyricVaultNative.save('987654321',payload);return true})()");
            await(scene,"window.__vaultQA","\"verified\"");
            assertEquals("true",eval(scene,"(()=>{const existing={id:1,t:'Atual',x:'Preservar',d:1};const other={id:2,t:'Recuperada',x:'Verso',d:2};const s={getItem:k=>k==='ll'?JSON.stringify([existing]):null};const p=window.LyricVault.recoveryPlan(s,{ll:JSON.stringify([{...existing,x:'Antigo'},other])});return p.conflicts===1&&p.added===1&&JSON.parse(p.changes[0].next)[0].x==='Preservar'})()"));
        }
    }
}
