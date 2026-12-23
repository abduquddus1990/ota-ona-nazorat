package com.shield.parentalguard.push

import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import com.shield.parentalguard.ParentalGuardApp
import com.shield.parentalguard.R
import com.shield.parentalguard.location.JoylashuvKuzatuvchi
import com.shield.parentalguard.services.PersistentGuardService
import com.shield.parentalguard.ui.AppWebActivity
import com.shield.parentalguard.workers.JoyHozirWorker

/**
 * Push xabarlarini qabul qiladi.
 *
 * Ilova fonda bo'lsa, tizim xabarni o'zi ko'rsatadi ("qalqon" kanali). Ilova
 * ochiq turganda esa Firebase uni BIZGA beradi va o'zimiz ko'rsatmasak, SOS
 * jimgina yo'qolib ketadi.
 */
class QalqonMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        QalqonPush.sendToken(this, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // JIM BUYRUQLAR (bildirishnomasiz, faqat farzand telefoniga, 2026-12-09).
        // Ilgari bu yerda matnsiz xabar shunchaki tashlab yuborilardi.
        when (message.data["tur"]) {
            // "Yo'ldaman" yoqildi/o'chdi: joylashuv tezligini o'zgartiramiz.
            "tezkor" -> {
                val gacha = message.data["gacha"].orEmpty()
                val ms = try {
                    if (gacha.isBlank()) 0L else java.time.Instant.parse(gacha).toEpochMilli()
                } catch (_: Exception) { 0L }
                JoylashuvKuzatuvchi.tezkorniBelgila(this, ms)
                // Xizmat ishlayotgan bo'lsa — rejimni yangilaydi; to'xtagan bo'lsa — yoqadi.
                try { ParentalGuardApp.startMonitoring(this) } catch (_: Exception) {}
                JoylashuvKuzatuvchi.boshla(this)
                return
            }
            // Ota-ona "Hozir qayerda?" bosdi: 15 daqiqani kutmay, hoziroq yangi nuqta.
            "joy" -> {
                // Shoshilinch ish: tizim uni navbatga qo'ymay darhol bajaradi
                // (kunlik kvota tugasa — oddiy ish sifatida).
                val ish = OneTimeWorkRequestBuilder<JoyHozirWorker>()
                    .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                    .build()
                WorkManager.getInstance(this).enqueueUniqueWork("JoyHozir", ExistingWorkPolicy.REPLACE, ish)
                // Muhim push xizmatni fonda ochishga ruxsat beradi — o'lib qolgan
                // bo'lsa, shu yerda tiklanadi.
                if (!PersistentGuardService.ishlayapti) ParentalGuardApp.startMonitoring(this)
                return
            }
        }

        val title = message.notification?.title ?: message.data["title"] ?: "Qalqon AI"
        val body = message.notification?.body ?: message.data["body"] ?: return
        QalqonPush.createChannel(this)

        val open = Intent(this, AppWebActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            message.data["open"]?.let { putExtra("open", it) }
        }
        val pi = PendingIntent.getActivity(
            this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(this, QalqonPush.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            // Smart soat (Wear OS, Galaxy Watch) telefon bildirishnomalarini
            // o'zi ko'rsatadi; SOS esa "signal" toifasida — soat ham tebranadi.
            .setCategory(
                if (title.contains("SOS", ignoreCase = true) || body.contains("SOS", ignoreCase = true))
                    NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_MESSAGE
            )
            .extend(NotificationCompat.WearableExtender())
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try {
            NotificationManagerCompat.from(this).notify((System.currentTimeMillis() % 100000).toInt(), n)
        } catch (_: SecurityException) {
            // Bildirishnomaga ruxsat berilmagan (Android 13+) — ko'rsatib bo'lmaydi.
        }
    }
}
