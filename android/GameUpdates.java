package games.apexfpv.valleys;

import android.content.Context;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

// A single fixed origin. No user identifiers or flight data in requests.
final class GameUpdates {
    private static final String ORIGIN="https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/";
    private final Context context;
    private final Runnable restart;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean();
    private volatile String state="idle";
    private volatile Updates store;
    private volatile boolean closed;
    private volatile long total,done;
    private volatile boolean acknowledged;

    GameUpdates(Context c,Runnable start,Runnable restartApp){
        context=c.getApplicationContext();
        restart=restartApp;
        worker.execute(()->{
            try{store=new Updates(context.getFilesDir(),context.getAssets()::open);if(store.readyToInstall())state="ready";}
            catch(Exception ex){state="unavailable";}
            if(!closed)start.run();
        });
    }
    InputStream open(String file)throws IOException {
        if(store!=null)return store.open(file);
        if(file.equals("update.der")||file.equals("baseline.idx"))throw new FileNotFoundException();
        return context.getAssets().open(file);
    }
    private InputStream fetch(String name)throws IOException {
        if(closed)throw new InterruptedIOException();
        HttpsURLConnection c=(HttpsURLConnection)new URL(ORIGIN+name).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(20000);
        c.setUseCaches(false); c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept-Encoding","identity");
        try{
            int status=c.getResponseCode();
            if(status==404)throw new FileNotFoundException();
            if(status!=200)throw new IOException();
            return new FilterInputStream(c.getInputStream()){
                @Override public void close()throws IOException{
                    try{super.close();}finally{c.disconnect();}
                }
            };
        }catch(IOException ex){c.disconnect();throw ex;}
    }
    @JavascriptInterface public String status(){
        Updates u=store;
        return state+" "+(u==null?0:u.version())+" "+(u==null?0:u.candidateVersion())+" "+done+" "+total;
    }
    @JavascriptInterface public void ready(){
        if(store==null||closed||acknowledged)return;
        acknowledged=true;
        worker.execute(()->{try{store.confirm();}catch(IOException ex){state="error";}});
    }
    @JavascriptInterface public void request(String action){
        if(store==null||closed||!busy.compareAndSet(false,true))return;
        final String previous=state;
        if("check".equals(action)&&!"ready".equals(previous)){state="checking";done=0;}
        if("install".equals(action)&&"ready".equals(previous))state="installing";
        worker.execute(()->{
            try{
                if("restore".equals(action)){
                    store.restore();
                    if(!closed)restart.run();
                }else if("check".equals(action)&&!"ready".equals(previous)){
                    total=store.check(Updates.read(fetch(store.build()+".idx"),Updates.INDEX_LIMIT));
                    if(total<0)state="current";
                    else {
                        state="downloading";
                        store.prepare(this::fetch,(n,m)->{done=n;total=m;});
                        state="ready";
                    }
                }else if("install".equals(action)&&"ready".equals(previous)){
                    store.activate();
                    state="restarting";
                    if(!closed)restart.run();
                }
            }catch(FileNotFoundException ex){
                state="checking".equals(state)?"unpublished":"error";
            }catch(Exception ex){state="error";}
            finally{busy.set(false);}
        });
    }
    void close(){closed=true;worker.shutdownNow();}
}
