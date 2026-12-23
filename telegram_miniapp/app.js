// ============================================================================
// XAVFSIZLIK: har bir bot so'roviga Telegram initData qo'shiladi.
//
// Edge Function endi imzolangan identitetni talab qiladi (ilgari u butunlay
// ochiq edi — oddiy curl bilan istalgan oilaga bola qo'shish mumkin edi).
// initData'ni har bir chaqiruv joyida qo'lda qo'shish o'rniga bitta yerda
// qilamiz: bot URL'iga ketadigan so'rovlar o'nga yaqin joyda tarqalgan va
// bittasi unutilsa, o'sha amal jimgina 401 bilan tushardi.
//
// Faqat shu bitta URL'ga tegadi; boshqa so'rovlar o'z holicha ketadi.
// ============================================================================
// Bot funksiyasi manzili — fayl boshida, chunki pastdagi o'ram va panel_bootstrap
// skript yuklanishi bilanoq ishlaydi.
const QALQON_BOT_FN = 'https://ytjvmmcpmpnaivtzymtq.supabase.co/functions/v1/ota-ona-bot';

/**
 * Server "seans uzilgan" desa (seansTugadi) — darhol kirish ekraniga.
 *
 * Ota-ona botdagi "Bu men emasman" ni bosganda server kirishni bekor
 * qiladi, lekin ilova oldin yuklangan ma'lumotni ko'rsatib turaverardi
 * (2026-10-22). Endi birinchi rad javobidayoq chiqib ketadi; Android'da
 * QalqonNative.logout() bu telefonning push manzilini ham o'chiradi.
 */
let qalqonSeansTugadi = false;

/**
 * Telegram imzosi (initData) 6 soatdan eski — server rad etadi. Imzo Mini
 * App OCHILGANDA beriladi, sahifani yangilash yordam bermaydi: ilovani
 * yopib qayta ochish kerak. Ilgari bunday so'rovlar jimgina tushardi.
 */
function qalqonQaytaOchingBanner() {
    if (document.getElementById('qalqonQaytaOching')) return;
    const d = document.createElement('div');
    d.id = 'qalqonQaytaOching';
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:100003;background:#0f2a4a;color:#fff;border-radius:16px;padding:14px 16px;font:700 14px/1.4 Nunito,sans-serif;box-shadow:0 10px 30px rgba(15,42,74,.35);display:flex;gap:12px;align-items:center';
    const t = document.createElement('div');
    t.style.flex = '1';
    t.textContent = "Ilova uzoq ochiq turdi. Yangi ma'lumot olish uchun uni yopib, qayta oching.";
    const b = document.createElement('button');
    b.textContent = 'Yopish';
    b.style.cssText = 'background:#22b8e6;color:#0f2a4a;border:0;border-radius:12px;padding:9px 14px;font:900 14px Nunito,sans-serif';
    b.onclick = () => {
        const w = window.Telegram && window.Telegram.WebApp;
        if (w && typeof w.close === 'function') w.close(); else location.reload();
    };
    d.append(t, b);
    document.body.appendChild(d);
}

function seansniTekshir(resp) {
    if (resp && resp.status === 401 && !qalqonSeansTugadi) {
        resp.clone().json().then(j => {
            if (j && j.initDataEskirgan) { qalqonQaytaOchingBanner(); return; }
            if (!j || !j.seansTugadi || qalqonSeansTugadi) return;
            qalqonSeansTugadi = true;
            try { localStorage.removeItem('web_session_token'); } catch (e) {}
            try { document.body.innerHTML = '<div style="padding:40px 24px;text-align:center;font-family:sans-serif;color:#0f2a4a"><h2>Kirish uzildi</h2><p>Bu qurilmadagi kirish bekor qilindi. Qayta kiring.</p></div>'; } catch (e) {}
            setTimeout(() => {
                if (window.QalqonNative && window.QalqonNative.logout) window.QalqonNative.logout();
                else location.reload();
            }, 1200);
        }).catch(() => {});
    }
    return resp;
}

(function attachInitDataToBotCalls() {
    const BOT_FN = 'https://ytjvmmcpmpnaivtzymtq.supabase.co/functions/v1/ota-ona-bot';
    const nativeFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        // Panel ochilishidagi so'rovlar bitta panel_bootstrap bilan oldindan
        // so'ralgan bo'lsa — javob o'shandan olinadi (pastga qarang).
        const tayyor = qalqonBootOl(input, init);
        if (tayyor) {
            return tayyor.then(r => r
                ? seansniTekshir(new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } }))
                : window.fetch(input, Object.assign({}, init, { qalqonBootsiz: true })));
        }
        try {
            const url = (typeof input === 'string') ? input : (input && input.url) || '';
            if (url.indexOf(BOT_FN) === 0 && init && typeof init.body === 'string') {
                const payload = JSON.parse(init.body);
                if (payload && typeof payload === 'object' && !payload.initData && !payload.sessionToken && !payload.deviceToken) {
                    const initData =
                        (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || '';
                    // Android ilova ichida Telegram imzosi yo'q: ilova o'z
                    // hisob ma'lumotini QalqonNative orqali beradi (URL'ga
                    // qo'yilsa, u tarixda va loglarda qolib ketardi).
                    const native = window.QalqonNative;
                    const nativeSession = native && native.sessionToken ? native.sessionToken() : '';
                    const nativeDevice = native && native.deviceToken ? native.deviceToken() : '';
                    if (nativeSession) {
                        payload.sessionToken = nativeSession;
                    } else if (nativeDevice) {
                        payload.deviceToken = nativeDevice;
                    } else if (initData) {
                        payload.initData = initData;
                    } else {
                        // Telegramdan tashqarida (oddiy brauzer) initData yo'q —
                        // bu yerda login/parol orqali olingan seans ishlatiladi.
                        try {
                            const token = localStorage.getItem('web_session_token');
                            // Brauzerdan kirgan FARZANDning qurilma kaliti.
                            // Ota-ona seansi bilan bir xil joyda saqlanmaydi:
                            // bitta brauzerda ikkalasi ham bo'lishi mumkin
                            // (ota-ona sinab ko'rgan bo'lsa), va o'sha holda
                            // ota-ona seansi ustun turishi kerak.
                            const qurilma = localStorage.getItem('qalqon_device_token');
                            if (token) payload.sessionToken = token;
                            else if (qurilma) payload.deviceToken = qurilma;
                        } catch (e) {}
                    }
                    init = Object.assign({}, init, { body: JSON.stringify(payload) });
                }
            }
        } catch (e) {
            // Body JSON emas — o'zgartirmasdan yuboramiz.
        }
        // Qayta urinish — faqat O'QIYDIGAN so'rovlar uchun. Supabase shlyuzi
        // ba'zan 502 qaytaradi (panel ochilganda o'nta so'rov birdan ketadi);
        // bu javobda CORS sarlavhasi bo'lmagani uchun brauzer uni "Failed to
        // fetch" qiladi va karta bo'sh qolardi. Xarid, yurish kabi yozuvchi
        // so'rovlar qayta yuborilmaydi: server birinchisini bajargan bo'lsa,
        // ball ikki marta yechilardi.
        let type = '';
        try {
            const url = (typeof input === 'string') ? input : (input && input.url) || '';
            if (url.indexOf(BOT_FN) === 0 && init && typeof init.body === 'string') type = JSON.parse(init.body).type || '';
        } catch (e) {}
        const readOnly = /(_status$|_list$|^list_|_state$|^my_|^check_|^ai_quota$|history|^family_matches$|^quiz_open_rounds$|^quiz_round_questions$|^weekly)/.test(type);
        if (!readOnly) return nativeFetch(input, init).then(seansniTekshir);
        const attempt = (n) => nativeFetch(input, init).then(seansniTekshir).then(resp => {
            if ([502, 503, 504].includes(resp.status) && n < 2) {
                return new Promise(r => setTimeout(r, 700 * (n + 1))).then(() => attempt(n + 1));
            }
            return resp;
        }, err => {
            if (n >= 2) throw err;
            return new Promise(r => setTimeout(r, 700 * (n + 1))).then(() => attempt(n + 1));
        });
        return attempt(0);
    };
})();

// ============================================================================
// PANEL OCHILISHI — BITTA SO'ROV (server: panel_bootstrap)
//
// Panel ochilganda ~10 ta so'rov ketardi, ular esa avval check_role javobini
// kutardi. Server uzoqda (har murojaat ~0,5 s), shuning uchun ular panelni
// sekunlab kechiktirardi. Endi skript yuklanishi bilanoq bitta so'rov
// ketadi, server ishlarni bir vaqtda bajaradi. Qolgan kod O'ZGARMAGAN: u
// odatdagidek fetch qiladi va javob shu keshdan olinadi. Ma'lumot
// mos kelmasa (boshqa farzand, boshqa til) — oddiy so'rov ketadi.
// ============================================================================
const QALQON_BOOT = new Map();     // kalit -> Promise<{status, body} | null>
const QALQON_BOOT_MUDDAT = 30000;  // keyinroq so'ralsa — eskirgan, yangisi so'raladi
let qalqonBootVaqti = 0;

function qalqonBootKalit(p) {
    const k = {};
    Object.keys(p).sort().forEach(x => {
        if (x !== 'initData' && x !== 'sessionToken' && x !== 'deviceToken') k[x] = p[x];
    });
    return JSON.stringify(k);
}

function qalqonBootOl(input, init) {
    if (!QALQON_BOOT.size || !init || init.qalqonBootsiz || typeof init.body !== 'string') return null;
    const url = (typeof input === 'string') ? input : (input && input.url) || '';
    if (url.indexOf(QALQON_BOT_FN) !== 0) return null;
    if (Date.now() - qalqonBootVaqti > QALQON_BOOT_MUDDAT) { QALQON_BOOT.clear(); return null; }
    let kalit;
    try { kalit = qalqonBootKalit(JSON.parse(init.body)); } catch (e) { return null; }
    const v = QALQON_BOOT.get(kalit);
    if (!v) return null;
    QALQON_BOOT.delete(kalit);  // bir martalik: keyingi yangilash serverdan
    return v;
}

(function qalqonBootBoshla() {
    try {
        const native = window.QalqonNative;
        const urlRol = new URLSearchParams(location.search).get('role');
        const rol = (native && native.role && native.role()) || urlRol || localStorage.getItem('app_role') || 'parent';
        if (rol !== 'parent') return;
        const kod = localStorage.getItem('parent_family_code') || '';
        let bola = '';
        try { bola = Object.keys(JSON.parse(localStorage.getItem('qalqon_children_database') || '{}'))[0] || ''; } catch (e) {}
        const til = new URLSearchParams(location.search).get('lang') || localStorage.getItem('app_lang') || 'uz';
        const sorovlar = [
            { type: 'check_role' }, { type: 'my_family' }, { type: 'link_telegram_status' },
            { type: 'plan_status' }, { type: 'referral_status' }, { type: 'radar_status' }, { type: 'chat_unread' },
        ];
        if (kod.length === 6) sorovlar.push({ type: 'list_children', familyCode: kod });
        if (bola) {
            sorovlar.push({ type: 'child_overview', childId: bola, lang: til });
            sorovlar.push({ type: 'list_geofences', childId: bola });
        }
        const javob = fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'panel_bootstrap', requests: sorovlar }),
        }).then(r => r.ok ? r.json() : null).catch(() => null);
        qalqonBootVaqti = Date.now();
        sorovlar.forEach((s, i) => {
            QALQON_BOOT.set(qalqonBootKalit(s), javob.then(d =>
                (d && d.ok && Array.isArray(d.results) && d.results[i]) ? d.results[i] : null));
        });
    } catch (e) {}
})();

let currentChildSubject = "Matematika";
// ============================================================================
// 📖 80 KB DARSLIK SAHIFASI KO'RUVCHISI (ULTRA FAST PAGE VIEWER)
// ============================================================================
let currentViewingTopic = null;

function openDtsPageViewer(grade, subject, chapter, page, rule, formula, example) {
    currentViewingTopic = { grade, subject, chapter, page, rule, formula, example };

    const titleEl = document.getElementById('bookViewerTitle');
    const subEl = document.getElementById('bookViewerSubtitle');
    const badgeEl = document.getElementById('pageSubjectBadge');
    const numEl = document.getElementById('pageNumberDisplay');
    const chNumEl = document.getElementById('pageChapterNumber');
    const chTitleEl = document.getElementById('pageChapterTitle');
    const ruleEl = document.getElementById('pageRuleText');
    const formulaDispEl = document.getElementById('pageFormulaDisplay');
    const formContEl = document.getElementById('pageFormulaContainer');
    const exEl = document.getElementById('pageExampleText');

    if (titleEl) titleEl.innerText = `${grade}-Sinf ${subject}`;
    if (subEl) subEl.innerText = `${page}-Sahifa • 80 KB Tezkor Nusxa`;
    if (badgeEl) badgeEl.innerText = `📚 ${grade}-SINF ${subject.toUpperCase()}`;
    if (numEl) numEl.innerText = `${page}-BET`;
    if (chNumEl) chNumEl.innerText = `${subject.toUpperCase()} • DTS DASTURI`;
    if (chTitleEl) chTitleEl.innerText = chapter;
    if (ruleEl) ruleEl.innerText = rule;

    if (formula && formulaDispEl && formContEl) {
        formContEl.classList.remove('hidden');
        formulaDispEl.innerText = formula;
    } else if (formContEl) {
        formContEl.classList.add('hidden');
    }

    if (exEl) {
        exEl.innerText = example || `Masala: ${chapter} mavzusi bo'yicha qoidani qo'llab, amallarni bajaring.`;
    }

    openSubpage('modal-book-page-viewer');
}

function askCurrentPageToAi() {
    if (!currentViewingTopic) return;
    closeSubpage();
    const inputChild = document.getElementById('childAiInput');
    if (inputChild) {
        inputChild.value = `${currentViewingTopic.chapter} (${currentViewingTopic.page}-bet) mavzusini tushuntir`;
        switchChildTab('child-tab-ai');
        handleChildAiSend();
    }
}

function shareOrDownloadPage() {
    if (!currentViewingTopic) return;
    alert(`✅ ${currentViewingTopic.grade}-sinf ${currentViewingTopic.subject} darsligining ${currentViewingTopic.page}-beti (80 KB WebP) yuklab olindi!`);
}

// ============================================================================
// 🧠 QALQON AI — 1-11 SINF DTS RAG BILIMLAR BAZASI & ENGINE
// ============================================================================
const DTS_KNOWLEDGE_BASE = [{"grade": 1, "subject": "Matematika", "chapter": "20 ichida qo'shish va ayirish", "page": 35, "rule": "Sonlarni qo'shishda o'nlik hosil qilish: masalan, 8 + 5 ni hisoblash uchun 5 soni 2 va 3 ga ajratiladi. 8 + 2 = 10, 10 + 3 = 13.", "formula": "a + b = c (Qo'shiluvchi + Qo'shiluvchi = Yig'indi)", "keywords": ["qo'shish", "ayirish", "1-sinf", "yig'indi", "ayirma", "sanoq"]}, {"grade": 2, "subject": "Matematika", "chapter": "Ko'paytirish va Bo'lish jadvali", "page": 48, "rule": "Ko'paytirish — bir xil qo'shiluvchilar yig'indisidir. Masalan: 3 * 4 = 3 + 3 + 3 + 3 = 12. Ko'paytuvchilar o'rni almashgani bilan ko'paytma o'zgarmaydi (a * b = b * a).", "formula": "a * b = c (Ko'paytuvchi * Ko'paytuvchi = Ko'paytma)", "keywords": ["ko'paytirish", "bo'lish", "jadval", "2-sinf", "ko'paytma"]}, {"grade": 3, "subject": "Ona tili va O'qish", "chapter": "So'z turkumlari: Ot, Sifat, Fe'l", "page": 56, "rule": "Shaxs va narsa nomini bildirgan so'zlar Ot (Kim? Nima?), belgisini bildirgan so'zlar Sifat (Qanday? Qanaqa?), harakatini bildirgan so'zlar Fe'l (Nima qildi? Nima qilyapti?) deyiladi.", "formula": "Ot: Kim? Nima? | Sifat: Qanday? | Fe'l: Nima qildi?", "keywords": ["ot", "sifat", "fe'l", "ona tili", "3-sinf", "so'z turkumi"]}, {"grade": 4, "subject": "Matematika", "chapter": "Ko'p xonali sonlar va Geometrik shakllar", "page": 74, "rule": "To'g'ri to'rtburchakning perimetri barcha tomonlari yig'indisiga teng: P = 2 * (a + b). Yuzi esa bo'yi va eni ko'paytmasiga teng: S = a * b.", "formula": "P = 2(a + b); S = a * b", "keywords": ["perimetr", "yuza", "to'g'ri to'rtburchak", "4-sinf", "geometriya"]}, {"grade": 5, "subject": "Matematika", "chapter": "Oddiy va O'nli Kasrlar", "page": 42, "rule": "Har xil maxrajli oddiy kasrlarni qo'shish yoki ayirish uchun avval ularni eng kichik umumiy maxrajga (EKUK) keltirish, so'ng suratlarni qo'shish yoki ayirish kerak. Kasrlarni ko'paytirishda surat suratga, maxraj maxrajga ko'paytiriladi.", "formula": "a/b + c/d = (a*d + c*b)/(b*d); (a/b) * (c/d) = (a*c)/(b*d)", "keywords": ["kasr", "oddiy kasr", "o'nli kasr", "maxraj", "surat", "5-sinf", "ekuk", "ekub"]}, {"grade": 5, "subject": "Ingliz tili", "chapter": "Present Simple Tense (Hozirgi oddiy zamon)", "page": 28, "rule": "Doimiy takrorlanadigan odatlar va faktlar uchun Present Simple ishlatiladi. He/She/It olmoshlaridan so'ng fe'lga -s yoki -es qo'shimchasi qo'shiladi. Inkor shakli: don't / doesn't + V1.", "formula": "Subject + Verb(s/es) | I work, He works | Do/Does + Subject + Verb?", "keywords": ["present simple", "ingliz tili", "5-sinf", "grammar", "verb", "tenses"]}, {"grade": 6, "subject": "Matematika", "chapter": "Nisbat, Proporsiya va Foizlar", "page": 64, "rule": "Ikki nisbatning tengligi proporsiya deyiladi: a/b = c/d. Proporsiyaning asosiy xossasi: chetki hadlar ko'paytmasi o'rta hadlar ko'paytmasiga teng (a * d = b * c). Sonning foizini topish uchun sonni foizga ko'paytirib 100 ga bo'linadi.", "formula": "a/b = c/d => a*d = b*c; A sonining p% = (A * p) / 100", "keywords": ["proporsiya", "foiz", "nisbat", "6-sinf", "matematika", "tenglama"]}, {"grade": 6, "subject": "Botanika", "chapter": "O'simlik hujayrasi va Fotosintez", "page": 38, "rule": "O'simliklar quyosh nuri, suv va karbonat angidrid (CO2) yordamida xlorofill orqali organik moddalar va kislorod (O2) ishlab chiqaradi. Bu jarayon fotosintez deyiladi.", "formula": "6CO2 + 6H2O + Quyosh nuri => C6H12O6 (Glyukoza) + 6O2", "keywords": ["fotosintez", "botanika", "hujayra", "xlorofill", "kislorod", "6-sinf"]}, {"grade": 7, "subject": "Algebra", "chapter": "Chiziqli tenglamalar va Qisqa ko'paytirish formulalari", "page": 55, "rule": "Qisqa ko'paytirish formulalari hisoblashni osonlashtiradi: Yig'indining kvadrati (a+b)^2 = a^2 + 2ab + b^2. Kvadratlar ayirmasi: a^2 - b^2 = (a-b)(a+b).", "formula": "(a + b)^2 = a^2 + 2ab + b^2; a^2 - b^2 = (a - b)(a + b)", "keywords": ["algebra", "qisqa ko'paytirish", "7-sinf", "kvadrat", "tenglama", "ko'phad"]}, {"grade": 7, "subject": "Fizika", "chapter": "Tezlik, Zichlik va Nyutonning 1-qonuni", "page": 40, "rule": "Tezlik — bosib o'tilgan yo'lning ketgan vaqtga nisbatidir: v = S / t. Jismning zichligi esa massaning hajmga nisbatidir: rho = m / V. Nyuton 1-qonuni: Jismga tashqi kuch ta'sir etmasa, u tinch turadi yoki to'g'ri chiziqli tekis harakatlanadi.", "formula": "v = S / t; rho = m / V; F = m * a", "keywords": ["fizika", "tezlik", "zichlik", "nyuton", "massa", "7-sinf", "kuch"]}, {"grade": 8, "subject": "Geometriya", "chapter": "Pifagor Teoremasi va To'g'ri burchakli uchburchak", "page": 78, "rule": "To'g'ri burchakli uchburchakda gipotenuza kvadratining qiymati katetlar kvadratlari yig'indisiga teng: c^2 = a^2 + b^2. Uchburchak ichki burchaklari yig'indisi har doim 180 gradusga teng.", "formula": "c^2 = a^2 + b^2; alpha + beta + gamma = 180°", "keywords": ["pifagor", "gipotenuza", "katet", "uchburchak", "geometriya", "8-sinf"]}, {"grade": 8, "subject": "Fizika", "chapter": "Elektr toki, Kuchlanish va Om qonuni", "page": 92, "rule": "Zanjir qismidagi tok kuchi (I) kuchlanishga (U) to'g'ri proporsional va qarshilikka (R) teskari proporsionaldir: I = U / R. Elektr toki zaryadlangan zarrachalarning tartibli harakatidir.", "formula": "I = U / R; P = U * I (Elektr quvvati)", "keywords": ["om qonuni", "tok kuchi", "kuchlanish", "qarshilik", "fizika", "8-sinf", "elektr"]}, {"grade": 8, "subject": "Kimyo", "chapter": "Mendeleyev davriy jadvali va Kimyoviy bog'lanish", "page": 62, "rule": "Elementlarning xossalari ularning atom yadrosi zaryadiga davriy bog'liqdir. Valentlik — atomning boshqa atomlarni biriktirib olish qobiliyati. Suv molekulasi H2O kovalent qutbli bog'lanishga ega.", "formula": "M(H2O) = 1*2 + 16 = 18 g/mol; n = m / M", "keywords": ["kimyo", "mendeleyev", "valentlik", "atom", "molekula", "8-sinf", "davriy qonun"]}, {"grade": 9, "subject": "Algebra", "chapter": "Kvadrat tenglamalar va Viyet Teoremasi", "page": 85, "rule": "ax^2 + bx + c = 0 kvadrat tenglama diskriminant D = b^2 - 4ac orqali yechiladi. D > 0 bo'lsa 2 ta ildiz, D = 0 bo'lsa 1 ta ildiz, D < 0 bo'lsa haqiqiy ildiz yo'q. Viyet teoremasi: x1 + x2 = -b/a, x1 * x2 = c/a.", "formula": "D = b^2 - 4ac; x = (-b +- sqrt(D)) / (2a); x1+x2 = -b/a, x1*x2 = c/a", "keywords": ["kvadrat tenglama", "diskriminant", "viyet", "ildiz", "algebra", "9-sinf"]}, {"grade": 10, "subject": "Algebra va Analiz", "chapter": "Trigonometrik funksiyalar va Asosiy ayniyatlar", "page": 110, "rule": "Asosiy trigonometrik ayniyat: sin^2(x) + cos^2(x) = 1. Tangens tg(x) = sin(x) / cos(x). Ikkilangan burchak formulasi: sin(2x) = 2*sin(x)*cos(x).", "formula": "sin^2(alpha) + cos^2(alpha) = 1; tg(alpha) = sin(alpha)/cos(alpha)", "keywords": ["trigonometriya", "sinus", "kosinus", "tangens", "10-sinf", "analiz"]}, {"grade": 10, "subject": "Fizika", "chapter": "Molekulyar fizika va Termodinamika qonunlari", "page": 95, "rule": "Ideal gaz holat tenglamasi (Mendeleyev-Klapeyron): P * V = (m/M) * R * T. Termodinamikaning 1-qonuni: Tizimga berilgan issiqlik miqdori uning ichki energiyasini oshirishga va tashqi kuchlarga qarshi ish bajarishga sarflanadi (Q = deltaU + A).", "formula": "P * V = nu * R * T; Q = deltaU + A", "keywords": ["termodinamika", "ideal gaz", "issiqlik", "fizika", "10-sinf", "klapeyron"]}, {"grade": 11, "subject": "Algebra va Analiz", "chapter": "Hosilalar va Integrallar (Matematik analiz)", "page": 130, "rule": "Hosila — funksiyaning o'zgarish tezligini ifodalaydi. (x^n)' = n * x^(n-1). Boshlang'ich funksiya (aniqmas integral) esa differensiallashning teskarisidir: integral(x^n dx) = (x^(n+1))/(n+1) + C.", "formula": "(x^n)' = n * x^(n-1); (sin x)' = cos x; integral(x^n dx) = x^(n+1)/(n+1) + C", "keywords": ["hosila", "integral", "differensial", "11-sinf", "analiz", "matematika"]}, {"grade": 11, "subject": "Fizika", "chapter": "Optika, Kvant fizikasi va Eynshteyn formulasi", "page": 145, "rule": "Yorug'lik ham to'lqin, ham zarracha (foton) tabiatiga ega (korpuskulyar-to'lqin dualizmi). Foton energiyasi E = h * nu ga teng. Eynshteynning mashhur massa va energiya ekvivalentligi formulasi: E = m * c^2.", "formula": "E = h * nu; E = m * c^2; lambda = c / nu", "keywords": ["kvant", "foton", "eynshteyn", "optika", "fizika", "11-sinf", "yorug'lik"]}, {"grade": 11, "subject": "Informatika", "chapter": "Python Dasturlash & Sun'iy Intellekt Asoslari", "page": 80, "rule": "Pythonda ma'lumotlar turlari (int, float, str, list, dict). Shart operatorlari (if-elif-else) va sikllar (for, while). Sun'iy intellekt (Machine Learning) ma'lumotlar to'plami (dataset) orqali naqshlarni o'rganadi.", "formula": "def calculate_dts(score): return 'A' if score >= 86 else 'B'", "keywords": ["python", "dasturlash", "informatika", "11-sinf", "ai", "algoritm"]}];


/**
 * Boshqa odam yozgan NOM (farzand ismi, telefon nomi, hudud nomi) — HTML
 * belgilarisiz. Bu nomlar sahifaning o'nlab joyida ko'rsatiladi va har
 * birida escapeHtml'ni eslab qolish ishonchsiz: bittasi unutilsa, farzand
 * (yoki ulash kodini olgan begona telefon) o'z ismiga kod yozib, uni
 * ota-onaning panelida ishga tushirardi. Shuning uchun nom serverdan
 * kelishi bilan bir marta tozalanadi. Apostrof QOLADI: o'zbekcha ismlarda
 * u kerak (G'ayrat, O'g'iloy). Shu sabab ismni onclick ichiga qo'yish
 * taqiqlangan — tugmalar ro'yxatdagi tartib raqami bilan ishlaydi.
 */
function tozaNom(v, max) {
    return String(v == null ? '' : v).replace(/[<>"`\\]/g, '').slice(0, max || 60);
}

function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function safeAiHtml(text) {
    return escapeHtml(text).replace(/\n/g, '<br>');
}

function getTutorSubject() {
    const sel = document.getElementById('childAiSubject') || document.getElementById('aiSubject');
    if (sel && sel.value) return sel.value;
    return (typeof currentChildSubject === 'string' && currentChildSubject) ? currentChildSubject : 'Matematika';
}

function telegramInitDataHeader() {
    try {
        const raw = (typeof tg !== 'undefined' && tg?.initData) ? tg.initData : '';
        return raw ? { 'X-Telegram-Init-Data': raw } : {};
    } catch (e) {
        return {};
    }
}

function searchDtsKnowledge(query, gradeFilter = null) {
    if (!query) return null;
    const lowerQ = query.toLowerCase().trim();
    const words = lowerQ.split(/\s+/);

    let bestMatch = null;
    let maxScore = 0;

    DTS_KNOWLEDGE_BASE.forEach(module => {
        let score = 0;
        if (gradeFilter && module.grade === Number(gradeFilter)) {
            score += 3;
        }

        // Match keywords
        module.keywords.forEach(kw => {
            if (lowerQ.includes(kw.toLowerCase())) score += 4;
        });

        // Match subject or chapter
        if (lowerQ.includes(module.subject.toLowerCase())) score += 3;
        if (lowerQ.includes(module.chapter.toLowerCase())) score += 5;

        // Word overlap in rule
        words.forEach(w => {
            if (w.length > 3 && module.rule.toLowerCase().includes(w)) score += 1;
        });

        if (score > maxScore) {
            maxScore = score;
            bestMatch = module;
        }
    });

    return (maxScore >= 3) ? bestMatch : null;
}

// 📚 RAG e-Maktab Darsliklari Katalogi (1-11 Sinf DTS)
let activeDtsGradeFilter = 5;

function setDtsGradeFilter(grade) {
    activeDtsGradeFilter = grade;
    renderSchoolCurriculum();
}

function renderSchoolCurriculum() {
    const containerParent = document.getElementById('schoolCurriculumList');
    const containerChild = document.getElementById('childSchoolList');

    const filtered = DTS_KNOWLEDGE_BASE.filter(m => activeDtsGradeFilter === 'all' || m.grade === Number(activeDtsGradeFilter));

    let html = '';
    
    // Grade Filter Pills (1-11)
    let filterPillsHtml = `
        <div class="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 scrollbar-none">
            <button onclick="setDtsGradeFilter('all')" class="px-3 py-1 rounded-xl text-[10px] font-bold transition flex-shrink-0 ${activeDtsGradeFilter === 'all' ? 'bg-cyan-500 text-white shadow-md' : 'bg-slate-800 text-slate-400 hover:text-white'}">Barcha Sinflar</button>
    `;
    for (let g = 1; g <= 11; g++) {
        const isActive = (activeDtsGradeFilter === g);
        filterPillsHtml += `
            <button onclick="setDtsGradeFilter(${g})" class="px-2.5 py-1 rounded-xl text-[10px] font-bold transition flex-shrink-0 ${isActive ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/25' : 'bg-slate-800/80 text-slate-400 hover:text-white'}">${g}-Sinf</button>
        `;
    }
    filterPillsHtml += '</div>';

    filtered.forEach(item => {
        const itemJson = JSON.stringify(item).replace(/"/g, '&quot;');
        html += `
            <div class="glass-card p-3.5 space-y-2 border border-slate-700/60 hover:border-cyan-500/50 transition">
                <div class="flex items-center justify-between">
                    <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[10px] font-extrabold">
                        ${item.grade}-Sinf • ${item.subject}
                    </span>
                    <span class="text-[9px] text-cyan-400 font-mono font-bold">Darslik ${item.page}-bet (80 KB)</span>
                </div>
                <div>
                    <h4 class="text-xs font-black text-white">${item.chapter}</h4>
                    <p class="text-[11px] text-slate-300 leading-relaxed mt-1">${item.rule}</p>
                </div>
                ${item.formula ? `
                    <div class="p-2 rounded-xl bg-slate-950/80 border border-slate-800 font-mono text-[10px] text-cyan-300">
                        📐 <b>Formula:</b> ${item.formula}
                    </div>
                ` : ''}
                <div class="pt-1 flex items-center justify-between gap-2 text-[10px]">
                    <button onclick="openDtsPageViewer(${item.grade}, '${item.subject}', '${item.chapter}', ${item.page}, '${item.rule.replace(/'/g, "\'")}', '${item.formula || ''}', '')" class="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-lg font-bold transition flex items-center justify-center gap-1">
                        <span>📖</span> Sahifani Ochish (80 KB)
                    </button>
                    <button onclick="askDtsTopic('${item.chapter}')" class="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 rounded-lg font-bold transition flex items-center gap-1">
                        <span>🤖</span> AI Yechim
                    </button>
                </div>
            </div>
        `;
    });

    const fullParentHtml = filterPillsHtml + (html || '<div class="text-center py-6 text-xs text-slate-400">Darslik topilmadi</div>');
    if (containerParent) containerParent.innerHTML = fullParentHtml;
    if (containerChild) containerChild.innerHTML = fullParentHtml;
}

function askDtsTopic(topic) {
    const inputChild = document.getElementById('childAiInput');
    if (inputChild) {
        inputChild.value = topic + " mavzusini misollar bilan tushuntir";
        switchChildTab('child-tab-ai');
        handleChildAiSend();
    }
}

/**
 * SHIELD PARENTAL GUARD — CORE FRONTEND LOGIC
 * Bilingual (UZ / RU), 100-Point Grading, 1-11 Class DTS, Free Location & Pro AI/e-Maktab, Auto Self-Pairing.
 */

// 1. O'ZBEKISTON DTS 1-11 SINF DARSLIKLARI (O'zbekcha / Русский)
const CURRICULUM_DATABASE = {
    uz: {
        1: ["Ona tili va o'qish savodxonligi", "Matematika", "Tabiiy fanlar (Science)", "Tasviriy san'at", "Musiqa", "Texnologiya", "Jismoniy tarbiya", "Ingliz tili", "Tarbiya"],
        2: ["Ona tili va o'qish savodxonligi", "Matematika", "Tabiiy fanlar (Science)", "Tasviriy san'at", "Musiqa", "Texnologiya", "Jismoniy tarbiya", "Ingliz tili", "Tarbiya"],
        3: ["Ona tili va o'qish savodxonligi", "Matematika", "Tabiiy fanlar (Science)", "Tasviriy san'at", "Musiqa", "Texnologiya", "Jismoniy tarbiya", "Ingliz tili", "Tarbiya"],
        4: ["Ona tili va o'qish savodxonligi", "Matematika", "Tabiiy fanlar (Science)", "Tasviriy san'at", "Musiqa", "Texnologiya", "Jismoniy tarbiya", "Ingliz tili", "Tarbiya"],
        5: ["Ona tili", "Adabiyot", "Matematika", "Tarixdan hikoyalar", "Tabiiy fanlar (Science)", "Chet tili (Ingliz tili)", "Informatika va axborot texnologiyalari", "Tasviriy san'at", "Texnologiya", "Musiqa", "Jismoniy tarbiya", "Tarbiya"],
        6: ["Ona tili", "Adabiyot", "Matematika", "Qadimgi dunyo tarixi", "Biologiya (Botanika)", "Geografiya", "Chet tili (Ingliz tili)", "Informatika", "Tasviriy san'at", "Texnologiya", "Musiqa", "Jismoniy tarbiya", "Tarbiya"],
        7: ["Ona tili", "Adabiyot", "Algebra", "Geometriya", "Fizika", "Kimyo", "Biologiya (Zoologiya)", "O'zbekiston tarixi", "Jahon tarixi", "Geografiya", "Informatika", "Chet tili", "Texnologiya", "Jismoniy tarbiya", "Tarbiya"],
        8: ["Ona tili", "Adabiyot", "Algebra", "Geometriya", "Fizika", "Kimyo", "Biologiya (Odam va salomatligi)", "O'zbekiston tarixi", "Jahon tarixi", "Geografiya", "Davlat va huquq asoslari", "Informatika", "Chet tili", "Tarbiya"],
        9: ["Ona tili", "Adabiyot", "Algebra", "Geometriya", "Fizika", "Kimyo", "Biologiya (Genetika)", "O'zbekiston tarixi", "Jahon tarixi", "Geografiya", "Konstitutsiya asoslari", "Informatika", "Chet tili", "Tarbiya"],
        10: ["Ona tili", "Adabiyot", "Algebra", "Geometriya", "Fizika", "Kimyo", "Biologiya", "O'zbekiston tarixi", "Jahon tarixi", "Davlat va huquq asoslari", "Informatika", "Chet tili", "Astronomiya", "ChaQBT", "Jismoniy tarbiya"],
        11: ["Ona tili", "Adabiyot", "Algebra", "Geometriya", "Fizika", "Kimyo", "Biologiya", "O'zbekiston tarixi", "Jahon tarixi", "Davlat va huquq asoslari", "Informatika", "Chet tili", "Astronomiya", "ChaQBT", "Jismoniy tarbiya"]
    },
    ru: {
        1: ["Родной язык и грамотность", "Математика", "Естествознание (Science)", "ИЗО (Рисование)", "Музыка", "Технология", "Физкультура", "Английский язык", "Воспитание"],
        2: ["Родной язык и грамотность", "Математика", "Естествознание (Science)", "ИЗО (Рисование)", "Музыка", "Технология", "Физкультура", "Английский язык", "Воспитание"],
        3: ["Родной язык и грамотность", "Математика", "Естествознание (Science)", "ИЗО (Рисование)", "Музыка", "Технология", "Физкультура", "Английский язык", "Воспитание"],
        4: ["Родной язык и грамотность", "Математика", "Естествознание (Science)", "ИЗО (Рисование)", "Музыка", "Технология", "Физкультура", "Английский язык", "Воспитание"],
        5: ["Родной язык", "Литература", "Математика", "Рассказы по истории", "Естествознание (Science)", "Иностранный язык (Английский)", "Информатика и IT", "ИЗО", "Технология", "Музыка", "Физкультура", "Воспитание"],
        6: ["Родной язык", "Литература", "Математика", "История древнего мира", "Биология (Ботаника)", "География", "Иностранный язык", "Информатика", "ИЗО", "Технология", "Музыка", "Физкультура", "Воспитание"],
        7: ["Родной язык", "Литература", "Алгебра", "Геометрия", "Физика", "Химия", "Биология (Зоология)", "История Узбекистана", "Всемирная история", "География", "Информатика", "Иностранный язык", "Технология", "Физкультура", "Воспитание"],
        8: ["Родной язык", "Литература", "Алгебра", "Геометрия", "Физика", "Химия", "Биология (Человек и здоровье)", "История Узбекистана", "Всемирная история", "География", "Основы государства и права", "Информатика", "Иностранный язык", "Воспитание"],
        9: ["Родной язык", "Литература", "Алгеbra", "Геометрия", "Физика", "Химия", "Биология (Генетика)", "История Узбекистана", "Всемирная история", "География", "Основы конституции", "Информатика", "Иностранный язык", "Воспитание"],
        10: ["Родной язык", "Литература", "Алгебра", "Геометрия", "Физика", "Химия", "Биология", "История Узбекистана", "Всемирная история", "Основы государства и права", "Информатика", "Иностранный язык", "Астрономия", "НВП", "Физкультура"],
        11: ["Родной язык", "Литература", "Алгебра", "Геометрия", "Физика", "Химия", "Биология", "История Узбекистана", "Всемирная история", "Основы государства и права", "Информатика", "Иностранный язык", "Астрономия", "НВП", "Физкультура"]
    }
};

// 2. BILINGUAL DICTIONARY (UZ / RU)
const I18N = {
    uz: {
        appSubtitle: "Guardian Intelligence — Ota-ona & Farzand",
        aboutShortDesc: "Hurmatli Ota-onalar! Qalqon AI dasturining bosh maqsadi — aslo bolaning orqasidan poyloqchilik qilish emas, balki mehr, o'zaro ishonch, raqamli xavfsizlik va darslarni 100 ballik DTS davlat standarti bo'yicha a'lo o'zlashtirishiga ko'maklashishdir.",
        aboutPrivacyNote: "Shaxsiy chatlar o'qilmaydi, faqat ta'limiy qiziqishlar tahlil qilinadi.",
        screenTime: "Bugungi Ekran Vaqti",
        normalStatus: "Normal",
        limitRemain: "Qoldi:",
        appRankings: "📱 Ilovalardan Foydalanish Reytingi",
        autoSynced: "Avtomatik",
        liveRadar: "📍 Jonli Oila Radari",
        freeForLife: "Bepul",
        voiceRadarBtn: "Ovozli Radar",
        aiTitle: "Gemini AI Dars & Qiziqish Murabbiyi",
        aiSub: "Ovozli, Matnli va Rasm orqali tavsiyalar",
        aiWelcome: "Assalomu alaykum! Men farzandingizning darsliklarini o'zlashtirishi, qiziqishlari va raqamli odatlarini tahlil qiluvchi AI yordamchisiman. Darslik topshirig'i rasmini yuklang, savol yozing yoki ovozli xabar qoldiring! 🌟",
        readyForAnalysis: "Tahlil uchun tayyor",
        chip1: "💡 Darsga qiziqishni oshirish",
        chip2: "🎬 Reels & Video tahlili",
        chip3: "📱 Ekran vaqti tahlili",
        recordingVoice: "Ovoz yozilmoqda...",
        readyBtn: "Tayyor",
        interestVectors: "🎯 Farzand Qiziqishlari Vektorlari",
        aiAnalysis: "AI Xulosasi",
        gpaTitle: "O'zlashtirish Ko'rsatkichi",
        maxScore: "/ 100 ball",
        periodWeekly: "Haftalik",
        periodMonthly: "Oylik",
        periodQuarterly: "Choraklik",
        curriculumSub: "O'zbekiston DTS Ta'lim Standarti",
        changeGradeBtn: "Sinfni o'zgartirish ✎",
        settingsTitle: "⚙️ Tizim Sozlamalari",
        themeSelect: "Fon va Dizaynni Tanlash",
        themeSub: "10 xil eksklyuziv estetika fonlari",
        profileTitle: "Farzand Ma'lumotlari & Sinfi",
        profileSub: "Ism, Username va 1-11 Sinf Darsliklari",
        langSelect: "Tilni O'zgartirish (Язык)",
        langSub: "O'zbekcha / Русский",
        plansSelect: "Tariflar va Obuna",
        plansSub: "Hozir barcha imkoniyatlar bepul",
        pairingSelect: "Farzandlar",
        pairingSub: "Qo'shish, ma'lumotlari va sinfi, qurilmani ulash",
        feedbackTitle: "Yordam va aloqa",
        feedbackSub: "Yo'riqnoma, ijtimoiy tarmoqlar, bizga yozish",
        feedbackHeader: "Fikringiz biz uchun muhim!",
        feedbackDesc: "Dasturni yanada takomillashtirish, yangi darsliklar yoki qulayliklar bo'yicha takliflaringizni to'g'ridan-to'g'ri ishlab chiquvchilarga yuboring.",
        feedbackEmailLabel: "Rasmiy qabul pochtasi:",
        openGmailBtn: "Gmail orqali xat yozish",
        openDefaultMailBtn: "Boshqa pochta dasturi orqali",
        demoModeTitle: "Test / Demo Rejimi",
        demoModeSub: "Admin tasdig'i bilan farzand qo'shish ochiladi",
        loginRegisterBtn: "🔑 Kirish / Ro'yxat",
        authSettingsTitle: "Ota-ona Hisobi & Kirish",
        authSettingsSub: "Holat: Test Rejimida",
        authModalTitle: "Ota-ona Hisobi",
        tabRegister: "📝 Ro'yxatdan o'tish",
        tabLogin: "🔑 Kirish",
        regHeader: "Ota-ona Profilini Yaratish",
        regSub: "Username va parol tanlang. So'rov adminga yuboriladi.",
        regUsernameLabel: "Telegram Usernamesi / Ism",
        regPasswordLabel: "Parol Tanlang",
        regConfirmPasswordLabel: "Parolni Takrorlang",
        btnSubmitRegister: "📝 Ro'yxatdan O'tish & So'rov Yuborish",
        loginHeader: "Tizimga Kirish",
        loginSub: "Avval ro'yxatdan o'tgan parolingizni kiriting",
        loginUsernameLabel: "Telegram Usernamesi",
        loginPasswordLabel: "Parol",
        btnSubmitLogin: "🚀 Kirish",
        approvalNoticeTitle: "Admin Tasdig'i Kutilmoqda",
        approvalNoticeHeader: "So'rovingiz Administrator Ko'rib Chiqishida",
        // Tarjimalar innerText bilan qo'yiladi, ya'ni <br> matn bo'lib
        // ko'rinadi. Shuning uchun bu yerda haqiqiy qator ko'chirish — u
        // innerText'da to'g'ri bo'linadi va HTML kiritish yo'li ham ochilmaydi.
        approvalNoticeDesc: "Siz hozirda Test / Demo rejimidan foydalanmoqdasiz. Barcha bo'limlar (Radar, AI, e-Maktab) siz uchun ko'rishga ochiq.\n\nHaqiqiy farzand ma'lumotlarini saqlash va qurilmani ulash administrator ruxsat berganidan so'ng faollashadi.",
        roleParent: "Ota-ona Paneli",
        roleChild: "Farzand Paneli",
        childWelcomeTitle: "Salom, Yosh Qahramon! 🌟",
        childWelcomeSub: "Sening shaxsiy aqlli yordamching va xavfsizlik qalqoning",
        childGoalTitle: "🎯 Tizimning Asosiy Maqsadi Nima?",
        childGoalDesc: "Bu dastur seni nazorat qilish yoki jazolash uchun emas! Asosiy maqsad — darslarda a'lochi bo'lishing, qiyin masalalarni oson yechishing, vaqtingni qiziqarli o'tkazishing va xavfsizligingni ta'minlashda senga eng yaqin aqlli do'st bo'lishdir.",
        childBenefitsTitle: "🌟 Senga Qanday Katta Afzalliklari Bor?",
        childBenefit1Title: "Gemini AI Aqlli Murabbiy",
        childBenefit1Desc: "Tushunarsiz darslik misollarini rasmga olib yubor, u senga oddiy va qiziqarli qilib tushuntirib beradi.",
        childBenefit2Title: "100 Ballik e-Maktab & Rag'bat",
        childBenefit2Desc: "Fanlardan yuqori ball to'plab, ota-onang bilan kelishgan holda maxsus mukofotlar va sayrlar yutib olasan.",
        childBenefit3Title: "Xotirjam Ota-ona",
        childBenefit3Desc: "Maktabdan yoki to'garakdan eson-omon uyga yetganingda ota-onang xavotir olmasligi uchun xarita yordam beradi.",
        childReelsTitle: "🎬 YouTube & Reels Tahlili Qanday Ishlaydi?",
        childPrivacyGuarantee: "Maxfiylik Kafolati:",
        childReelsDesc: "Biz sening shaxsiy yozishmalaringni (chatlaringni) yoki aynan qaysi videoni ko'rganingni tomosha qilmaymiz! Faqat qaysi fanlarga (IT dasturlash, Mantiq, Ilmiy tajribalar, Ingliz tili) qiziqayotganing mavzusi va daqiqalari ota-onang bilan birga yangi ko'nikmalarni rivojlantirishing uchun tahlil qilinadi.",
        childAppsTitle: "📱 Ilovalar Balansi & Ko'rish Qobiliyati",
        childAppsDesc: "Telefon ko'zni charchatmasligi va darslarga xalaqit bermasligi uchun har kungi foydalanish vaqti me'yori saqlanadi. Ilovalardan o'z vaqtida to'g'ri foydalanib, vaqtni unumli rejalashtirishni o'rganasan.",
        childPairingHeader: "Oila Profiliga Ulanish & Rozilik",
        childPairingSub: "Ota-onang bergan 8 belgili kodni kirit",
        childConsentLabel: "Men yuqoridagi barcha 4 ta qoida bilan tanishdim va ota-onam bilan tizimga ulanishga roziman.",
        childInputCodeLabel: "8 Belgili Kod:",
        btnChildConnect: "Oila Profiliga Ulanish",
        childPairedSuccess: "🎉 Tabriklaymiz! Siz Oila Profiliga Muvaffaqiyatli Ulandingiz!",
        childPairedSub: "Ota-onangizning Telegram botiga xabar yuborildi.",
        childNavHome: "Asosiy",
        childNavAi: "O'qish",
        navChild: "Farzand",
        childNavRewards: "Yutuqlar",
        childNavSchool: "e-Maktabim",
        childNavExplore: "Qiziqishlar",
        aboutAppTitle: "Dastur Haqida & Asosiy Maqsad",
        aboutAppSub: "Poyloqchilik emas — mehr, xavfsizlik va darslik nazorati",
        aboutAppModalTitle: "Dastur Haqida & Bizning Maqsadimiz",
        aboutManifestTitle: "Poyloqchilik Emas — Mehr, Ishonch va Xavfsizlik!",
        aboutManifestSubtitle: "Zamonaviy raqamli dunyoda farzandingizning eng yaqin himoyachisi",
        aboutText1: "Hurmatli ota-onalar! Qalqon AI tizimining bosh falsafasi hech qachon bolaning orqasidan poyloqchilik qilish yoki uning shaxsiy erkinligini cheklash emas.",
        aboutText2: "Bizning asosiy maqsadimiz — farzandimizni raqamli xavf-xatarlardan asrash, darslarni 100 ballik DTS davlat standarti bo'yicha a'lo o'zlashtirishiga yordam berish va oilada o'zaro ishonch muhitini mustahkamlashdir.",
        aboutPrivacyHead: "100% Shaffoflik va Maxfiylik:",
        aboutPrivacyBody: "Biz shaxsiy chatlarni o'qimaymiz va videolarni tomosha qilmaymiz. Tizim faqat qiziqish vektorlari va darsliklar tahlilini yuritadi.",
        aboutAiHead: "Gemini AI Yordamchi & Repetitor:",
        aboutAiBody: "Qiyin darslik topshiriqlarini rasmga olib yuborish orqali bolaga do'stona va tushunarli yechimlar taqdim etiladi.",
        aboutContactHint: "Loyiha bo'yicha taklif, mulohaza va murojaatlaringiz uchun rasmiy manzil:",
        writeGmailBtn: "Gmail orqali xat yozish",
        appStatsTitle: "Dastur Statistikasi & Dinamika",
        appStatsSub: "Foydalanuvchilar soni va hududlar",
        appStatsModalTitle: "Dastur Statistikasi & Dinamika",
        statParentsLabel: "Ulangan Ota-onalar",
        statChildrenLabel: "Ulangan Farzandlar",
        navDashboard: "Asosiy",
        navRadar: "Xarita",
        navAi: "AI Murabbiy",
        navSchool: "e-Maktab 💎",
        navSettings: "Sozlamalar",
        backBtn: "← Orqaga",
        nameLabel: "Ism va Familiyasi",
        usernameLabel: "Telegram Usernamesi",
        phoneLabel: "Telefon Raqami",
        classLabel: "Sinfi (1-11 Sinf DTS)",
        saveProfileBtn: "💾 Saqlash va Darsliklarni Yangilash",
        freePlanBadge: "Bepul Tarif (Free)",
        freePlanTitle: "Free Basic",
        freePlanDesc: "Jonli radar. Bepul: 1 farzand, 48 soatda 2 joylashuv so'rovi",
        freePrice: "0 so'm",
        foreverFree: "Hozirda bepul",
        freeQualityNotice: "Eslatma: Tizim sifati va serverlar barqarorligini ta'minlash maqsadida kelajakda bepul versiyaga ham juda kam (ramziy) miqdorda to'lov joriy etilishi mumkin.",
        proPlanBadge: "Premium Farzand Nazorati",
        proPlanTitle: "Pro Versiya 💎",
        proPlanDesc: "🧠 Gemini AI Murabbiy (Ovoz/Rasm/Matn), 📚 1-11 Sinf DTS e-Maktab 100 ballik tahlil va 🎬 Reels chuqur tahlili",
        proPrice: "10,000",
        perChildMonth: "so'm / oy (har bir bola uchun)",
        activateProBtn: "💎 Pro Versiyani Faollashtirish",
        activeProBtn: "✅ Pro Faollashtirilgan",
        autoPairTitle: "🔑 Sizning Oila Kodingiz (Avtomatik):",
        familyCodeHint: "Farzand telefonida kiritiladi yoki havolani yuboring",
        pairingInstruction: "Farzand hech qanday admin ishtirokisiz ulanadi:\n1. Ushbu havolani farzandingizga yuboring:",
        copyPairLinkBtn: "🔗 Ulash Havolasidan Nusxa Olish"
    },
    ru: {
        screenTime: "Экранное Время Сегодня",
        normalStatus: "В норме",
        limitRemain: "Осталось:",
        appRankings: "📱 Рейтинг Использования Приложений",
        autoSynced: "Автоматически",
        liveRadar: "📍 Семейный Онлайн-Радар",
        freeForLife: "Бесплатно",
        voiceRadarBtn: "Голосовой Радар",
        aiTitle: "Gemini AI Наставник по Учёбе и Интересам",
        aiSub: "Голосовые, текстовые и фото-рекомендации",
        aiWelcome: "Здравствуйте! Я AI-помощник, анализирующий успеваемость, интересы и цифровые привычки вашего ребёнка. Загрузите фото задания, задайте вопрос или отправьте голосовое сообщение! 🌟",
        readyForAnalysis: "Готово к анализу",
        chip1: "💡 Повысить интерес к учёбе",
        chip2: "🎬 Анализ Reels и видео",
        chip3: "📱 Анализ экранного времени",
        recordingVoice: "Запись голоса...",
        readyBtn: "Готово",
        interestVectors: "🎯 Векторы Интересов Ребёнка",
        aiAnalysis: "Выводы AI",
        gpaTitle: "Показатель Успеваемости",
        maxScore: "/ 100 баллов",
        periodWeekly: "Неделя",
        periodMonthly: "Месяц",
        periodQuarterly: "Четверть",
        curriculumSub: "Госстандарт образования Узбекистана (DTS)",
        changeGradeBtn: "Изменить класс ✎",
        settingsTitle: "⚙️ Системные Настройки",
        themeSelect: "Выбор Темы и Дизайна",
        themeSub: "10 эксклюзивных эстетических фонов",
        profileTitle: "Данные Ребёнка и Класс",
        profileSub: "Имя, Username и Учебники 1-11 классов",
        langSelect: "Сменить Язык (Til)",
        langSub: "O'zbekcha / Русский",
        plansSelect: "Тарифы и Подписка",
        plansSub: "Сейчас все возможности бесплатны",
        pairingSelect: "Дети",
        pairingSub: "Добавить, данные и класс, подключить телефон",
        feedbackTitle: "Помощь и связь",
        feedbackSub: "Инструкции, соцсети, написать нам",
        feedbackHeader: "Ваше мнение важно для нас!",
        feedbackDesc: "Отправьте свои предложения по улучшению программы, новым предметам или удобствам напрямую разработчикам.",
        feedbackEmailLabel: "Официальная почта для приёма:",
        openGmailBtn: "Написать через Gmail",
        openDefaultMailBtn: "Другой почтовый клиент",
        aboutAppTitle: "О Программе и Главной Цели",
        aboutAppSub: "Не слежка — а забота, безопасность и помощь в учёбе",
        aboutAppModalTitle: "О Программе и Нашей Миссии",
        aboutManifestTitle: "Не Слежка — а Любовь, Доверие и Безопасность!",
        aboutManifestSubtitle: "Главный защитник вашего ребёнка в цифровом мире",
        aboutText1: "Уважаемые родители! Главная философия Qalqon AI — это ни в коем случае не слежка и не ограничение свободы ребёнка.",
        aboutText2: "Наша главная цель — защитить детей от цифровых угроз, помочь учиться на 100 баллов по стандартам DTS и построить атмосферу взаимного доверия в семье.",
        aboutPrivacyHead: "100% Прозрачность и Приватность:",
        aboutPrivacyBody: "Мы не читаем личные чаты и не смотрим видео. Анализируются только векторы интересов и успеваемость.",
        aboutAiHead: "Gemini AI Репетитор и Наставник:",
        aboutAiBody: "Сфотографируйте сложное задание из учебника, и AI объяснит решение простым и понятным языком.",
        aboutContactHint: "Официальный адрес для предложений и связи с создателями:",
        writeGmailBtn: "Написать через Gmail",
        appStatsTitle: "Статистика Программы и Динамика",
        appStatsSub: "Число пользователей и регионы",
        appStatsModalTitle: "Статистика Программы и Динамика",
        statParentsLabel: "Подключённых Родителей",
        statChildrenLabel: "Подключённых Детей",
        demoModeTitle: "Аккаунт Родителя",
        demoModeSub: "Полный доступ активен",
        loginRegisterBtn: "🔑 Вход / Регистрация",
        authSettingsTitle: "Аккаунт Родителя и Вход",
        authSettingsSub: "Статус: Активен (Вход)",
        authModalTitle: "Аккаунт Родителя",
        tabRegister: "📝 Регистрация",
        tabLogin: "🔑 Вход",
        regHeader: "Создание Профиля Родителя",
        regSub: "Выберите логин и пароль для входа в панель.",
        regUsernameLabel: "Telegram Username / Имя",
        regPasswordLabel: "Выберите Пароль",
        regConfirmPasswordLabel: "Повторите Пароль",
        btnSubmitRegister: "📝 Зарегистрироваться",
        loginHeader: "Вход в Систему",
        loginSub: "Введите ваш ранее созданный пароль",
        loginUsernameLabel: "Telegram Username",
        loginPasswordLabel: "Пароль",
        btnSubmitLogin: "🚀 Войти",
        approvalNoticeTitle: "Полный Доступ Активен",
        approvalNoticeHeader: "Добро пожаловать в Qalqon AI!",
        approvalNoticeDesc: "Все разделы (Радар, Gemini AI, e-Maktab 100 баллов) открыты для вас без ограничений.",
        roleParent: "Панель Родителя",
        roleChild: "Панель Ребёнка",
        childWelcomeTitle: "Привет, Юный Герой! 🌟",
        childWelcomeSub: "Твой умный помощник по учёбе и щит безопасности",
        childGoalTitle: "🎯 Какова Главная Цель Системы?",
        childGoalDesc: "Это приложение создано не для наказаний или слежки! Главная цель — помочь тебе учиться на отлично, легко решать сложные задачи, полезно проводить время и быть в безопасности.",
        childBenefitsTitle: "🌟 Какие Супер-Возможности Ты Получаешь?",
        childBenefit1Title: "Умный Наставник Gemini AI",
        childBenefit1Desc: "Сфотографируй сложный пример из учебника, и AI объяснит решение просто и понятно.",
        childBenefit2Title: "100-Балльный e-Maktab и Награды",
        childBenefit2Desc: "Получай высокие баллы по предметам и выигрывай классные призы и прогулки от родителей.",
        childBenefit3Title: "Спокойствие Родителей",
        childBenefit3Desc: "Родители не волнуются, видя, что ты благополучно добрался до школы или секции.",
        childReelsTitle: "🎬 Как Работает Анализ YouTube и Reels?",
        childPrivacyGuarantee: "Гарантия Приватности:",
        childReelsDesc: "Мы НЕ читаем твои личные переписки (чаты) и не смотрим твои видео! Анализируются только темы интересов (IT-программирование, Логика, Наука, Английский) и время для твоего развития.",
        childAppsTitle: "📱 Баланс Приложений и Здоровье Глаз",
        childAppsDesc: "Норма экранного времени помогает беречь зрение и не отвлекаться от уроков, распределяя время с пользой.",
        childPairingHeader: "Подключение к Семье с Согласием",
        childPairingSub: "Введите 8-значный код от родителей",
        childConsentLabel: "Я ознакомился со всеми 4 правилами и согласен на подключение к родительскому профилю.",
        childInputCodeLabel: "8-значный код:",
        btnChildConnect: "Подключиться к Семье",
        childPairedSuccess: "🎉 Поздравляем! Вы успешно подключены к семейному профилю!",
        childPairedSub: "Уведомление отправлено родителям в Telegram-бот.",
        childNavHome: "Главная",
        childNavAi: "Учёба",
        navChild: "Ребёнок",
        childNavRewards: "Награды",
        childNavSchool: "e-Maktab",
        childNavExplore: "Интересы",
        navDashboard: "Главная",
        navRadar: "Карта",
        navAi: "AI Наставник 💎",
        navSchool: "e-Maktab 💎",
        navSettings: "Настройки",
        backBtn: "← Назад",
        nameLabel: "Имя и Фамилия",
        usernameLabel: "Telegram Username",
        phoneLabel: "Номер Телефона",
        classLabel: "Класс (1-11 Классы DTS)",
        saveProfileBtn: "💾 Сохранить и Обновить Учебники",
        freePlanBadge: "Бесплатный Тариф",
        freePlanTitle: "Free Basic",
        freePlanDesc: "Живой радар. Бесплатно: 1 ребёнок, 2 запроса за 48 часов",
        freePrice: "0 сум",
        foreverFree: "Сейчас бесплатно",
        freeQualityNotice: "Примечание: В целях повышения качества и стабильности серверов в будущем для бесплатной версии также может быть введена минимальная символическая плата.",
        proPlanBadge: "Премиум Контроль",
        proPlanTitle: "Pro Версия 💎",
        proPlanDesc: "🧠 Gemini AI Наставник (Голос/Фото/Текст), 📚 1-11 классы DTS e-Maktab анализ 100 баллов и 🎬 Анализ Reels",
        proPrice: "10,000",
        perChildMonth: "сум / месяц (за каждого ребёнка)",
        activateProBtn: "💎 Активировать Pro Версию",
        activeProBtn: "✅ Pro Активирован",
        autoPairTitle: "🔑 Ваш Семейный Код (Автоматический):",
        familyCodeHint: "Введите на телефоне ребёнка или отправьте ссылку",
        pairingInstruction: "Ребёнок подключается без участия администратора:\n1. Отправьте эту ссылку ребёнку:",
        copyPairLinkBtn: "🔗 Скопировать Ссылку Подключения"
    }
};

// 3. DINAMIK KO'P FARZANDLIK VA PROFIL BOSHQARUVI (LOCALSTORAGE & UNIQUE ID)
// Yangi farzand yozuvining BO'SH shabloni.
//
// Ilgari bu yerda to'liq to'ldirilgan "Aliyor Valijonov" namunasi turardi:
// 2s 45d ekran vaqti, YouTube/Instagram/Telegram/Duolingo ro'yxati, 86%
// batareya, "Yunusobod 4-mavze, 24-maktab" manzili. buildChildRecord()
// har bir HAQIQIY farzand uchun shu obyektdan nusxa olganligi sababli,
// ota-ona o'z farzandining ismi ostida shu o'ylab topilgan raqamlarni
// ko'rardi — ya'ni panelning asosiy ekrani soxta ma'lumot ko'rsatardi.
//
// Endi hamma son serverdan keladi (child_overview). Ma'lumot bo'lmasa
// panel "ma'lumot yo'q" deb rostini aytadi.
const EMPTY_CHILD_TEMPLATE = {
    id: null,
    name: "",
    name_ru: "",
    username: "",
    phone: "",
    grade: null,
    battery: null,
    screenTime: null,
    screenTime_ru: null,
    remaining: null,
    remaining_ru: null,
    location: null,
    apps: null,
    interests: null
};
const DEFAULT_INITIAL_CHILDREN = {};

function loadChildrenDatabase() {
    try {
        const saved = localStorage.getItem('qalqon_children_database');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && Object.keys(parsed).length > 0) {
                Object.values(parsed).forEach(c => {
                    if (!c) return;
                    c.name = tozaNom(c.name); c.name_ru = tozaNom(c.name_ru || c.name);
                    if (c.username) c.username = tozaNom(c.username);
                });
                return parsed;
            }
        }
    } catch(e) {}
    // Demo farzand yo'q: ro'yxat serverdan (syncChildrenFromServer) keladi.
    return {};
}

function saveChildrenDatabase() {
    try {
        localStorage.setItem('qalqon_children_database', JSON.stringify(childrenDatabase));
    } catch(e) {}
}

let childrenDatabase = loadChildrenDatabase();
let currentChildKey = Object.keys(childrenDatabase)[0] || "CH-101";

// XATO TUZATILDI: bu yerda elementning ID'si "childSelect" deb yozilgan
// edi, lekin index.html'dagi haqiqiy dropdown "childSelector" (oxirida
// "or" bilan). ID mos kelmagani uchun bu funksiya HECH QACHON hech narsa
// qilmasdi (select == null, darhol return) — demo farzandlar (Aliyor,
// Madina, Temur) index.html'ga qattiq yozilgan bo'lib, ular ustidan HECH
// QACHON haqiqiy farzandlar bilan almashtirilmasdi, nechta real farzand
// qo'shilishidan qat'iy nazar.
function renderChildSelectDropdown() {
    const select = document.getElementById('childSelector');
    if (!select) return;
    select.innerHTML = Object.keys(childrenDatabase).map(k => {
        const c = childrenDatabase[k];
        const isSelected = (k === currentChildKey) ? 'selected' : '';
        return `<option value="${k}" ${isSelected}>👦 ${c.name} (${c.grade}-sinf)</option>`;
    }).join('');
}
// switchChild(childKey) — pastda (~3145-qatorda) qayta e'lon qilingan;
// JavaScript'da bir xil nomli ikkinchi "function" e'loni birinchisini
// butunlay almashtiradi, shuning uchun bu yerdagi eski nusxa hech qachon
// ishlamas edi — chalkashlikni oldini olish uchun olib tashlandi.

// Ota-ona paneli farzandlar ro'yxatini serverdan oladi. Ilgari ro'yxat
// faqat localStorage'dagi demo ma'lumotdan iborat edi — shuning uchun
// boshqa qurilmadan kirilganda yoki ilova qayta o'rnatilganda qo'shilgan
// farzandlar umuman ko'rinmasdi.
//
// So'rov backend'ning /api/v1/parent/children endpointiga emas, bot Edge
// Function'iga boradi: backend Render'ning bepul tarifida sovuq startda
// ~50 soniya javob bermaydi, Edge Function esa doim issiq.

function buildChildRecord(serverChild, existing) {
    // Bo'sh shablondan boshlanadi: ekran vaqti, ilovalar, batareya va
    // joylashuv serverdan (child_overview) keladi, mahalliy namunadan emas.
    const base = existing || JSON.parse(JSON.stringify(EMPTY_CHILD_TEMPLATE));
    base.id = serverChild.child_id;
    base.name = tozaNom(serverChild.child_name || base.name);
    base.name_ru = base.name;
    if (serverChild.grade) base.grade = serverChild.grade;
    base.schoolShift = serverChild.school_shift || null;
    base.schoolArriveBy = serverChild.school_arrive_by || null;
    if (serverChild.telegram_username) base.username = '@' + tozaNom(serverChild.telegram_username, 40);
    else if (serverChild.device_label) base.username = tozaNom(serverChild.device_label);
    // Ota-ona qo'shgan, lekin farzand hali rozilik bermagan yozuv.
    base.pending = (serverChild.source === 'parent_invite');
    return base;
}

/**
 * Oila kodini SERVERDAN oladi va ko'rsatadi.
 *
 * Ilgari kod resolveInitialFamilyCode() orqali localStorage'dan o'qilardi
 * va u yerda eski qiymat (masalan 849210) turib qolardi — shuning uchun har
 * foydalanuvchida o'z kodi bo'lishi kerak bo'lsa-da, telefonda saqlangan
 * eskisi ko'rinaverardi. Endi manba faqat server: u kodni imzolangan
 * Telegram identitetidan o'zi chiqaradi.
 *
 * Shu bilan birga admin tasdig'i holatini ham oladi va kerak bo'lsa
 * "Admin Tasdig'i Kutilmoqda" oynasini ko'rsatadi (u index.html da bor edi,
 * lekin hech qachon ochilmasdi).
 */
// ============================================================================
// TELEGRAMDAN TASHQARIDA KIRISH
//
// Telegram ichida initData bor — u imzolangan va paroldan kuchliroq, shuning
// uchun u yerda hech qanday login so'ralmaydi. Oddiy brauzerda esa initData
// yo'q: faqat shu holatda login/parol oynasi ochiladi.
// ============================================================================
function hasTelegramIdentity() {
    return !!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
}

function webSessionToken() {
    try { return localStorage.getItem('web_session_token'); } catch (e) { return null; }
}

/**
 * Android ilovasi o'z hisob ma'lumotini QalqonNative orqali beradi: ota-onada
 * seans tokeni, farzandda qurilma tokeni. Bu ham xuddi Telegram initData yoki
 * brauzer seansi kabi to'liq identitet — aks holda ilova ichidagi sahifa o'zini
 * "kirmagan" deb hisoblab, panel ma'lumotlarini umuman yuklamasdi (ota-ona
 * demo farzandni, farzand esa 0 ballni ko'rardi).
 */
function nativeAppIdentity() {
    try {
        const n = window.QalqonNative;
        if (!n) return null;
        const session = n.sessionToken ? n.sessionToken() : '';
        const device = n.deviceToken ? n.deviceToken() : '';
        if (!session && !device) return null;
        return { session: session, device: device };
    } catch (e) {
        return null;
    }
}

/** Brauzerdan kirgan farzandning qurilma kaliti. */
function webDeviceToken() {
    try { return localStorage.getItem('qalqon_device_token'); } catch (e) { return null; }
}

function hasAnyIdentity() {
    return hasTelegramIdentity() || !!webSessionToken() || !!nativeAppIdentity() || !!webDeviceToken();
}

// Google'dan qaytganimizni SAHIFA OCHILISHIDA tekshiramiz: token
// manzilning "#" qismida keladi va uni birinchi bo'lib ushlash kerak,
// aks holda kirish oynasi ochilib, foydalanuvchi qaytadan bosaverardi.
(function googleQaytishiniKuzat() {
    const ishga = () => {
        try {
            const p = googleQaytishniTekshir();
            if (p && p.catch) p.catch((e) => console.error('google qaytish:', e));
        } catch (e) { console.error('google qaytish:', e); }
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ishga);
    } else {
        ishga();
    }
    // Manzilning faqat "#" qismi o'zgarsa brauzer sahifani QAYTA
    // YUKLAMAYDI va DOMContentLoaded ikkinchi marta ishlamaydi. Google
    // odatda to'liq yuklanish bilan qaytaradi, lekin orqaga/oldinga
    // tugmalari yoki tarixdagi manzil shu holatni yuzaga keltiradi.
    window.addEventListener('hashchange', ishga);
})();

function showWebLogin(show) {
    const overlay = document.getElementById('webLoginOverlay');
    if (overlay) overlay.classList.toggle('hidden', !show);
    // Google tugmasi oyna ochilgandagina chiziladi: Google kutubxonasini
    // har bir sahifa ochilishida yuklab o'tirishning hojati yo'q.
    if (show) initGoogleSignIn();
}

/**
 * Kirish muvaffaqiyatli tugagach panelga o'tadi.
 *
 * Nega shunchaki reload() EMAS: kirish oynasi `?mode=login` manzili bilan
 * ochiladi, checkWebLoginNeeded() esa shu parametrni ko'rib oynani QAYTA
 * ochadi — seans bor-yo'qligidan qat'i nazar. Ya'ni kirish muvaffaqiyatli
 * bo'lsa ham, sahifa yangilangach yana o'sha kirish oynasi chiqardi va
 * foydalanuvchi "kirmayapti" deb o'ylardi. Parol bilan kirishda ham,
 * Google bilan kirishda ham aynan shu bo'lgan.
 *
 * Shuning uchun manzildan `mode` olib tashlanadi va o'sha toza manzilga
 * o'tiladi.
 */
function kirgandanKeyinOt() {
    // Eski rol xotirasini tozalaymiz.
    //
    // currentAppRole ishga tushganda localStorage'dagi 'app_role' dan
    // o'qiladi. O'sha brauzerda ilgari farzand sifatida kirilgan bo'lsa
    // (sinov paytida yoki oiladagi boshqa odam), yangi hisob bilan
    // kirilgandan keyin ham panel FARZAND rejimida ochilaverardi.
    //
    // Jonli holatda bu shunday tugadi: ota-ona Google bilan kirdi, oldiga
    // farzand paneli chiqdi, u SOS tugmasini bosdi — va bot "SOS
    // yetkazilmadi" deb ogohlantirdi. Rol yangi seansda serverdan qayta
    // aniqlanishi shart.
    try {
        localStorage.removeItem('app_role');
    } catch (e) {}
    try {
        const u = new URL(window.location.href);
        u.searchParams.delete('mode');
        window.location.replace(u.toString());
    } catch (e) {
        window.location.reload();
    }
}

/** Kirish oynasi kerakmi: Telegram identifikatori ham, seans ham bo'lmasa. */
function checkWebLoginNeeded() {
    const wantsLogin = new URLSearchParams(window.location.search).get('mode') === 'login';
    // Ilova ichida kirish oynasi ilovaning O'ZIDA (LoginActivity), sahifada
    // emas: bu yerda uni ko'rsatish init oqimini to'xtatib qo'yardi.
    if (nativeAppIdentity()) return false;
    if (hasTelegramIdentity() && !wantsLogin) return false;
    if (!hasTelegramIdentity() && !webSessionToken() && !webDeviceToken()) { showWebLogin(true); return true; }
    if (wantsLogin && !hasTelegramIdentity()) { showWebLogin(true); return true; }
    return false;
}

async function handleWebLogin() {
    const userEl = document.getElementById('webLoginUsername');
    const passEl = document.getElementById('webLoginPassword');
    const errEl = document.getElementById('webLoginError');
    const btn = document.getElementById('webLoginBtn');

    const username = (userEl?.value || '').trim().replace('@', '');
    const password = passEl?.value || '';

    const fail = (msg) => {
        if (errEl) { errEl.innerText = msg; errEl.classList.remove('hidden'); }
    };

    if (!username || !password) return fail('Login va parolni kiriting.');
    if (errEl) errEl.classList.add('hidden');
    if (btn) { btn.disabled = true; btn.innerText = '⏳ Tekshirilmoqda...'; }

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'web_login', username, password })
        });
        let data = await resp.json();
        if (!data.ok) return fail(data.error || "Kirish amalga oshmadi.");

        // Parol to'g'ri, lekin kirish Telegram'da tasdiqlanishi kerak:
        // ota-onaga "Ha, bu men / Yo'q" tugmalari ketdi, javobni kutamiz.
        if (data.pending && data.pollToken) {
            data = await webLoginTasdiqKut(data);
            if (!data) return;
        }

        try {
            localStorage.setItem('web_session_token', data.sessionToken);
            if (data.familyCode) localStorage.setItem('parent_family_code', data.familyCode);
        } catch (e) {}
        showWebLogin(false);
        kirgandanKeyinOt();
    } catch (e) {
        console.error('web_login error:', e);
        fail("Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = '🔐 Kirish'; }
    }
}

/**
 * Parol bilan kirishning ikkinchi qadami: ota-ona Telegram'da «✅ Ha, bu men»
 * ni bosguncha kutadi. Parol yolg'iz o'zi yetarli emas — u sizib chiqsa,
 * begona odam farzandning joylashuvini ko'rib qolardi.
 * Natija: { sessionToken, familyCode } yoki null (rad etildi / muddat o'tdi).
 */
async function webLoginTasdiqKut(start) {
    const errEl = document.getElementById('webLoginError');
    const btn = document.getElementById('webLoginBtn');
    const holat = (matn, xato) => {
        if (!errEl) return;
        errEl.innerText = matn;
        errEl.classList.remove('hidden');
        errEl.classList.toggle('text-rose-400', !!xato);
        errEl.classList.toggle('text-cyan-300', !xato);
    };
    holat("📨 Telegram'ga tasdiq so'rovi yuborildi.\nBotdagi «✅ Ha, bu men» tugmasini bosing — panel o'zi ochiladi.", false);
    if (btn) btn.innerText = '⏳ Telegram\'da tasdiqlang...';

    const tugash = Date.now() + (Number(start.expiresInSec) || 600) * 1000;
    while (Date.now() < tugash) {
        await new Promise(r => setTimeout(r, 2500));
        let d = null;
        try {
            const resp = await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'app_login_poll', token: start.pollToken })
            });
            d = await resp.json();
        } catch (e) {
            continue; // internet bir lahza uzilgan bo'lishi mumkin — kutishda davom etamiz
        }
        if (!d || !d.ok) continue;
        if (d.status === 'approved' && d.sessionToken) return d;
        if (d.status === 'rejected') {
            holat("🛑 Kirish Telegram'da rad etildi.", true);
            return null;
        }
        if (d.status === 'expired' || d.status === 'used') break;
    }
    holat("⌛️ Tasdiq kelmadi. Qaytadan «Kirish» ni bosing.", true);
    return null;
}

// Parol allaqachon qo'yilganmi (serverdan). Parolning o'zi hech qachon
// qaytarilmaydi — faqat shu belgi.
let savedProfileHasPassword = false;

/** Serverda saqlangan oila yozuvini ro'yxatdan o'tish formasiga qaytaradi. */
function applySavedFamilyProfile(profile) {
    savedProfileHasPassword = !!profile.password_set;
    const pwField = document.getElementById('onboardPassword');
    if (pwField && savedProfileHasPassword) {
        pwField.placeholder = "Parol o'rnatilgan — o'zgartirish uchun yangisini yozing";
    }
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el && value !== null && value !== undefined && value !== '') el.value = value;
    };
    set('onboardFamilyName', profile.family_name);
    set('onboardParentName', profile.parent_name);
    set('onboardParentPhone', profile.parent_phone);
    set('onboardParentUsername', profile.parent_username);
    set('onboardMotherName', profile.mother_name);
    set('onboardMotherUsername', profile.mother_username);
    set('onboardChildName', profile.child_name);
    set('onboardChildUsername', profile.child_username);
    if (profile.child_grade) set('onboardChildGrade', String(profile.child_grade));
}

async function syncFamilyFromServer() {
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'my_family' })
        });
        const data = await resp.json();
        if (!data || !data.ok || !data.familyCode) return false;

        familyCode = String(data.familyCode);

        // Telefonda qolgan eski kodni ham yangilaymiz, aks holda ilova
        // keyingi ochilishida yana eskisini ko'rsatardi.
        try {
            localStorage.setItem('parent_family_code', familyCode);
            const prof = JSON.parse(localStorage.getItem('qalqon_family_profile') || 'null') || {};
            prof.code = familyCode;
            localStorage.setItem('qalqon_family_profile', JSON.stringify(prof));
        } catch (e) {}

        updateDisplayFamilyCode();

        // Ro'yxatdan o'tish oynasi endi SERVER holatiga qarab ochiladi, mahalliy
        // "bir marta ko'rsatildi" belgisiga emas — aks holda avval sinab ko'rgan
        // qurilmada (yoki admin username'da) hech qachon ko'rinmay qolardi,
        // haqiqiy ota-ona esa hech qachon ro'yxatdan o'tmasdan panelga kirib
        // ketardi. "none" — hali so'rov yuborilmagan: shu yerda kiritish oynasi
        // majburiy ochiladi (yopish mumkin — Test Rejimi shu tugma orqali).
        // Saqlangan oila ma'lumotlarini formaga qaytaramiz. Ilgari yozuv
        // qayta o'qilmasdi: ro'yxatdan o'tgan odam qaytib kirsa forma bo'sh
        // ochilib, u qaytadan to'ldirar va adminga yana so'rov ketardi.
        if (data.profile) applySavedFamilyProfile(data.profile);

        if (currentAppRole === 'parent') {
            if (data.registrationStatus === 'none') {
                openSubpage('modal-parent-onboarding');
            } else if (data.registrationStatus === 'pending') {
                openSubpage('modal-approval-notice');
            }
        }
        return true;
    } catch (e) {
        console.error('syncFamilyFromServer error:', e);
        return false;
    }
}

// ============================================================================
// JOYLASHUV SO'ROVI VA TARIF CHEKLOVI (panel tomoni)
//
// Kvota SERVERDA hisoblanadi (Edge Function: request_location). Bu yerdagi
// kod faqat natijani ko'rsatadi - hisobni takrorlamaydi. Aks holda ikki
// joyda ikki xil hisob paydo bo'lib, biri ikkinchisiga yolg'on gapirardi.
// ============================================================================

/** Panelda "2 tadan 1 tasi qoldi" kabi yozuvni yangilaydi. */
function renderQuotaBadge(remaining, plan) {
    const el = document.getElementById('locationQuotaBadge');
    if (!el) return;
    // remaining < 0 — cheklovsiz (2026-12-10 dan bepul tarifda ham).
    if (plan === 'pro' || remaining < 0) {
        el.textContent = plan === 'pro' ? 'Pro - cheklovsiz' : 'Cheklovsiz';
        el.className = 'text-[10px] font-bold text-amber-300';
        return;
    }
    el.textContent = remaining > 0
        ? ('Bugun yana ' + remaining + ' ta bepul so\'rov')
        : 'Bugungi bepul so\'rovlar tugadi';
    el.className = remaining > 0
        ? 'text-[10px] font-bold text-slate-400'
        : 'text-[10px] font-bold text-rose-400';
}

/** Pro taklifi. 402 javobidagi sabab shu yerda ko'rsatiladi. */
function showProOffer(reason) {
    const box = document.getElementById('proOfferBox');
    if (!box) {
        alert(reason);
        return;
    }
    box.classList.remove('hidden');
    const txt = document.getElementById('proOfferText');
    if (txt) txt.textContent = reason;
}

/** Tarif holatini serverdan olib, panelga yozadi. */
async function refreshPlanStatus() {
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'plan_status' })
        });
        const data = await resp.json();
        if (!data || !data.ok) return;
        renderQuotaBadge(data.remaining, data.plan);
    } catch (e) {
        console.error('refreshPlanStatus error:', e);
    }
}

/**
 * Farzandning joylashuvini so'raydi.
 *
 * Server 402 qaytarsa - bu xato emas, tarif chegarasi: shuning uchun
 * "xatolik yuz berdi" emas, Pro taklifi ko'rsatiladi.
 */
async function requestChildLocation() {
    const btn = document.getElementById('requestLocationBtn');
    const childId = currentChildKey;
    if (!childId) {
        alert("Avval farzandni tanlang.");
        return;
    }

    // Server telefondan yangi nuqta kelishini 30 soniyagacha kutadi.
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Telefondan olinmoqda…'; }
    const proTaklif = document.getElementById('proOfferBox');
    if (proTaklif) proTaklif.classList.add('hidden');
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'request_location', childId: childId })
        });
        const data = await resp.json();

        // Faqat haqiqiy tarif chegarasi. "Biroz kuting" javobi Pro taklifi emas.
        if (data.upgradeRequired) {
            renderQuotaBadge(0, data.plan || 'free');
            showProOffer(data.error || 'Bu imkoniyat Pro tarifda mavjud.');
            return;
        }
        if (!data.ok) {
            alert(data.error || "Joylashuvni olib bo'lmadi.");
            return;
        }

        renderQuotaBadge(data.remaining, data.plan);

        if (data.location) {
            const addr = document.getElementById('radarAddress');
            if (addr) {
                // Vaqtsiz nuqta aldaydi: 3 soat oldingi joy ham "hozirgi"
                // bo'lib ko'rinardi. Shuning uchun har doim qachon olingani.
                const at = new Date(data.location.recorded_at);
                const agoMin = Math.max(0, Math.floor((Date.now() - at) / 60000));
                const ago = agoMin < 2 ? 'hozirgina'
                    : agoMin < 60 ? agoMin + ' daqiqa oldin'
                    : agoMin < 2880 ? Math.floor(agoMin / 60) + ' soat oldin'
                    : Math.floor(agoMin / 1440) + ' kun oldin';
                const coords = data.location.lat.toFixed(5) + ', ' + data.location.lng.toFixed(5) +
                    ' · 🕒 ' + at.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }) + ' (' + ago + ')';
                // Jonli ulashish yoqilgan bo'lsa — buni aniq ko'rsatamiz,
                // chunki "jonli" bilan "oxirgi ma'lum joy" bir narsa emas.
                if (data.liveUntil) {
                    const leftMin = Math.max(0, Math.round((new Date(data.liveUntil) - Date.now()) / 60000));
                    const leftTxt = leftMin >= 60
                        ? Math.floor(leftMin / 60) + ' soat ' + (leftMin % 60) + ' daqiqa'
                        : leftMin + ' daqiqa';
                    addr.textContent = '🟢 Jonli · ' + coords + ' (' + leftTxt + ' qoldi)';
                } else {
                    addr.textContent = coords;
                }
            }
            if (typeof mapInstance !== 'undefined' && mapInstance) {
                farzandBelgisiniQoy(data.location.lat, data.location.lng, data.location.accuracy_m);
                mapInstance.setView([data.location.lat, data.location.lng], 15);
            }
        } else {
            alert("Farzanddan hali joylashuv kelmagan.\n\n" +
                  (data.asked
                    ? "Farzandingizga so'rov yuborildi — u tugmani bosishi bilan joylashuvi va vaqti botga keladi.\n\n"
                    : "") +
                  "Bundan keyin farzandingiz botdagi o'z panelini har ochganda joylashuvi avtomatik saqlanadi.");
        }
        if (data.location && data.telefon && !data.yangi) {
            alert("Telefon hali javob bermadi — internetsiz yoki o'chiq bo'lishi mumkin. Xaritada so'nggi ma'lum joy ko'rsatildi.");
        } else if (data.location && data.asked && !data.telefon && tg && tg.showAlert) {
            tg.showAlert("📨 Farzandingizga so'rov yuborildi. Hozir ko'rinib turgani — so'nggi ma'lum joy; yangisi kelganda bot xabar beradi.");
        }
    } catch (e) {
        console.error('requestChildLocation error:', e);
        alert("Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = '📍 Joylashuvni so\'rash'; }
    }
}

/** Xavfsiz hududlar ro'yxati va so'nggi ogohlantirishlar (Pro). */
async function loadGeofences() {
    const list = document.getElementById('geofenceZoneList');
    if (!list || !currentChildKey) return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'list_geofences', childId: currentChildKey })
        });
        const data = await resp.json();
        if (!data || !data.ok) return;

        const zones = (data.zones || []).map(z => Object.assign({}, z, { name: tozaNom(z.name) }));
        const alerts = (data.alerts || []).map(a => Object.assign({}, a, { zone_name: tozaNom(a.zone_name) }));
        hududlarniChiz(zones, alerts);

        if (zones.length === 0) {
            list.innerHTML = data.plan === 'pro'
                ? '<div class="text-[10px] text-slate-400">Hali xavfsiz hudud belgilanmagan.</div>'
                : '<div class="text-[10px] text-slate-400">🔒 Xavfsiz hududlar (uy, maktab) Pro tarifda.</div>';
            return;
        }

        list.innerHTML = zones.map(z => {
            const last = alerts.find(a => a.zone_name === z.name);
            const state = last
                ? (last.alert_type === 'enter' ? 'Ichida' : 'Tashqarida')
                : '—';
            const color = last && last.alert_type === 'enter' ? 'text-emerald-400' : 'text-slate-400';
            return '<div class="flex items-center justify-between py-1">' +
                   '<span class="text-[11px] text-white">' + z.name + '</span>' +
                   '<span class="text-[10px] font-bold ' + color + '">' + state + '</span>' +
                   '</div>';
        }).join('');
    } catch (e) {
        console.error('loadGeofences error:', e);
    }
}

// ============================================================================
// FARZANDNING KIRISHI — kod kiritish, urinishlar va blok
//
// Bu YAGONA joy. Ilgari farzand kodni ikki xil ekranda kiritardi (rozilik
// oynasi va panel ichidagi bo'lim) va har biri alohida yozilgan edi -
// ikkalasi ham eski, oila kodiga asoslangan child_consent'ni chaqirardi.
//
// Urinishlar va blok SERVERDA sanaladi (redeem_child_invite). Bu yerda
// faqat javob ko'rsatiladi: shu sabab bir xil qoida Mini App, Android va
// keyinchalik iPhone uchun bir xil ishlaydi va brauzerda aylanib o'tib
// bo'lmaydi.
// ============================================================================

let entryBanTimer = null;

// ============================================================================
// GOOGLE HISOBI BILAN KIRISH (ota-ona uchun) — YO'NALTIRISH USULI
// ============================================================================
//
// Avval Google'ning tayyor tugmasi (Google Identity Services) ishlatilgan
// edi. U ishonchsiz bo'lib chiqdi: tugma ko'rinardi, bosilardi, lekin hech
// narsa bo'lmasdi va SABABI sahifaga umuman yetib kelmasdi. Uchta ko'rinmas
// to'siq bor: brauzer qalqib chiquvchi oynani bloklaydi, Chrome'ning FedCM
// ("uchinchi tomon orqali kirish") sozlamasi o'chiq bo'ladi, yoki uchinchi
// tomon cookie'lari taqiqlangan bo'ladi. Uchalasi ham JIM ishlaydi.
//
// Shuning uchun eng oddiy va eng ishonchli yo'lga o'tildi: butun sahifa
// Google'ga o'tadi, foydalanuvchi hisobini tanlaydi, Google bizni qaytaradi
// va tokenni manzilning "#" qismida beradi. Bu yerda qalqib chiquvchi oyna
// ham, iframe ham, cookie ham qatnashmaydi — bloklanadigan narsaning o'zi
// yo'q.
//
// Xavfsizlik: nonce. Har kirishda tasodifiy satr yasaladi, Google uni
// tokenning ichiga yozadi, server esa qaytgan tokendagi nonce biz
// yuborganiga mos kelishini tekshiradi. Shu tufayli o'g'irlangan eski
// tokenni qayta ishlatib bo'lmaydi.
const GOOGLE_CLIENT_ID = '167850690503-rpllk27r3pku2s1l5gq2fql2tl4j4tk0.apps.googleusercontent.com';

/** Google bizni shu manzilga qaytaradi — Console'da ham AYNAN shu turishi shart. */
function googleRedirectUri() {
    return window.location.origin + window.location.pathname;
}

function googleTasodifiy() {
    const a = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(a);
    } else {
        for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Google tugmasini ko'rsatadi (ilova ichida — yo'q). */
function initGoogleSignIn() {
    const block = document.getElementById('googleSignInBlock');
    if (!block) return;
    // Google ilova ichidagi WebView'dan kirishni taqiqlaydi
    // ("disallowed_useragent") — u yerda kod bilan kirish ishlaydi.
    if (window.QalqonNative) return;
    if (!GOOGLE_CLIENT_ID) return;
    block.classList.remove('hidden');
}

/** Foydalanuvchini Google'ga yuboradi. */
function googleBilanKirish() {
    const xatoEl = document.getElementById('googleSignInError');
    if (!GOOGLE_CLIENT_ID) return;

    const nonce = googleTasodifiy();
    const state = googleTasodifiy();
    try {
        sessionStorage.setItem('google_nonce', nonce);
        sessionStorage.setItem('google_state', state);
    } catch (e) {
        // sessionStorage yopiq bo'lsa — nonce tekshiruvisiz davom etamiz,
        // server baribir imzoni tekshiradi.
    }
    if (xatoEl) {
        xatoEl.className = 'text-[10px] text-cyan-300 font-bold text-center';
        xatoEl.innerText = "Google'ga o'tilmoqda...";
        xatoEl.classList.remove('hidden');
    }

    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    u.searchParams.set('redirect_uri', googleRedirectUri());
    // id_token — bizga faqat "bu kim" kerak, hisobiga kirish emas.
    u.searchParams.set('response_type', 'id_token');
    u.searchParams.set('scope', 'openid email profile');
    u.searchParams.set('nonce', nonce);
    u.searchParams.set('state', state);
    // Har safar hisobni tanlatamiz: bitta kompyuterda ikki ota-ona bo'lishi
    // mumkin va avtomatik tanlov noto'g'ri hisobga kiritib yuborardi.
    u.searchParams.set('prompt', 'select_account');
    window.location.href = u.toString();
}

/**
 * Google'dan qaytganda chaqiriladi: manzilning "#" qismida token bormi.
 * Sahifa ochilishida bir marta ishlaydi.
 */
async function googleQaytishniTekshir() {
    const hash = window.location.hash || '';
    if (hash.indexOf('id_token=') < 0 && hash.indexOf('error=') < 0) return false;

    const q = new URLSearchParams(hash.replace(/^#/, ''));
    const tozala = () => {
        try {
            const u = new URL(window.location.href);
            u.hash = '';
            u.searchParams.delete('mode');
            window.history.replaceState({}, '', u.toString());
        } catch (e) {}
    };
    const ayt = (t, rang) => {
        const el = document.getElementById('googleSignInError');
        if (!el) { alert(t); return; }
        el.className = 'text-[10px] font-bold text-center ' + (rang || 'text-rose-400');
        el.innerText = t;
        el.classList.remove('hidden');
    };

    if (q.get('error')) {
        tozala();
        const e = q.get('error');
        ayt(e === 'access_denied'
            ? "Kirish bekor qilindi."
            : "Google xatosi: " + e + ". " + (q.get('error_description') || ''));
        return true;
    }

    const idToken = q.get('id_token');
    const state = q.get('state');
    let kutilgan = null, nonce = null;
    try {
        kutilgan = sessionStorage.getItem('google_state');
        nonce = sessionStorage.getItem('google_nonce');
        sessionStorage.removeItem('google_state');
        sessionStorage.removeItem('google_nonce');
    } catch (e) {}

    // state mos kelmasa — bu so'rovni biz boshlamaganmiz.
    if (kutilgan && state && state !== kutilgan) {
        tozala();
        ayt("Xavfsizlik tekshiruvi o'tmadi. Qayta urinib ko'ring.");
        return true;
    }

    ayt("Tekshirilmoqda...", 'text-cyan-300');

    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'google_login', idToken: idToken, nonce: nonce })
        });
        d = await resp.json();
    } catch (e) {
        tozala();
        ayt("Internet yo'q. Qayta urinib ko'ring.");
        return true;
    }

    if (!d || !d.ok || !d.sessionToken) {
        tozala();
        ayt((d && d.error) || "Kirish amalga oshmadi.");
        return true;
    }

    try {
        localStorage.setItem('web_session_token', d.sessionToken);
        if (d.familyCode) localStorage.setItem('parent_family_code', d.familyCode);
    } catch (e) {}

    if (d.telegramLinked === false) {
        const m = "✅ Kirdingiz.\n\n⚠️ Muhim: shoshilinch xabarlar (SOS) Telegram orqali keladi. " +
                  "Ularni olish uchun botni ham ulang: @qalqon_aibot";
        if (tg && tg.showAlert) tg.showAlert(m); else alert(m);
    }

    // Manzilda "#" ham, mode=login ham qolmasin: aks holda kirish oynasi
    // qaytadan ochilardi.
    try {
        const u = new URL(window.location.href);
        u.hash = '';
        u.searchParams.delete('mode');
        window.location.replace(u.toString());
    } catch (e) {
        window.location.reload();
    }
    return true;
}

// ============================================================================
// FARZAND BRAUZERDAN KIRADI (bir martalik kod bilan)
// ============================================================================
//
// Ilgari farzand faqat ikki yo'l bilan kira olardi: Telegram ichidagi Mini
// App orqali yoki Android ilovasi orqali. Oddiy brauzerda — hech qanday
// yo'l yo'q edi.
//
// Nega OILA KODI bilan emas: oila kodi atigi 6 raqam, ota-ona panelida
// ochiq ko'rsatiladi va taklif havolalarida yuradi. Agar u bilan kirsa
// bo'lganda, kodni bilgan HAR KIM o'zini o'sha oilaning farzandi qilib
// ulab, oila chatini o'qiy olardi va ota-onaga soxta SOS yubora olardi.
//
// Bir martalik kod esa: bir marta ishlaydi, 15 daqiqa yashaydi va aynan
// bitta farzandga bog'langan. Ulangach qurilma kaliti beriladi va uni
// ota-ona istalgan payt panelidan uzib qo'ya oladi.

/** Brauzerni tanitadigan qisqa nom — ota-ona qurilmalar ro'yxatida ko'radi. */
function brauzerNomi() {
    const ua = navigator.userAgent || '';
    const nom =
        /Edg\//.test(ua) ? 'Edge' :
        /OPR\//.test(ua) ? 'Opera' :
        /Firefox\//.test(ua) ? 'Firefox' :
        /Chrome\//.test(ua) ? 'Chrome' :
        /Safari\//.test(ua) ? 'Safari' : 'Brauzer';
    const tizim =
        /Android/.test(ua) ? 'Android' :
        /iPhone|iPad/.test(ua) ? 'iOS' :
        /Windows/.test(ua) ? 'Windows' :
        /Mac OS/.test(ua) ? 'Mac' : '';
    return (nom + (tizim ? ' · ' + tizim : '')).slice(0, 40);
}

/** Farzand kirish qismini ochadi/yopadi. */
function toggleChildLogin(ochiq) {
    const box = document.getElementById('childLoginBox');
    const btn = document.getElementById('childLoginToggle');
    if (!box) return;
    const yopiq = box.classList.contains('hidden');
    const koRsat = (ochiq === undefined) ? yopiq : ochiq;
    box.classList.toggle('hidden', !koRsat);
    if (btn) btn.classList.toggle('hidden', koRsat);
    if (koRsat) {
        const inp = document.getElementById('childLoginCode');
        if (inp) inp.focus();
    }
}

/** Kodni serverga yuborib, qurilma kalitini oladi. */
async function handleChildWebLogin() {
    const inp = document.getElementById('childLoginCode');
    const errEl = document.getElementById('childLoginError');
    const btn = document.getElementById('childLoginBtn');

    const ayt = (t, rang) => {
        if (!errEl) { alert(t); return; }
        errEl.className = 'text-[10px] font-bold text-center ' + (rang || 'text-rose-400');
        errEl.innerText = t;
        errEl.classList.remove('hidden');
    };

    const code = ((inp && inp.value) || '').trim().toUpperCase().replace(/\s+/g, '');
    if (code.length < 6) { ayt("Ota-onang bergan kodni to'liq kiriting."); return; }

    if (btn) { btn.disabled = true; btn.innerText = 'Tekshirilmoqda...'; }
    if (errEl) errEl.classList.add('hidden');

    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'device_pair', pairCode: code, deviceModel: brauzerNomi() })
        });
        d = await resp.json();
    } catch (e) {
        d = null;
    }

    if (btn) { btn.disabled = false; btn.innerText = 'Kirish'; }

    if (!d || !d.ok || !d.deviceToken) {
        ayt((d && d.error) || "Kod noto'g'ri yoki muddati o'tgan. Ota-onangdan yangi kod so'ra.");
        return;
    }

    try {
        // Qurilma kaliti — bu brauzer endi shu farzand sifatida tanitadi.
        // Fetch o'rovchisi uni har so'rovga o'zi qo'shadi.
        localStorage.setItem('qalqon_device_token', d.deviceToken);
        if (d.familyCode) localStorage.setItem('child_family_code', d.familyCode);
        // Rol seansga tegishli — eski xotira tozalanadi.
        localStorage.removeItem('app_role');
    } catch (e) {}

    ayt('Kirildi ✅', 'text-emerald-300');
    kirgandanKeyinOt();
}

function showEntryError(errorEl, text) {
    if (!errorEl) { alert(text); return; }
    errorEl.innerText = text;
    errorEl.classList.remove('hidden');
}

/** Blok tugaguncha sanoqni ko'rsatadi va tugagach o'chiradi. */
function startBanCountdown(errorEl, seconds, buttonEl) {
    if (entryBanTimer) clearInterval(entryBanTimer);
    let left = seconds;

    const tick = () => {
        if (left <= 0) {
            clearInterval(entryBanTimer);
            entryBanTimer = null;
            if (errorEl) errorEl.classList.add('hidden');
            if (buttonEl) buttonEl.disabled = false;
            return;
        }
        const m = Math.floor(left / 60);
        const s = left % 60;
        showEntryError(
            errorEl,
            "Juda ko'p noto'g'ri urinish. Qayta urinish: " +
                m + ":" + String(s).padStart(2, '0')
        );
        left--;
    };

    if (buttonEl) buttonEl.disabled = true;
    tick();
    entryBanTimer = setInterval(tick, 1000);
}

/**
 * Kodni serverga yuboradi.
 * Javoblar: ok | noto'g'ri (urinish qoldi) | bloklangan (sanoq).
 */
async function redeemInviteCode(code, errorEl, buttonEl, onSuccess) {
    const clean = String(code || '').trim().toUpperCase();
    if (clean.length < 4) {
        showEntryError(errorEl, "Ota-onangiz bergan kodni to'liq kiriting.");
        return false;
    }
    if (errorEl) errorEl.classList.add('hidden');
    if (buttonEl) { buttonEl.disabled = true; }

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'redeem_child_invite', code: clean })
        });
        const data = await resp.json();

        if (data.ok) {
            try {
                localStorage.setItem('child_consented', 'true');
                if (data.familyCode) localStorage.setItem('child_family_code', data.familyCode);
            } catch (e) {}
            if (typeof onSuccess === 'function') onSuccess(data);
            return true;
        }

        if (data.banned) {
            startBanCountdown(errorEl, data.secondsLeft || 180, buttonEl);
            return false;
        }

        // Xato matni serverdan keladi va nechta urinish qolganini aytadi.
        showEntryError(errorEl, data.error || "Kod noto'g'ri.");
        return false;
    } catch (e) {
        console.error('redeemInviteCode error:', e);
        showEntryError(errorEl, "Server javob bermayapti. Keyinroq urinib ko'ring.");
        return false;
    } finally {
        // Blok holatida tugma sanoq tugaguncha o'chiq qoladi.
        if (buttonEl && !entryBanTimer) buttonEl.disabled = false;
    }
}

/**
 * Havoladagi ?inv=KOD ni kod maydonlariga oldindan yozadi.
 * Bot yuborgan havola aynan shu parametr bilan keladi, shuning uchun
 * farzand kodni qo'lda ko'chirib yozishi shart emas.
 */
function prefillInviteCodeFromUrl() {
    try {
        const inv = new URLSearchParams(window.location.search).get('inv');
        if (!inv) return;
        ['childConsentFamilyCode', 'childFamilyCodeInput'].forEach(id => {
            const el = document.getElementById(id);
            if (el && !el.value) el.value = inv.toUpperCase();
        });
    } catch (e) {}
}

async function syncChildrenFromServer() {
    if (!familyCode || String(familyCode).length !== 6) return false;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'list_children', familyCode: familyCode })
        });
        const data = await resp.json();
        if (!data || !data.ok || !Array.isArray(data.children)) return false;

        // Server 0 ta farzand qaytarsa mavjud ro'yxatni o'chirmaymiz: yangi
        // o'rnatishda panel butunlay bo'sh va buzilgandek ko'rinardi.
        if (data.children.length === 0) return true;

        const next = {};
        data.children.forEach(c => {
            next[c.child_id] = buildChildRecord(c, childrenDatabase[c.child_id]);
        });
        childrenDatabase = next;
        if (!childrenDatabase[currentChildKey]) {
            currentChildKey = Object.keys(childrenDatabase)[0];
        }
        saveChildrenDatabase();
        renderChildSelectDropdown();
        renderActiveChild();
        return true;
    } catch (e) {
        console.error('syncChildrenFromServer error:', e);
        return false;
    }
}

async function handleAddNewChildSubmit() {
    const nameInput = document.getElementById('newChildNameInput');
    const gradeSelect = document.getElementById('newChildGradeInput');
    const usernameInput = document.getElementById('newChildUsernameInput');
    const shiftSelect = document.getElementById('newChildShiftInput');
    const [schoolShift, schoolArriveBy] = String((shiftSelect && shiftSelect.value) || '1|08:00').split('|');
    const resultBox = document.getElementById('addChildResultBox');
    const submitBtn = document.getElementById('addChildSubmitBtn');
    const isRuAdd = (currentLang === 'ru');

    const name = nameInput ? nameInput.value.trim() : "";
    const grade = gradeSelect ? parseInt(gradeSelect.value) : 5;
    const username = usernameInput ? usernameInput.value.trim().replace('@', '') : "";

    if (!name) {
        alert(isRuAdd ? "Введите имя ребёнка!" : "Iltimos, farzandingizning ism-familiyasini kiriting!");
        return;
    }

    if (submitBtn) { submitBtn.disabled = true; submitBtn.innerText = '⏳ Yuborilmoqda...'; }

    try {
        // Har bir farzandga ALOHIDA bir martalik kod. Ilgari bu yer
        // add_child_request yuborardi va hamma farzand bitta oila kodi
        // bilan ulanardi - o'sha kod esa ota-onaning Telegram ID'sidan
        // hisoblanardi, ya'ni sir emas edi.
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'create_child_invite',
                childName: name,
                childGrade: grade,
                childUsername: username || null,
                schoolShift: Number(schoolShift),
                schoolArriveBy
            })
        });
        const data = await resp.json();

        if (!data.ok) {
            console.error('create_child_invite rad etildi:', data);
            alert((isRuAdd ? 'Ошибка: ' : 'Xatolik: ') +
                  (data.error || (isRuAdd ? 'Попробуйте ещё раз.' : "Qayta urinib ko'ring.")));
            return;
        }

        const link = data.link || '';
        const shareText = encodeURIComponent(
            name + " uchun Qalqon AI kodi: " + data.code + "\n" + link
        );

        if (resultBox) {
            resultBox.classList.remove('hidden');
            resultBox.innerHTML =
                '<div class="text-xs font-bold text-emerald-300">✅ ' + name + ' qo\'shildi!</div>' +
                '<div class="text-[10px] text-slate-300">Farzandingizga shu havolani yuboring. U kirib, 4 qoidaga rozilik bergach, quyidagi kodni kiritadi:</div>' +
                '<div class="p-2 rounded-lg bg-slate-950/60 text-center">' +
                    '<div class="text-lg font-black text-emerald-400 tracking-widest font-mono">' + data.code + '</div>' +
                    '<div class="text-[9px] text-slate-500">' + (data.expiresInHours || 72) + ' soat amal qiladi, bir marta ishlatiladi</div>' +
                '</div>' +
                '<div class="text-[10px] font-mono text-cyan-300 bg-slate-950/60 p-2 rounded-lg break-all">' + link + '</div>' +
                '<a href="https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + shareText + '" target="_blank" ' +
                   'class="block w-full text-center py-2 rounded-xl bg-sky-500/20 border border-sky-500/50 text-sky-200 font-bold text-[11px]">' +
                    '📤 Telegram orqali yuborish' +
                '</a>';
        }
        if (nameInput) nameInput.value = '';
        if (usernameInput) usernameInput.value = '';

        await syncChildrenFromServer();
    } catch (e) {
        console.error('Add child error:', e);
        alert(isRuAdd ? 'Сервер недоступен.' : "Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = "➕ Ro'yxatga Qo'shish"; }
    }
}

// Android ilova o'zini oila kodi bilan emas, shu bir martalik pairCode'ni
// device_tokens'dagi uzoq muddatli tokenga almashtirib tanitadi (07_device_tokens.sql).
// Oila kodi formula bilan chiqadi va sir emas — shu sabab radar/telemetriya
// endpointlari (report_location) faqat shu tokenni qabul qiladi.
/** Mavjud farzandlar ro'yxatini "Qaysi farzand?" ro'yxatiga to'ldiradi. */
function fillAndroidChildPicker() {
    const picker = document.getElementById('androidChildPicker');
    if (!picker) return;
    const prev = picker.value;
    picker.innerHTML = '<option value="">➕ Yangi farzand</option>' +
        Object.values(childrenDatabase || {}).map(c =>
            '<option value="' + c.id + '">' + (c.name || c.id) + '</option>'
        ).join('');
    if (prev && [...picker.options].some(o => o.value === prev)) picker.value = prev;
    onAndroidChildPickerChange();
}

function onAndroidChildPickerChange() {
    const picker = document.getElementById('androidChildPicker');
    const nameBox = document.getElementById('androidChildNameBox');
    // Mavjud farzand tanlansa, ism maydoni kerak emas — u serverdagi
    // yozuvdan olinadi va ustidan yozilmaydi.
    if (nameBox) nameBox.classList.toggle('hidden', !!(picker && picker.value));
}

async function handleCreateDeviceCode() {
    const nameInput = document.getElementById('androidChildNameInput');
    const picker = document.getElementById('androidChildPicker');
    const resultBox = document.getElementById('androidPairResultBox');
    const submitBtn = document.getElementById('androidPairSubmitBtn');
    const isRuAdd = (currentLang === 'ru');

    const pickedChildId = picker ? picker.value : '';
    const name = nameInput ? nameInput.value.trim() : "";

    if (submitBtn) { submitBtn.disabled = true; submitBtn.innerText = '⏳ Yuborilmoqda...'; }

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'create_device_pair_code',
                childId: pickedChildId || null,
                childName: pickedChildId ? null : (name || null)
            })
        });
        const data = await resp.json();

        if (!data.ok) {
            console.error('create_device_pair_code rad etildi:', data);
            alert((isRuAdd ? 'Ошибка: ' : 'Xatolik: ') +
                  (data.error || (isRuAdd ? 'Попробуйте ещё раз.' : "Qayta urinib ko'ring.")));
            return;
        }

        if (resultBox) {
            // shield:// havolasi Telegramda bosilmaydi — https sahifa yuboriladi,
            // u ilovani kod yozilgan holda ochadi (site/ulash).
            const deepLink = 'https://qalqonai.uz/ulash/?code=' + encodeURIComponent(data.pairCode);
            const shareText = encodeURIComponent(
                (name || 'Farzand') + ", telefoningni Qalqon AI'ga ulash uchun havolani bos:"
            );
            resultBox.classList.remove('hidden');
            resultBox.innerHTML =
                '<div class="text-xs font-bold text-indigo-300">✅ Kod tayyor!</div>' +
                '<div class="text-[10px] text-slate-300">Bu kodni farzandingizning telefonidagi Android ilovaga kiriting, yoki havolani o\'sha telefonda oching:</div>' +
                '<div class="p-2 rounded-lg bg-slate-950/60 text-center">' +
                    '<div class="text-lg font-black text-indigo-400 tracking-widest font-mono">' + data.pairCode + '</div>' +
                    '<div class="text-[9px] text-slate-500">' + Math.round((data.expiresInSec || 900) / 60) + ' daqiqa amal qiladi, bir marta ishlatiladi</div>' +
                '</div>' +
                '<a href="https://t.me/share/url?url=' + encodeURIComponent(deepLink) + '&text=' + shareText + '" target="_blank" onclick="return tashqiHavola(this.href)" ' +
                   'class="block w-full text-center py-2.5 rounded-xl bg-sky-500/20 border border-sky-500/50 text-sky-200 font-bold text-[11px]">' +
                    '📤 Farzandga havola yuborish (Telegram)' +
                '</a>' +
                '<div class="text-[9px] text-slate-500 text-center">Farzand havolani bosadi — ilova kod bilan o\'zi ochiladi, terish shart emas.</div>';
        }
        if (nameInput) nameInput.value = '';
    } catch (e) {
        console.error('Create device code error:', e);
        alert(isRuAdd ? 'Сервер недоступен.' : "Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = "📱 Android Kodi Olish"; }
    }
}

function handleDeleteActiveChild() {
    const child = childrenDatabase[currentChildKey];
    if (!child) return;

    const count = Object.keys(childrenDatabase).length;
    if (count <= 1) {
        alert("⚠️ Sizda kamida 1 ta farzand profili bo'lishi kerak. O'chirishdan oldin yangisini qo'shing!");
        return;
    }

    const confirmDelete = confirm(`Haqiqatan ham «${child.name} (ID: ${currentChildKey})» profilini ro'yxatdan butunlay olib tashlamoqchimisiz?`);
    if (confirmDelete) {
        delete childrenDatabase[currentChildKey];
        saveChildrenDatabase();
        currentChildKey = Object.keys(childrenDatabase)[0];
        renderChildSelectDropdown();
        renderActiveChild();
        renderSchoolCurriculum();
        alert("✅ Farzand profili ro'yxatdan muvaffaqiyatli olib tashlandi!");
    }
}



async function handleChildConsentAccept() {
    const input = document.getElementById('childConsentFamilyCode');
    const errorBox = document.getElementById('childConsentError');
    const btn = document.querySelector('[onclick="handleChildConsentAccept()"]');

    await redeemInviteCode(input ? input.value : '', errorBox, btn, (data) => {
        const overlay = document.getElementById('childConsentOverlay');
        if (overlay) overlay.classList.add('hidden');
        switchChildTab('child-tab-home');

        // Adminga xabar - bu faqat bildirishnoma, ulanishga ta'sir qilmaydi.
        fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'child_paired_event',
                familyCode: data.familyCode || '',
                childName: (typeof tg !== 'undefined' && tg?.initDataUnsafe?.user?.first_name) || 'Farzand',
                timestamp: new Date().toISOString()
            })
        }).catch(() => {});
    });
}

function handleChildConsentDecline() {
    const isRu = (currentLang === 'ru');
    alert(isRu
        ? "Для использования приложения необходимо согласие. Пожалуйста, поговорите с родителями."
        : "Ilovadan foydalanish uchun rozilik zarur. Iltimos, ota-onangiz bilan gaplashing.");
}

function checkChildConsentStatus() {
    if (currentAppRole === 'child') {
        // Ulanish holatining MANBASI — server (check_role -> child_pairings).
        // Ilgari bu faqat localStorage'dan o'qilardi, u esa shu brauzerda
        // yashaydi va Telegram Mini App xotirasini tez-tez tozalaydi. Natijada
        // allaqachon ulangan farzanddan har safar yana kod so'ralardi — kod
        // bir martalik bo'lgani uchun u boshqa hech qachon ichkariga kira
        // olmasdi. localStorage endi faqat zaxira (server javob bermasa).
        const serverSaysPaired = !!(realChildProfile && realChildProfile.role === 'child');
        const consented = serverSaysPaired || localStorage.getItem('child_consented') === 'true';

        if (serverSaysPaired) {
            try {
                localStorage.setItem('child_consented', 'true');
                if (realChildProfile.familyCode) {
                    localStorage.setItem('child_family_code', realChildProfile.familyCode);
                }
            } catch (e) {}
        }

        const overlay = document.getElementById('childConsentOverlay');
        const codeInput = document.getElementById('childConsentFamilyCode');

        // Farzand kodni qo'lda kiritadi (havolada ?inv= bo'lsa,
        // prefillInviteCodeFromUrl() keyinroq uni o'zi to'ldiradi).
        if (codeInput) codeInput.value = "";

        if (overlay) {
            if (!consented) {
                overlay.classList.remove('hidden');
            } else {
                overlay.classList.add('hidden');
            }
        }
        

        // Farzand panelini majburiy tanlash
        switchChildTab('child-tab-home');

        // Vaqt banki, liga, jang va kunlik xabar — hammasi serverdan.
        if (consented) {
            renderTimeBank();
            renderLeague();
            renderReferral();
            // Panel ochilishida bir nechta so'rov birdan ketadi (ball, liga,
            // taklif, joylashuv) va shaffoflik jurnali ular orasida navbatda
            // qolib, "Yuklanmoqda..." holatida qotib turardi. U ekranning
            // pastida — birinchi ko'rinishga shoshilmaydi, shuning uchun
            // birinchi to'lqin o'tgach yuklanadi.
            setTimeout(renderChildTransparency, 2000);
            const noteCard = document.getElementById('dailyNoteCard');
            if (noteCard) noteCard.classList.remove('hidden');
            acceptDuelFromUrl().then(renderDuel);
            // Do'st yuborgan online o'yin havolasi (?play=KOD).
            if (typeof acceptPlayFromUrl === 'function') acceptPlayFromUrl();

            const locCard = document.getElementById('childLocationCard');
            if (locCard) locCard.classList.remove('hidden');
            const gamesCard = document.getElementById('gamesEntryCard');
            if (gamesCard) gamesCard.classList.remove('hidden');

            // Ota-ona "Qayerdasan?" deb so'ragan bo'lsa, bot havolasida
            // ?ask=loc keladi — u holda bolaga tugma qidirtirmaymiz.
            if (new URLSearchParams(window.location.search).get('ask') === 'loc') {
                sendMyLocation('asked');
            } else {
                // Jim nuqta: ruxsat allaqachon berilgan bo'lsa hech narsa
                // so'ralmaydi, berilmagan bo'lsa Telegram o'zi so'raydi va
                // bola "yo'q" desa, biz qayta bezovta qilmaymiz.
                setTimeout(() => sendMyLocation('auto'), 2500);
            }
        }
    }
}


function checkParentOnboarding() {
    const isParent = (currentAppRole === 'parent');
    const onboarded = localStorage.getItem('parent_onboarded') === 'true';
    if (isParent && !onboarded) {
        setTimeout(() => {
            openSubpage('modal-parent-onboarding');
        }, 300);
    }
}

const urlParams = new URLSearchParams(window.location.search);
const urlRole = urlParams.get('role');
const urlCode = urlParams.get('code') || urlParams.get('start');

let currentLang = urlParams.get('lang') || localStorage.getItem('app_lang') || 'uz';

// Android ilova ichidamizmi va u qaysi rolda kirgan.
const qalqonNativeRole = (() => {
    try { return (window.QalqonNative && window.QalqonNative.role && window.QalqonNative.role()) || ''; } catch (e) { return ''; }
})();
const isNativeApp = !!qalqonNativeRole;

// Ilova ichida Telegramga tegishli ko'rsatmalar ortiqcha: joylashuvni
// ilovaning o'zi fonda yuboradi, ulashish oynalari esa tashqarida ochiladi.
if (isNativeApp) {
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('[data-tg-only], [data-apk]').forEach(el => el.classList.add('hidden'));
    });
}
// "Tinch tong" (yorug') — 2026-10 dan standart. Eski kalit ('app_theme')
// deyarli hammada 'default' bo'lib qolgan edi, chunki ilova uni har
// ochilishda o'zi saqlardi; yangi kalit bilan hamma yangi dizaynni ko'radi,
// qorong'i mavzuni xohlagan esa sozlamalardan qayta tanlaydi.
let currentTheme = localStorage.getItem('app_theme_v2') || 'tong';
let userPlan = localStorage.getItem('user_plan') || 'pro';
let activeSchoolPeriod = 'weekly';
let isRecordingVoice = false;
let uploadedImageBase64 = null;

function generateFamilyCode(userId) {
    // Same algorithm as live supabase ota-ona-bot (per Telegram userId)
    const num = Math.abs((Number(userId) * 31 + 7919) % 900000) + 100000;
    return String(num).padStart(6, "0");
}

function normalizeFamilyCodeDigits(raw) {
    return String(raw || "").replace(/^pair_/i, "").replace(/^child_/i, "").replace(/\D/g, "");
}

function resolveInitialFamilyCode(urlCodeValue) {
    let code = normalizeFamilyCodeDigits(urlCodeValue);
    if (code.length === 6) return code;
    try {
        const profile = JSON.parse(localStorage.getItem("qalqon_family_profile") || "null");
        code = normalizeFamilyCodeDigits(profile && profile.code);
        if (code.length === 6) return code;
    } catch (e) {}
    code = normalizeFamilyCodeDigits(
        localStorage.getItem("parent_family_code") || localStorage.getItem("child_family_code") || ""
    );
    if (code.length === 6) return code;
    // Child role must never get a self-derived "family code" from their own Telegram id
    try {
        const roleHint = (new URLSearchParams(window.location.search).get("role") || localStorage.getItem("app_role") || "").toLowerCase();
        const startHint = String(urlCodeValue || "").toLowerCase();
        if (roleHint === "child" || startHint.startsWith("child") || startHint.startsWith("pair_")) {
            // pair_ without digits already failed normalize; do not invent
            if (!(code.length === 6)) return "";
        }
    } catch (e) {}
    const tgId = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.user && window.Telegram.WebApp.initDataUnsafe.user.id;
    if (tgId) return generateFamilyCode(tgId);
    return "";
}

function updateDisplayFamilyCode() {
    const shown = (familyCode && String(familyCode).length === 6) ? String(familyCode) : "———";
    const el = document.getElementById("displayFamilyCode");
    if (el) el.textContent = shown;
    const el2 = document.getElementById("onboardDisplayFamilyCode");
    if (el2) el2.textContent = shown;
}

let familyCode = resolveInitialFamilyCode(urlCode);
updateDisplayFamilyCode();

// Agar havola bola uchun bo'lsa
let currentAppRole = urlRole || localStorage.getItem('app_role') || 'parent';
if (urlRole === 'child' || (urlCode && (urlCode.startsWith('child') || urlCode.startsWith('pair')))) {
    currentAppRole = 'child';
    localStorage.setItem('app_role', 'child');
} // 'parent' or 'child'

// Ota-ona autentifikatsiyasi va admin tasdiq holati
let currentAuthUser = JSON.parse(localStorage.getItem('auth_user') || 'null');
let authStatus = localStorage.getItem('auth_status') || (currentAuthUser ? currentAuthUser.status : 'guest_demo'); // 'guest_demo', 'pending', 'approved'

let mapInstance = null;
let childMarker = null;

let pomodoroSeconds = 25 * 60;
let pomodoroInterval = null;
let isPomodoroRunning = false;

// Telegram WebApp Setup & Auto Role / Admin Detection
const tg = window.Telegram?.WebApp;
if (tg) {
    tg.ready();
    tg.expand();
    // Ensure parent family code from Telegram userId (align with bot generateFamilyCode)
    // Never invent a code for child role — children must use parent's pair code / typed code.
    if (currentAppRole !== 'child' && (!familyCode || String(familyCode).length !== 6)) {
        const tid = tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id;
        if (tid) {
            familyCode = generateFamilyCode(tid);
            localStorage.setItem('parent_family_code', familyCode);
        }
    }
    updateDisplayFamilyCode();
    const rawUsername = (tg.initDataUnsafe?.user?.username || "").toLowerCase();
    
    if (rawUsername === 'ai_loyihachi' || rawUsername === 'mirkamolov13') {
        currentAuthUser = {
            username: `@${rawUsername}`,
            name: `${tg.initDataUnsafe.user.first_name || ''} ${tg.initDataUnsafe.user.last_name || ''}`.trim() || "Administrator",
            status: 'approved',
            isAdmin: true
        };
        authStatus = 'approved';
        localStorage.setItem('auth_user', JSON.stringify(currentAuthUser));
        localStorage.setItem('auth_status', authStatus);
        // Super admin uchun ota-ona ro'yxatdan o'tish oynasi hech qachon ko'rsatilmasin
        localStorage.setItem('parent_onboarded', 'true');
    } else if (rawUsername && !currentAuthUser) {
        currentAuthUser = {
            username: `@${rawUsername}`,
            name: `${tg.initDataUnsafe.user.first_name || ''} ${tg.initDataUnsafe.user.last_name || ''}`.trim(),
            status: 'approved'
        };
        authStatus = 'approved';
        localStorage.setItem('auth_user', JSON.stringify(currentAuthUser));
        localStorage.setItem('auth_status', authStatus);
    }
}

// ============================================================================
// 4. ROL TANLASH (OTA / ONA VA FARZAND REJIMLARI)
// ============================================================================
let currentParentRelation = localStorage.getItem('parent_relation') || 'father';

function setParentRelation(relation) {
    currentParentRelation = relation;
    localStorage.setItem('parent_relation', relation);
    const btnFather = document.getElementById('relBtnFather');
    const btnMother = document.getElementById('relBtnMother');
    const isFather = (relation === 'father');

    if (btnFather) {
        btnFather.className = isFather 
            ? "px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/40 text-[10px] transition"
            : "px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-400 font-semibold border border-transparent text-[10px] hover:text-white transition";
    }
    if (btnMother) {
        btnMother.className = !isFather 
            ? "px-2.5 py-0.5 rounded-lg bg-pink-500/20 text-pink-400 font-bold border border-pink-500/40 text-[10px] transition"
            : "px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-400 font-semibold border border-transparent text-[10px] hover:text-white transition";
    }

    const titleEl = document.getElementById('roleBtnParent');
    if (titleEl) {
        const text = isFather 
            ? (currentLang === 'ru' ? "👨 Панель Отца" : "👨 Ota Paneli")
            : (currentLang === 'ru' ? "👩 Панель Матери" : "👩 Ona Paneli");
        const span = titleEl.querySelector('span:last-child');
        if (span) span.innerText = text;
    }
}

function switchAppRole(role) {
    // Server tasdiqlagan farzand ota-ona paneliga o'ta olmaydi. Ilgari rol
    // almashtirgich hammaga ochiq edi — farzand bitta tugma bosib ota-ona
    // panelini (radar, hisobotlar, sozlamalar) ochib olardi.
    if (role === 'parent' && realChildProfile && realChildProfile.role === 'child') {
        const msg = (currentLang === 'ru')
            ? "Эта панель только для родителей."
            : "Bu panel faqat ota-onalar uchun.";
        if (tg && tg.showAlert) tg.showAlert(msg); else alert(msg);
        role = 'child';
    }

    currentAppRole = role;
    localStorage.setItem('app_role', role);

    // Farzand uchun almashtirgichni umuman ko'rsatmaymiz.
    const roleSwitcher = document.getElementById('roleSwitcherContainer');
    if (roleSwitcher) {
        const lockedToChild = !!(realChildProfile && realChildProfile.role === 'child');
        // Ota-ona panelida ham yashirin (2026-10-22, "Tinch tong" bosh
        // ekrani): ota-onaga farzand panelini ko'rish odatda kerak emas,
        // almashtirgich esa ekranning eng ko'rinadigan joyini egallardi.
        // Farzand ko'rinishiga o'tib qolgan ota-ona uchun u ko'rinadi —
        // ortga qaytish uchun.
        roleSwitcher.classList.toggle('hidden', lockedToChild || role === 'parent');
    }

    const isParent = (role === 'parent');
    // Farzand panelida "💎 Pro" (sotuv taklifi) ko'rinmaydi.
    // headerPlanBadge — farzand qatoridagi ikkinchi "Pro" edi; bepul
    // farzand yonida "Pro" turgani chalg'itardi. Endi faqat tepadagi tugma.
    const ikkinchiPro = document.getElementById('headerPlanBadge');
    if (ikkinchiPro) ikkinchiPro.remove();
    ['headerProBtn'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !isParent);
    });
    const authBannerBtnRole = document.getElementById('authBannerBtn');
    if (authBannerBtnRole) {
        authBannerBtnRole.classList.toggle('hidden', !isParent);
    }
    const roleBtnParent = document.getElementById('roleBtnParent');
    const roleBtnChild = document.getElementById('roleBtnChild');
    const parentHeader = document.getElementById('mainParentHeader');
    const authBanner = document.getElementById('authStatusBanner');
    const parentBottomNav = document.getElementById('parentBottomNav');
    const childBottomNav = document.getElementById('childBottomNav');
    const rolePillContainer = document.getElementById('parentRolePillContainer');

    if (roleBtnParent) {
        roleBtnParent.className = isParent
            ? "flex-1 py-2 px-2 rounded-xl text-xs font-bold text-white bg-emerald-500 shadow-md transition flex items-center justify-center gap-1.5"
            : "flex-1 py-2 px-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition flex items-center justify-center gap-1.5";
    }

    if (roleBtnChild) {
        roleBtnChild.className = !isParent
            ? "flex-1 py-2 px-2 rounded-xl text-xs font-bold text-white bg-indigo-500 shadow-md transition flex items-center justify-center gap-1.5"
            : "flex-1 py-2 px-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition flex items-center justify-center gap-1.5";
    }

    if (rolePillContainer) {
        rolePillContainer.style.display = isParent ? 'flex' : 'none';
    }

    // Barcha tablarni yopish
    document.querySelectorAll('.tab-content').forEach(t => {
        t.classList.remove('active');
        t.classList.add('hidden');
    });

    if (isParent) {
        document.body.classList.remove('role-child');
        document.body.classList.add('role-parent');
        if (childBottomNav) {
            childBottomNav.style.display = 'none';
            childBottomNav.classList.add('hidden');
        }
        if (parentBottomNav) {
            parentBottomNav.style.display = 'flex';
            parentBottomNav.classList.remove('hidden');
        }
        if (parentHeader) parentHeader.classList.remove('hidden');
        if (authBanner) authBanner.classList.remove('hidden');
        setParentRelation(currentParentRelation);
        switchTab('tab-dashboard');
    } else {
        document.body.classList.remove('role-parent');
        document.body.classList.add('role-child');
        if (parentBottomNav) {
            parentBottomNav.style.display = 'none';
            parentBottomNav.classList.add('hidden');
        }
        if (childBottomNav) {
            childBottomNav.style.display = 'flex';
            childBottomNav.classList.remove('hidden');
        }
        if (parentHeader) parentHeader.classList.add('hidden');
        if (authBanner) authBanner.classList.add('hidden');
        switchChildTab('child-tab-home');
    }
}

function switchChildTab(tabId) {
    // MUHIM: bu ro'yxatda 'child-tab-settings' yo'q edi, ya'ni u hech qachon
    // yashirilmasdi va boshqa har qanday bo'lim ostida ochiq turaverardi —
    // "Mening sozlamalarim hamma panel ostida ko'rinmoqda" nuqsonining
    // ikkinchi sababi shu edi (birinchisi — HTML'da ikki marta yozilgani).
    // Yangi bo'lim qo'shilsa, uni ham shu yerga qo'shish shart.
    const childTabs = [
        'child-tab-home', 'child-tab-ai', 'child-tab-rewards', 'child-tab-school',
        'child-tab-explore', 'child-tab-settings', 'child-tab-extras', 'child-tab-games'
    ];
    childTabs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.remove('active');
            el.classList.add('hidden');
        }
        const navBtn = document.getElementById(`nav-${id}`);
        if (navBtn) navBtn.classList.remove('active');
    });

    const activeEl = document.getElementById(tabId);
    if (activeEl) {
        activeEl.classList.remove('hidden');
        activeEl.classList.add('active');
    }

    if (tabId === 'child-tab-ai') renderAiQuota();
    if (tabId === 'child-tab-extras') mountChildExtras();
    if (tabId === 'child-tab-games') mountGamesInto('childGamesHost');

    const activeNav = document.getElementById(`nav-${tabId}`);
    if (activeNav) activeNav.classList.add('active');
    // Pastki panel: Asosiy · O'qish · O'yinlar. Yutuqlar va Qo'shimcha
    // "O'yinlar" ichidan, e-Maktab "O'qish" ichidan ochiladi.
    const guruh = { 'child-tab-rewards': 'child-tab-games', 'child-tab-extras': 'child-tab-games', 'child-tab-school': 'child-tab-ai' }[tabId];
    if (guruh) {
        const g = document.getElementById(`nav-${guruh}`);
        if (g) g.classList.add('active');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 📍 FARZAND TEZKOR XABARLARI
//
// Bu funksiya JIMGINA ishlamay qolgan edi va bola buni bilmasdi.
//
// Ikki sabab bor edi, ikkalasi ham xavfli:
//
//  1. So'rov tanasi `childrenDatabase[currentChildKey].name` dan ism
//     olardi. Farzand panelida bu ro'yxat bo'sh (u ota-onaga tegishli),
//     shuning uchun `child` — undefined, va `child.name` TypeError
//     tashlardi. Xato esa funksiyani o'rab turgan bo'sh `catch (e) {}`
//     ichida yo'q bo'lib ketardi — ya'ni fetch UMUMAN yuborilmasdi.
//     Ism baribir kerak emas edi: server uni bazadagi juftlikdan oladi
//     va mijoz yuborganini ataylab e'tiborsiz qoldiradi.
//
//  2. "✅ yuborildi" xabari so'rov natijasini KUTMASDAN ko'rsatilardi.
//     Ya'ni internet bo'lmasa ham, server xato qaytarsa ham, ota-ona
//     botni ochmagan bo'lsa ham — bola "yetib bordi" deb o'ylardi.
//
// SOS — shoshilinch yordam tugmasi. Unda "yuborildi" degan yolg'on
// xabardan ko'ra, "yuborilmadi, qo'ng'iroq qil" degan rost xabar ancha
// xavfsiz. Shuning uchun endi javob kutiladi va natija borligicha
// aytiladi: yetkazildimi, yoki yo'q.
async function sendChildQuickStatus(statusType) {
    const isRu = (currentLang === 'ru');
    let statusTextUz = "Maktabga yetib keldi";
    let statusTextRu = "Прибыл в школу";

    if (statusType === 'uy') {
        statusTextUz = "Uyga eson-omon yetib keldi";
        statusTextRu = "Благополучно вернулся домой";
    } else if (statusType === 'olib_keting') {
        statusTextUz = "Darslari tugadi, olib ketishni so'ramoqda";
        statusTextRu = "Уроки закончились, просит забрать";
    } else if (statusType === 'sos') {
        statusTextUz = "🚨 SHOSHILINCH SOS XABAR: Farzandingiz yordam so'ramoqda!";
        statusTextRu = "🚨 СРОЧНОЕ SOS СООБЩЕНИЕ: Ребёнок просит о помощи!";
    }

    const matn = isRu ? statusTextRu : statusTextUz;
    const isSos = (statusType === 'sos');
    const koRsat = (m) => { if (tg && tg.showAlert) tg.showAlert(m); else alert(m); };

    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'child_status_alert',
                statusType: statusType,
                statusText: matn,
                sos: isSos,
                timestamp: new Date().toISOString()
            })
        });
        d = await resp.json();
    } catch (e) {
        d = null;
    }

    if (!d || !d.ok) {
        koRsat(isRu
            ? (isSos
                ? "❌ SOS НЕ отправлен — нет связи. Позвони родителям прямо сейчас!"
                : "❌ Сообщение не отправлено — нет связи. Попробуй ещё раз.")
            : (isSos
                ? "❌ SOS YUBORILMADI — aloqa yo'q. Hoziroq ota-onangga QO'NG'IROQ QIL!"
                : "❌ Xabar yuborilmadi — aloqa yo'q. Qayta urinib ko'r."));
        return;
    }

    if (d.delivered === false) {
        // So'rov serverga yetdi, lekin Telegram'da ota-onaga yuborilmadi —
        // odatda ota-ona botni hali ochmagan bo'ladi.
        koRsat(isRu
            ? (isSos
                ? "⚠️ SOS сохранён, но родителям в Telegram не дошло (они ещё не открывали бота). Позвони им!"
                : "⚠️ Сохранено, но в Telegram не дошло — родители ещё не открывали бота.")
            : (isSos
                ? "⚠️ SOS saqlandi, lekin ota-onangning Telegramiga YETIB BORMADI (ular botni hali ochmagan). Qo'ng'iroq qil!"
                : "⚠️ Saqlandi, lekin Telegramga yetib bormadi — ota-onang botni hali ochmagan."));
        return;
    }

    koRsat(isRu
        ? `✅ Оповещение «${statusTextRu}» доставлено родителям в Telegram.`
        : `✅ «${statusTextUz}» xabari ota-onangning Telegramiga yetib bordi.`);
}

// 🧠 FARZAND AI CHAT (MULTI-TURN UZLUKSIZ SUHBAT)
function clearChildChatHistory() {
    const thread = document.getElementById('childAiChatThread');
    if (!thread) return;
    const isRu = (currentLang === 'ru');
    thread.innerHTML = `
        <div class="flex items-start gap-2.5">
            <div class="w-7 h-7 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-sm flex-shrink-0">🐺</div>
            <div class="p-3 rounded-2xl rounded-tl-sm bg-indigo-950/50 border border-indigo-500/30 text-slate-200 leading-relaxed shadow-sm">
                ${isRu ? "🐺 Чат очищен! Задай любой вопрос из школьной программы 1-11 классов." : "🐺 Suhbat tozalandi! 1-11 sinf darsliklaridan istalgan savolingni yoz."}
            </div>
        </div>
    `;
}

function askChildAiPreset(type) {
    const isRu = (currentLang === 'ru');
    const input = document.getElementById('childAiInput');
    if (!input) return;

    if (type === 'matem') {
        input.value = isRu ? "Как сложить разные дроби?" : "Oddiy kasrlarni qo'shish qoidasini tushuntir";
    } else if (type === 'english') {
        input.value = isRu ? "Объясни время Present Simple с примерами" : "Present Simple zamonini misollar bilan tushuntir";
    } else if (type === 'physics') {
        input.value = isRu ? "Что гласит закон Ома?" : "Om qonuni formulasi va qoidasi qanday?";
    } else if (type === 'science') {
        input.value = isRu ? "Расскажи про периодическую таблицу Менделеева" : "Mendeleyev davriy jadvali nima?";
    }
    handleChildAiSend();
}

function appendChildUserMessage(text) {
    const thread = document.getElementById('childAiChatThread');
    if (!thread) return;
    const msg = document.createElement('div');
    msg.className = "flex justify-end";
    msg.innerHTML = `
        <div class="bg-indigo-600 text-white font-medium rounded-2xl rounded-tr-sm p-3 max-w-[85%] text-xs shadow-md">
            ${escapeHtml(text)}
        </div>
    `;
    thread.appendChild(msg);
    thread.scrollTop = thread.scrollHeight;
}

function appendChildAiMessage(htmlContent, hisobot) {
    const thread = document.getElementById('childAiChatThread');
    if (!thread) return;
    const msg = document.createElement('div');
    msg.className = "flex items-start gap-2.5 max-w-[95%]";
    msg.innerHTML = `
        <div class="w-7 h-7 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-sm flex-shrink-0">🐺</div>
        <div class="p-3 rounded-2xl rounded-tl-sm bg-indigo-950/50 border border-indigo-500/30 text-slate-200 leading-relaxed shadow-sm">
            ${htmlContent}
        </div>
    `;
    if (hisobot) aiShikoyatQosh(msg.lastElementChild, hisobot);
    thread.appendChild(msg);
    // Haqiqiy AI javobi "yozilayotgandek" ochiladi (imkoniyatlar.js).
    if (hisobot && typeof qalqonYozibChiq === 'function') qalqonYozibChiq(msg.lastElementChild, thread);
    thread.scrollTop = thread.scrollHeight;
    return msg;
}

// ============================================================================
// AI JAVOBIGA SHIKOYAT (Google Play talabi: "AI yaratgan kontentli ilovalarda
// foydalanuvchi nomaqbul javob haqida ilovadan chiqmasdan xabar bera olishi
// SHART"). Shikoyat adminga Telegramda keladi (server: ai_report).
// ============================================================================
function aiShikoyatQosh(pufak, hisobot) {
    const tugma = document.createElement('button');
    tugma.type = 'button';
    tugma.className = 'ai-shikoyat block mt-2 text-[10px] font-bold text-slate-400 hover:text-rose-300';
    tugma.textContent = "⚑ Javobda xato yoki nomaqbul gap bormi?";
    tugma.addEventListener('click', () => {
        const savol = "Bu javob haqida xabar beramizmi?\n\nJavob va savolingiz Qalqon jamoasiga yuboriladi — biz uni tekshirib, AI'ni tuzatamiz.";
        const yubor = async (ha) => {
            if (!ha) return;
            tugma.disabled = true;
            tugma.textContent = '⏳ Yuborilmoqda...';
            let ok = false;
            try {
                const r = await fetch(QALQON_BOT_FN, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'ai_report', savol: String(hisobot.savol || '').slice(0, 1000), javob: String(hisobot.javob || '').slice(0, 3000) })
                });
                ok = !!(await r.json()).ok;
            } catch (e) {}
            tugma.textContent = ok ? '✅ Rahmat, xabaringiz yuborildi' : '❌ Yuborilmadi, keyinroq urinib ko\'ring';
            if (!ok) tugma.disabled = false;
        };
        if (tg && tg.showConfirm) tg.showConfirm(savol, yubor); else yubor(confirm(savol));
    });
    pufak.appendChild(tugma);
}

let uploadedChildImageBase64 = null;

/**
 * Rasmni yuborishdan oldin kichraytiradi.
 *
 * Nega: AI xarajatining eng katta qismi rasmlarda. Zamonaviy telefon 4000
 * piksel kenglikda surat oladi, mashq daftarining matnini o'qish uchun esa
 * 1280 piksel yetib ortadi. Kichraytirilmagan rasm bir necha barobar ko'p
 * token yeydi va sekin yuklanadi — foyda esa nolga teng.
 */
function shrinkImage(file, maxSide, sifat) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let { width: w, height: h } = img;
                const k = Math.min(1, maxSide / Math.max(w, h));
                w = Math.round(w * k);
                h = Math.round(h * k);
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                c.getContext('2d').drawImage(img, 0, 0, w, h);
                try {
                    resolve(c.toDataURL('image/jpeg', sifat));
                } catch (err) {
                    // Kanvas ishlamasa, asl rasmni yuboramiz — foydalanuvchi
                    // uchun xatodan ko'ra sekin yuklanish yaxshiroq.
                    resolve(e.target.result);
                }
            };
            img.onerror = () => resolve(e.target.result);
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

async function handleChildImageSelected(event) {
    const file = event.target.files[0];
    if (!file) return;
    uploadedChildImageBase64 = await shrinkImage(file, 1280, 0.82);
    handleChildAiSend();
}


// AI do'st endi o'z serverimizda (ota-ona-bot: ai_tutor_chat). Ilgari u
// Render'dagi alohida xizmatga borardi, u esa initData'ni boshqa bot tokeni
// bilan tekshirgani uchun HAR BIR so'rovni "initData yaroqsiz" deb rad etardi.
/**
 * Har AI javobidan keyin qolgan savollar soni. Ilgari bu faqat tepadagi
 * kichik chiziqda, 2,5 soniyadan keyin alohida so'rov bilan yangilanardi —
 * bola chegaraga kutilmaganda urilardi. Endi server javobining o'zidagi son
 * darhol chat ichida ham, tepadagi chiziqda ham ko'rinadi.
 */
function aiRemainingNote(data) {
    if (!data || typeof data.remaining !== 'number' || typeof data.dailyLimit !== 'number') return '';
    const isRu = (currentLang === 'ru');
    const low = data.remaining <= 5;
    const txt = isRu
        ? `💬 Сегодня осталось вопросов: ${data.remaining} из ${data.dailyLimit}`
        : `💬 Bugun yana ${data.remaining} ta savol qoldi (${data.dailyLimit} tadan)`;
    const bar = document.getElementById('aiQuotaText');
    if (bar) {
        bar.textContent = isRu ? `${data.remaining} / ${data.dailyLimit} осталось` : `${data.remaining} / ${data.dailyLimit} qoldi`;
        bar.className = 'font-bold ' + (data.remaining <= 3 ? 'text-amber-300' : 'text-emerald-300');
    }
    return `<div style="margin-top:6px;font-size:10px;opacity:.8;color:${low ? '#fcd34d' : '#94a3b8'}">${txt}</div>`;
}

async function callRealTextBackendForChild(message) {
    const child = childrenDatabase[currentChildKey];
    const isRu = (currentLang === 'ru');
    // Javob yoki xato kelgach olib tashlanadi — ilgari har savoldan keyin
    // chatda bittadan "O'ylayapman…" qolib ketardi.
    const kutish = appendChildAiMessage(isRu ? '⏳ Думаю…' : '⏳ O\'ylayapman…');
    const kutishniOlib = () => { if (kutish) kutish.remove(); };
    try {
        const childRealName = realChildProfile?.childName || realChildProfile?.fullName
            || (typeof tg !== 'undefined' && tg?.initDataUnsafe?.user?.first_name) || '';
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'ai_tutor_chat',
                lang: currentLang,
                message: message,
                grade: realChildProfile?.grade || child?.grade || 5,
                subject: getTutorSubject(),
                childName: childRealName
            })
        });
        const data = await resp.json();
        kutishniOlib();
        if (data.ok && data.answer) {
            appendChildAiMessage(safeAiHtml(data.answer) + aiRemainingNote(data), { savol: message || '', javob: data.answer });
        } else {
            appendChildAiMessage(safeAiHtml(data.error ||
                (isRu ? 'Ошибка. Попробуйте ещё раз.' : 'Xatolik. Qayta urinib ko\'ring.')) + aiRemainingNote(data));
        }
    } catch (e) {
        console.error('Child text backend error:', e);
        kutishniOlib();
        appendChildAiMessage(isRu ? '⚠️ Сервер временно недоступен.' : '⚠️ Server vaqtincha javob bermayapti.');
    }
}

async function callRealVisionBackendForChild(query, imageBase64) {
    const child = childrenDatabase[currentChildKey];
    const isRu = (currentLang === 'ru');
    appendChildAiMessage(isRu
        ? '\ud83e\udd14 Анализирую фото задания, подождите (может занять до минуты)...'
        : '\ud83e\udd14 Mashq rasmini tahlil qilyapman, kuting (bir daqiqagacha vaqt olishi mumkin)...');
    try {
        const childRealName = realChildProfile?.childName || realChildProfile?.fullName
            || (typeof tg !== 'undefined' && tg?.initDataUnsafe?.user?.first_name) || '';
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'ai_tutor_chat',
                lang: currentLang,
                message: query || '',
                image: imageBase64,
                grade: realChildProfile?.grade || child?.grade || 5,
                subject: getTutorSubject(),
                childName: childRealName
            })
        });
        const data = await resp.json();
        if (data.ok && data.answer) {
            appendChildAiMessage(safeAiHtml(data.answer) + aiRemainingNote(data), { savol: query || '', javob: data.answer });
        } else {
            appendChildAiMessage(safeAiHtml(data.error ||
                (isRu ? 'Ошибка анализа. Попробуйте ещё раз.' : 'Tahlilda xatolik yuz berdi. Qayta urinib ko\'ring.')) + aiRemainingNote(data));
        }
    } catch (e) {
        console.error('Child vision backend error:', e);
        appendChildAiMessage(isRu ? '\u26a0\ufe0f Сервер временно недоступен.' : '\u26a0\ufe0f Server vaqtincha javob bermayapti.');
    }
}

function handleChildAiSend() {
    const input = document.getElementById('childAiInput');
    const text = input ? input.value.trim() : "";
    const isRu = (currentLang === 'ru');
    if (!text && !uploadedChildImageBase64) return;
    if (input) input.value = "";

    if (uploadedChildImageBase64) {
        appendChildUserMessage(text || (isRu ? '[\u0424\u043e\u0442\u043e \u0437\u0430\u0434\u0430\u043d\u0438\u044f]' : '[Mashq rasmi]'));
        const imgToSend = uploadedChildImageBase64;
        uploadedChildImageBase64 = null;
        callRealVisionBackendForChild(text, imgToSend);
        return;
    }


    appendChildUserMessage(text);
    callRealTextBackendForChild(text);
    return;

    const thread = document.getElementById('childAiChatThread');
    const loadingId = 'child-ai-loading-' + Date.now();
    if (thread) {
        const loadDiv = document.createElement('div');
        loadDiv.id = loadingId;
        loadDiv.className = "flex items-center gap-2 text-[11px] text-indigo-300 italic pl-9";
        loadDiv.innerHTML = isRu ? "⏳ Ищу в базе 1-11 классов ДТС (80 KB)..." : "⏳ 1-11 sinf DTS darsliklar bazasidan qidiryapman (80 KB)...";
        thread.appendChild(loadDiv);
        thread.scrollTop = thread.scrollHeight;
    }

    const lower = text.toLowerCase();
    const isGreeting = lower.includes('salom') || lower.includes('assalom') || lower.includes('privet') || lower.includes('hello') || lower.includes('qalaysan') || lower.includes('qalesan') || lower.includes('yaxshimisiz');

    setTimeout(() => {
        const loadEl = document.getElementById(loadingId);
        if (loadEl) loadEl.remove();

        let answer = "";
        const ragMatch = searchDtsKnowledge(text, null);

        if (isGreeting) {
            answer = isRu
                ? "🐺 Привет, дорогой друг! 🌟 Как твои дела? Какой школьный предмет (математика, языки, физика) разберём сегодня? Задай любой вопрос из учебника!"
                : "🐺 Assalomu alaykum, aziz do'stim! 🌟 Kayfiyating qanday? Bugun qaysi fan (matematika, ingliz tili, fizika, kimyo) bo'yicha birga shug'ullanamiz? Darslikdagi istalgan qiyin mavzuingni so'ra, birga yechamiz!";
        } else if (ragMatch) {
            answer = `📚 <b>${ragMatch.grade}-sinf ${ragMatch.subject} (DTS Standarti, ${ragMatch.page}-bet)</b><br>`
                   + `📖 <b>Mavzu:</b> ${ragMatch.chapter}<br><br>`
                   + `💡 <b>Rasmiy qoida:</b><br>${ragMatch.rule}<br><br>`
                   + (ragMatch.formula ? `📐 <b>Formula:</b> <code>${ragMatch.formula}</code><br><br>` : '')
                   + `<div class="pt-2"><button onclick="openDtsPageViewer(${ragMatch.grade}, '${ragMatch.subject}', '${ragMatch.chapter}', ${ragMatch.page}, '${ragMatch.rule.replace(/'/g, "\'")}', '${ragMatch.formula || ''}', '')" class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] transition flex items-center gap-1 shadow-md">📖 Darslikning ${ragMatch.page}-betini ochish (80 KB) ↗</button></div>`;
        } else if (lower.includes('matem') || lower.includes('+') || lower.includes('-') || lower.includes('*') || lower.includes('/') || lower.includes('kasr')) {
            answer = isRu
                ? `📐 Отличный математический вопрос! По задаче «${text}»: давай решим шаг за шагом. Сначала определим формулу, а затем вычислим результат. Ты отлично справляешься! 🚀`
                : `📐 Ajoyib matematik savol! «${text}» masalasini kel, birga bosqichma-bosqich yechamiz: avval qoidani eslaymiz, so'ng amallarni ketma-ket bajaramiz. Senda hammasi oson o'xshaydi! 🚀`;
        } else {
            answer = isRu
                ? `💡 Отличный вопрос по теме «${text}»! Главное понять суть и применить на практике. Если нужно подробнее разобрать примеры, просто напиши! 🐺✨`
                : `💡 «${text}» bo'yicha ajoyib savol! Asosiysi qoidani to'g'ri tushunib, amalda qo'llashdir. Agar qaysi qismi tushunarsiz bo'lsa, bemalol so'ra! 🐺✨`;
        }
        appendChildAiMessage(answer);
    }, 500);
}

// ⏱️ POMODORO TAYMERI
function updatePomodoroDisplay() {
    const display = document.getElementById('pomodoroTimerDisplay');
    const mins = Math.floor(pomodoroSeconds / 60);
    const secs = pomodoroSeconds % 60;
    if (display) {
        display.innerText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
}

// Fokus seansi SERVERDA ochiladi va u yerda vaqt hisoblanadi. Brauzerdagi
// taymer — faqat ko'rsatkich: uni to'xtatib qo'yish yoki soatni o'zgartirish
// bilan vaqt yutib bo'lmaydi.
let activeFocusSessionId = null;

function togglePomodoroTimer() {
    const btn = document.getElementById('pomodoroBtn');
    const label = document.getElementById('pomodoroStatusLabel');
    const isRu = (currentLang === 'ru');

    if (isPomodoroRunning) {
        clearInterval(pomodoroInterval);
        isPomodoroRunning = false;
        if (btn) btn.innerText = isRu ? "▶️ Продолжить" : "▶️ Davom etish";
        if (label) label.innerText = isRu ? "Таймер приостановлен" : "Taymer to'xtatildi";
    } else {
        isPomodoroRunning = true;
        if (btn) btn.innerText = isRu ? "⏸️ Пауза" : "⏸️ To'xtatish";
        if (label) label.innerText = isRu ? "📚 Идёт урок! Фокусируйся на заданиях." : "📚 Dars vaqti! Diqqatni misollarga qarat.";

        // Seansni serverda ochamiz (faqat bola uchun).
        if (!activeFocusSessionId && currentAppRole === 'child') {
            fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'focus_start', plannedMinutes: Math.round(pomodoroSeconds / 60) || 25 })
            }).then(r => r.json()).then(d => {
                if (d.ok && d.session) activeFocusSessionId = d.session.id;
            }).catch(e => console.error('focus_start error:', e));
        }

        pomodoroInterval = setInterval(() => {
            if (pomodoroSeconds > 0) {
                pomodoroSeconds--;
                updatePomodoroDisplay();
            } else {
                clearInterval(pomodoroInterval);
                isPomodoroRunning = false;
                finishFocusSession();
            }
        }, 1000);
    }
}

/** Taymer tugadi. Ball darhol berilmaydi: avval 3 ta tekshiruv savoli. */
async function finishFocusSession() {
    const isRu = (currentLang === 'ru');
    if (!activeFocusSessionId) {
        alert(isRu ? "🎉 25 минут завершены! 5 минут отдыха для глаз 👀" : "🎉 25 daqiqa tugadi! Ko'zlarga 5 daqiqa dam beramiz 👀");
        resetPomodoroTimer();
        return;
    }
    const sessionId = activeFocusSessionId;
    activeFocusSessionId = null;

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'focus_complete', sessionId })
        });
        const data = await resp.json();

        if (data.ok && data.check) {
            resetPomodoroTimer();
            const ready = () => runFocusCheck(sessionId).then(() => renderTimeBank());
            const msg = `⏱ Seans tugadi!\n\nBall olish uchun ${data.check.total} ta savol — har biriga ${data.check.seconds} soniya. Ilovadan chiqma.\n\nTayyormisan?`;
            if (tg && tg.showAlert) tg.showAlert(msg, ready);
            else { alert(msg); ready(); }
            return;
        } else if (data.tooEarly) {
            alert(`⏳ Seans hali tugamadi — yana ${data.remainingMinutes} daqiqa.`);
        } else {
            alert(isRu ? "🎉 25 минут завершены!" : "🎉 25 daqiqa tugadi! Ko'zlarga 5 daqiqa dam beramiz 👀");
        }
        renderTimeBank();
    } catch (e) {
        console.error('focus_complete error:', e);
        alert(isRu ? "🎉 25 минут завершены!" : "🎉 25 daqiqa tugadi!");
    }
    resetPomodoroTimer();
}

/**
 * Hisobni o'chirish. Google Play talabi: hisobi bor ilova foydalanuvchiga
 * hisobini va ma'lumotini o'chirish yo'lini berishi shart.
 *
 * Tasdiqlash uchun so'z yozdiriladi — bitta tasodifiy bosish bilan butun
 * oila tarixini yo'qotib qo'ymaslik uchun.
 */
/**
 * Xavfli amal (hisobni o'chirish, parol). Brauzer yoki Android ilovada server
 * avval ota-onaning Telegram'iga 6 xonali kod yuboradi ({kodKerak: true}) —
 * shu kodni so'rab, so'rovni u bilan qaytaramiz. Telegram ichida kod
 * so'ralmaydi va javob darhol keladi.
 */
async function tasdiqBilanYubor(body) {
    const yubor = async (b) => (await fetch(QALQON_BOT_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(b)
    })).json();
    let data = await yubor(body);
    for (let i = 0; data && data.kodKerak && i < 3; i++) {
        const kod = prompt((data.error || "Telegram'ga tasdiq kodi yuborildi.") +
            "\n\nTelegram'dagi Qalqon botidan kelgan 6 xonali kodni kiriting:");
        if (!kod || !kod.trim()) return { ok: false, bekor: true };
        data = await yubor({ ...body, tasdiqKodi: kod.trim() });
    }
    return data;
}

async function handleDeleteAccount() {
    const input = document.getElementById('deleteConfirmInput');
    const btn = document.getElementById('deleteAccountBtn');
    const typed = (input?.value || '').trim().toUpperCase();

    if (typed !== "O'CHIRISH" && typed !== "OCHIRISH") {
        alert("Tasdiqlash uchun katta harflar bilan O'CHIRISH deb yozing.");
        input?.focus();
        return;
    }
    if (!confirm("Oxirgi tasdiq: hisob va barcha ma'lumotlar butunlay o'chiriladi. Davom etaylikmi?")) {
        return;
    }

    if (btn) { btn.disabled = true; btn.innerText = '⏳ O\'chirilmoqda...'; }
    try {
        const data = await tasdiqBilanYubor({ type: 'delete_account', confirm: true });

        if (data.bekor) return;
        if (data.ok) {
            try { localStorage.clear(); } catch (e) {}
            alert(data.leftFamily
                ? "✅ Hisobingiz o'chirildi. Siz oila panelidan chiqdingiz — oila va farzandlar ma'lumoti oilani ochgan ota-onada qoldi."
                : "✅ Hisobingiz va barcha ma'lumotlaringiz o'chirildi.\n\n" +
                  (data.childrenNotified ? `${data.childrenNotified} ta farzandga xabar berildi.` : ''));
            window.location.reload();
        } else {
            console.error('delete_account:', data);
            alert("O'chirishda xatolik: " + (data.error || "qayta urinib ko'ring") +
                  (data.failedTables?.length ? "\n\nQisman o'chirildi — administratorga murojaat qiling." : ''));
        }
    } catch (e) {
        console.error('delete_account error:', e);
        alert("Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = "🗑 Hisobni butunlay o'chirish"; }
    }
}

// ============================================================================
// VAQT BANKI — ota-ona tomoni (kursni belgilash)
// ============================================================================
/**
 * Panel ochilganda farzandlar ro'yxati serverdan kelguncha bir necha soniya
 * o'tadi va shu vaqt ichida currentChildKey hali demo qiymatda ("CH-101")
 * turadi. Ota-ona aynan shu paytda kursni saqlasa, u mavjud bo'lmagan
 * farzandga yozilib, hech qachon qo'llanmasdi.
 */
async function resolveRealChildKey() {
    const isReal = k => typeof k === 'string' && (k.startsWith('tg_') || k.startsWith('android_'));
    if (isReal(currentChildKey)) return currentChildKey;
    await syncChildrenFromServer();
    return isReal(currentChildKey) ? currentChildKey : null;
}

async function openTimeBankRules() {
    openSubpage('modal-time-bank');
    renderParentGifts();
    const childKey = await resolveRealChildKey();
    if (!childKey) {
        // Sovg'alar ro'yxati butun oila uchun — farzand bo'lmasa ham ochiq qoladi.
        return;
    }
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'time_bank_status', childId: childKey })
        });
        const d = await resp.json();
        if (!d.ok) return;

        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        const r = d.rules || {};
        set('tbFocus', r.minutes_per_focus ?? 10);
        set('tbSchool', r.minutes_per_school_ontime ?? 20);
        set('tbHomework', r.minutes_per_homework ?? 15);
        set('tbCap', r.daily_cap_minutes ?? 60);
        const en = document.getElementById('tbEnabled');
        if (en) en.checked = r.enabled !== false;

        const box = document.getElementById('tbCurrentBalance');
        const val = document.getElementById('tbBalanceValue');
        if (box && val) {
            val.innerText = d.balance + ' ball';
            box.classList.remove('hidden');
        }
    } catch (e) {
        console.error('time_bank_status error:', e);
    }
}

async function saveTimeBankRules() {
    const btn = document.getElementById('tbSaveBtn');
    const num = (id, def) => {
        const v = parseInt(document.getElementById(id)?.value, 10);
        return Number.isFinite(v) && v >= 0 ? v : def;
    };
    const childKey = await resolveRealChildKey();
    if (!childKey) {
        alert("Avval farzand qo'shing — kurs har bir farzandga alohida saqlanadi.");
        return;
    }
    if (btn) { btn.disabled = true; btn.innerText = '⏳ Saqlanmoqda...'; }
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'time_bank_rules_save',
                childId: childKey,
                enabled: document.getElementById('tbEnabled')?.checked !== false,
                minutesPerFocus: num('tbFocus', 10),
                minutesPerSchoolOntime: num('tbSchool', 20),
                minutesPerHomework: num('tbHomework', 15),
                dailyCapMinutes: num('tbCap', 60)
            })
        });
        const d = await resp.json();
        if (d.ok) {
            alert("✅ Kurs saqlandi. Farzandingiz shu kurs bo'yicha ball ishlab topadi.");
            closeSubpage();
        } else {
            alert('Xatolik: ' + (d.error || "qayta urinib ko'ring"));
        }
    } catch (e) {
        console.error('time_bank_rules_save error:', e);
        alert("Server javob bermayapti. Keyinroq urinib ko'ring.");
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = '💾 Kursni Saqlash'; }
    }
}

let timeBankInfo = null;

/** Vaqt banki kartasini serverdagi haqiqiy balans bilan yangilaydi. */
async function renderTimeBank() {
    const card = document.getElementById('timeBankCard');
    if (!card || currentAppRole !== 'child') return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'time_bank_status' })
        });
        const d = await resp.json();
        if (!d.ok) return;

        card.classList.remove('hidden');
        timeBankInfo = d;
        const set = (id, text) => { const el = document.getElementById(id); if (el) el.innerText = text; };
        set('timeBankBalance', d.balance + ' ball');
        set('timeBankToday', `Bugun: ${d.earnedToday} / ${d.dailyCap} ball`);

        const list = document.getElementById('timeBankHistory');
        if (list) {
            const labels = {
                focus: '🎯 Fokus',
                school_ontime: '🏫 O\'z vaqtida',
                homework: '📚 Uy vazifasi',
                parent_bonus: '🎁 Ota-ona bonusi',
                spend: '📱 Sarflandi',
                gift: '🎁 Sovg\'a',
                shop: '🛍 Do\'kon',
                pro_exchange: '⭐️ Pro'
            };
            list.innerHTML = (d.history || []).slice(0, 4).map(h =>
                `<div class="flex items-center justify-between text-[10px]">
                    <span class="text-slate-400">${labels[h.reason] || h.reason}</span>
                    <span class="font-bold ${h.minutes > 0 ? 'text-emerald-400' : 'text-rose-400'}">${h.minutes > 0 ? '+' : ''}${h.minutes} ball</span>
                </div>`
            ).join('') || '<div class="text-[10px] text-slate-500">Hali yozuv yo\'q — fokus seansini boshla!</div>';
        }

        renderCompanion(d.companion);
        loadShop().catch(() => {});
    } catch (e) {
        console.error('time_bank_status error:', e);
    }
}

// ============================================================================
// BOLA PANELI: kunlik xabar, liga, fokus jangi
// ============================================================================

/** "Bugun men..." — bola ota-onasiga o'zi xabar yuboradi. */
async function sendDailyNote(mood) {
    const note = prompt("Qisqa gap qo'shasanmi? (ixtiyoriy, bo'sh qoldirsang ham bo'ladi)") || '';
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'child_daily_note', mood, note })
        });
        const d = await resp.json();
        alert(d.ok
            ? "✅ Xabaring ota-onangga yuborildi!"
            : (d.error || "Yuborilmadi. Keyinroq urinib ko'r."));
    } catch (e) {
        console.error('child_daily_note error:', e);
        alert("Server javob bermayapti.");
    }
}

/**
 * Qalqon Ligasi. Server faqat O'RINni qaytaradi — boshqa bolalarning ismi
 * yoki username'i emas. Voyaga yetmaganlarning ro'yxatini bir-biriga
 * ko'rsatish maxfiylik jihatidan yo'l qo'yib bo'lmaydigan narsa.
 */
let leagueState = null;
async function renderLeague() {
    const card = document.getElementById('leagueCard');
    if (!card || currentAppRole !== 'child') return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'league_status' })
        });
        const d = await resp.json();
        if (!d.ok) return;
        leagueState = d;
        card.classList.remove('hidden');

        const set = (id, t) => { const el = document.getElementById(id); if (el) el.innerText = t; };
        set('leagueRank', d.rank ? d.rank + '-o\'rin' : '—');
        set('leagueTotal', d.total ? d.total + ' bola orasida' : 'hali ishtirokchi yo\'q');
        set('leagueSub', 'Bu hafta: ' + d.myMinutes + ' daqiqa');

        const bar = document.getElementById('leagueBar');
        if (bar) {
            const pct = d.topMinutes > 0 ? Math.round((d.myMinutes / d.topMinutes) * 100) : 0;
            bar.style.width = Math.max(3, Math.min(100, pct)) + '%';
        }
        // Ligada deyarli hech kim bo'lmasa "sen birinchisan" degan maqtov
        // bo'sh yangraydi. O'sha payt bolani do'stini chaqirishga undaymiz —
        // liga faqat shunda haqiqiy musobaqaga aylanadi.
        set('leagueHint', !d.rank
            ? "Fokus seansini boshla — va reytingga qo'shil!"
            : d.total < 3
                ? "Ligada hali kam odam. Do'stingni chaqir — birga qiziqroq! 🤝"
                : d.rank === 1
                    ? "🥇 Sen birinchisan! Ushlab tur."
                    : `Keyingi o'ringa chiqish uchun yana ${d.toNext} daqiqa kerak.`);
    } catch (e) {
        console.error('league_status error:', e);
    }
}

/**
 * Natija kartochkasini chizadi (Telegram Story formati — 1080x1920).
 *
 * Rasm mijozda chiziladi: shareToStory tayyor HTTPS havolani talab qiladi,
 * data: URI ham, canvas ham qabul qilinmaydi. Shuning uchun chizilgan rasm
 * serverga yuborilib, ommaviy havolasi olinadi.
 */
function drawStoryCard(league, companion) {
    const W = 1080, H = 1920;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');

    // Fon — ilovaning o'z rangi
    const bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#1e1b4b');
    bg.addColorStop(1, '#0f172a');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);

    // Yumshoq yorug'lik
    const glow = x.createRadialGradient(W / 2, 620, 40, W / 2, 620, 620);
    glow.addColorStop(0, 'rgba(139,92,246,0.35)');
    glow.addColorStop(1, 'rgba(139,92,246,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, W, 1300);

    x.textAlign = 'center';

    // Sarlavha
    x.fillStyle = '#67e8f9';
    x.font = 'bold 44px system-ui, sans-serif';
    x.fillText('QALQON AI', W / 2, 220);

    // Bo'ri
    x.font = '210px system-ui, sans-serif';
    x.fillText(companion && !companion.asleep ? (companion.emoji || '🐺') : '🐺', W / 2, 520);

    x.fillStyle = '#ffffff';
    x.font = 'bold 66px system-ui, sans-serif';
    x.fillText(companion?.name || 'Qalqon', W / 2, 630);

    x.fillStyle = '#a5b4fc';
    x.font = '40px system-ui, sans-serif';
    x.fillText(`${companion?.level || 1}-daraja · ${companion?.title || ''}`, W / 2, 700);

    // Asosiy natija.
    //
    // Agar ligada bola deyarli yolg'iz bo'lsa, "1 bola orasida 1-o'rin" deb
    // yozish maqtanish emas, kulgili bo'lardi — do'sti buni ko'rsa ilovaga
    // qiziqmaydi. Shuning uchun kam odam bo'lganda o'rin emas, bolaning
    // haqiqiy mehnati — fokus daqiqalari asosiy son bo'ladi.
    const hasLeague = league.total >= 3 && league.rank;
    const cardY = 800, cardH = 420;
    x.fillStyle = 'rgba(15,23,42,0.75)';
    if (x.roundRect) { x.beginPath(); x.roundRect(90, cardY, W - 180, cardH, 48); x.fill(); }
    else x.fillRect(90, cardY, W - 180, cardH);

    x.fillStyle = '#c4b5fd';
    x.font = 'bold 38px system-ui, sans-serif';
    x.fillText('BU HAFTA', W / 2, cardY + 90);

    x.fillStyle = '#a78bfa';
    x.font = 'bold 190px system-ui, sans-serif';
    x.fillText(String(hasLeague ? league.rank : (league.myMinutes || 0)), W / 2, cardY + 265);

    x.fillStyle = '#e2e8f0';
    x.font = 'bold 46px system-ui, sans-serif';
    x.fillText(
        hasLeague ? `${league.total} bola orasida` : 'daqiqa diqqat bilan',
        W / 2, cardY + 350
    );

    // Pastki ko'rsatkichlar
    const statY = 1340;
    const stat = (cx, value, label, color) => {
        x.fillStyle = color;
        x.font = 'bold 82px system-ui, sans-serif';
        x.fillText(value, cx, statY);
        x.fillStyle = '#94a3b8';
        x.font = '34px system-ui, sans-serif';
        x.fillText(label, cx, statY + 58);
    };
    // Asosiy sonda nima ko'rsatilgan bo'lsa, pastda u takrorlanmaydi.
    if (hasLeague) stat(W / 4, String(league.myMinutes), 'daqiqa fokus', '#34d399');
    else stat(W / 4, String(companion?.level || 1), 'bo\'ri darajasi', '#34d399');
    stat((W / 4) * 3, String(companion?.streak || 0), 'kun ketma-ket', '#fb923c');

    // Shior
    x.fillStyle = '#e2e8f0';
    x.font = 'bold 52px system-ui, sans-serif';
    x.fillText('Diqqat bilan ishladim 🎯', W / 2, 1560);

    x.fillStyle = '#64748b';
    x.font = '38px system-ui, sans-serif';
    x.fillText('@qalqon_aibot', W / 2, 1760);

    return c.toDataURL('image/jpeg', 0.9);
}

/**
 * Natijani ulashish. Avval Story'ga urinamiz (bolalar uchun eng "maqtanarli"
 * joy); mijoz eski bo'lsa yoki rasm yuklanmasa — oddiy ulashish oynasiga
 * qaytamiz, shunda tugma hech qachon "ishlamay qolgan"dek bo'lmaydi.
 */
async function shareLeagueResult() {
    const d = leagueState;
    if (!d || !d.myMinutes) {
        alert("Avval biroz fokus qil — keyin maqtanadigan natija bo'ladi 🙂");
        return;
    }
    // Matn ham kartochka bilan bir xil mantiqda: kam odam bo'lsa o'rin haqida
    // gapirmaymiz, chunki "1 bola orasida 1-o'rin" hech narsani anglatmaydi.
    const text = (d.total >= 3 && d.rank)
        ? `Men bu hafta Qalqon Ligasida ${d.total} bola orasida ${d.rank}-o'rindaman! ` +
          `${d.myMinutes} daqiqa diqqat bilan ishladim 🎯`
        : `Bu hafta ${d.myMinutes} daqiqa diqqat bilan ishladim 🎯 Sen ham sinab ko'r!`;

    const fallback = () => {
        const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent('https://t.me/qalqon_aibot') +
                         '&text=' + encodeURIComponent(text);
        if (tg && tg.openTelegramLink) tg.openTelegramLink(shareUrl);
        else window.open(shareUrl, '_blank');
    };

    if (!tg || typeof tg.shareToStory !== 'function') { fallback(); return; }

    try {
        const dataUrl = drawStoryCard(d, companionState);
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'story_card_upload', image: dataUrl })
        });
        const up = await resp.json();
        if (!up.ok || !up.url) { fallback(); return; }

        tg.shareToStory(up.url, {
            text: text,
            widget_link: { url: 'https://t.me/qalqon_aibot', name: 'Qalqon AI' }
        });
    } catch (e) {
        console.error('shareToStory error:', e);
        fallback();
    }
}

/** Fokus jangi holati. */
let duelState = null;
async function renderDuel() {
    const card = document.getElementById('duelCard');
    if (!card || currentAppRole !== 'child') return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'duel_status' })
        });
        const d = await resp.json();
        if (!d.ok) return;
        card.classList.remove('hidden');
        duelState = d.duel;

        const body = document.getElementById('duelBody');
        const btn = document.getElementById('duelBtn');
        if (!body || !btn) return;

        if (!d.duel) {
            body.innerHTML = "Do'stingni chaqir: 24 soat ichida kim ko'proq fokus daqiqasi to'plasa — o'sha yutadi.";
            btn.innerText = "⚔️ Do'stni chaqirish";
            return;
        }
        if (d.duel.status === 'open') {
            body.innerHTML = `Chaqiruv yuborilgan, do'sting qabul qilishini kutyapmiz.<br>
                <span class="text-[10px] text-slate-500">Kod: <b>${d.duel.code}</b></span>`;
            btn.innerText = "📤 Chaqiruvni qayta yuborish";
            return;
        }
        if (d.duel.status === 'active') {
            const leftMin = Math.max(0, Math.round((new Date(d.duel.endsAt) - Date.now()) / 60000));
            const left = leftMin >= 60 ? Math.floor(leftMin / 60) + ' soat' : leftMin + ' daqiqa';
            const winning = d.duel.myMinutes >= d.duel.rivalMinutes;
            body.innerHTML = `
                <div class="flex items-center justify-between py-1">
                    <span>Sen</span><b class="${winning ? 'text-emerald-400' : 'text-slate-300'}">${d.duel.myMinutes} daq</b>
                </div>
                <div class="flex items-center justify-between py-1 border-t border-slate-800">
                    <span>${escapeHtml(d.duel.rivalName || "Raqib")}</span><b class="${!winning ? 'text-emerald-400' : 'text-slate-300'}">${d.duel.rivalMinutes} daq</b>
                </div>
                <div class="text-[10px] text-slate-500 pt-1">${left} qoldi · ${winning ? 'Oldindasan! 🔥' : 'Yetib olish mumkin 💪'}</div>`;
            btn.innerText = "🎯 Fokus seansini boshlash";
            return;
        }
        const won = d.duel.myMinutes > d.duel.rivalMinutes;
        body.innerHTML = won
            ? `🏆 <b>Yutding!</b> ${d.duel.myMinutes} : ${d.duel.rivalMinutes}`
            : `Bu safar bo'lmadi: ${d.duel.myMinutes} : ${d.duel.rivalMinutes}. Yangi jang boshla!`;
        btn.innerText = "⚔️ Yangi jang";
    } catch (e) {
        console.error('duel_status error:', e);
    }
}

async function handleDuelButton() {
    // Jang ketayotgan bo'lsa — tugma taymerni boshlaydi.
    if (duelState && duelState.status === 'active') {
        switchChildTab('child-tab-home');
        if (!isPomodoroRunning) togglePomodoroTimer();
        return;
    }
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'duel_create' })
        });
        const d = await resp.json();
        if (!d.ok) { alert(d.error || "Bajarilmadi."); return; }

        const link = d.link || (d.duel && `https://t.me/qalqon_aiBot?start=duel_${d.duel.code}`);
        const text = "Fokus jangiga chaqiraman! 24 soat — kim ko'proq diqqat bilan ishlaydi? 🎯";
        const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text);
        if (tg && tg.openTelegramLink) tg.openTelegramLink(shareUrl);
        else window.open(shareUrl, '_blank');
        renderDuel();
    } catch (e) {
        console.error('duel_create error:', e);
        alert("Server javob bermayapti.");
    }
}

/** Havolada ?duel=KOD bo'lsa — jangni qabul qilamiz. */
async function acceptDuelFromUrl() {
    const code = new URLSearchParams(window.location.search).get('duel');
    if (!code || currentAppRole !== 'child') return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'duel_accept', code })
        });
        const d = await resp.json();
        if (d.ok) {
            alert("⚔️ Jang boshlandi! 24 soat ichida kim ko'proq fokus daqiqasi to'plasa — o'sha yutadi.");
        } else if (d.error) {
            alert(d.error);
        }
    } catch (e) {
        console.error('duel_accept error:', e);
    }
}

// Bo'ri holati — natija kartochkasini chizishda ham ishlatiladi.
let companionState = null;

/** Bo'ri hamroh. Barcha qiymatlar serverdan — bola o'ziga daraja yoza olmaydi. */
function renderCompanion(c) {
    const card = document.getElementById('companionCard');
    if (!card || !c) return;
    companionState = c;
    card.classList.remove('hidden');

    const set = (id, text) => { const el = document.getElementById(id); if (el) el.innerText = text; };
    set('companionName', c.name || 'Qalqon');
    const badge = document.getElementById('companionBadge');
    if (badge) {
        badge.textContent = c.badge ? c.badge.emoji + ' ' + c.badge.title : '';
        badge.classList.toggle('hidden', !c.badge);
    }
    const acc = document.getElementById('companionAccessory');
    if (acc) {
        acc.textContent = c.accessory ? c.accessory.emoji : '';
        acc.classList.toggle('hidden', !c.accessory);
    }
    set('companionLevel', c.level + '-daraja');
    set('companionXp', c.xp + ' XP');
    set('companionStreak', c.streak + ' kun');

    const emoji = document.getElementById('companionEmoji');
    // Uxlayotgan bo'ri boshqacha ko'rinadi — bu bolani qaytarishga undaydi.
    if (emoji) emoji.innerText = c.asleep ? '😴' : (c.emoji || '🐺');
    set('companionTitle', c.asleep ? "Uxlab qoldi — uyg'otish uchun dars qil" : (c.title || ''));

    const bar = document.getElementById('companionBar');
    if (bar) bar.style.width = Math.max(0, Math.min(100, c.progress || 0)) + '%';

    const hint = document.getElementById('companionHint');
    if (hint) {
        if (c.asleep) {
            hint.innerText = "Bo'ring seni kutyapti. Bitta fokus seansi — va u yana uyg'onadi.";
        } else if (c.xpForNext) {
            hint.innerText = `Keyingi darajagacha ${c.xpForNext - c.xp} XP qoldi. Eng uzun ketma-ketliging: ${c.bestStreak} kun.`;
        } else {
            hint.innerText = `Eng yuqori darajaga yetding! Eng uzun ketma-ketliging: ${c.bestStreak} kun.`;
        }
    }
}

function resetPomodoroTimer() {
    clearInterval(pomodoroInterval);
    isPomodoroRunning = false;
    pomodoroSeconds = 25 * 60;
    updatePomodoroDisplay();
    const btn = document.getElementById('pomodoroBtn');
    const label = document.getElementById('pomodoroStatusLabel');
    const isRu = (currentLang === 'ru');
    if (btn) btn.innerText = isRu ? "▶️ Старт" : "▶️ Boshlash";
    if (label) label.innerText = isRu ? "Готов к урокам? Нажми Старт!" : "Dars qilishga tayyormisan? Boshlash tugmasini bos!";
}

/**
 * Farzand ulanishni o'zi to'xtatadi.
 *
 * Bu ataylab mavjud: kuzatilayotgan odam kuzatuvni to'xtata olishi kerak
 * (Google Play'ning stalkerware siyosati ham shuni talab qiladi). Ota-onaga
 * xabar boradi — jimgina yo'qolib qolish ishonchni buzadi.
 */
/**
 * Bolaga "men haqimda nima yuborilgan" jurnalini ko'rsatadi.
 *
 * Yuqoridagi "ular ko'radi / ko'rmaydi" ro'yxati va'da bo'lsa, bu —
 * tekshirib ko'rish imkoni: haqiqiy sonlar va oxirgi vaqt. Bolaning
 * o'zi ko'ra oladigan qilish "yashirin kuzatuv emas" tamoyilini
 * shiordan faktga aylantiradi.
 */
async function renderChildTransparency() {
    const box = document.getElementById('childTransparencyLog');
    if (!box) return;
    box.innerText = 'Yuklanmoqda...';
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'my_transparency' })
        });
        const d = await resp.json();
        if (!d.ok) { box.innerText = "Hozircha ko'rsatib bo'lmadi."; return; }

        const qachon = (iso) => {
            if (!iso) return null;
            const daq = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
            if (daq < 60) return `${daq} daqiqa oldin`;
            const soat = Math.round(daq / 60);
            if (soat < 24) return `${soat} soat oldin`;
            return `${Math.round(soat / 24)} kun oldin`;
        };

        const qatorlar = [];
        qatorlar.push(
            d.locationCount > 0
                ? `📍 <b>${d.locationCount} ta</b> joylashuv nuqtasi yuborilgan` +
                  (d.lastLocationAt ? ` — oxirgisi ${qachon(d.lastLocationAt)}` : '')
                : '📍 Joylashuv yuborilmagan'
        );
        qatorlar.push(
            d.screenTimeCount > 0
                ? `📱 <b>${d.screenTimeCount} ta</b> ekran vaqti yozuvi` +
                  (d.lastScreenTimeAt ? ` — oxirgisi ${qachon(d.lastScreenTimeAt)}` : '')
                : '📱 Ekran vaqti yig\'ilmagan'
        );
        if (d.parentAskedCount > 0) {
            qatorlar.push(`🙋 Ota-onang <b>${d.parentAskedCount} marta</b> joylashuvingni so'ragan`);
        }
        qatorlar.push('<span class="text-slate-500">Yozishmalaring va ekrandagi matn — yuborilmagan.</span>');
        box.innerHTML = qatorlar.join('<br>');
    } catch (e) {
        box.innerText = "Internet yo'q — keyinroq urinib ko'r.";
    }
}

async function handleChildLeaveFamily() {
    const ok = confirm(
        "Ulanishni to'xtatmoqchimisan?\n\n" +
        "Ota-onang bu haqda xabar oladi va joylashuving unga ko'rinmay qoladi.\n\n" +
        "Avval ota-onang bilan gaplashib olishing yaxshiroq bo'ladi."
    );
    if (!ok) return;

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'leave_family' })
        });
        const data = await resp.json();
        if (data.ok) {
            try {
                localStorage.removeItem('child_consented');
                localStorage.removeItem('child_family_code');
            } catch (e) {}
            alert("Ulanish to'xtatildi. Ota-onangga xabar berildi.");
            window.location.reload();
        } else {
            alert(data.error || "Bajarilmadi. Keyinroq urinib ko'ring.");
        }
    } catch (e) {
        console.error('leave_family error:', e);
        alert("Server javob bermayapti. Keyinroq urinib ko'ring.");
    }
}

// ============================================================================
// 5. AUTHENTICATION (KIRISH VA REGISTRATSIYA)
// ============================================================================
// switchAuthTab / handleParentRegister / handleParentLogin OLIB TASHLANDI
// (2026-09): bular ilovaning ENG BOSHIDAGI, hali haqiqiy server autentifikatsiyasi
// (Telegram initData, web_sessions, parent_registrations) yozilmagan davridan qolgan
// SOF localStorage "teatri" edi — hech qanday haqiqiy tekshiruv qilmasdan
// authStatus='approved' deb o'zini aldardi va ustiga chalasoat parent_registration_request
// so'rovi yuborardi (bola ismi, sinfi kabi majburiy maydonlarsiz). Haqiqiy ro'yxatdan
// o'tish endi butunlay boshqacha: modal-parent-onboarding (Telegram identitetiga
// asoslangan, admin tasdig'i bilan) va checkWebLoginNeeded/handleWebLogin (web_login).
function updateAuthUI() {
    const banner = document.getElementById('authStatusBanner');
    const bannerIcon = document.getElementById('authBannerIcon');
    const bannerTitle = document.getElementById('authBannerTitle');
    const bannerSub = document.getElementById('authBannerSub');
    const bannerBtn = document.getElementById('authBannerBtn');
    const settingsUsername = document.getElementById('settingsAuthUsername');
    const settingsStatus = document.getElementById('settingsAuthStatus');
    const isRu = (currentLang === 'ru');

    if (banner) {
        banner.className = "p-2.5 mb-3 rounded-xl bg-gradient-to-r from-emerald-500/15 to-teal-500/15 border border-emerald-500/30 flex items-center justify-between";
        if (bannerIcon) bannerIcon.innerText = "🛡️";
        if (bannerTitle) bannerTitle.innerText = isRu ? `${currentAuthUser?.username || 'Родитель'} (Активен)` : `${currentAuthUser?.username || 'Ota-ona'} (Faol)`;
        if (bannerSub) bannerSub.innerText = isRu ? "Все разделы контроля активны" : "Barcha nazorat bo'limlari to'liq faol";
        if (bannerBtn) {
            bannerBtn.className = "px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold text-[10px] border border-emerald-500/30";
            bannerBtn.innerText = isRu ? "Профиль" : "Profil";
        }
    }
    if (settingsUsername) settingsUsername.innerText = currentAuthUser?.username || (isRu ? "Аккаунт Родителя" : "Ota-ona Hisobi");
    if (settingsStatus) {
        settingsStatus.className = "text-[10px] text-emerald-400";
        settingsStatus.innerText = isRu ? "Статус: Активен (Вход выполнен)" : "Holat: To'liq Faol";
    }
}

// ============================================================================
// 4. TILNI YANGILASH (I18N TRANSLATION ENGINE)
// ============================================================================
function applyLanguageTranslations() {
    const dict = I18N[currentLang] || I18N.uz;
    
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) {
            el.innerText = dict[key];
        }
    });

    const aiBubble = document.getElementById('aiWelcomeBubble');
    if (aiBubble) aiBubble.innerText = dict.aiWelcome;
}

function setLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('app_lang', lang);
    applyLanguageTranslations();
    renderActiveChild();
    renderSchoolCurriculum();
    closeSubpage();
    if (typeof qalqonApplyRu === 'function') qalqonApplyRu();
}

// ============================================================================
// 5. TA'LIM VA DTS 100 BALLIK BAHOLAR GRAFIGI
// ============================================================================
function getSubjectScore(subject, grade, period) {
    let hash = 0;
    const key = `${subject}_${grade}_${period}`;
    for (let i = 0; i < key.length; i++) {
        hash = (hash << 5) - hash + key.charCodeAt(i);
        hash |= 0;
    }
    const base = 75 + Math.abs(hash % 24); // 75 dan 98 gacha ball
    return Math.min(100, Math.max(60, base));
}

function renderSchoolCurriculum() {
    const child = childrenDatabase[currentChildKey];
    if (!child) return;

    const grade = child.grade || 5;
    const langDict = CURRICULUM_DATABASE[currentLang] || CURRICULUM_DATABASE.uz;
    const subjects = langDict[grade] || langDict[5];
    
    const titleText = (currentLang === 'ru')
        ? `📚 Учебники и Оценки ${grade}-го Класса`
        : `📚 ${grade}-Sinf Davlat Darsliklari & Baholari`;
    document.getElementById('curriculumClassTitle').innerText = titleText;
    document.getElementById('childClassBadge').innerText = `${grade}-${currentLang === 'ru' ? 'класс DTS' : 'sinf DTS'}`;

    let totalScore = 0;
    const listContainer = document.getElementById('subjectsGradeList');

    listContainer.innerHTML = subjects.map((subject, index) => {
        const score = getSubjectScore(subject, grade, activeSchoolPeriod);
        totalScore += score;

        let badgeColor = "text-emerald-400 bg-emerald-500/10 border-emerald-500/30";
        let statusLabel = currentLang === 'ru' ? "Отлично" : "A'lo";
        if (score < 71) {
            badgeColor = "text-amber-400 bg-amber-500/10 border-amber-500/30";
            statusLabel = currentLang === 'ru' ? "Удовл." : "Qoniqarli";
        } else if (score < 86) {
            badgeColor = "text-sky-400 bg-sky-500/10 border-sky-500/30";
            statusLabel = currentLang === 'ru' ? "Хорошо" : "Yaxshi";
        }

        return `
            <div class="subject-item-card flex items-center justify-between">
                <div class="space-y-1 flex-1 pr-3">
                    <div class="flex items-center gap-2">
                        <span class="text-[11px] font-bold text-white">${index + 1}. ${subject}</span>
                    </div>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill bg-gradient-to-r from-emerald-500 to-sky-400" style="width: ${score}%;"></div>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-xs font-black text-white">${score} <span class="text-[9px] text-slate-400">/ 100</span></div>
                    <span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${badgeColor}">${statusLabel}</span>
                </div>
            </div>
        `;
    }).join('');

    const overallAvg = (totalScore / subjects.length).toFixed(1);
    document.getElementById('overallGradeScore').innerText = overallAvg;
    
    const periodNames = {
        uz: {
            'weekly': 'Haftalik baholash (Oxirgi 7 kun)',
            'monthly': 'Oylik umumiy ko\'rsatkich',
            'quarterly': 'I-Chorak yakuniy baholari'
        },
        ru: {
            'weekly': 'Оценка за неделю (последние 7 дней)',
            'monthly': 'Ежемесячный сводный показатель',
            'quarterly': 'Итоговые оценки за I-четверть'
        }
    };
    document.getElementById('activePeriodLabel').innerText = (periodNames[currentLang] || periodNames.uz)[activeSchoolPeriod];

    let overallLabel = currentLang === 'ru' ? "Отлично (Топ 5%)" : "A'lo (Top 5%)";
    if (overallAvg < 71) overallLabel = currentLang === 'ru' ? "Средний уровень" : "O'rtacha daraja";
    else if (overallAvg < 86) overallLabel = currentLang === 'ru' ? "Хороший результат" : "Yaxshi (Ijobiy)";
    document.getElementById('overallGradeLabel').innerText = overallLabel;
}

function setSchoolPeriod(period) {
    activeSchoolPeriod = period;
    document.querySelectorAll('.period-pill').forEach(p => p.classList.remove('active'));
    const btn = document.getElementById(`period-${period}`);
    if (btn) btn.classList.add('active');
    renderSchoolCurriculum();
}

// ============================================================================
// 6. FARZAND PROFILI VA AVTO-JUFTLASH
// ============================================================================
function openChildProfileModal() {
    const child = childrenDatabase[currentChildKey];
    // Farzand ro'yxati serverdan kelmaguncha (yoki umuman farzand yo'q
    // bo'lsa) bu yerda `child` undefined bo'ladi va oyna ochilishi o'rniga
    // butun skript to'xtardi.
    if (!child) {
        const m = (currentLang === 'ru')
            ? "Сначала добавьте ребёнка."
            : "Avval farzand qo'shing.";
        if (tg && tg.showAlert) tg.showAlert(m); else alert(m);
        return;
    }
    document.getElementById('profileFullName').value = (currentLang === 'ru') ? (child.name_ru || child.name) : child.name;
    document.getElementById('profileUsername').value = child.username;
    document.getElementById('profileClassSelect').value = child.grade || 5;
    if (document.getElementById('profilePhone')) {
        document.getElementById('profilePhone').value = child.phone || "+998 90 123 45 67";
    }
    openSubpage('modal-child-profile');
}

function saveChildProfile() {
    const fullName = document.getElementById('profileFullName').value.trim() || "Farzand";
    const username = document.getElementById('profileUsername').value.trim() || "@farzand";
    const grade = parseInt(document.getElementById('profileClassSelect').value) || 5;
    const phone = document.getElementById('profilePhone')?.value.trim() || "+998 90 123 45 67";

    childrenDatabase[currentChildKey].name = fullName;
    childrenDatabase[currentChildKey].username = username;
    childrenDatabase[currentChildKey].grade = grade;
    childrenDatabase[currentChildKey].phone = phone;

    localStorage.setItem('children_database', JSON.stringify(childrenDatabase));

    const select = document.getElementById('childSelector');
    if (select.querySelector(`option[value="${currentChildKey}"]`)) {
        select.querySelector(`option[value="${currentChildKey}"]`).innerText = `${fullName} (${grade}-${currentLang === 'ru' ? 'класс' : 'sinf'})`;
    }

    renderActiveChild();
    renderSchoolCurriculum();
    closeSubpage();

    const alertMsg = (currentLang === 'ru')
        ? `✅ Данные ребёнка сохранены!\nУчебники ${grade}-го класса и шкала 100 баллов установлены.`
        : `✅ Farzand ma'lumotlari saqlandi!\n${grade}-sinf Davlat darsliklari va 100 ballik baholar o'rnatildi.`;
    alert(alertMsg);
}

function switchChild(childKey) {
    currentChildKey = childKey;
    renderActiveChild();
    renderSchoolCurriculum();
    if (mapInstance) updateMapCoordinates();
}

/**
 * Ota-ona panelining asosiy ekranini HAQIQIY ma'lumot bilan to'ldiradi.
 *
 * Ilgari ekran vaqti, ilovalar reytingi, batareya va manzil app.js dagi
 * DEFAULT_INITIAL_CHILDREN namunasidan olinardi — "2s 45d", "YouTube 1s
 * 15d", "86%", "Yunusobod 4-mavze, 24-maktab". Bu sonlar hech qachon
 * o'zgarmasdi va har bir haqiqiy farzand yozuvi shu namunadan nusxa olib
 * qurilardi, ya'ni ota-ona o'z farzandining ismi ostida o'ylab topilgan
 * raqamlarni ko'rardi.
 *
 * Endi hammasi serverdan (child_overview). Ma'lumot yo'q bo'lsa panel
 * shuni rostini aytadi: "Android ilova hali ma'lumot yubormagan". Bo'sh
 * holat noqulay ko'rinadi, lekin soxta ishonch berishdan yaxshiroq —
 * ota-ona bu raqamlar asosida qaror qabul qiladi.
 */
function soatDaqiqa(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const soat = Math.floor(s / 3600);
    const daq = Math.round((s % 3600) / 60);
    if (soat > 0) return `${soat}s ${daq}d`;
    return `${daq}d`;
}

function qachonBoldi(iso) {
    if (!iso) return null;
    const daq = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (daq < 1) return 'hozir';
    if (daq < 60) return `${daq} daqiqa oldin`;
    if (daq < 1440) return `${Math.floor(daq / 60)} soat oldin`;
    return `${Math.floor(daq / 1440)} kun oldin`;
}

const APP_RANG = ['bg-cyan-500', 'bg-pink-500', 'bg-amber-500', 'bg-emerald-500', 'bg-violet-500', 'bg-rose-500'];

let overviewSoragan = null;
async function loadChildOverview(childId) {
    if (!childId) return;
    // Panelda farzand almashtirilsa, eski so'rovning javobi kechikib kelib
    // yangi farzandning ustiga yozib ketmasligi kerak.
    const belgi = childId + ':' + Date.now();
    overviewSoragan = belgi;

    const screenEl = document.getElementById('totalScreenTime');
    const remEl = document.getElementById('remainingTime');
    const barEl = document.getElementById('screenTimeBar');
    const battEl = document.getElementById('batteryBadge');
    const statBattEl = document.getElementById('statBattery');
    const appList = document.getElementById('appUsageList');
    const addrEl = document.getElementById('radarCurrentAddress');
    const radarAddrEl = document.getElementById('radarAddress');
    const warnBox = document.getElementById('deviceWarningBox');

    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'child_overview', childId, lang: currentLang })
        });
        d = await resp.json();
    } catch (e) {
        d = null;
    }
    if (overviewSoragan !== belgi) return;
    if (!d || !d.ok) {
        if (screenEl) screenEl.innerText = '—';
        if (addrEl) addrEl.innerText = "Ma'lumot olinmadi";
        return;
    }

    // --- Ekran vaqti ---
    const jami = Number(d.screenSeconds) || 0;
    if (screenEl) screenEl.innerText = jami > 0 ? soatDaqiqa(jami) : '—';

    // Kunlik limit — farzand yozuvida saqlanadi (soat). Limit belgilanmagan
    // bo'lsa "qoldi" degan son ma'nosiz, shuning uchun chiziqcha qo'yamiz.
    const child = childrenDatabase[currentChildKey];
    const limitSoat = child && Number(child.dailyLimitHours) > 0 ? Number(child.dailyLimitHours) : null;
    const remWrap = document.getElementById('remainingWrap');
    const barWrap = document.getElementById('screenTimeBarWrap');
    const statusEl = document.getElementById('screenStatus');
    if (limitSoat) {
        const qolgan = Math.max(0, limitSoat * 3600 - jami);
        const foiz = Math.min(100, Math.round((jami / (limitSoat * 3600)) * 100));
        if (remEl) remEl.innerText = soatDaqiqa(qolgan);
        if (barEl) barEl.style.width = foiz + '%';
        if (remWrap) remWrap.classList.remove('hidden');
        if (barWrap) barWrap.classList.remove('hidden');
        if (statusEl) {
            statusEl.classList.remove('hidden');
            const oshgan = foiz >= 100;
            statusEl.innerText = oshgan ? 'Limit tugadi' : (foiz >= 80 ? 'Limitga yaqin' : 'Normal');
            statusEl.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full border ' + (
                oshgan ? 'text-rose-300 bg-rose-500/10 border-rose-500/20'
                       : foiz >= 80 ? 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                                    : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20');
        }
    } else {
        // Limit belgilanmagan: hech qanday baho bermaymiz.
        if (remWrap) remWrap.classList.add('hidden');
        if (barWrap) barWrap.classList.add('hidden');
        if (statusEl) statusEl.classList.add('hidden');
    }

    // --- Batareya ---
    const batt = (typeof d.battery === 'number') ? d.battery + '%' : '—';
    if (battEl) battEl.innerText = batt;
    if (statBattEl) statBattEl.innerText = batt;

    // --- Ilovalar reytingi ---
    if (appList) {
        const apps = Array.isArray(d.apps) ? d.apps : [];
        if (apps.length) {
            appList.innerHTML = apps.map((a, i) => `
                <div class="space-y-1">
                    <div class="flex items-center justify-between text-xs">
                        <span class="font-bold text-white">${escapeHtml(a.name || a.package || '')}</span>
                        <span class="font-bold text-slate-300 font-mono">${soatDaqiqa(a.seconds)}</span>
                    </div>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill ${APP_RANG[i % APP_RANG.length]}" style="width: ${Math.max(2, Number(a.percent) || 0)}%;"></div>
                    </div>
                </div>
            `).join('');
        } else {
            appList.innerHTML = `
                <div class="text-[11px] text-slate-400 leading-relaxed">
                    Bugun ilovalardan foydalanish ma'lumoti yo'q.<br>
                    <span class="text-slate-500">Bu ma'lumot farzand telefonidagi Qalqon
                    Android ilovasidan keladi. Ilova o'rnatilgan va ruxsatlar
                    berilgan bo'lsa, birinchi hisobot bir soat ichida keladi.</span>
                </div>`;
        }
    }

    // --- Joylashuv ---
    if (d.location && typeof d.location.lat === 'number') {
        const vaqt = qachonBoldi(d.location.recordedAt);
        const matn = `${d.location.lat.toFixed(5)}, ${d.location.lng.toFixed(5)}` +
            (vaqt ? ` · ${vaqt}` : '');
        if (addrEl) addrEl.innerText = matn;
        if (radarAddrEl) radarAddrEl.innerText = matn;
        // Xarita ham haqiqiy nuqtaga ko'chadi.
        if (child) {
            child.location = Object.assign({}, child.location || {}, {
                lat: d.location.lat, lng: d.location.lng, recordedAt: d.location.recordedAt
            });
            if (mapInstance) updateMapCoordinates(); else initRadarMap();
        }
    } else {
        if (addrEl) addrEl.innerText = "Joylashuv hali yuborilmagan";
        if (radarAddrEl) radarAddrEl.innerText = "Joylashuv hali yuborilmagan";
    }

    // --- "Tizim faol" holati ---
    // Bu sarlavha ilgari har doim "Tizim Faol & Xavfsiz / Barcha xavfsizlik
    // himoyasi yoqilgan" deb turardi — hatto farzand telefonida ilova
    // umuman o'rnatilmagan bo'lsa ham. Endi u haqiqiy holatni aytadi.
    const dotEl = document.getElementById('systemStatusDot');
    const titleEl = document.getElementById('systemStatusTitle');
    const subEl = document.getElementById('systemStatusSub');
    const ogohSoni = Array.isArray(d.warnings) ? d.warnings.length : 0;
    // "Ma'lumot bor" va "ma'lumot yangi" bir narsa emas. Bazada 15 soatlik
    // joylashuv turgan bo'lsa ham telefon ikki kundan beri jim bo'lishi
    // mumkin — panel esa "ma'lumot muntazam kelmoqda" deb yozib turardi.
    const dataYoshiSoat = d.lastDataAt
        ? (Date.now() - new Date(d.lastDataAt).getTime()) / 3600000
        : null;
    const eskirgan = dataYoshiSoat !== null && dataYoshiSoat > 6;
    if (titleEl && subEl && dotEl) {
        if (!d.hasData) {
            dotEl.className = 'w-2.5 h-2.5 rounded-full bg-slate-500';
            titleEl.innerText = "Qurilma ulanmagan";
            titleEl.className = 'text-sm font-black text-slate-300';
            subEl.innerText = "Farzand telefonida Qalqon ilovasi hali ma'lumot yubormagan";
            subEl.className = 'text-[11px] text-slate-400 font-medium';
        } else if (ogohSoni > 0 || eskirgan) {
            dotEl.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse-dot';
            titleEl.innerText = "E'tibor talab qiladi";
            titleEl.className = 'text-sm font-black text-amber-200';
            subEl.innerText = ogohSoni > 0
                ? ogohSoni + " ta muammo aniqlandi"
                : "Oxirgi ma'lumot " + qachonBoldi(d.lastDataAt) + " keldi";
            subEl.className = 'text-[11px] text-amber-400/90 font-medium';
        } else {
            dotEl.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse-dot';
            titleEl.innerText = "Tizim faol";
            titleEl.className = 'text-sm font-black text-white';
            subEl.innerText = "Oxirgi ma'lumot " + (qachonBoldi(d.lastDataAt) || 'hozir') + " keldi";
            subEl.className = 'text-[11px] text-emerald-400/90 font-medium';
        }
    }

    // --- Qurilma ogohlantirishlari ---
    if (warnBox) {
        const w = Array.isArray(d.warnings) ? d.warnings : [];
        if (w.length) {
            warnBox.classList.remove('hidden');
            warnBox.innerHTML = w.map(t => `
                <div class="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1">
                    ${escapeHtml(String(t))}
                </div>`).join('');
        } else {
            warnBox.classList.add('hidden');
            warnBox.innerHTML = '';
        }
    }
}

function renderActiveChild() {
    const child = childrenDatabase[currentChildKey];
    if (!child) return;
    const isRu = (currentLang === 'ru');

    // Ekran vaqti, batareya va ilovalar — serverdan (loadChildOverview).
    // Bu yerda ataylab hech narsa yozilmaydi: ilgari bu uchta maydon
    // DEFAULT_INITIAL_CHILDREN dagi namunadan to'ldirilardi va ota-ona
    // o'z farzandining ismi ostida o'ylab topilgan raqamlarni ko'rardi.
    loadChildOverview(child.id);
    boshEkranniYangila();

    // "Qoldi" ham loadChildOverview() ichida — haqiqiy ekran vaqti va
    // belgilangan limitdan hisoblanadi.

    const selectEl = document.getElementById('childSelector');
    if (selectEl) selectEl.value = currentChildKey;

    // Ilovalar reytingi ham loadChildOverview() ichida — haqiqiy
    // ma'lumotdan. child.apps (demo massiv) endi ishlatilmaydi.

    // Qiziqishlar vektorlari
    const interestContainer = document.getElementById('aiInterestVectors');
    if (interestContainer && child.interests) {
        const interests = child.interests[currentLang] || child.interests.uz || [];
        interestContainer.innerHTML = interests.map(item => `
            <div class="space-y-1">
                <div class="flex items-center justify-between text-xs">
                    <span class="text-slate-300 font-medium">${item.topic}</span>
                    <span class="font-bold text-emerald-400 font-mono">${item.percent}%</span>
                </div>
                <div class="progress-bar-bg">
                    <div class="progress-bar-fill ${item.color}" style="width: ${item.percent}%;"></div>
                </div>
            </div>
        `).join('');
    }

    // Geofences
    const geofenceList = document.getElementById('geofenceList');
    if (geofenceList && child.location && Array.isArray(child.location.geofences)) {
        geofenceList.innerHTML = child.location.geofences.map(geo => `
            <div class="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                <span class="text-xs font-semibold text-slate-300">${escapeHtml(geo.name)}</span>
                <span class="text-[10px] font-bold ${geo.color}">${geo.status}</span>
            </div>
        `).join('');
    }

    // Radar manzilini ham loadChildOverview() yozadi (koordinata + o'lchov
    // vaqti). Ilgari bu yerda demo "Yunusobod 4-mavze, 24-maktab" turardi.
}

// ============================================================================
// 7. GEMINI AI TIZIMI (CHAT, FOTO, OVOZ VA REELS TAHLILI)
// ============================================================================
function handleImageSelected(event) {
    handleImageUpload(event);
}

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        uploadedImageBase64 = e.target.result;
        const prevContainer = document.getElementById('imagePreviewContainer');
        const prevThumb = document.getElementById('imagePreviewThumb') || document.getElementById('imagePreview');
        if (prevContainer) prevContainer.classList.remove('hidden');
        if (prevThumb) prevThumb.src = uploadedImageBase64;
    };
    reader.readAsDataURL(file);
}

function clearImagePreview() {
    uploadedImageBase64 = null;
    const prevContainer = document.getElementById('imagePreviewContainer');
    if (prevContainer) prevContainer.classList.add('hidden');
    const fileInput = document.getElementById('aiFileInput') || document.getElementById('aiImageInput');
    if (fileInput) fileInput.value = "";
}

function sendTextMessage() {
    const input = document.getElementById('aiTextInput');
    if (!input) return;
    const text = input.value.trim();
    if (!text && !uploadedImageBase64) return;

    appendUserMessage(text, uploadedImageBase64);
    input.value = "";

    setTimeout(() => {
        generateAIResponse(text, uploadedImageBase64);
        clearImagePreview();
    }, 600);
}

function sendQuickPrompt(promptText) {
    const input = document.getElementById('aiTextInput');
    if (input) input.value = promptText;
    sendTextMessage();
}


async function callRealTextBackend(message) {
    const child = childrenDatabase[currentChildKey];
    const isRu = (currentLang === 'ru');
    // Javob yoki xato kelgach olib tashlanadi — ilgari har savoldan keyin
    // chatda bittadan "O'ylayapman…" qolib ketardi.
    const kutish = appendAIMessage(isRu ? '⏳ Думаю…' : '⏳ O\'ylayapman…');
    const kutishniOlib = () => { if (kutish) kutish.remove(); };
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'ai_tutor_chat',
                lang: currentLang,
                audience: 'parent',
                message: message || '',
                grade: child?.grade || 5,
                subject: getTutorSubject()
            })
        });
        const data = await resp.json();
        kutishniOlib();
        if (data.ok && data.answer) {
            appendAIMessage(safeAiHtml(data.answer) + aiRemainingNote(data), { savol: message || '', javob: data.answer });
        } else {
            appendAIMessage(safeAiHtml(data.error || (isRu ? 'Ошибка анализа.' : 'Tahlilda xatolik.')) + aiRemainingNote(data));
        }
    } catch (e) {
        console.error('Text backend error:', e);
        kutishniOlib();
        appendAIMessage(isRu ? '⚠️ Сервер временно недоступен.' : '⚠️ Server vaqtincha javob bermayapti.');
    }
}

async function callRealVisionBackend(query, imageBase64) {
    const child = childrenDatabase[currentChildKey];
    const isRu = (currentLang === 'ru');
    const thinkingMsg = isRu
        ? '\ud83e\udd14 Анализирую фото задания, подождите немного (может занять до минуты при первом запросе)...'
        : '\ud83e\udd14 Mashqni tahlil qilyapman, biroz kuting (birinchi so\'rovda bir daqiqagacha vaqt olishi mumkin)...';
    appendAIMessage(thinkingMsg);
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'ai_tutor_chat',
                lang: currentLang,
                audience: 'parent',
                message: query || '',
                image: imageBase64,
                grade: child?.grade || 5,
                subject: getTutorSubject()
            })
        });
        const data = await resp.json();
        if (data.ok && data.answer) {
            appendAIMessage(safeAiHtml(data.answer) + aiRemainingNote(data), { savol: query || '', javob: data.answer });
        } else {
            appendAIMessage(safeAiHtml(data.error || (isRu ? 'Извините, произошла ошибка при анализе. Попробуйте ещё раз.' : 'Kechirasiz, tahlil qilishda xatolik yuz berdi. Qayta urinib ko\'ring.')) + aiRemainingNote(data));
        }
    } catch (e) {
        console.error('Vision backend error:', e);
        const isRu2 = (currentLang === 'ru');
        appendAIMessage(isRu2 ? '\u26a0\ufe0f Сервер временно недоступен. Попробуйте через минуту.' : '\u26a0\ufe0f Server vaqtincha javob bermayapti. Bir daqiqadan keyin qayta urinib ko\'ring.');
    }
}

function generateAIResponse(query, imageBase64) {
    if (imageBase64) {
        callRealVisionBackend(query, imageBase64);
        return;
    }
    callRealTextBackend(query);
    return;

    const child = childrenDatabase[currentChildKey];
    const qLower = (query || "").toLowerCase();
    const isRu = (currentLang === 'ru');
    let responseText = "";

    const ragMatch = searchDtsKnowledge(query, null);

    if (imageBase64) {
        if (isRu) {
            responseText = `
                <b>📷 Вывод по анализу задания:</b><br>
                Загруженное фото школьного задания проанализировано. Рекомендация для <b>${child?.name_ru || child?.name || 'ребёнка'} (${child?.grade || 5}-класс)</b>:<br>
                • <b>Правило:</b> Закрепите теоретическое понятие на практических примерах в течение 10 минут.<br>
                • <b>Закрепление:</b> Решите 2-3 упражнения самостоятельно и проверьте балл в e-Maktab! 🌟
            `;
        } else {
            responseText = `
                <b>📷 Vazifa / Rasm Tahlili Xulosasi:</b><br>
                Yuklangan darslik topshirig'i tahlil qilindi. <b>${child?.name || 'Farzandingiz'} (${child?.grade || 5}-sinf)</b> uchun ushbu darslik mavzusini o'zlashtirish bo'yicha yo'riqnoma:<br>
                • <b>Asosiy qoida:</b> Mavzuning nazariy tushunchasini 10 daqiqa amaliy misollar orqali ko'rib chiqing.<br>
                • <b>Mustahkamlash:</b> Darslikdagi 2-3 ta topshiriqni mustaqil yechishga yo'naltiring va 100 ballik e-Maktab ko'rsatkichini qayd eting! 🌟
            `;
        }
    } else if (ragMatch) {
        responseText = `
            <b>📚 Darslik Tahlili (${ragMatch.grade}-sinf ${ragMatch.subject}, ${ragMatch.page}-bet):</b><br>
            • <b>Mavzu:</b> ${ragMatch.chapter}<br>
            • <b>DTS Standarti:</b> ${ragMatch.rule}<br>
            ${ragMatch.formula ? `• <b>Asosiy formula:</b> <code>${ragMatch.formula}</code><br>` : ''}
            💡 <i>Farzandingizga ushbu mavzu bo'yicha e-Maktabda 100 ball to'plashida yordam bering!</i>
        `;
    } else if (qLower.includes("reels") || qLower.includes("short") || qLower.includes("video") || qLower.includes("insta") || qLower.includes("youtube") || qLower.includes("видео")) {
        if (isRu) {
            responseText = `
                <b>🎬 Анализ просмотренных Reels и видео:</b><br>
                Точные данные по видеоконтенту для <b>${child?.name_ru || child?.name || 'ребёнка'} (${child?.grade || 5}-класс)</b>:<br><br>
                📊 <b>Распределение по темам:</b><br>
                • <b>💻 Образование и IT (Python, Робототехника, Языки):</b> 45% (Полезно)<br>
                • <b>🔬 Научные опыты и Логические задачи:</b> 25% (Положительно)<br>
                • <b>🎮 Развлечения и Игры:</b> 30% (В норме)<br><br>
                💡 <b>Рекомендация:</b> Чтобы алгоритм чаще рекомендовал обучающие видео, подпишитесь на полезные каналы по школьным предметам.
            `;
        } else {
            responseText = `
                <b>🎬 Ko'rilayotgan Reels va Video Kontent Tahlili:</b><br>
                Farzandingiz <b>${child?.name || 'Farzandingiz'} (${child?.grade || 5}-sinf)</b> tomosha qilayotgan Reels / Shorts videolari bo'yicha aniq ma'lumotlar:<br><br>
                📊 <b>Mavzular taqsimoti:</b><br>
                • <b>💻 Ta'limiy & IT (Python, Robototexnika, Ingliz tili):</b> 45% (Foydali va rivojlantiruvchi)<br>
                • <b>🔬 Ilmiy tajribalar & Mantiqiy jumboqlar:</b> 25% (Ijobiy tendensiya)<br>
                • <b>🎮 Ko'ngilochar va o'yin strimlari:</b> 30% (Me'yorida)<br><br>
                💡 <b>Tavsiya:</b> Algoritm ko'proq ta'limiy videolarni tavsiya qilishi uchun fanlar bo'yicha foydali kanallarga obuna bo'lishni yo'lga qo'ying.
            `;
        }
    } else if (qLower.includes("qiziqish") || qLower.includes("fan") || qLower.includes("dars") || qLower.includes("учеб") || qLower.includes("интерес")) {
        if (isRu) {
            responseText = `
                <b>📚 Усвоение предметов и повышение интереса:</b><br>
                Методы закрепления школьных предметов госстандарта (DTS) для <b>${child?.name_ru || child?.name || 'ребёнка'} (${child?.grade || 5}-класс)</b>:<br>
                • <b>Практический подход:</b> Изучение математики и естественных наук через графические примеры и опыты гораздо эффективнее.<br>
                • <b>Аналитика:</b> Совместно просматривайте показатели 100 баллов в разделе e-Maktab.
            `;
        } else {
            responseText = `
                <b>📚 Darslarni O'zlashtirish va Qiziqishni Oshirish:</b><br>
                <b>${child?.name || 'Farzandingiz'} (${child?.grade || 5}-sinf)</b> uchun Davlat ta'lim standarti fanlarini mustahkamlash usullari:<br>
                • <b>Amaliy yondashuv:</b> Matematika va tabiiy fanlarni grafik misollar va tajribalar orqali o'rganish samaraliroq.<br>
                • <b>Haftalik tahlil:</b> e-Maktab bo'limidagi 100 ballik ko'rsatkichlarni birgalikda ko'rib, yuqori natijalarni qayd etib boring.
            `;
        }
    } else {
        if (isRu) {
            responseText = `
                <b>💡 Информация:</b> Расписание уроков, оценки 100 баллов, онлайн-локация и заряд батареи <b>${child?.name_ru || child?.name || 'ребёнка'}</b> под постоянным контролем. Вы можете задать любой вопрос по предметам или лимитам.
            `;
        } else {
            responseText = `
                <b>💡 Ma'lumot:</b> Farzandingiz <b>${child?.name || 'Farzandingiz'} (${child?.grade || 5}-sinf)</b> ning dars jadvali, 100 ballik baholari, jonli joylashuvi va batareya ko'rsatkichlari doimiy nazorat ostida. Har qanday fan, video tahlili yoki limitlar bo'yicha savolingizni yozishingiz mumkin.
            `;
        }
    }

    appendAIMessage(responseText);
}

// Ovoz Yozish (Voice Recording)
function toggleVoiceRecording() {
    isRecordingVoice = !isRecordingVoice;
    const btn = document.getElementById('voiceRecordBtn');
    const status = document.getElementById('voiceRecordingStatus');

    if (isRecordingVoice) {
        if (btn) btn.classList.add('recording');
        if (status) status.classList.remove('hidden');
    } else {
        stopAndSendVoice();
    }
}

function stopAndSendVoice() {
    isRecordingVoice = false;
    const btn = document.getElementById('voiceRecordBtn');
    const status = document.getElementById('voiceRecordingStatus');
    if (btn) btn.classList.remove('recording');
    if (status) status.classList.add('hidden');

    const voiceNoteText = (currentLang === 'ru')
        ? "🎙️ Голосовой вопрос: «Помоги решить задачу по математике на странице 42»"
        : "🎙️ Ovozli savol: «42-betdagi matematika misolini tushuntirib ber»";
    
    appendUserMessage(voiceNoteText, null);
    setTimeout(() => {
        generateAIResponse("fan dars", null);
    }, 800);
}

function appendUserMessage(text, imageBase64) {
    const chat = document.getElementById('aiChatContainer') || document.getElementById('aiChatThread');
    if (!chat) return;
    let imgHtml = imageBase64 ? `<img src="${imageBase64}" class="w-32 h-32 object-cover rounded-xl mb-1.5 border border-white/20">` : "";
    const msg = document.createElement('div');
    msg.className = "flex justify-end";
    msg.innerHTML = `
        <div class="bg-emerald-500 text-white rounded-2xl rounded-tr-sm p-3 max-w-[85%] text-xs shadow-md">
            ${imgHtml}
            ${text ? `<div>${escapeHtml(text)}</div>` : ""}
        </div>
    `;
    chat.appendChild(msg);
    chat.scrollTop = chat.scrollHeight;
}

function appendAIMessage(htmlContent, hisobot) {
    const chat = document.getElementById('aiChatContainer') || document.getElementById('aiChatThread');
    if (!chat) return;
    const msg = document.createElement('div');
    msg.className = "flex gap-2.5 max-w-[90%]";
    msg.innerHTML = `
        <div class="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-sm flex-shrink-0">
            🤖
        </div>
        <div class="glass-card p-3 rounded-2xl rounded-tl-sm text-xs text-slate-200 leading-relaxed shadow-md">
            ${htmlContent}
        </div>
    `;
    if (hisobot) aiShikoyatQosh(msg.lastElementChild, hisobot);
    chat.appendChild(msg);
    chat.scrollTop = chat.scrollHeight;
    return msg;
}

// ============================================================================
// 8. SUBPAGE, MAVZU VA LOKATSIYA BOSHQARUVI
// ============================================================================
function setTheme(themeName) {
    currentTheme = themeName || 'tong';
    localStorage.setItem('app_theme_v2', currentTheme);
    document.body.setAttribute('data-theme', currentTheme);
    document.querySelectorAll('.theme-card').forEach(c => c.classList.remove('active'));
    const activeCard = document.querySelector(`[data-theme-name="${currentTheme}"]`);
    if (activeCard) activeCard.classList.add('active');
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => {
        t.classList.remove('active');
        t.classList.add('hidden');
    });
    document.querySelectorAll('#parentBottomNav .nav-btn').forEach(b => b.classList.remove('active'));

    const targetTab = document.getElementById(tabId);
    const targetBtn = document.getElementById(`nav-${tabId}`);

    if (targetTab) {
        targetTab.classList.remove('hidden');
        targetTab.classList.add('active');
    }
    if (targetBtn) targetBtn.classList.add('active');
    // Pastki panelda 3 bo'lim qoldi: AI murabbiy va O'yinlar "Farzand"
    // ichida ochiladi — o'shanda "Farzand" tugmasi yonib tursin.
    if (tabId === 'tab-ai' || tabId === 'tab-games') {
        const farzand = document.getElementById('nav-tab-extras');
        if (farzand) farzand.classList.add('active');
    }

    if (tabId === 'tab-ai' && typeof renderParentAdvice === 'function') renderParentAdvice();
    if (tabId === 'tab-extras') renderParentExtras();
    // Ulangan qurilmalar ro'yxati sozlamalar bo'limida — har ochilganda
    // yangilanadi, chunki qurilma istalgan payt ulanishi mumkin.
    if (tabId === 'tab-settings') { renderDevices(); renderCoParents(); }
    if (tabId === 'tab-home') maybeShowOnboarding();
    if (tabId === 'tab-games') mountGamesInto('parentGamesHost');

    if (tabId === 'tab-radar') {
        setTimeout(() => {
            initRadarMap();
            if (mapInstance) mapInstance.invalidateSize();
        }, 150);
        renderRadarStatus();
        setTimeout(renderDayRoute, 400);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================================================
// BOLA JOYLASHUVI — Mini App ichidan.
//
// Telegram'ning 📎 menyusi orqali jonli joylashuv ulashish faqat TELEFONDAGI
// mijozda mavjud: Desktop'da "Joylashuv" bandi yo'q, Mini App ichida esa 📎
// tugmasining o'zi yo'q. Shu sababli bolaga "📎 ni bos" deyish ko'p holatda
// bajarib bo'lmaydigan ko'rsatma edi.
//
// Mini App'ning o'z LocationManager'i esa har joyda ishlaydi. U JONLI
// kuzatuvni almashtirmaydi — bitta nuqta beradi — lekin ruxsat bir marta
// so'raladi, keyin panel har ochilganda nuqta o'zi saqlanadi.
// ============================================================================

let locationManagerReady = false;

function initLocationManager() {
    return new Promise((resolve) => {
        const lm = tg && tg.LocationManager;
        if (!lm || typeof lm.init !== 'function') { resolve(false); return; }
        if (lm.isInited) { locationManagerReady = true; resolve(true); return; }
        try {
            lm.init(() => { locationManagerReady = true; resolve(true); });
        } catch (e) {
            console.error('LocationManager init:', e);
            resolve(false);
        }
        // Eski mijozda callback umuman chaqirilmasligi mumkin — kutib
        // qolmaslik uchun qisqa muddatdan keyin baribir davom etamiz.
        setTimeout(() => resolve(locationManagerReady), 3000);
    });
}

function getTelegramLocation() {
    return new Promise((resolve) => {
        const lm = tg && tg.LocationManager;
        if (!lm || typeof lm.getLocation !== 'function') { resolve(null); return; }
        let done = false;
        try {
            lm.getLocation((loc) => { done = true; resolve(loc || null); });
        } catch (e) {
            console.error('getLocation:', e);
            resolve(null);
            return;
        }
        setTimeout(() => { if (!done) resolve(null); }, 12000);
    });
}

/**
 * Brauzerdan joylashuv — VAQT BELGISI bilan.
 *
 * Telegram'ning LocationManager'i keshdagi nuqtani qaytarishi mumkin va
 * uning qachon o'lchanganini AYTMAYDI. Shuning uchun avval brauzerning o'z
 * geolokatsiyasini so'raymiz: u `maximumAge: 0` bilan yangi o'lchov beradi
 * va `timestamp` qaytaradi, ya'ni nuqtaning haqiqiy yoshini bilamiz.
 * Ruxsat berilmasa yoki ishlamasa — Telegram yo'liga qaytamiz.
 */
function getBrowserLocation() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) { resolve(null); return; }
        let done = false;
        try {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    done = true;
                    resolve({
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        horizontal_accuracy: pos.coords.accuracy || null,
                        recordedAt: pos.timestamp || Date.now(),
                    });
                },
                () => { done = true; resolve(null); },
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
            );
        } catch (e) {
            resolve(null);
            return;
        }
        setTimeout(() => { if (!done) resolve(null); }, 13000);
    });
}

/**
 * Joylashuvni serverga yuboradi.
 * reason: 'auto' (panel ochilganda, jim), 'manual', 'arrived', 'asked'.
 */
async function sendMyLocation(reason) {
    const out = document.getElementById('childLocationResult');
    const silent = (reason === 'auto');
    const say = (t) => { if (out && !silent) out.textContent = t; };

    const ok = await initLocationManager();
    const lm = tg && tg.LocationManager;

    if (!ok || (lm && lm.isLocationAvailable === false)) {
        // Eski Telegram: imkoniyat yo'q. Bu xato emas, shuning uchun
        // bolani ayblamaymiz — nima qilishni aytamiz.
        if (!silent) {
            say("Telegram'ingiz eski bo'lgani uchun ilova ichidan joylashuv yuborib bo'lmaydi. Telegram'ni yangilang yoki pastdagi ko'rsatmadan foydalaning.");
        }
        return null;
    }

    say('📍 Joylashuv aniqlanmoqda...');
    // Avval brauzer (vaqt belgisi bor, kesh ishlatmaydi), bo'lmasa Telegram.
    const loc = (await getBrowserLocation()) || (await getTelegramLocation());

    if (!loc) {
        if (!silent) {
            const denied = lm && lm.isAccessGranted === false && lm.isAccessRequested;
            say(denied
                ? "Joylashuvga ruxsat berilmagan. Sozlamalardan ruxsat bering."
                : "Joylashuvni aniqlab bo'lmadi. Ochiq joyda qayta urinib ko'ring.");
            if (denied && lm && typeof lm.openSettings === 'function') lm.openSettings();
        }
        return null;
    }

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'child_report_location',
                lat: loc.latitude,
                lng: loc.longitude,
                accuracyM: loc.horizontal_accuracy || null,
                // Brauzer yo'li haqiqiy o'lchov vaqtini beradi; Telegram
                // yo'li bermaydi — u holda server "hozir" deb hisoblaydi.
                recordedAt: loc.recordedAt || null,
                reason: reason || 'manual'
            })
        });
        const d = await resp.json();
        if (!d.ok) { say(d.error || "Yuborib bo'lmadi."); return null; }

        if (!silent) {
            const zona = (d.alerts || []).map(a => a.message).join(' · ');
            say(reason === 'arrived'
                ? '✅ Ota-onangga "yetib keldim" deb yuborildi.' + (zona ? ' (' + zona + ')' : '')
                : '✅ Joylashuving yuborildi.' + (zona ? ' (' + zona + ')' : ''));
            if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
        }
        return d;
    } catch (e) {
        console.error('child_report_location:', e);
        say('Server javob bermadi.');
        return null;
    }
}

/** Jonli kuzatuv ko'rsatmasi. Mini App ichida 📎 yo'q, shuning uchun
 *  bolani suhbat oynasiga qaytarish kerak — u yerda 📎 bor. */
function openLiveLocationGuide() {
    const msg =
        "🛰️ Jonli kuzatuvni yoqish\n\n" +
        "MUHIM: buni ilova ichidan emas, botning SUHBAT oynasidan qilish kerak — " +
        "📎 tugmasi faqat o'sha yerda bo'ladi. Telefonda ishlaydi, kompyuterda yo'q.\n\n" +
        "1. Bu oynani yop\n" +
        "2. @qalqon_aibot suhbatida pastdagi 📎 ni bos\n" +
        "3. «Joylashuv» ni tanla\n" +
        "4. «Jonli joylashuvni ulashish» ni bos\n" +
        "5. Muddatni tanla\n\n" +
        "Yopamizmi?";
    const go = () => { if (tg && tg.close) tg.close(); };
    if (tg && tg.showConfirm) tg.showConfirm(msg, (yes) => { if (yes) go(); });
    else if (confirm(msg)) go();
}

// ============================================================================
// BALL DO'KONI (farzand) va SOVG'ALAR RO'YXATI (ota-ona)
//
// Ball Pro'ga almashtirilmaydi — Pro'ni ota-ona sotib oladi. Bola ballni
// o'zi his qiladigan narsaga sarflaydi. Narx, balans va egalik SERVERDA:
// bu yerdagi kod faqat ko'rsatadi, mijozdagi sonni o'zgartirish hech narsa
// bermaydi.
// ============================================================================

const RARITY_STYLE = {
    oddiy: { ring: 'border-slate-500/60', bg: 'from-slate-700/40 to-slate-900/60', text: 'text-slate-200' },
    noyob: { ring: 'border-sky-400/70', bg: 'from-sky-600/30 to-indigo-900/60', text: 'text-sky-200' },
    afsonaviy: { ring: 'border-amber-400/80', bg: 'from-amber-500/35 to-rose-900/60', text: 'text-amber-200' }
};

let shopState = null;
let shopTab = 'gifts';

/** O'yin qulflari internetsiz ham ishlashi uchun oxirgi holat eslab qolinadi. */
function rememberOwnedGames(items) {
    const owned = (items || []).filter(i => i.kind === 'game' && i.owned).map(i => i.gameId);
    const locked = (items || []).filter(i => i.kind === 'game').map(i => ({ id: i.gameId, price: i.price, key: i.key }));
    try { localStorage.setItem('qalqon_games', JSON.stringify({ owned, locked })); } catch (e) {}
}

/** Ball evaziga ochiladigan o'yinlar. Server ro'yxati bo'lmasa — standart. */
function paidGames(st) {
    if (st === undefined) {
        try { st = JSON.parse(localStorage.getItem('qalqon_games') || 'null'); } catch (e) { st = null; }
    }
    return (st && st.locked && st.locked.length) ? st.locked : [
        { id: 'race', price: 200, key: 'game_race' },
        { id: 'g2048', price: 200, key: 'game_g2048' },
        { id: 'tower', price: 250, key: 'game_tower' }
    ];
}

function gameLockInfo(gameId) {
    if (currentAppRole !== 'child') return null;
    let st = null;
    try { st = JSON.parse(localStorage.getItem('qalqon_games') || 'null'); } catch (e) {}
    // Holat hali kelmagan bo'lsa ham pullik o'yinlar qulf ko'rinadi.
    const locked = paidGames(st);
    const owned = (st && st.owned) || [];
    const l = locked.find(x => x.id === gameId);
    if (!l || owned.includes(gameId)) return null;
    return l;
}

async function loadShop() {
    const resp = await fetch(QALQON_BOT_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'shop_status' })
    });
    const d = await resp.json();
    if (!d.ok) throw new Error(d.error || 'shop_status');
    shopState = d;
    rememberOwnedGames(d.items);
    return d;
}

async function openShop(tab) {
    if (tab) shopTab = tab;
    openSubpage('modal-shop');
    document.querySelectorAll('#shopTabs .shop-tab').forEach(b => {
        const on = b.dataset.tab === shopTab;
        b.classList.toggle('bg-amber-500/25', on);
        b.classList.toggle('border-amber-500/60', on);
        b.classList.toggle('text-amber-100', on);
    });
    const body = document.getElementById('shopBody');
    if (!shopState && body) body.innerHTML = '<div class="text-[11px] text-slate-400 p-3">Yuklanmoqda...</div>';
    try {
        await loadShop();
    } catch (e) {
        console.error('shop_status:', e);
        // Faqat haqiqiy tarmoq xatosida "internet" deymiz; server sababini
        // aytgan bo'lsa — o'sha sababni ko'rsatamiz.
        const offline = !e || !e.message || /fetch|network/i.test(e.message);
        if (body) body.innerHTML = '<div class="text-[11px] text-rose-300 p-3">' +
            (offline ? "Do'kon yuklanmadi. Internetni tekshirib, qayta och." : escapeHtml(e.message)) + '</div>';
        return;
    }
    renderShop();
}

function shopBtn(label, onclick, enabled, tone) {
    const cls = enabled
        ? (tone === 'owned'
            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-100'
            : 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-500/50 text-amber-100')
        : 'bg-slate-800/70 border-slate-700 text-slate-500';
    return `<button ${enabled ? `onclick="${onclick}"` : 'disabled'} class="shrink-0 px-3 py-1.5 rounded-xl border text-[10px] font-bold transition ${cls}">${label}</button>`;
}

function shopRow(emoji, title, desc, right) {
    return `<div class="p-3 rounded-2xl bg-slate-900/70 border border-slate-700 flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-slate-950/80 border border-slate-700 flex items-center justify-center text-2xl shrink-0">${emoji}</div>
        <div class="flex-1 min-w-0">
            <div class="text-xs font-bold text-white">${title}</div>
            <div class="text-[10px] text-slate-400">${desc}</div>
        </div>
        ${right}
    </div>`;
}

function renderShop() {
    const d = shopState;
    const body = document.getElementById('shopBody');
    if (!d || !body) return;
    const bal = document.getElementById('shopBalance');
    if (bal) bal.textContent = d.available + ' ball';
    const can = price => d.available >= price;
    let html = '';

    if (shopTab === 'gifts') {
        html += `<div class="text-[10px] text-slate-400 leading-relaxed p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
            Bu sovg'alarni <b>ota-onang</b> belgilagan. So'raganingda botda tasdiqlaydi — shunda ball yechiladi.</div>`;
        for (const p of d.pendingGifts || []) {
            html += shopRow(escapeHtml(p.emoji || '🎁'), escapeHtml(p.title), `${p.price} ball · ota-onang javobini kutyapmiz`,
                '<span class="text-[10px] font-bold text-amber-300 shrink-0">⏳</span>');
        }
        const pendingIds = new Set((d.pendingGifts || []).map(p => p.item_id));
        const gifts = (d.gifts || []).filter(g => !pendingIds.has(g.id));
        if (!gifts.length && !(d.pendingGifts || []).length) {
            html += `<div class="p-4 rounded-2xl bg-slate-900/70 border border-slate-700 text-center space-y-1">
                <div class="text-2xl">🎁</div>
                <div class="text-[11px] text-slate-300">Ota-onang hali sovg'a qo'shmagan.</div>
                <div class="text-[10px] text-slate-500">Unga ayt: panelda "Ball tizimi" → "Sovg'alar ro'yxati".</div>
            </div>`;
        }
        for (const g of gifts) {
            html += shopRow(escapeHtml(g.emoji || '🎁'), escapeHtml(g.title), `${g.price} ball`,
                shopBtn(can(g.price) ? "So'rash" : `${g.price}`, `requestGift('${g.id}')`, can(g.price)));
        }
    }

    if (shopTab === 'cards') {
        const box = d.cardBox;
        const r = box.rarities;
        html += `<div class="p-4 rounded-2xl bg-gradient-to-br from-violet-600/25 to-fuchsia-900/40 border border-violet-500/50 text-center space-y-2">
            <div class="text-4xl">🎁</div>
            <div class="text-xs font-bold text-white">Karta qutisi</div>
            <div class="text-[10px] text-slate-300">Har karta raqamlangan va soni cheklangan — butun ilova bo'yicha.</div>
            <div class="text-[10px] text-slate-400">Oddiy ${r.oddiy.chance}% · <span class="text-sky-300">Noyob ${r.noyob.chance}%</span> · <span class="text-amber-300">Afsonaviy ${r.afsonaviy.chance}%</span></div>
            <button ${can(box.price) ? 'onclick="openCardBox()"' : 'disabled'} id="cardBoxBtn" class="w-full py-2 rounded-xl border text-[11px] font-bold ${can(box.price) ? 'bg-violet-500/30 hover:bg-violet-500/40 border-violet-400/60 text-violet-100' : 'bg-slate-800/70 border-slate-700 text-slate-500'}">
                ${can(box.price) ? `Ochish — ${box.price} ball` : `${box.price} ball kerak`}
            </button>
        </div>`;
        const mine = {};
        for (const c of d.myCards || []) (mine[c.card_key] = mine[c.card_key] || []).push(c.serial);
        const have = Object.keys(mine).length;
        html += `<div class="text-[11px] font-bold text-slate-200 pt-1">Kolleksiyam: ${have} / ${d.cardCatalog.length}</div>`;
        html += '<div class="grid grid-cols-3 gap-2">';
        for (const c of d.cardCatalog) {
            const st = RARITY_STYLE[c.rarity] || RARITY_STYLE.oddiy;
            const serials = mine[c.key];
            html += serials
                ? `<div class="p-2 rounded-xl border-2 ${st.ring} bg-gradient-to-br ${st.bg} text-center">
                    <div class="text-2xl">${c.emoji}</div>
                    <div class="text-[9px] font-bold ${st.text} leading-tight mt-1">${escapeHtml(c.title)}</div>
                    <div class="text-[9px] text-slate-300 font-mono">#${String(Math.min(...serials)).padStart(3, '0')}${serials.length > 1 ? ' ×' + serials.length : ''}</div>
                    <div class="text-[8px] text-slate-500">${c.minted} / ${c.supply}</div>
                  </div>`
                : `<div class="p-2 rounded-xl border border-slate-800 bg-slate-900/50 text-center opacity-60">
                    <div class="text-2xl grayscale">❔</div>
                    <div class="text-[9px] text-slate-500 leading-tight mt-1">${escapeHtml(c.title)}</div>
                    <div class="text-[8px] text-slate-600">${c.minted} / ${c.supply}</div>
                  </div>`;
        }
        html += '</div>';
    }

    if (shopTab === 'badge' || shopTab === 'companion') {
        if (shopTab === 'badge') {
            html += '<div class="text-[10px] text-slate-400">Yorliq bo\'ring yonida, isming oldida ko\'rinadi. Bittasini kiyasan.</div>';
            for (const b of d.earnedBadges || []) {
                html += shopRow(b.emoji, escapeHtml(b.title), b.earned ? 'Ishlab topding!' : `Faqat ishlab topiladi — ${b.need} kun ketma-ket dars`,
                    `<span class="text-[10px] font-bold ${b.earned ? 'text-emerald-300' : 'text-slate-500'} shrink-0">${b.earned ? '✅' : '🔒'}</span>`);
            }
        } else {
            html += '<div class="text-[10px] text-slate-400">Bo\'ring kiyadi — bitta buyum bir vaqtda.</div>';
        }
        for (const it of d.items.filter(i => i.kind === shopTab)) {
            const right = it.owned
                ? shopBtn(it.equipped ? '✅ Kiyilgan' : 'Kiyish', `equipShopItem('${it.key}')`, true, 'owned')
                : shopBtn(can(it.price) ? `${it.price} ball` : `🔒 ${it.price}`, `buyShopItem('${it.key}')`, can(it.price));
            html += shopRow(it.emoji, escapeHtml(it.title), escapeHtml(it.desc), right);
        }
    }

    if (shopTab === 'extra') {
        for (const it of d.items.filter(i => i.kind === 'game' || i.kind === 'boost')) {
            const desc = it.kind === 'boost'
                ? `${escapeHtml(it.desc)}${d.aiBoostToday ? ` · bugun +${d.aiBoostToday} olingan` : ''}`
                : escapeHtml(it.desc);
            const right = it.owned
                ? shopBtn('✅ Ochiq', `closeSubpage(); openSubpage('modal-games'); renderGamesGrid();`, true, 'owned')
                : shopBtn(can(it.price) ? `${it.price} ball` : `🔒 ${it.price}`, `buyShopItem('${it.key}')`, can(it.price));
            html += shopRow(it.emoji, escapeHtml(it.title), desc, right);
        }
    }

    body.innerHTML = html;
}

function showShopReveal(html) {
    const ov = document.getElementById('shopRevealOverlay');
    const body = document.getElementById('shopRevealBody');
    if (!ov || !body) return;
    body.innerHTML = html + '<div class="text-[10px] text-slate-500 pt-2">Yopish uchun bos</div>';
    ov.classList.remove('hidden');
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
}

function closeShopReveal() {
    const ov = document.getElementById('shopRevealOverlay');
    if (ov) ov.classList.add('hidden');
}

function shopConfirm(text, onYes) {
    if (tg && tg.showConfirm) tg.showConfirm(text, ok => { if (ok) onYes(); });
    else if (confirm(text)) onYes();
}

function shopAlert(text) {
    if (tg && tg.showAlert) tg.showAlert(text); else alert(text);
}

async function shopCall(body) {
    const resp = await fetch(QALQON_BOT_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return resp.json();
}

function buyShopItem(key) {
    const it = shopState && shopState.items.find(i => i.key === key);
    if (!it) return;
    shopConfirm(`${it.emoji} ${it.title} — ${it.price} ball.\n\nSotib olasanmi?`, async () => {
        try {
            const r = await shopCall({ type: 'shop_buy', itemKey: key });
            if (!r.ok) { shopAlert(r.error || "Sotib olib bo'lmadi."); return; }
            const extra = it.kind === 'game' ? "O'yinlar bo'limida ochildi."
                : it.kind === 'boost' ? "AI do'stingga bugun yana 10 ta savol bera olasan."
                : "Darhol kiyildi.";
            showShopReveal(`<div class="text-6xl">${it.emoji}</div>
                <div class="text-sm font-black text-white">${escapeHtml(it.title)}</div>
                <div class="text-[11px] text-slate-300">${extra}</div>`);
            await loadShop();
            renderShop();
            renderTimeBank();
        } catch (e) {
            console.error('shop_buy:', e);
            shopAlert('Server javob bermadi.');
        }
    });
}

async function equipShopItem(key) {
    try {
        const r = await shopCall({ type: 'shop_equip', itemKey: key });
        if (!r.ok) { shopAlert(r.error || "Bo'lmadi."); return; }
        await loadShop();
        renderShop();
        renderTimeBank();
    } catch (e) {
        console.error('shop_equip:', e);
    }
}

async function openCardBox() {
    const btn = document.getElementById('cardBoxBtn');
    if (btn) { btn.disabled = true; btn.textContent = '🎁 Ochilmoqda...'; }
    try {
        const r = await shopCall({ type: 'shop_open_box' });
        if (!r.ok) { shopAlert(r.error || "Ochib bo'lmadi."); return; }
        const c = r.card;
        const st = RARITY_STYLE[c.rarity] || RARITY_STYLE.oddiy;
        showShopReveal(`<div class="mx-auto w-48 p-5 rounded-3xl border-4 ${st.ring} bg-gradient-to-br ${st.bg} space-y-2">
                <div class="text-[10px] font-black uppercase tracking-widest ${st.text}">${escapeHtml(c.rarityLabel)}</div>
                <div class="text-7xl">${c.emoji}</div>
                <div class="text-sm font-black text-white">${escapeHtml(c.title)}</div>
                <div class="font-mono text-lg font-black ${st.text}">#${String(c.serial).padStart(3, '0')}</div>
                <div class="text-[10px] text-slate-300">butun ilovada ${c.supply} ta</div>
            </div>`);
        await loadShop();
        renderShop();
        renderTimeBank();
    } catch (e) {
        console.error('shop_open_box:', e);
        shopAlert('Server javob bermadi.');
    } finally {
        if (btn) btn.disabled = false;
    }
}

/**
 * Qulfli o'yin bosilganda. Ilgari do'kon ochilardi va server javob
 * bermasa bola "internetni tekshir" degan yozuvni ko'rardi — holbuki gap
 * internetda emas, ball yetmasligida edi. Endi oyna serverga bog'liq emas:
 * narx va ball to'plash yo'llari darhol ko'rinadi, balans kelsa qo'shiladi.
 */
function showGameLock(gameId) {
    const stage = document.getElementById('gameStage');
    const grid = document.getElementById('gamesGrid');
    const intro = document.getElementById('gamesIntro');
    const lock = gameLockInfo(gameId);
    const g = (typeof GAMES !== 'undefined' ? GAMES : []).find(x => x.id === gameId) || { name: "O'yin", emoji: '🎮' };
    if (!stage || !lock) return;
    if (grid) grid.classList.add('hidden');
    if (intro) intro.classList.add('hidden');
    stage.classList.remove('hidden');

    const r = (timeBankInfo && timeBankInfo.rules) || {};
    const draw = () => {
        const have = shopState ? shopState.available : null;
        const enough = have != null && have >= lock.price;
        stage.innerHTML = `<div id="gameLockCard" class="p-4 rounded-2xl bg-slate-900/80 border border-amber-500/40 space-y-3 text-center">
            <div class="text-5xl">${g.emoji}</div>
            <div class="text-sm font-black text-white">🔒 ${escapeHtml(g.name)}</div>
            <div class="text-[11px] text-slate-300">Bu o'yin <b class="text-amber-300">${lock.price} ball</b> evaziga bir marta ochiladi — keyin doim sening.</div>
            ${have == null ? '' : enough
                ? `<div class="text-[11px] text-emerald-300">Senda ${have} ball bor — yetadi!</div>
                   <button id="gameUnlockBtn" onclick="unlockGame('${gameId}')" class="w-full py-2.5 rounded-xl bg-amber-500/30 hover:bg-amber-500/40 border border-amber-400/60 text-amber-50 text-xs font-bold">🔓 Ochish — ${lock.price} ball</button>`
                : `<div class="text-[11px] text-rose-300">Senda ${have} ball bor. Yana <b>${lock.price - have} ball</b> to'plash lozim.</div>`}
            <div class="text-left p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                <div class="text-[11px] font-bold text-slate-200">Zarur ballarni qanday to'plash mumkin:</div>
                <div class="text-[10px] text-slate-300">🎯 Fokus seansi + 3 savolga javob — <b>${r.minutes_per_focus ?? 10} ball</b> (kuniga 3 marta)</div>
                <div class="text-[10px] text-slate-300">🏫 Maktabga o'z vaqtida yetish — <b>${r.minutes_per_school_ontime ?? 20} ball</b></div>
                <div class="text-[10px] text-slate-300">📚 Uy vazifasi (ota-onang tasdiqlaydi) — <b>${r.minutes_per_homework ?? 15} ball</b></div>
                <div class="text-[9px] text-slate-500">Bir kunda ko'pi bilan ${r.daily_cap_minutes ?? 60} ball.</div>
            </div>
            <button onclick="closeGame()" class="w-full py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-200 text-[11px] font-bold">← O'yinlarga qaytish</button>
        </div>`;
    };
    draw();
    // Balans bilinmasa — jim olib kelamiz; kelmasa ham oyna ishlayveradi.
    loadShop().then(() => { if (document.getElementById('gameLockCard')) draw(); }).catch(() => {});
}

async function unlockGame(gameId) {
    const lock = gameLockInfo(gameId);
    const btn = document.getElementById('gameUnlockBtn');
    if (!lock) return;
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Ochilmoqda...'; }
    try {
        const r = await shopCall({ type: 'shop_buy', itemKey: lock.key });
        if (!r.ok && !/allaqachon/.test(r.error || '')) {
            shopAlert(r.noBalance ? "Ball yetmaydi — zarur ballarni to'plash lozim." : (r.error || "Ochib bo'lmadi."));
            if (btn) { btn.disabled = false; btn.textContent = `🔓 Ochish — ${lock.price} ball`; }
            return;
        }
        await loadShop();
        renderTimeBank();
        closeGame();
        openGame(gameId);
    } catch (e) {
        console.error('unlockGame:', e);
        shopAlert('Server javob bermadi.');
        if (btn) { btn.disabled = false; btn.textContent = `🔓 Ochish — ${lock.price} ball`; }
    }
}

function requestGift(id) {
    const g = shopState && (shopState.gifts || []).find(x => x.id === id);
    if (!g) return;
    shopConfirm(`${g.emoji} ${g.title} — ${g.price} ball.\n\nOta-onangga so'rov yuboraymi? Ular tasdiqlasa ball yechiladi.`, async () => {
        try {
            const r = await shopCall({ type: 'reward_request', itemId: id });
            if (!r.ok) { shopAlert(r.error || "Yuborib bo'lmadi."); return; }
            shopAlert("✅ So'roving ota-onangga yuborildi. Javob botga keladi.");
            await loadShop();
            renderShop();
        } catch (e) {
            console.error('reward_request:', e);
            shopAlert('Server javob bermadi.');
        }
    });
}

/** "Uy vazifam tayyor" — ota-onaga botda tasdiqlash tugmasi boradi. */
async function claimHomework() {
    const subject = prompt("Qaysi fan? (masalan: Matematika)") ;
    if (subject === null) return;
    // Mashq raqamlari — fokus savollari AYNAN shu mashqlardan tuziladi.
    const exercises = prompt("Qaysi mashqlar? (masalan: 39-40). Bilmasang, bo'sh qoldir.") || '';
    const note = prompt("Nima qilding? Qisqa yoz (ixtiyoriy)") || '';
    // Daftar surati — ota-ona tekshirishi uchun eng ishonchli dalil. Oila chatiga tushadi.
    const withPhoto = await new Promise(res => {
        const q = "📷 Daftaringni suratga olib qo'shasanmi? Ota-onang tekshirishi osonlashadi.";
        if (tg && tg.showConfirm) tg.showConfirm(q, ok => res(!!ok)); else res(confirm(q));
    });
    const photo = withPhoto && typeof pickImage === 'function' ? await pickImage() : null;
    const btn = document.getElementById('homeworkClaimBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Yuborilmoqda...'; }
    try {
        const r = await shopCall({ type: 'homework_claim', subject: subject.trim(), note: note.trim(), exercises: exercises.trim(), photo: photo || undefined });
        // Mashq darslikdan topilsa — fokus savollari aynan shundan bo'ladi.
        const matched = (r.matched || []).map(m => m.number + '-mashq').join(', ');
        shopAlert(r.ok
            ? ("✅ Ota-onangga yuborildi. Ular tekshirib tasdiqlasa, ball tushadi. Oila chatida ham ko'rinadi."
                + (matched ? `

📖 Darslikdan topildi: ${matched}. Fokus seansidan keyingi savollar shu mashqlardan bo'ladi.` : ''))
            : (r.error || "Yuborib bo'lmadi."));
    } catch (e) {
        console.error('homework_claim:', e);
        shopAlert('Server javob bermadi.');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = '📚 Uy vazifam tayyor'; }
    }
}

// ----------------------------------------------------------------------------
// FOKUS TEKSHIRUVI: 3 ta savol, har biriga 15 soniya.
//
// Vaqtni SERVER o'lchaydi — bu yerdagi taymer faqat ko'rsatkich. Bola
// ilovadan chiqsa (boshqa AI'dan javob qidirish uchun), savol darhol
// javobsiz yuboriladi. Sahifani yangilab qayta so'rash ham serverda
// noto'g'ri hisoblanadi.
// ----------------------------------------------------------------------------
async function runFocusCheck(sessionId) {
    const ov = document.getElementById('focusCheckOverlay');
    const qEl = document.getElementById('fcQuestion');
    const opts = document.getElementById('fcOptions');
    const fb = document.getElementById('fcFeedback');
    const prog = document.getElementById('fcProgress');
    const timerEl = document.getElementById('fcTimer');
    const bar = document.getElementById('fcBar');
    if (!ov) return null;
    ov.classList.remove('hidden');

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let final = null;

    try {
        while (!final) {
            const q = await shopCall({ type: 'focus_check_question', sessionId });
            if (!q.ok) { shopAlert(q.error || 'Savol kelmadi.'); break; }
            if (q.done) { final = q; break; }

            if (prog) prog.textContent = `Savol ${q.index + 1} / ${q.total}`;
            if (qEl) qEl.textContent = q.question.q;
            if (fb) fb.textContent = '';
            if (opts) {
                opts.innerHTML = q.question.a.map((a, i) =>
                    `<button data-i="${i}" class="fc-opt w-full text-left px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-white">${escapeHtml(a)}</button>`
                ).join('');
            }

            const choice = await new Promise(resolve => {
                let left = q.seconds;
                const started = Date.now();
                let done = false;
                const finish = v => {
                    if (done) return;
                    done = true;
                    clearInterval(iv);
                    document.removeEventListener('visibilitychange', onHide);
                    resolve(v);
                };
                const onHide = () => { if (document.hidden) finish(-1); };
                document.addEventListener('visibilitychange', onHide);
                const iv = setInterval(() => {
                    const passed = (Date.now() - started) / 1000;
                    left = Math.max(0, q.seconds - passed);
                    if (timerEl) timerEl.textContent = Math.ceil(left);
                    if (bar) bar.style.width = (left / q.seconds * 100) + '%';
                    if (left <= 0) finish(-1);
                }, 200);
                if (opts) opts.querySelectorAll('.fc-opt').forEach(b => {
                    b.onclick = () => finish(Number(b.dataset.i));
                });
            });

            if (opts) opts.querySelectorAll('.fc-opt').forEach(b => { b.disabled = true; });
            const a = await shopCall({ type: 'focus_check_answer', sessionId, choice });
            if (!a.ok) { shopAlert(a.error || 'Javob qabul qilinmadi.'); break; }

            if (opts) opts.querySelectorAll('.fc-opt').forEach(b => {
                const i = Number(b.dataset.i);
                if (i === a.correctIndex) b.classList.add('bg-emerald-600/40', 'border-emerald-400');
                else if (i === choice) b.classList.add('bg-rose-600/40', 'border-rose-400');
            });
            if (fb) {
                fb.textContent = (a.correct ? "✅ To'g'ri! " : a.timedOut || choice < 0 ? '⏰ Vaqt tugadi. ' : "❌ Noto'g'ri. ") + (a.why || '');
            }
            if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(a.correct ? 'success' : 'error');
            await sleep(1800);
            if (a.done) final = a;
        }
    } catch (e) {
        console.error('focus check:', e);
        shopAlert('Server javob bermadi.');
    } finally {
        ov.classList.add('hidden');
    }

    if (final) {
        let msg;
        if (!final.passed) {
            msg = `😕 ${final.total} ta savoldan ${final.correct} tasiga to'g'ri javob berding.\n\nBall uchun kamida 2 ta kerak. Keyingi seansda albatta chiqadi!`;
        } else if (final.awarded > 0) {
            msg = `🎉 Zo'r! ${final.correct} / ${final.total} to'g'ri.\n\n+${final.awarded} ball\n💰 Jami: ${final.balance} ball`;
        } else if (final.limitReached) {
            msg = `🎉 ${final.correct} / ${final.total} to'g'ri! Lekin bugun ${final.perDay} ta seans uchun ball olding — ertaga yana.\n\nLiga va jangda bu seans hisoblandi.`;
        } else {
            msg = `🎉 ${final.correct} / ${final.total} to'g'ri! Bugungi ball chegarasiga yetding (${final.dailyCap}).`;
        }
        shopAlert(msg);
        if (final.companion) renderCompanion(final.companion);
    }
    return final;
}

// ----------------------------------------------------------------------------
// OTA-ONA: sovg'alar ro'yxati
// ----------------------------------------------------------------------------
const GIFT_TEMPLATES = [
    { emoji: '🍕', title: 'Sevimli ovqat', price: 200 },
    { emoji: '🎬', title: 'Dam olish kuni kino', price: 400 },
    { emoji: '📱', title: '1 soat qo\'shimcha telefon', price: 150 },
    { emoji: '🏞', title: 'Oilaviy sayr — o\'zi tanlaydi', price: 600 },
    { emoji: '👫', title: 'Do\'stlarnikiga borish', price: 350 },
    { emoji: '🍦', title: 'Muzqaymoq', price: 80 },
    { emoji: '💰', title: '20 000 so\'m cho\'ntak puli', price: 1000 },
    { emoji: '🎮', title: 'Yangi o\'yinchoq yoki kitob', price: 1500 }
];

async function renderParentGifts() {
    const list = document.getElementById('parentGiftList');
    const tpl = document.getElementById('parentGiftTemplates');
    if (!list) return;
    try {
        const r = await shopCall({ type: 'reward_items_list' });
        const items = (r && r.items) || [];
        list.innerHTML = items.length
            ? items.map(i => `<div class="flex items-center gap-2 p-2 rounded-xl bg-slate-900/80 border border-slate-700">
                    <span class="text-lg">${escapeHtml(i.emoji)}</span>
                    <span class="flex-1 min-w-0 text-[11px] text-white truncate">${escapeHtml(i.title)}</span>
                    <span class="text-[11px] font-bold text-amber-300 shrink-0">${i.price} ball</span>
                    <button onclick="deleteParentGift('${i.id}')" class="text-[11px] text-rose-300 px-1.5 shrink-0">✕</button>
                </div>`).join('')
            : '<div class="text-[10px] text-slate-500 p-2 rounded-xl bg-slate-900/60 border border-slate-800">Hali sovg\'a yo\'q — pastdan qo\'shing.</div>';
        if (tpl) {
            const have = new Set(items.map(i => i.title));
            tpl.innerHTML = GIFT_TEMPLATES.filter(t => !have.has(t.title)).map((t, n) =>
                `<button onclick="addGiftTemplate(${GIFT_TEMPLATES.indexOf(t)})" class="px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-[10px] text-slate-200">${t.emoji} ${escapeHtml(t.title)} · ${t.price}</button>`
            ).join('');
        }
    } catch (e) {
        console.error('reward_items_list:', e);
    }
}

async function saveParentGift(emoji, title, price) {
    const r = await shopCall({ type: 'reward_item_save', emoji, title, price });
    if (!r.ok) { shopAlert(r.error || "Saqlab bo'lmadi."); return false; }
    await renderParentGifts();
    return true;
}

async function addGiftTemplate(i) {
    const t = GIFT_TEMPLATES[i];
    if (t) await saveParentGift(t.emoji, t.title, t.price);
}

async function addParentGift() {
    const btn = document.getElementById('giftAddBtn');
    const emoji = (document.getElementById('giftEmoji')?.value || '🎁').trim();
    const title = (document.getElementById('giftTitle')?.value || '').trim();
    const price = parseInt(document.getElementById('giftPrice')?.value, 10);
    if (btn) btn.disabled = true;
    try {
        if (await saveParentGift(emoji, title, price)) {
            document.getElementById('giftTitle').value = '';
            document.getElementById('giftPrice').value = '';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function deleteParentGift(id) {
    await shopCall({ type: 'reward_item_delete', id });
    renderParentGifts();
}

/** Taklif holati. Havola oila kodidan yasaladi, shuning uchun o'zgarmaydi. */
let referralState = null;

async function renderReferral() {
    const isChild = currentAppRole === 'child';
    const card = document.getElementById(isChild ? 'childReferralCard' : 'parentReferralCard');
    const stats = document.getElementById(isChild ? 'childReferralStats' : 'parentReferralStats');
    const sub = document.getElementById(isChild ? 'childReferralSub' : 'parentReferralSub');
    if (!card) return;

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'referral_status' })
        });
        const d = await resp.json();
        if (!d.ok) return;
        referralState = d;
        card.classList.remove('hidden');

        if (sub) {
            sub.textContent = isChild
                ? `Do'sting qo'shilsa — oilangga ${d.bonusDays} kun bepul Pro`
                : `Chaqirgan oilangiz farzandini ulasa — ikkalangizga ham ${d.bonusDays} kun Pro`;
        }
        if (stats) {
            // "Kutilmoqda" ni ham ko'rsatamiz: odam havolani yuborgan-u,
            // do'sti hali tasdiqdan o'tmagan bo'lsa, mukofot yo'qolgandek
            // tuyulmasligi kerak.
            const parts = [];
            parts.push(`✅ Qo'shilgan: <b>${d.joined}</b>`);
            if (d.pending > 0) parts.push(`⏳ Hali farzandini ulamagan: <b>${d.pending}</b>`);
            if (d.daysEarned > 0) parts.push(`⭐️ Yig'ilgan: <b>${d.daysEarned} kun Pro</b>`);
            stats.innerHTML = parts.join(' &nbsp;·&nbsp; ');
        }
    } catch (e) {
        console.error('referral_status error:', e);
    }
}

/** Taklif havolasini ulashish. Telegram'da bir bosishda ketadi. */
function shareReferralLink() {
    const d = referralState;
    if (!d || !d.link) {
        const msg = currentLang === 'ru'
            ? 'Ссылка ещё не готова, откройте панель заново.'
            : 'Havola hali tayyor emas, panelni qayta oching.';
        if (tg && tg.showAlert) tg.showAlert(msg); else alert(msg);
        return;
    }
    const ru = {
        child: 'Я тренирую внимание в Qalqon AI и растит своего волка 🐺 Присоединяйся — если родители зарегистрируются, нам обоим дадут ' + d.bonusDays + ' дней Pro!',
        parent: 'Qalqon AI — я знаю, где мой ребёнок, а он сам зарабатывает экранное время. Присоединяйтесь: нам обоим дадут ' + d.bonusDays + ' дней Pro.'
    };
    const text = currentLang === 'ru'
        ? (d.isChild ? ru.child : ru.parent)
        : (d.shareText || '');
    const url = 'https://t.me/share/url?url=' + encodeURIComponent(d.link) +
                '&text=' + encodeURIComponent(text);
    if (tg && tg.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, '_blank');
}

/**
 * Radar bo'limining ma'lumot qismi: har farzandning jonli holati, oxirgi
 * ma'lum nuqtasi va oxirgi 24 soatdagi "kirdi/chiqdi" hodisalari.
 *
 * Bularning hammasi Telegram xabari sifatida ham boradi, lekin xabar oqib
 * ketadi — ota-ona bir soatdan keyin "maktabga yetgan edimi?" deb qarasa,
 * uni chat tarixidan qidirishi kerak bo'lardi. Shuning uchun ayni o'sha
 * hodisalar panelda ham turadi.
 */
/**
 * Oilaga ulangan qurilmalar ro'yxati va ularni uzish.
 *
 * Nega kerak: ota-ona farzandining telefoniga nima ulanganini ko'ra
 * olmasdi. Bazada eski, o'chirib tashlangan ilovaning kaliti ham faol
 * qolib ketgan edi — ya'ni uzoq vaqt oldin uzilgan telefon hali ham
 * farzand nomidan ma'lumot yubora olardi, ota-ona esa bundan bexabar.
 *
 * Kuzatuv ilovasida bu shunchaki qulaylik emas: kim, qaysi telefondan va
 * qachondan beri ulangani ko'rinib turishi shart.
 */
// ============================================================================
// BIRINCHI KIRISH OQIMI (ota-ona)
// ============================================================================
//
// Yangi ota-ona kirgandan keyin panel BO'SH ochilardi: farzand yo'q,
// ma'lumot yo'q, nima qilish kerakligi aytilmagan. Google bilan kirganda
// bu ayniqsa yomon — hech qanday ro'yxatdan o'tish qadami bo'lmagani
// uchun odam to'g'ridan-to'g'ri bo'sh ekranga tushadi.
//
// Bundan ham muhimi: Google bilan ochilgan oilada Telegram bog'lanmagan
// bo'ladi, ya'ni SOS VA OGOHLANTIRISHLAR HECH QAYERGA BORMAYDI. Buni
// aytmaslik — eng xavfli jim qolish. Shuning uchun u birinchi qadam.
let onboardingKorsatilgan = false;

async function maybeShowOnboarding() {
    if (currentAppRole !== 'parent') return;
    const card = document.getElementById('onboardingCard');
    if (!card) return;

    let kids = 0;
    try {
        kids = Object.keys(childrenDatabase || {}).length;
    } catch (e) {}

    let tgUlangan = true;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'link_telegram_status' })
        });
        const d = await resp.json();
        if (d && d.ok) tgUlangan = !!d.linked;
    } catch (e) {
        // Bilolmasak, ogohlantirmaymiz: noto'g'ri xavotir ham zarar.
    }

    // Hammasi joyida bo'lsa kartani umuman ko'rsatmaymiz — "hammasi yaxshi"
    // degan doimiy blok panelni shovqinga aylantiradi.
    if (kids > 0 && tgUlangan) {
        card.classList.add('hidden');
        return;
    }

    const qadamlar = [];
    if (!tgUlangan) {
        qadamlar.push({
            n: 1,
            ogoh: true,
            sarlavha: 'Telegramni ulang',
            matn: "Shoshilinch xabarlar (SOS), xavfsiz hududdan chiqish va kunlik xulosa — hammasi Telegram orqali keladi. Ulanmaguncha ular <b>hech qayerga bormaydi</b>.",
            tugma: 'Telegramni ulash',
            amal: 'startTelegramLink()'
        });
    }
    if (kids === 0) {
        qadamlar.push({
            n: qadamlar.length + 1,
            ogoh: false,
            sarlavha: "Farzandingizni qo'shing",
            matn: "Farzand ismini kiriting — tizim bir martalik kod beradi. O'sha kodni uning telefonidagi Qalqon ilovasiga kiritasiz.",
            tugma: "Farzandni ulash — 2 daqiqa",
            amal: "qalqonUlashOch()"
        });
        qadamlar.push({
            n: qadamlar.length + 1,
            ogoh: false,
            sarlavha: "Ilovani farzand telefoniga o'rnating",
            matn: isNativeApp
                ? "Havolani farzand telefonida oching — Google Play'da Qalqon ochiladi."
                : "Havolani farzand telefonining brauzerida oching — fayl <b>.apk</b> bo'lib yuklanadi.",
            tugma: 'Yuklab olish havolasi',
            amal: 'copyApkLink()'
        });
    }

    card.classList.remove('hidden');
    card.innerHTML =
        '<div class="flex items-center gap-2">' +
            '<span class="text-lg">🚀</span>' +
            '<h3 class="text-xs font-black text-white">Boshlash uchun ' + qadamlar.length + ' qadam</h3>' +
        '</div>' +
        qadamlar.map(q =>
            '<div class="p-3 rounded-xl ' +
                (q.ogoh ? 'bg-amber-500/10 border border-amber-500/30' : 'bg-slate-900/60 border border-slate-800') +
                ' space-y-1.5">' +
                '<div class="flex items-center gap-2">' +
                    '<span class="w-5 h-5 rounded-full ' + (q.ogoh ? 'bg-amber-500/25 text-amber-200' : 'bg-slate-700 text-slate-200') +
                        ' flex items-center justify-center text-[10px] font-black">' + q.n + '</span>' +
                    '<span class="text-[11px] font-bold ' + (q.ogoh ? 'text-amber-100' : 'text-white') + '">' + q.sarlavha + '</span>' +
                '</div>' +
                '<p class="text-[10px] text-slate-300 leading-relaxed">' + q.matn + '</p>' +
                '<button onclick="' + q.amal + '" class="w-full py-2 rounded-lg ' +
                    (q.ogoh ? 'bg-amber-500 hover:bg-amber-600 text-slate-900' : 'bg-slate-800 hover:bg-slate-700 text-slate-100') +
                    ' text-[11px] font-bold transition">' + q.tugma + '</button>' +
            '</div>'
        ).join('');
    onboardingKorsatilgan = true;
}

/**
 * Telegramni oilaga bog'lash: panel kod oladi, ota-ona botda havolani
 * bosadi, bot uning Telegram ID'sini oilaga yozadi.
 */
async function startTelegramLink() {
    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'link_telegram_start' })
        });
        d = await resp.json();
    } catch (e) {
        d = null;
    }

    const ayt = (m) => { if (tg && tg.showAlert) tg.showAlert(m); else alert(m); };

    if (!d || !d.ok) { ayt("Aloqa yo'q. Qayta urinib ko'ring."); return; }
    if (d.alreadyLinked) {
        ayt('✅ Telegram allaqachon ulangan.');
        maybeShowOnboarding();
        return;
    }
    if (!d.deepLink) { ayt("Havola olinmadi. Qayta urinib ko'ring."); return; }

    // Yangi oynada ochamiz. Telegram ichida bo'lsak — Telegram'ning o'z
    // usuli bilan, aks holda oddiy havola.
    if (tg && tg.openTelegramLink) tg.openTelegramLink(d.deepLink);
    else window.open(d.deepLink, '_blank');

    ayt("Telegram ochildi. U yerda «Start» ni bosing — shundan keyin bu sahifaga qaytib, «Yangilash» ni bosing.");

    // Bog'langanini o'zimiz ham tekshirib turamiz: odam qaytganda karta
    // o'zgargan bo'lsin.
    let urinish = 0;
    const tekshir = setInterval(async () => {
        urinish++;
        if (urinish > 20) { clearInterval(tekshir); return; }
        try {
            const r = await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'link_telegram_status' })
            });
            const s = await r.json();
            if (s && s.ok && s.linked) {
                clearInterval(tekshir);
                maybeShowOnboarding();
                ayt('✅ Telegram ulandi. Endi shoshilinch xabarlar sizga keladi.');
            }
        } catch (e) {}
    }, 6000);
}

// Ro'yxat tugmalari shu massivlardagi tartib raqami bilan ishlaydi.
let qurilmaRoyxati = [];
let otaOnaRoyxati = [];

async function renderDevices() {
    const box = document.getElementById('devicesList');
    if (!box) return;
    if (currentAppRole !== 'parent') return;
    box.innerHTML = '<div class="text-[10px] text-slate-500">Yuklanmoqda...</div>';

    let d = null;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'list_devices' })
        });
        d = await resp.json();
    } catch (e) {
        box.innerHTML = '<div class="text-[10px] text-slate-500">Internet yo\'q — keyinroq urinib ko\'ring.</div>';
        return;
    }

    if (!d || !d.ok) {
        box.innerHTML = '<div class="text-[10px] text-slate-500">Ro\'yxatni olib bo\'lmadi.</div>';
        return;
    }

    const list = Array.isArray(d.devices) ? d.devices : [];
    qurilmaRoyxati = list;
    if (!list.length) {
        box.innerHTML = '<div class="text-[10px] text-slate-400 leading-relaxed">' +
            'Hali birorta qurilma ulanmagan.<br>' +
            '<span class="text-slate-500">Farzand telefoniga Qalqon ilovasini o\'rnatib, ' +
            'pastdagi bo\'limdan olingan kodni kiriting.</span></div>';
        return;
    }

    box.innerHTML = list.map((dev, i) => {
        const oxirgi = dev.lastSeenAt ? qachonBoldi(dev.lastSeenAt) : null;
        const ulangan = dev.pairedAt ? qachonBoldi(dev.pairedAt) : null;
        // Uzoq jim turgan qurilmani ajratib ko'rsatamiz: aynan shunday
        // yozuvlar eskirib qolgan, keraksiz ulanishlar bo'lib chiqadi.
        const jimSoat = dev.lastSeenAt
            ? (Date.now() - new Date(dev.lastSeenAt).getTime()) / 3600000
            : Infinity;
        const holat = jimSoat > 24
            ? '<span class="text-amber-300">⚠️ ' + (oxirgi ? oxirgi + ' aloqada bo\'lgan' : 'hech qachon aloqaga chiqmagan') + '</span>'
            : '<span class="text-emerald-300">🟢 ' + (oxirgi || 'hozir') + '</span>';
        return '' +
        '<div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">' +
            '<div class="flex items-center justify-between gap-2">' +
                '<div class="min-w-0">' +
                    '<div class="text-[11px] font-bold text-white truncate">' + escapeHtml(dev.childName) + '</div>' +
                    '<div class="text-[10px] text-slate-400 truncate">' + escapeHtml(dev.model) + '</div>' +
                '</div>' +
                // Ism onclick ichiga qo'yilmaydi: escapeHtml apostrofni &#39; qiladi,
                // brauzer esa uni qaytadan ' ga aylantirib, JS satrini sindirardi —
                // "O'g'iloy" ning tugmasi ishlamas, maxsus ism esa kod ishga tushirardi.
                '<button onclick="revokeDevice(qurilmaRoyxati[' + i + '].id, qurilmaRoyxati[' + i + '].childName)" ' +
                    'class="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-bold hover:bg-rose-500/25 transition">Uzish</button>' +
            '</div>' +
            '<div class="text-[10px] text-slate-500">' + holat +
                (ulangan ? ' · ' + ulangan + ' ulangan' : '') + '</div>' +
        '</div>';
    }).join('');
}

// ============================================================================
// OTA-ONALAR — onani (ikkinchi ota-onani) oilaga qo'shish.
// Server: coparent_list / coparent_invite_start / coparent_remove.
// ============================================================================

async function coParentCall(body) {
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return await resp.json();
    } catch (e) {
        return null;
    }
}

async function renderCoParents() {
    const box = document.getElementById('coParentList');
    const btn = document.getElementById('coParentInviteBtn');
    if (!box) return;
    if (currentAppRole !== 'parent') return;
    box.innerHTML = '<div class="text-[10px] text-slate-500">Yuklanmoqda...</div>';

    const d = await coParentCall({ type: 'coparent_list' });
    if (!d || !d.ok) {
        box.innerHTML = '<div class="text-[10px] text-slate-500">Ro\'yxatni olib bo\'lmadi.</div>';
        if (btn) btn.classList.add('hidden');
        return;
    }

    const list = Array.isArray(d.parents) ? d.parents : [];
    otaOnaRoyxati = list;
    const menAsosiy = list.some(p => p.main && p.me);
    box.innerHTML = list.map((p, i) => {
        const belgi = p.main ? '👨 Oila egasi' : p.korish ? '👵 Faqat ko\'radi' : '👩 Qo\'shilgan';
        const men = p.me ? ' <span class="text-cyan-300">(siz)</span>' : '';
        const olib = (menAsosiy && !p.main && p.id)
            ? '<button onclick="removeCoParent(otaOnaRoyxati[' + i + '].id, otaOnaRoyxati[' + i + '].name)" ' +
              'class="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-bold hover:bg-rose-500/25 transition">Olib tashlash</button>'
            : '';
        return '' +
        '<div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2">' +
            '<div class="min-w-0">' +
                '<div class="text-[11px] font-bold text-white truncate">' + escapeHtml(p.name) + men + '</div>' +
                '<div class="text-[10px] text-slate-400">' + belgi + '</div>' +
            '</div>' + olib +
        '</div>';
    }).join('');

    if (btn) btn.classList.toggle('hidden', !d.canInvite);
    const buvi = document.getElementById('buviInviteBtn');
    if (buvi) buvi.classList.toggle('hidden', !d.canInviteViewer);
}

/** Onaga yuboriladigan taklif havolasini oladi va Telegramning "ulashish" oynasini ochadi. */
async function inviteCoParent() {
    const btn = document.getElementById('coParentInviteBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Havola tayyorlanmoqda...'; }
    const d = await coParentCall({ type: 'coparent_invite_start' });
    if (btn) { btn.disabled = false; btn.textContent = '👩 Onani qo\'shish'; }

    if (!d || !d.ok) {
        const x = '❌ Havolani olib bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q');
        if (tg && tg.showAlert) tg.showAlert(x); else alert(x);
        return;
    }

    // Telegram ichida: kontakt tanlash oynasi ochiladi, ota onani tanlab
    // yuboradi — havolani nusxalab, boshqa ilovaga o'tish shart emas.
    if (tg && tg.openTelegramLink) {
        tg.openTelegramLink(d.shareUrl);
    } else {
        try { await navigator.clipboard.writeText(d.deepLink); } catch (e) {}
        const x = 'Havola nusxalandi. Uni onaga Telegramda yuboring:\n\n' + d.deepLink +
            '\n\nHavola 24 soat amal qiladi.';
        alert(x);
    }
}

async function removeCoParent(telegramId, name) {
    const savol = (name || 'Bu ota-ona') + ' oiladan olib tashlansinmi?\n\n' +
        'U endi panelni ko\'ra olmaydi va xabarlar unga bormaydi. Unga bu haqda xabar boradi.';
    const davom = async (ha) => {
        if (!ha) return;
        const d = await coParentCall({ type: 'coparent_remove', telegramId: telegramId });
        const x = (d && d.ok) ? '✅ Olib tashlandi.' : '❌ Bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q');
        if (tg && tg.showAlert) tg.showAlert(x); else alert(x);
        renderCoParents();
    };
    if (tg && tg.showConfirm) tg.showConfirm(savol, davom);
    else davom(confirm(savol));
}

/** Qurilmani uzadi — tasdiqdan keyin. */
async function revokeDevice(deviceId, childName) {
    const savol = 'Bu qurilmani uzasizmi?\n\n' + (childName || 'Farzand') +
        ' telefonidagi ilova darhol joylashuv va ekran vaqtini yuborishdan to\'xtaydi.\n\n' +
        'Farzandga bu haqda xabar boradi. Qayta ulash uchun yangi kod kerak bo\'ladi.';

    const davom = async (ha) => {
        if (!ha) return;
        let d = null;
        try {
            const resp = await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'revoke_device', deviceId: deviceId })
            });
            d = await resp.json();
        } catch (e) {
            d = null;
        }
        const xabar = (d && d.ok)
            ? '✅ Qurilma uzildi.'
            : '❌ Uzib bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q');
        if (tg && tg.showAlert) tg.showAlert(xabar); else alert(xabar);
        renderDevices();
    };

    if (tg && tg.showConfirm) tg.showConfirm(savol, davom);
    else davom(confirm(savol));
}

// ============================================================================
// KIRISHLAR VA XAVFSIZLIK — server: security_overview / revoke_session /
// revoke_other_sessions. Jurnal yozuvlari serverda faqat "tur + maydonlar"
// ko'rinishida keladi, matnga shu yerda aylantiriladi.
// ============================================================================

const KIRISH_USULI = {
    password: 'Login va parol',
    google: 'Google hisobi',
    app_code: 'Botdagi ilova kodi',
    app_telegram: 'Telegram tasdig\'i',
    app: 'Android ilova',
    web: 'Brauzer',
};

function xavfsizlikVoqeaMatni(e) {
    const usul = KIRISH_USULI[e.method] || '';
    const q = (v) => escapeHtml(v || '');
    switch (e.kind) {
        case 'login': return '🔐 Kirish: ' + q(usul) + (e.device ? ' · ' + q(e.device) : '');
        case 'login_rejected': return '🛑 Kirish rad etildi' + (e.device ? ': ' + q(e.device) : '');
        case 'login_failed_many': return '⚠️ Parol bilan ' + (Number(e.count) || 5) + ' marta xato urinish';
        case 'session_revoked': return '🚫 Kirish uzildi' + (e.via === 'alert' ? ' (xabardagi tugma bilan)' : '');
        case 'sessions_revoked_all': return '🚫 ' + (Number(e.count) || 0) + ' ta kirish uzildi';
        case 'device_paired': return '📱 ' + q(e.childName || 'Farzand') + ' telefoni ulandi' + (e.model ? ': ' + q(e.model) : '');
        case 'device_revoked': return e.byChild
            ? '⚠️ Farzand o\'z telefonida kuzatuvni o\'chirdi' + (e.model ? ': ' + q(e.model) : '')
            : '📴 Telefon uzildi' + (e.model ? ': ' + q(e.model) : '');
        case 'password_set': return '🔑 Parol o\'zgartirildi';
        case 'coparent_added': return '👩 ' + q(e.name || 'Ota-ona') + ' oilaga qo\'shildi';
        case 'coparent_removed': return '👤 Ota-ona oiladan olib tashlandi';
        case 'coparent_left': return '👤 Ikkinchi ota-ona hisobini o\'chirdi';
        case 'location_off': return '📍 ' + q(e.childName || 'Farzand') + ' telefonida joylashuv o\'chirildi';
        case 'location_on': return '✅ ' + q(e.childName || 'Farzand') + ' telefonida joylashuv yoqildi';
        case 'confirm_code_sent': return '🔐 Tasdiq kodi so\'raldi: ' + (e.amal === 'delete_account' ? 'hisobni o\'chirish' : 'parol');
        default: return q(e.kind);
    }
}

async function securityCall(body) {
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return await resp.json();
    } catch (e) {
        return null;
    }
}

async function renderSecurity() {
    const box = document.getElementById('securitySessions');
    const jurnal = document.getElementById('securityEvents');
    const hammasiBtn = document.getElementById('securityRevokeOthersBtn');
    const parolInfo = document.getElementById('securityPasswordInfo');
    if (!box || !jurnal) return;
    if (currentAppRole !== 'parent') return;
    box.innerHTML = jurnal.innerHTML = '<div class="text-[10px] text-slate-500">Yuklanmoqda...</div>';

    const d = await securityCall({ type: 'security_overview' });
    if (!d || !d.ok) {
        const x = '<div class="text-[10px] text-slate-500">Ma\'lumotni olib bo\'lmadi. Keyinroq «Yangilash» ni bosing.</div>';
        box.innerHTML = jurnal.innerHTML = x;
        if (hammasiBtn) hammasiBtn.classList.add('hidden');
        return;
    }

    const list = Array.isArray(d.sessions) ? d.sessions : [];
    const telegramQatori =
        '<div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">' +
            '<div class="text-[11px] font-bold text-white">✈️ Telegram' +
                (d.insideTelegram ? ' <span class="text-cyan-300">(siz hozir shu yerdasiz)</span>' : '') + '</div>' +
            '<div class="text-[10px] text-slate-400">Telegram o\'zi himoya qiladi — bu yerdan uzilmaydi.</div>' +
        '</div>';

    box.innerHTML = telegramQatori + (list.length ? list.map(s => {
        const usul = KIRISH_USULI[s.method] || 'Kirish';
        const faol = s.lastUsedAt ? qachonBoldi(s.lastUsedAt) : null;
        const kirgan = s.createdAt ? qachonBoldi(s.createdAt) : null;
        const tugma = s.current
            ? '<span class="shrink-0 text-[10px] font-bold text-emerald-300">shu qurilma</span>'
            : '<button onclick="revokeSession(\'' + escapeHtml(s.id) + '\')" ' +
              'class="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-bold hover:bg-rose-500/25 transition">Uzish</button>';
        return '' +
        '<div class="p-2.5 rounded-xl bg-slate-900/60 border ' + (s.current ? 'border-emerald-500/40' : 'border-slate-800') + ' space-y-1">' +
            '<div class="flex items-center justify-between gap-2">' +
                '<div class="min-w-0">' +
                    '<div class="text-[11px] font-bold text-white truncate">' + escapeHtml(s.device) + '</div>' +
                    '<div class="text-[10px] text-slate-400 truncate">' + escapeHtml(usul) + '</div>' +
                '</div>' + tugma +
            '</div>' +
            '<div class="text-[10px] text-slate-500">' +
                (kirgan ? 'Kirgan: ' + kirgan : '') + (faol ? ' · faol: ' + faol : '') +
            '</div>' +
        '</div>';
    }).join('') : '<div class="text-[10px] text-slate-400">Telegramdan tashqarida hech kim kirmagan.</div>');

    if (hammasiBtn) hammasiBtn.classList.toggle('hidden', !list.some(s => !s.current));

    if (parolInfo) {
        parolInfo.textContent = d.passwordSetAt
            ? 'Parol ' + qachonBoldi(d.passwordSetAt) + ' o\'rnatilgan. U bilan kirish har safar Telegramda tasdiqlanadi.'
            : 'Parol o\'rnatilmagan — Telegramdan tashqarida faqat Google yoki botdagi kod bilan kirish mumkin.';
    }

    const ev = Array.isArray(d.events) ? d.events : [];
    jurnal.innerHTML = ev.length ? ev.map(e =>
        '<div class="flex items-start justify-between gap-2 text-[10px]">' +
            '<span class="text-slate-300 min-w-0">' + xavfsizlikVoqeaMatni(e) + '</span>' +
            '<span class="shrink-0 text-slate-500">' + escapeHtml(qachonBoldi(e.at) || '') + '</span>' +
        '</div>'
    ).join('') : '<div class="text-[10px] text-slate-400">Hozircha voqea yo\'q.</div>';
}

function revokeSession(sessionId) {
    const savol = 'Bu kirishni uzasizmi?\n\nO\'sha brauzer yoki telefon darhol hisobingizdan chiqadi.';
    const davom = async (ha) => {
        if (!ha) return;
        const d = await securityCall({ type: 'revoke_session', sessionId: sessionId });
        const x = (d && d.ok) ? '✅ Kirish uzildi.' : '❌ Bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q');
        if (tg && tg.showAlert) tg.showAlert(x); else alert(x);
        renderSecurity();
    };
    if (tg && tg.showConfirm) tg.showConfirm(savol, davom);
    else davom(confirm(savol));
}

function revokeOtherSessions() {
    const savol = 'Boshqa barcha kirishlar uzilsinmi?\n\nSiz hozir turgan joydan tashqari hamma brauzer va ilovalar hisobingizdan chiqadi. Parolingiz begonaga ma\'lum deb o\'ylasangiz, keyin uni ham almashtiring.';
    const davom = async (ha) => {
        if (!ha) return;
        const d = await securityCall({ type: 'revoke_other_sessions' });
        const x = (d && d.ok) ? '✅ ' + (d.revoked || 0) + ' ta kirish uzildi.' : '❌ Bo\'lmadi: ' + ((d && d.error) || 'aloqa yo\'q');
        if (tg && tg.showAlert) tg.showAlert(x); else alert(x);
        renderSecurity();
    };
    if (tg && tg.showConfirm) tg.showConfirm(savol, davom);
    else davom(confirm(savol));
}

/** Parol "Oila ma'lumotlari" formasida turadi — o'sha maydonga olib boradi. */
function openPasswordChange() {
    openSubpage('modal-parent-onboarding');
    setTimeout(() => {
        const el = document.getElementById('onboardPassword');
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
    }, 250);
}

async function renderRadarStatus() {
    if (currentAppRole !== 'parent') return;
    const list = document.getElementById('radarChildList');
    const feed = document.getElementById('radarEventFeed');
    const badge = document.getElementById('radarLiveBadge');
    const hint = document.getElementById('radarLiveHint');
    if (!list) return;

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'radar_status' })
        });
        const d = await resp.json();
        if (!d.ok) return;

        const kids = d.children || [];
        const anyLive = kids.some(k => k.live);

        if (badge) {
            badge.textContent = anyLive ? '🟢 Jonli' : '⚪️ Jonli emas';
            badge.className = anyLive
                ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300';
        }

        const when = (iso) => {
            const diff = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
            if (diff < 1) return 'hozir';
            if (diff < 60) return diff + ' daqiqa oldin';
            if (diff < 1440) return Math.floor(diff / 60) + ' soat oldin';
            return Math.floor(diff / 1440) + ' kun oldin';
        };

        list.innerHTML = kids.length ? kids.map(k => {
            const p = k.lastPing;
            const acc = p && Number(p.accuracy_m) > 0 ? Math.round(Number(p.accuracy_m)) : null;
            const coords = p
                ? p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + (acc ? ' (±' + acc + ' m)' : '')
                : null;
            const live = k.live
                ? `<span class="text-emerald-300 font-bold">🟢 Jonli · ${k.liveMinutesLeft} daqiqa qoldi</span>`
                : `<span class="text-slate-400">⚪️ Jonli ulashish o'chiq</span>`;
            return `
            <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                <div class="flex items-center justify-between">
                    <span class="text-[11px] font-bold text-white">${escapeHtml(k.childName)}</span>
                    <span class="text-[10px]">${live}</span>
                </div>
                <div class="text-[10px] text-slate-400">
                    ${p ? '📍 ' + coords + ' · ' + when(p.recorded_at) : 'Hali joylashuv kelmagan'}
                </div>
                ${p ? `<a href="https://maps.google.com/?q=${p.lat},${p.lng}" target="_blank" class="text-[10px] text-cyan-400 font-bold">Xaritada ochish →</a>` : ''}
            </div>`;
        }).join('') : '<div class="text-[10px] text-slate-500">Ulangan farzand yo\'q.</div>';

        const events = [];
        for (const k of kids) {
            for (const e of (k.events || [])) events.push({ ...e, who: k.childName });
        }
        events.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        if (feed) {
            feed.innerHTML = events.length ? events.slice(0, 12).map(e => {
                const icon = e.alert_type === 'enter' ? '🟢' : '🔵';
                const t = new Date(e.created_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
                return `<div class="flex items-center justify-between text-[10px]">
                    <span class="text-slate-300">${icon} ${escapeHtml(e.who)} — ${escapeHtml(e.message)}</span>
                    <span class="text-slate-500 font-mono">${t}</span>
                </div>`;
            }).join('') : '<div class="text-[10px] text-slate-500">Oxirgi 24 soatda hodisa yo\'q. Xavfsiz hudud (uy, maktab) qo\'shsangiz, kirdi-chiqdi shu yerda ko\'rinadi.</div>';
        }

        if (hint) {
            hint.innerHTML = d.plan === 'pro'
                ? `⭐️ <b>Pro tarif:</b> farzandingiz jonli joylashuvni yoqsa, <b>${d.proLiveHours} soat</b> davomida kuzatiladi.`
                : `Bepul tarifda jonli kuzatuv <b>${d.liveHours} soat</b> ishlaydi. Pro tarifda <b>${d.proLiveHours} soat</b> — ya'ni butun maktab kunini bir marta yoqish qoplaydi.`;
        }
    } catch (e) {
        console.error('radar_status error:', e);
    }
}

// ============================================================================
// BOSH EKRAN — "Madina maktabda" (index.html: #boshEkran)
//
// Holat oxirgi "kirdi/chiqdi" voqeasidan olinadi: hudud nomi ota-onaning
// o'zi yozgani ("Uy", "Maktab", "Sport zali"). Voqea bo'lmasa — oxirgi
// ma'lum joy va qachonligi. Taxmin qilinmaydi: "maktabda" deb faqat server
// maktab hududiga kirganini qayd etgan bo'lsa aytiladi.
// ============================================================================
let boshRadar = null;      // oxirgi radar_status javobi
let boshRadarVaqt = 0;
let boshXaritaObj = null;
let boshBelgi = null;

function boshQachon(iso) {
    const daq = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (daq < 1) return 'hozirgina';
    if (daq < 60) return daq + ' daqiqa oldin';
    if (daq < 1440) return Math.floor(daq / 60) + ' soat oldin';
    return Math.floor(daq / 1440) + ' kun oldin';
}

function boshBugunmi(iso) {
    const t = (d) => new Date(new Date(d).getTime() + 5 * 3600000).toISOString().slice(0, 10);
    return t(iso) === t(Date.now());
}

/** "Maktab" -> "maktabda", "Uy" -> "uyda", boshqasi -> «Sport zali» hududida. */
function boshJoyda(zona) {
    const z = String(zona || '').trim();
    const k = z.toLowerCase();
    if (k === 'uy') return 'uyda';
    if (k === 'maktab') return 'maktabda';
    if (k === "bog'cha" || k === 'bogcha') return "bog'chada";
    return '«' + z + '» hududida';
}

function boshBelgisi(zona) {
    const k = String(zona || '').trim().toLowerCase();
    if (k === 'uy') return '🏠';
    if (k === 'maktab') return '🏫';
    return '📍';
}

/** Bitta farzand holati: { sarlavha, chip, chipRang, vaqt }. */
function boshHolatHisobla(k) {
    const ism = k.childName || 'Farzand';
    const bugungi = (k.events || []).filter(e => boshBugunmi(e.created_at))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const p = k.lastPing;
    const vaqt = p ? 'Oxirgi joy · ' + boshQachon(p.recorded_at) : 'Hali joylashuv kelmagan';
    const oxirgi = bugungi[0];
    if (oxirgi && oxirgi.alert_type === 'enter') {
        const joy = boshJoyda(oxirgi.zone_name);
        const chip = joy.charAt(0) === '«' ? oxirgi.zone_name : joy.charAt(0).toUpperCase() + joy.slice(1);
        return { sarlavha: ism + ' ' + joy, chip: boshBelgisi(oxirgi.zone_name) + ' ' + chip, rang: 'yashil', vaqt };
    }
    if (oxirgi && oxirgi.alert_type === 'exit') {
        const soat = new Date(oxirgi.created_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
        return { sarlavha: ism + " yo'lda", chip: '🚶 ' + oxirgi.zone_name + 'dan ' + soat, rang: 'kok', vaqt };
    }
    if (p) return { sarlavha: ism + ' — oxirgi joyi xaritada', chip: '📍 ' + boshQachon(p.recorded_at), rang: 'kulrang', vaqt };
    return { sarlavha: ism + ' hali ulanmagan', chip: '⏳ Kutilmoqda', rang: 'kulrang', vaqt };
}

async function boshEkranniYangila(majburiy) {
    if (currentAppRole !== 'parent' || !document.getElementById('boshEkran')) return;
    if (!boshRadar || majburiy || Date.now() - boshRadarVaqt > 60000) {
        try {
            const r = await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'radar_status' })
            });
            const d = await r.json();
            if (d && d.ok) { boshRadar = d; boshRadarVaqt = Date.now(); }
        } catch (e) {
            console.error('bosh ekran:', e);
        }
    }
    boshEkranniChiz();
}

function boshEkranniChiz() {
    const el = (id) => document.getElementById(id);
    const soat = new Date(Date.now() + 5 * 3600000).getUTCHours();
    if (el('boshSalom')) {
        el('boshSalom').textContent = soat >= 5 && soat < 11 ? 'Xayrli tong'
            : soat < 17 && soat >= 11 ? 'Xayrli kun'
            : soat >= 17 && soat < 22 ? 'Xayrli kech' : 'Xayrli tun';
    }
    const kids = (boshRadar && boshRadar.children) || [];
    if (!kids.length) {
        el('boshSarlavha').textContent = 'Farzandingizni ulang';
        el('boshIsm').textContent = '—';
        el('boshVaqt').textContent = "Ism yozasiz, farzand havolani bosadi — tamom";
        // Farzand yo'q — asosiy tugma ulash ustasini ochadi (2026-12-09).
        const sb = document.getElementById('boshSoraBtn');
        if (sb) { sb.textContent = "👶 Farzandni ulash — 2 daqiqa"; sb.onclick = () => qalqonUlashOch(); }
        el('boshHolat').textContent = '';
        el('boshBoshqalar').innerHTML = '';
        el('boshBugun').innerHTML = '';
        return;
    }
    const tanlangan = childrenDatabase && childrenDatabase[currentChildKey];
    const k = kids.find(x => tanlangan && x.childId === tanlangan.id) || kids[0];
    const h = boshHolatHisobla(k);
    { const sb = document.getElementById('boshSoraBtn'); if (sb && sb.onclick && !sb.disabled && /ulash/i.test(sb.textContent)) { sb.textContent = "📍 Hozir qayerda? — so'rash"; sb.onclick = () => boshJoyniSora(); } }
    el('boshSarlavha').textContent = h.sarlavha;
    el('boshIsm').textContent = k.childName || 'Farzand';
    // Nuqta noaniq bo'lsa (bino ichi, faqat minora) — rostini yozamiz.
    const aniq = k.lastPing ? Number(k.lastPing.accuracy_m) || 0 : 0;
    el('boshVaqt').textContent = h.vaqt + (aniq > 300 ? ' · taxminiy, ±' + (aniq >= 1000 ? (Math.round(aniq / 100) / 10) + ' km' : Math.round(aniq) + ' m') : '');
    const chip = el('boshHolat');
    chip.textContent = h.chip;
    chip.className = 'shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full ' + (
        h.rang === 'yashil' ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
        : h.rang === 'kok' ? 'bg-sky-500/15 text-sky-500 border border-sky-500/30'
        : 'bg-slate-700/40 text-slate-400 border border-slate-600/30');

    // Boshqa farzandlar — bir qatordan; bosilsa o'sha farzand tanlanadi.
    const boshqalar = kids.filter(x => x !== k);
    el('boshBoshqalar').innerHTML = boshqalar.map((x, i) => {
        const hx = boshHolatHisobla(x);
        return '<button data-i="' + i + '" class="bosh-boshqa yordam-havola w-full p-2.5 rounded-xl flex items-center justify-between gap-2 text-left">' +
            '<span class="text-[12px] font-bold text-white truncate">' + escapeHtml(hx.sarlavha) + '</span>' +
            '<span class="text-[10px] text-slate-400 shrink-0">' + escapeHtml(x.lastPing ? boshQachon(x.lastPing.recorded_at) : '') + ' ›</span></button>';
    }).join('');
    el('boshBoshqalar').querySelectorAll('.bosh-boshqa').forEach(b => b.addEventListener('click', () => {
        const x = boshqalar[Number(b.dataset.i)];
        const kalit = Object.keys(childrenDatabase || {}).find(key => childrenDatabase[key].id === x.childId);
        if (!kalit) return;
        const sel = document.getElementById('childSelector');
        if (sel) sel.value = kalit;
        switchChild(kalit);
    }));

    // Bugungi voqealar — tanlangan farzand.
    const bugungi = (k.events || []).filter(e => boshBugunmi(e.created_at))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
    el('boshBugun').innerHTML = bugungi.length ? bugungi.map(e => {
        const t = new Date(e.created_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
        return '<div class="flex items-center gap-3 py-1.5 border-b last:border-0" style="border-color:#e6eef7">' +
            '<span class="text-[12px] font-black text-slate-400 font-mono w-11 shrink-0">' + t + '</span>' +
            '<span class="text-[12px] text-white">' + escapeHtml(e.message) + '</span></div>';
    }).join('') : '<div class="text-[11px] text-slate-400">Bugun hali voqea yo\'q. ' +
        '<button onclick="openZonesModal()" class="font-bold text-cyan-500">Uy va maktabni belgilang</button> — kirdi-chiqdi shu yerda ko\'rinadi.</div>';

    boshXaritaniChiz(k.lastPing);
}

function boshXaritaniChiz(p) {
    const box = document.getElementById('boshXarita');
    if (!box) return;
    if (!p || typeof L === 'undefined') {
        box.innerHTML = '<div class="h-full flex items-center justify-center text-[11px] text-slate-400">Joylashuv kelgach, shu yerda ko\'rinadi</div>';
        boshXaritaObj = null;
        return;
    }
    if (!boshXaritaObj) {
        box.innerHTML = '';
        boshXaritaObj = L.map(box, {
            zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
            doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, tap: false
        });
        qalqonXaritaQatlami(boshXaritaObj);
    }
    // Doira — HAQIQIY aniqlik (2026-12-09). Ilgari 300 m bilan cheklanardi:
    // minoradan kelgan ±1500 m nuqta xaritada ±300 m bo'lib, aslidagidan
    // aniqroq ko'rinardi. Endi doira qancha katta bo'lsa, xarita shuncha
    // uzoqlashadi — ota-ona noaniqlikni ko'zi bilan ko'radi.
    const aniqlikM = Math.max(20, Number(p.accuracy_m) || 60);
    const zum = aniqlikM > 1200 ? 13 : aniqlikM > 500 ? 14 : 15;
    boshXaritaObj.setView([p.lat, p.lng], zum);
    if (boshBelgi) boshXaritaObj.removeLayer(boshBelgi);
    boshBelgi = L.layerGroup([
        L.circle([p.lat, p.lng], { radius: aniqlikM, color: aniqlikM > 300 ? '#e8930c' : '#22b8e6', weight: 1.5, dashArray: '4 4', fillColor: aniqlikM > 300 ? '#e8930c' : '#22b8e6', fillOpacity: aniqlikM > 300 ? 0.1 : 0.18 }),
        L.circleMarker([p.lat, p.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#1d6fe0', fillOpacity: 1 })
    ]).addTo(boshXaritaObj);
    setTimeout(() => boshXaritaObj && boshXaritaObj.invalidateSize(), 200);
}

/** Asosiy tugma: joylashuvni so'raydi va bosh ekranni yangilaydi. */
async function boshJoyniSora() {
    const btn = document.getElementById('boshSoraBtn');
    if (btn) { btn.disabled = true; btn.textContent = "📍 So'ralmoqda…"; }
    try { await requestChildLocation(); } catch (e) {}
    await boshEkranniYangila(true);
    if (btn) { btn.disabled = false; btn.textContent = "📍 Hozir qayerda? — so'rash"; }
}

// ============================================================================
// KUN MARSHRUTI — bir kunlik yo'l xaritada chiziq bo'lib.
//
// Ota-ona uchun eng qimmatli ekran: "hozir qayerda" emas, "bugun qayerda
// bo'ldi". Ma'lumot allaqachon yig'ilib turgan edi (jonli joylashuv, panel
// ochilganda saqlangan nuqtalar), faqat ko'rsatiladigan joyi yo'q edi.
// ============================================================================

let routeLayer = null;

async function renderDayRoute() {
    if (currentAppRole !== 'parent') return;
    const sum = document.getElementById('routeSummary');
    const tl = document.getElementById('routeTimeline');
    const up = document.getElementById('routeUpgrade');
    const sel = document.getElementById('routeDaySelect');
    if (!sum) return;

    const childId = currentChildKey;
    if (!childId) { sum.textContent = 'Avval farzandni tanlang.'; return; }

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'day_route',
                childId: childId,
                dayOffset: sel ? Number(sel.value) : 0
            })
        });
        const d = await resp.json();
        if (!d.ok) return;

        // Pro'da kun tanlash ro'yxati to'ldiriladi. Bepulda faqat "Bugun"
        // qoladi — tanlov ko'rsatib, keyin "bo'lmaydi" deyishdan ko'ra
        // umuman ko'rsatmagan yaxshi.
        if (sel && d.maxDaysBack > 0 && sel.options.length === 1) {
            for (let i = 1; i <= Math.min(30, d.maxDaysBack); i++) {
                const dt = new Date(Date.now() - i * 86400000);
                const o = document.createElement('option');
                o.value = String(i);
                o.textContent = i === 1 ? 'Kecha' : dt.toLocaleDateString('uz-UZ');
                sel.appendChild(o);
            }
        }

        if (up) {
            if (d.upgradeHint) { up.textContent = '⭐️ ' + d.upgradeHint; up.classList.remove('hidden'); }
            else up.classList.add('hidden');
        }

        const pts = d.points || [];
        if (!pts.length) {
            sum.textContent = "Bu kunda joylashuv yozilmagan.";
            if (tl) tl.innerHTML = '';
            return;
        }

        const t = (iso) => new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
        sum.innerHTML = `<b class="text-slate-200">${pts.length}</b> nuqta · ` +
                        `<b class="text-slate-200">${d.distanceKm}</b> km · ` +
                        `${t(pts[0].recorded_at)} – ${t(pts[pts.length - 1].recorded_at)}`;

        // Vaqt lentasi: hodisalar bo'lsa ular, bo'lmasa nuqtalar.
        if (tl) {
            const rows = (d.events || []).length
                ? d.events.map(e => `<div class="flex items-center justify-between text-[10px]">
                        <span class="text-slate-300">${e.alert_type === 'enter' ? '🟢' : '🔵'} ${escapeHtml(e.message)}</span>
                        <span class="text-slate-500 font-mono">${t(e.created_at)}</span></div>`)
                : [`<div class="text-[10px] text-slate-500">Xavfsiz hudud (uy, maktab) qo'shsangiz, kelish-ketish vaqtlari shu yerda chiqadi.</div>`];
            tl.innerHTML = rows.join('');
        }

        drawRouteOnMap(pts, d.events || [], d.imprecise || []);
    } catch (e) {
        console.error('day_route error:', e);
    }
}

/** Marshrutni Leaflet xaritasiga chizadi. Xarita hali yaratilmagan bo'lsa,
 *  uni shu yerda birinchi nuqta bo'yicha ochamiz — initRadarMap mijozdagi
 *  namunaviy ma'lumotga bog'liq, u esa haqiqiy oilada bo'lmasligi mumkin. */
function drawRouteOnMap(points, events, imprecise) {
    const mapEl = document.getElementById('map');
    if (!mapEl || typeof L === 'undefined') return;

    if (!mapInstance) {
        mapInstance = L.map('map', { zoomControl: false, attributionControl: false })
            .setView([points[0].lat, points[0].lng], 14);
        qalqonXaritaQatlami(mapInstance);
        if (zonaKutmoqda) hududlarniChiz(zonaKutmoqda.zones, zonaKutmoqda.alerts);
    }

    if (routeLayer) { mapInstance.removeLayer(routeLayer); routeLayer = null; }
    routeLayer = L.layerGroup().addTo(mapInstance);

    const vaqt = (iso) => new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
    const latlngs = points.map(p => [p.lat, p.lng]);
    // Yo'l — ingichka nuqtali chiziq: asosiy ma'lumot nuqtalarning o'zida.
    L.polyline(latlngs, { color: '#1d6fe0', weight: 3, opacity: 0.45, dashArray: '1 8', lineCap: 'round' }).addTo(routeLayer);

    // Aniq nuqtalar — to'la ko'k; eskisi xiraroq, yangisi to'qroq.
    const n = Math.max(1, points.length - 1);
    points.forEach((p, i) => {
        L.circleMarker([p.lat, p.lng], {
            radius: 5, color: '#ffffff', weight: 2,
            fillColor: '#1d6fe0', fillOpacity: 0.35 + 0.65 * (i / n)
        }).bindPopup(vaqt(p.recorded_at) + (p.accuracy_m ? ' · ±' + Math.round(p.accuracy_m) + ' m' : '')).addTo(routeLayer);
    });

    // Noaniq nuqtalar (bino ichi, xato > 100 m) — ichi bo'sh kulrang halqa.
    // Ular chiziqqa qo'shilmaydi: ota-ona ularni "yo'l" deb o'ylamasin.
    (imprecise || []).forEach(p => {
        L.circleMarker([p.lat, p.lng], {
            radius: 6, color: '#64748b', weight: 2, opacity: 0.8,
            fill: true, fillColor: '#ffffff', fillOpacity: 1
        }).bindPopup(vaqt(p.recorded_at) + ' · noaniq, ±' + Math.round(p.accuracy_m) + ' m').addTo(routeLayer);
    });

    const oxirgi = points[points.length - 1];
    farzandBelgisiniQoy(oxirgi.lat, oxirgi.lng, oxirgi.accuracy_m);

    try { mapInstance.fitBounds(L.polyline(latlngs).getBounds(), { padding: [40, 40] }); } catch (e) {}
}

// ============================================================================
// XARITA USLUBI (2026-10 da tasdiqlangan: "Qalqon ko'k" fon + B — faol hudud)
// ============================================================================

/** OpenStreetMap fon qatlami va majburiy mualliflik yozuvi. Ilgari yozuv
 *  o'chirib qo'yilgan edi — OSM uni talab qiladi. Ko'k tus "Tinch tong"da
 *  CSS filtr bilan beriladi (styles.css), boshqa xizmat kerak emas. */
function qalqonXaritaQatlami(map) {
    L.control.attribution({ prefix: false, position: 'bottomright' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
    }).addTo(map);
}

let farzandAniqlikDoirasi = null;

/** Farzand belgisi: oq halqali ko'k nuqta va atrofida HAQIQIY aniqlik doirasi
 *  (±12 m — kichik, ±150 m — katta). Doira ota-onaga nuqtaga qanchalik
 *  ishonish mumkinligini ko'rsatadi. */
function farzandBelgisiniQoy(lat, lng, aniqlik) {
    if (!mapInstance || typeof L === 'undefined') return;
    const icon = L.divIcon({ className: '', html: '<div class="qk-farzand"></div>', iconSize: [20, 20], iconAnchor: [10, 10] });
    if (!childMarker) childMarker = L.marker([lat, lng], { icon, zIndexOffset: 1000 }).addTo(mapInstance);
    else { childMarker.setLatLng([lat, lng]); childMarker.setIcon(icon); }
    const r = Number(aniqlik) > 0 ? Number(aniqlik) : 0;
    if (!r) { if (farzandAniqlikDoirasi) { mapInstance.removeLayer(farzandAniqlikDoirasi); farzandAniqlikDoirasi = null; } return; }
    if (!farzandAniqlikDoirasi) {
        farzandAniqlikDoirasi = L.circle([lat, lng], { radius: r, color: '#1d6fe0', weight: 1, opacity: 0.3, fillColor: '#1d6fe0', fillOpacity: 0.12, interactive: false }).addTo(mapInstance);
    } else {
        farzandAniqlikDoirasi.setLatLng([lat, lng]);
        farzandAniqlikDoirasi.setRadius(r);
    }
}

let hududQatlami = null;
let zonaKutmoqda = null;

/** Hududlar (B uslubi): farzand HOZIR turgan hudud — ko'k, yonib turadi va
 *  nomi yonida "· hozir"; qolganlari — kulrang, uzuq chiziqli. "Hozir" —
 *  shu hudud bo'yicha oxirgi hodisa "kirdi" bo'lsa. */
function hududlarniChiz(zones, alerts) {
    zonaKutmoqda = { zones: zones || [], alerts: alerts || [] };
    if (!mapInstance || typeof L === 'undefined') return;
    if (hududQatlami) { mapInstance.removeLayer(hududQatlami); hududQatlami = null; }
    hududQatlami = L.layerGroup().addTo(mapInstance);
    const belgi = (nom) => /^uy/i.test(nom) ? '🏠' : /maktab|школ/i.test(nom) ? '🏫' : /to.?garak|kurs|sport/i.test(nom) ? '🎨' : '📍';
    for (const z of zonaKutmoqda.zones) {
        const lat = Number(z.center_lat), lng = Number(z.center_lng), r = Number(z.radius_m) || 150;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const oxirgi = zonaKutmoqda.alerts.find(a => a.zone_name === z.name);
        const faol = !!(oxirgi && oxirgi.alert_type === 'enter');
        if (faol) {
            L.circle([lat, lng], { radius: r * 1.18, color: '#1d6fe0', weight: 1, opacity: 0.25, fill: false, interactive: false }).addTo(hududQatlami);
            L.circle([lat, lng], { radius: r, color: '#1d6fe0', weight: 3, fillColor: '#1d6fe0', fillOpacity: 0.16, interactive: false }).addTo(hududQatlami);
        } else {
            L.circle([lat, lng], { radius: r, color: '#64748b', weight: 2, dashArray: '6 7', fillColor: '#94a3b8', fillOpacity: 0.08, interactive: false }).addTo(hududQatlami);
        }
        // Nom — doiraning yuqori chetida, farzand nuqtasini to'smasin.
        const tepa = [lat + r / 111000, lng];
        const html = '<div class="qk-hudud' + (faol ? '' : ' qk-xira') + '"><em>' + belgi(z.name) + '</em>' +
            escapeHtml(z.name) + (faol ? ' · hozir' : '') + '</div>';
        L.marker(tepa, { icon: L.divIcon({ className: '', html, iconSize: null, iconAnchor: [0, 14] }), interactive: false }).addTo(hududQatlami);
    }
}

function openSubpage(subpageId) {
    document.querySelectorAll('.subpage-modal').forEach(m => m.classList.remove('active'));
    const modal = document.getElementById(subpageId);
    if (modal) modal.classList.add('active');
    // Android kodi ro'yxati har safar yangi ochilganda yangilanadi — shu
    // orasida yangi farzand qo'shilgan bo'lishi mumkin.
    if (subpageId === 'modal-add-child') fillAndroidChildPicker();
    if (subpageId === 'modal-app-stats') renderAppStats();
    if (subpageId === 'modal-security') renderSecurity();
    if (subpageId === 'modal-my-family') renderMyFamily();
}

// ============================================================================
// DASTUR STATISTIKASI — haqiqiy raqamlar va ikki grafik.
// Bitta ma'lumot qatori = bitta rang (ko'k); qiymat yozuvlari matn rangida.
// ============================================================================
async function renderAppStats() {
    const box = document.getElementById('appStatsBody');
    if (!box) return;
    box.innerHTML = '<div class="text-[11px] text-slate-400 text-center py-8">Yuklanmoqda…</div>';
    let d = null;
    try {
        const r = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'app_stats' })
        });
        d = await r.json();
    } catch (e) { d = null; }
    if (!d || !d.ok) {
        box.innerHTML = '<div class="text-[11px] text-slate-400 text-center py-8">Statistikani olib bo\'lmadi. Internetni tekshirib, qayta oching.</div>';
        return;
    }
    const son = (n) => String(Number(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const OY = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
    const months = Array.isArray(d.months) ? d.months : [];
    const maxM = Math.max(1, ...months.map(m => m.families));
    const regions = Array.isArray(d.regions) ? d.regions : [];
    const maxR = Math.max(1, ...regions.map(r => r.count));
    const yangilangan = d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }) : '';

    const tile = (emoji, value, label) =>
        '<div class="glass-card p-4 text-center">' +
            '<div class="text-xl">' + emoji + '</div>' +
            '<div class="st-num">' + son(value) + '</div>' +
            '<div class="text-[11px] font-bold text-slate-400">' + label + '</div>' +
        '</div>';

    const bars = months.map(m => {
        const h = Math.round((m.families / maxM) * 100);
        const oy = OY[Number(m.key.slice(5, 7)) - 1] || m.key;
        return '<div class="st-col" title="' + oy + ': ' + m.families + ' ta oila, ' + m.children + ' ta farzand">' +
            '<div class="st-val">' + (m.families ? son(m.families) : '') + '</div>' +
            '<div class="st-bar-wrap"><div class="st-bar" style="height:' + (m.families ? Math.max(h, 4) : 0) + '%"></div></div>' +
            '<div class="st-lbl">' + oy + '</div>' +
        '</div>';
    }).join('');

    const rows = regions.length ? regions.map(r =>
        '<div class="st-row" title="' + escapeHtml(r.name) + ': ' + r.count + ' ta oila">' +
            '<div class="st-row-name">' + escapeHtml(r.name) + '</div>' +
            '<div class="st-row-track"><div class="st-row-bar" style="width:' + Math.max(Math.round((r.count / maxR) * 100), 3) + '%"></div></div>' +
            '<div class="st-row-val">' + son(r.count) + '</div>' +
        '</div>').join('')
        : '<div class="text-[11px] text-slate-400">Hali hudud aniqlangan oila yo\'q.</div>';

    box.innerHTML =
        '<div class="grid grid-cols-2 gap-3">' +
            tile('👨‍👩‍👧', d.parents, 'Ota-onalar') +
            tile('🧒', d.children, 'Ulangan farzandlar') +
        '</div>' +
        '<div class="glass-card p-4 space-y-2">' +
            '<div><div class="text-xs font-bold text-white">Yangi oilalar</div>' +
            '<div class="text-[10px] text-slate-400">Oxirgi 6 oyda har oy qo\'shilganlar</div></div>' +
            '<div class="st-cols">' + bars + '</div>' +
        '</div>' +
        '<div class="glass-card p-4 space-y-2.5">' +
            '<div><div class="text-xs font-bold text-white">Hududlar bo\'yicha</div>' +
            '<div class="text-[10px] text-slate-400">Oilalar soni, viloyatlar kesimida</div></div>' +
            rows +
            (d.regionUnknown ? '<div class="text-[10px] text-slate-400">Yana ' + son(d.regionUnknown) + ' ta oilaning hududi hali aniqlanmagan.</div>' : '') +
        '</div>' +
        '<div class="text-[10px] text-slate-400 leading-relaxed px-1">' +
            'Raqamlar bazadan olinadi va har 10 daqiqada yangilanadi' + (yangilangan ? ' (oxirgisi ' + yangilangan + ')' : '') + '. ' +
            'Hudud oilaning uy hududi yoki oxirgi joylashuvi bo\'yicha <b>taxminan</b> aniqlanadi. ' +
            'Faqat jami sonlar ko\'rsatiladi — hech bir oila, ism yoki manzil emas.' +
        '</div>';
}

function closeSubpage() {
    document.querySelectorAll('.subpage-modal').forEach(m => m.classList.remove('active'));
}

// triggerVoiceAlert() OLIB TASHLANDI.
//
// "🎙️ Ovozli Radar" tugmasi ota-onaga "Farzandingizga joylashuv so'rovi
// ovozli bildirishnoma ko'rinishida yuborildi" deb yozardi, lekin serverga
// hech qanday so'rov yubormasdi — butun funksiya shu oynani ko'rsatishdan
// iborat edi. Bu SOS tugmasidagi bilan bir xil nuqson: ota-ona yordam
// so'radim deb o'ylab, javob kutib qolardi.

// Ilgari bu tugma `?start=pair_<oila kodi>` havolasini nusxalardi. O'sha
// havola HECH QACHON ulanish yaratmagan: bot faqat "bog'landingiz" deb
// yozardi, bazada esa juftlik paydo bo'lmasdi — natijada farzand keyin
// ilovani ochganda ota-ona panelini ko'rardi. Ustiga-ustak u oila kodini
// tarqatardi, u esa ota-onaning Telegram ID'sidan hisoblanadi.
//
// Yagona haqiqiy yo'l — har bir farzandga alohida, bir martalik taklif kodi.
// Bu yerda ilgari ikkinchi shareReferralLink turardi. U havolani MIJOZDAGI
// oila kodidan yasardi va faqat ota-ona uchun ishlardi — bola bossa, o'z
// taklif havolasi o'rniga ota-onasinikini yuborardi, ya'ni 7 kunlik mukofot
// hech qachon bolaga bog'lanmasdi. Yagona nusxa yuqorida: u havolani
// serverdan oladi, shuning uchun kim bosgani ham to'g'ri aniqlanadi.

function copyPairingLink() {
    if (typeof qalqonUlashOch === 'function') { qalqonUlashOch(); return; }
    openSubpage('modal-add-child');
    const isRu = (currentLang === 'ru');
    const msg = isRu
        ? "Каждый ребёнок подключается по своему одноразовому коду. Введите имя ребёнка — система выдаст код и ссылку."
        : "Har bir farzand o'zining bir martalik kodi bilan ulanadi. Farzand ismini kiriting — tizim kod va havola beradi.";
    if (tg && tg.showAlert) tg.showAlert(msg); else alert(msg);
}

const QALQON_APK_URL = 'https://github.com/abduquddus1990/ota-ona-nazorat/releases/download/apk/qalqon.apk';
// Play'dagi ilova ichida APK havolasi berilmaydi (Google Play qoidasi) —
// o'rniga ilovaning Play sahifasi.
const QALQON_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.shield.parentalguard';

/**
 * APK havolasini nusxa oladi — ota-ona uni farzandga yuborishi uchun.
 *
 * Nega tugma kerak: ilovani Telegram orqali fayl sifatida yuborish amalda
 * ishlamadi. GitHub artifact ZIP bo'lib tushadi, Android esa ZIP'ni
 * o'rnatolmaydi; APK'ning o'zi yuborilsa ham Telegram'ga "noma'lum
 * ilovalarni o'rnatish" ruxsati kerak bo'ladi. Havolani farzand
 * telefonining brauzerida ochish bu ikki to'siqning ikkalasini ham
 * chetlab o'tadi.
 */
function copyApkLink() {
    const isRu = (currentLang === 'ru');
    const url = isNativeApp ? QALQON_PLAY_URL : QALQON_APK_URL;
    const xabar = isNativeApp
        ? (isRu ? "Ссылка скопирована. Откройте её на телефоне ребёнка — откроется Qalqon в Google Play."
                : "Havola nusxalandi. Uni farzand telefonida oching — Google Play'da Qalqon ochiladi.")
        : isRu
        ? "Ссылка скопирована. Откройте её в браузере телефона ребёнка — файл скачается как .apk."
        : "Havola nusxalandi. Uni farzand telefonining brauzerida ochsangiz, fayl .apk bo'lib yuklanadi.";
    const xato = isRu ? "Не удалось скопировать. Ссылка: " : "Nusxa olinmadi. Havola: ";
    const koRsat = (matn) => { if (tg && tg.showAlert) tg.showAlert(matn); else alert(matn); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url)
            .then(() => koRsat(xabar))
            .catch(() => koRsat(xato + url));
    } else {
        koRsat(xato + url);
    }
}

// 9. LEAFLET MAP (BEPUL RADAR)
function initRadarMap() {
    const mapEl = document.getElementById('map');
    if (!mapEl || mapInstance) return;

    const child = childrenDatabase[currentChildKey];
    if (!child || !child.location) return;
    mapInstance = L.map('map', { zoomControl: false, attributionControl: false }).setView([child.location.lat, child.location.lng], 14);
    qalqonXaritaQatlami(mapInstance);

    farzandBelgisiniQoy(child.location.lat, child.location.lng, child.location.accuracy_m);
    // Ilgari bu yerda "ota-ona" nuqtasi ham chizilardi — farzanddan doimiy
    // masofaga surilgan, ya'ni ota-onaning HAQIQIY joyi emas edi. Xaritada
    // to'qima nuqta bo'lmasligi kerak, shuning uchun olib tashlandi.
    if (zonaKutmoqda) hududlarniChiz(zonaKutmoqda.zones, zonaKutmoqda.alerts);
}

function updateMapCoordinates() {
    const child = childrenDatabase[currentChildKey];
    if (mapInstance && child && child.location) {
        farzandBelgisiniQoy(child.location.lat, child.location.lng, child.location.accuracy_m);
        mapInstance.setView([child.location.lat, child.location.lng], 14);
    }
}

// Backend (Supabase) orqali "bu foydalanuvchi ota-onami yoki farzandmi" ekanini
// haqiqiy ma'lumotlar bazasidan tekshiradi (eski hardcoded ism ro'yxati o'rniga).
let realChildProfile = null;
async function fetchAndApplyRole() {
    // Hech qanday identifikator bo'lmasa (Telegramsiz va seanssiz) so'rov
    // yubormaymiz — u baribir 401 qaytaradi va kirish oynasi ochiladi.
    if (!hasAnyIdentity()) return;
    const uname = (typeof tg !== 'undefined' && tg?.initDataUnsafe?.user?.username) || null;
    const tid = (typeof tg !== 'undefined' && tg?.initDataUnsafe?.user?.id) || null;
    if (!uname && !tid && !webSessionToken() && !nativeAppIdentity()) return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'check_role' })
        });
        const data = await resp.json();

        // Server "bu hisob allaqachon ulangan farzand" desa, bu havoladagi
        // role parametridan ham kuchliroq dalil: u child_pairings jadvalidagi
        // haqiqiy yozuvga asoslanadi. Ilgali bu so'rov havolada role bo'lsa
        // butunlay o'tkazib yuborilardi — bot esa har doim &role=child bilan
        // yuboradi, ya'ni farzand uchun server hech qachon so'ralmasdi.
        if (data.role === 'child') {
            currentAppRole = 'child';
            localStorage.setItem('app_role', 'child');
            realChildProfile = data;
        } else if (data.role === 'parent' && !urlRole) {
            // Havolada role=child bo'lsa uni buzmaymiz: hali ulanmagan farzand
            // uchun server tabiiy ravishda "parent" deydi, chunki uning
            // child_pairings'da yozuvi yo'q — aks holda u rozilik oynasini
            // umuman ko'rmay, ota-ona panelini ochib yuborardi.
            const oldingi = currentAppRole;
            currentAppRole = 'parent';
            localStorage.setItem('app_role', 'parent');
            // Ekran allaqachon farzand rejimida chizilgan bo'lsa, uni shu
            // yerda to'g'rilaymiz. Ilgari faqat o'zgaruvchi yangilanardi,
            // ekran esa farzand panelida qolib ketardi — va ota-ona SOS
            // tugmasini ko'rib turardi.
            if (oldingi === 'child' && typeof switchAppRole === 'function') {
                switchAppRole('parent');
            }
        }
    } catch (e) {
        console.error('check_role sorovida xato:', e);
    }
}
// ============================================================================
// EKRAN KLAVIATURASI YOZILAYOTGAN MATNNI TO'SIB QO'YMASLIGI UCHUN
//
// Telefonda klaviatura ochilganda sahifa qisqarmaydi — u shunchaki matn
// maydonining ustiga chiqadi, va bola nima yozayotganini ko'rmaydi. Bu
// ayniqsa AI suhbatida sezilgan: kirish maydoni sahifaning eng pastida.
//
// Uchta narsa birga hal qiladi:
//  1) visualViewport orqali klaviatura balandligini o'lchaymiz va sahifa
//     ostiga shuncha bo'sh joy qo'shamiz — shunda maydon yuqoriga siljiydi;
//  2) pastdagi qat'iy (fixed) navigatsiyani yashiramiz, aks holda u
//     klaviatura ustida turib maydonni yana to'sardi;
//  3) fokusga kelgan maydonni ko'rinadigan qismning o'rtasiga olib kelamiz.
//
// visualViewport bo'lmagan eski brauzerda hech narsa buzilmaydi — shunchaki
// oldingi xatti-harakat qoladi.
// ============================================================================
/**
 * Maydonni klaviatura ustiga chiqaradi.
 *
 * scrollIntoView() bu yerda ISHLAMAYDI: u elementni butun oynaning
 * markaziga qo'yadi, klaviatura esa oynaning bir qismini yeb turganini
 * bilmaydi. Sinovda u maydonni atigi 19 piksel surdi va maydon baribir
 * klaviatura ostida qoldi. Shuning uchun hisobni o'zimiz qilamiz:
 * ko'rinadigan qismning pastki chegarasidan qancha oshib ketgan bo'lsa,
 * aynan shuncha suramiz.
 */
function ensureFieldVisible(el) {
    if (!el) return;
    const vv = window.visualViewport;
    const r = el.getBoundingClientRect();
    const korinadiganPast = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
    const oshib = r.bottom - korinadiganPast + 16; // 16px — nafas olish joyi
    if (oshib > 0) window.scrollBy({ top: oshib, behavior: 'smooth' });
}

function setupKeyboardHandling() {
    const vv = window.visualViewport;
    const navs = () => [
        document.getElementById('parentBottomNav'),
        document.getElementById('childBottomNav')
    ].filter(Boolean);

    // Navigatsiya allaqachon yashirin bo'lsa (masalan ota-ona panelida
    // bola navigatsiyasi), uni keyin ko'rinadigan qilib yubormaslik kerak.
    let hiddenByKeyboard = [];

    const apply = () => {
        const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        const ochiq = kb > 100; // 100px dan kichigi klaviatura emas

        document.body.style.paddingBottom = ochiq ? kb + 'px' : '';

        if (ochiq && !hiddenByKeyboard.length) {
            hiddenByKeyboard = navs().filter(n => !n.classList.contains('hidden'));
            hiddenByKeyboard.forEach(n => n.classList.add('hidden'));
        } else if (!ochiq && hiddenByKeyboard.length) {
            hiddenByKeyboard.forEach(n => n.classList.remove('hidden'));
            hiddenByKeyboard = [];
        }

        const el = document.activeElement;
        if (ochiq && el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) {
            // Padding qo'shilgandan keyin brauzer o'lchamlarni qayta
            // hisoblab ulgursin, aks holda eski joy bo'yicha suriladi.
            requestAnimationFrame(() => ensureFieldVisible(el));
        }
    };

    if (vv) {
        let raf = null;
        const onChange = () => {
            if (raf) cancelAnimationFrame(raf);
            raf = requestAnimationFrame(apply);
        };
        vv.addEventListener('resize', onChange);
        vv.addEventListener('scroll', onChange);
    }

    // Klaviatura ochilishi kechikadi, shuning uchun fokusdan keyin biroz
    // kutib, maydonni ko'rinadigan joyga suramiz. visualViewport yo'q
    // bo'lsa ham bu qism ishlaydi va muammoning katta qismini yopadi.
    document.addEventListener('focusin', (e) => {
        const el = e.target;
        if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
        // Ikki marta: klaviatura chiqish animatsiyasi telefonlarda turlicha
        // davom etadi, bitta o'lchov bilan tegib ketish mumkin.
        setTimeout(() => ensureFieldVisible(el), 350);
        setTimeout(() => ensureFieldVisible(el), 700);
    });
}

// Android ilova animatsiyani o'zi, sahifa yuklanmasdan OLDIN ko'rsatadi
// (?nativeSplash=1). Bu holda sahifa o'z animatsiyasini qaytarmaydi, faqat
// tayyor bo'lganini aytadi — ilova shunda animatsiyani olib tashlaydi.
const NATIVE_SPLASH = new URLSearchParams(location.search).get('nativeSplash') === '1';
let nativeReadySent = false;
function nativePanelReady() {
    if (nativeReadySent) return;
    nativeReadySent = true;
    try {
        if (window.QalqonNative && window.QalqonNative.panelReady) window.QalqonNative.panelReady();
    } catch (e) {}
}

// DOM Init
document.addEventListener('DOMContentLoaded', async () => {
    setupKeyboardHandling();
    setTheme(currentTheme);
    applyLanguageTranslations();
    updateAuthUI();
    await fetchAndApplyRole();
    switchAppRole(currentAppRole);
    renderChildSelectDropdown();
    renderActiveChild();
    renderSchoolCurriculum();
    initRadarMap();
    // Telegramdan tashqarida va seanssiz bo'lsa — avval kirish oynasi.
    if (checkWebLoginNeeded()) { nativePanelReady(); return; }
    checkChildConsentStatus();
    prefillInviteCodeFromUrl();
    // Farzandlar ro'yxatini serverdan yangilaymiz. Fon rejimida:
    // javob kelgach funksiya o'zi qayta render qiladi.
    // Avval oila kodini serverdan olamiz (849210 kabi eski, telefonda
    // qolgan kodlar shu yerda almashadi), keyin farzandlar ro'yxatini.
    // Ro'yxatdan o'tish oynasi ham shu javobga qarab ochiladi
    // (syncFamilyFromServer ichida) — server javob bermasa (oflayn),
    // eski mahalliy belgiga qaytamiz, aks holda hech narsa ko'rsatilmay
    // qolardi.
    // my_family, plan_status, list_geofences — hammasi FAQAT ota-onaga
    // tegishli (serverda "Faqat ota-ona" bilan rad etiladi). Farzand
    // (Telegram yoki Android qurilma) uchun bu chaqiruvlar hech qachon
    // muvaffaqiyatli bo'lmaydi va konsolda foydasiz 401 xatolar qoldiradi —
    // shuning uchun faqat ota-ona rolida yuboriladi.
    if (currentAppRole === 'parent') {
        // Kirish animatsiyasi: kunning birinchi ochilishida to'liq sahna,
        // kartada farzandning haqiqiy holati (splash.js).
        if (typeof showPanelSplash === 'function' && !NATIVE_SPLASH) {
            showPanelSplash(
                fetch(QALQON_BOT_FN, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'radar_status' })
                }).then(r => r.json()).catch(() => null)
            );
        }
        // Oila kodi telefonda saqlangan bo'lsa, farzandlar ro'yxati oila
        // ma'lumoti bilan BIR VAQTDA so'raladi. Server uzoqda (har so'rov
        // ~1 s) va ketma-ket kutish panelni shuncha kechiktirardi. Server
        // oilani so'rovchidan o'zi aniqlaydi; kod o'zgargan bo'lsa (eski
        // telefon kodi) — ro'yxat yangi kod bilan qayta so'raladi.
        const oldingiKod = familyCode;
        const bolalarParallel = (oldingiKod && String(oldingiKod).length === 6) ? syncChildrenFromServer() : null;
        syncFamilyFromServer()
            .then((ok) => { if (!ok) checkParentOnboarding(); })
            .then(() => (bolalarParallel && familyCode === oldingiKod) ? bolalarParallel : syncChildrenFromServer())
            .then(() => {
                // Farzandlar ro'yxati kelgandan KEYIN: undan oldin chaqirsak
                // ro'yxat hali bo'sh bo'lib, "farzand qo'shing" qadami
                // farzandi borlarga ham ko'rinardi.
                maybeShowOnboarding();
                refreshPlanStatus();
                loadGeofences();
                // Taklif kartasi va radar holati — ikkalasi ham oila kodi
                // serverdan kelgandan KEYIN. checkParentOnboarding ichida
                // chaqirilgan edi, u esa faqat server javob bermaganda ishlaydi,
                // ya'ni normal holatda bu ikkisi hech qachon ko'rinmasdi.
                renderReferral();
                renderRadarStatus();
            })
            // Farzandlar va oila ma'lumoti joyida — panelni ko'rsatsa bo'ladi.
            .finally(nativePanelReady);
    } else {
        nativePanelReady();
    }
});

function openUsernameGuideModal() {
    closeSubpage();
    openSubpage('modal-username-guide');
}

function handleCompleteParentOnboarding() {
    const isRu = (currentLang === 'ru');

    // Username MAJBURIY: butun tizim shu bo'yicha ishlaydi — farzand taklifi
    // ham, oila a'zosini tanish ham. Bo'sh qoldirilsa, yozuv keyin hech kimga
    // bog'lanmay qolardi.
    const requiredUsernames = [
        ['onboardParentUsername', isRu ? "Telegram username отца" : "Otaning Telegram username'i"],
        ['onboardChildUsername', isRu ? "Telegram username ребёнка" : "Farzandning Telegram username'i"],
    ];
    for (const [id, label] of requiredUsernames) {
        const value = (document.getElementById(id)?.value || '').trim().replace('@', '');
        if (!value) {
            alert((isRu ? "⚠️ Обязательное поле: " : "⚠️ Majburiy maydon: ") + label);
            document.getElementById(id)?.focus();
            return;
        }
    }
    const childNameValue = (document.getElementById('onboardChildName')?.value || '').trim();
    if (!childNameValue) {
        alert(isRu ? "⚠️ Введите имя ребёнка!" : "⚠️ Farzandning ismini kiriting!");
        document.getElementById('onboardChildName')?.focus();
        return;
    }

    // Parol birinchi ro'yxatdan o'tishda majburiy. Keyin tahrirlashda bo'sh
    // qoldirilsa — eskisi o'z holicha qoladi (server uni o'chirmaydi).
    const password = document.getElementById('onboardPassword')?.value || '';
    if (!savedProfileHasPassword && !password) {
        alert(isRu
            ? "⚠️ Придумайте пароль — он нужен для входа без Telegram."
            : "⚠️ Parol o'ylab toping — u Telegramsiz kirish uchun kerak.");
        document.getElementById('onboardPassword')?.focus();
        return;
    }
    if (password && password.length < 6) {
        alert(isRu ? "⚠️ Пароль — минимум 6 символов." : "⚠️ Parol kamida 6 ta belgidan iborat bo'lsin.");
        document.getElementById('onboardPassword')?.focus();
        return;
    }

    const familyName = document.getElementById('onboardFamilyName')?.value.trim() || "Bizning Oila";
    const parentName = document.getElementById('onboardParentName')?.value.trim() || "Ota";
    const parentPhone = document.getElementById('onboardParentPhone')?.value.trim() || "";
    const parentUsername = document.getElementById('onboardParentUsername')?.value.trim().replace('@', '') || "";
    
    const motherName = document.getElementById('onboardMotherName')?.value.trim() || "";
    const motherPhone = document.getElementById('onboardMotherPhone')?.value.trim() || "";
    const motherUsername = document.getElementById('onboardMotherUsername')?.value.trim().replace('@', '') || "";

    const childName = document.getElementById('onboardChildName')?.value.trim() || "Aliyor";
    const childGrade = document.getElementById('onboardChildGrade')?.value || "5";
    const childUsername = document.getElementById('onboardChildUsername')?.value.trim().replace('@', '') || "";

    const familyData = {
        familyName,
        father: { name: parentName, phone: parentPhone, username: parentUsername },
        mother: { name: motherName, phone: motherPhone, username: motherUsername },
        children: [{ name: childName, grade: childGrade, username: childUsername, consented: false }],
        code: (function() {
            if (familyCode && String(familyCode).length === 6) return String(familyCode);
            const tgId = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.user && window.Telegram.WebApp.initDataUnsafe.user.id;
            if (tgId) {
                const derived = generateFamilyCode(tgId);
                familyCode = derived;
                localStorage.setItem("parent_family_code", derived);
                updateDisplayFamilyCode();
                return derived;
            }
            return null;
        })(),
        status: "pending"
    };

    localStorage.setItem('qalqon_family_profile', JSON.stringify(familyData));
    if (familyData.code) {
        familyCode = String(familyData.code);
        localStorage.setItem('parent_family_code', familyCode);
        updateDisplayFamilyCode();
    }
    localStorage.setItem('parent_onboarded', 'true');
    localStorage.setItem('auth_status', 'pending');

    // Yangi farzandni bazaga qo'shish
    if (childName) {
        const childId = `CH-${Math.floor(100 + Math.random() * 900)}`;
        childrenDatabase[childId] = {
            id: childId,
            name: `${childName} (${childGrade}-sinf)`,
            grade: parseInt(childGrade),
            username: childUsername,
            avatar: "👦",
            battery: 92,
            streak: 5,
            points: 120,
            consented: false,
            location: { lat: 41.3111, lng: 69.2797, address: "Toshkent shahri (Rozilik kutilmoqda)" },
            schedule: [
                { time: "08:00", subject: "Matematika", room: "204-xona", status: "finished" }
            ],
            apps: [
                { name: "YouTube", time: "45d", percent: 40, category: "Ta'lim / Video", color: "bg-red-500", icon: "▶️" }
            ]
        };
        saveChildrenDatabase();
        currentChildKey = childId;
        renderChildSelectDropdown();
        renderActiveChild();
    }

    closeSubpage();

    // Javobni KUTAMIZ: allaqachon tasdiqlangan oila uchun server yangi so'rov
    // yubormaydi, shuning uchun "kutilmoqda" oynasini va "adminga yuborildi"
    // xabarini ko'rsatish noto'g'ri bo'lardi.
    // Parol berilgan bo'lsa, brauzer/ilovada server Telegram kodini so'raydi.
    tasdiqBilanYubor({
            type: 'parent_registration_request',
            familyName: familyName,
            parentName: parentName,
            parentUsername: parentUsername,
            parentPhone: parentPhone,
            motherName: motherName,
            motherUsername: motherUsername,
            childName: childName,
            childGrade: childGrade,
            childUsername: childUsername,
            password: password || undefined,
            ref: new URLSearchParams(window.location.search).get('ref') || undefined,
            // Taklifni bola yuborgan bo'lsa, kim yuborganini ham olib o'tamiz —
            // mukofot oilaga tushadi, lekin tabrik o'sha bolaga boradi.
            refChild: new URLSearchParams(window.location.search).get('refc') || undefined
    }).then(data => {
        if (data && data.bekor) {
            alert(isRu ? "Изменения не сохранены." : "O'zgarishlar saqlanmadi.");
            return;
        }
        if (data && data.ok === false && data.error) {
            alert((isRu ? "⚠️ Не сохранено: " : "⚠️ Saqlanmadi: ") + data.error);
            return;
        }
        if (data && data.alreadyApproved) {
            localStorage.setItem('auth_status', 'approved');
            alert(isRu
                ? "✅ Данные семьи обновлены. Ваш аккаунт уже подтверждён — повторный запрос администратору не отправлялся."
                : "✅ Oila ma'lumotlari yangilandi. Profilingiz allaqachon tasdiqlangan — adminga qayta so'rov yuborilmadi.");
            return;
        }
        // Yangi oila darhol tasdiqlanadi (server). Ilgari baribir "tasdiqni kuting,
        // demo rejimda davom eting" oynasi chiqib, odam birinchi qadamda ketib
        // qolardi. Endi keyingi haqiqiy qadam — farzandni ulash ochiladi.
        if (data && data.approved) {
            localStorage.setItem('auth_status', 'approved');
            if (typeof window.qalqonUlashOch === 'function') window.qalqonUlashOch();
            else alert(isRu ? "✅ Готово! Теперь подключите ребёнка." : "✅ Tayyor! Endi farzandingizni ulang.");
            return;
        }
        const pendingOverlay = document.getElementById('pendingApprovalOverlay');
        if (pendingOverlay) pendingOverlay.classList.remove('hidden');
        alert(isRu
            ? "✅ Данные семьи сохранены и отправлены администратору на подтверждение!"
            : "✅ Oila ma'lumotlari saqlandi va administrator tasdig'iga yuborildi!");
    }).catch(err => {
        console.error('parent_registration_request error:', err);
        alert(isRu ? "⚠️ Сервер не отвечает. Попробуйте позже." : "⚠️ Server javob bermadi. Keyinroq urinib ko'ring.");
    });
}

// ============================================================================
// XAVFSIZ HUDUDLAR — ota-ona ekrani
//
// Server tomoni ancha oldin tayyor edi (save_geofence_zone, evaluateGeofences),
// lekin hududni QO'SHADIGAN ekran yo'q edi. Ya'ni "maktabga kirdi", "uyga
// keldi" xabarlari va kechki tekshiruv haqiqiy oilada hech qachon ishlay
// olmasdi — hudud bo'lmasa, tekshiriladigan narsa ham yo'q.
//
// Joyni tanlashning uchta yo'li bor va uchalasi ham kerak:
//   1) xaritani bosish — eng aniq, lekin manzilni bilish kerak;
//   2) "farzandim shu yerda" — bola maktabda turganda bir bosishda;
//   3) "men shu yerdaman" — ota-ona uyda turganda.
// ============================================================================

let zoneMap = null;
let zoneMarker = null;
let zoneCircle = null;
let zonePoint = null;

function openZonesModal() {
    openSubpage('modal-zones');
    // Modal ochilgach xarita o'lchamini bilishi uchun biroz kutamiz —
    // yashirin elementda Leaflet noto'g'ri o'lcham oladi.
    setTimeout(() => {
        initZoneMap();
        loadZoneList();
    }, 250);
}

function initZoneMap() {
    const el = document.getElementById('zoneMap');
    if (!el || typeof L === 'undefined') return;

    if (!zoneMap) {
        // Toshkent markazi — boshlang'ich nuqta sifatida.
        zoneMap = L.map('zoneMap', { zoomControl: true, attributionControl: false })
            .setView([41.3111, 69.2797], 13);
        qalqonXaritaQatlami(zoneMap);
        zoneMap.on('click', (e) => setZonePoint(e.latlng.lat, e.latlng.lng));
    }
    zoneMap.invalidateSize();
}

function setZonePoint(lat, lng) {
    zonePoint = { lat: lat, lng: lng };
    const r = Number(document.getElementById('zoneRadius').value) || 150;

    if (!zoneMarker) {
        zoneMarker = L.marker([lat, lng], { draggable: true }).addTo(zoneMap);
        zoneMarker.on('dragend', () => {
            const p = zoneMarker.getLatLng();
            setZonePoint(p.lat, p.lng);
        });
    } else {
        zoneMarker.setLatLng([lat, lng]);
    }

    if (!zoneCircle) {
        zoneCircle = L.circle([lat, lng], { radius: r, color: '#1d6fe0', weight: 3, fillColor: '#1d6fe0', fillOpacity: 0.16 }).addTo(zoneMap);
    } else {
        zoneCircle.setLatLng([lat, lng]);
        zoneCircle.setRadius(r);
    }

    zoneMap.setView([lat, lng], Math.max(zoneMap.getZoom(), 15));
    const c = document.getElementById('zoneCoords');
    if (c) c.textContent = '📍 ' + lat.toFixed(5) + ', ' + lng.toFixed(5);
}

function onZoneRadiusChange() {
    const r = Number(document.getElementById('zoneRadius').value) || 150;
    const lbl = document.getElementById('zoneRadiusLabel');
    if (lbl) lbl.textContent = r + ' m';
    if (zoneCircle) zoneCircle.setRadius(r);
}

function setZoneName(name) {
    const el = document.getElementById('zoneName');
    if (el) el.value = name;
    // Maktabga kelish vaqti farzandning SMENASIDAN olinadi. Ilgari hammaga
    // 08:00 qo'yilardi — ikkinchi smenadagi bola hech qachon ball olmasdi.
    const t = document.getElementById('zoneArriveBy');
    if (t && name === 'Maktab' && !t.value) {
        const child = childrenDatabase[currentChildKey] || {};
        t.value = child.schoolArriveBy || '08:00';
    }
}

function setZoneArrive(time) {
    const t = document.getElementById('zoneArriveBy');
    if (t) t.value = time;
}

async function zoneUseChildLocation() {
    const msg = document.getElementById('zoneCoords');
    if (msg) msg.textContent = 'Farzandingiz joyi so\'ralmoqda...';
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'radar_status' })
        });
        const d = await resp.json();
        const kid = (d.children || []).find(k => k.childId === currentChildKey) || (d.children || [])[0];
        if (!kid || !kid.lastPing) {
            if (msg) msg.textContent = 'Farzandingizdan hali joylashuv kelmagan. Xaritadan tanlang.';
            return;
        }
        setZonePoint(kid.lastPing.lat, kid.lastPing.lng);
    } catch (e) {
        console.error('zoneUseChildLocation:', e);
        if (msg) msg.textContent = 'Server javob bermadi.';
    }
}

function zoneUseMyLocation() {
    const msg = document.getElementById('zoneCoords');
    if (!navigator.geolocation) {
        if (msg) msg.textContent = 'Bu qurilmada joylashuv mavjud emas. Xaritadan tanlang.';
        return;
    }
    if (msg) msg.textContent = 'Joylashuvingiz aniqlanmoqda...';
    navigator.geolocation.getCurrentPosition(
        (pos) => setZonePoint(pos.coords.latitude, pos.coords.longitude),
        () => {
            // Telegram ichidagi brauzer ruxsat bermasligi mumkin — bu xato
            // emas, shunchaki boshqa yo'ldan borish kerak.
            if (msg) msg.textContent = 'Joylashuvga ruxsat berilmadi. Xaritadan qo\'lda tanlang.';
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
}

async function loadZoneList() {
    const list = document.getElementById('zoneList');
    if (!list) return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'list_geofences', childId: currentChildKey })
        });
        const d = await resp.json();
        const zones = (d.zones || []).map(z => Object.assign({}, z, { name: tozaNom(z.name) }));
        zonaRoyxati = zones;

        if (!zones.length) {
            list.innerHTML = '<div class="text-[10px] text-slate-500 p-2.5 rounded-xl bg-slate-900/50 border border-slate-800">Hali hudud qo\'shilmagan.</div>';
            return;
        }

        list.innerHTML = zones.map((z, i) =>
            '<div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">' +
                '<div class="min-w-0">' +
                    '<div class="text-[11px] font-bold text-white">' + escapeHtml(z.name) + '</div>' +
                    '<div class="text-[9px] text-slate-400">' + z.radius_m + ' m' +
                        (z.arrive_by ? ' · kelish: ' + z.arrive_by : '') + '</div>' +
                '</div>' +
                '<div class="flex gap-1.5">' +
                    // Ilgari onclick="deleteZone("Maktab")" chiqardi: ichki qo'shtirnoq
                    // atributni yopib, ✏️ va 🗑 umuman ishlamasdi. Endi faqat raqam.
                    '<button onclick="editZone(zonaRoyxati[' + i + '])" class="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] text-slate-200">✏️</button>' +
                    '<button onclick="deleteZone(zonaRoyxati[' + i + '].name)" class="px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-[10px] text-rose-300">🗑</button>' +
                '</div>' +
            '</div>').join('');
    } catch (e) {
        console.error('list_geofences:', e);
    }
}

// Hudud ro'yxatidagi tugmalar shu massivdagi tartib raqami bilan ishlaydi.
let zonaRoyxati = [];

function editZone(z) {
    if (!z) return;
    document.getElementById('zoneName').value = z.name || '';
    document.getElementById('zoneRadius').value = z.radius_m || 150;
    document.getElementById('zoneArriveBy').value = z.arrive_by || '';
    onZoneRadiusChange();
    initZoneMap();
    setZonePoint(Number(z.center_lat), Number(z.center_lng));
}

async function deleteZone(name) {
    const savol = '«' + name + '» hududini o\'chiramizmi? Bu hudud bo\'yicha kelish-ketish xabarlari to\'xtaydi.';
    const bajar = async () => {
        try {
            await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'delete_geofence_zone', childId: currentChildKey, name: name })
            });
            loadZoneList();
        } catch (e) { console.error('delete_geofence_zone:', e); }
    };
    if (tg && tg.showConfirm) tg.showConfirm(savol, (ha) => { if (ha) bajar(); });
    else if (confirm(savol)) bajar();
}

async function saveZone() {
    const msg = document.getElementById('zoneSaveMsg');
    const btn = document.getElementById('zoneSaveBtn');
    const name = (document.getElementById('zoneName').value || '').trim();
    const radius = Number(document.getElementById('zoneRadius').value) || 150;
    const arriveBy = (document.getElementById('zoneArriveBy').value || '').trim();

    if (!name) { msg.innerHTML = '<span class="text-rose-300">Hudud nomini yozing.</span>'; return; }
    if (!zonePoint) { msg.innerHTML = '<span class="text-rose-300">Xaritadan joyni tanlang.</span>'; return; }
    if (!currentChildKey) { msg.innerHTML = '<span class="text-rose-300">Avval farzandni tanlang.</span>'; return; }

    if (btn) { btn.disabled = true; btn.textContent = 'Saqlanmoqda...'; }
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'save_geofence_zone',
                childId: currentChildKey,
                name: name,
                lat: zonePoint.lat,
                lng: zonePoint.lng,
                radiusM: radius,
                arriveBy: arriveBy || null
            })
        });
        const d = await resp.json();
        if (!d.ok) {
            msg.innerHTML = '<span class="text-amber-300">' + escapeHtml(d.error || 'Saqlanmadi') + '</span>';
        } else {
            msg.innerHTML = '<span class="text-emerald-300">✅ «' + escapeHtml(name) + '» saqlandi.</span>';
            // Maktab vaqti o'zgarsa — farzandning smenasi ham shunga o'tadi
            // (11:00 dan keyingi vaqt — 2-smena).
            if (/maktab|школ|litsey|лицей|gimnaz|гимназ/i.test(name) && arriveBy) {
                const shift = Number(arriveBy.slice(0, 2)) >= 11 ? 2 : 1;
                fetch(QALQON_BOT_FN, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'update_child_school', childId: currentChildKey, schoolShift: shift, schoolArriveBy: arriveBy })
                }).then(r => r.json()).then(r => {
                    const c = childrenDatabase[currentChildKey];
                    if (r.ok && c) { c.schoolShift = r.schoolShift; c.schoolArriveBy = r.schoolArriveBy; }
                }).catch(() => {});
            }
            document.getElementById('zoneName').value = '';
            document.getElementById('zoneArriveBy').value = '';
            loadZoneList();
        }
    } catch (e) {
        console.error('save_geofence_zone:', e);
        msg.innerHTML = '<span class="text-rose-300">Server javob bermadi.</span>';
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = '💾 Hududni saqlash'; }
    }
}

// ============================================================================
// BILDIRISHNOMALAR
// ============================================================================

async function openNotificationsModal() {
    openSubpage('modal-notifications');
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'notification_settings' })
        });
        const d = await resp.json();
        if (d.ok) paintDigestToggle(d.digestEnabled);
    } catch (e) { console.error('notification_settings:', e); }
}

function paintDigestToggle(on) {
    const btn = document.getElementById('digestToggle');
    if (!btn) return;
    btn.dataset.on = on ? '1' : '0';
    btn.textContent = on ? '✅ Yoqilgan' : '⭕️ O\'chirilgan';
    btn.className = on
        ? 'px-3 py-1.5 rounded-xl border text-[10px] font-bold transition bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
        : 'px-3 py-1.5 rounded-xl border text-[10px] font-bold transition bg-slate-800 border-slate-700 text-slate-300';
}

async function toggleDigest() {
    const btn = document.getElementById('digestToggle');
    if (!btn) return;
    const next = btn.dataset.on !== '1';
    btn.textContent = '...';
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'notification_settings', digestEnabled: next })
        });
        const d = await resp.json();
        paintDigestToggle(d.ok ? d.digestEnabled : !next);
    } catch (e) {
        console.error('toggleDigest:', e);
        paintDigestToggle(!next);
    }
}

// ============================================================================
// PANEL OSTIDAGI YANGI BO'LIMLAR: "Qo'shimcha" va "O'yinlar"
//
// Kartalar KO'CHIRILADI, nusxalanmaydi. Nusxalansa, bitta karta ikki joyda
// turib, ikkalasi ham bir xil id bilan yangilanishga urinardi va faqat
// birinchisi ishlardi — bu esa "tugma bosilyapti, hech narsa bo'lmayapti"
// degan eng chalg'ituvchi nuqson turi.
//
// Ota-ona va bola paneli bir vaqtda ochiq bo'lmaydi, shuning uchun o'yinlar
// bloki ham ikkalasi o'rtasida ko'chib yuraveradi.
// ============================================================================

function moveNode(id, hostId) {
    const el = document.getElementById(id);
    const host = document.getElementById(hostId);
    if (!el || !host) return false;
    if (el.parentElement !== host) host.appendChild(el);
    el.classList.remove('hidden');
    return true;
}

/**
 * Ijtimoiy tarmoq havolalari: Telegram ichida t.me — Telegramning o'zida,
 * boshqalari tashqi brauzerda; Android ilovada — tashqi ilovada (WebView
 * ichida Instagram/YouTube ochilsa, foydalanuvchi ilovaga qaytolmay qoladi).
 * false qaytsa — havolani o'zimiz ochdik.
 */
function tashqiHavola(url) {
    try {
        if (window.QalqonNative && window.QalqonNative.openExternal) { window.QalqonNative.openExternal(url); return false; }
        if (tg && /^https:\/\/t\.me\//.test(url) && tg.openTelegramLink) { tg.openTelegramLink(url); return false; }
        if (tg && tg.openLink && tg.initData) { tg.openLink(url); return false; }
    } catch (e) {}
    return true;
}

/** Sozlamalar — ota-onada pastki paneldagi 4-bo'lim. */
function openSettings() {
    if (currentAppRole === 'child') switchChildTab('child-tab-settings');
    else switchTab('tab-settings');
}

/** Sarlavhadagi profil doirasi: ota-onaga "Mening oilam", farzandga o'z sozlamalari. */
function openMyFamily() {
    if (currentAppRole === 'child') { openSettings(); return; }
    openSubpage('modal-my-family');
}

/** Chiqish faqat Android ilovada va brauzer seansida bor (Telegramda — yo'q). */
function chiqishMumkin() {
    try {
        if (window.QalqonNative && window.QalqonNative.logout) return true;
        return !!localStorage.getItem('web_session_token');
    } catch (e) { return false; }
}

/**
 * Hisobdan chiqish: serverdagi seans bekor qilinadi (token boshqa joyda
 * qolib ketgan bo'lsa ham ishlamaydi), keyin ilova kirish ekraniga qaytadi.
 * Android bu telefonning push manzilini ham o'chiradi — aks holda chiqqan
 * telefonga oilaning SOS xabarlari kelib turaverardi.
 */
function hisobdanChiqish() {
    const savol = "Shu telefonda hisobdan chiqasizmi? Oila, farzandlar va tarix saqlanib qoladi — keyin qayta kirasiz.";
    const chiq = async (ha) => {
        if (!ha) return;
        try {
            await fetch(QALQON_BOT_FN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'web_logout' })
            });
        } catch (e) {}
        try { localStorage.removeItem('web_session_token'); } catch (e) {}
        if (window.QalqonNative && window.QalqonNative.logout) { window.QalqonNative.logout(); return; }
        location.reload();
    };
    if (tg && tg.showConfirm && tg.initData) tg.showConfirm(savol, chiq); else chiq(confirm(savol));
}

async function renderMyFamily() {
    if (currentAppRole !== 'parent') return;
    const q = (type) => fetch(QALQON_BOT_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
    }).then(r => r.json()).catch(() => null);

    // Farzandlar ro'yxati telefonda allaqachon bor (serverdan sinxronlangan).
    const kidsBox = document.getElementById('myFamilyKids');
    if (kidsBox) {
        const kids = Object.values(childrenDatabase || {});
        kidsBox.innerHTML = kids.length ? kids.map(c =>
            '<div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2">' +
                '<div class="text-[11px] font-bold text-white truncate">👦 ' + escapeHtml(c.name || 'Farzand') + '</div>' +
                '<div class="text-[10px] text-slate-400 shrink-0">' + (c.grade ? escapeHtml(c.grade) + '-sinf' : '') + '</div>' +
            '</div>'
        ).join('') : '<div class="text-[10px] text-slate-400">Hali farzand qo\'shilmagan.</div>';
    }
    renderCoParents();

    const chiqish = document.getElementById('myFamilyLogout');
    if (chiqish) chiqish.classList.toggle('hidden', !chiqishMumkin());

    const [fam, plan, tgHolat] = await Promise.all([q('my_family'), q('plan_status'), q('link_telegram_status')]);
    const p = (fam && fam.profile) || {};
    const ism = document.getElementById('myFamilyName');
    const sub = document.getElementById('myFamilySub');
    const tgEl = document.getElementById('myFamilyTg');
    const planEl = document.getElementById('myFamilyPlan');
    if (ism) ism.textContent = p.parent_name || 'Ota-ona';
    if (sub) {
        const qism = [];
        if (p.family_name) qism.push(p.family_name);
        if (fam && fam.familyCode) qism.push('Oila kodi: ' + fam.familyCode);
        sub.textContent = qism.join(' · ');
    }
    if (tgEl) {
        const ulangan = !!(tgHolat && tgHolat.linked);
        tgEl.textContent = ulangan ? '✅ Telegram ulangan — SOS va xabarlar keladi' : '⚠️ Telegram ulanmagan — SOS kelmaydi';
        tgEl.className = 'text-[10px] font-bold ' + (ulangan ? 'text-emerald-300' : 'text-amber-300');
    }
    if (planEl && plan && plan.ok) {
        planEl.textContent = plan.plan === 'pro'
            ? 'Pro — cheklovsiz'
            : 'Bepul' + (typeof plan.remaining === 'number' && plan.remaining >= 0
                ? ' · ' + plan.remaining + ' ta joylashuv so\'rovi qoldi' + ' (bugun)'
                : '');
    }
}

/** Ota-ona: "Farzand" bo'limi kataklari. */
function renderParentExtras() {
    const grid = document.getElementById('parentExtrasGrid');
    if (!grid) return;

    const tiles = [
        { emoji: '🎓', name: 'AI murabbiy', desc: "Darslar va maslahatlar", fn: "switchTab('tab-ai')" },
        { emoji: '🎮', name: "O'yinlar", desc: 'Farzand bilan birga', fn: "switchTab('tab-games')" },
        { emoji: '🧠', name: 'Farzandingiz haqida', desc: 'Haftalik tahlil va suhbat savollari', fn: 'openWeeklyReport()' },
        { emoji: '💰', name: 'Ball tizimi', desc: "Ball kursi va sovg'alar ro'yxati", fn: 'openTimeBankRules()' },
        { emoji: '🗺️', name: 'Kun marshruti', desc: "Bugun qayerlarda bo'ldi", fn: "switchTab('tab-radar'); setTimeout(renderDayRoute, 500);" },
        { emoji: '📍', name: 'Xavfsiz hududlar', desc: 'Uy va maktabni belgilang', fn: 'openZonesModal()' },
        { emoji: '🔔', name: 'Bildirishnomalar', desc: 'Nima va qachon keladi', fn: 'openNotificationsModal()' },
        { emoji: '🎮', name: "Farzand o'yinlari", desc: "Kim bilan online o'ynagan", fn: 'openFamilyMatches()' },
        { emoji: '💬', name: 'Oila chati', desc: "Uy vazifasi, sovg'alar, xabarlar", fn: 'openFamilyChat()' }
    ];

    grid.innerHTML = tiles.map(t =>
        '<button onclick="' + t.fn + '" class="p-3 rounded-2xl bg-slate-900/70 border border-slate-700 hover:border-cyan-500/60 transition text-left">' +
            '<div class="text-xl">' + t.emoji + '</div>' +
            '<div class="text-[11px] font-bold text-white mt-1">' + t.name + '</div>' +
            '<div class="text-[9px] text-slate-400">' + t.desc + '</div>' +
        '</button>').join('');
}

/** Bola: "Qo'shimcha" bo'limiga kartalarni ko'chiramiz. */
function mountChildExtras() {
    ['leagueCard', 'childReferralCard', 'pomodoroCard']
        .forEach(id => moveNode(id, 'childExtrasHost'));

    const host = document.getElementById('childExtrasHost');
    if (host && !host.children.length) {
        host.innerHTML = '<div class="text-[10px] text-slate-500">Bo\'limlar yuklanmoqda...</div>';
    }
}

/** O'yinlar bloki qaysi panelda ochilgan bo'lsa, o'sha yerga ko'chadi. */
function mountGamesInto(hostId) {
    const host = document.getElementById(hostId);
    if (!host) return;
    if (!document.getElementById('gamesGrid')) return;
    moveNode('gamesGrid', hostId);
    moveNode('gameStage', hostId);
    // gameStage o'yin ochilmaguncha yashirin turishi kerak.
    const stage = document.getElementById('gameStage');
    if (stage && !stage.innerHTML.trim()) stage.classList.add('hidden');
    renderGamesGrid();
}


// ============================================================================
// AI KUNLIK CHEGARASI
//
// Buni ko'rsatish ataylab: bepul tarifimiz boshqa bepul AI xizmatlaridan
// ancha ochiq (ChatGPT bepul tarifida kuchli model uchun taxminan 10 ta /
// 5 soat). Foydalanuvchi buni bilmasa, ustunlik yo'qdek bo'ladi.
// ============================================================================

async function renderAiQuota() {
    const box = document.getElementById('aiQuotaBar');
    const txt = document.getElementById('aiQuotaText');
    if (!box || !txt) return;
    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'ai_quota' })
        });
        const d = await resp.json();
        if (!d.ok) return;

        const oz = d.remaining <= 3;
        txt.textContent = d.remaining + ' / ' + d.dailyLimit + ' qoldi';
        txt.className = 'font-bold ' + (oz ? 'text-amber-300' : 'text-emerald-300');

        const izoh = box.querySelector('span');
        if (izoh) {
            izoh.textContent = d.plan === 'pro'
                ? 'Pro: kuniga ' + d.dailyLimit + ' ta savol'
                : "Bepul: kuniga " + d.freeDaily + " ta — ko'pchilik AI xizmatlaridan ko'proq";
        }
    } catch (e) {
        console.error('ai_quota:', e);
    }
}

// ============================================================================
// "FARZANDINGIZ HAQIDA" — HAFTALIK TAHLIL
//
// Reels tahlilining o'rnini bosadigan ekran. U bola NIMA KO'RGANINI emas,
// NIMA HIS QILAYOTGANINI ko'rsatadi — va faqat haqiqiy ma'lumotdan:
// fokus vaqti, kayfiyat kundaligi, AI do'st bilan suhbat.
//
// Bolaning yozgan gaplari bu yerda KO'RSATILMAYDI. Faqat xulosa. Aks holda
// bu suhbat emas, o'qib chiqish bo'lardi.
// ============================================================================

async function openWeeklyReport() {
    openSubpage('modal-weekly');
    const body = document.getElementById('weeklyBody');
    if (!body) return;
    body.innerHTML = '<div class="text-center py-8 text-[11px] text-slate-400">🧠 Hafta tahlil qilinmoqda...</div>';

    try {
        const resp = await fetch(QALQON_BOT_FN, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'weekly_report', childId: currentChildKey })
        });
        const d = await resp.json();

        if (!d.ok) {
            body.innerHTML = '<div class="text-[11px] text-rose-300 text-center py-6">' + escapeHtml(d.error || 'Xato') + '</div>';
            return;
        }
        if (d.empty) {
            body.innerHTML = '<div class="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">' +
                escapeHtml(d.message) + '</div>';
            return;
        }

        const r = d.report || {};
        const st = d.stats || {};
        const kayf = st.kayfiyat || {};
        const kayfNom = { great: "zo'r", good: 'yaxshi', tired: 'charchagan', sad: 'xafa' };
        const kayfMatn = Object.keys(kayf).map(k => (kayfNom[k] || k) + ': ' + kayf[k]).join(' · ') || "belgilanmagan";

        let html = '';

        if (r.xavf && String(r.xavf).trim()) {
            html += '<div class="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/50 space-y-1 mb-3">' +
                '<div class="text-[11px] font-black text-rose-200">⚠️ E\'tibor talab qiladi</div>' +
                '<div class="text-[11px] text-rose-100 leading-relaxed">' + escapeHtml(r.xavf) + '</div>' +
                '</div>';
        }

        html += '<div class="grid grid-cols-3 gap-2 mb-3">' +
            '<div class="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-center">' +
                '<div class="text-lg font-black text-emerald-300">' + (st.fokusDaqiqa || 0) + '</div>' +
                '<div class="text-[9px] text-slate-400">daqiqa fokus</div></div>' +
            '<div class="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-center">' +
                '<div class="text-lg font-black text-violet-300">' + (st.aiSavollar || 0) + '</div>' +
                '<div class="text-[9px] text-slate-400">AI savoli</div></div>' +
            '<div class="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-center">' +
                '<div class="text-lg font-black text-amber-300">' + (st.kunlikXabar || 0) + '</div>' +
                '<div class="text-[9px] text-slate-400">kayfiyat belgisi</div></div>' +
        '</div>';

        // Ekran vaqti kunma-kun (7 ta ustun). Eng ko'p kun — to'q sariq:
        // ota-ona "qaysi kuni nima bo'ldi" deb so'rashi uchun.
        const kunlik = Array.isArray(st.ekranKunlik) ? st.ekranKunlik : [];
        if (kunlik.some(k => k.daqiqa > 0)) {
            const eng = Math.max.apply(null, kunlik.map(k => k.daqiqa));
            const hafta = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
            html += '<div class="haftalik-ekran mb-3"><div class="haftalik-ekran-sarlavha">Ekran vaqti, kunma-kun' +
                '<span>jami ' + Math.round((st.ekranJami || 0) / 60 * 10) / 10 + ' soat</span></div><div class="haftalik-ustunlar">' +
                kunlik.map((k, i) => {
                    const bal = eng ? Math.max(4, Math.round(k.daqiqa / eng * 96)) : 4;
                    const cls = k.daqiqa === eng && eng > 0 ? ' eng' : (i === kunlik.length - 1 ? ' bugun' : '');
                    const kunNomi = hafta[new Date(k.kun + 'T12:00:00Z').getUTCDay()];
                    return '<div class="haftalik-ustun' + cls + '" title="' + k.daqiqa + ' daqiqa">' +
                        '<i style="height:' + bal + 'px"></i><b>' + kunNomi + '</b></div>';
                }).join('') + '</div></div>';
        }
        // Ilovalar bo'yicha (2026-12-09): qaysi ilova va o'tgan haftaga nisbatan.
        const top = Array.isArray(st.topIlovalar) ? st.topIlovalar : [];
        if (top.length) {
            html += '<div class="haftalik-ekran mb-3"><div class="haftalik-ekran-sarlavha">Eng ko\'p ishlatilgan ilovalar<span>o\'tgan haftaga nisbatan</span></div>' +
                top.map(t => {
                    const f = typeof t.ozgarishFoiz === 'number' ? t.ozgarishFoiz : null;
                    const belgi = f === null ? '<span class="haftalik-farq">yangi</span>'
                        : '<span class="haftalik-farq ' + (f >= 25 ? 'kop' : f <= -25 ? 'kam' : '') + '">' + (f > 0 ? '+' : '') + f + '%</span>';
                    return '<div class="haftalik-ilova"><span>' + escapeHtml(t.nom) + '</span><b>' +
                        (t.daqiqa >= 60 ? (Math.round(t.daqiqa / 6) / 10) + ' soat' : t.daqiqa + ' daq') + '</b>' + belgi + '</div>';
                }).join('') + '</div>';
        }
        if (typeof st.maktabKunlari === 'number' && st.hududHodisalari > 0) {
            html += '<div class="haftalik-qator mb-3"><span>Maktabga kelgan kunlar</span><b>' + st.maktabKunlari + ' kun</b></div>';
        }

        const blok = (sarlavha, matn, rang) => matn && String(matn).trim()
            ? '<div class="p-3 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-1">' +
                '<div class="text-[10px] font-bold ' + rang + '">' + sarlavha + '</div>' +
                '<div class="text-[11px] text-slate-200 leading-relaxed">' + escapeHtml(matn) + '</div>' +
              '</div>'
            : '';

        html += '<div class="space-y-2">' +
            blok('📊 BU HAFTA NIMA O\'ZGARDI', r.ozgarish, 'text-slate-400') +
            blok('💚 XURSAND BO\'LADIGAN NARSA', r.yaxshi, 'text-emerald-300') +
            blok('👀 E\'TIBOR BERING', r.etibor, 'text-amber-300') +
        '</div>';

        if (Array.isArray(r.savollar) && r.savollar.length) {
            html += '<div class="mt-3 p-3.5 rounded-2xl bg-violet-950/40 border border-violet-500/40 space-y-2">' +
                '<div class="text-[11px] font-bold text-violet-200">💬 Farzandingizdan shuni so\'rang</div>' +
                r.savollar.slice(0, 3).map((q, i) =>
                    '<div class="text-[11px] text-slate-200 leading-relaxed">' + (i + 1) + '. ' + escapeHtml(q) + '</div>'
                ).join('') +
            '</div>';
        }

        html += '<div class="mt-3 text-[9px] text-slate-500 leading-relaxed">' +
            'Kayfiyat: ' + escapeHtml(kayfMatn) + '.<br>' +
            'Bu xulosa farzandingizning yozgan gaplarini ko\'chirmaydi — faqat umumiy tahlil. ' +
            'Shunday qilinmasa, u ilovaga yozishni to\'xtatgan bo\'lardi.' +
        '</div>';

        body.innerHTML = html;
    } catch (e) {
        console.error('weekly_report:', e);
        body.innerHTML = '<div class="text-[11px] text-rose-300 text-center py-6">Server javob bermadi.</div>';
    }
}
