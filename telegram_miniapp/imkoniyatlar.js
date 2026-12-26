/*
 * QALQON AI — YANGI IMKONIYATLAR (2026-12-09)
 *
 * app.js juda katta (7 000+ qator), shuning uchun yangi, mustaqil qismlar
 * shu yerda:
 *   1. Pro tarif oynasi (bepul davr sanasi bilan)
 *   2. "2 daqiqada ulash" ustasi: ism → QR va havola → "ulandi ✅"
 *   3. Telefon asosiy ekraniga belgi (Telegram addToHomeScreen)
 *   4. AI do'stga OVOZ bilan savol (WAV yozib yuboriladi)
 *   5. AI javobi "yozilayotgandek" ochilishi
 *
 * app.js dagi umumiy narsalar ishlatiladi: QALQON_BOT_FN, escapeHtml,
 * openSubpage, closeSubpage, currentLang, currentAppRole, safeAiHtml,
 * aiRemainingNote, appendChildUserMessage, appendChildAiMessage.
 * Fayl app.js DAN KEYIN yuklanadi (index.html).
 */
(function () {
    'use strict';

    const tgApp = () => (window.Telegram && window.Telegram.WebApp) || null;
    const ru = () => (typeof currentLang !== 'undefined' && currentLang === 'ru');
    const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s == null ? '' : s));

    async function server(body) {
        const r = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        let j = null;
        try { j = await r.json(); } catch (e) { j = { ok: false, error: 'Server javobi tushunarsiz.' }; }
        if (j && typeof j === 'object') j._status = r.status;
        return j;
    }

    function sanaMatni(iso) {
        try {
            const d = new Date(iso);
            const oylar = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
            return d.getDate() + '-' + oylar[d.getMonth()];
        } catch (e) { return ''; }
    }

    // =====================================================================
    // 1. PRO TARIF OYNASI
    // Menyuda doim turadi (egasi talabi). Hozir bepul davr: hamma Pro.
    // To'lov ulanganda shu oynaga "Pro'ga o'tish" tugmasi qo'shiladi.
    // =====================================================================
    // Har qator SERVERDAGI haqiqiy cheklovga mos (getPlan tekshiruvlari).
    // Bu yerga yozishdan oldin index.ts da shu cheklov borligini tekshiring:
    // ilgari jadval "Yo'ldaman" va haftalik hisobotni Pro deb ko'rsatardi,
    // aslida ular bepul tarifda ham ochiq edi.
    const PRO_BOLIMLAR = [
        ['📍 Joylashuv', [
            ['Joylashuvni so\'rash', 'Tugmani bossang, farzand telefoni yangi joyini yuboradi', 'kuniga 2 marta', 'cheklovsiz'],
            ['Kuzatiladigan farzandlar', 'Joylashuvini so\'rash mumkin bo\'lganlar', '1 ta', 'hammasi'],
            ['Uy va maktab xabarlari', '«Yetib keldi» va «chiqdi»', '2 ta hudud', 'cheklovsiz'],
            ['«Hali qaytmadi»', 'Odatdagi vaqtda uyga kelmasa, xabar beradi', '—', '✓'],
            ['Kun marshruti', 'Farzand qayerlarda bo\'lgani', 'bugun, 8 nuqta', '30 kun'],
            ['Jonli joylashuv', 'Farzand Telegram\'da yoqqanda', '2 soat', '8 soat'],
            ['«Yo\'ldaman»', 'Yo\'lga chiqqanda jonli kuzatish', '✓', '✓']
        ]],
        ['🧠 O\'qish va ekran', [
            ['AI do\'st savollari', 'Har bir farzandga', 'kuniga 20', 'kuniga 40'],
            ['Ekran vaqti hisoboti', 'Qaysi ilovada qancha vaqt', '—', '✓'],
            ['Haftalik hisobot', 'Farzandingiz haftasi qisqacha', '✓', '✓']
        ]],
        ['🛡️ Doim bepul', [
            ['SOS tugmasi', 'Pullik bo\'lmaydi', '✓', '✓'],
            ['Oila chati', '', '✓', '✓'],
            ['Ball va sovg\'alar', '', '✓', '✓']
        ]]
    ];

    window.qalqonProOch = async function () {
        if (typeof openSubpage === 'function') openSubpage('modal-pro');
        const box = document.getElementById('proOynaIchi');
        if (!box) return;
        box.innerHTML =
            '<div class="pro-holat" id="proHolat">…</div>' +
            '<div class="pro-jadval pro-boshqator"><div class="pro-qator pro-bosh"><span></span><b>Bepul</b><b>Pro</b></div></div>' +
            PRO_BOLIMLAR.map(b =>
                '<div class="pro-bolim">' + esc(b[0]) + '</div><div class="pro-jadval">' +
                b[1].map(q => '<div class="pro-qator"><span>' + esc(q[0]) + (q[1] ? '<small>' + esc(q[1]) + '</small>' : '') + '</span><i>' + esc(q[2]) + '</i><b>' + esc(q[3]) + '</b></div>').join('') +
                '</div>').join('') +
            '<p class="pro-izoh">Pro narxi va to\'lov usullari bepul davr tugashidan oldin e\'lon qilinadi. Hozir hech narsa to\'lash shart emas.</p>';
        const holat = document.getElementById('proHolat');
        try {
            const j = await server({ type: 'plan_status' });
            if (j && j.ok && j.bepulDavrTugashi) {
                holat.innerHTML = '🎁 <b>Hozir Pro hamma uchun bepul</b><br><span>' + esc(sanaMatni(j.bepulDavrTugashi)) + 'gacha barcha imkoniyatlar ochiq.</span>';
                holat.className = 'pro-holat ochiq';
            } else if (j && j.ok && j.plan === 'pro') {
                holat.innerHTML = '💎 <b>Sizda Pro tarif</b>';
                holat.className = 'pro-holat ochiq';
            } else {
                holat.innerHTML = '<b>Sizda bepul tarif</b><br><span>Pro tez orada sotuvga chiqadi.</span>';
                holat.className = 'pro-holat';
            }
        } catch (e) {
            holat.textContent = '';
        }
    };

    // =====================================================================
    // 2. "2 DAQIQADA ULASH" USTASI
    // Ilgari ulash uch xil joyda edi (Telegram taklifi, Android kodi, oila
    // kodi). Endi bitta yo'l: ism → QR/havola → farzand bosadi → "ulandi".
    // Android ilova — to'liq himoya (fon joylashuvi, SOS), shuning uchun
    // u birinchi; farzandda Android bo'lmasa — Telegram orqali.
    // =====================================================================
    let ulashKuzatuv = null;

    function qrYukla() {
        if (window.qrcode) return Promise.resolve();
        return new Promise((ok, xato) => {
            const s = document.createElement('script');
            s.src = 'vendor/qrcode/qrcode.js?v=2.0.4';
            s.onload = ok;
            s.onerror = xato;
            document.body.appendChild(s);
        });
    }

    async function qrChiz(el, matn) {
        try {
            await qrYukla();
            const q = window.qrcode(0, 'M');
            q.addData(matn);
            q.make();
            el.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
        } catch (e) {
            el.innerHTML = '';
        }
    }

    function ulashQadam(n) {
        document.querySelectorAll('#modal-ulash .ulash-qadam').forEach(q => q.classList.toggle('hidden', q.dataset.q !== String(n)));
        document.querySelectorAll('#modal-ulash .ulash-nuqta').forEach((d, i) => d.classList.toggle('faol', i < n));
    }

    window.qalqonUlashOch = function () {
        if (ulashKuzatuv) { clearInterval(ulashKuzatuv); ulashKuzatuv = null; }
        if (typeof openSubpage === 'function') openSubpage('modal-ulash');
        const ism = document.getElementById('ulashIsm');
        if (ism) ism.value = '';
        const x = document.getElementById('ulashXato');
        if (x) x.textContent = '';
        ulashQadam(1);
    };

    window.qalqonUlashBoshla = async function (usul) {
        const ism = (document.getElementById('ulashIsm') || {}).value || '';
        const sinf = Number((document.getElementById('ulashSinf') || {}).value) || 5;
        const xato = document.getElementById('ulashXato');
        if (!ism.trim()) { if (xato) xato.textContent = 'Farzandingiz ismini yozing.'; return; }
        if (xato) xato.textContent = '';
        const tugmalar = document.querySelectorAll('#modal-ulash .ulash-usul');
        tugmalar.forEach(b => b.disabled = true);
        try {
            let havola = '', kod = '', izoh = '';
            if (usul === 'android') {
                const oldin = await server({ type: 'list_devices' });
                const borIdlar = new Set(((oldin && oldin.devices) || []).map(d => d.id));
                const j = await server({ type: 'create_device_pair_code', childName: ism.trim() });
                if (!j || !j.ok) throw new Error((j && j.error) || 'Kod olinmadi');
                kod = j.pairCode;
                havola = 'https://qalqonai.uz/ulash/?code=' + encodeURIComponent(kod);
                izoh = 'Farzandingiz telefonida QR kodni kamera bilan skanerlasin yoki havolani ochsin. Ilova o\'zi ochiladi va kod yozilgan bo\'ladi — faqat "Ulash"ni bosadi.';
                ulashniKuzat(() => server({ type: 'list_devices' }).then(r =>
                    ((r && r.devices) || []).some(d => !borIdlar.has(d.id))));
            } else {
                const oldin = await server({ type: 'list_children' });
                const borBolalar = new Set(((oldin && oldin.children) || []).map(c => c.child_id));
                const j = await server({ type: 'create_child_invite', childName: ism.trim(), childGrade: sinf });
                if (!j || !j.ok) throw new Error((j && j.error) || 'Havola olinmadi');
                kod = j.code;
                havola = j.link || '';
                izoh = 'Farzandingiz o\'z Telegram\'ida havolani ochadi va 4 ta qoidaga rozilik beradi.';
                ulashniKuzat(() => server({ type: 'list_children' }).then(r =>
                    ((r && r.children) || []).some(c => /^tg_/.test(c.child_id || '') && !borBolalar.has(c.child_id))));
            }
            document.getElementById('ulashKod').textContent = kod || '';
            document.getElementById('ulashIzoh').textContent = izoh;
            const ulash = document.getElementById('ulashYubor');
            const matn = ism.trim() + (usul === 'android'
                ? ", telefoningni Qalqon AI'ga ulash uchun shu havolani bos:"
                : ", Qalqon AI'ga qo'shilish uchun shu havolani bos:");
            ulash.onclick = () => {
                const url = 'https://t.me/share/url?url=' + encodeURIComponent(havola) + '&text=' + encodeURIComponent(matn);
                const t = tgApp();
                if (t && typeof t.openTelegramLink === 'function') t.openTelegramLink(url);
                else window.open(url, '_blank');
            };
            await qrChiz(document.getElementById('ulashQr'), havola);
            document.getElementById('ulashKutish').textContent = '⏳ Farzandingiz ulanishini kutyapmiz…';
            ulashQadam(2);
        } catch (e) {
            if (xato) xato.textContent = String(e.message || e);
        } finally {
            tugmalar.forEach(b => b.disabled = false);
        }
    };

    function ulashniKuzat(tekshir) {
        if (ulashKuzatuv) clearInterval(ulashKuzatuv);
        const boshlandi = Date.now();
        ulashKuzatuv = setInterval(async () => {
            const modal = document.getElementById('modal-ulash');
            if (!modal || !modal.classList.contains('active') || Date.now() - boshlandi > 15 * 60 * 1000) {
                clearInterval(ulashKuzatuv); ulashKuzatuv = null; return;
            }
            try {
                if (await tekshir()) {
                    clearInterval(ulashKuzatuv); ulashKuzatuv = null;
                    const ism = (document.getElementById('ulashIsm') || {}).value || 'Farzandingiz';
                    document.getElementById('ulashTayyor').textContent = ism.trim() + ' ulandi!';
                    ulashQadam(3);
                    const t = tgApp();
                    if (t && t.HapticFeedback && t.HapticFeedback.notificationOccurred) t.HapticFeedback.notificationOccurred('success');
                    if (typeof syncChildrenFromServer === 'function') { try { syncChildrenFromServer(); } catch (e) {} }
                }
            } catch (e) { /* keyingi urinishda */ }
        }, 4000);
    }

    // =====================================================================
    // 3. TELEFON ASOSIY EKRANIGA BELGI (Telegram Mini Apps 8.0+)
    // Ota-ona ilovani 3-marta ochganda bir marta taklif qilinadi; rad etsa
    // qayta bezovta qilinmaydi. Sozlamalarda tugma doim bor.
    // =====================================================================
    window.qalqonAsosiyEkranga = function () {
        const t = tgApp();
        if (t && typeof t.addToHomeScreen === 'function' && t.isVersionAtLeast && t.isVersionAtLeast('8.0')) {
            t.addToHomeScreen();
        } else {
            alert("Telegram'ingiz eski — yangilang yoki bot menyusidagi \"Ota-ona paneli\" tugmasidan foydalaning.");
        }
        const b = document.getElementById('asosiyEkranTaklif');
        if (b) b.remove();
    };

    function asosiyEkranTaklifi() {
        const t = tgApp();
        if (!t || typeof t.checkHomeScreenStatus !== 'function' || !t.isVersionAtLeast || !t.isVersionAtLeast('8.0')) return;
        let n = 0;
        try {
            n = Number(localStorage.getItem('qalqon_ochilish') || 0) + 1;
            localStorage.setItem('qalqon_ochilish', String(n));
            if (localStorage.getItem('qalqon_asosiy_ekran_rad')) return;
        } catch (e) { return; }
        if (n < 3) return;
        t.checkHomeScreenStatus((holat) => {
            if (holat !== 'missing') return;
            const bosh = document.getElementById('boshEkran');
            if (!bosh || document.getElementById('asosiyEkranTaklif')) return;
            const d = document.createElement('div');
            d.id = 'asosiyEkranTaklif';
            d.className = 'asosiy-ekran-taklif';
            d.innerHTML = '<span class="material-symbols-outlined">smartphone</span>' +
                '<div><b>Telefon ekraniga qo\'shing</b><small>Keyingi safar bir bosishda ochiladi</small></div>' +
                '<button type="button" class="qosh">Qo\'shish</button><button type="button" class="yop" aria-label="Yopish">×</button>';
            d.querySelector('.qosh').onclick = window.qalqonAsosiyEkranga;
            d.querySelector('.yop').onclick = () => { try { localStorage.setItem('qalqon_asosiy_ekran_rad', '1'); } catch (e) {} d.remove(); };
            bosh.parentNode.insertBefore(d, bosh.nextSibling);
        });
    }

    // =====================================================================
    // 4. AI DO'STGA OVOZ BILAN SAVOL
    // Brauzer yozgan webm'ni Gemini rasman qabul qilmaydi, shuning uchun
    // ovoz to'g'ridan-to'g'ri 16 kHz mono WAV'ga yoziladi (25 s ≈ 800 KB).
    // Mikrofon ruxsati bo'lmasa — botga ovozli xabar yuborishni taklif
    // qilamiz (bot ham AI do'stga ulangan).
    // =====================================================================
    let yozuv = null;
    const MAX_SONIYA = 30;

    function wavYasa(qismlar, chastota) {
        let uzunlik = 0;
        qismlar.forEach(q => uzunlik += q.length);
        const pcm = new Int16Array(uzunlik);
        let o = 0;
        qismlar.forEach(q => { for (let i = 0; i < q.length; i++) { const v = Math.max(-1, Math.min(1, q[i])); pcm[o++] = v < 0 ? v * 0x8000 : v * 0x7fff; } });
        const buf = new ArrayBuffer(44 + pcm.length * 2);
        const d = new DataView(buf);
        const yoz = (off, s) => { for (let i = 0; i < s.length; i++) d.setUint8(off + i, s.charCodeAt(i)); };
        yoz(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); yoz(8, 'WAVE');
        yoz(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
        d.setUint32(24, chastota, true); d.setUint32(28, chastota * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
        yoz(36, 'data'); d.setUint32(40, pcm.length * 2, true);
        new Int16Array(buf, 44).set(pcm);
        let bin = '';
        const b = new Uint8Array(buf);
        for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return 'data:audio/wav;base64,' + btoa(bin);
    }

    function pastgaOtkaz(kirish, kirishChastota, chiqishChastota) {
        if (kirishChastota === chiqishChastota) return new Float32Array(kirish);
        const nisbat = kirishChastota / chiqishChastota;
        const chiqish = new Float32Array(Math.floor(kirish.length / nisbat));
        for (let i = 0; i < chiqish.length; i++) {
            const bosh = Math.floor(i * nisbat), oxir = Math.min(kirish.length, Math.floor((i + 1) * nisbat));
            let s = 0; for (let j = bosh; j < oxir; j++) s += kirish[j];
            chiqish[i] = s / Math.max(1, oxir - bosh);
        }
        return chiqish;
    }

    function ovozTugmasi(holat) {
        const b = document.getElementById('childMicBtn');
        if (!b) return;
        b.classList.toggle('yozmoqda', holat === 'yozmoqda');
        b.textContent = holat === 'yozmoqda' ? '⏹' : '🎙';
        b.title = holat === 'yozmoqda' ? 'To\'xtatish va yuborish' : 'Ovoz bilan so\'rash';
    }

    window.qalqonOvozBosildi = async function () {
        if (yozuv) { ovozniTugat(true); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            ovozXatosi();
            return;
        }
        try {
            const oqim = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
            const Ctx = window.AudioContext || window.webkitAudioContext;
            const ctx = new Ctx();
            const manba = ctx.createMediaStreamSource(oqim);
            const ishlov = ctx.createScriptProcessor(4096, 1, 1);
            const qismlar = [];
            ishlov.onaudioprocess = (e) => qismlar.push(pastgaOtkaz(e.inputBuffer.getChannelData(0), ctx.sampleRate, 16000));
            manba.connect(ishlov);
            ishlov.connect(ctx.destination);
            yozuv = { oqim, ctx, manba, ishlov, qismlar, taymer: setTimeout(() => ovozniTugat(true), MAX_SONIYA * 1000) };
            ovozTugmasi('yozmoqda');
            const t = tgApp();
            if (t && t.HapticFeedback && t.HapticFeedback.impactOccurred) t.HapticFeedback.impactOccurred('light');
        } catch (e) {
            yozuv = null;
            ovozXatosi();
        }
    };

    function ovozXatosi() {
        if (typeof appendChildAiMessage !== 'function') return;
        appendChildAiMessage(ru()
            ? '🎙 Микрофон недоступен здесь. Отправь голосовое сообщение боту @qalqon_aibot — ИИ-друг ответит там.'
            : '🎙 Bu yerda mikrofon ishlamadi. Savolingni @qalqon_aibot botiga ovozli xabar qilib yubor — AI do\'st o\'sha yerda javob beradi.');
    }

    function ovozniTugat(yubor) {
        const y = yozuv;
        yozuv = null;
        if (!y) return;
        clearTimeout(y.taymer);
        try { y.manba.disconnect(); y.ishlov.disconnect(); } catch (e) {}
        try { y.oqim.getTracks().forEach(tr => tr.stop()); } catch (e) {}
        try { y.ctx.close(); } catch (e) {}
        ovozTugmasi('tayyor');
        let uzunlik = 0;
        y.qismlar.forEach(q => uzunlik += q.length);
        if (!yubor || uzunlik < 16000 * 0.7) return; // 0,7 s dan qisqa — tasodifiy bosish
        ovozliSavolYubor(wavYasa(y.qismlar, 16000));
    }

    async function ovozliSavolYubor(wav) {
        if (typeof appendChildUserMessage === 'function') appendChildUserMessage(ru() ? '🎙 Голосовой вопрос' : '🎙 Ovozli savol');
        const kutish = appendChildAiMessage(ru() ? '⏳ Слушаю…' : '⏳ Eshityapman…');
        try {
            const child = (typeof childrenDatabase !== 'undefined' && childrenDatabase[currentChildKey]) || {};
            const prof = (typeof realChildProfile !== 'undefined' && realChildProfile) || {};
            const t = tgApp();
            const j = await server({
                type: 'ai_tutor_chat',
                lang: typeof currentLang !== 'undefined' ? currentLang : 'uz',
                message: '',
                audio: wav,
                grade: prof.grade || child.grade || 5,
                subject: typeof getTutorSubject === 'function' ? getTutorSubject() : 'Umumiy',
                childName: prof.childName || prof.fullName || (t && t.initDataUnsafe && t.initDataUnsafe.user && t.initDataUnsafe.user.first_name) || ''
            });
            if (kutish) kutish.remove();
            if (j && j.ok && j.answer) {
                appendChildAiMessage(safeAiHtml(j.answer) + aiRemainingNote(j), { savol: '[ovozli savol]', javob: j.answer });
            } else {
                appendChildAiMessage(safeAiHtml((j && j.error) || (ru() ? 'Ошибка. Попробуй ещё раз.' : 'Xatolik. Qayta urinib ko\'r.')) + aiRemainingNote(j || {}));
            }
        } catch (e) {
            if (kutish) kutish.remove();
            appendChildAiMessage(ru() ? '⚠️ Сервер временно недоступен.' : '⚠️ Server vaqtincha javob bermayapti.');
        }
    }

    // =====================================================================
    // 5. AI JAVOBI "YOZILAYOTGANDEK"
    // Javob serverdan to'liq keladi; bu faqat o'qishni qulay qiluvchi
    // animatsiya (uzun javob birdan "devor" bo'lib tushmaydi). Harakatni
    // kamaytirish yoqilgan bo'lsa yoki javob qisqa bo'lsa — darhol.
    // Bosilsa — darhol to'liq ko'rsatiladi.
    // =====================================================================
    window.qalqonYozibChiq = function (pufak, thread) {
        if (!pufak) return;
        try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
        const tugunlar = [];
        const yur = document.createTreeWalker(pufak, NodeFilter.SHOW_TEXT);
        let n, jami = 0;
        while ((n = yur.nextNode())) {
            if (n.parentElement && n.parentElement.closest('.ai-shikoyat')) continue;
            tugunlar.push({ n, matn: n.nodeValue });
            jami += n.nodeValue.length;
        }
        if (jami < 60) return;
        tugunlar.forEach(t => { t.n.nodeValue = ''; });
        const qadam = Math.max(2, Math.ceil(jami / 90)); // ~1,8 s ichida tugaydi
        let i = 0, k = 0;
        const tugat = () => { tugunlar.forEach(t => { t.n.nodeValue = t.matn; }); clearInterval(id); pufak.removeEventListener('click', tugat); };
        const id = setInterval(() => {
            let qoldi = qadam;
            while (qoldi > 0 && i < tugunlar.length) {
                const t = tugunlar[i];
                const ol = Math.min(qoldi, t.matn.length - k);
                k += ol; qoldi -= ol;
                t.n.nodeValue = t.matn.slice(0, k);
                if (k >= t.matn.length) { i++; k = 0; }
            }
            if (thread) thread.scrollTop = thread.scrollHeight;
            if (i >= tugunlar.length) tugat();
        }, 20);
        pufak.addEventListener('click', tugat);
    };


    // =====================================================================
    // 6. YO'LDAMAN (farzand)
    // Farzand joyni tanlaydi → server ota-onaga xabar beradi → ilova ochiq
    // turganda joylashuv har ~20 s yuboriladi (Android ilova esa fonda ham
    // yuboradi). Yetib kelganda server yo'lni o'zi yopadi.
    // =====================================================================
    let yolKuzatuv = null, yolGeo = null, yolOxirgiYuborish = 0;

    function yolTozala() {
        if (yolKuzatuv) { clearInterval(yolKuzatuv); yolKuzatuv = null; }
        if (yolGeo !== null && navigator.geolocation) { navigator.geolocation.clearWatch(yolGeo); yolGeo = null; }
    }

    function yolGeoBoshla() {
        if (!navigator.geolocation || yolGeo !== null) return;
        yolGeo = navigator.geolocation.watchPosition((pos) => {
            if (Date.now() - yolOxirgiYuborish < 20000) return;
            yolOxirgiYuborish = Date.now();
            server({
                type: 'child_report_location', reason: 'yol',
                lat: pos.coords.latitude, lng: pos.coords.longitude,
                accuracyM: Math.round(pos.coords.accuracy || 0) || null,
                recordedAt: new Date(pos.timestamp || Date.now()).toISOString()
            }).catch(() => {});
        }, () => {}, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
    }

    const belgi = (nom) => /^uy|дом/i.test(nom) ? '🏠' : /maktab|школ/i.test(nom) ? '🏫' : /to.?garak|kurs|sport/i.test(nom) ? '🎨' : '📍';
    const masofa = (m) => m == null ? '' : m >= 1000 ? (Math.round(m / 100) / 10).toString().replace('.', ',') + ' km' : (Math.round(m / 10) * 10) + ' m';

    function yolEkrani(w) {
        const box = document.getElementById('yolIchi');
        if (!box) return;
        const jami = w.startDistM || w.distM || 0;
        const foiz = jami && w.distM != null ? Math.max(4, Math.min(100, Math.round((1 - w.distM / jami) * 100))) : 8;
        box.innerHTML =
            '<div class="yol-jonli">' +
                '<div class="yol-sarlavha">' + belgi(w.toName) + ' ' + esc(w.toName) + 'ga ketyapsan</div>' +
                '<div class="yol-kichik">Onang yo\'lingni ko\'rib turibdi</div>' +
                '<div class="yol-katta">' + (w.etaMin != null ? esc(w.etaMin) + ' daqiqa' : '…') + '</div>' +
                '<div class="yol-kichik">' + (w.distM != null ? esc(masofa(w.distM)) + ' qoldi' : 'joylashuv aniqlanmoqda') + '</div>' +
                '<div class="yol-chiziq"><i style="width:' + foiz + '%"></i></div>' +
            '</div>' +
            '<div class="yol-tugmalar">' +
                '<button type="button" class="yol-yetdim" onclick="qalqonYolTugat(true)">🏁 Yetdim</button>' +
                '<button type="button" class="yol-bekor" onclick="qalqonYolTugat(false)">To\'xtatish</button>' +
            '</div>' +
            '<p class="yol-izoh">Yetib borganingda kuzatuv o\'zi o\'chadi. 10 daqiqa bir joyda tursang yoki joylashuv kelmay qolsa, onangga xabar boradi.</p>';
    }

    async function yolYangila() {
        const j = await server({ type: 'walk_status' });
        const w = j && j.ok && (j.walks || [])[0];
        if (w) { yolEkrani(w); yolGeoBoshla(); return j; }
        yolTozala();
        return j;
    }

    window.qalqonYolOch = async function () {
        if (typeof openSubpage === 'function') openSubpage('modal-yol');
        const box = document.getElementById('yolIchi');
        if (box) box.innerHTML = '<div class="yol-kichik">Yuklanmoqda…</div>';
        const j = await yolYangila();
        if (j && j.ok && (j.walks || []).length) {
            if (!yolKuzatuv) yolKuzatuv = setInterval(() => {
                const m = document.getElementById('modal-yol');
                if (!m || !m.classList.contains('active')) return;
                yolYangila();
            }, 15000);
            return;
        }
        const joylar = (j && j.joylar) || [];
        if (!box) return;
        box.innerHTML = joylar.length
            ? '<div class="yol-sarlavha">Qayerga ketyapsan?</div>' +
              joylar.map((n, i) => '<button type="button" class="yol-joy" data-i="' + i + '">' + belgi(n) + ' ' + esc(n) + '</button>').join('') +
              '<div id="yolXato" class="ulash-xato" role="alert"></div>'
            : '<div class="yol-sarlavha">Hali joy belgilanmagan</div><p class="yol-izoh">Onangdan xaritada uy va maktabni belgilashini so\'ra — keyin Yo\'ldaman ishlaydi.</p>';
        box.querySelectorAll('.yol-joy').forEach(b => b.addEventListener('click', () => window.qalqonYolBoshla(joylar[Number(b.dataset.i)])));
    };

    window.qalqonYolBoshla = async function (joy) {
        document.querySelectorAll('#yolIchi .yol-joy').forEach(b => b.disabled = true);
        const j = await server({ type: 'walk_start', zoneName: joy });
        if (!j || !j.ok) {
            const x = document.getElementById('yolXato');
            if (x) x.textContent = (j && j.error) || 'Yoqib bo\'lmadi.';
            document.querySelectorAll('#yolIchi .yol-joy').forEach(b => b.disabled = false);
            return;
        }
        const t = tgApp();
        if (t && t.HapticFeedback && t.HapticFeedback.notificationOccurred) t.HapticFeedback.notificationOccurred('success');
        // Darhol bitta nuqta: ota-ona masofani birinchi daqiqadan ko'rsin.
        yolOxirgiYuborish = 0;
        window.qalqonYolOch();
    };

    window.qalqonYolTugat = async function (yetdim) {
        await server({ type: 'walk_stop', yetdim: !!yetdim });
        yolTozala();
        const box = document.getElementById('yolIchi');
        if (box) box.innerHTML = '<div class="ulash-tayyor-belgi">' + (yetdim ? '🏁' : '👋') + '</div>' +
            '<div class="yol-sarlavha markaz">' + (yetdim ? 'Barakalla! Onangga aytdim.' : 'Yo\'ldaman o\'chirildi.') + '</div>';
    };

    // =====================================================================
    // 7. OTA-ONA: faol yo'l banneri bosh ekranda
    // =====================================================================
    async function yolBanneri() {
        const bosh = document.getElementById('boshEkran');
        if (!bosh) return;
        const j = await server({ type: 'walk_status' }).catch(() => null);
        let b = document.getElementById('yolBanner');
        const walks = (j && j.ok && j.walks) || [];
        if (!walks.length) { if (b) b.remove(); return; }
        if (!b) {
            b = document.createElement('div');
            b.id = 'yolBanner';
            b.className = 'yol-banner';
            b.setAttribute('role', 'status');
            bosh.parentNode.insertBefore(b, bosh);
        }
        b.innerHTML = walks.map(w =>
            '<div class="yol-banner-qator"><span>🚶</span><div><b>' + esc(w.childName) + ' ' + belgi(w.toName) + ' ' + esc(w.toName) + 'ga ketyapti</b>' +
            '<small>' + (w.distM != null ? esc(masofa(w.distM)) + ' qoldi · ~' + esc(w.etaMin) + ' daqiqa' : 'joylashuv kutilmoqda') + '</small></div></div>').join('');
    }

    // =====================================================================
    // 8. BUVI-BUVALAR: taklif va "ko'rish rejimi"
    // =====================================================================
    window.qalqonBuviTaklif = async function () {
        const btn = document.getElementById('buviInviteBtn');
        if (btn) btn.disabled = true;
        const d = await server({ type: 'coparent_invite_start', korish: true });
        if (btn) btn.disabled = false;
        if (!d || !d.ok) { alert('❌ Havolani olib bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q')); return; }
        const t = tgApp();
        if (t && t.openTelegramLink) t.openTelegramLink(d.shareUrl);
        else { try { await navigator.clipboard.writeText(d.deepLink); } catch (e) {} alert('Havola nusxalandi:\n\n' + d.deepLink); }
    };

    async function korishRejimi() {
        const j = await server({ type: 'check_role' }).catch(() => null);
        if (!j || !j.faqatKorish) return;
        document.body.classList.add('korish-rejimi');
        const bosh = document.getElementById('boshEkran');
        if (bosh && !document.getElementById('korishBelgisi')) {
            const d = document.createElement('div');
            d.id = 'korishBelgisi';
            d.className = 'korish-belgisi';
            d.textContent = '👀 Ko\'rish rejimi — sozlamalar ota-onada';
            bosh.parentNode.insertBefore(d, bosh);
        }
    }

    // =====================================================================
    // ISHGA TUSHIRISH
    // =====================================================================
    function boshla() {
        let ochish = '';
        try { ochish = new URLSearchParams(location.search).get('open') || ''; } catch (e) {}
        const rol = typeof currentAppRole !== 'undefined' ? currentAppRole : '';
        if (rol !== 'child') {
            if (ochish === 'ulash') setTimeout(window.qalqonUlashOch, 600);
            if (ochish === 'pro') setTimeout(window.qalqonProOch, 600);
            if (ochish === 'radar' && typeof switchTab === 'function') setTimeout(() => switchTab('tab-radar'), 600);
            setTimeout(asosiyEkranTaklifi, 2500);
            setTimeout(korishRejimi, 1200);
            setTimeout(yolBanneri, 1500);
            setInterval(() => { if (!document.hidden) yolBanneri(); }, 30000);
        } else {
            // Ilova qayta ochilganda yo'l davom etayotgan bo'lsa — joylashuv yuborishni tiklaymiz.
            setTimeout(() => yolYangila().catch(() => {}), 2000);
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boshla);
    else boshla();
})();
