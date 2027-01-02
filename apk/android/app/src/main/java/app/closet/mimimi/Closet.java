package app.closet.mimimi;

import android.Manifest;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Lo que la página no puede hacer sola dentro de la app. La usa nativo.js. */
@CapacitorPlugin(name = "Closet", permissions = @Permission(alias = "avisos", strings = Manifest.permission.POST_NOTIFICATIONS))
public class Closet extends Plugin {

    static final String RESUMEN = "resumen.json"; // lo lee CompartirResumen
    private static final int MAX_IMAGEN = 30 * 1024 * 1024;

    private final ExecutorService hilo = Executors.newSingleThreadExecutor();

    private interface Tarea {
        void correr() throws Exception;
    }

    private void enHilo(PluginCall call, Tarea tarea) {
        hilo.execute(() -> {
            try {
                tarea.correr();
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        hilo.shutdown();
    }

    // Una imagen compartida desde Pinterest u otra app. Queda retenida hasta que la página escuche.
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        String tipo = intent.getType();
        intent.setAction(Intent.ACTION_MAIN); // que no vuelva a entrar al girar o reabrir
        hilo.execute(() -> {
            JSObject r = new JSObject();
            try {
                if (uri != null && "content".equals(uri.getScheme()) && tipo != null && tipo.startsWith("image/")) {
                    r.put("imagen", "data:" + tipo + ";base64," + Base64.encodeToString(leer(uri), Base64.NO_WRAP));
                }
            } catch (IOException | SecurityException e) {
                // Sin la imagen, la página explica cómo elegirla.
            }
            notifyListeners("compartido", r, true);
        });
    }

    private byte[] leer(Uri uri) throws IOException {
        try (InputStream entrada = getContext().getContentResolver().openInputStream(uri)) {
            if (entrada == null) throw new IOException("Sin imagen");
            ByteArrayOutputStream salida = new ByteArrayOutputStream();
            byte[] trozo = new byte[16384];
            for (int n; (n = entrada.read(trozo)) > 0; ) {
                salida.write(trozo, 0, n);
                if (salida.size() > MAX_IMAGEN) throw new IOException("La imagen es demasiado grande");
            }
            return salida.toByteArray();
        }
    }

    // La copia llega por partes: con muchas fotos pesa decenas de megas. Va a Descargas.
    @PluginMethod
    public void guardarCopia(PluginCall call) {
        enHilo(call, () -> {
            File parte = new File(getContext().getCacheDir(), "copia.parte");
            try (FileOutputStream salida = new FileOutputStream(parte, !call.getBoolean("inicio", false))) {
                salida.write(call.getString("datos", "").getBytes(StandardCharsets.UTF_8));
            }
            if (!call.getBoolean("fin", false)) return;
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, call.getString("nombre", "closet.json"));
            v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri destino = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (destino == null) throw new IOException("Android no dejó guardar en Descargas");
            try (OutputStream salida = getContext().getContentResolver().openOutputStream(destino)) {
                Files.copy(parte.toPath(), salida);
            } catch (IOException e) {
                getContext().getContentResolver().delete(destino, null, null); // una copia a medias no sirve
                throw e;
            } finally {
                parte.delete();
            }
        });
    }

    @PluginMethod
    public void compartirDia(PluginCall call) {
        enHilo(call, () -> {
            File nuevo = new File(getContext().getFilesDir(), RESUMEN + ".nuevo");
            Files.write(nuevo.toPath(), call.getString("texto", "").getBytes(StandardCharsets.UTF_8));
            if (!nuevo.renameTo(new File(getContext().getFilesDir(), RESUMEN))) throw new IOException("No se pudo guardar");
        });
    }

    @PluginMethod
    public void referencias(PluginCall call) {
        Referencias.guardar(getContext(), call.getString("fechas", "{}"));
        call.resolve();
    }

    @PluginMethod
    public void permitirAvisos(PluginCall call) {
        if (android.os.Build.VERSION.SDK_INT >= 33 && getPermissionState("avisos") != PermissionState.GRANTED) requestPermissionForAlias("avisos", call, "trasPermiso");
        else trasPermiso(call);
    }

    @PermissionCallback
    private void trasPermiso(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ok", getContext().getSystemService(android.app.NotificationManager.class).areNotificationsEnabled());
        call.resolve(r);
    }
}
