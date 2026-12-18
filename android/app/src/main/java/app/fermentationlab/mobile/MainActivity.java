package app.fermentationlab.mobile;

import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * La WebView ignore la taille de police choisie dans les réglages Android.
     * On la recopie dans le zoom de texte à chaque retour au premier plan
     * (un changement de taille de police recrée l'activité, onResume suit).
     */
    @Override
    public void onResume() {
        super.onResume();
        Bridge b = getBridge();
        WebView web = b == null ? null : b.getWebView();
        if (web == null) return;
        float scale = getResources().getConfiguration().fontScale;
        int zoom = Math.round(Math.max(0.85f, Math.min(2f, scale)) * 100);
        web.getSettings().setTextZoom(zoom);
    }
}
