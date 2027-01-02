package app.closet.mimimi;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** Entrega a la app Resumen diario, y a ninguna otra, el resumen que dejó escrito la página. Solo lectura. */
public class CompartirResumen extends ContentProvider {

    private static final String LECTOR = "app.resumen.diario";
    // SHA-256 del certificado con que se firma Resumen diario: el nombre del paquete solo no prueba quién es.
    private static final String FIRMA = "557BD05BE09F250FFFAFE044194592F2148E8B20559F1EB024349737CE245D4A";

    private boolean permitido() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || !LECTOR.equals(getCallingPackage())) return false;
        byte[] firma = new byte[32];
        for (int i = 0; i < 32; i++) firma[i] = (byte) Integer.parseInt(FIRMA.substring(i * 2, i * 2 + 2), 16);
        return getContext().getPackageManager().hasSigningCertificate(LECTOR, firma, PackageManager.CERT_INPUT_SHA256);
    }

    @Override
    public Bundle call(String metodo, String arg, Bundle extras) {
        if (!permitido()) throw new SecurityException("Solo para Resumen diario");
        Bundle r = new Bundle();
        try {
            r.putString("json", new String(Files.readAllBytes(new File(getContext().getFilesDir(), Closet.RESUMEN).toPath()), StandardCharsets.UTF_8));
        } catch (IOException e) {
            // Todavía no se ha abierto la app: va sin "json".
        }
        return r;
    }

    @Override public boolean onCreate() { return true; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
