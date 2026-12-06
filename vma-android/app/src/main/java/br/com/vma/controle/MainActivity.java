package br.com.vma.controle;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;
import java.net.URI;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int CAMERA_REQUEST = 182;
    private static final int NAVY = Color.rgb(10, 34, 66);
    private static final int BLUE = Color.rgb(29, 97, 191);
    private FrameLayout root;
    private WebView web;
    private String currentUrl = "";
    private boolean pageFailed = false;
    private SharedPreferences prefs;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(NAVY);
        getWindow().setNavigationBarColor(NAVY);
        prefs = getSharedPreferences("vma_controle", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(245, 248, 252));
        setContentView(root);
        showHome(null);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable background(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }

    private TextView text(String value, float size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(size);
        v.setTextColor(color);
        if (bold) v.setTypeface(null, Typeface.BOLD);
        v.setGravity(Gravity.CENTER_HORIZONTAL);
        return v;
    }

    private Button button(String label, int bg, int fg) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(fg);
        b.setTextSize(16);
        b.setAllCaps(false);
        b.setTypeface(null, Typeface.BOLD);
        b.setBackground(background(bg, 12));
        b.setMinHeight(dp(55));
        return b;
    }

    private void add(LinearLayout col, View v, int top, int height) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                height > 0 ? dp(height) : ViewGroup.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(top);
        col.addView(v, params);
    }

    private void showHome(String failure) {
        if (web != null) {
            web.stopLoading();
            web.destroy();
            web = null;
        }
        currentUrl = "";
        root.removeAllViews();
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        root.addView(scroll, new FrameLayout.LayoutParams(-1,-1));
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(24), dp(34), dp(24), dp(26));
        scroll.addView(container);
        TextView mark = text("▦", 54, BLUE, true);
        add(container, mark, 0, 90);
        TextView title = text("VMA", 30, NAVY, true);
        add(container, title, 6, 44);
        TextView sub = text("CONTROLE DO PÚLPITO", 14, BLUE, true);
        add(container, sub, 0, 30);
        TextView desc = text("Controle a Bíblia, a Harpa, os Louvores e a EBD diretamente pelo celular.", 17, NAVY, false);
        desc.setLineSpacing(dp(4), 1f);
        add(container, desc, 28, 0);
        TextView instruction = text("Conecte o celular ao mesmo Wi-Fi do notebook da igreja. Depois, escaneie o QR Code exibido no programa VMA.", 15, Color.rgb(81, 102, 126), false);
        instruction.setLineSpacing(dp(4), 1f);
        add(container, instruction, 22, 0);
        if (failure != null) {
            TextView problem = text(failure, 14, Color.rgb(143, 39, 31), true);
            problem.setPadding(dp(12), dp(14), dp(12), dp(14));
            problem.setBackground(background(Color.rgb(255, 231, 225), 9));
            add(container, problem, 18, 0);
        }
        Button scan = button("▦  Ler QR Code da VMA", BLUE, Color.WHITE);
        add(container, scan, 36, 58);
        scan.setOnClickListener(v -> startScanner());
        String old = prefs.getString("last_url", "");
        if (!old.isEmpty() && isLocalUrl(old)) {
            Button reconnect = button("Reconectar ao notebook", Color.rgb(229, 238, 250), NAVY);
            add(container, reconnect, 12, 54);
            reconnect.setOnClickListener(v -> connect(old));
        }
        TextView foot = text("Sem cadastro e sem internet: a comunicação usa o Wi-Fi local da igreja. O notebook deve estar com a VMA aberta.", 12, Color.rgb(99, 120, 144), false);
        add(container, foot, 34, 0);
    }

    private void startScanner() {
        if (Build.VERSION.SDK_INT >= 23 &&
                checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
            return;
        }
        IntentIntegrator scanner = new IntentIntegrator(this);
        scanner.setDesiredBarcodeFormats(IntentIntegrator.QR_CODE);
        scanner.setPrompt("Aponte a câmera para o QR Code da VMA no notebook");
        scanner.setBeepEnabled(false);
        scanner.setBarcodeImageEnabled(false);
        scanner.setOrientationLocked(false);
        scanner.initiateScan();
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_REQUEST) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) startScanner();
            else Toast.makeText(this, "Permita o acesso à câmera para ler o QR Code.", Toast.LENGTH_LONG).show();
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        IntentResult result = IntentIntegrator.parseActivityResult(requestCode, resultCode, data);
        if (result != null) {
            if (result.getContents() == null) return;
            String url = result.getContents().trim();
            if (!isLocalUrl(url)) {
                new AlertDialog.Builder(this).setTitle("QR Code não reconhecido")
                        .setMessage("Escaneie o QR Code de conexão local exibido pela VMA no notebook da igreja.")
                        .setPositiveButton("Ler novamente", (d, which) -> startScanner())
                        .setNegativeButton("Fechar", null).show();
                return;
            }
            prefs.edit().putString("last_url", url).apply();
            connect(url);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private boolean isLocalUrl(String value) {
        try {
            URI u = new URI(value);
            String scheme = u.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return false;
            String host = u.getHost();
            if (host == null || u.getRawUserInfo() != null || u.getPort() > 65535) return false;
            host = host.toLowerCase(Locale.ROOT);
            if (host.endsWith(".local") || host.endsWith(".lan")) return true;
            if (host.startsWith("192.168.") || host.startsWith("10.") || host.startsWith("169.254.")) return true;
            if (host.startsWith("172.")) {
                String[] ip = host.split("\\.");
                if (ip.length == 4) {
                    int second = Integer.parseInt(ip[1]);
                    if (second >= 16 && second <= 31) return true;
                }
            }
            return host.startsWith("[fe80:") || host.startsWith("[fd") || host.startsWith("[fc");
        } catch (Exception ignored) { return false; }
    }

    private void connect(String url) {
        if (!isLocalUrl(url)) { showHome("Endereço inválido. Leia o QR Code novamente."); return; }
        currentUrl = url;
        pageFailed = false;
        root.removeAllViews();
        FrameLayout frame = new FrameLayout(this);
        root.addView(frame, new FrameLayout.LayoutParams(-1, -1));
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        WebView.setWebContentsDebuggingEnabled(false);
        ProgressBar progress = new ProgressBar(this);
        FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(dp(40), dp(40), Gravity.CENTER);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        frame.addView(progress, pp);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                URI uri;
                try { uri = new URI(request.getUrl().toString()); } catch (Exception ex) { return true; }
                try {
                    URI current = new URI(currentUrl);
                    return !current.getHost().equalsIgnoreCase(uri.getHost()) || !isLocalUrl(uri.toString());
                } catch (Exception ex) { return true; }
            }
            @Override public void onPageFinished(WebView view, String finished) {
                progress.setVisibility(View.GONE);
                if (!pageFailed) prefs.edit().putString("last_url", currentUrl).apply();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, android.webkit.WebResourceError error) {
                if (req.isForMainFrame() && !pageFailed) {
                    pageFailed = true;
                    runOnUiThread(() -> showHome("Não foi possível conectar à VMA. Confira o Wi-Fi, mantenha o programa aberto no notebook e leia o QR Code novamente."));
                }
            }
        });
        web.loadUrl(url);
    }

    @Override public void onBackPressed() {
        if (web != null) {
            if (web.canGoBack()) {
                web.goBack();
            } else {
                new AlertDialog.Builder(this).setTitle("Controle da VMA")
                        .setItems(new String[]{"Continuar no controle", "Ler outro QR Code", "Desconectar"}, (dialog, which) -> {
                            if (which == 1) startScanner();
                            if (which == 2) showHome(null);
                        }).show();
            }
        } else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
