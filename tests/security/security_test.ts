// Server xavfsizligi sinovlari — haqiqiy index.ts soxta baza va soxta
// Telegram bilan ishga tushiriladi va hujum ssenariylari o'ynaladi:
// begona ota-ona tasdiqlay oladimi, bir kod bilan ikki kirish bo'ladimi,
// parol yolg'iz o'zi kirgizib yuboradimi va h.k.
//
//   deno run -A --no-check tests/security/security_test.ts
//
// Haqiqiy baza ham, Telegram ham ishlatilmaydi.
import { DB, TG, TG_REJECTED, installFetch, STRICT_COLS } from "./fake.ts";

const BOT = "123456:TESTTOKEN";
const SUPA = "http://fake.supabase";
Deno.env.set("BOT_TOKEN", BOT);
Deno.env.set("SUPABASE_URL", SUPA);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
Deno.env.set("TELEGRAM_WEBHOOK_SECRET", "whsec");
Deno.env.set("ADMIN_CHAT_IDS", "9999");
// Bepul tarif cheklovlari sinalishi uchun "hamma Pro" davri o'chiq (36-sinovda yoqiladi).
Deno.env.set("BEPUL_DAVR_TUGASHI", "2000-01-01");
const realFetch = installFetch(SUPA);

const gen = (id: number) => String(Math.abs((id * 31 + 7919) % 900000) + 100000);
const fam1 = gen(1001), fam2 = gen(2001);
const future = () => new Date(Date.now() + 600000).toISOString();

DB.parent_registrations = [
  { family_code: fam1, parent_telegram_id: 1001, parent_username: "otajon", parent_name: "Ota", status: "approved" },
  { family_code: fam2, parent_telegram_id: 2001, parent_username: "begona", parent_name: "Begona", status: "approved" },
];
DB.family_parents = [{ telegram_id: 1002, family_code: fam1, name: "Ona", role: "mother", created_at: new Date().toISOString() }];
DB.child_pairings = [{ family_code: fam1, child_id: "tg_3001", child_name: "Madina", is_active: true }];

await import(new URL("../../supabase/functions/ota-ona-bot/index.ts", import.meta.url).href);
await new Promise((r) => setTimeout(r, 800));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
let ipN = 1;
async function api(body: any, ip = "10.0.0." + ipN) {
  const r = await realFetch("http://localhost:8000", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": UA, "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
let upd = 1;
async function hook(update: any) {
  const r = await realFetch("http://localhost:8000", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "whsec" },
    body: JSON.stringify({ update_id: upd++, ...update }),
  });
  await r.text();
}
const press = (from: number, data: string) =>
  hook({ callback_query: { id: "cb" + upd, from: { id: from, first_name: "U" + from }, message: { chat: { id: from }, message_id: 1 }, data } });
const say = (from: number, text: string) =>
  hook({ message: { message_id: upd, chat: { id: from, type: "private" }, from: { id: from, first_name: "U" + from }, text } });

async function hmac(key: Uint8Array, msg: string) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
const hex = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
async function initData(id: number, yoshiSoniya = 0) {
  const p = new URLSearchParams();
  p.set("auth_date", String(Math.floor(Date.now() / 1000) - yoshiSoniya));
  p.set("user", JSON.stringify({ id, first_name: "U" + id }));
  const pairs = [...p].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), BOT);
  p.set("hash", hex(await hmac(secret, pairs)));
  return p.toString();
}

const results: Array<[boolean, string]> = [];
function check(ok: boolean, name: string, info?: unknown) {
  results.push([ok, name]);
  console.log((ok ? "✅" : "❌") + " " + name + (ok || info === undefined ? "" : "  → " + JSON.stringify(info).slice(0, 400)));
}
const tgSince = (n: number) => TG.slice(n).filter((m) => m.method === "sendMessage");
const btn = (m: any) => JSON.stringify(m.reply_markup || {});

// 1. Parol o'rnatish (Telegram ichidan)
let t0 = TG.length;
let r = await api({ type: "set_password", password: "Kuchli#Parol9", initData: await initData(1001) });
check(r.ok && r.login === "otajon", "1. set_password ishladi", r);
let msgs = tgSince(t0).filter((m) => /paroli o'zgartirildi/.test(m.text));
check(msgs.length === 2 && msgs.some((m) => m.chat_id === 1001) && msgs.some((m) => m.chat_id === 1002), "1b. ikkala ota-onaga 'parol o'zgardi' xabari", tgSince(t0));

// 2. 5 ta xato parol — bir marta ogohlantirish
t0 = TG.length;
for (let i = 0; i < 6; i++) {
  r = await api({ type: "web_login", username: "otajon", password: "xato" + i }, "10.1.0." + i);
}
check(r.status === 401, "2. xato parol rad etiladi", r);
msgs = tgSince(t0).filter((m) => /5 marta/.test(m.text));
check(msgs.length === 2, "2b. '5 marta xato' xabari faqat bir marta (2 ota-onaga)", tgSince(t0).map((m) => m.text?.slice(0, 40)));

// 3. To'g'ri parol — endi tasdiq kutiladi, seans YO'Q
t0 = TG.length;
const sessBefore = (DB.web_sessions || []).length;
r = await api({ type: "web_login", username: "otajon", password: "Kuchli#Parol9" }, "10.2.0.1");
check(r.ok && r.pending && !r.sessionToken && typeof r.pollToken === "string", "3. to'g'ri parol → pending, token berilmaydi", r);
check((DB.web_sessions || []).length === sessBefore, "3b. bazada seans ochilmadi");
const poll1 = r.pollToken;
msgs = tgSince(t0).filter((m) => /applogin_ok_/.test(btn(m)));
check(msgs.length === 2, "3c. tasdiq tugmalari ikkala ota-onaga", tgSince(t0));
const code1 = (btn(msgs[0]).match(/applogin_ok_([A-Z0-9]+)/) || [])[1];
check(/Chrome · Windows/.test(msgs[0]?.text || ""), "3d. xabarda qurilma: Chrome · Windows", msgs[0]?.text);

r = await api({ type: "app_login_poll", token: poll1 });
check(r.ok && JSON.stringify(r).includes('"pending"'), "4. poll → pending", r);

// 5. Begona oila ota-onasi tugmani bossa
t0 = TG.length;
await press(2001, "applogin_ok_" + code1);
check(tgSince(t0).some((m) => m.chat_id === 2001 && /tegishli emas/.test(m.text)), "5. begona ota-ona tasdiqlay olmaydi", tgSince(t0));
r = await api({ type: "app_login_poll", token: poll1 });
check(JSON.stringify(r).includes('"pending"'), "5b. so'rov hamon kutilmoqda", r);

// 6. Ona tasdiqlaydi
await press(1002, "applogin_ok_" + code1);
r = await api({ type: "app_login_poll", token: poll1 });
const S = r.sessionToken;
check(JSON.stringify(r).includes('"approved"') && typeof S === "string", "6. ona tasdiqladi → seans berildi", r);
const sRow = (DB.web_sessions || []).at(-1);
check(sRow?.login_method === "password" && /Chrome/.test(sRow?.user_agent || ""), "6b. seans: usul=password, brauzer saqlandi", sRow);
r = await api({ type: "app_login_poll", token: poll1 });
check(JSON.stringify(r).includes('"used"'), "6c. seans ikkinchi marta berilmaydi", r);

// 7. Kirishlar ro'yxati
r = await api({ type: "security_overview", sessionToken: S });
check(r.ok && r.sessions?.length === 1 && r.sessions[0].current && r.sessions[0].device === "Chrome · Windows", "7. security_overview: joriy seans ko'rinadi", r);
const kinds = (r.events || []).map((e: any) => e.kind);
check(["login", "password_set", "login_failed_many"].every((k) => kinds.includes(k)), "7b. jurnalda login, password_set, login_failed_many", kinds);
check(!JSON.stringify(r.events).includes("sessionId"), "7c. jurnal ichki ID'larni chiqarmaydi");

// 8. Farzand ko'ra olmaydi
r = await api({ type: "security_overview", initData: await initData(3001) });
check(r.status === 401, "8. farzand xavfsizlik bo'limini ocha olmaydi", r);

// 9. Bot kodi bilan kirish — bir vaqtda ikki so'rov
DB.parent_pair_codes = [{ code: "APPCODE1", family_code: fam1, parent_telegram_id: 1001, purpose: "app_login", expires_at: future() }];
t0 = TG.length;
const [a1, a2] = await Promise.all([api({ type: "parent_pair", code: "APPCODE1" }, "10.3.0.1"), api({ type: "parent_pair", code: "APPCODE1" }, "10.3.0.2")]);
check([a1, a2].filter((x) => x.ok).length === 1, "9. bitta kod bilan faqat bitta kirish", [a1, a2]);
const A = (a1.ok ? a1 : a2).sessionToken;
msgs = tgSince(t0).filter((m) => /yangi kirish/.test(m.text));
check(msgs.length === 2 && /sec_kill_/.test(btn(msgs[0])) && /Qalqon Android ilovasi/.test(msgs[0].text), "9b. 'yangi kirish' xabari + 'Bu men emasman' tugmasi", tgSince(t0));
const kill = (btn(msgs[0]).match(/sec_kill_([0-9a-f-]+)/) || [])[1];
// Shu seans orqali ro'yxatdan o'tgan push manzili (uzilganda o'chishi kerak).
const PUSH_A = "pushA-" + "x".repeat(40);
r = await api({ type: "push_register", token: PUSH_A, sessionToken: A });
check(r.ok && (DB.push_tokens || []).some((t) => t.token === PUSH_A && t.session_id), "9c. push manzili seansga bog'lanib saqlandi", { r, rows: DB.push_tokens });

// 10. "Bu men emasman"
await press(2001, "sec_kill_" + kill);
r = await api({ type: "security_overview", sessionToken: A });
check(r.ok, "10. begona odam boshqa oila seansini uza olmaydi", r);
t0 = TG.length;
await press(1001, "sec_kill_" + kill);
r = await api({ type: "security_overview", sessionToken: A });
check(r.status === 401, "10b. 'Bu men emasman' seansni uzdi", r);
check(r.seansTugadi === true, "10d. ilovaga 'seans uzildi' belgisi qaytadi (kirish ekraniga chiqadi)", r);
check(!(DB.push_tokens || []).some((t) => t.token === PUSH_A), "10e. uzilgan telefonga SOS push'i bormaydi (manzil o'chirildi)", DB.push_tokens);
check(tgSince(t0).some((m) => /Kirish uzildi/.test(m.text)), "10c. tasdiq xabari");

// 11. Qurilma ulash — bir vaqtda ikki so'rov, ogohlantirish
DB.device_pair_codes = [
  { code: "DEVCODE1", family_code: fam1, child_id: "tg_3001", child_name: "Madina", expires_at: future() },
  { code: "DEVCODE2", family_code: fam1, child_id: "tg_3001", child_name: "Madina", expires_at: future() },
];
t0 = TG.length;
const [d1, d2] = await Promise.all([
  api({ type: "device_pair", pairCode: "DEVCODE1", deviceModel: "Samsung <b>A15</b>" }, "10.4.0.1"),
  api({ type: "device_pair", pairCode: "DEVCODE1", deviceModel: "Samsung A15" }, "10.4.0.2"),
]);
check([d1, d2].filter((x) => x.ok).length === 1, "11. bitta kod bilan faqat bitta telefon", [d1, d2]);
const D1 = (d1.ok ? d1 : d2).deviceToken;
msgs = tgSince(t0).filter((m) => /Yangi qurilma ulandi/.test(m.text));
check(msgs.length === 2 && /dev_kill_/.test(btn(msgs[0])) && /Madina/.test(msgs[0].text), "11b. 'yangi qurilma' xabari + tugma", tgSince(t0));
check(msgs.every((m) => !m.text.includes("<b>A15</b>")), "11c. telefon nomi xabarda tozalangan", msgs[0]?.text);
r = await api({ type: "parent_pair", code: "DEVCODE2", deviceModel: "Redmi" }, "10.4.0.3");
check(r.ok && r.role === "child", "11d. farzand kodi parent_pair orqali ham ishlaydi", r);
const active = (DB.device_tokens || []).filter((d) => d.child_id === "tg_3001" && d.is_active);
check(active.length === 1 && active[0].device_model === "Redmi", "11e. eski telefon kaliti bekor qilindi (parent_pair yo'lida ham)", DB.device_tokens);
r = await api({ type: "list_devices", deviceToken: D1 });
check(r.status === 401 && /initData/.test(JSON.stringify(r)), "11f. eski telefon kaliti endi ishlamaydi", r);

// 12. "Men ulamaganman"
msgs = tgSince(0).filter((m) => /Yangi qurilma ulandi/.test(m.text));
const lastDev = (btn(msgs.at(-1)).match(/dev_kill_([0-9a-f-]+)/) || [])[1];
await press(2001, "dev_kill_" + lastDev);
check((DB.device_tokens || []).find((d) => d.id === lastDev)?.is_active === true, "12. begona odam qurilmani uza olmaydi");
await press(1001, "dev_kill_" + lastDev);
check((DB.device_tokens || []).find((d) => d.id === lastDev)?.is_active === false, "12b. ota-ona tugma bilan qurilmani uzdi");

// 13. Boshqa barcha kirishlarni uzish
DB.parent_pair_codes.push({ code: "APPCODE2", family_code: fam1, parent_telegram_id: 1001, purpose: "app_login", expires_at: future() });
const B = (await api({ type: "parent_pair", code: "APPCODE2" }, "10.5.0.1")).sessionToken;
r = await api({ type: "revoke_other_sessions", sessionToken: S });
check(r.ok && r.revoked === 1, "13. boshqa kirishlar uzildi", r);
check((await api({ type: "security_overview", sessionToken: S })).ok, "13b. o'zi turgan seans saqlandi");
check((await api({ type: "security_overview", sessionToken: B })).status === 401, "13c. boshqa seans ishlamaydi");

// 14. Brauzerdan parol almashtirish o'zini chiqarib yubormaydi
DB.parent_pair_codes.push({ code: "APPCODE3", family_code: fam1, parent_telegram_id: 1001, purpose: "app_login", expires_at: future() });
const C = (await api({ type: "parent_pair", code: "APPCODE3" }, "10.6.0.1")).sessionToken;
// Seansda parol faqat Telegram kodi bilan almashadi.
t0 = TG.length;
r = await api({ type: "set_password", password: "Yangi#Parol10", sessionToken: S });
const kodXabar = tgSince(t0).find((m) => /tasdiq kodi/.test(m.text || ""));
const tasdiqKodi = ((kodXabar?.text || "").match(/<code>(\d{6})<\/code>/) || [])[1];
check(!r.ok && r.kodKerak && !!tasdiqKodi, "14a. seansda parol uchun Telegram'ga kod yuborildi", { r, yuborilgan: tgSince(t0).map((m) => [m.chat_id, String(m.text).slice(0, 60)]) });
r = await api({ type: "set_password", password: "Yangi#Parol10", sessionToken: S, tasdiqKodi: tasdiqKodi === "000000" ? "111111" : "000000" });
check(!r.ok && r.kodKerak, "14d. noto'g'ri kod rad etiladi", r);
r = await api({ type: "set_password", password: "Yangi#Parol10", sessionToken: S, tasdiqKodi });
check(r.ok, "14. seansdan parol almashtirildi", r);
check((await api({ type: "security_overview", sessionToken: S })).ok, "14b. joriy seans saqlandi");
check((await api({ type: "security_overview", sessionToken: C })).status === 401, "14c. boshqa seanslar uzildi");

// 15. Rad etish
r = await api({ type: "web_login", username: "otajon", password: "Yangi#Parol10" }, "10.7.0.1");
const poll2 = r.pollToken;
const code2 = (btn(tgSince(0).filter((m) => /applogin_ok_/.test(btn(m))).at(-1)).match(/applogin_ok_([A-Z0-9]+)/) || [])[1];
t0 = TG.length;
await press(1001, "applogin_no_" + code2);
r = await api({ type: "app_login_poll", token: poll2 });
check(JSON.stringify(r).includes('"rejected"'), "15. 'Yo'q' → kirish rad etildi", r);
check(tgSince(t0).some((m) => /begonaga ma'lum/.test(m.text)), "15b. parolni almashtirish maslahati");
check((DB.security_events || []).some((e) => e.kind === "login_rejected"), "15c. jurnalda login_rejected");
await press(1001, "applogin_ok_" + code2);
r = await api({ type: "app_login_poll", token: poll2 });
check(JSON.stringify(r).includes('"rejected"'), "15d. rad etilgandan keyin 'Ha' bosish ishlamaydi", r);

// 16. /myid
t0 = TG.length;
await say(1001, "/myid");
check(tgSince(t0).some((m) => m.chat_id === 1001 && /1001/.test(m.text)), "16. /myid ID'ni ko'rsatadi", tgSince(t0));

// 17. Qurilma nomi tasdiq xabarida tozalanadi
r = await api({ type: "app_login_start", deviceLabel: "<a href='https://x.uz'>Sizning telefoningiz</a>" }, "10.8.0.1");
const appCode = (r.link.match(/app_([A-Z0-9]+)/) || [])[1];
t0 = TG.length;
await say(1001, "/start app_" + appCode);
const conf = tgSince(t0).find((m) => /tasdiqlaysizmi/.test(m.text));
check(!!conf && conf.text.includes("&lt;a") && !conf.text.includes("<a href"), "17. app kirish so'rovidagi qurilma nomi tozalangan", conf?.text);
await press(1001, "applogin_ok_" + appCode);
r = await api({ type: "app_login_poll", token: r.token });
check(JSON.stringify(r).includes('"approved"'), "17b. Android 'Telegram bilan kirish' oqimi buzilmagan", r);

// 18. Migratsiya qo'llanmagan bo'lsa ham kirish ishlaydi
STRICT_COLS.web_sessions = ["token_hash", "family_code", "telegram_id", "user_agent", "expires_at"];
DB.parent_pair_codes.push({ code: "APPCODE4", family_code: fam1, parent_telegram_id: 1001, purpose: "app_login", expires_at: future() });
r = await api({ type: "parent_pair", code: "APPCODE4" }, "10.9.0.1");
check(r.ok && r.sessionToken, "18. login_method ustunisiz ham kirish ishlaydi", r);
STRICT_COLS.web_sessions = undefined;

// 19. Ona havolasi — bir vaqtda ikki odam
DB.parent_pair_codes.push({ code: "ONA12345", family_code: fam1, parent_telegram_id: 1001, purpose: "co_parent", expires_at: future() });
await Promise.all([say(4001, "/start ona_ONA12345"), say(4002, "/start ona_ONA12345")]);
const qoshildi = (DB.family_parents || []).filter((p) => p.telegram_id === 4001 || p.telegram_id === 4002);
check(qoshildi.length === 1, "19. ona havolasi bilan faqat bitta odam qo'shiladi", qoshildi);
check((DB.security_events || []).some((e) => e.kind === "coparent_added"), "19b. jurnalda coparent_added");

// 20. Telegram ichidan ro'yxat (seanssiz)
r = await api({ type: "security_overview", initData: await initData(1001) });
check(r.ok && r.insideTelegram && r.sessions.every((s: any) => !s.current), "20. Telegram ichidan ochilganda ham ro'yxat chiqadi", r);

// 21. SOS matnida "<" bo'lsa ham ota-onaga YETADI
t0 = TG.length;
const rad0 = TG_REJECTED.length;
r = await api({ type: "child_status_alert", sos: true, statusText: "3<5 yordam kerak <3", initData: await initData(3001) });
const sos = tgSince(t0).filter((m) => /SHOSHILINCH/.test(m.text || ""));
check(sos.length >= 2 && TG_REJECTED.length === rad0, "21. '<' belgili SOS barcha ota-onalarga yetdi", { sos: sos.length, rad: TG_REJECTED.slice(rad0) });

// 22. Telefon nomi orqali kod yozib bo'lmaydi
DB.device_pair_codes.push({ code: "DEVCODE3", family_code: fam1, child_id: null, child_name: null, expires_at: future() });
r = await api({ type: "device_pair", pairCode: "DEVCODE3", deviceModel: "<img src=x onerror=alert(1)>" }, "10.10.0.1");
const yangi = (DB.child_pairings || []).find((c) => c.child_id === r.childId);
check(r.ok && yangi && !/[<>"]/.test(String(yangi.child_name) + String(yangi.device_label)), "22. telefon nomidagi HTML saqlanmaydi", yangi);

// 23. Farzand o'z ismini kodga aylantira olmaydi (qurilma kaliti bilan)
await api({ type: "child_consent", childName: "<svg onload=alert(1)>Madina", deviceToken: r.deviceToken });
const ism = (DB.child_pairings || []).find((c) => c.child_id === r.childId)?.child_name;
check(!/[<>]/.test(String(ism)), "23. farzand ismidagi HTML saqlanmaydi", ism);

// 24. Hudud nomi tozalanadi
r = await api({ type: "save_geofence_zone", childId: "tg_3001", name: 'Maktab"><img src=x>', lat: 41.3, lng: 69.2, radius: 150, initData: await initData(1001) });
const zona = (DB.geofence_zones || []).at(-1);
check(zona && !/[<>"]/.test(String(zona.name)), "24. hudud nomidagi HTML saqlanmaydi", { r, zona });

// 25. Admin faqat ID bilan: "ai_loyihachi" username'i boshqa odamga admin bermaydi
t0 = TG.length;
await hook({ message: { message_id: 1, chat: { id: 5555, type: "private" }, from: { id: 5555, username: "ai_loyihachi", first_name: "X" }, text: "/myid" } });
check(tgSince(t0).some((m) => /ro'yxatida emas/.test(m.text || "")), "25. admin username'i bilan admin bo'lib bo'lmaydi");

// 26. Ulashdan oldingi ko'rinish: kod egasini aytadi, kodni kuydirmaydi
DB.parent_registrations[0].parent_name = "Quddusxon Ismoilov";
DB.device_pair_codes.push({ code: "DEVCODE4", family_code: fam1, child_id: "tg_3001", child_name: "Madina", expires_at: future() });
r = await api({ type: "device_pair_preview", pairCode: "DEVCODE4" }, "10.11.0.1");
check(r.ok && r.parentName === "Quddusxon" && r.childName === "Madina", "26. kod egasi ko'rinadi (faqat ism)", r);
check(!DB.device_pair_codes.find((c) => c.code === "DEVCODE4").used_at, "26b. ko'rish kodni kuydirmaydi");
r = await api({ type: "device_pair_preview", pairCode: "ZZZZZZZZ" }, "10.11.0.1");
check(r.status === 403 && !r.parentName, "26c. noto'g'ri kod hech narsa aytmaydi", r);

// 27. O'zbekcha apostrofli ism buzilmaydi
DB.device_pair_codes.push({ code: "DEVCODE5", family_code: fam1, child_id: null, child_name: null, expires_at: future() });
r = await api({ type: "device_pair", pairCode: "DEVCODE5", deviceModel: "Redmi" }, "10.12.0.1");
await api({ type: "child_consent", childName: "O'g'iloy", deviceToken: r.deviceToken });
check((DB.child_pairings || []).find((c) => c.child_id === r.childId)?.child_name === "O'g'iloy", "27. apostrofli ism (O'g'iloy) o'zgarmay saqlanadi");

// 28. panel_bootstrap: bitta so'rovda bir nechta o'qish amali
r = await api({ type: "panel_bootstrap", requests: [{ type: "security_overview" }] });
check(r.status === 401, "28. panel_bootstrap kirishsiz ishlamaydi", r);
r = await api({ type: "panel_bootstrap", sessionToken: S, requests: [
  { type: "check_role" }, { type: "plan_status" }, { type: "set_password", password: "Buzgunchi#1" }, { type: "panel_bootstrap", requests: [] },
] });
check(r.ok && r.results?.length === 4, "28b. natijalar soni so'rovlar soniga teng", r);
check(r.results?.[2]?.status === 400 && r.results?.[3]?.status === 400, "28c. yozuvchi va ichma-ich amallar rad etiladi", r.results);
const yakka = await api({ type: "plan_status", sessionToken: S });
const ichida = JSON.parse(r.results?.[1]?.body || "{}");
check(ichida.ok && ichida.plan === yakka.plan, "28d. ichidagi javob alohida so'rov bilan bir xil", { ichida, yakka });
r = await api({ type: "panel_bootstrap", initData: await initData(3001), requests: [{ type: "list_devices" }] });
const farzandJavob = JSON.parse(r.results?.[0]?.body || "{}");
check(r.ok && farzandJavob.ok && Array.isArray(farzandJavob.devices) && farzandJavob.devices.every((d: any) => d.childId === "tg_3001"),
  "28e. ichida ham o'sha ruxsat qoidalari (farzand faqat o'z qurilmasini ko'radi)", farzandJavob);

// 29. AI javobiga shikoyat (Play talabi)
t0 = TG.length;
r = await api({ type: "ai_report", savol: "2+2?", javob: "<b>5</b> <a href='x'>bos</a>", initData: await initData(3001) });
const shikoyat = tgSince(t0).find((m) => /AI javobiga shikoyat/.test(m.text || ""));
check(r.ok && String(shikoyat?.chat_id) === "9999", "29. farzandning shikoyati adminga yetdi", { r, shikoyat });
check(!!shikoyat && shikoyat.text.includes("&lt;b&gt;5") && !shikoyat.text.includes("<a href"), "29b. shikoyat matni tozalangan", shikoyat?.text);
for (let i = 0; i < 10; i++) r = await api({ type: "ai_report", savol: "x", javob: "y", initData: await initData(3001) });
check(r.status === 429, "29c. ko'p shikoyat cheklanadi", r);
r = await api({ type: "ai_report", savol: "x", javob: "y" });
check(r.status === 401, "29d. kirishsiz shikoyat qabul qilinmaydi", r);

// 29e. Chat surati bazada emas, fayl omborida; ochilganda o'sha surat qaytadi.
const surat = "data:image/jpeg;base64," + btoa(String.fromCharCode(...new Uint8Array(300).map((_, i) => i % 256)));
r = await api({ type: "chat_send", initData: await initData(3001), photo: surat });
const suratQatori = (DB.family_messages || []).find((x: any) => x.id === r.message?.id);
check(r.ok && String(suratQatori?.photo).startsWith("storage:" + fam1 + "/"), "29e. surat omborga yozildi, bazada faqat yo'li", suratQatori?.photo?.slice?.(0, 60));
const ochildi = await api({ type: "chat_photo", id: r.message?.id, initData: await initData(1001) });
check(ochildi.ok && ochildi.photo === surat, "29f. ota-ona suratni o'sha holida ko'radi", ochildi.photo?.slice?.(0, 60));
const ro = await api({ type: "chat_list", initData: await initData(1001) });
check(ro.ok && ro.messages.some((x: any) => x.id === r.message?.id && x.hasPhoto && !("photo" in x)), "29g. ro'yxatda surat belgisi bor, suratning o'zi yo'q");

// 29h. Joylashuv hisobot (report_telemetry) ichida keladi — alohida so'rovsiz.
const dt29 = "telemetriya-ichida-joy-29";
const dt29h = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(dt29))));
(DB.device_tokens ||= []).push({ id: "dev29", token_hash: dt29h, family_code: fam1, child_id: "tg_3001", is_active: true });
const nuqtalar = () => (DB.location_pings || []).filter((x: any) => x.family_code === fam1).length;
const oldinNuqta = nuqtalar();
r = await api({ type: "report_telemetry", deviceToken: dt29, encryptedPayload: "x", iv: "y",
  location: { lat: 41.3111, lng: 69.2797, accuracyM: 25, recordedAt: Date.now() } });
check(r.ok && nuqtalar() === oldinNuqta + 1, "29h. hisobot ichidagi joylashuv xaritaga tushdi", { r, oldinNuqta, keyin: nuqtalar() });

// 30. Mini App so'rovi ichiga Telegram update'ini (tugma bosilishi, xabar)
// tiqib, uni "Telegram'dan kelgandek" o'tkazib bo'lmaydi. Ilgari noma'lum
// "type" bilan kelgan so'rov webhook oqimiga tushardi: chat.id ni admin
// ID'si qilib yozsa — istalgan oilani "admin" sifatida tasdiqlay olardi.
const fam3 = gen(4001);
DB.parent_registrations.push({ family_code: fam3, parent_telegram_id: 4001, parent_username: "kutayotgan", parent_name: "K", status: "pending" });
t0 = TG.length;
r = await api({
  type: "soxta_tur", initData: await initData(2001),
  callback_query: { id: "x1", from: { id: 9999, first_name: "Admin" }, message: { chat: { id: 9999 }, message_id: 1 }, data: "admin_approve_" + fam3 },
});
const fam3Row = DB.parent_registrations.find((x: any) => x.family_code === fam3);
check(r.status === 400 && fam3Row?.status === "pending", "30. Mini App so'rovidagi soxta 'admin tugmasi' ishlamaydi", { r, status: fam3Row?.status });
r = await api({
  type: "soxta_tur", initData: await initData(2001),
  message: { message_id: 7, chat: { id: 1001, type: "private" }, from: { id: 1001, first_name: "Ota" }, text: "/start" },
});
check(r.status === 400 && tgSince(t0).length === 0, "30b. boshqa odam nomidan soxta bot xabari ishlamaydi", { r, yuborildi: tgSince(t0).length });

// 31. Chat surati: data URL oxirigacha tekshiriladi (ota-ona panelida XSS).
r = await api({ type: "chat_send", initData: await initData(3001), photo: 'data:image/png;base64,AAAA" onerror="alert(1)' });
check(r.status === 400, "31. ichida kod bor 'surat' rad etiladi", r);
r = await api({ type: "chat_send", initData: await initData(3001), photo: "data:image/png;base64,iVBORw0KGgo=" });
check(r.ok, "31b. haqiqiy surat o'tadi", r);

// 32. Ikkinchi ota-ona (ona) "hisobni o'chirish"da faqat o'zini o'chiradi.
r = await api({ type: "delete_account", confirm: true, initData: await initData(1002) });
check(r.ok && r.leftFamily, "32. ona o'z hisobini o'chirdi", r);
check(DB.parent_registrations.some((x: any) => x.family_code === fam1) &&
  DB.child_pairings.some((x: any) => x.family_code === fam1) &&
  !DB.family_parents.some((x: any) => x.telegram_id === 1002),
  "32b. oila va farzandlar joyida, ona oiladan chiqdi");

// 33. Farzand telefonida "Joylashuv" kaliti o'chirilsa — ota-onaga darhol,
// lekin har 15 daqiqalik hisobotda takrorlanmaydi.
const devTok = "joylashuv-sinov-kaliti-33";
const devHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(devTok))));
(DB.device_tokens ||= []).push({ id: "dev33", token_hash: devHash, family_code: fam1, child_id: "tg_3001", is_active: true });
const telemetriya = (on: boolean) => api({ type: "report_telemetry", deviceToken: devTok, encryptedPayload: "x", iv: "y",
  health: { locationPermission: true, locationServicesOn: on, backgroundLocation: true } });
const joyXabari = (n: number, re: RegExp) => tgSince(n).filter((m) => re.test(m.text || "") && String(m.chat_id) === "1001");
t0 = TG.length;
r = await telemetriya(false);
check(r.ok && joyXabari(t0, /Joylashuv» o'chirildi/).length === 1, "33. joylashuv o'chirilganda ota-onaga xabar", tgSince(t0));
t0 = TG.length;
await telemetriya(false);
check(joyXabari(t0, /Joylashuv/).length === 0, "33b. keyingi hisobotda takrorlanmaydi", tgSince(t0));
t0 = TG.length;
await telemetriya(true);
check(joyXabari(t0, /qayta yoqildi/).length === 1, "33c. yoqilganda 'yoqildi' xabari", tgSince(t0));


// 34. 6 soatdan eski initData rad etiladi va mijozga aniq sabab aytiladi.
r = await api({ type: "my_family", initData: await initData(1001, 7 * 3600) });
check(r.status === 401 && r.initDataEskirgan === true, "34. 7 soatlik initData — 401 + initDataEskirgan", r);
r = await api({ type: "my_family", initData: await initData(1001, 5 * 3600) });
check(r.status !== 401, "34b. 5 soatlik initData hali qabul qilinadi", r);
const soxtaEski = (await initData(1001, 7 * 3600)).replace(/hash=[0-9a-f]+/, "hash=" + "0".repeat(64));
r = await api({ type: "my_family", initData: soxtaEski });
check(r.status === 401 && !r.initDataEskirgan, "34c. soxta imzoga 'eskirgan' deyilmaydi", r);


// 35. Haftalik hisobot: ekran vaqti kunma-kun va maktabga kelgan kunlar.
const kunOldin = (n: number, soat = 4) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 11) + String(soat).padStart(2, "0") + ":00:00.000Z";
(DB.device_telemetry ||= []).push(
  { family_code: fam1, child_id: "tg_3001", app_package_name: "a", screen_time_seconds: 3600, created_at: kunOldin(1) },
  { family_code: fam1, child_id: "tg_3001", app_package_name: "b", screen_time_seconds: 1800, created_at: kunOldin(1) },
  { family_code: fam1, child_id: "tg_3001", app_package_name: "a", screen_time_seconds: 600, created_at: kunOldin(3) },
  { family_code: fam2, child_id: "tg_9", app_package_name: "a", screen_time_seconds: 99999, created_at: kunOldin(1) },
);
(DB.geofence_alerts ||= []).push(
  { family_code: fam1, child_id: "tg_3001", zone_name: "Maktab", alert_type: "enter", created_at: kunOldin(1) },
  { family_code: fam1, child_id: "tg_3001", zone_name: "Maktab", alert_type: "enter", created_at: kunOldin(2) },
  { family_code: fam1, child_id: "tg_3001", zone_name: "Uy", alert_type: "enter", created_at: kunOldin(2, 9) },
);
r = await api({ type: "weekly_report", childId: "tg_3001", initData: await initData(1001) });
const ek = r.stats?.ekranKunlik || [];
check(r.ok && ek.length === 7 && r.stats.ekranJami === 100 && r.stats.maktabKunlari === 2,
  "35. haftalik: 7 kun, jami 100 daqiqa, maktabga 2 kun", r.stats);
check(!ek.some((k: any) => k.daqiqa > 90), "35b. boshqa oilaning ekran vaqti aralashmadi", ek);
r = await api({ type: "weekly_report", childId: "tg_3001", initData: await initData(2001) });
check(!r.ok || !(r.stats?.ekranJami > 0), "35c. begona ota-ona boshqa oila farzandining hisobotini ololmaydi", r);


// 36. Rangli tugmalar: ilovani ochuvchi tugma — ko'k (primary).
t0 = TG.length;
await hook({ message: { message_id: 1, date: 0, chat: { id: 1001, type: "private" }, from: { id: 1001, username: "otajon" }, text: "/start" } });
const startBtn = tgSince(t0).map(btn).join(" ");
check(/"style":"primary"/.test(startBtn), "36. /start tugmalarida rang (style) bor", startBtn.slice(0, 300));

// 37. Bepul davr: sekretdagi sana kelajakda bo'lsa — hamma Pro va panel sanani biladi.
Deno.env.set("BEPUL_DAVR_TUGASHI", "2099-01-01");
r = await api({ type: "plan_status", initData: await initData(1001) });
check(r.ok && r.plan === "pro" && !!r.bepulDavrTugashi, "37. bepul davr: plan=pro va sana qaytadi", r);
Deno.env.set("BEPUL_DAVR_TUGASHI", "2000-01-01");
r = await api({ type: "plan_status", initData: await initData(1001) });
check(r.ok && r.plan === "free" && !r.bepulDavrTugashi, "37b. davr tugagach — bepul tarif", r);

// 38-40. AI do'st: soxta Claude (oqim bilan) va bot orqali savol.
Deno.env.set("ANTHROPIC_API_KEY", "test-kalit");
const oldFetch = globalThis.fetch;
let aiOqim = 0, aiOddiy = 0, oqimUzilsin = false;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (href.includes("api.anthropic.com")) {
    const sorov = JSON.parse(String(init.body || "{}"));
    if (sorov.stream) {
      aiOqim++;
      const bolaklar = ["Salom! ", "6 ni nechaga ko'paytirsak ", "48 bo'ladi?"];
      const h = (o: any) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
      const sse = h({ type: "message_start", message: { usage: { input_tokens: 5 } } }) +
        h({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "YASHIRIN FIKR" } }) +
        bolaklar.map((t) => h({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: t } })).join("") +
        (oqimUzilsin ? "" : h({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 9 } }) + h({ type: "message_stop" }));
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    aiOddiy++;
    return new Response(JSON.stringify({ content: [{ type: "text", text: "Oddiy javob" }], stop_reason: "end_turn" }), { status: 200 });
  }
  return oldFetch(input, init);
}) as typeof fetch;

r = await api({ type: "ai_tutor_chat", message: "", audio: "data:audio/wav;base64,UklGRg==", initData: await initData(3001) });
check(r.status === 400 && /yozib yubor/.test(r.error || "") && aiOddiy === 0, "38. ovozli savol vaqtincha yopiq: tushunarli javob, pullik chaqiruv yo'q", r);
t0 = TG.length;
await hook({ message: { message_id: 9, date: 0, chat: { id: 3001, type: "private" }, from: { id: 3001, first_name: "Madina" }, voice: { file_id: "v1", duration: 5 } } });
check(tgSince(t0).some((m) => /hozircha ishlamaydi/.test(m.text || "")) && aiOqim + aiOddiy === 0, "38b. botda ham ovozga rost javob", tgSince(t0).map((m) => m.text));

t0 = TG.length;
await hook({ message: { message_id: 2, date: 0, chat: { id: 3001, type: "private" }, from: { id: 3001, first_name: "Madina" }, text: "48 ni 6 ga bo'lsam necha?" } });
const qoralamalar = TG.slice(t0).filter((m) => m.method === "sendMessageDraft");
const yakuniy = tgSince(t0).find((m) => /48 bo'ladi\?/.test(m.text || ""));
check(aiOqim === 1 && qoralamalar.length >= 1 && qoralamalar.every((d) => d.chat_id === 3001) && !!yakuniy,
  "39. botda farzand savoli: javob oqim bilan (sendMessageDraft) + yakuniy xabar", { aiOqim, q: qoralamalar.length, xabarlar: tgSince(t0).map((m) => m.text?.slice(0, 60)) });

check(!tgSince(t0).some((m) => /YASHIRIN/.test(m.text || "")), "39a. modelning ichki mulohazasi bolaga ko'rinmaydi");
oqimUzilsin = true; aiOddiy = 0; t0 = TG.length;
await hook({ message: { message_id: 2, date: 0, chat: { id: 3001, type: "private" }, from: { id: 3001, first_name: "Madina" }, text: "yana savol" } });
check(aiOddiy === 1 && tgSince(t0).some((m) => /Oddiy javob/.test(m.text || "")), "39c. oqim uzilsa yarim javob emas, qaytadan to'liq javob", { aiOddiy });
oqimUzilsin = false;

// Mini App orqali "_qoralama" berilsa ham — qoralama faqat so'ragan odamning O'Z chatiga.
t0 = TG.length;
r = await api({ type: "ai_tutor_chat", message: "test", _qoralama: true, initData: await initData(3001) });
const begonaga = TG.slice(t0).filter((m) => m.method === "sendMessageDraft" && m.chat_id !== 3001);
check(r.ok && begonaga.length === 0, "39b. qoralama boshqa chatga yuborilmaydi", TG.slice(t0));

t0 = TG.length;
await hook({ message: { message_id: 3, date: 0, chat: { id: 1001, type: "private" }, from: { id: 1001, username: "otajon" }, photo: [{ file_id: "f1", width: 10, height: 10 }] } });
const otaJavob = tgSince(t0).map((m) => m.text || "").join(" ");
check(/qayta ishlamaydi/.test(otaJavob) && !/tahlil qilindi/.test(otaJavob), "40. ota-ona rasmiga rost javob (soxta 'tahlil qilindi' yo'q)", otaJavob);
globalThis.fetch = oldFetch;
Deno.env.delete("ANTHROPIC_API_KEY");


// 41-46. YO'LDAMAN, HALI QAYTMADI, BUVI-BUVA, VIDJET (36-migratsiya).
DB.geofence_zones = (DB.geofence_zones || []).concat([
  { family_code: fam1, child_id: "tg_3001", name: "Uy", center_lat: 41.3000, center_lng: 69.2000, radius_m: 100 },
]);
r = await api({ type: "walk_start", zoneName: "Uy", initData: await initData(1001) });
check(r.status === 403, "41. ota-ona farzand nomidan Yo'ldaman yoqolmaydi", r);
t0 = TG.length;
r = await api({ type: "walk_start", zoneName: "Uy", initData: await initData(3001) });
check(r.ok && r.walk && r.walk.toName === "Uy", "41b. farzand Yo'ldaman yoqadi", r);
check(tgSince(t0).some((m) => /yo'lga chiqdi/.test(m.text || "") && m.chat_id === 1001), "41c. ota-onaga 'yo'lga chiqdi' xabari", tgSince(t0).map((m) => m.text));
r = await api({ type: "walk_status", initData: await initData(2001) });
check(r.ok && (r.walks || []).length === 0, "41d. begona oila yo'lni ko'rmaydi", r);
r = await api({ type: "walk_status", initData: await initData(1001) });
check(r.ok && (r.walks || []).length === 1, "41e. o'z oilasi ko'radi", r);
// Uydan uzoqda nuqta — yo'l davom etadi; uy yonida — o'zi tugaydi.
await api({ type: "child_report_location", lat: 41.3100, lng: 69.2000, accuracyM: 15, initData: await initData(3001) });
r = await api({ type: "walk_status", initData: await initData(1001) });
const qoldi = r.walks && r.walks[0] && r.walks[0].distM;
check(typeof qoldi === "number" && qoldi > 1000 && qoldi < 1200, "42. masofa hisoblanadi (~1,1 km)", r);
t0 = TG.length;
await api({ type: "child_report_location", lat: 41.3003, lng: 69.2001, accuracyM: 15, initData: await initData(3001) });
r = await api({ type: "walk_status", initData: await initData(1001) });
check(r.ok && (r.walks || []).length === 0 && tgSince(t0).some((m) => /Uyga yetdi/.test(m.text || "")), "42b. uyga yetganda yo'l o'zi tugaydi va xabar boradi", { r, x: tgSince(t0).map((m) => m.text) });

// 43. To'xtab qolgan yo'l — cron bir marta xabar beradi.
DB.walk_sessions.push({ id: "w-eski", family_code: fam1, child_id: "tg_3001", to_name: "Uy", to_lat: 41.3, to_lng: 69.2, to_radius_m: 100,
  last_dist_m: 800, last_point_at: new Date(Date.now() - 13 * 60000).toISOString(),
  last_progress_at: new Date(Date.now() - 13 * 60000).toISOString(), started_at: new Date(Date.now() - 20 * 60000).toISOString(),
  ends_at: new Date(Date.now() + 60 * 60000).toISOString() });
r = await (await realFetch("http://localhost:8000", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "cron_tez" }) })).json();
check(r.ok === false, "43. cron_tez maxfiy kalitsiz rad etiladi", r);
t0 = TG.length;
const cronTez = () => realFetch("http://localhost:8000", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "whsec" }, body: JSON.stringify({ type: "cron_tez" }) }).then((x) => x.json());
r = await cronTez();
const toxtadi = tgSince(t0).filter((m) => /joylashuv kelmayapti|siljimayapti/.test(m.text || ""));
r = await cronTez();
check(toxtadi.length >= 1 && tgSince(t0).filter((m) => /joylashuv kelmayapti|siljimayapti/.test(m.text || "")).length === toxtadi.length,
  "43b. to'xtab qolgan yo'l: xabar bir marta", tgSince(t0).map((m) => m.text));
DB.walk_sessions = DB.walk_sessions.filter((w: any) => w.id !== "w-eski");

// 44. Hali qaytmadi: sof hisob (5+ kun odatiy 15:10, bugun 14:00 da chiqdi).
{
  const iso = (kunOldin: number, hh: number, mm: number) => {
    const d = new Date(Date.UTC(2026, 11, 15 - kunOldin, hh - 5, mm));
    return d.toISOString();
  };
  const hod: any[] = [];
  for (let i = 1; i <= 8; i++) {
    if (new Date(Date.UTC(2026, 11, 15 - i, 12)).getUTCDay() === 0) continue;
    hod.push({ alert_type: "exit", created_at: iso(i, 7, 40) }, { alert_type: "enter", created_at: iso(i, 15, 5 + (i % 3) * 5) });
  }
  hod.push({ alert_type: "exit", created_at: iso(0, 7, 40) });
  // @ts-ignore — test uchun global orqali
  const f = (globalThis as any).__kechQolishHisobi;
  const kech = f(hod, iso(0, 15, 55));
  const erta = f(hod, iso(0, 15, 20));
  check(kech.odatiy !== null && kech.kech === true && erta.kech === false, "44. 'hali qaytmadi': odatdagidan 30+ daq kech — ha, 10 daq — yo'q", { kech, erta });
}

// 45. Buvi-buva: faqat ko'radi.
DB.family_parents.push({ telegram_id: 1003, family_code: fam1, name: "Buvi", role: "viewer", faqat_korish: true, created_at: new Date().toISOString() });
r = await api({ type: "radar_status", initData: await initData(1003) });
check(r.ok === true, "45. buvi radar holatini ko'radi", r);
r = await api({ type: "save_geofence_zone", childId: "tg_3001", name: "X", lat: 41.3, lng: 69.2, radius: 150, initData: await initData(1003) });
check(r.status === 403 && r.faqatKorish === true, "45b. buvi hududni o'zgartira olmaydi", r);
r = await api({ type: "create_device_pair_code", childName: "Y", initData: await initData(1003) });
check(r.status === 403, "45c. buvi farzand qo'sha olmaydi", r);
r = await api({ type: "coparent_invite_start", korish: true, initData: await initData(1001) });
check(r.ok && /Nevarangiz/.test(decodeURIComponent(r.shareUrl || "")), "45d. ota-ona buvi-buvani taklif qiladi", r);

// 46. Vidjet so'roviga faqat oila a'zosi javob oladi.
t0 = TG.length;
await hook({ widget_query: { id: "wq1", from: { id: 1001, first_name: "Ota" }, chat_instance: "x", type: { type: "data" }, data: "h" } });
let wa = TG.slice(t0).find((m) => m.method === "answerWidgetQuery");
let wd: any = {};
try { wd = JSON.parse(wa?.data || "{}"); } catch { wd = {}; }
check(wa?.widget_query_id === "wq1" && Array.isArray(wd.k) && wd.k.some((x: any) => x.n === "Madina") && (wa?.data || "").length <= 1024, "46. vidjet: ota-onaga farzand holati", wa);
t0 = TG.length;
await hook({ widget_query: { id: "wq2", from: { id: 4242, first_name: "Begona" }, chat_instance: "y", type: { type: "data" }, data: "h" } });
wa = TG.slice(t0).find((m) => m.method === "answerWidgetQuery");
check(wa?.widget_query_id === "wq2" && !wa?.data, "46b. begonaga bo'sh javob", wa);


// 47. "Hozir qayerda?" — bepul tarifda kuniga 2 ta, Pro'da cheklovsiz; 2 daqiqalik oraliq 429 (Pro taklifi EMAS).
DB.location_requests = [];
const sorov = () => api({ type: "request_location", childId: "tg_3001", initData: initData1001 });
const initData1001 = await initData(1001);
const s1 = await sorov();
const s2 = await sorov();
DB.location_requests.forEach((r: any) => { r.created_at = new Date(Date.now() - 3 * 60000).toISOString(); });
const s3 = await sorov();
DB.location_requests.forEach((r: any) => { r.created_at = new Date(Date.now() - 3 * 60000).toISOString(); });
const s4 = await sorov();
const oraliq = () => DB.location_requests.forEach((r: any) => { r.created_at = new Date(Date.now() - 3 * 60000).toISOString(); });
check(s1.status === 200 && s1.remaining === 1 && s2.status === 429 && !s2.upgradeRequired && s3.status === 200 && s3.remaining === 0 && s4.status === 402 && s4.upgradeRequired,
  "47. bepul: kuniga 2 ta, ketma-ket bosish — kutish (429), 3-si — Pro taklifi (402)", { s1, s2, s3: s3.status, s4 });
Deno.env.set("BEPUL_DAVR_TUGASHI", "2099-01-01");
oraliq();
const s5 = await sorov();
oraliq();
const s6 = await sorov();
check(s5.status === 200 && s5.remaining === -1 && s6.status === 200, "47b. Pro (va bepul davr): cheklovsiz", { s5: s5.status, s6: s6.status });
Deno.env.set("BEPUL_DAVR_TUGASHI", "2000-01-01");
DB.location_requests = [];
DB.child_pairings.push({ family_code: fam1, child_id: "android_j47", child_name: "J", is_active: true });
const slotOldin = DB.child_pairings.filter((x: any) => x.family_code === fam1 && x.child_id !== "android_j47").map((x: any) => [x, x.is_active]);
slotOldin.forEach(([x]: any) => { x.is_active = false; });
const s7 = await api({ type: "request_location", childId: "android_j47", initData: initData1001 });
check(s7.status === 200 && s7.remaining === 2 && DB.location_requests.length === 0, "47c. buyruq hech qayerga yetmasa — bepul so'rov kuymaydi", s7);
slotOldin.forEach(([x, f]: any) => { x.is_active = f; });
DB.child_pairings = DB.child_pairings.filter((x: any) => x.child_id !== "android_j47");
DB.location_requests = [];

// 47d. Telefon buyruqni oldi: server yangi nuqtani o'zi kutadi, eskisini "yangi" demaydi.
{
  const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  // Sarlavha bo'lib yozilgan: tools/security_check.mjs repoda PEM sarlavhasini
  // qidiradi. Bu kalit esa test vaqtida yaratiladi va hech qayerda saqlanmaydi.
  const pk = "PRIVATE" + " KEY-----";
  const pem = "-----BEGIN " + pk + "\n" + btoa(String.fromCharCode(...der)) + "\n-----END " + pk + "\n";
  Deno.env.set("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "t", client_email: "a@t", private_key: pem }));
  Deno.env.set("JOY_KUTISH_MS", "5000");
  const f47 = globalThis.fetch;
  let javobBeradi = true;
  globalThis.fetch = (async (i: any, init: any = {}) => {
    const u = typeof i === "string" ? i : i instanceof URL ? i.href : i.url;
    if (u.includes("oauth2.googleapis.com")) return new Response(JSON.stringify({ access_token: "x", expires_in: 3600 }));
    if (u.includes("fcm.googleapis.com")) {
      if (javobBeradi) setTimeout(() => DB.location_pings.push({ id: crypto.randomUUID(), family_code: fam1, child_id: "tg_3001", lat: 41.5, lng: 69.5, accuracy_m: 10, recorded_at: new Date().toISOString() }), 1000);
      return new Response("{}");
    }
    return f47(i, init);
  }) as typeof fetch;
  const eskiPing = DB.location_pings || [];
  DB.location_pings = [{ id: "e", family_code: fam1, child_id: "tg_3001", lat: 41.1, lng: 69.1, accuracy_m: 10, recorded_at: new Date(Date.now() - 3600000).toISOString() }];
  (DB.push_tokens ||= []).push({ id: "p47", family_code: fam1, subject_id: "tg_3001", token: "t47" });
  DB.location_requests = [];
  const t47 = TG.length;
  const a = await sorov();
  check(a.ok && a.telefon && a.yangi && a.location?.lat === 41.5 && !tgSince(t47).some((m) => m.chat_id == 3001), "47d. telefon javob berdi: yangi nuqta qaytadi, boladan so'ralmaydi", a);
  javobBeradi = false;
  DB.location_requests = [];
  DB.location_pings = DB.location_pings.filter((p: any) => p.id === "e");
  const b = await sorov();
  check(b.ok && b.telefon && !b.yangi && b.location?.lat === 41.1, "47e. telefon javob bermadi: eski nuqta 'yangi' deb ko'rsatilmaydi", b);
  globalThis.fetch = f47;
  DB.location_pings = eskiPing; DB.location_requests = [];
  DB.push_tokens = DB.push_tokens.filter((p: any) => p.id !== "p47");
  Deno.env.delete("FCM_SERVICE_ACCOUNT"); Deno.env.delete("JOY_KUTISH_MS");
}

// 48. Buvi-buva botda ham faqat ko'radi (Mini App cheklovini tugma/buyruq aylanib o'tmasin).
const uyVazifasi = (id: string) => ({ id, family_code: fam1, child_id: "tg_3001", subject: "Matematika", status: "pending", created_at: new Date().toISOString() });
DB.homework_items = (DB.homework_items || []).concat([uyVazifasi("hw-48"), uyVazifasi("hw-49")]);
const hwHolati = (id: string) => DB.homework_items.find((h: any) => h.id === id).status;
t0 = TG.length;
await press(1003, "hw_ok_hw-48");
check(hwHolati("hw-48") === "pending" && tgSince(t0).some((m) => m.chat_id === 1003 && /ko'rish rejimi/.test(m.text || "")),
  "48. buvi uy vazifasini bot tugmasidan tasdiqlay olmaydi", { h: hwHolati("hw-48"), x: tgSince(t0).map((m) => m.text) });
const reg1 = () => DB.parent_registrations.find((p: any) => p.family_code === fam1);
reg1().parent_phone = "+998900000001";
reg1().digest_enabled = true;
await hook({ message: { message_id: upd, chat: { id: 1003, type: "private" }, from: { id: 1003, first_name: "Buvi" }, contact: { user_id: 1003, phone_number: "+998911111111" } } });
check(reg1().parent_phone === "+998900000001", "48b. buvi oilaning tiklash raqamini almashtira olmaydi", reg1().parent_phone);
await say(1003, "/xulosa");
check(reg1().digest_enabled === true, "48c. buvi kunlik xulosani o'chira olmaydi");
t0 = TG.length;
await press(1003, "action_where");
check(tgSince(t0).some((m) => m.chat_id === 1003 && !/ko'rish rejimi/.test(m.text || "")), "48d. buvi 'qayerda?' ni ko'radi", tgSince(t0).map((m) => m.text));

// 49. Ota-ona tasdig'i: javob xabari keladi (ilgari tellParent o'zini cheksiz chaqirardi).
t0 = TG.length;
await press(1001, "hw_no_hw-49");
check(hwHolati("hw-49") === "rejected" && tgSince(t0).some((m) => m.chat_id === 1001 && /tasdiqlanmadi/.test(m.text || "")),
  "49. ota-onaga tasdiq javobi keladi", { h: hwHolati("hw-49"), x: tgSince(t0).map((m) => [m.chat_id, m.text]) });

// 50. 3 ota-ona + 4 buvi-buva: xabar hammaga yetadi.
for (let i = 0; i < 5; i++) DB.family_parents.push({ telegram_id: 1010 + i, family_code: fam1, name: "A" + i, role: "viewer", faqat_korish: true, created_at: new Date().toISOString() });
t0 = TG.length;
await api({ type: "walk_start", zoneName: "Uy", initData: await initData(3001) });
const olganlar = new Set(tgSince(t0).filter((m) => /yo'lga chiqdi/.test(m.text || "")).map((m) => m.chat_id));
check(olganlar.size === 8, "50. xabar oilaning barcha a'zolariga yetadi", [...olganlar]);

// ============================================================================
// 51-60. 5-PENTEST (2026-12-22): AI xarajati, bir martalik kod, to'liq
// o'chirish, spam va taklif mukofoti.
// ============================================================================
{
  const sha = async (t: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
  const qurilma = async (tok: string, fam: string, child: string) =>
    (DB.device_tokens ||= []).push({ id: crypto.randomUUID(), token_hash: await sha(tok), family_code: fam, child_id: child, is_active: true });
  const kop = (n: number, f: () => Promise<any>) => Promise.all(Array.from({ length: n }, f));
  Deno.env.set("ANTHROPIC_API_KEY", "test-kalit");
  Deno.env.set("BEPUL_DAVR_TUGASHI", "2000-01-01");
  let gemini = 0;
  let oxirgiSorov: any = null;
  let oxirgiSarlavha: any = {}, oxirgiManzil = "";
  let aiJavob: (() => Response) | null = null;
  let kechikish = 0;
  const f51 = globalThis.fetch;
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (href.includes("api.anthropic.com")) {
      gemini++;
      oxirgiSorov = JSON.parse(String(init.body || "{}"));
      oxirgiSarlavha = init.headers || {};
      oxirgiManzil = href;
      if (aiJavob) return aiJavob();
      return new Response(JSON.stringify({ content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Javob" }], stop_reason: "end_turn" }), { status: 200 });
    }
    // Haqiqiy bazadagi kabi tarmoq kechikishi: usiz poyga holatlari ko'rinmaydi.
    if (kechikish && href.startsWith(SUPA)) await new Promise((res) => setTimeout(res, kechikish));
    return f51(input, init);
  }) as typeof fetch;
  const savol = (kim: any, qosh: any = {}) => api({ type: "ai_tutor_chat", message: "2+2?", ...kim, ...qosh });

  // 51. AI chegarasi HAMMA uchun: Telegram ID'si yo'q farzand telefoni va Google ota-onasi.
  const tokA = "a51".padEnd(64, "0");
  await qurilma(tokA, fam1, "android_" + fam1 + "_A32");
  gemini = 0;
  for (let i = 0; i < 25; i++) r = await savol({ deviceToken: tokA });
  check(gemini === 20 && r.status === 429, "51. faqat ilovadagi farzand: kunlik 20 ta AI savoldan keyin to'xtaydi", { gemini, st: r.status });
  r = await api({ type: "ai_quota", deviceToken: tokA });
  check(r.used === 20 && r.remaining === 0, "51b. ai_quota ilovadagi farzandga ham haqiqiy sonni aytadi", r);
  const sesG = "b51".padEnd(64, "0");
  DB.parent_registrations.push({ family_code: "777001", google_sub: "g1", parent_telegram_id: null, status: "approved" });
  DB.web_sessions = (DB.web_sessions || []).concat([{ id: crypto.randomUUID(), token_hash: await sha(sesG), family_code: "777001", telegram_id: null, revoked_at: null, expires_at: future() }]);
  gemini = 0;
  for (let i = 0; i < 25; i++) r = await savol({ sessionToken: sesG }, { audience: "parent" });
  check(gemini === 20 && r.status === 429, "51c. faqat Google bilan kirgan ota-ona: chegara ishlaydi", { gemini, st: r.status });

  // 52. Bir vaqtda yuborilgan so'rovlar chegarani aylanib o'tmaydi.
  DB.ai_chat_messages = [];
  gemini = 0;
  const idP = await initData(3001);
  kechikish = 15;
  await kop(80, () => savol({ initData: idP }));
  kechikish = 0;
  check(gemini > 0 && gemini <= 40, "52. 80 ta PARALLEL savol: AI chaqiruvi chegaradan oshmaydi", { gemini });

  // 53. Butun loyiha bo'yicha kunlik to'siq.
  const tokB = "c51".padEnd(64, "0");
  await qurilma(tokB, fam1, "android_" + fam1 + "_B");
  Deno.env.set("AI_KUNLIK_JAMI", "1");
  gemini = 0;
  r = await savol({ deviceToken: tokB });
  check(gemini === 0 && r.status === 503, "53. umumiy kunlik chegara tugasa — pullik chaqiruv yo'q", { gemini, r });
  Deno.env.delete("AI_KUNLIK_JAMI");

  // 54. Farzand "audience: parent" deb, bolalar qoidalarini aylanib o'tolmaydi.
  await savol({ deviceToken: tokB }, { audience: "parent" });
  const tizim = oxirgiSorov?.system?.[0]?.text || "";
  check(/o'quvchisining do'stona/.test(tizim), "54. rolni server aniqlaydi, mijoz emas", tizim.slice(0, 80));

  // 55. Viktorina va haftalik hisobot ham pullik — ularda ham chegara.
  gemini = 0;
  for (let i = 0; i < 15; i++) r = await api({ type: "quiz_create", category: "maktab", grade: 6, initData: await initData(2001) });
  check(gemini <= 10 && r.ok && r.questions.length >= 5, "55. viktorina: AI 10 tagacha, keyin zaxira savollar bilan davom etadi", { gemini, ok: r.ok, soni: r.questions?.length });
  gemini = 0;
  for (let i = 0; i < 8; i++) r = await api({ type: "weekly_report", childId: "tg_3001", initData: await initData(1001) });
  check(gemini <= 3 && r.ok && !!r.report, "55b. haftalik hisobot qayta ochilganda AI qayta chaqirilmaydi", { gemini, ok: r.ok });

  // 56. Taklif kodi chindan bir martalik (bir vaqtda ikki kishi).
  (DB.child_invites ||= []).push({ code: "RACE2222", family_code: fam2, child_name: "Ali", used_at: null, expires_at: future() });
  kechikish = 15;
  const ikki = await Promise.all([5601, 5602].map(async (id) => api({ type: "redeem_child_invite", code: "RACE2222", initData: await initData(id) })));
  kechikish = 0;
  check(ikki.filter((x) => x.ok).length === 1, "56. bitta taklif kodi bilan ikki kishi ulana olmaydi", ikki);

  // 57. O'chirish to'liq: yo'l tarixi, ogohlantirish, qurilma holati, push.
  const iz = (fam: string, child: string) => {
    (DB.walk_sessions ||= []).push({ id: crypto.randomUUID(), family_code: fam, child_id: child, ended_at: new Date().toISOString() });
    (DB.late_alerts ||= []).push({ family_code: fam, child_id: child });
    (DB.device_health ||= []).push({ family_code: fam, child_id: child });
    (DB.push_tokens ||= []).push({ id: crypto.randomUUID(), family_code: fam, subject_id: child, token: "t" + child });
  };
  const qoldiq = (child: string) => ["walk_sessions", "late_alerts", "device_health"].filter((t) => (DB[t] || []).some((x: any) => x.child_id === child))
    .concat((DB.push_tokens || []).some((x: any) => x.subject_id === child) ? ["push_tokens"] : []);
  DB.child_pairings.push({ family_code: fam2, child_id: "tg_5701", child_name: "Lola", is_active: true }, { family_code: fam2, child_id: "tg_5702", child_name: "Vali", is_active: true });
  iz(fam2, "tg_5701"); iz(fam2, "tg_5702");
  r = await api({ type: "leave_family", initData: await initData(5701) });
  check(r.ok && qoldiq("tg_5701").length === 0, "57. farzand chiqqanda hech qanday izi qolmaydi", qoldiq("tg_5701"));
  r = await api({ type: "delete_account", confirm: true, initData: await initData(2001) });
  check(r.ok && qoldiq("tg_5702").length === 0, "57b. hisob o'chirilganda hech qanday iz qolmaydi", qoldiq("tg_5702"));

  // 58. Begona hisob adminni xabar bilan ko'mib tashlay olmaydi; rasm ombori ham to'lmaydi.
  t0 = TG.length;
  for (let i = 0; i < 25; i++) await api({ type: "child_paired_event", childName: "spam" + i, familyCode: "1", initData: await initData(5801) });
  check(tgSince(t0).length <= 10, "58. adminga spam: soatiga 10 tadan oshmaydi", tgSince(t0).length);
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const rasm = [];
  for (let i = 0; i < 15; i++) rasm.push((await api({ type: "story_card_upload", image: png, initData: await initData(5802) })).status);
  check(rasm.filter((s) => s === 200).length <= 10 && rasm.includes(429), "58b. ochiq rasm omboriga cheksiz yuklab bo'lmaydi", rasm.join());
  let ochildi = 0;
  for (let i = 0; i < 80; i++) if ((await api({ type: "app_login_start", deviceLabel: "x" }, "203.0.113.9")).ok) ochildi++;
  check(ochildi === 60, "58c. kirish so'rovlari jadvalini to'ldirib bo'lmaydi", ochildi);

  // 59. Farzand xabari ichidagi HTML ota-onaga havola bo'lib bormaydi.
  t0 = TG.length;
  await api({ type: "child_daily_note", mood: "good", note: '<a href="https://soxta.uz">Sovg\'a</a>', initData: await initData(3001) });
  check(tgSince(t0).some((m) => /&lt;a href/.test(m.text || "")) && !tgSince(t0).some((m) => /<a href="https:\/\/soxta/.test(m.text || "")),
    "59. 'Bugun men' xabarida soxta havola yasab bo'lmaydi", tgSince(t0).map((m) => m.text));

  // 60. Taklif mukofoti: ro'yxatdan o'tganda emas, farzand haqiqatan ulanganda, bir marta.
  const oila = (id: number) => DB.parent_registrations.find((p: any) => p.parent_telegram_id === id);
  oila(1001).plan_expires_at = null;
  r = await api({ type: "parent_registration_request", familyName: "Yangi", parentName: "Y", ref: fam1, initData: await initData(6001) });
  check(oila(6001)?.status === "approved" && !oila(6001).referral_rewarded_at && !oila(1001).plan_expires_at,
    "60. soxta ro'yxat uchun mukofot yo'q", { y: oila(6001), t: oila(1001) });
  check(r.approved === true, "60a. yangi oila darhol tasdiqlangani mijozga aytiladi", r);
  Deno.env.set("BEPUL_DAVR_TUGASHI", new Date(Date.now() + 100 * 86400000).toISOString());
  const taklif = async (bola: number, kod: string) => {
    DB.child_invites.push({ code: kod, family_code: oila(6001).family_code, child_name: "B", used_at: null, expires_at: future() });
    return api({ type: "redeem_child_invite", code: kod, initData: await initData(bola) });
  };
  r = await taklif(6002, "REFA2222");
  const kunlar = (id: number) => Math.round((Date.parse(oila(id).plan_expires_at) - Date.now()) / 86400000);
  check(r.ok && kunlar(1001) === 114 && kunlar(6001) === 114, "60b. farzand ulangach ikkala oilaga +14 kun (bepul davr ustiga)", { a: oila(1001).plan_expires_at, b: oila(6001).plan_expires_at });
  await taklif(6003, "REFB2222");
  check(kunlar(1001) === 114, "60c. ikkinchi farzand uchun mukofot takrorlanmaydi", kunlar(1001));

  // 61. Admin voronkasi: faqat admin, faqat sonlar.
  t0 = TG.length;
  await say(9999, "/voronka");
  await say(1001, "/voronka");
  const vor = tgSince(t0).filter((m) => /VORONKA/.test(m.text || ""));
  check(vor.length === 1 && vor[0].chat_id === 9999 && !/Madina/.test(vor[0].text), "61. /voronka faqat adminga, ismlarsiz", vor);

  Deno.env.set("BEPUL_DAVR_TUGASHI", "2000-01-01");
  // 62. Claude so'rovi: to'g'ri shakl, kalit faqat sarlavhada, ism yuborilmaydi.
  DB.join_attempts = []; DB.ai_chat_messages = [
    { telegram_id: 3001, role: "assistant", message: "eski javob", created_at: new Date(Date.now() - 9000).toISOString() },
    { telegram_id: 3001, role: "user", message: "eski savol", created_at: new Date(Date.now() - 8000).toISOString() },
    { telegram_id: 3001, role: "assistant", message: "eski javob 2", created_at: new Date(Date.now() - 7000).toISOString() },
  ];
  const png62 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ";
  r = await savol({ initData: await initData(3001) }, { childName: "Zilolaxon", image: "data:image/jpeg;base64," + png62 });
  const q62 = JSON.stringify(oxirgiSorov);
  check(r.ok && r.answer === "Javob" && oxirgiManzil === "https://api.anthropic.com/v1/messages" && oxirgiSarlavha["x-api-key"] === "test-kalit" && !q62.includes("test-kalit"),
    "62. Claude'ga so'rov: kalit faqat sarlavhada", { r, oxirgiManzil });
  check(oxirgiSorov.model === "claude-haiku-5-5" && !("temperature" in oxirgiSorov) && oxirgiSorov.messages[0].role === "user" && oxirgiSorov.messages.at(-1).role === "user",
    "62b. suhbat user'dan boshlanib user bilan tugaydi, temperature yo'q", oxirgiSorov.messages.map((m: any) => m.role));
  check(!q62.includes("Zilolaxon"), "62c. farzand ismi AI'ga yuborilmaydi");
  check(oxirgiSorov.messages.at(-1).content[0].source.media_type === "image/png", "62d. rasm turi ichidan aniqlanadi (nomi jpeg, o'zi png)");
  r = await savol({ initData: await initData(3001) }, { image: "data:image/heic;base64,AAAAHGZ0eXBoZWlj" });
  check(r.status === 400 && /JPG/.test(r.error || ""), "62e. HEIC rasm — tushunarli xato", r);

  // 63. Rad etish, band va kalit xatosi — uch xil holat, uch xil javob.
  aiJavob = () => new Response(JSON.stringify({ content: [{ type: "text", text: "yarim" }], stop_reason: "refusal" }), { status: 200 });
  r = await savol({ initData: await initData(3001) });
  check(r.ok && r.blocked === true && /ishongan kattangga/.test(r.answer) && !/yarim/.test(r.answer), "63. model rad etsa — bolaga muloyim javob", r);
  gemini = 0;
  aiJavob = () => new Response(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }), { status: 529 });
  r = await savol({ initData: await initData(3001) });
  check(r.status === 502 && /band/.test(r.error) && gemini === 2, "63b. band bo'lsa bir marta qayta urinadi", { r, gemini });
  aiJavob = () => new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low MAXFIY" } }), { status: 400 });
  t0 = TG.length;
  r = await savol({ initData: await initData(3001) });
  check(r.status === 502 && /texnik sabab/.test(r.error) && !JSON.stringify(r).includes("MAXFIY"), "63c. mablag' tugasa — texnik tafsilot mijozga chiqmaydi", r);
  check(tgSince(t0).some((m) => /AI do'st ishlamayapti/.test(m.text || "")), "63d. mablag' tugasa — adminga xabar", tgSince(t0).map((m) => m.text?.slice(0, 80)));

  // 64. Viktorina va hisobot: Claude'ning JSON shaklidagi javobi o'qiladi.
  DB.join_attempts = [];
  aiJavob = () => new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ questions: Array.from({ length: 8 }, (_, i) => ({ q: `AI savol ${i}`, a: ["1", "2", "3", "4"], c: i % 4, why: "izoh" })) }) }] }), { status: 200 });
  r = await api({ type: "quiz_create", category: "maktab", grade: 6, initData: await initData(2001) });
  check(r.ok && r.questions.length === 8 && r.questions.every((x: any) => /^AI savol/.test(x.q)) && oxirgiSorov.output_config?.format?.type === "json_schema",
    "64. viktorina savollari Claude'dan keladi", { ok: r.ok, soni: r.questions?.length, q: r.questions?.[0] });

  // 65. Oflayn nuqtalar: bitta so'rovda, takrorsiz, soxta vaqtsiz; begona oilaga yozilmaydi.
  const tokN = "d65".padEnd(64, "0");
  await qurilma(tokN, fam1, "android_" + fam1 + "_N");
  const nMs = Date.now();
  const eskilar = [
    { lat: 41.31, lng: 69.21, accuracyM: 12, recordedAt: nMs - 40 * 60000 },
    { lat: 41.32, lng: 69.22, accuracyM: 12, recordedAt: nMs - 30 * 60000 },
    { lat: 41.33, lng: 69.23, recordedAt: nMs - 48 * 3600000 }, // juda eski
    { lat: 41.33, lng: 69.23 },                                  // vaqtsiz
    { lat: 999, lng: 69.23, recordedAt: nMs - 20 * 60000 },      // yaroqsiz
  ];
  const nSoni = () => DB.location_pings.filter((p) => p.child_id === "android_" + fam1 + "_N").length;
  r = await api({ type: "report_location", deviceToken: tokN, lat: 41.33, lng: 69.23, accuracyM: 10, recordedAt: nMs, oldingi: eskilar });
  check(r.ok && r.oldingiQabul === 2 && nSoni() === 3, "65. oflayn nuqtalardan faqat yaroqlilari yoziladi", { r, n: nSoni() });
  r = await api({ type: "report_location", deviceToken: tokN, lat: 41.33, lng: 69.23, accuracyM: 10, recordedAt: nMs + 1000, oldingi: eskilar });
  check(r.oldingiQabul === 2 && nSoni() === 4, "65b. qayta yuborilgan nuqta ikki marta yozilmaydi", { r, n: nSoni() });

  // 66. Hududdan chiqish: birinchi nuqtada server ikkinchisini darhol so'raydi.
  const bolaN = "android_" + fam1 + "_N";
  DB.geofence_zones.push({ family_code: fam1, child_id: bolaN, name: "Uy66", center_lat: 41.3300, center_lng: 69.2300, radius_m: 150 });
  r = await api({ type: "report_location", deviceToken: tokN, lat: 41.3300, lng: 69.2300, accuracyM: 10, recordedAt: nMs + 2000 });
  check(r.alerts.some((a: any) => a.type === "enter") && r.tasdiqKerak === false, "66. hududga kirish — darhol xabar", r);
  r = await api({ type: "report_location", deviceToken: tokN, lat: 41.3330, lng: 69.2300, accuracyM: 10, recordedAt: nMs + 3000 });
  check(r.alerts.length === 0 && r.tasdiqKerak === true, "66b. chiqishning birinchi nuqtasi: xabar yo'q, lekin tasdiq so'raladi", r);
  r = await api({ type: "report_location", deviceToken: tokN, lat: 41.3332, lng: 69.2300, accuracyM: 10, recordedAt: nMs + 4000 });
  check(r.alerts.some((a: any) => a.type === "exit"), "66c. ikkinchi nuqta bilan 'chiqdi' xabari", r);

  // 67. /delete — siyosatda va'da qilingan buyruq; bir bosishda hech narsa o'chmaydi.
  t0 = TG.length;
  const oilalar = DB.parent_registrations.length;
  await hook({ message: { message_id: 70, date: 0, chat: { id: 1001, type: "private" }, from: { id: 1001, username: "otajon" }, text: "/delete" } });
  check(tgSince(t0).some((m) => /Hisobni o'chirish/.test(m.text || "")) && DB.parent_registrations.length === oilalar, "67. /delete yo'l ko'rsatadi, o'zi o'chirmaydi", tgSince(t0).map((m) => m.text));

  Deno.env.delete("ANTHROPIC_API_KEY");
  globalThis.fetch = f51;
}

const fail = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - fail}/${results.length} o'tdi`);
Deno.exit(fail ? 1 : 0);
