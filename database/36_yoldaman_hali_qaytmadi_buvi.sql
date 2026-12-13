-- 36. "Yo'ldaman", "Hali qaytmadi" va buvi-buvalar (2026-12-09).
--
-- Qo'llash: GitHub -> Actions -> "Baza SQL" -> Run workflow ->
--           file: 36_yoldaman_hali_qaytmadi_buvi.sql
-- Server kodi bu migratsiyasiz ham YIQILMAYDI: jadval yo'q bo'lsa
-- "Yo'ldaman" xato qaytaradi, qolgan hamma narsa ishlayveradi.

-- 1. YO'LDAMAN — farzand o'zi yoqadigan qisqa jonli yo'l.
--    Bitta farzandda bir vaqtda bitta faol yo'l (ended_at IS NULL).
CREATE TABLE IF NOT EXISTS public.walk_sessions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_code      text NOT NULL,
  child_id         text NOT NULL,
  to_name          text NOT NULL,
  to_lat           double precision NOT NULL,
  to_lng           double precision NOT NULL,
  to_radius_m      integer NOT NULL DEFAULT 150,
  start_dist_m     integer,
  last_dist_m      integer,
  last_point_at    timestamptz,
  last_progress_at timestamptz NOT NULL DEFAULT now(),
  stall_alert_at   timestamptz,
  started_at       timestamptz NOT NULL DEFAULT now(),
  ends_at          timestamptz NOT NULL,
  ended_at         timestamptz,
  end_reason       text CHECK (end_reason IN ('yetdi', 'bekor', 'muddat'))
);
CREATE INDEX IF NOT EXISTS walk_sessions_faol
  ON public.walk_sessions (child_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS walk_sessions_oila
  ON public.walk_sessions (family_code, started_at DESC);
ALTER TABLE public.walk_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS walk_sessions_yopiq ON public.walk_sessions;
CREATE POLICY walk_sessions_yopiq ON public.walk_sessions
  TO authenticated, anon USING (false) WITH CHECK (false);

-- 2. HALI QAYTMADI — bir farzand uchun kuniga bitta ogohlantirish.
CREATE TABLE IF NOT EXISTS public.late_alerts (
  child_id    text NOT NULL,
  kun         date NOT NULL,
  family_code text NOT NULL,
  odatiy_min  integer,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (child_id, kun)
);
ALTER TABLE public.late_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS late_alerts_yopiq ON public.late_alerts;
CREATE POLICY late_alerts_yopiq ON public.late_alerts
  TO authenticated, anon USING (false) WITH CHECK (false);

-- 3. BUVI-BUVALAR — faqat ko'radigan oila a'zosi.
ALTER TABLE public.family_parents
  ADD COLUMN IF NOT EXISTS faqat_korish boolean NOT NULL DEFAULT false;

-- 4. Tez cron: har 5 daqiqada "Yo'ldaman" (to'xtab qoldi / muddat) va
--    "Hali qaytmadi" tekshiruvi. Oyiga ~8 700 chaqiruv (bepul chegara 500 000).
DO $$
BEGIN
  PERFORM cron.unschedule('qalqon_tez')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'qalqon_tez');
  PERFORM cron.schedule('qalqon_tez', '*/5 * * * *', $cmd$SELECT net.http_post(
    url := 'https://ytjvmmcpmpnaivtzymtq.supabase.co/functions/v1/ota-ona-bot',
    headers := jsonb_build_object('Content-Type','application/json',
      'X-Telegram-Bot-Api-Secret-Token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'qalqon_cron_key')),
    body := jsonb_build_object('type','cron_tez'))$cmd$);

  -- Eski yo'llar va ogohlantirishlar: 60 kundan keyin o'chiriladi.
  PERFORM cron.unschedule('qalqon_yol_tozalash')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'qalqon_yol_tozalash');
  PERFORM cron.schedule('qalqon_yol_tozalash', '30 22 * * *', $cmd$
    DELETE FROM public.walk_sessions WHERE started_at < now() - interval '60 days';
    DELETE FROM public.late_alerts   WHERE kun < (now() - interval '60 days')::date;
  $cmd$);
END $$;
