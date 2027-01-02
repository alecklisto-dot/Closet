package app.closet.mimimi;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Descarga el APK publicado en GitHub, lo guarda en caché y se lo entrega al instalador de Android. */
@CapacitorPlugin(name = "Actualizar")
public class Actualizar extends Plugin {

    private final ExecutorService hilo = Executors.newSingleThreadExecutor();

    private interface Tarea {
        void correr() throws Exception;
    }

    private void enHilo(PluginCall call, Tarea tarea) {
        hilo.execute(() -> {
            try {
                tarea.correr();
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        hilo.shutdown();
    }

    // Llega al tocar el aviso de versión nueva, también con la app cerrada: se guarda hasta que la página escuche.
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String version = intent.getStringExtra(RevisarVersion.VERSION);
        if (version == null) return;
        intent.removeExtra(RevisarVersion.VERSION);
        JSObject r = new JSObject();
        r.put("version", version);
        notifyListeners("abrir", r, true);
    }

    private File carpeta() {
        return new File(getContext().getCacheDir(), "actualizacion");
    }

    private static String version(PluginCall call) throws IOException {
        String version = call.getString("version", "");
        if (!version.matches("\\d+\\.\\d+\\.\\d+")) throw new IOException("Versión no válida");
        return version;
    }

    private void vaciar() {
        File[] archivos = carpeta().listFiles();
        if (archivos != null) for (File f : archivos) f.delete();
    }

    // Un APK entero, de esta misma app y de la versión que dice su nombre. La firma la comprueba Android al instalar.
    private boolean sirve(File apk, String version) {
        PackageInfo info = apk.isFile() ? getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0) : null;
        return info != null && getContext().getPackageName().equals(info.packageName) && version.equals(info.versionName);
    }

    /** Versión del instalador ya descargado y sano, si es más nueva que esta. */
    @PluginMethod
    public void instalador(PluginCall call) {
        enHilo(call, () -> {
            String actual = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
            Object version = JSObject.NULL;
            File[] archivos = carpeta().listFiles();
            if (archivos != null) {
                for (File f : archivos) {
                    String v = f.getName().replace(".apk", "");
                    if (sirve(f, v) && RevisarVersion.esMasNueva(v, actual)) version = v;
                    else f.delete();
                }
            }
            JSObject r = new JSObject();
            r.put("version", version);
            call.resolve(r);
        });
    }

    // Solo toma su nombre al terminar: uno a medias nunca se instala.
    @PluginMethod
    public void descargar(PluginCall call) {
        enHilo(call, () -> {
            String version = version(call);
            vaciar();
            carpeta().mkdirs();
            File parte = new File(carpeta(), "descarga.parte");
            HttpURLConnection conexion = (HttpURLConnection) new URL(
                "https://github.com/" + RevisarVersion.REPO + "/releases/download/v" + version + "/closet.apk").openConnection();
            conexion.setConnectTimeout(15000);
            conexion.setReadTimeout(15000);
            try (InputStream entrada = conexion.getInputStream(); FileOutputStream salida = new FileOutputStream(parte)) {
                long total = conexion.getContentLengthLong(), van = 0;
                int antes = -1;
                byte[] trozo = new byte[16384];
                for (int n; (n = entrada.read(trozo)) > 0; ) {
                    salida.write(trozo, 0, n);
                    van += n;
                    int ahora = total > 0 ? (int) (van * 100 / total) : 0;
                    if (ahora == antes) continue;
                    antes = ahora;
                    JSObject p = new JSObject();
                    p.put("p", ahora);
                    notifyListeners("progreso", p);
                }
            } finally {
                conexion.disconnect();
            }
            File apk = new File(carpeta(), version + ".apk");
            if (!parte.renameTo(apk) || !sirve(apk, version)) {
                vaciar();
                throw new IOException("La descarga llegó incompleta");
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void instalar(PluginCall call) {
        if (getContext().getPackageManager().canRequestPackageInstalls()) {
            abrirInstalador(call);
            return;
        }
        Intent ajuste = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        startActivityForResult(call, ajuste, "permisoInstalar");
    }

    @ActivityCallback
    private void permisoInstalar(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        if (getContext().getPackageManager().canRequestPackageInstalls()) abrirInstalador(call);
        else responder(call, "permiso");
    }

    private static void responder(PluginCall call, String estado) {
        JSObject r = new JSObject();
        r.put("estado", estado);
        call.resolve(r);
    }

    // El instalador normal de Android; se responde al abrirlo, sin esperar a que termine.
    private void abrirInstalador(PluginCall call) {
        enHilo(call, () -> {
            String version = version(call);
            File apk = new File(carpeta(), version + ".apk");
            if (!sirve(apk, version)) throw new IOException("El instalador guardado no sirve");
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent ver = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(ver);
                    responder(call, "abierto");
                } catch (ActivityNotFoundException e) {
                    call.reject("Android no pudo abrir el instalador", e);
                }
            });
        });
    }
}
