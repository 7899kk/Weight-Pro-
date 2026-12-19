package com.scorpioproductions.weightpro3;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.KeyEvent;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.InputStream;

/**
 * Native shell for the WEIGHT PRO web app.
 * The static build in assets/ is served from a https origin so that
 * absolute asset paths, localStorage and service workers all work.
 *
 * The camera is handled on the native side:
 *  - a "Camera" entry is always offered in the photo picker, because a plain
 *    file chooser cannot start the camera (Log Food -> Gallery/Camera);
 *  - the live barcode preview gets the CAMERA permission when Android asks.
 */
public class MainActivity extends Activity {

    private static final String HOST = "weightpro.local";
    private static final String ASSET_ROOT = "app";
    private static final int REQ_FILE = 1001;
    private static final int REQ_PERMISSIONS = 1002;

    private WebView web;
    private ValueCallback<Uri[]> filePathCallback;
    private WebChromeClient.FileChooserParams pendingParams;
    private Uri pendingCameraUri;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        web = new WebView(this);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        // The app is served from its own https host, so file access is not needed.
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        // No remote debugging in the release app.
        WebView.setWebContentsDebuggingEnabled(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!HOST.equals(url.getHost())) {
                    return null;
                }
                String path = url.getPath();
                if (path == null || path.equals("") || path.equals("/")) {
                    path = "/index.html";
                }
                String mime = guessMime(path);
                try {
                    InputStream in = getAssets().open(ASSET_ROOT + path);
                    return new WebResourceResponse(mime, isText(mime) ? "utf-8" : null, in);
                } catch (Exception e) {
                    // SPA fallback: unknown paths without a file extension
                    if (path.indexOf('.') < 0) {
                        try {
                            return new WebResourceResponse("text/html", "utf-8",
                                    getAssets().open(ASSET_ROOT + "/index.html"));
                        } catch (Exception ignored) {
                            return null;
                        }
                    }
                    return null;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                pendingParams = params;

                // Writing the camera photo needs permission on Android 9 and older.
                if (needsWritePermission() && !hasStoragePermission()) {
                    requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE },
                            REQ_PERMISSIONS);
                    return true;
                }
                return launchChooser(params);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean wantsVideo = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            wantsVideo = true;
                        }
                    }
                    if (wantsVideo && hasPermission(Manifest.permission.CAMERA)) {
                        request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
                    } else {
                        request.deny();
                    }
                });
            }
        });

        setContentView(web);

        if (!hasPermission(Manifest.permission.CAMERA)) {
            requestPermissions(new String[] { Manifest.permission.CAMERA }, REQ_PERMISSIONS);
        }

        if (state != null) {
            web.restoreState(state);
        } else {
            web.loadUrl("https://" + HOST + "/index.html");
        }
    }

    /** Opens the file chooser, and adds the camera when the page asks for an image. */
    private boolean launchChooser(WebChromeClient.FileChooserParams params) {
        try {
            Intent content = params.createIntent();
            Intent chooser = new Intent(Intent.ACTION_CHOOSER);
            chooser.putExtra(Intent.EXTRA_INTENT, content);

            // Always offer the camera for a photo picker: a plain file chooser
            // cannot start the camera, and the Log Food page needs it.
            Intent camera = null;
            if (acceptsImage(params.getAcceptTypes())) {
                camera = buildCameraIntent();
            }
            if (camera != null) {
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { camera });
                chooser.putExtra(Intent.EXTRA_TITLE, "Camera or gallery");
            }

            startActivityForResult(chooser, REQ_FILE);
            return true;
        } catch (Exception e) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
                filePathCallback = null;
            }
            Toast.makeText(this, "Could not open the file chooser", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    private Intent buildCameraIntent() {
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME,
                    "weightpro_" + System.currentTimeMillis() + ".jpg");
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            if (Build.VERSION.SDK_INT >= 29) {
                values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/WEIGHT PRO");
            }
            pendingCameraUri = getContentResolver()
                    .insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (pendingCameraUri == null) {
                return null;
            }
            Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            camera.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraUri);
            camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return camera;
        } catch (Exception e) {
            pendingCameraUri = null;
            return null;
        }
    }

    private static boolean acceptsImage(String[] types) {
        if (types == null || types.length == 0) {
            return true;
        }
        for (String type : types) {
            if (type == null || type.isEmpty() || "*/*".equals(type) || type.startsWith("image/")) {
                return true;
            }
        }
        return false;
    }

    private boolean needsWritePermission() {
        return Build.VERSION.SDK_INT < 29;
    }

    private boolean hasStoragePermission() {
        return hasPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE);
    }

    private boolean hasPermission(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != REQ_PERMISSIONS) {
            return;
        }
        // Continue the chooser after the permission answer.
        if (filePathCallback != null && pendingParams != null) {
            launchChooser(pendingParams);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            Uri[] result = null;
            Uri picked = data != null ? data.getData() : null;
            if (resultCode == RESULT_OK && picked != null) {
                result = new Uri[] { picked };
            } else if (resultCode == RESULT_OK && pendingCameraUri != null) {
                // Photo taken with the camera: the image went to our MediaStore entry.
                result = new Uri[] { pendingCameraUri };
            }
            pendingCameraUri = null;
            pendingParams = null;
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(result);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (web != null && web.canGoBack()) {
                web.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private static boolean isText(String mime) {
        return mime.startsWith("text/") || mime.equals("application/javascript")
                || mime.equals("application/json") || mime.equals("image/svg+xml");
    }

    private static String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".txt")) return "text/plain";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".gif")) return "image/gif";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".ico")) return "image/x-icon";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".woff")) return "font/woff";
        if (path.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }
}
