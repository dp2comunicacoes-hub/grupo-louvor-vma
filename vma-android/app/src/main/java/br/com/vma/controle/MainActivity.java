package br.com.vma.controle;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int CAMERA_PERMISSION = 24;
    private static final String HOME_URL = "https://appassets.androidplatform.net/assets/index.html";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;
    private WebViewAssetLoader loader;
    private String baseUrl = "";
    private String accessKey = "";
    private boolean connected = false;
    private String lastUrl = "";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(9,36,67));
        getWindow().setNavigationBarColor(Color.rgb(9,36,67));
        web = new WebView(this);
        setContentView(web);
        loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        web.addJavascriptInterface(new Bridge(), "VMAAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME_URL.equals(request.getUrl().toString());
            }
        });
        WebView.setWebContentsDebuggingEnabled(false);
        web.loadUrl(HOME_URL);
    }
    private void js(String expr) {
        ui.post(() -> { if (web != null) web.evaluateJavascript(expr, null); });
    }
    private void alert(String message) {
        ui.post(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }
    private static String quoted(String s) { return JSONObject.quote(s == null ? "" : s); }
    private static String localBase(String scanned) throws Exception {
        URI u = new URI(scanned);
        String scheme = u.getScheme(), host = u.getHost();
        if (host == null || scheme == null) throw new Exception("QR Code não contém endereço válido.");
        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) throw new Exception("Endereço deve usar HTTP ou HTTPS.");
        if (u.getUserInfo() != null || u.getPort() <= 0 || u.getPort() > 65535) throw new Exception("QR Code deve apontar para a porta local da VMA.");
        String hostname = host.toLowerCase(java.util.Locale.ROOT);
        boolean permitted = hostname.endsWith(".local") || hostname.endsWith(".lan");
        if (!permitted) {
            try {
                InetAddress a = InetAddress.getByName(host);
                permitted = a.isSiteLocalAddress() || a.isLinkLocalAddress();
            } catch (Exception ignored) { }
        }
        if (!permitted) throw new Exception("O QR Code precisa apontar para um endereço local do Wi-Fi da igreja.");
        return scheme.toLowerCase(java.util.Locale.ROOT) + "://" + host + ":" + u.getPort();
    }

    private void beginScan() {
        if (android.os.Build.VERSION.SDK_INT >= 23 &&
            checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION);
            return;
        }
        try {
            IntentIntegrator scanner = new IntentIntegrator(this);
            scanner.setCaptureActivity(ScanActivity.class);
            scanner.setDesiredBarcodeFormats(IntentIntegrator.QR_CODE);
            scanner.setPrompt("Aponte para o QR Code da VMA no notebook");
            scanner.setBeepEnabled(false);
            scanner.setBarcodeImageEnabled(false);
            scanner.setOrientationLocked(true);
            scanner.initiateScan();
        } catch (Exception e) {
            alert("Não foi possível abrir a câmera: " + e.getMessage());
        }
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(requestCode, permissions, grants);
        if (requestCode == CAMERA_PERMISSION) {
            if (grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED) beginScan();
            else alert("Autorize a câmera nas configurações do Android para escanear o QR.");
        }
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        IntentResult result = IntentIntegrator.parseActivityResult(requestCode, resultCode, data);
        if (result != null) {
            if (result.getContents() != null) {
                String scanned = result.getContents().trim();
                js("window.onQrScanned("+quoted(scanned)+")");
                connect(scanned);
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }
    private void connect(String scanned) {
        worker.execute(() -> {
            try {
                String base = localBase(scanned);
                URI u = new URI(scanned);
                String query = u.getRawQuery() == null ? "" : u.getRawQuery();
                String key = "";
                for (String part : query.split("&")) {
                    int idx = part.indexOf('=');
                    if (idx > 0 && part.substring(0,idx).equals("k")) {
                        key = java.net.URLDecoder.decode(part.substring(idx+1), "UTF-8");
                        break;
                    }
                }
                if (key.isEmpty()) throw new Exception("QR Code sem chave de sessão. Gere o QR novamente na VMA.");
                String qs = "?k="+URLEncoder.encode(key, "UTF-8");
                JSONObject hello = fetch(base+"/api/client/hello"+qs, null);
                JSONObject snapshot = fetch(base+"/api/client/snapshot"+qs, null);
                baseUrl = base;
                accessKey = key;
                lastUrl = scanned;
                connected = true;
                JSONObject out = new JSONObject();
                out.put("connected", true);
                out.put("label", u.getHost());
                if (snapshot.has("data") && !snapshot.isNull("data")) out.put("data", snapshot.get("data"));
                js("window.onRemoteReady("+out.toString()+")");
            } catch (Exception e) {
                connected = false;
                JSONObject feedback = new JSONObject();
                try { feedback.put("ok", false); feedback.put("disconnected",true); feedback.put("error", e.getMessage()); }
                catch(Exception ignored){}
                js("window.onRemoteFeedback("+feedback.toString()+")");
            }
        });
    }
    private static JSONObject fetch(String url, String postJson) throws Exception {
        HttpURLConnection conn=(HttpURLConnection)new URL(url).openConnection();
        conn.setConnectTimeout(5500);
        conn.setReadTimeout(6500);
        conn.setUseCaches(false);
        if (postJson != null) {
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type","application/json; charset=UTF-8");
            try(OutputStream out=conn.getOutputStream()){out.write(postJson.getBytes(StandardCharsets.UTF_8));}
        }
        try {
            int status = conn.getResponseCode();
            InputStream raw = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (raw == null) throw new Exception("Servidor respondeu HTTP "+status);
            String text;
            try(InputStream in=raw; ByteArrayOutputStream buffer=new ByteArrayOutputStream()) {
                byte[] chunk=new byte[8192];int n;
                while((n=in.read(chunk))!=-1)buffer.write(chunk,0,n);
                text=new String(buffer.toByteArray(), StandardCharsets.UTF_8);
            }
            JSONObject obj = new JSONObject(text);
            if(status>=400)throw new Exception(obj.optString("error","HTTP "+status));
            return obj;
        } finally { conn.disconnect(); }
    }
    private void send(String commandJson) {
        if (!connected) {alert("Para projetar, conecte pelo QR Code da VMA.");return;}
        final String base = baseUrl;
        final String key = accessKey;
        worker.execute(() -> {
            JSONObject feedback = new JSONObject();
            try {
                JSONObject command = new JSONObject(commandJson);
                String action=command.optString("action");
                if (!"select".equals(action)&&!"next".equals(action)&&!"prev".equals(action)&&!"stop".equals(action))
                    throw new Exception("Comando não permitido.");
                JSONObject posted=fetch(base+"/api/client/command?k="+URLEncoder.encode(key,"UTF-8"),command.toString());
                String id=posted.optString("id", "");
                if(!id.isEmpty()){
                    boolean received = false;
                    for(int i=0;i<15;i++){
                        Thread.sleep(300);
                        JSONObject result=fetch(base+"/api/client/result/"+URLEncoder.encode(id,"UTF-8")+"?k="+URLEncoder.encode(key,"UTF-8"),null);
                        if(result.optBoolean("done",false)){
                            if(!result.optBoolean("ok",false))throw new Exception(result.optString("error","Comando não projetado"));
                            received = true;break;
                        }
                    }
                    if (!received) throw new Exception("O notebook não confirmou a projeção. Verifique se a VMA continua aberta.");
                }
                feedback.put("ok",true);
            } catch(Exception e){
                try {feedback.put("ok",false);feedback.put("error",e.getMessage());}
                catch(Exception ignored){}
            }
            js("window.onRemoteFeedback("+feedback.toString()+")");
        });
    }
    public class Bridge {
        @JavascriptInterface public void scanQRCode() {ui.post(() -> beginScan());}
        @JavascriptInterface public void sendCommand(String data) {send(data);}
        @JavascriptInterface public void reconnect() {
            if (!lastUrl.isEmpty()) connect(lastUrl);
        }
    }
    @Override public void onBackPressed() {
        if(web!=null) {
            js("if(document.getElementById('reader')&&!document.getElementById('reader').hidden){document.getElementById('back').click()}else if(document.getElementById('list')){if(window.onRemoteFeedback)window.onRemoteFeedback({ok:true})}");
        } else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        worker.shutdownNow();
        if(web!=null){web.destroy();web=null;}
        super.onDestroy();
    }
}
