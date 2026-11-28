package com.lyriclab.efg;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;
import java.util.ArrayList;

public final class LyricVoice {
    public static final int PERMISSION=41;
    private static final String HOME="https://appassets.androidplatform.net/assets/index.html";
    private final Activity activity;
    private final WebView web;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private boolean active, listening, finishing, awaitingPermission, closed;
    private int epoch, session, failures;
    private String partial="";
    public LyricVoice(Activity a,WebView w){activity=a;web=w;}
    private boolean localPage(){return !closed&&!activity.isFinishing()&&HOME.equals(web.getUrl());}
    private boolean supported(){return Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);}
    private void send(String type,String value){
        if(!localPage())return;
        try{
            JSONObject o=new JSONObject().put("type",type).put("text",value==null?"":value).put("session",session);
            web.evaluateJavascript("window.lyricVoiceEvent&&window.lyricVoiceEvent("+JSONObject.quote(o.toString())+")",null);
        }catch(Exception ignored){}
    }
    private Intent request(){
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"pt-BR")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
    }
    @JavascriptInterface public void start(int id){activity.runOnUiThread(()->{
        if(!localPage())return;
        cancelInternal(false);session=id;failures=0;
        if(!supported()){send("error","Reconhecimento local indisponível. É necessário Android 12 ou superior com serviço de voz local compatível.");return;}
        if(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            awaitingPermission=true;send("permission","Autorize o microfone para ditar.");
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},PERMISSION);return;
        }
        begin();
    });}
    public void permissionResult(boolean granted){
        if(!awaitingPermission)return;awaitingPermission=false;
        if(granted&&localPage())begin();else send("error","Permissão do microfone não concedida.");
    }
    private void begin(){
        if(!localPage())return;
        active=true;finishing=false;failures=0;
        try{
            recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
            final int token=++epoch;
            recognizer.setRecognitionListener(new RecognitionListener(){
                private boolean valid(){return token==epoch&&recognizer!=null&&(active||finishing);}
                @Override public void onReadyForSpeech(Bundle b){if(valid())send("listening","");}
                @Override public void onBeginningOfSpeech(){if(valid())send("speaking","");}
                @Override public void onRmsChanged(float rms){}
                @Override public void onBufferReceived(byte[] b){}
                @Override public void onEndOfSpeech(){if(valid())send("processing","");}
                @Override public void onPartialResults(Bundle b){if(valid()){partial=best(b);send("partial",partial);}}
                @Override public void onResults(Bundle b){
                    if(!valid())return;listening=false;String text=best(b);partial="";
                    if(!text.isEmpty()){failures=0;send("final",text);}
                    if(finishing){cancelInternal(true);return;}
                    restart(token,350);
                }
                @Override public void onError(int error){
                    if(!valid())return;listening=false;
                    if(finishing){if(!partial.isEmpty())send("unconfirmed",partial);cancelInternal(true);return;}
                    if(error==SpeechRecognizer.ERROR_NO_MATCH||error==SpeechRecognizer.ERROR_SPEECH_TIMEOUT||error==SpeechRecognizer.ERROR_RECOGNIZER_BUSY){
                        if(!partial.isEmpty())send("unconfirmed",partial);partial="";
                        if(++failures<=3){send("waiting","Faça uma pausa e continue falando.");restart(token,700);return;}
                    }
                    if(!partial.isEmpty())send("unconfirmed",partial);
                    String msg=(error==12||error==13)?"Português brasileiro não está disponível localmente. Prepare o idioma offline e tente novamente.":"Ditado interrompido (código "+error+"). Toque em iniciar para tentar novamente.";
                    cancelInternal(false);send("error",msg);
                }
                @Override public void onEvent(int t,Bundle b){}
            });
            listen();
        }catch(Exception e){cancelInternal(false);send("error","Não foi possível iniciar o reconhecimento local.");}
    }
    private String best(Bundle b){if(b==null)return "";ArrayList<String> a=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);return a==null||a.isEmpty()||a.get(0)==null?"":a.get(0).trim();}
    private void restart(int token,long delay){handler.postDelayed(()->{if(token==epoch&&active&&!finishing&&localPage())listen();},delay);}
    private void listen(){
        if(!active||finishing||recognizer==null||!localPage())return;
        try{partial="";listening=true;send("starting","");recognizer.startListening(request());}
        catch(Exception e){cancelInternal(false);send("error","O serviço local de voz não respondeu.");}
    }
    @JavascriptInterface public void stop(int id){activity.runOnUiThread(()->{
        if(id!=session)return;awaitingPermission=false;
        if(recognizer==null||!listening){cancelInternal(true);return;}
        active=false;finishing=true;send("processing","");
        final int token=epoch;
        try{recognizer.stopListening();handler.postDelayed(()->{if(token==epoch&&finishing){if(!partial.isEmpty())send("unconfirmed",partial);cancelInternal(true);}},4500);}
        catch(Exception e){if(!partial.isEmpty())send("unconfirmed",partial);cancelInternal(true);}
    });}
    @JavascriptInterface public void cancel(int id){activity.runOnUiThread(()->{if(id==session)cancelInternal(true);});}
    @JavascriptInterface public void prepareLanguage(){activity.runOnUiThread(()->{
        if(!localPage()||active||finishing||awaitingPermission)return;
        if(Build.VERSION.SDK_INT<33||!supported()){send("model","Prepare o português brasileiro nas configurações do reconhecimento de voz do Android.");return;}
        SpeechRecognizer model=null;
        try{model=SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);model.triggerModelDownload(request());
            final SpeechRecognizer m=model;handler.postDelayed(()->{try{m.destroy();}catch(Exception ignored){}},15000);
            send("model","Solicitação de preparação enviada ao Android. Pode exigir internet e confirmação. Tente o ditado novamente depois.");
        }catch(Exception e){if(model!=null)model.destroy();send("model","Não foi possível solicitar o idioma. Verifique as configurações de voz offline do Android.");}
    });}
    public void pause(){if(active||finishing){if(!partial.isEmpty())send("unconfirmed",partial);cancelInternal(true);} }
    public void close(){cancelInternal(false);closed=true;handler.removeCallbacksAndMessages(null);}
    private void cancelInternal(boolean notify){
        ++epoch;active=false;finishing=false;listening=false;awaitingPermission=false;partial="";
        if(recognizer!=null){try{recognizer.cancel();recognizer.destroy();}catch(Exception ignored){}recognizer=null;}
        if(notify)send("stopped","");
    }
}
