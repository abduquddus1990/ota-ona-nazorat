package com.shield.parentalguard.workers

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import com.google.android.gms.location.Priority
import com.shield.parentalguard.R
import com.shield.parentalguard.location.JoylashuvYuborish
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Ota-ona "Hozir qayerda?" bosdi (yoki internet tiklandi): faqat joylashuv,
 * ekran vaqti hisobotisiz — shuning uchun TelemetrySyncWorker'dan tezroq.
 *
 *  1) Wi-Fi/minora bo'yicha tez nuqta (6 s gacha). ±50 m dan aniq bo'lsa — yetadi.
 *  2) Aks holda aniq (GPS) nuqta kutiladi, 18 s gacha.
 *  3) Ikkalasi ham bo'lmasa — oxirgi ma'lum nuqta, o'z vaqti bilan.
 * Server ota-onaga 30 soniyagacha kutib turadi.
 */
class JoyHozirWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext
        val loc = nuqtaOl(ctx)
        if (loc != null) JoylashuvYuborish.yuborVaTasdiqla(ctx, loc)
        else JoylashuvYuborish.navbatniYubor(ctx)
        // Aloqa bo'lmasa nuqta navbatda turibdi — bu ishni takrorlash shart emas.
        Result.success()
    }

    private fun nuqtaOl(ctx: Context): Location? {
        val tez = JoylashuvYuborish.hozirgiNuqta(
            ctx, Priority.PRIORITY_BALANCED_POWER_ACCURACY, 6_000L, 20_000L
        )
        if (tez != null && tez.hasAccuracy() && tez.accuracy <= YETARLI_ANIQLIK_M) return tez
        val aniq = JoylashuvYuborish.hozirgiNuqta(ctx, Priority.PRIORITY_HIGH_ACCURACY, 18_000L, 0L)
        return listOfNotNull(tez, aniq).minByOrNull { if (it.hasAccuracy()) it.accuracy else Float.MAX_VALUE }
            ?: JoylashuvYuborish.oxirgiNuqta(ctx)
    }

    /**
     * Android 11 va undan eskisida "shoshilinch" ish qisqa muddatli
     * bildirishnoma bilan bajariladi; bu metod bo'lmasa ish xato beradi.
     */
    override suspend fun getForegroundInfo(): ForegroundInfo {
        val ctx = applicationContext
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val m = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            m.createNotificationChannel(
                NotificationChannel(KANAL, "Joylashuv so'rovi", NotificationManager.IMPORTANCE_LOW)
            )
        }
        val n: Notification = NotificationCompat.Builder(ctx, KANAL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Qalqon AI")
            .setContentText("Ota-onang qayerdaligingni so'radi — joylashuving yuborilmoqda")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ForegroundInfo(BILDIRISH_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            ForegroundInfo(BILDIRISH_ID, n)
        }
    }

    private companion object {
        const val KANAL = "QALQON_JOY_SOROV"
        const val BILDIRISH_ID = 9002
        const val YETARLI_ANIQLIK_M = 50f
    }
}
