package br.com.mise.print.freneze;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.provider.Settings;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PrintActivity extends Activity {
    private static final String ORIGIN = "https://mise-backoffice-nine.vercel.app";
    private static final String START_PATH = "/etiquetas";
    private static final String LEGACY_PRINT_PATH = "/mise-print/freneze";
    private static final String PRINTER_ADDRESS = "printer_address";
    private static final int BLUETOOTH_PERMISSION = 1;
    private static final int ENABLE_BLUETOOTH = 2;
    private static final int CHOOSE_FILE = 3;
    // Bluetooth Classic Serial Port Profile used by TSPL printers.
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");

    private final ExecutorService printerWorker = Executors.newSingleThreadExecutor();
    private WebView webView;
    private Button printerButton;
    private String labelPrintPolicy;
    private ValueCallback<Uri[]> fileSelection;
    private boolean printing;
    private boolean choosingPrinter;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff161812);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(
                    android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()
                );
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            }
            return insets;
        });

        LinearLayout toolbar = new LinearLayout(this);
        root.addView(toolbar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        toolbar.addView(toolbarButton("Etiquetas", () -> openModule(START_PATH)));
        toolbar.addView(toolbarButton("Carrinho", () -> openModule("/etiquetas/carrinho")));
        printerButton = toolbarButton("Selecionar impressora", this::configurePrinter);
        printerButton.setSingleLine(true);
        printerButton.setEllipsize(android.text.TextUtils.TruncateAt.END);
        toolbar.addView(printerButton, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        labelPrintPolicy = loadLabelPrintPolicy();
        webView = createWebView();
        webView.getSettings().setSupportMultipleWindows(true);
        root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if ("miseprint".equals(url.getScheme())) {
                    if (isPrintScreen()) handlePrintLink(url.toString());
                    return true;
                }
                if (trustedOrigin(url)) return false;
                return openOutsideApp(request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (trustedOrigin(Uri.parse(url)) && labelPrintPolicy != null) {
                    view.evaluateJavascript(labelPrintPolicy, null);
                }
                refreshPrinterState();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || !trustedOrigin(request.getUrl())) return;
                new AlertDialog.Builder(PrintActivity.this)
                    .setMessage("Não foi possível carregar o MISE. Confira a internet e tente novamente.")
                    .setPositiveButton("Tentar novamente", (dialog, which) -> view.loadUrl(request.getUrl().toString()))
                    .setNegativeButton("Fechar", null)
                    .show();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = callback;
                try {
                    startActivityForResult(params.createIntent(), CHOOSE_FILE);
                } catch (android.content.ActivityNotFoundException error) {
                    fileSelection.onReceiveValue(null);
                    fileSelection = null;
                }
                return true;
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean userGesture, Message result) {
                if (!userGesture) return false;
                showPopup(result);
                return true;
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "MisePrinter", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, isMainFrame, reply) -> {
                    if (!isMainFrame || !trustedOrigin(sourceOrigin) || !isPrintScreen()) return;
                    if ("configure".equals(message.getData())) configurePrinter();
                    else if ("status".equals(message.getData())) refreshPrinterState();
                });
            WebViewCompat.addWebMessageListener(webView, "MisePrint", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, isMainFrame, reply) -> {
                    if (!isMainFrame || !trustedOrigin(sourceOrigin) || !isPrintScreen()) return;
                    String encoded = message.getData();
                    if (encoded == null || encoded.length() > 8192) return;
                    try {
                        byte[] data = Base64.decode(encoded, Base64.DEFAULT);
                        if (data.length != 0) requestPrint(data);
                    } catch (IllegalArgumentException error) {
                        showMessage("Não foi possível ler a etiqueta.");
                    }
                });
        }
        if (state == null || webView.restoreState(state) == null) webView.loadUrl(ORIGIN + START_PATH);
    }

    private Button toolbarButton(String title, Runnable action) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setMinHeight(Math.round(44 * getResources().getDisplayMetrics().density));
        button.setText(title);
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private void openModule(String path) {
        Uri current = Uri.parse(webView.getUrl() == null ? "" : webView.getUrl());
        if ("/login".equals(current.getPath()) || "/pin-login".equals(current.getPath())) return;
        webView.loadUrl(ORIGIN + path);
    }

    private WebView createWebView() {
        WebView view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        return view;
    }

    private boolean openOutsideApp(WebResourceRequest request) {
        Uri url = request.getUrl();
        if (request.hasGesture() && "https".equals(url.getScheme())) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (android.content.ActivityNotFoundException error) {
                showMessage("Não foi possível abrir este link.");
            }
        }
        return true;
    }

    private void showPopup(Message result) {
        WebView popup = createWebView();
        Dialog dialog = new Dialog(this, android.R.style.Theme_Material_NoActionBar);
        popup.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame() || trustedOrigin(request.getUrl()) ||
                    "about:blank".equals(request.getUrl().toString())) return false;
                return openOutsideApp(request);
            }
        });
        popup.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onCloseWindow(WebView window) {
                dialog.dismiss();
            }
        });
        dialog.setContentView(popup);
        dialog.setOnDismissListener(ignored -> popup.destroy());
        ((WebView.WebViewTransport) result.obj).setWebView(popup);
        result.sendToTarget();
        dialog.show();
    }

    private String loadLabelPrintPolicy() {
        try (InputStream stream = getAssets().open("native-label-print.js");
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            for (int size; (size = stream.read(buffer)) != -1;) bytes.write(buffer, 0, size);
            return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException error) {
            return null;
        }
    }

    private boolean isPrintScreen() {
        String current = webView.getUrl();
        if (current == null) return false;
        Uri url = Uri.parse(current);
        String path = url.getPath();
        return trustedOrigin(url) && path != null &&
            (path.equals(LEGACY_PRINT_PATH) || path.equals("/etiquetas") || path.startsWith("/etiquetas/") ||
                path.equals("/validades") || path.startsWith("/validades/"));
    }

    private static boolean trustedOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && "mise-backoffice-nine.vercel.app".equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private void handlePrintLink(String url) {
        try {
            PrintCommand command = PrintCommand.parse(url);
            if (command.clearQueue) {
                showMessage(printing ? "Impressão em andamento. Confira a saída na impressora."
                    : "Não há trabalhos pendentes no app. A impressora pode ter etiquetas já recebidas.");
            } else {
                requestPrint(command.bytes);
            }
        } catch (IllegalArgumentException error) {
            showMessage("Não foi possível ler o lote de etiquetas.");
        }
    }

    private void requestPrint(byte[] data) {
        if (printing || choosingPrinter) {
            showMessage("Aguarde a impressão atual e tente novamente.");
            return;
        }
        BluetoothDevice device = selectedPrinter();
        if (device == null) {
            refreshPrinterState();
            showMessage("Escolha a impressora no cabeçalho e toque em Imprimir novamente.");
            configurePrinter();
            return;
        }
        print(device, data);
    }

    private BluetoothAdapter bluetoothAdapter() {
        BluetoothManager bluetooth = getSystemService(BluetoothManager.class);
        return bluetooth == null ? null : bluetooth.getAdapter();
    }

    private boolean hasBluetoothPermission() {
        return Build.VERSION.SDK_INT < 31 ||
            checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
    }

    private BluetoothDevice selectedPrinter() {
        if (!hasBluetoothPermission()) return null;
        BluetoothAdapter adapter = bluetoothAdapter();
        if (adapter == null) return null;
        try {
            if (!adapter.isEnabled()) return null;
            String preferred = getPreferences(MODE_PRIVATE).getString(PRINTER_ADDRESS, "");
            for (BluetoothDevice device : adapter.getBondedDevices()) {
                if (device.getAddress().equals(preferred)) return device;
            }
        } catch (SecurityException ignored) {
            return null;
        }
        return null;
    }

    private void refreshPrinterState() {
        if (isFinishing() || isDestroyed()) return;
        BluetoothDevice device = selectedPrinter();
        String name;
        try {
            name = device == null ? null : deviceName(device);
        } catch (SecurityException ignored) {
            name = null;
        }
        String title = name == null ? "Selecionar impressora" : "Impressora: " + name;
        printerButton.setText(printing ? "Enviando etiquetas…" : title);
        printerButton.setContentDescription(title);
        printerButton.setEnabled(!printing);
        if (isPrintScreen()) {
            String state = "{name:" + (name == null ? "null" : JSONObject.quote(name)) + ",busy:" + printing + "}";
            webView.evaluateJavascript("(function(){window.__miseBluetoothPrinter=" + state
                + ";window.dispatchEvent(new Event('mise:bluetooth-printer'));})();", null);
        }
    }

    private void configurePrinter() {
        if (printing || choosingPrinter) return;
        if (!hasBluetoothPermission()) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, BLUETOOTH_PERMISSION);
            return;
        }
        BluetoothAdapter adapter = bluetoothAdapter();
        if (adapter == null) {
            showMessage("Este aparelho não tem Bluetooth.");
            return;
        }
        try {
            if (!adapter.isEnabled()) {
                startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ENABLE_BLUETOOTH);
                return;
            }
            ArrayList<BluetoothDevice> devices = new ArrayList<>(adapter.getBondedDevices());
            if (devices.isEmpty()) {
                openBluetoothSettings("Pareie a impressora nas configurações do Android e tente novamente.");
                return;
            }
            choosePrinter(devices);
        } catch (SecurityException error) {
            showMessage("Autorize o Bluetooth para imprimir.");
        }
    }

    private static String deviceName(BluetoothDevice device) {
        String name = device.getName();
        return name == null || name.trim().isEmpty() ? device.getAddress() : name;
    }

    private void choosePrinter(ArrayList<BluetoothDevice> devices) {
        devices.sort(Comparator.comparing(PrintActivity::deviceName, String.CASE_INSENSITIVE_ORDER));
        CharSequence[] names = devices.stream().map(PrintActivity::deviceName).toArray(CharSequence[]::new);
        choosingPrinter = true;
        String preferred = getPreferences(MODE_PRIVATE).getString(PRINTER_ADDRESS, "");
        int checked = -1;
        for (int i = 0; i < devices.size(); i++) {
            if (devices.get(i).getAddress().equals(preferred)) checked = i;
        }
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Selecionar impressora pareada")
            .setSingleChoiceItems(names, checked, (picker, index) -> {
                getPreferences(MODE_PRIVATE).edit().putString(PRINTER_ADDRESS, devices.get(index).getAddress()).apply();
                picker.dismiss();
                refreshPrinterState();
            })
            .setNeutralButton("Parear no Android", (picker, which) -> startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)))
            .setNegativeButton("Cancelar", null)
            .create();
        dialog.setOnDismissListener(ignored -> choosingPrinter = false);
        dialog.show();
    }

    private void print(BluetoothDevice device, byte[] data) {
        printing = true;
        refreshPrinterState();
        printerWorker.execute(() -> {
            boolean writingStarted = false;
            try (BluetoothSocket socket = device.createRfcommSocketToServiceRecord(SPP)) {
                socket.connect();
                OutputStream output = socket.getOutputStream();
                writingStarted = true;
                output.write(data);
                output.flush();
            } catch (IOException | SecurityException error) {
                final String message = writingStarted
                    ? "O envio pode ter sido parcial. Confira a impressora antes de reimprimir."
                    : "Não foi possível conectar à impressora. Nenhuma etiqueta foi enviada.";
                runOnUiThread(() -> {
                    printing = false;
                    refreshPrinterState();
                    showMessage(message);
                });
                return;
            }
            runOnUiThread(() -> {
                printing = false;
                refreshPrinterState();
                showMessage("Impressão enviada. Confira a saída na impressora.");
            });
        });
    }

    private void openBluetoothSettings(String message) {
        new AlertDialog.Builder(this).setMessage(message)
            .setPositiveButton("Abrir configurações", (dialog, which) ->
                startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)))
            .setNegativeButton("Cancelar", null).show();
    }

    private void showMessage(String message) {
        if (!isFinishing() && !isDestroyed()) Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(requestCode, permissions, grants);
        if (requestCode != BLUETOOTH_PERMISSION) return;
        if (grants.length != 0 && grants[0] == PackageManager.PERMISSION_GRANTED) {
            configurePrinter();
        } else {
            showMessage("Autorize o Bluetooth para imprimir.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == ENABLE_BLUETOOTH && resultCode == RESULT_OK) configurePrinter();
        if (requestCode == CHOOSE_FILE && fileSelection != null) {
            ValueCallback<Uri[]> callback = fileSelection;
            fileSelection = null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) refreshPrinterState();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        printerWorker.shutdownNow();
        if (fileSelection != null) fileSelection.onReceiveValue(null);
        webView.destroy();
        super.onDestroy();
    }
}
