package ai.fitme.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.mediarouter.app.MediaRouteChooserDialog;
import androidx.mediarouter.media.MediaRouteSelector;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaMetadata;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;
import com.google.android.gms.common.images.WebImage;
import org.json.JSONObject;

/** Native media features for Android: audio focus (calls, other apps), Bluetooth/wired output changes,
 *  and the Google Cast sender. System audio routing handles Bluetooth playback itself. */
@CapacitorPlugin(name = "FitMeMedia")
public class FitMeMediaPlugin extends Plugin {
    private AudioManager am;
    private AudioFocusRequest focus;

    @Override
    public void load() {
        am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        am.registerAudioDeviceCallback(new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { notifyListeners("routeChange", route("deviceConnected")); }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { notifyListeners("routeChange", route("deviceDisconnected")); }
        }, new Handler(Looper.getMainLooper()));
    }

    private JSObject route(String reason) {
        JSObject o = new JSObject(); JSArray outs = new JSArray(); boolean bt = false;
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLE_SPEAKER) bt = true;
            JSObject x = new JSObject(); x.put("name", String.valueOf(d.getProductName())); x.put("type", t); outs.put(x);
        }
        o.put("outputs", outs); o.put("bluetooth", bt); o.put("airplay", false); if (reason != null) o.put("reason", reason);
        return o;
    }

    @PluginMethod public void currentRoute(PluginCall call) { call.resolve(route(null)); }

    /** Ask for transient "may duck" focus: other music keeps playing quieter while FitMe speaks. */
    @PluginMethod public void configureAudio(PluginCall call) {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setOnAudioFocusChangeListener(ch -> {
                JSObject o = new JSObject();
                o.put("state", ch == AudioManager.AUDIOFOCUS_LOSS || ch == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ? "began" : ch == AudioManager.AUDIOFOCUS_GAIN ? "ended" : "duck");
                notifyListeners("interruption", o);
            }).build();
        am.requestAudioFocus(focus);
        call.resolve();
    }

    @PluginMethod public void castShowDialog(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            CastContext.getSharedInstance(getContext());
            String id = getContext().getString(R.string.fitme_cast_app_id);
            if (id.isEmpty()) id = CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID;
            MediaRouteChooserDialog d = new MediaRouteChooserDialog(getActivity());
            d.setRouteSelector(new MediaRouteSelector.Builder().addControlCategory(CastMediaControlIntent.categoryForCast(id)).build());
            d.show();
            call.resolve();
        });
    }

    private RemoteMediaClient client() {
        CastSession s = CastContext.getSharedInstance(getContext()).getSessionManager().getCurrentCastSession();
        return s == null ? null : s.getRemoteMediaClient();
    }

    @PluginMethod public void castState(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            CastSession s = CastContext.getSharedInstance(getContext()).getSessionManager().getCurrentCastSession();
            JSObject o = new JSObject(); o.put("connected", s != null && s.isConnected()); o.put("device", s != null && s.getCastDevice() != null ? s.getCastDevice().getFriendlyName() : "");
            call.resolve(o);
        });
    }

    @PluginMethod public void castLoad(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            RemoteMediaClient c = client(); if (c == null) { call.reject("Not casting"); return; }
            MediaMetadata md = new MediaMetadata(MediaMetadata.MEDIA_TYPE_GENERIC);
            md.putString(MediaMetadata.KEY_TITLE, call.getString("title", "FitMe AI"));
            md.putString(MediaMetadata.KEY_SUBTITLE, call.getString("subtitle", ""));
            String img = call.getString("image"); if (img != null) md.addImage(new WebImage(Uri.parse(img)));
            JSONObject cd = call.getObject("customData");
            MediaInfo mi = new MediaInfo.Builder(call.getString("url")).setStreamType(MediaInfo.STREAM_TYPE_BUFFERED).setContentType("video/mp4").setMetadata(md).setCustomData(cd).build();
            c.load(new MediaLoadRequestData.Builder().setMediaInfo(mi).setAutoplay(true).build());
            call.resolve();
        });
    }

    @PluginMethod public void castControl(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String a = call.getString("action", "");
            if ("stop".equals(a)) { CastContext.getSharedInstance(getContext()).getSessionManager().endCurrentSession(true); call.resolve(); return; }
            RemoteMediaClient c = client(); if (c == null) { call.reject("Not casting"); return; }
            if ("pause".equals(a)) c.pause(); else if ("play".equals(a) || "resume".equals(a)) c.play(); else { call.reject("Unknown action"); return; }
            call.resolve();
        });
    }

    /** AirPlay does not exist on Android. Reported so the web layer hides it instead of faking it. */
    @PluginMethod public void showRoutePicker(PluginCall call) { castShowDialog(call); }
}
