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
        if (f.endsWith(".js")) return "application/javascript";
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
                float rate = 0;
                for (float hz : d.getSupportedRefreshRates()) {
                    if (hz <= (cap == 60 ? 60.5f : 120.5f) && hz > rate) rate = hz;
                }
                WindowManager.LayoutParams p = getWindow().getAttributes();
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
                            "default-src 'self' blob: data:; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"));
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
                    .setType("image/jpeg").putExtra(Intent.EXTRA_TITLE,"Apex-"+System.currentTimeMillis()+".jpg");
                try{startActivityForResult(intent,9);}catch(android.content.ActivityNotFoundException ex){pending=null;}
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request,result,intent);
        if(request!=9)return;
        byte[] bytes=pending; pending=null;
        if(result!=RESULT_OK || bytes==null || intent==null || intent.getData()==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(intent.getData())) {
            if(out!=null)out.write(bytes);
        }catch(IOException | SecurityException ex){Toast.makeText(this,"Could not save photo",Toast.LENGTH_SHORT).show();}
    }
}
