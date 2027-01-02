package app.closet.mimimi;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;
import org.json.JSONObject;

/** Una vez al día busca una versión nueva en GitHub y avisa, aunque la app esté cerrada. De paso avisa de las referencias que ya se pueden completar. */
public class RevisarVersion extends JobService {

    static final String VERSION = "version";
    static final String REPO = "alecklisto-dot/Closet";
    private static final String CANAL = "actualizaciones";
    // Lejos de los ids de los avisos de la app, que empiezan en 1.
    private static final int ID = 900001;

    static void programar(Context contexto) {
        JobScheduler agenda = contexto.getSystemService(JobScheduler.class);
        // Reprogramar reiniciaría la cuenta de 24 horas en cada apertura.
        if (agenda.getPendingJob(ID) != null) return;
        agenda.schedule(
            new JobInfo.Builder(ID, new ComponentName(contexto, RevisarVersion.class))
                .setPeriodic(24 * 60 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build()
        );
    }

    @Override
    public boolean onStartJob(JobParameters parametros) {
        new Thread(() -> {
            try {
                Referencias.avisar(this);
                revisar();
            } catch (Exception e) {
                Log.w("RevisarVersion", "No se pudo revisar; se intenta mañana", e);
            }
            jobFinished(parametros, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters parametros) {
        return true;
    }

    private void revisar() throws Exception {
        HttpURLConnection conexion = (HttpURLConnection) new URL("https://api.github.com/repos/" + REPO + "/releases/latest").openConnection();
        conexion.setConnectTimeout(10000);
        conexion.setReadTimeout(10000);
        String etiqueta;
        try (InputStream entrada = conexion.getInputStream(); Scanner texto = new Scanner(entrada, "UTF-8").useDelimiter("\\A")) {
            etiqueta = new JSONObject(texto.next()).getString("tag_name");
        } finally {
            conexion.disconnect();
        }

        String actual = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        SharedPreferences memoria = getSharedPreferences(CANAL, MODE_PRIVATE);
        NotificationManager avisos = getSystemService(NotificationManager.class);
        if (!esMasNueva(etiqueta, actual) || etiqueta.equals(memoria.getString("avisada", "")) || !avisos.areNotificationsEnabled()) return;

        avisos.createNotificationChannel(new NotificationChannel(CANAL, "Actualizaciones", NotificationManager.IMPORTANCE_DEFAULT));
        String version = etiqueta.replace("v", "");
        Intent abrir = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra(VERSION, version);
        avisos.notify(
            ID,
            new NotificationCompat.Builder(this, CANAL)
                .setSmallIcon(R.drawable.ic_aviso)
                .setContentTitle("Hay una versión nueva de Clóset")
                .setContentText("Toca para actualizar a la " + version + ".")
                .setContentIntent(PendingIntent.getActivity(this, ID, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .build()
        );
        memoria.edit().putString("avisada", etiqueta).apply();
    }

    /** Misma regla que esMasNueva en src/logic.js. */
    static boolean esMasNueva(String etiqueta, String actual) {
        String[] a = etiqueta.replace("v", "").split("\\.");
        String[] b = actual.split("\\.");
        for (int i = 0; i < Math.min(a.length, b.length); i++) {
            int diferencia = Integer.parseInt(a[i]) - Integer.parseInt(b[i]);
            if (diferencia != 0) return diferencia > 0;
        }
        return false;
    }
}
