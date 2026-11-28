package com.lyriclab.efg;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {

    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private static final int REQ_AUDIO = 11;
    private static final int REQ_FILE = 12;

    private WebView web;
    private UpdateManager updater;
    private LyricVoice voice;
    private VocalFileBridge vocalFile;
    private ArchiveBridge archive;
    private VaultBridge vault;
    private EfgConnectBridge connectBridge;
    private String pendingBackup;
    private String pendingMime;
    private static final int REQ_BACKUP = 13;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> fileCallback;

    private int themeBg = Color.parseColor("#103343"), themeFg = Color.parseColor("#e6eff4"), themeAccent = Color.parseColor("#4fb0d8"), themeButton = Color.BLACK;
    private String themeFont = "sans-serif";
    private float themeSize = 16;
    private int themeRadius = 12;
    private int colorOr(String value, int fallback) {
        try { return Color.parseColor(value); } catch (Exception e) { return fallback; }
    }
    private int dp(float n) { return (int)(n * getResources().getDisplayMetrics().density + .5f); }
    private android.graphics.drawable.GradientDrawable shape(int color, int radius) {
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(color); d.setCornerRadius(dp(radius)); return d;
    }
    private void showMessage(String message, android.webkit.JsResult result, boolean confirm) {
        android.app.Dialog dialog = new android.app.Dialog(this);
        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        root.setPadding(dp(20),dp(18),dp(20),dp(16));
        root.setBackground(shape(themeBg, Math.max(8,themeRadius)));
        android.graphics.Typeface font = android.graphics.Typeface.create(themeFont, android.graphics.Typeface.NORMAL);
        android.widget.TextView title = new android.widget.TextView(this);
        title.setText(confirm ? "Confirmar operação" : "LyricLab | EFG");
        title.setTextColor(themeAccent); title.setTextSize(themeSize+2);
        title.setTypeface(font,android.graphics.Typeface.BOLD); root.addView(title);
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        android.widget.TextView body = new android.widget.TextView(this);
        body.setText(message); body.setTextColor(themeFg); body.setTextSize(themeSize); body.setTypeface(font);
        body.setPadding(0,dp(12),0,dp(12)); scroll.addView(body);
        int height = Math.min(dp(280), getResources().getDisplayMetrics().heightPixels/3);
        root.addView(scroll,new android.widget.LinearLayout.LayoutParams(-1,-2));
        scroll.post(() -> { if(scroll.getHeight()>height){scroll.getLayoutParams().height=height;scroll.requestLayout();} });
        android.widget.LinearLayout buttons = new android.widget.LinearLayout(this);
        buttons.setGravity(android.view.Gravity.END); root.addView(buttons);
        java.util.concurrent.atomic.AtomicBoolean settled = new java.util.concurrent.atomic.AtomicBoolean();
        if(confirm) {
            android.widget.Button cancel = new android.widget.Button(this);
            cancel.setText("Cancelar"); cancel.setTextColor(themeFg); cancel.setTypeface(font);
            cancel.setBackground(shape(themeBg,8)); buttons.addView(cancel);
            cancel.setOnClickListener(v->{if(settled.compareAndSet(false,true))result.cancel();dialog.dismiss();});
        }
        android.widget.Button ok = new android.widget.Button(this);
        ok.setText(confirm?"Confirmar":"OK"); ok.setTextColor(themeButton); ok.setTypeface(font);
        ok.setBackground(shape(themeAccent,8)); buttons.addView(ok);
        ok.setOnClickListener(v->{if(settled.compareAndSet(false,true))result.confirm();dialog.dismiss();});
        dialog.setOnDismissListener(d->{if(settled.compareAndSet(false,true)){if(confirm)result.cancel();else result.confirm();}});
        dialog.setContentView(root); dialog.show();
        if(dialog.getWindow()!=null){dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);dialog.getWindow().setLayout(Math.min(dp(420),getResources().getDisplayMetrics().widthPixels-dp(40)),-2);}
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#0b2530"));
        getWindow().setNavigationBarColor(Color.parseColor("#0b2530"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b2530"));
        setContentView(web, new android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        updater = new UpdateManager(this, web);
        web.addJavascriptInterface(updater, "LyricUpdater");
        voice = new LyricVoice(this, web);
        web.addJavascriptInterface(voice, "LyricVoice");
        vocalFile = new VocalFileBridge(this, web);
        web.addJavascriptInterface(vocalFile, "LyricVocalFile");
        archive = new ArchiveBridge(this, web);
        web.addJavascriptInterface(archive, "LyricArchiveNative");
        vault = new VaultBridge(this, web);
        web.addJavascriptInterface(vault, "LyricVaultNative");
        connectBridge = new EfgConnectBridge(this, web);
        web.addJavascriptInterface(connectBridge, "EfgConnectNative");

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        // App interface uses the device viewport, not browser pinch zoom.
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void save(String payload) {
                saveText(payload, "application/json", "LyricLab-backup.json");
            }
            @android.webkit.JavascriptInterface
            public void saveText(String payload, String mime, String filename) {
                runOnUiThread(() -> {
                    if (!HOME.equals(web.getUrl())) return;
                    if (payload == null || payload.length() > 30000000 || pendingBackup != null || !ExportPolicy.accepts(mime,filename)) {
                        android.widget.Toast.makeText(MainActivity.this, "Exportação não iniciada: formato, tamanho ou operação pendente.", android.widget.Toast.LENGTH_LONG).show();
                        return;
                    }
                    pendingBackup = payload;
                    pendingMime = mime;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(mime);
                    intent.putExtra(Intent.EXTRA_TITLE, filename);
                    try { startActivityForResult(intent, REQ_BACKUP); }
                    catch (Exception e) { pendingBackup = null; pendingMime = null; android.widget.Toast.makeText(MainActivity.this, "Não foi possível abrir o seletor de arquivos.", android.widget.Toast.LENGTH_LONG).show(); }
                });
            }
        }, "LyricBackup");

        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public String readDoc(String encoded) {
                org.json.JSONObject result = new org.json.JSONObject();
                try {
                    if (encoded == null || encoded.length() > 14000000) throw new java.io.IOException("Documento excede o limite");
                    byte[] bytes = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
                    if (bytes.length > 10 * 1024 * 1024) throw new java.io.IOException("Documento excede o limite");
                    result.put("text", LegacyDocReader.read(bytes));
                } catch (Exception e) {
                    try { result.put("error", "DOC incompatível ou inválido"); } catch (Exception ignored) {}
                }
                return result.toString();
            }
        }, "LyricDoc");

        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) { if (vocalFile != null) vocalFile.page(url); if(connectBridge!=null)connectBridge.notifyReturn(); super.onPageFinished(view,url); }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl();
                if (OfflinePolicy.asset(u.getScheme(),u.getHost(),u.getPort(),u.getUserInfo(),u.getPath())) {
                    WebResourceResponse response=loader.shouldInterceptRequest(u);
                    if(response!=null)return response;
                }
                return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOME.equals(u.toString()) && request.isForMainFrame()) return false;
                if (request.isForMainFrame() && request.hasGesture() && OfflinePolicy.externalLink(u.getScheme(),u.getHost(),u.getUserInfo())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void apply(String bg,String fg,String accent,String button,String font,float size,int radius) {
                runOnUiThread(()->{
                    themeBg=colorOr(bg,themeBg); themeFg=colorOr(fg,themeFg);
                    themeAccent=colorOr(accent,themeAccent); themeButton=colorOr(button,themeButton);
                    themeFont=font==null?"sans-serif":font.split(",")[0].replace("\"","").replace("'","").trim();
                    themeSize=Math.max(12,Math.min(24,size)); themeRadius=Math.max(0,Math.min(24,radius));
                });
            }
        },"LyricDialogTheme");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView view,String url,String message,android.webkit.JsResult result) {
                showMessage(message,result,false); return true;
            }
            @Override public boolean onJsConfirm(WebView view,String url,String message,android.webkit.JsResult result) {
                showMessage(message,result,true); return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        boolean wantsAudio = false;
                        for (String r : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                                wantsAudio = true;
                            }
                        }
                        if (!wantsAudio || !"https".equals(request.getOrigin().getScheme()) || !"appassets.androidplatform.net".equals(request.getOrigin().getHost()) || !HOME.equals(web.getUrl())) {
                            request.deny();
                            return;
                        }
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                        } else {
                            if (pendingPermission != null) { request.deny(); return; }
                            pendingPermission = request;
                            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_AUDIO);
                        }
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingPermission == request) pendingPermission = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                try {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    picker.setType("*/*");
                    startActivityForResult(picker, REQ_FILE);
                } catch (Exception e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    return true;
                }
                return true;
            }
        });

        // Reload local document rather than restore a stale browser viewport/scale.
        // Compositions and preferences remain in persistent local storage.
        web.loadUrl(HOME);
        if(connectBridge!=null)connectBridge.receive(getIntent());
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == LyricVoice.PERMISSION && voice != null) {
            voice.permissionResult(grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED);
            return;
        }
        if (requestCode == REQ_AUDIO && pendingPermission != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED && HOME.equals(web.getUrl())) {
                pendingPermission.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                pendingPermission.deny();
            }
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == ArchiveBridge.REQUEST) { if (archive != null) archive.result(resultCode, data); return; }
        if (requestCode == REQ_BACKUP) {
            String payload = pendingBackup;
            String mime = pendingMime;
            pendingMime = null;
            pendingBackup = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && payload != null) {
                try (java.io.OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (out == null) throw new java.io.IOException("Sem acesso");
                    if ("application/vnd.openxmlformats-officedocument.wordprocessingml.document".equals(mime)) writeDocx(out, payload);
                    else out.write(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    android.widget.Toast.makeText(this, "Backup exportado", android.widget.Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    android.widget.Toast.makeText(this, "Falha ao exportar backup", android.widget.Toast.LENGTH_LONG).show();
                }
            }
            return;
        }
        if (requestCode == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    private static String xml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
    private static void zipPart(java.util.zip.ZipOutputStream zip, String name, String body) throws java.io.IOException {
        zip.putNextEntry(new java.util.zip.ZipEntry(name));
        zip.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        zip.closeEntry();
    }
    private static void writeDocx(java.io.OutputStream out, String payload) throws Exception {
        org.json.JSONArray entries = new org.json.JSONArray(payload);
        StringBuilder body = new StringBuilder();
        for (int i=0;i<entries.length();i++) {
            org.json.JSONObject e=entries.getJSONObject(i);
            if(i>0) body.append("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>");
            body.append("<w:p><w:r><w:rPr><w:b/><w:sz w:val=\"32\"/></w:rPr><w:t xml:space=\"preserve\">").append(xml(e.getString("title"))).append("</w:t></w:r></w:p>");
            for(String line:e.getString("text").split("\\r\\n|\\n|\\r",-1)) {
                body.append("<w:p><w:r>");
                String[] parts=line.split("\\t",-1);
                for(int j=0;j<parts.length;j++){if(j>0)body.append("<w:tab/>");body.append("<w:t xml:space=\"preserve\">").append(xml(parts[j])).append("</w:t>");}
                body.append("</w:r></w:p>");
            }
        }
        try(java.util.zip.ZipOutputStream zip=new java.util.zip.ZipOutputStream(out)){
            zipPart(zip,"[Content_Types].xml","<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>");
            zipPart(zip,"_rels/.rels","<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
            zipPart(zip,"word/document.xml","<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"+body+"<w:sectPr/></w:body></w:document>");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        // Do not persist browser scale/history; app data is saved separately.
    }

    @Override
    protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(connectBridge!=null)connectBridge.receive(intent);}

    @Override
    protected void onResume() {
        super.onResume();
        if (updater != null) updater.resume();
        if(connectBridge!=null)connectBridge.notifyReturn();
    }

    @Override
    protected void onPause() {
        if (voice != null) voice.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (updater != null) updater.close();
        if (voice != null) voice.close();
        if (vocalFile != null) vocalFile.close();
        if (archive != null) archive.close();
        if (vault != null) vault.close();
        if (connectBridge != null) connectBridge.close();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        String js = "(function(){try{"
                + "if(window.lyricChoiceBack&&window.lyricChoiceBack())return 1;"
                + "if(window.lyricVoiceBack&&window.lyricVoiceBack())return 1;"
                + "var m=document.querySelector('dialog[open]');if(m){m.close();return 1;}"
                + "if(document.getElementById('md')&&typeof mx==='function'){mx();return 1;}"
                + "if(typeof diaroClose===\'function\'&&diaroClose())return 1;"
                + "if(typeof cur!=='undefined'&&cur){done();return 1}"
                + "if(typeof dr!=='undefined'&&dr){dw(0);return 1}"
                + "if(typeof azw!=='undefined'&&azw){azw=null;draw();return 1}"
                + "if(typeof tab!=='undefined'&&tab!=='inicio'){go('inicio');return 1}"
                + "}catch(e){}return 0})()";
        web.evaluateJavascript(js, new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (!"1".equals(value)) {
                    finish();
                }
            }
        });
    }
}
