package ai.fitme.app;

import android.content.Context;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.framework.CastOptions;
import com.google.android.gms.cast.framework.OptionsProvider;
import com.google.android.gms.cast.framework.SessionProvider;
import java.util.List;

/** Google Cast Android sender setup. fitme_cast_app_id (res/values/strings.xml) is the custom receiver ID;
 *  empty uses Google's Default Media Receiver. */
public class CastOptionsProvider implements OptionsProvider {
    @Override
    public CastOptions getCastOptions(Context context) {
        String id = context.getString(R.string.fitme_cast_app_id);
        if (id == null || id.isEmpty()) id = CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID;
        return new CastOptions.Builder().setReceiverApplicationId(id).build();
    }
    @Override
    public List<SessionProvider> getAdditionalSessionProviders(Context context) { return null; }
}
