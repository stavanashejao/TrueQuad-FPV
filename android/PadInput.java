package games.apexfpv.valleys;

import android.content.Context;
import android.content.Intent;
import android.hardware.input.InputManager;
import android.os.Build;
import android.os.CombinedVibration;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.util.SparseArray;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;

// Android pairs devices. Consume only game-controller events dispatched to this
// foreground activity. The handset and controller are independent outputs.
// No Bluetooth scanning or direct pairing.
final class PadInput implements InputManager.InputDeviceListener {
    private final WebView view;
    private final Player owner;
    private final InputManager input;
    private final SparseArray<State> states = new SparseArray<>();
    private boolean scheduled,closed,focused;
    // The bridge thread reads this snapshot. The UI thread owns all device state.
    private volatile int[] available = new int[0];
    private State vibrating;
    private final Motors phone;
    private boolean buzzing;


    private static final int[] buttons = {
        KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_X,
        KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_BUTTON_R1,
        KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_BUTTON_SELECT,
        KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_THUMBL, KeyEvent.KEYCODE_BUTTON_THUMBR,
        KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_DPAD_RIGHT
    };
    // Isolate API 31 classes for Android 8–11. Vibrator IDs have no universal
    // low/high-frequency ordering. Use the first two exposed channels.
    private static class Motors {
        final Vibrator first;
        Motors(Vibrator v){first=v;}
        int count(){return 1;}
        VibrationEffect pulse(Vibrator v, int amplitude, int ms){
            if(v.hasAmplitudeControl())return VibrationEffect.createOneShot(ms,amplitude);
            // Binary drivers can only vary duration.
            return VibrationEffect.createOneShot(Math.max(12,ms*amplitude/255),VibrationEffect.DEFAULT_AMPLITUDE);
        }
        void play(int strong,int weak,int ms){
            first.vibrate(pulse(first,Math.max(strong,weak),ms));
        }
        void stop(){first.cancel();}
        @SuppressWarnings("deprecation")
        static Motors find(InputDevice d){
            try {
                if(Build.VERSION.SDK_INT>=31){
                    Motors m=Multiple.findChannels(d);
                    if(m!=null)return m;
                }
                Vibrator v=d.getVibrator();
                return v!=null&&v.hasVibrator()?new Motors(v):null;
            } catch(RuntimeException ignored){return null;}
        }
    }
    @android.annotation.TargetApi(31)
    private static final class Multiple extends Motors {
        final VibratorManager manager;
        final int a,b;
        final Vibrator second;
        Multiple(VibratorManager m,int[] ids){
            super(m.getVibrator(ids[0]));
            manager=m;
            a=ids[0]; b=ids[1];
            second=m.getVibrator(b);
        }
        static Motors findChannels(InputDevice d){
            VibratorManager m=d.getVibratorManager();
            int[] ids=m.getVibratorIds();
            if(ids.length>1)return new Multiple(m,ids);
            return ids.length==1?new Motors(m.getVibrator(ids[0])):null;
        }
        @Override int count(){return 2;}
        @Override void play(int strong,int weak,int ms){
            manager.vibrate(CombinedVibration.startParallel()
              .addVibrator(a,pulse(first,strong,ms))
              .addVibrator(b,pulse(second,weak,ms)).combine());
        }
        @Override void stop(){manager.cancel();}
    }
    private static final class State {
        final int index;
        final String name;
        final Motors motors;
        final float[] axes = new float[4];
        final boolean[] keys = new boolean[16], motion = new boolean[16];
        State(InputDevice device) {
            index = device.getId();
            name = device.getName();
            motors = Motors.find(device);
        }
        String snapshot(){
            JSONArray values=new JSONArray(), pressed=new JSONArray();
            for(float v:axes) values.put((Object)Float.valueOf(v));
            for(int i=0;i<keys.length;i++) pressed.put(keys[i]||motion[i]?1:0);
            return "{id:"+JSONObject.quote(name)+",index:"+index+",mapping:'standard',axes:"+values+
                   ",buttons:"+pressed+",rumbleMotors:"+(motors==null?0:motors.count())+",connected:true}";
        }
    }
    PadInput(Player activity, WebView web){
        owner=activity;
        Vibrator handset=(Vibrator)activity.getSystemService(Context.VIBRATOR_SERVICE);
        phone=handset!=null && handset.hasVibrator()?new Motors(handset):null;
        view=web;
        input=(InputManager)activity.getSystemService(Context.INPUT_SERVICE);
        input.registerInputDeviceListener(this,null);
        view.addJavascriptInterface(new PairMenu(), "ApexInput");
    }
    public final class PairMenu {
        @JavascriptInterface public boolean phoneAvailable(){return phone!=null;}
        @JavascriptInterface public boolean phonePulse(int amplitude,int ms){
            if(phone==null || amplitude<1 || amplitude>255 || ms<1 || ms>300)return false;
            owner.runOnUiThread(()->{
                if(closed||!focused)return;
                try {phone.play(amplitude,amplitude,ms);buzzing=true;}
                catch(RuntimeException ignored){stopPhone();}
            });
            return true;
        }
        @JavascriptInterface public void cancelPhone(){
            owner.runOnUiThread(()->stopPhone());
        }
        @JavascriptInterface public boolean rumble(int id,int strong,int weak,int ms){
            if(strong<1||strong>255||weak<1||weak>255||ms<1||ms>300)return false;
            for(int pad:available)if(pad==id){
                owner.runOnUiThread(()->{
                    State s=states.get(id);
                    if(closed||!focused||s==null||s.motors==null)return;
                    if(vibrating!=null&&vibrating!=s)stop();
                    try {
                        s.motors.play(strong,weak,ms);
                        vibrating=s;
                    } catch(RuntimeException ignored){
                        // Disconnect or a driver that rejects the effect.
                        stop();
                    }
                });
                return true; // Queued, hardware delivery cannot be confirmed.
            }
            return false;
        }
        @JavascriptInterface public void stopRumble(int id){
            owner.runOnUiThread(()->{
                if(vibrating!=null&&vibrating.index==id)stop();
            });
        }
        @JavascriptInterface public void bluetooth(){
            owner.runOnUiThread(()->{
                try {owner.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));}
                catch(android.content.ActivityNotFoundException | SecurityException e){
                    android.widget.Toast.makeText(owner,"Open Bluetooth in Android Settings",android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
    }
    private void attach(int id){
        InputDevice device=input.getInputDevice(id);
        if(device!=null&&device.supportsSource(InputDevice.SOURCE_JOYSTICK)&&states.get(id)==null)
            states.put(id,new State(device));
    }
    private void stop(){
        if(vibrating==null)return;
        try {vibrating.motors.stop();} catch(RuntimeException ignored){}
        vibrating=null;
    }
    private void stopPhone(){
        if(!buzzing)return;
        try {phone.stop();} catch(RuntimeException ignored){}
        buzzing=false;
    }
    void focus(boolean value){
        focused=value;
        if(!value){stop();stopPhone();}
    }
    private void detach(int id){
        if(vibrating!=null&&vibrating.index==id)stop();
        states.remove(id);
    }
    void refresh(){
        stop();stopPhone();
        states.clear();
        for(int id:InputDevice.getDeviceIds()) attach(id);
        sync();
    }
    @Override public void onInputDeviceAdded(int id){attach(id);sync();}
    @Override public void onInputDeviceChanged(int id){detach(id);attach(id);sync();}
    @Override public void onInputDeviceRemoved(int id){detach(id);sync();}
    void close(){closed=true;focus(false);available=new int[0];input.unregisterInputDeviceListener(this);}
    private void sync(){
        if(scheduled||closed)return;
        scheduled=true;
        view.postOnAnimation(()->{
            scheduled=false;
            if(closed)return;
            int[] ids=new int[states.size()];
            int count=0;
            StringBuilder out=new StringBuilder("window.apexControllers={");
            for(int i=0;i<states.size();i++){
                if(states.valueAt(i).motors!=null)ids[count++]=states.keyAt(i);
                if(i>0)out.append(",");
                out.append("'").append(states.keyAt(i)).append("':").append(states.valueAt(i).snapshot());
            }
            available=java.util.Arrays.copyOf(ids,count);
            view.evaluateJavascript(out.append("};void 0").toString(),null);
        });
    }
    boolean key(KeyEvent e){
        State s=states.get(e.getDeviceId());
        if(s==null||e.getAction()==KeyEvent.ACTION_MULTIPLE)return false;
        for(int i=0;i<buttons.length;i++)if(e.getKeyCode()==buttons[i]){
            s.keys[i]=e.getAction()==KeyEvent.ACTION_DOWN;
            sync();
            return true;
        }
        return false;
    }
    boolean move(MotionEvent e){
        State s=states.get(e.getDeviceId());
        InputDevice d=e.getDevice();
        if(s==null||d==null||!e.isFromSource(InputDevice.SOURCE_JOYSTICK))return false;
        s.axes[0]=e.getAxisValue(MotionEvent.AXIS_X);
        s.axes[1]=e.getAxisValue(MotionEvent.AXIS_Y);
        s.axes[2]=e.getAxisValue(d.getMotionRange(MotionEvent.AXIS_Z)!=null?MotionEvent.AXIS_Z:MotionEvent.AXIS_RX);
        s.axes[3]=e.getAxisValue(d.getMotionRange(MotionEvent.AXIS_RZ)!=null?MotionEvent.AXIS_RZ:MotionEvent.AXIS_RY);
        float x=e.getAxisValue(MotionEvent.AXIS_HAT_X), y=e.getAxisValue(MotionEvent.AXIS_HAT_Y);
        s.motion[12]=y<-.5f; s.motion[13]=y>.5f; s.motion[14]=x<-.5f; s.motion[15]=x>.5f;
        s.motion[6]=Math.max(e.getAxisValue(MotionEvent.AXIS_LTRIGGER),e.getAxisValue(MotionEvent.AXIS_BRAKE))>.5f;
        s.motion[7]=Math.max(e.getAxisValue(MotionEvent.AXIS_RTRIGGER),e.getAxisValue(MotionEvent.AXIS_GAS))>.5f;
        sync();
        return true;
    }
}
