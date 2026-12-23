package com.shield.parentalguard.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.shield.parentalguard.ParentalGuardApp
import java.util.concurrent.Executors

/**
 * Joylashuvni HARAKATGA qarab yuboradi (2026-12-09, tezlashtirildi 2026-12-23).
 *
 * Ilgari oddiy rejimda nuqtalar 10 daqiqagacha to'planib, birga kelardi va
 * "maktabga yetdi / uydan chiqdi" xabari kechikardi. Endi to'plash yo'q va
 * uch rejim bor (tanlov — HarakatRejimi):
 *
 *  TURIBDI — "balansli" aniqlik, ~2 daqiqada bir tekshiradi, faqat 50 m dan
 *            ko'p siljisa xabar beradi.
 *  YURIBDI — siljish sezilgach: aniq nuqta har ~60 s. 5 daqiqa siljimasa
 *            o'zi TURIBDI ga qaytadi.
 *  TEZKOR  — "Yo'ldaman" (server FCM orqali "tezkor" buyrug'i): har ~30 s.
 *
 * PersistentGuardService (doimiy bildirishnomali xizmat) uni boshqaradi —
 * ya'ni farzand telefonida kuzatuv yoqilgani doim ko'rinib turadi.
 */
object JoylashuvKuzatuvchi {
    private const val PREFS = "shield_guard_prefs"
    private const val KALIT_TEZKOR = "tezkor_gacha"
    private const val YUBORISH_MASOFA_M = 60f
    private const val TEZKOR_ORALIQ_MS = 20_000L
    private const val TEKSHIRUV_MS = 60_000L
    private const val YAROQSIZ_ANIQLIK_M = 500f

    private var client: FusedLocationProviderClient? = null
    private var callback: LocationCallback? = null
    private var rejim: Rejim? = null
    private val harakat = HarakatRejimi()
    private var tayanch: Location? = null
    private var oxirgiKelgan: Location? = null
    private var oxirgiYuborilgan: Location? = null
    private var oxirgiVaqt = 0L
    private val ijro = Executors.newSingleThreadExecutor()
    private val soat = Handler(Looper.getMainLooper())
    private var tekshiruv: Runnable? = null

    fun tezkorGacha(ctx: Context): Long =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(KALIT_TEZKOR, 0L)

    fun tezkorniBelgila(ctx: Context, gachaMs: Long) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KALIT_TEZKOR, gachaMs).apply()
    }

    private fun sorov(r: Rejim): LocationRequest = when (r) {
        Rejim.TEZKOR -> LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 30_000L)
            .setMinUpdateIntervalMillis(TEZKOR_ORALIQ_MS)
            .setMinUpdateDistanceMeters(15f)
            .build()
        Rejim.YURIBDI -> LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 60_000L)
            .setMinUpdateIntervalMillis(30_000L)
            .build()
        Rejim.TURIBDI -> LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 2 * 60_000L)
            .setMinUpdateIntervalMillis(60_000L)
            .setMinUpdateDistanceMeters(50f)
            .build()
    }

    @SuppressLint("MissingPermission")
    @Synchronized
    fun boshla(ctx: Context) {
        val app = ctx.applicationContext
        if (!ParentalGuardApp.hasLocationPermission(app)) return
        val yangi = harakat.rejim(tezkorGacha(app), System.currentTimeMillis())
        if (yangi == rejim && callback != null) return
        obunaniUz()

        val c = LocationServices.getFusedLocationProviderClient(app)
        val cb = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                result.lastLocation?.let { nuqta(app, it) }
            }
        }
        try {
            c.requestLocationUpdates(sorov(yangi), cb, Looper.getMainLooper())
        } catch (_: Exception) {
            return // ruxsat olib tashlangan yoki Google xizmatlari yo'q
        }
        client = c
        callback = cb
        rejim = yangi
        // Yo'l boshida darhol bitta nuqta: ota-ona masofani birinchi daqiqadan ko'rsin.
        if (yangi == Rejim.TEZKOR) oxirgiVaqt = 0L
        if (yangi != Rejim.TURIBDI) tekshiruvniQoy(app)
    }

    @Synchronized
    fun toxtat() {
        obunaniUz()
        harakat.tozala()
        tayanch = null
        oxirgiKelgan = null
        oxirgiYuborilgan = null
    }

    private fun obunaniUz() {
        callback?.let { cb ->
            try { client?.removeLocationUpdates(cb) } catch (_: Exception) {}
        }
        callback = null
        rejim = null
        tekshiruv?.let { soat.removeCallbacks(it) }
        tekshiruv = null
    }

    /**
     * Bola to'xtaganda yangi nuqta kelmasligi mumkin, shuning uchun aniq
     * (qimmat) rejimdan chiqishni nuqta emas, soat hal qiladi.
     */
    private fun tekshiruvniQoy(app: Context) {
        val r = object : Runnable {
            override fun run() = daqiqalik(app, this)
        }
        tekshiruv = r
        soat.postDelayed(r, TEKSHIRUV_MS)
    }

    @Synchronized
    private fun daqiqalik(app: Context, r: Runnable) {
        if (tekshiruv !== r) return
        val hozir = System.currentTimeMillis()
        val tinchlandi = harakat.tekshir(hozir)
        if (harakat.rejim(tezkorGacha(app), hozir) == rejim) {
            soat.postDelayed(r, TEKSHIRUV_MS)
            return
        }
        // Yo'l tugadi: qayerda to'xtagani ham ko'rinsin.
        val oxiri = oxirgiKelgan
        if (tinchlandi && oxiri != null && oxiri !== oxirgiYuborilgan) jonat(app, oxiri, hozir)
        boshla(app)
    }

    @Synchronized
    private fun nuqta(ctx: Context, loc: Location) {
        val hozir = System.currentTimeMillis()
        if (loc.hasAccuracy() && loc.accuracy > YAROQSIZ_ANIQLIK_M) return
        oxirgiKelgan = loc

        val t = tayanch
        var ozgardi = false
        if (t == null) {
            tayanch = loc
        } else {
            val siljish = t.distanceTo(loc)
            val xato = aniqlik(t) + aniqlik(loc)
            ozgardi = harakat.nuqta(siljish, xato, hozir)
            if (siljish > maxOf(HarakatRejimi.ENG_KAM_SILJISH_M, xato)) tayanch = loc
        }

        val oldin = oxirgiYuborilgan
        val yuborilsin = when {
            oldin == null -> true
            rejim == Rejim.TEZKOR -> hozir - oxirgiVaqt >= TEZKOR_ORALIQ_MS
            // Yo'l boshlandi yoki tugadi — uydan chiqish va yetib borishning
            // birinchi belgisi, masofani kutmaymiz.
            ozgardi -> true
            else -> oldin.distanceTo(loc) >= YUBORISH_MASOFA_M
        }
        if (yuborilsin) jonat(ctx, loc, hozir)
        boshla(ctx) // rejim o'zgargan bo'lsa almashtiradi, aks holda hech narsa qilmaydi
    }

    private fun aniqlik(l: Location): Float = if (l.hasAccuracy()) l.accuracy else 0f

    private fun jonat(ctx: Context, loc: Location, hozir: Long) {
        oxirgiYuborilgan = loc
        oxirgiVaqt = hozir
        val tasdiqBilan = rejim != Rejim.TEZKOR // tezkorda keyingi nuqta baribir 30 s da keladi
        ijro.execute {
            uygoqTut(ctx) {
                if (tasdiqBilan) JoylashuvYuborish.yuborVaTasdiqla(ctx, loc) else JoylashuvYuborish.yubor(ctx, loc)
            }
        }
    }

    /** Ekran o'chiq telefonda protsessor yuborish o'rtasida uxlab qolmasin (ko'pi bilan 90 s). */
    private fun uygoqTut(ctx: Context, ish: () -> Unit) {
        val qulf = try {
            (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "qalqon:joylashuv")
                .apply { setReferenceCounted(false); acquire(90_000L) }
        } catch (_: Exception) {
            null
        }
        try {
            ish()
        } catch (_: Exception) {
            // Yuborish xatosi kuzatuvni to'xtatmasin; nuqta navbatda qoladi.
        } finally {
            try { qulf?.release() } catch (_: Exception) {}
        }
    }
}
