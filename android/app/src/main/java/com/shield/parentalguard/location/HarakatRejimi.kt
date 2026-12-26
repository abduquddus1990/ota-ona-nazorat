package com.shield.parentalguard.location

/**
 * Joylashuv qanchalik tez-tez o'lchanishini tanlaydi (2026-12-23).
 *
 * Android'ga bog'liq emas — faqat raqamlar, shuning uchun alohida sinaladi
 * (app/src/test/.../HarakatRejimiTest.kt).
 *
 *  TURIBDI  — bola joyida: kam o'lchanadi, batareya tejaladi.
 *  YURIBDI  — siljish sezildi: har ~60 s aniq nuqta. Uydan chiqish xabari
 *             ikki o'lchov talab qiladi, shuning uchun u shu rejimda ~1–2
 *             daqiqada boradi (ilgari 5–15 daqiqa).
 *  TEZKOR   — "Yo'ldaman" yoqilgan (server buyrug'i).
 */
enum class Rejim { TURIBDI, YURIBDI, TEZKOR }

class HarakatRejimi {
    var yuribdi = false
        private set
    private var oxirgiHarakatMs = 0L

    fun rejim(tezkorGachaMs: Long, hozirMs: Long): Rejim = when {
        tezkorGachaMs > hozirMs -> Rejim.TEZKOR
        yuribdi -> Rejim.YURIBDI
        else -> Rejim.TURIBDI
    }

    /**
     * Yangi nuqta. siljishM — oldingi TAYANCH nuqtadan masofa, xatoM — ikki
     * nuqta aniqligining yig'indisi: bino ichidagi Wi-Fi "sakrashi" harakat
     * deb hisoblanmasin. Rejim o'zgargan bo'lsa true.
     */
    fun nuqta(siljishM: Float, xatoM: Float, hozirMs: Long): Boolean {
        val oldin = yuribdi
        if (siljishM > maxOf(ENG_KAM_SILJISH_M, xatoM)) {
            yuribdi = true
            oxirgiHarakatMs = hozirMs
        } else {
            tekshir(hozirMs)
        }
        return oldin != yuribdi
    }

    /** Vaqt o'tdi: anchadan beri siljimasa — tinch rejim. O'zgargan bo'lsa true. */
    fun tekshir(hozirMs: Long): Boolean {
        if (yuribdi && hozirMs - oxirgiHarakatMs >= TINCHLANISH_MS) {
            yuribdi = false
            return true
        }
        return false
    }

    fun tozala() {
        yuribdi = false
        oxirgiHarakatMs = 0L
    }

    companion object {
        const val ENG_KAM_SILJISH_M = 60f
        const val TINCHLANISH_MS = 5 * 60_000L
    }
}
