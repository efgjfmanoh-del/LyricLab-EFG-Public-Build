package com.lyriclab.efg.qa;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import android.view.ViewGroup;
import androidx.webkit.WebViewAssetLoader;

public final class MainActivity extends Activity {
 private static final String HOME="https://appassets.androidplatform.net/assets/index.html";
 private WebView web; private UpdateCenter updates; private ValueCallback<Uri[]> chooser;
 private static final int PICK=41;
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xff0c121a);
  FrameLayout frame=new FrameLayout(this);updates=new UpdateCenter(this,frame);
  root.addView(updates.badge,new LinearLayout.LayoutParams(-1,-2));
  web=new WebView(this);web.setBackgroundColor(0xff0c121a);
  WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setBlockNetworkLoads(true);
  WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){return loader.shouldInterceptRequest(r.getUrl());}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !HOME.equals(r.getUrl().toString());}
   @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){frame.removeView(v);v.destroy();web=null;TextView t=new TextView(MainActivity.this);t.setText("O editor foi interrompido. Reabra o aplicativo de teste.");t.setTextColor(0xffffffff);frame.addView(t);return true;}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=callback;
    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("audio/*");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    try{startActivityForResult(i,PICK);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;}return true;
   }
  });
  web.setDownloadListener((url,userAgent,contentDisposition,mimeType,contentLength)->Toast.makeText(this,"Exportação de arquivo Android ainda em validação.",Toast.LENGTH_LONG).show());
  frame.addView(web,new FrameLayout.LayoutParams(-1,-1));root.addView(frame,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(req==PICK&&chooser!=null){chooser.onReceiveValue(result==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);chooser=null;}}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();if(updates!=null)updates.resume();}
 @Override protected void onPause(){if(web!=null)web.onPause();if(updates!=null)updates.pause();super.onPause();}
 @Override protected void onDestroy(){if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}if(updates!=null){updates.close();updates=null;}if(web!=null){((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}super.onDestroy();}
}
