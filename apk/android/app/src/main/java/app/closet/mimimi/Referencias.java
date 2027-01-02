package app.closet.mimimi;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.core.app.NotificationCompat;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** Referencias que esperaban ropa: la página deja el día en que se completa cada una y se avisa una sola vez. */
final class Referencias {

    private static final String MEMORIA = "referencias";

    static void guardar(Context c, String fechas) {
        c.getSharedPreferences(MEMORIA, Context.MODE_PRIVATE).edit().putString("fechas", fechas).apply();
    }

    static void avisar(Context c) throws JSONException {
        SharedPreferences memoria = c.getSharedPreferences(MEMORIA, Context.MODE_PRIVATE);
        NotificationManager avisos = c.getSystemService(NotificationManager.class);
        if (!avisos.areNotificationsEnabled()) return;
        JSONObject fechas = new JSONObject(memoria.getString("fechas", "{}"));
        Set<String> avisadas = new HashSet<>(memoria.getStringSet("avisadas", new HashSet<>()));
        int nuevas = 0;
        for (java.util.Iterator<String> i = fechas.keys(); i.hasNext(); ) {
            String id = i.next(), marca = id + fechas.getString(id);
            if (fechas.getString(id).compareTo(LocalDate.now().toString()) <= 0 && avisadas.add(marca)) nuevas++;
        }
        if (nuevas == 0) return;
        avisos.createNotificationChannel(new NotificationChannel(MEMORIA, "Referencias", NotificationManager.IMPORTANCE_DEFAULT));
        avisos.notify(900002, new NotificationCompat.Builder(c, MEMORIA)
            .setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle(nuevas == 1 ? "Ya puedes completar tu referencia" : "Ya puedes completar " + nuevas + " referencias")
            .setContentText("Toda la ropa que necesitas está disponible.")
            .setContentIntent(PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build());
        memoria.edit().putStringSet("avisadas", avisadas).apply();
    }

    private Referencias() {}
}
