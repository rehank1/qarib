package app.qarib.masjids;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class); // one-tap in-app updates
        super.onCreate(savedInstanceState);
    }
}
