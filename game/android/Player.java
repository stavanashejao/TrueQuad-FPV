package games.apexfpv.valleys;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

// WebView is local-only. GameUpdates owns the optional signed asset transfer.
public final class Player extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private byte[] pending;
    private PadInput pad;
    private GameUpdates updates;
    private ValueCallback<Uri[]> choosing;
    private PermissionRequest mic;
    private final String audioPermission=android.Manifest.permission.RECORD_AUDIO;
    private final class LocalChrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params) {
            if(choosing!=null)return false;
            choosing=cb;
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            i.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            try{startActivityForResult(i,11);}
            catch(android.content.ActivityNotFoundException e){choosing=null;cb.onReceiveValue(null);}
            return true;
        }
        @Override public void onPermissionRequest(PermissionRequest req){
            if(mic!=null||!HOST.equals(req.getOrigin().getHost())||!"https".equals(req.getOrigin().getScheme())||
               req.getResources().length!=1||!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(req.getResources()[0])){
                req.deny();return;
            }
            if(checkSelfPermission(audioPermission)==android.content.pm.PackageManager.PERMISSION_GRANTED)
                req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else {mic=req;requestPermissions(new String[]{audioPermission},12);}
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest req){if(req==mic)mic=null;}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==12&&mic!=null){
            if(results.length==1&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)
                mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else mic.deny();
            mic=null;
        }
    }

    @Override public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        return (pad!=null&&pad.key(e))||super.dispatchKeyEvent(e);
    }
    @Override public boolean dispatchGenericMotionEvent(android.view.MotionEvent e){
        return (pad!=null&&pad.move(e))||super.dispatchGenericMotionEvent(e);
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
        if (pad!=null) pad.focus(focus);
    }

    private static String type(String f) {
        if (f.endsWith(".ogg")) return "audio/ogg";
        if (f.endsWith(".bin")) return "application/octet-stream";
        if (f.endsWith(".wasm")) return "application/wasm";
        if (f.endsWith(".js")||f.endsWith(".mjs")) return "application/javascript";
        if (f.endsWith(".css")) return "text/css";
        if (f.endsWith(".woff2")) return "font/woff2";
        if (f.endsWith(".svg")) return "image/svg+xml";
        if (f.endsWith(".png")) return "image/png";
        if (f.endsWith(".jpg")) return "image/jpeg";
        if (f.endsWith(".webmanifest")) return "application/manifest+json";
        if (f.endsWith(".txt")) return "text/plain";
        return "text/html";
    }

    // A preference only. Android, WebView and power policy have final say.
    public final class DisplayPreference {
        @JavascriptInterface public void prefer(int cap) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                android.view.Display d = getWindowManager().getDefaultDisplay();
                android.view.Display.Mode current = d.getMode();
                float rate = 0, ceiling = cap == 60 ? 60.5f : 120.5f;
                int best = 0;
                // Keep the current display size. Older refresh lists can omit
                // alternate same-resolution modes, including fractional rates.
                for (android.view.Display.Mode mode : d.getSupportedModes()) {
                    float hz = mode.getRefreshRate();
                    if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                            && mode.getPhysicalHeight() == current.getPhysicalHeight()
                            && hz <= ceiling && hz > rate) {
                        rate = hz;
                        best = mode.getModeId();
                    }
                }
                WindowManager.LayoutParams p = getWindow().getAttributes();
                if (p.preferredDisplayModeId == best && p.preferredRefreshRate == rate) return;
                p.preferredDisplayModeId = best;
                p.preferredRefreshRate = rate;
                getWindow().setAttributes(p);
            });
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        web = new WebView(this);
        setContentView(web);
        WebSettings prefs = web.getSettings();
        prefs.setCacheMode(WebSettings.LOAD_NO_CACHE);
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        prefs.setJavaScriptEnabled(true);
        // Hardware gamepad presses are consumed before they reach Chromium.
        prefs.setMediaPlaybackRequiresUserGesture(false);
        prefs.setDomStorageEnabled(true);
        prefs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setBackgroundColor(0xff101419);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        pad=new PadInput(this,web);
        updates=new GameUpdates(this,
            ()->runOnUiThread(()->{if(!isDestroyed()&&!isFinishing())web.loadUrl("https://"+HOST+"/");}),
            ()->runOnUiThread(()->{if(!isDestroyed()&&!isFinishing())recreate();}));
        web.addJavascriptInterface(updates, "ApexUpdates");
        web.setWebChromeClient(new LocalChrome());
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){pad.refresh();}
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri uri=request.getUrl();
                String path=uri.getPath();
                if (HOST.equals(uri.getHost()) && "https".equals(uri.getScheme()) &&
                    path!=null && path.startsWith("/") && !path.contains("..") && !path.contains("\\")) {
                    String f = path.equals("/") ? "index.html" : path.substring(1);
                    try {
                        String mime=type(f);
                        WebResourceResponse response=new WebResourceResponse(mime,mime.equals("application/octet-stream")||mime.startsWith("audio")||mime.startsWith("image")||mime.startsWith("font")?null:"UTF-8",updates.open(f));
                        response.setResponseHeaders(java.util.Collections.singletonMap("Content-Security-Policy",
                            "default-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"));
                        return response;
                    } catch(IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(new DisplayPreference(), "ApexDisplay");
        web.addJavascriptInterface(new PhotoExport(), "ApexPhotos");
        if (Build.VERSION.SDK_INT>=33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> back());
        }
    }

    private void back(){
        web.evaluateJavascript("window.apexBack ? window.apexBack() : false",r->{if(!"true".equals(r))finish();});
    }
    @Override public void onBackPressed(){back();}
    @Override public void onPause() {
        if(pad!=null)pad.focus(false);
        if(web!=null) {web.evaluateJavascript("window.dispatchEvent(new Event('blur'))",null);web.onPause();}
        super.onPause();
    }
    @Override public void onResume(){super.onResume();if(web!=null){web.onResume();web.evaluateJavascript("window.dispatchEvent(new Event('focus'))",null);}if(pad!=null){pad.refresh();pad.focus(hasWindowFocus());}}
    @Override public void onDestroy(){if(updates!=null)updates.close();if(pad!=null)pad.close();if(web!=null)web.destroy();super.onDestroy();}

    final class PhotoExport {
        // One bounded in-memory recording. No filesystem paths are accepted.
        private byte[] clip;
        private int written;
        @JavascriptInterface public synchronized boolean beginClip(int size) {
            clip=null;
            written=0;
            if(size<4 || size>20000000)return false;
            clip=new byte[size];
            return true;
        }
        @JavascriptInterface public synchronized boolean appendClip(String encoded) {
            if(clip==null || encoded==null || encoded.length()>65536)return false;
            try {
                byte[] chunk=Base64.decode(encoded,Base64.NO_WRAP);
                if(chunk.length==0 || chunk.length>clip.length-written)return false;
                System.arraycopy(chunk,0,clip,written,chunk.length);
                written+=chunk.length;
                return true;
            }catch(IllegalArgumentException e){return false;}
        }
        @JavascriptInterface public synchronized boolean finishClip() {
            final byte[] data=clip;
            clip=null;
            if(data==null || written!=data.length || data[0]!=26 || data[1]!=69 ||
               data[2]!=(byte)0xdf || data[3]!=(byte)0xa3)return false;
            runOnUiThread(()->{
                if(isFinishing() || isDestroyed())return;
                if(pending!=null){
                    Toast.makeText(Player.this,"Finish saving the previous file first",Toast.LENGTH_SHORT).show();
                    return;
                }
                pending=data;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("video/webm").putExtra(Intent.EXTRA_TITLE,"truequad-flight.webm");
                try {startActivityForResult(intent,9);}
                catch(android.content.ActivityNotFoundException ex){
                    pending=null;
                    Toast.makeText(Player.this,"No file picker available",Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }
        // A local, user-selected document. No filesystem path comes from the game.
        @JavascriptInterface public void saveTelemetry(String json) {
            if(json==null || json.length()>6000000 || !json.startsWith("{\"synthetic\":true,")) return;
            final byte[] bytes=json.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            runOnUiThread(()->{
                if(pending!=null || isFinishing() || isDestroyed())return;
                pending=bytes;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                    .putExtra(Intent.EXTRA_TITLE,"TrueQuad-log-"+System.currentTimeMillis()+".json");
                try{startActivityForResult(intent,9);}catch(android.content.ActivityNotFoundException ex){
                    pending=null;
                    Toast.makeText(Player.this,"Could not open file picker",Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface public void save(String data) {
            if (data==null || data.length()>12000000 || !data.startsWith("data:image/jpeg;base64,")) return;
            byte[] bytes;
            try { bytes=Base64.decode(data.substring(23),Base64.DEFAULT); }
            catch(IllegalArgumentException ex) {return;}
            if(bytes.length<3 || bytes[0]!=(byte)0xff || bytes[1]!=(byte)0xd8)return;
            runOnUiThread(()->{
                if(pending!=null)return;
                pending=bytes;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/jpeg").putExtra(Intent.EXTRA_TITLE,"TrueQuad-"+System.currentTimeMillis()+".jpg");
                try{startActivityForResult(intent,9);}catch(android.content.ActivityNotFoundException ex){pending=null;}
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request,result,intent);
        if(request==11&&choosing!=null){
            Uri u=result==RESULT_OK&&intent!=null?intent.getData():null;
            choosing.onReceiveValue(u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);
            choosing=null;return;
        }
        if(request!=9)return;
        byte[] bytes=pending; pending=null;
        if(result!=RESULT_OK || bytes==null || intent==null || intent.getData()==null)return;
        final Uri target=intent.getData();
        if(!"content".equals(target.getScheme()))return;
        new Thread(()->{
            try(OutputStream out=getContentResolver().openOutputStream(target)) {
                if(out==null)throw new IOException();
                out.write(bytes);
            }catch(IOException | RuntimeException ex){
                runOnUiThread(()->Toast.makeText(this,"Could not save file",Toast.LENGTH_SHORT).show());
            }
        },"TrueQuad export").start();
    }
}
