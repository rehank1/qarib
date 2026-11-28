package app.qarib.masjids;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.regex.Pattern;

/**
 * One-tap update: downloads the new APK from this app's own GitHub release (the URL is built here, never taken from
 * the web layer), checks it against the release's published SHA-256, then hands it to Android's PackageInstaller.
 * Android still verifies that the APK is signed with the same key. From the second update on (Android 12+), the app
 * is its own installer of record and the update installs without a confirmation tap.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String REPO = "https://github.com/rehank1/qarib/releases/download/v";
    private static final Pattern VERSION = Pattern.compile("^\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$");

    @PluginMethod
    public void install(PluginCall call) {
        String v = call.getString("version", "");
        if (!VERSION.matcher(v).matches()) { call.reject("bad version"); return; }
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            JSObject r = new JSObject(); r.put("status", "needs-permission"); call.resolve(r);
            return;
        }
        new Thread(() -> {
            try {
                String apk = "Qarib-v" + v + ".apk";
                String want = expectedHash(REPO + v + "/SHA256SUMS.txt", apk);
                if (want == null) throw new Exception("checksum not published");
                PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                int id = pi.createSession(p);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    HttpURLConnection c = open(REPO + v + "/" + apk);
                    long total = c.getContentLengthLong(), done = 0; int last = -1;
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    try (InputStream in = c.getInputStream(); OutputStream out = s.openWrite("qarib.apk", 0, total)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n); md.update(buf, 0, n); done += n;
                            int pct = total > 0 ? (int) (done * 100 / total) : -1;
                            if (pct != last) { last = pct; JSObject e = new JSObject(); e.put("percent", pct); notifyListeners("progress", e); }
                        }
                        s.fsync(out);
                    }
                    if (!hex(md.digest()).equalsIgnoreCase(want)) { s.abandon(); throw new Exception("download corrupted"); }
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    PendingIntent done2 = PendingIntent.getBroadcast(ctx, id, new Intent(ctx, InstallReceiver.class), flags);
                    s.commit(done2.getIntentSender());
                }
                JSObject r = new JSObject(); r.put("status", "installing"); call.resolve(r);
            } catch (Exception e) { call.reject(e.getMessage() == null ? "update failed" : e.getMessage()); }
        }).start();
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true); c.setConnectTimeout(15000); c.setReadTimeout(30000);
        if (c.getResponseCode() != 200) throw new Exception("download failed (" + c.getResponseCode() + ")");
        return c;
    }

    private static String expectedHash(String url, String file) throws Exception {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(open(url).getInputStream()))) {
            for (String line; (line = r.readLine()) != null; ) {
                String[] parts = line.trim().split("\\s+");
                if (parts.length == 2 && parts[1].replace("*", "").endsWith(file) && parts[0].matches("[0-9a-fA-F]{64}")) return parts[0];
            }
        }
        return null;
    }

    private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
}
