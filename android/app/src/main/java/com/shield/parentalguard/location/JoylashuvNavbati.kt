package com.shield.parentalguard.location

import android.content.Context
import android.location.Location
import com.shield.parentalguard.security.SecurityKeyStoreManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Internet yo'qligida yuborilmagan nuqtalar (2026-12-23).
 *
 * Ilgari ular yo'qolardi: metro yoki aloqasiz ko'chada o'tgan yo'l xaritada
 * bo'sh qolardi, hudud xabari esa keyingi siljishgacha kelmasdi.
 *
 * Koordinatalar telefonda Keystore kaliti bilan shifrlab saqlanadi, ko'pi
 * bilan 60 ta va 23 soat (server 24 soatdan eskisini qabul qilmaydi).
 */
object JoylashuvNavbati {
    private const val PREFS = "shield_joy_navbat"
    private const val ENG_KOP = 60
    private const val MUDDAT_MS = 23 * 3_600_000L

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun json(loc: Location): JSONObject = JSONObject().apply {
        put("lat", loc.latitude)
        put("lng", loc.longitude)
        if (loc.hasAccuracy()) put("accuracyM", loc.accuracy.toDouble())
        put("recordedAt", loc.time)
    }

    @Synchronized
    fun oqi(ctx: Context): JSONArray {
        val enc = prefs(ctx).getString("enc", null) ?: return JSONArray()
        val iv = prefs(ctx).getString("iv", null) ?: return JSONArray()
        val hammasi = try {
            JSONArray(SecurityKeyStoreManager.decryptData(enc, iv))
        } catch (_: Exception) {
            tozala(ctx)
            return JSONArray()
        }
        val chegara = System.currentTimeMillis() - MUDDAT_MS
        val yaroqli = JSONArray()
        for (i in 0 until hammasi.length()) {
            val n = hammasi.optJSONObject(i) ?: continue
            if (n.optLong("recordedAt") > chegara) yaroqli.put(n)
        }
        return yaroqli
    }

    @Synchronized
    fun qosh(ctx: Context, loc: Location) {
        val eski = oqi(ctx)
        for (i in 0 until eski.length()) {
            if (eski.optJSONObject(i)?.optLong("recordedAt") == loc.time) return
        }
        eski.put(json(loc))
        val boshi = maxOf(0, eski.length() - ENG_KOP)
        val yangi = JSONArray()
        for (i in boshi until eski.length()) yangi.put(eski.get(i))
        saqla(ctx, yangi)
    }

    /** Server qabul qilgan nuqtalarni olib tashlaydi; shu orada qo'shilganlari qoladi. */
    @Synchronized
    fun olibTashla(ctx: Context, yuborilgan: JSONArray) {
        val vaqtlar = HashSet<Long>()
        for (i in 0 until yuborilgan.length()) {
            yuborilgan.optJSONObject(i)?.let { vaqtlar.add(it.optLong("recordedAt")) }
        }
        val hozirgi = oqi(ctx)
        val qoldi = JSONArray()
        for (i in 0 until hozirgi.length()) {
            val n = hozirgi.optJSONObject(i) ?: continue
            if (n.optLong("recordedAt") !in vaqtlar) qoldi.put(n)
        }
        if (qoldi.length() == 0) tozala(ctx) else saqla(ctx, qoldi)
    }

    /** Farzand uzilganda ham chaqiriladi — telefonda iz qolmasin. */
    @Synchronized
    fun tozala(ctx: Context) {
        prefs(ctx).edit().clear().apply()
    }

    private fun saqla(ctx: Context, nuqtalar: JSONArray) {
        try {
            val (enc, iv) = SecurityKeyStoreManager.encryptData(nuqtalar.toString())
            prefs(ctx).edit().putString("enc", enc).putString("iv", iv).apply()
        } catch (_: Exception) {
            // Keystore vaqtincha ishlamadi — ochiq matnda saqlamaymiz.
        }
    }
}
