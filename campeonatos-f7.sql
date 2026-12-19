-- HYDRA 7 | Sistema avançado de campeonatos
-- Preserva os campeonatos já cadastrados e adiciona formato, Lines, colocações e partidas.

ALTER TABLE public.campeonatos_f7
  ADD COLUMN IF NOT EXISTS formato text NOT NULL DEFAULT 'nao_eliminatoria';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='campeonatos_f7_formato_check') THEN
    ALTER TABLE public.campeonatos_f7
      ADD CONSTRAINT campeonatos_f7_formato_check
      CHECK (formato IN ('eliminatoria','nao_eliminatoria'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.campeonato_lines_f7 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campeonato_id uuid NOT NULL REFERENCES public.campeonatos_f7(id) ON DELETE CASCADE,
  line_id uuid NOT NULL REFERENCES public.lines_f7(id) ON DELETE CASCADE,
  colocacao integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campeonato_id,line_id),
  CHECK (colocacao IS NULL OR colocacao > 0)
);

CREATE TABLE IF NOT EXISTS public.campeonato_partidas_f7 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campeonato_id uuid NOT NULL REFERENCES public.campeonatos_f7(id) ON DELETE CASCADE,
  fase text NOT NULL,
  numero integer NOT NULL DEFAULT 1,
  line_a_id uuid REFERENCES public.lines_f7(id) ON DELETE SET NULL,
  line_b_id uuid REFERENCES public.lines_f7(id) ON DELETE SET NULL,
  pontos_a integer,
  pontos_b integer,
  vencedor_line_id uuid REFERENCES public.lines_f7(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'agendada',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (pontos_a IS NULL OR pontos_a >= 0),
  CHECK (pontos_b IS NULL OR pontos_b >= 0),
  CHECK (status IN ('agendada','finalizada'))
);

CREATE INDEX IF NOT EXISTS campeonato_lines_f7_campeonato_idx
  ON public.campeonato_lines_f7(campeonato_id);
CREATE INDEX IF NOT EXISTS campeonato_partidas_f7_campeonato_idx
  ON public.campeonato_partidas_f7(campeonato_id,fase,numero);

ALTER TABLE public.campeonato_lines_f7 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campeonato_partidas_f7 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Leitura publica participantes campeonatos F7" ON public.campeonato_lines_f7;
CREATE POLICY "Leitura publica participantes campeonatos F7"
  ON public.campeonato_lines_f7 FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins gerenciam participantes campeonatos F7" ON public.campeonato_lines_f7;
CREATE POLICY "Admins gerenciam participantes campeonatos F7"
  ON public.campeonato_lines_f7 FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admins_f7 a WHERE a.user_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admins_f7 a WHERE a.user_id=auth.uid()));

DROP POLICY IF EXISTS "Leitura publica partidas campeonatos F7" ON public.campeonato_partidas_f7;
CREATE POLICY "Leitura publica partidas campeonatos F7"
  ON public.campeonato_partidas_f7 FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins gerenciam partidas campeonatos F7" ON public.campeonato_partidas_f7;
CREATE POLICY "Admins gerenciam partidas campeonatos F7"
  ON public.campeonato_partidas_f7 FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admins_f7 a WHERE a.user_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admins_f7 a WHERE a.user_id=auth.uid()));

GRANT SELECT ON public.campeonato_lines_f7, public.campeonato_partidas_f7 TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.campeonato_lines_f7, public.campeonato_partidas_f7 TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campeonatos_f7 TO authenticated;
NOTIFY pgrst, 'reload schema';
