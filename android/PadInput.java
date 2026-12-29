package games.apexfpv.valleys;

import android.content.Context;
import android.content.Intent;
import android.hardware.input.InputManager;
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
// foreground activity. No scanning, Bluetooth permission or outbound device I/O.
final class PadInput implements InputManager.InputDeviceListener {
    private final WebView view;
    private final Player owner;
    private final InputManager input;
    private final SparseArray<State> states = new SparseArray<>();
    private boolean scheduled,closed;

    private static final int[] buttons = {
        KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_X,
        KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_BUTTON_R1,
        KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_BUTTON_R2, KeyEvent.KEYCODE_BUTTON_SELECT,
        KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_THUMBL, KeyEvent.KEYCODE_BUTTON_THUMBR,
        KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_DPAD_RIGHT
    };
    private static final class State {
        final int index;
        final String name;
        final float[] axes = new float[4];
        final boolean[] keys = new boolean[16], motion = new boolean[16];
        State(InputDevice device) {
            index = device.getId();
            name = device.getName();
        }
        String snapshot(){
            JSONArray values=new JSONArray(), pressed=new JSONArray();
            for(float v:axes) values.put((Object)Float.valueOf(v));
            for(int i=0;i<keys.length;i++) pressed.put(keys[i]||motion[i]?1:0);
            return "{id:"+JSONObject.quote(name)+",index:"+index+",mapping:'standard',axes:"+values+
                   ",buttons:"+pressed+",connected:true}";
        }
    }
    PadInput(Player activity, WebView web){
        owner=activity;
        view=web;
        input=(InputManager)activity.getSystemService(Context.INPUT_SERVICE);
        input.registerInputDeviceListener(this,null);
        view.addJavascriptInterface(new PairMenu(), "ApexInput");
    }
    public final class PairMenu {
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
    void refresh(){
        states.clear();
        for(int id:InputDevice.getDeviceIds()) attach(id);
        sync();
    }
    @Override public void onInputDeviceAdded(int id){attach(id);sync();}
    @Override public void onInputDeviceChanged(int id){states.remove(id);attach(id);sync();}
    @Override public void onInputDeviceRemoved(int id){states.remove(id);sync();}
    void close(){closed=true;input.unregisterInputDeviceListener(this);}
    private void sync(){
        if(scheduled||closed)return;
        scheduled=true;
        view.postOnAnimation(()->{
            scheduled=false;
            if(closed)return;
            StringBuilder out=new StringBuilder("window.apexControllers={");
            for(int i=0;i<states.size();i++){
                if(i>0)out.append(",");
                out.append("'").append(states.keyAt(i)).append("':").append(states.valueAt(i).snapshot());
            }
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
