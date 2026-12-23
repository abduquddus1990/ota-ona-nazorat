package com.shield.parentalguard.location

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HarakatRejimiTest {
    private val daqiqa = 60_000L

    @Test
    fun siljisaYuribdi_beshDaqiqadanKeyinTuribdi() {
        val h = HarakatRejimi()
        assertEquals(Rejim.TURIBDI, h.rejim(0, daqiqa))
        assertTrue(h.nuqta(120f, 30f, daqiqa))
        assertEquals(Rejim.YURIBDI, h.rejim(0, daqiqa))
        assertFalse(h.nuqta(5f, 20f, 3 * daqiqa))
        assertFalse(h.tekshir(5 * daqiqa))
        assertTrue(h.tekshir(6 * daqiqa))
        assertEquals(Rejim.TURIBDI, h.rejim(0, 6 * daqiqa))
    }

    @Test
    fun binoIchidagiSakrashHarakatEmas() {
        val h = HarakatRejimi()
        assertFalse(h.nuqta(140f, 180f, daqiqa))
        assertFalse(h.yuribdi)
    }

    @Test
    fun tezkorUstun_muddatiTugasaOzgaradi() {
        val h = HarakatRejimi()
        h.nuqta(200f, 10f, daqiqa)
        assertEquals(Rejim.TEZKOR, h.rejim(10 * daqiqa, 2 * daqiqa))
        assertEquals(Rejim.YURIBDI, h.rejim(10 * daqiqa, 10 * daqiqa))
    }
}
