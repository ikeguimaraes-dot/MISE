package br.com.mise.print.freneze;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PrintActivity extends Activity {
    private static final String ORIGIN = "https://mise-backoffice-nine.vercel.app";
    private static final String START_PATH = "/mise-print/freneze";
    private static final String PRINTER_ADDRESS = "printer_address";
    private static final int BLUETOOTH_PERMISSION = 1;
    // Bluetooth Classic Serial Port Profile used by TSPL printers.
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");

    private final ExecutorService printerWorker = Executors.newSingleThreadExecutor();
    private WebView webView;
    private byte[] pendingPermission;
    private boolean printing;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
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

        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !allowsNavigation(request.getUrl());
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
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
        } else {
            showMessage("Atualize o Android System WebView para imprimir.");
        }
        if (state == null || webView.restoreState(state) == null) webView.loadUrl(ORIGIN + START_PATH);
    }

    private boolean isPrintScreen() {
        String current = webView.getUrl();
        return current != null && START_PATH.equals(Uri.parse(current).getPath());
    }

    private static boolean trustedOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && "mise-backoffice-nine.vercel.app".equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static boolean allowsNavigation(Uri uri) {
        if (!trustedOrigin(uri)) return false;
        String path = uri.getPath();
        return START_PATH.equals(path) || "/login".equals(path) || "/pin-login".equals(path);
    }

    private void requestPrint(byte[] data) {
        if (printing || pendingPermission != null) return;
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
            != PackageManager.PERMISSION_GRANTED) {
            pendingPermission = data;
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, BLUETOOTH_PERMISSION);
            return;
        }
        BluetoothManager bluetooth = getSystemService(BluetoothManager.class);
        BluetoothAdapter adapter = bluetooth == null ? null : bluetooth.getAdapter();
        if (adapter == null) {
            showMessage("Este aparelho não tem Bluetooth.");
            return;
        }
        try {
            if (!adapter.isEnabled()) {
                openBluetoothSettings("Ative o Bluetooth para imprimir.");
                return;
            }
            ArrayList<BluetoothDevice> devices = new ArrayList<>(adapter.getBondedDevices());
            if (devices.isEmpty()) {
                openBluetoothSettings("Pareie a impressora nas configurações do Android e tente novamente.");
                return;
            }
            String preferred = getPreferences(MODE_PRIVATE).getString(PRINTER_ADDRESS, "");
            for (BluetoothDevice device : devices) {
                if (device.getAddress().equals(preferred)) {
                    print(device, data);
                    return;
                }
            }
            choosePrinter(devices, data);
        } catch (SecurityException error) {
            showMessage("Autorize o Bluetooth para imprimir.");
        }
    }

    private static String deviceName(BluetoothDevice device) {
        String name = device.getName();
        return name == null || name.trim().isEmpty() ? device.getAddress() : name;
    }

    private void choosePrinter(ArrayList<BluetoothDevice> devices, byte[] data) {
        devices.sort(Comparator.comparing(PrintActivity::deviceName, String.CASE_INSENSITIVE_ORDER));
        CharSequence[] names = devices.stream().map(PrintActivity::deviceName).toArray(CharSequence[]::new);
        printing = true;
        new AlertDialog.Builder(this).setTitle("Escolha a impressora")
            .setItems(names, (dialog, index) -> print(devices.get(index), data))
            .setNegativeButton("Cancelar", (dialog, which) -> printing = false)
            .setOnCancelListener(dialog -> printing = false)
            .show();
    }

    private void print(BluetoothDevice device, byte[] data) {
        printing = true;
        printerWorker.execute(() -> {
            try (BluetoothSocket socket = device.createRfcommSocketToServiceRecord(SPP)) {
                socket.connect();
                socket.getOutputStream().write(data);
                socket.getOutputStream().flush();
                getPreferences(MODE_PRIVATE).edit().putString(PRINTER_ADDRESS, device.getAddress()).apply();
                runOnUiThread(() -> {
                    printing = false;
                    showMessage("Etiqueta enviada à impressora.");
                });
            } catch (IOException | SecurityException error) {
                getPreferences(MODE_PRIVATE).edit().remove(PRINTER_ADDRESS).apply();
                runOnUiThread(() -> {
                    printing = false;
                    showMessage("Confira a impressora antes de tentar novamente.");
                });
            }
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
        byte[] data = pendingPermission;
        pendingPermission = null;
        if (grants.length != 0 && grants[0] == PackageManager.PERMISSION_GRANTED && data != null) {
            requestPrint(data);
        } else {
            showMessage("Autorize o Bluetooth para imprimir.");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        printerWorker.shutdownNow();
        webView.destroy();
        super.onDestroy();
    }
}
