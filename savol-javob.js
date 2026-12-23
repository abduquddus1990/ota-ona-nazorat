/*
 * QALQON AI — "DASTUR HAQIDA" ICHIDAGI SAVOL-JAVOBLAR (2026-12-23)
 *
 * Ota-ona va farzandga alohida ro'yxat: farzand o'zi haqida nima
 * ko'rinishini, ota-ona esa nimani va qachon kutishini biladi.
 *
 * Qoida: bu yerga faqat ilova HAQIQATAN qiladigan narsa yoziladi. Javob
 * vaqtlari — taxmin (telefon modeli, internet va batareya rejimiga bog'liq),
 * shuning uchun "odatda" deb yozilgan. Server yoki Android'da shu xatti-harakat
 * o'zgarsa — bu fayl ham yangilansin.
 *
 * Matn ikki tilda shu yerning o'zida: [o'zbekcha savol, javob, ruscha savol, javob].
 */
(function () {
    'use strict';

    const OTA_ONA = [
        ['📍 Joylashuv', '📍 Геолокация', [
            ['«Hozir qayerda?» bossam, javob qancha vaqtda keladi?',
                'Farzand telefonida Qalqon ilovasi bo\'lsa, u o\'zi javob beradi, boladan so\'ramaydi:\n• ochiq joyda — odatda 5–15 soniya\n• bino ichida — 15–40 soniya\n• telefon uzoq tegilmay yotgan bo\'lsa — bir necha daqiqagacha\n• internet yo\'q yoki telefon o\'chiq bo\'lsa — javob kelmaydi, xaritada oxirgi joy va uning vaqti turadi',
                'Через сколько придёт ответ на «Где сейчас?»',
                'Если на телефоне ребёнка стоит приложение Qalqon, оно отвечает само, не спрашивая ребёнка:\n• на улице — обычно 5–15 секунд\n• в помещении — 15–40 секунд\n• если телефон долго лежал без движения — до нескольких минут\n• нет интернета или телефон выключен — ответа не будет, на карте останется последнее место и его время'],
            ['Kuniga necha marta so\'rasa bo\'ladi?',
                'Bepul tarifda kuniga 2 marta, Pro\'da cheklovsiz. Ikki so\'rov orasida 2 daqiqa o\'tishi kerak. Buyruq telefonga yetib bormasa, bepul so\'rov hisoblanmaydi. Uy va maktab xabarlari bu songa kirmaydi, ular o\'zi keladi.',
                'Сколько раз в день можно спрашивать?',
                'На бесплатном тарифе 2 раза в день, в Pro без ограничений. Между запросами должно пройти 2 минуты. Если команда не дошла до телефона, бесплатный запрос не списывается. Уведомления о доме и школе сюда не входят, они приходят сами.'],
            ['«Maktabga yetdi» yoki «uydan chiqdi» xabari qachon keladi?',
                'Odatda bir necha daqiqada. «Chiqdi» xabari biroz keyinroq keladi: yolg\'on xavotir bo\'lmasligi uchun ilova uni ikkinchi o\'lchov bilan tekshiradi. Telefon internetsiz bo\'lsa, xabar aloqa tiklangach keladi.',
                'Когда придёт «дошёл до школы» или «вышел из дома»?',
                'Обычно в течение нескольких минут. «Вышел» приходит чуть позже: чтобы не было ложной тревоги, приложение проверяет это вторым измерением. Если у телефона нет интернета, сообщение придёт, когда связь появится.'],
            ['Nega xaritadagi joy biroz noto\'g\'ri?',
                'Bino ichida telefon sun\'iy yo\'ldoshni ko\'rmaydi va joyni Wi-Fi bo\'yicha taxmin qiladi. Xato 100 metrdan oshishi mumkin. Xaritada «taxminiy» deb yoziladi.',
                'Почему место на карте немного неточное?',
                'В помещении телефон не видит спутники и определяет место по Wi-Fi. Ошибка может быть больше 100 метров. На карте тогда написано «примерно».'],
            ['Joylashuv kelmayapti. Nima qilay?',
                'Farzand telefonida shularni tekshiring:\n• «Joylashuv» (GPS) va internet yoqilgan\n• Qalqon uchun joylashuv ruxsati — «Har doim»\n• Qalqon uchun batareya cheklovi o\'chirilgan (Xiaomi, Samsung va Honor\'da eng ko\'p uchraydigan sabab)\n• Qalqon bildirishnomasi ko\'rinib turibdi; ko\'rinmasa, ilovani bir marta oching',
                'Геолокация не приходит. Что делать?',
                'Проверьте на телефоне ребёнка:\n• включены «Геолокация» (GPS) и интернет\n• разрешение на геолокацию для Qalqon — «Всегда»\n• для Qalqon отключено ограничение батареи (самая частая причина на Xiaomi, Samsung и Honor)\n• видно уведомление Qalqon; если нет, откройте приложение один раз']
        ]],
        ['📱 Farzand telefoni', '📱 Телефон ребёнка', [
            ['iPhone\'da ishlaydimi?',
                'Farzandda iPhone bo\'lsa, u Telegram orqali ulanadi. AI do\'st, chat, SOS va ballar ishlaydi. Joylashuvni esa farzandning o\'zi yuboradi yoki Telegram\'da jonli ulashadi. Boladan so\'ramay aniqlash va ekran vaqti faqat Android ilovasida bor. Ota-onaning telefoni har qanday bo\'lishi mumkin.',
                'Работает ли на iPhone?',
                'Если у ребёнка iPhone, он подключается через Telegram. Работают ИИ-друг, чат, SOS и баллы. Местоположение ребёнок отправляет сам или делится им в Telegram. Определение без участия ребёнка и экранное время есть только в приложении для Android. У родителя телефон может быть любым.'],
            ['Batareyani ko\'p yeydimi?',
                'Farzand joyida tursa, joylashuv deyarli o\'lchanmaydi. Yo\'lda yurganida tez-tez o\'lchanadi va batareya ko\'proq ketadi. Aniq sarf telefonga bog\'liq: Sozlamalar → Batareya bo\'limida ko\'rinadi.',
                'Сильно ли расходуется батарея?',
                'Когда ребёнок на месте, геолокация почти не измеряется. В пути измерения идут чаще, и расход больше. Точный расход зависит от телефона: он виден в «Настройки → Батарея».'],
            ['Farzand ilovani o\'chirib tashlasa-chi?',
                'Ilova buni to\'sib qo\'ymaydi. Farzand ilova ichidan uzilsa, sizga darhol xabar boradi. Ilovani telefondan o\'chirsa, yangi ma\'lumot kelmay qoladi va panelda oxirgi ma\'lumot vaqti eskiradi. Eng yaxshi himoya — oldindan kelishib olish.',
                'А если ребёнок удалит приложение?',
                'Приложение этому не препятствует. Если ребёнок отключится внутри приложения, вы сразу получите сообщение. Если удалит его с телефона, новые данные перестанут приходить, и время последних данных на панели устареет. Лучшая защита — договориться заранее.'],
            ['Ilova o\'yin yoki YouTube\'ni bloklaydimi?',
                'Yo\'q. Qalqon qaysi ilovada qancha vaqt o\'tganini ko\'rsatadi, lekin hech narsani yopmaydi. Vaqtni kelishish uchun ballar va sovg\'alar bor.',
                'Блокирует ли приложение игры или YouTube?',
                'Нет. Qalqon показывает, сколько времени прошло в каждом приложении, но ничего не закрывает. Чтобы договариваться о времени, есть баллы и подарки.']
        ]],
        ['🔒 Maxfiylik', '🔒 Приватность', [
            ['Farzandim kuzatilayotganini biladimi?',
                'Ha, bu shart. Uning telefonida doimiy bildirishnoma turadi va u nima yuborilganini o\'z panelida ko\'radi. Yashirin kuzatuv rejimi yo\'q.',
                'Знает ли ребёнок, что за ним наблюдают?',
                'Да, это обязательное условие. На его телефоне всегда видно уведомление, а в своей панели он видит, что отправлено. Скрытого режима нет.'],
            ['Yozishmalar va qo\'ng\'iroqlarni ko\'ra olamanmi?',
                'Yo\'q. Qalqon SMS, Telegram va boshqa yozishmalarni, qo\'ng\'iroqlarni, ekranni, kamerani va brauzer tarixini o\'qimaydi. AI do\'stga bergan savollaridan esa sizga haftalik umumiy xulosa boradi.',
                'Могу ли я видеть переписку и звонки?',
                'Нет. Qalqon не читает SMS, Telegram и другую переписку, не видит звонки, экран, камеру и историю браузера. По вопросам к ИИ-другу вы получаете только общий вывод за неделю.'],
            ['Ma\'lumot qayerda va qancha saqlanadi?',
                'Germaniyadagi serverda. Joylashuv va ekran vaqti 90 kun, AI suhbati 30 kun saqlanadi, keyin o\'zi o\'chadi. Uni faqat oilangiz a\'zolari ko\'radi. Ma\'lumot sotilmaydi va reklamaga berilmaydi.',
                'Где и сколько хранятся данные?',
                'На сервере в Германии. Геолокация и экранное время хранятся 90 дней, разговоры с ИИ — 30 дней, затем удаляются сами. Их видят только члены вашей семьи. Данные не продаются и не передаются для рекламы.'],
            ['Hammasini o\'chirib tashlasam bo\'ladimi?',
                'Ha. Sozlamalar → «Hisobni o\'chirish». Ma\'lumot darhol o\'chadi va qaytarib bo\'lmaydi.',
                'Можно ли всё удалить?',
                'Да. Настройки → «Удалить аккаунт». Данные удаляются сразу и без возможности восстановления.']
        ]],
        ['🧠 AI do\'st va SOS', '🧠 ИИ-друг и SOS', [
            ['AI do\'st uy vazifasini o\'zi yechib beradimi?',
                'Avval yo\'l ko\'rsatadi, bola o\'zi urinib ko\'radi. Ikki marta urinsa yoki «tushunmadim» desa, yechimni qadamma-qadam tushuntiradi. AI xato qilishi mumkin, muhim javobni birga tekshiring.',
                'ИИ-друг сам решает домашние задания?',
                'Сначала он подсказывает путь, и ребёнок пробует сам. После двух попыток или слов «не понял» он объясняет решение по шагам. ИИ может ошибаться, важный ответ проверьте вместе.'],
            ['AI bolam bilan nimalarni gaplashmaydi?',
                'Din, siyosat, zo\'ravonlik va kattalar mavzusida javob bermaydi va kattalarga murojaat qilishni aytadi. Bolaning ismi va joylashuvi AI xizmatiga yuborilmaydi.',
                'О чём ИИ не говорит с ребёнком?',
                'Он не отвечает на темы религии, политики, насилия и темы для взрослых и советует обратиться к старшим. Имя и местоположение ребёнка ИИ-сервису не передаются.'],
            ['SOS qanday ishlaydi?',
                'Farzand tugmani bossa, xabar oiladagi ota-onalarga darhol yuboriladi. Buning uchun farzand telefonida internet bo\'lishi kerak. SOS doim bepul. Haqiqiy xavfda avval 112 ga qo\'ng\'iroq qiling.',
                'Как работает SOS?',
                'Когда ребёнок нажимает кнопку, сообщение сразу отправляется родителям в семье. Для этого на телефоне ребёнка нужен интернет. SOS всегда бесплатный. При реальной опасности сначала звоните 112.']
        ]]
    ];

    const FARZAND = [
        ['💙 Sen bilishing kerak', '💙 Тебе важно знать', [
            ['Ota-onam nimalarni ko\'radi?',
                'Joylashuvingni, qaysi ilovada qancha vaqt o\'tkazganingni va telefoning quvvatini. Yozishmalaring, qo\'ng\'iroqlaring, rasmlaring va brauzer tarixing ko\'rinmaydi.',
                'Что видят мои родители?',
                'Где ты находишься, сколько времени провёл в каком приложении и заряд телефона. Твою переписку, звонки, фото и историю браузера они не видят.'],
            ['Joylashuvim qachon yuboriladi?',
                'Yurganingda tez-tez, joyingda tursang kamroq. Ota-onang «Hozir qayerda?» tugmasini bossa, telefoning joyingni o\'zi yuboradi. Qalqon ishlayotgani telefoningda doim ko\'rinib turadi.',
                'Когда отправляется моё местоположение?',
                'Чаще, когда ты в пути, и реже, когда ты на месте. Если родители нажмут «Где сейчас?», телефон отправит место сам. На телефоне всегда видно, что Qalqon работает.'],
            ['AI do\'st odammi?',
                'Yo\'q, u — kompyuter dasturi (sun\'iy intellekt). U adashishi mumkin, shuning uchun muhim javobni ustozing yoki ota-onang bilan tekshir.',
                'ИИ-друг — это человек?',
                'Нет, это компьютерная программа (искусственный интеллект). Он может ошибаться, поэтому важный ответ проверь с учителем или родителями.'],
            ['AI\'ga yozganlarimni ota-onam o\'qiydimi?',
                'Ular savollaring bo\'yicha haftalik umumiy xulosani ko\'radi. Agar senga xavf bo\'lsa, xulosada bu haqda aytilishi mumkin, chunki ular senga yordam bera olishi kerak.',
                'Родители читают, что я пишу ИИ?',
                'Они видят общий вывод за неделю по твоим вопросам. Если тебе что-то угрожает, об этом может быть сказано в выводе, чтобы они могли помочь.'],
            ['SOS\'ni qachon bosaman?',
                'Qo\'rqsang, adashib qolsang yoki kimdir senga zarar yetkazmoqchi bo\'lsa. Xabar ota-onangga darhol ketadi, buning uchun internet kerak. Xavf katta bo\'lsa, 112 ga qo\'ng\'iroq qil.',
                'Когда нажимать SOS?',
                'Если тебе страшно, ты потерялся или кто-то хочет тебе навредить. Сообщение сразу уйдёт родителям, для этого нужен интернет. Если опасность серьёзная, звони 112.'],
            ['Ulanishni to\'xtatsam bo\'ladimi?',
                'Ha, buni o\'zing qila olasan. Ota-onangga bu haqda xabar boradi. Avval ular bilan gaplashib olganing yaxshi.',
                'Можно ли отключиться?',
                'Да, ты можешь сделать это сам. Родители получат об этом сообщение. Лучше сначала поговорить с ними.']
        ]]
    ];

    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    /** "• " bilan boshlangan qatorlar — ro'yxat, qolgani — xatboshi. */
    function javobHtml(matn) {
        let html = '', royxat = [];
        const yop = () => { if (royxat.length) { html += '<ul>' + royxat.join('') + '</ul>'; royxat = []; } };
        for (const q of matn.split('\n')) {
            if (q.startsWith('• ')) royxat.push('<li>' + esc(q.slice(2)) + '</li>');
            else { yop(); html += '<p>' + esc(q) + '</p>'; }
        }
        yop();
        return html;
    }

    window.qalqonSavollar = function (rol) {
        const quti = document.getElementById('savolJavob');
        if (!quti) return;
        const ru = (typeof currentLang !== 'undefined' && currentLang === 'ru');
        const farzand = (rol || (typeof currentAppRole !== 'undefined' ? currentAppRole : 'parent')) === 'child';
        quti.innerHTML =
            '<h3 class="sj-bosh">' + (ru ? 'Вопросы и ответы' : 'Savol-javoblar') + '</h3>' +
            (farzand ? FARZAND : OTA_ONA).map((b) =>
                '<div class="sj-bolim">' + esc(ru ? b[1] : b[0]) + '</div><div class="sj-quti">' +
                b[2].map((s) =>
                    '<details><summary>' + esc(ru ? s[2] : s[0]) + '</summary><div class="sj-javob">' +
                    javobHtml(ru ? s[3] : s[1]) + '</div></details>').join('') +
                '</div>').join('');
    };
})();
