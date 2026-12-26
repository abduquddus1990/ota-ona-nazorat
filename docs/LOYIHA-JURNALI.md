# Qalqon AI — loyiha jurnali

Yangi sessiya (noutbuk yoki bulut) shu faylni `CLAUDE.md` dan keyin o'qiydi —
Quddusxonga hech narsani noldan tushuntirmaslik uchun. Har katta qadamdan keyin
yangilanadi. **Sir (token, parol, kalit) bu yerga yozilmaydi** — repo ochiq.

Suhbatlarning to'liq matni (tokenlar yashirilgan) faqat egasining kompyuterida:
`C:\Users\Surface\qalqon-maxfiy\suhbatlar\` (`export_suhbatlar.py` qayta yangilaydi).

---

## Hozirgi holat (2026-10-19)

| Qism | Holat |
|---|---|
| Server | Supabase **`qalqon-ai`** (`ytjvmmcpmpnaivtzymtq`, Frankfurt). Eski Sidney loyihasi — faqat Xodim intizom boti + yo'naltiruvchi proxy |
| Mini App | GitHub Pages, oldindan yig'ilgan Tailwind, panel ~2,4× tez ochiladi, `panel_bootstrap` |
| Android | 1.0.1 (versionCode 2). Google bilan kirish, kodsiz ota-ona kirishi, ilova ichidagi animatsiya, haqiqiy bo'ri ikonkasi |
| AI do'st | gemini-3.1-flash-lite, **vaqtincha BEPUL kalit** (Google prepay sozlanmagan); din va O'zbekiston siyosati — rad, jahon geosiyosati — faqat ilmiy |
| Play Market | Hujjatlar tayyor: `docs/play/PLAY-CONSOLE.md`. Yopiq test (12 tester × 14 kun) hali boshlanmagan |
| To'lov | YO'Q. Reja: sotuvdan keyin YaTT, Paynet; tariflar keyin hal qilinadi |
| Foydalanuvchilar | 6 oila, 3 farzand (2026-10-19) |

## Egasining qarorlari (o'zgartirishdan oldin so'rang)

- Javoblar o'zbekcha, sodda; dizayn o'zgarishi — avval JPEG.
- Farzand o'z telefonidagi kuzatuvni o'zi uza oladi (rozilik) — ota-onaga xabar boradi.
- AI do'st Pro tarifga o'tadi (tariflar keyin). Kunlik narx emas — 30 savol/kun ≈ **3 400 so'm OYIGA** (gemini-3.1-flash-lite).
- Tariflar (2026-10-19 taklif, egasi "tushunarli" dedi): **Bepul** — 1 farzand, SOS, maktab/uy xabari, 2 hudud, kuniga 2 joylashuv; **Pro 14 900 so'm/oy** — 1 farzand (+9 900 har qo'shimcha), jonli xarita + 90 kun tarix, cheksiz hudud, ekran vaqti, AI 20/kun, 2 ota-ona; **Max 39 900 so'm/oy** — 4 farzand, AI 50/kun + rasmli mashq, haftalik AI tahlil, 4 ota-ona. Yillik: 149 000 / 399 000. 31-dekabrgacha AI'dan boshqasi bepul, erta obunachiga narx qotadi. Chegaralarni koddan joriy qilish — keyingi ishlardan.
- AI qoidalari: din — rad; O'zbekiston siyosati — rad; jahon geosiyosati — faqat ilmiy, betaraf.
- Ijtimoiy tarmoqlar: Telegram **@aibotqalqon**, Instagram va YouTube **@qalqon_ai**. Aloqa: **quddusxon90@gmail.com**.
- Ikonka: ilovadagi ota bo'rining yuzi, o'zgarishsiz. Multfilm ikonka rad etilgan.

## Keyingi ishlar (2026-10-19)

Egasi: PR merge · GitHub sekretlari (yangi SUPABASE_ACCESS_TOKEN, QALQON_UPLOAD_KEY_B64/_PASSWORD), eski Supabase tokenini o'chirish · qalqon-site Run workflow (/ulash sahifasi) · Google Cloud Android OAuth mijozi · Play yopiq test + 12 tester · skrinshot, banner, ruxsat videosi · Firebase loyiha (google-services.json) · pullik Gemini kaliti · YaTT.
Agent: merge'dan keyin deploy/log tekshiruvi · imzolangan AAB · Firebase push · pullik kalit bilan AI sinovi va ko'rsatma tuzatishlari · tarif chegaralari (Bepul/Pro/Max) · Play Billing + Telegram Stars (Paynet faqat saytda) · telefon markalari uchun fon yo'riqnomasi · YouTube ssenariylari · @aibotqalqon ni bot menyusiga ulash.

## Ochiq masalalar (ustuvorlik bo'yicha)

1. **Play:** yopiq testni ochish (12 tester), GitHub'ga yuklash kaliti sekretlari, Google Cloud'da Android OAuth mijozi (SHA-1'lar `docs/play/PLAY-CONSOLE.md` da), skrinshotlar, feature graphic, ruxsat videosi.
2. **Push (Firebase) yo'q** — ogohlantirishlar faqat Telegram orqali; Telegram'siz (faqat Google) ota-ona SOS olmaydi. Firebase loyiha + `google-services.json` + `FCM_SERVICE_ACCOUNT` kerak.
3. **AI pullik kalit** — Google prepay ($50 vaqtincha band qilinadi). Bepul kalit: kunlik/daqiqalik limit, Google ma'lumotdan o'qitish uchun foydalanishi mumkin.
4. **Supabase tokeni** suhbatda ochiq yozilgan — yangisini yaratib GitHub'ga qo'yish, eskisini o'chirish.
5. **Tariflar va to'lov** — Play ichida raqamli obuna faqat **Google Play Billing**; Telegram ichida — Stars; Paynet/Click — faqat saytda, Android ilovadan havola berish taqiqlanadi.
6. Telefon ilovani fonda o'chirib qo'yadi (Xiaomi, Huawei, Samsung) — avtostart yo'riqnomasi (YouTube video + ilovada havola).
7. Supabase bepul tarifi ~80 faol farzandgacha; zaxira cheklangan.
8. Kelajak: o'z serveri O'zbekistonda (shaxsiy ma'lumotlarni lokallashtirish qonuni) — ishga tushirishdan keyin.

## Muhim texnik bilimlar

- Deploy: `main` ga merge = server (GitHub `SUPABASE_ACCESS_TOKEN`) + Mini App (Pages, Tailwind o'zi yig'iladi). Sayt `qalqon-site` reposi orqali.
- Android Play AAB: Actions → "Android Play AAB" (qo'lda). Sinov APK: har merge'dan keyin `releases/download/apk/qalqon.apk`.
- Animatsiya o'zgarsa: `python tools/sync_android_splash.py`. Tailwind: `bash tools/tailwind/build.sh`.
- Sinovlar: `deno run -A --no-check tests/security/security_test.ts` (66 ssenariy), jonli: `node tools/security_check.mjs`.
- Windows bash heredoc `\n`, `\'` larni buzadi — escape'li kodni Edit yoki .py fayl orqali yozing.
- Maxfiy fayllar (faqat egasining kompyuterida): `C:\Users\Surface\qalqon-maxfiy\` — Frankfurt baza paroli, webhook kaliti, Play yuklash kaliti.

## Xronologiya (qisqa)

- **2026-12-25 (sayt dizayni "Bitta stol, bir kun"):** faqat sayt yangilandi, ilovaga tegilmadi. Bosh sahifada uzun stol: uy kalitlari, darsliklar, to'p, SOS ochilgan telefon, kechki chiroq. Surilganda kamera keyingi buyumga yuradi — video yo'q, 6 bo'lak rasm (`site/assets/stol-*.webp`, telefon uchun `stol-t*.webp`) + CSS transform. Mikrofon va narx matnlari hozirgi holatga moslandi.
- **2026-09:** Telegram bot + Mini App + Android; kirish oqimlari, joylashuv, geozonalar, xavfsizlik asoslari.
- **2026-10-02…06:** "Tinch tong" dizayni, panel animatsiyasi, ona qo'shish, xarita B uslubi, haqiqiy statistika.
- **2026-10-07…08:** pentest → xavfsizlik 1–2-bosqich (admin faqat ID, parolli kirish Telegramda tasdiqlanadi, yangi kirish/qurilma ogohlantirishlari, jurnal, avtomatik sinovlar).
- **2026-10-08:** Gemini kalitlari bloklandi (prepay) → bepul kalit + 3.1 Flash Lite.
- **2026-10-12…13:** 3-bosqich: `<` li SOS yetmasdi, ism orqali XSS, hudud tugmalari, ulash tasdig'i, apostrof.
- **2026-10-17:** ilova ichidagi animatsiya, real bo'ri ikonkasi; tezlik: Tailwind oldindan, shriftlar, rasmlar, panel_bootstrap.
- **2026-10-18:** baza Sidney → **Frankfurt** (3659 qator, mos); bot webhook bo'sh edi — tiklandi.
- **2026-10-20:** imzolangan AAB tayyor (Actions → Android Play AAB). Play hisobi (25 $) — pul topilganda. Push: Android FCM qabul qiladi, faqat Google bilan kirgan ota-onaga ham SOS boradi (Firebase loyihasi kutilmoqda). Ko'rib chiquvchi uchun namuna oila (`database/32`, login `qalqon_review`), "Baza SQL" tugmasi, avtozapusk tugmasi + qalqonai.uz/fon/, Play banneri.
- **2026-10-27…29:** qizning telefonida (Samsung A32) GPS o'chiq edi — joylashuv o'chirilsa ota-onaga darhol xabar (#89). Bepul tarifni cho'zish (#90): chat suratlari `chat-photos` omborida, tungi tozalash (joylashuv 90 kun), telefon bitta so'rov (Android 1.0.2). Play tayyorgarligi: ilova ichida APK havolasi yo'q (Play havolasi), tariflarda narx o'rniga "hozircha bepul", bildirishnoma ruxsati push'siz ham so'raladi. Zaxira: `python tools/zaxira.py` (egasining kompyuterida, qalqon-maxfiy/zaxira). Ochiq: FCM_SERVICE_ACCOUNT sekreti, eski Supabase tokeni, Play SHA-1.
- **2026-10-26:** 4-pentest: (1) noma'lum `type` li Mini App so'rovi webhook oqimiga tushib, soxta "admin tugmasi" bilan oila tasdiqlash mumkin edi — yopildi, sinov 30; (2) chat surati orqali ota-ona panelida XSS — yopildi, sinov 31. Sozlamalar: "Farzandlar" bitta band, suzuvchi ⚙️ menyu olib tashlandi. Keyin: brauzer/ilova seansida hisobni o'chirish va parol — Telegram'ga 6 xonali kod (HMAC, bazasiz); ona "hisobni o'chirish"da faqat o'zini o'chiradi; Mini App'ga CSP (ma'lumot faqat Supabase'ga ketadi; yangi tashqi manzil qo'shilsa — CSP'ga ham); takrorlar olib tashlandi (bosh ekranda 3 katak, "Yordam va aloqa" yagona). Egasida: Firebase API kalitini Google Cloud'da ilova+SHA-1 ga cheklash (Play App Signing SHA-1 ham qo'shilishi kerak).
- **2026-12-23 (AI → Claude, Android 1.2.0, savol-javoblar):** (1) Barcha AI chaqiruvlari `claudeSora()` orqali Claude Haiku 5.5 ga o'tdi (`ANTHROPIC_API_KEY` shart, `CLAUDE_MODEL` ixtiyoriy); `GEMINI_*` sekretlari endi ishlatilmaydi. Viktorina, fokus va haftalik hisobot JSON sxema bilan. Farzand ismi AI'ga yuborilmaydi (hisobotda `{ISM}` o'rniga serverda qo'yiladi), texnik xato matni mijozga chiqmaydi. Ovozli savol vaqtincha yopiq (`childMicBtn` da `hidden`) — ovozni matnga aylantiruvchi xizmat tanlangach ochiladi. (2) Android 1.2.0 (versionCode 5): nuqtalar to'planmaydi, siljish sezilsa har ~60 s (`HarakatRejimi`), hududdan chiqishda server `tasdiqKerak` deb ikkinchi nuqtani so'raydi, internetsiz nuqtalar shifrlangan navbatda (`JoylashuvNavbati`, `oldingi`), "Hozir qayerda?" alohida tez ish (`JoyHozirWorker`), o'lib qolgan xizmat qayta yoqiladi; fonda xizmat ochish taqiqlansa ilova yiqilmaydi. (3) "Dastur haqida" ichida savol-javoblar, ota-ona va farzandga alohida (`savol-javob.js`). (4) `/delete` buyrug'i — siyosatda bor edi, botda yo'q edi. Sinovlar 163/163. Tekshirilmagan: jonli Claude javobi, haqiqiy telefonda vaqt va batareya.
- **2026-12-23 (tarif va joylashuv, egasi qarori):** AI Pro 40/kun (60 edi). "Joylashuvni so'rash": bepul tarifda kuniga 2 ta (Toshkent kuni), Pro cheklovsiz; bepul davrda hamma Pro. 2 daqiqalik oraliq endi 429 — ilgari 402 bo'lib, panel bekorga "Pro kerak" derdi. Server telefondan yangi nuqtani 30 s gacha o'zi kutadi (`JOY_KUTISH_MS`), buyruq yetmasa bepul so'rov kuymaydi. Tariflar bitta oynada (`modal-pro`), jadval serverdagi haqiqiy cheklovlarga moslandi; eski `modal-plans` olib tashlandi. Sinovlar 145/145.
- **2026-12-22 (5-pentest, `himoya/ai-xarajat-va-taklif`, migratsiya kerak emas):** AI chegarasi endi HAMMA hisobda ishlaydi (Android farzand va Google ota-onada umuman yo'q edi), parallel so'rovlar ham sanaladi, viktorina 10/kun, haftalik hisobot 3/kun + 6 soat kesh, butun loyihaga `AI_KUNLIK_JAMI` (standart 3000/kun); AI'dagi rolni server aniqlaydi; taklif kodi chindan bir martalik; hisob/farzand o'chirilganda yo'l tarixi, ogohlantirish, qurilma holati va push ham o'chadi; adminga spam, rasm ombori va kirish so'rovlariga chegara. **Taklif mukofoti** avtomatik tasdiqlashdan beri HECH KIMGA berilmagan edi — endi taklif qilingan oila farzandini ulaganda, bepul davr ustiga qo'shiladi. Ro'yxatdan o'tgach "tasdiq kuting" oynasi o'rniga darhol "2 daqiqada ulash" ustasi. Yangi admin buyrug'i: `/voronka`. Sinovlar 141/141. Qonun: 2026-03-27 dan joylashuv va chat kabi ma'lumotni chet elda saqlash SHART bilan mumkin (O'RQ-1125) — "o'z serveri" majburiyati yurist bilan qayta ko'rilsin.
- **2026-12-13 (patchlarni tekshirish, `feat/yangi-imkoniyatlar`):** 1–4-patch qo'llandi va quyidagilar tuzatildi: buvi-buva cheklovi botda ham ishlaydi (ilgari "Tasdiqlayman" tugmasi, /xulosa va telefon raqami yuborish orqali aylanib o'tish mumkin edi; tugmalar — ruxsat ro'yxati `KORUVCHI_TUGMA`); uy vazifasi/sovg'a tasdig'ida `tellParent` o'zini cheksiz chaqirardi (2026-09-17 dan) — javob xabari endi boradi; oila xabarlari 5 emas, 10 tagacha a'zoga (3 ota-ona + 4 buvi-buva); bepul tarifda "limit tugadi" yozuvi o'rniga "Cheklovsiz"; bosh ekranda "taxminiy, ±…" kesilmaydi. Sinovlar 121/121. Jonliga chiqarish tartibi: 36-migratsiya → merge → `setup_webhook` (vidjet uchun `widget_query`). Android'da tezkor rejim va "joy" buyrug'i `FCM_SERVICE_ACCOUNT` siz ishlamaydi; ilova ichida mikrofon ruxsati yo'q (ovozli savol faqat Telegram'da).
- **2026-12-10 (4-patch):** "Hozir qayerda?" hamma uchun cheklovsiz (egasi qarori: xizmat bizga tekin) — kunlik son olib tashlandi, faqat spamga qarshi 2 daqiqalik oraliq (bola bezovta bo'lmasin). Bepul tarifdagi "1 farzand" cheklovi o'zgarmadi. Sinov 47.
- **2026-12-09 (3-patch, Android 1.1.0, versionCode 4):** joylashuv Google Fused orqali (bino ichida Wi-Fi bilan tez, GPS kutib eski nuqtaga tushmaydi); `JoylashuvKuzatuvchi` — harakatga qarab yuborish (150 m siljisa darhol, joyida tursa — hech narsa), "Yo'ldaman"da har ~30 s (FCM `tezkor`), muddat tugasa o'zi oddiy rejimga qaytadi; "Hozir qayerda?" Android farzandga jim FCM `joy` yuboradi — telefon hoziroq yangi nuqta oladi; bildirishnomalar smart soatga (SOS — signal toifasi). Kotlin bu muhitda yig'ilmadi — PR'dagi "Android APK" oqimi yig'adi.
- **2026-12-09 (2-patch, 36-migratsiya kerak):** "Yo'ldaman" (farzand yoqadi, ota-onaga "yo'lga chiqdi / yetdi", 10 daqiqa siljimasa yoki joylashuv kelmasa — bir marta ogohlantirish, 90 daqiqada o'zi tugaydi); "Hali qaytmadi" (oxirgi 4 haftadagi odatiy kelish vaqti — mediana, 5+ kun ma'lumot, +30 daqiqa, kuniga bir marta); buvi-buvalar — faqat ko'radigan a'zo (server ruxsat ro'yxati `KORUVCHI_RUXSAT`, kattaroq yozuv); botda "Farzandim bugun" jonli vidjeti (`/holat`, sendWidget + widget_query, har 30 s); `cron_tez` har 5 daqiqada (pg_cron). Sinovlar 114/114.
- **2026-12-09 (1-patch):** bepul davr (`BEPUL_DAVR_TUGASHI`, standart 2027-04-01 — shu sanagacha hamma Pro), menyuda "Qalqon Pro" oynasi; rangli bot tugmalari (`rangla()`); botda AI do'st — farzand matn/rasm/ovoz yuboradi, javob `sendMessageDraft` bilan "yozilayotgandek" (Gemini oqimi); ota-ona rasmiga soxta "tahlil qilindi" javobi olib tashlandi; Mini App'da ovozli savol (WAV) va javobning ochilish animatsiyasi; "2 daqiqada ulash" ustasi (QR + havola + "ulandi" o'zi aniqlanadi), bot tugmasi ustani ochadi; telefon ekraniga belgi (addToHomeScreen); haftalik hisobotda ilovalar bo'yicha o'tgan haftaga solishtirish; xaritada haqiqiy aniqlik doirasi va "taxminiy" yozuvi. Sinovlar 98/98.
- **2026-11-22:** audit + 4 qism (bitta branch `yaxshilash/tezlik-xavfsizlik-ekran`). (A) Tezlik: shriftlar, ikonkalar va Leaflet repoda (`vendor/`), CSP'dan Google/unpkg olib tashlandi; o'yinlar va rus lug'ati kech yuklanadi (ota-onaga ~150 KB kam JS, sekin tarmoqda panel ~1 s tezroq). (B) Xavfsizlik: initData muddati 24 → 6 soat (eskirsa Mini App "qayta oching" deydi), 5xx javoblarda baza xato matni yashiriladi, tasdiq kodi uchun ixtiyoriy `TASDIQ_KOD_SEKRETI`, duel raqibi ismi orqali XSS yopildi; sinovlar 90/90. (C) Bosh ekran: aefac01 javobi + ixcham bo'ri kartasi. (D) Haftalik hisobot: ekran vaqti kunma-kun, maktabga kelgan kunlar, bosh ekranda kirish. OpenJarvis (Stanford) ko'rib chiqildi: Claude skill emas, alohida mahalliy agent dasturi — ilovaga bevosita qo'shilmadi.
- **2026-10-19:** Play audit: monitoring belgisi, AI shikoyat tugmasi, maxfiylik siyosati, haqiqiy pochta, AI mavzu chegaralari, Android Google kirishi, farzandga ulash havolasi, Play hujjatlari, AAB ish oqimi; eski Sidney jadvallari o'chirildi.
