package com.shield.parentalguard.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.os.Looper
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.shield.parentalguard.ParentalGuardApp
import com.shield.parentalguard.network.DeviceCredentials
import com.shield.parentalguard.network.EncryptedNetworkClient
import com.shield.parentalguard.network.PairingApi
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Joylashuvni HARAKATGA qarab yuboradi (2026-12-09).
 *
 * Ilgari joylashuv faqat TelemetrySyncWorker orqali, har 15 daqiqada (Android
 * ko'pincha bundan ham kech) olinardi. Bola maktabdan uyga 15 daqiqada
 * yetib boradi — ota-ona yo'lni umuman ko'rmasdi.
 *
 * Endi ikki rejim (Google Fused Location — GPS, Wi-Fi va minorani birga
 * ishlatadi, bino ichida ham tez va batareyani kam yeydi):
 *
 *  ODDIY   — "balansli" aniqlik, eng ko'pi har 2–5 daqiqada, faqat 100 m dan
 *            ko'p siljiganda; serverga 150 m dan ko'p siljisa yuboriladi.
 *            Bola joyida tursa — hech narsa qilmaydi, batareya sarflanmaydi.
 *  TEZKOR  — "Yo'ldaman" yoqilganda (server FCM orqali "tezkor" buyrug'ini
 *            yuboradi): yuqori aniqlik, har ~30 s. Muddat tugashi bilan
 *            o'zi ODDIY rejimga qaytadi.
 *
 * PersistentGuardService (doimiy bildirishnomali xizmat) uni boshqaradi —
 * ya'ni farzand telefonida kuzatuv yoqilgani doim ko'rinib turadi.
 */
object JoylashuvKuzatuvchi {
    private const val PREFS = "shield_guard_prefs"
    private const val KALIT_TEZKOR = "tezkor_gacha"
    private const val ODDIY_MASOFA_M = 150f
    private const val TEZKOR_ORALIQ_MS = 20_000L

    private var client: FusedLocationProviderClient? = null
    private var callback: LocationCallback? = null
    private var rejim: String? = null
    private var oxirgiYuborilgan: Location? = null
    private var oxirgiVaqt = 0L
    private val ijro = Executors.newSingleThreadExecutor()

    fun tezkorGacha(ctx: Context): Long =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(KALIT_TEZKOR, 0L)

    fun tezkorniBelgila(ctx: Context, gachaMs: Long) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KALIT_TEZKOR, gachaMs).apply()
    }

    @SuppressLint("MissingPermission")
    @Synchronized
    fun boshla(ctx: Context) {
        val app = ctx.applicationContext
        if (!ParentalGuardApp.hasLocationPermission(app)) return
        val tezkor = tezkorGacha(app) > System.currentTimeMillis()
        val yangiRejim = if (tezkor) "tezkor" else "oddiy"
        if (yangiRejim == rejim && callback != null) return
        toxtat()

        val c = LocationServices.getFusedLocationProviderClient(app)
        val req = if (tezkor) {
            LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 30_000L)
                .setMinUpdateIntervalMillis(TEZKOR_ORALIQ_MS)
                .setMinUpdateDistanceMeters(15f)
                .build()
        } else {
            LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 5 * 60_000L)
                .setMinUpdateIntervalMillis(2 * 60_000L)
                .setMinUpdateDistanceMeters(100f)
                .setMaxUpdateDelayMillis(10 * 60_000L)
                .build()
        }
        val cb = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                result.lastLocation?.let { nuqta(app, it, tezkor) }
            }
        }
        try {
            c.requestLocationUpdates(req, cb, Looper.getMainLooper())
        } catch (_: SecurityException) {
            return
        } catch (_: Exception) {
            return
        }
        client = c
        callback = cb
        rejim = yangiRejim
        if (tezkor) {
            // Yo'l boshida darhol bitta nuqta: ota-ona masofani birinchi daqiqadan ko'rsin.
            oxirgiVaqt = 0L
        }
    }

    @Synchronized
    fun toxtat() {
        val cb = callback
        if (cb != null) {
            try { client?.removeLocationUpdates(cb) } catch (_: Exception) {}
        }
        callback = null
        rejim = null
    }

    private fun nuqta(ctx: Context, loc: Location, tezkor: Boolean) {
        val hozir = System.currentTimeMillis()
        if (tezkor && tezkorGacha(ctx) <= hozir) {
            // "Yo'ldaman" muddati tugadi — oddiy rejimga qaytamiz.
            boshla(ctx)
            return
        }
        if (!tezkor && loc.hasAccuracy() && loc.accuracy > 500f) return
        val oldin = oxirgiYuborilgan
        if (tezkor) {
            if (hozir - oxirgiVaqt < TEZKOR_ORALIQ_MS) return
        } else {
            val masofa = oldin?.distanceTo(loc) ?: Float.MAX_VALUE
            if (masofa < ODDIY_MASOFA_M) return
        }
        oxirgiYuborilgan = loc
        oxirgiVaqt = hozir
        ijro.execute { yubor(ctx, loc) }
    }

    /** report_location — server geozonalar va "Yo'ldaman"ni shu nuqta bilan tekshiradi. */
    fun yubor(ctx: Context, loc: Location): Boolean {
        val token = DeviceCredentials.readDeviceToken(ctx) ?: return false
        val body = JSONObject().apply {
            put("type", "report_location")
            put("deviceToken", token)
            put("lat", loc.latitude)
            put("lng", loc.longitude)
            if (loc.hasAccuracy()) put("accuracyM", loc.accuracy)
            put("recordedAt", loc.time)
        }.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        return try {
            val req = Request.Builder().url(PairingApi.OTA_ONA_BOT_URL).post(body).build()
            EncryptedNetworkClient.client.newCall(req).execute().use { it.isSuccessful }
        } catch (_: Exception) {
            false
        }
    }
}
