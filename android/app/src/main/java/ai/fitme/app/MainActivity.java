package ai.fitme.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FitMeMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
