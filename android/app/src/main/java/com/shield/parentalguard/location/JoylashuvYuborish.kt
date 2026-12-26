package com.shield.parentalguard.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.tasks.Tasks
import com.shield.parentalguard.ParentalGuardApp
import com.shield.parentalguard.network.DeviceCredentials
import com.shield.parentalguard.network.EncryptedNetworkClient
import com.shield.parentalguard.network.PairingApi
import com.shield.parentalguard.workers.JoyHozirWorker
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Nuqtani serverga yuborish — hamma yo'l (kuzatuvchi, "Hozir qayerda?",
 * aloqa tiklanishi) shu yerdan o'tadi. Fon oqimida chaqirilsin.
 */
object JoylashuvYuborish {

    enum class Natija { YUBORILDI, TASDIQ_KERAK, ALOQA_YOQ, RAD }

    private const val TASDIQ_KUTISH_MS = 12_000L

    /**
     * Bitta nuqta + navbatdagi (internetsiz yig'ilgan) nuqtalar bitta so'rovda.
     * Aloqa bo'lmasa nuqta navbatga tushadi va aloqa tiklanganda o'zi ketadi.
     */
    fun yubor(ctx: Context, loc: Location): Natija {
        val n = jonat(ctx, JoylashuvNavbati.json(loc))
        if (n == Natija.ALOQA_YOQ) {
            JoylashuvNavbati.qosh(ctx, loc)
            aloqaniKut(ctx)
        }
        return n
    }

    /** Yangi nuqta olib bo'lmaganda ham navbat yuboriladi (eng yangisi — asosiy nuqta). */
    fun navbatniYubor(ctx: Context) {
        val navbat = JoylashuvNavbati.oqi(ctx)
        val oxirgisi = navbat.optJSONObject(navbat.length() - 1) ?: return
        jonat(ctx, JSONObject(oxirgisi.toString()))
    }

    @Synchronized
    private fun jonat(ctx: Context, nuqta: JSONObject): Natija {
        val token = DeviceCredentials.readDeviceToken(ctx) ?: return Natija.RAD
        val navbat = JoylashuvNavbati.oqi(ctx)
        val tana = nuqta.apply {
            put("type", "report_location")
            put("deviceToken", token)
            if (navbat.length() > 0) put("oldingi", navbat)
        }.toString().toRequestBody("application/json; charset=utf-8".toMediaType())

        return try {
            val req = Request.Builder().url(PairingApi.OTA_ONA_BOT_URL).post(tana).build()
            EncryptedNetworkClient.client.newCall(req).execute().use { res ->
                when {
                    res.isSuccessful -> {
                        val j = try { JSONObject(res.body?.string().orEmpty()) } catch (_: Exception) { JSONObject() }
                        // Eski server "oldingiQabul" qaytarmaydi, -1 esa bazaga
                        // yozilmadi degani: ikkalasida ham nuqtalar saqlanib turadi.
                        if (navbat.length() > 0 && j.optInt("oldingiQabul", -1) >= 0) {
                            JoylashuvNavbati.olibTashla(ctx, navbat)
                        }
                        if (j.optBoolean("tasdiqKerak", false)) Natija.TASDIQ_KERAK else Natija.YUBORILDI
                    }
                    // Farzand oiladan chiqqan: hammasini TelemetrySyncWorker to'xtatadi.
                    res.code == 401 || res.code == 403 -> Natija.RAD
                    else -> Natija.ALOQA_YOQ
                }
            }
        } catch (_: Exception) {
            Natija.ALOQA_YOQ
        }
    }

    /** Internet paydo bo'lishi bilan yangi nuqta olinadi va navbat u bilan ketadi. */
    private fun aloqaniKut(ctx: Context) {
        val ish = OneTimeWorkRequestBuilder<JoyHozirWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("JoyNavbat", ExistingWorkPolicy.KEEP, ish)
    }

    /**
     * Yuboradi va server "ikkinchi o'lchov kerak" desa (hududdan chiqish bitta
     * nuqtaga ishonib aytilmaydi) — 12 soniyadan keyin aniq nuqta olib, BIR
     * MARTA yana yuboradi. Tasdiqning tasdig'i so'ralmaydi.
     */
    fun yuborVaTasdiqla(ctx: Context, loc: Location): Natija {
        val n = yubor(ctx, loc)
        if (n != Natija.TASDIQ_KERAK) return n
        try {
            Thread.sleep(TASDIQ_KUTISH_MS)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            return n
        }
        val ikkinchi = hozirgiNuqta(ctx, Priority.PRIORITY_HIGH_ACCURACY, 20_000L, 0L)
        // Server nuqtalarni vaqti bo'yicha farqlaydi: aynan o'sha nuqta tasdiq emas.
        if (ikkinchi == null || ikkinchi.time == loc.time) return n
        return yubor(ctx, ikkinchi)
    }

    /** Bitta yangi nuqta; ruxsat, xizmat yoki signal bo'lmasa — null. */
    @SuppressLint("MissingPermission")
    fun hozirgiNuqta(ctx: Context, aniqlik: Int, kutishMs: Long, engEskiMs: Long): Location? {
        if (!ParentalGuardApp.hasLocationPermission(ctx)) return null
        val bekor = CancellationTokenSource()
        return try {
            val req = CurrentLocationRequest.Builder()
                .setPriority(aniqlik)
                .setDurationMillis(kutishMs)
                .setMaxUpdateAgeMillis(engEskiMs)
                .build()
            Tasks.await(
                LocationServices.getFusedLocationProviderClient(ctx).getCurrentLocation(req, bekor.token),
                kutishMs + 2_000L, TimeUnit.MILLISECONDS
            )
        } catch (_: Exception) {
            null
        } finally {
            bekor.cancel()
        }
    }

    /** Tizimdagi oxirgi nuqta — haqiqiy vaqti bilan, "hozir" deb emas. */
    @SuppressLint("MissingPermission")
    fun oxirgiNuqta(ctx: Context): Location? {
        if (!ParentalGuardApp.hasLocationPermission(ctx)) return null
        return try {
            Tasks.await(LocationServices.getFusedLocationProviderClient(ctx).lastLocation, 3, TimeUnit.SECONDS)
        } catch (_: Exception) {
            null
        }
    }
}
