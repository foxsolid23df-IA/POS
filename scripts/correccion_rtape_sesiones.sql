-- ============================================================
-- CORRECCIONES para cuenta rtape@cintas.com
-- Ejecutar en Supabase SQL Editor
-- ============================================================

-- [PASO 1] Cerrar las 9 sesiones huerfanas abiertas (todas son 'terminal', no shared_cashbox)
-- Esto limpia sesiones viejas que quedaron abiertas por error.
UPDATE public.cash_sessions
SET status = 'closed',
    closed_at = NOW()
WHERE status = 'open'
  AND id IN (47, 119, 175, 176, 181, 183, 187, 188, 204);

-- Verificar que ya no hay sesiones abiertas huerfanas
SELECT COUNT(*) as sesiones_abiertas_restantes
FROM public.cash_sessions
WHERE status = 'open';


-- [PASO 2] Verificar si hay sesiones shared_cashbox abiertas
-- (deberia ser 0, se abre una nueva desde el POS al iniciar turno)
SELECT id, staff_name, opened_at, status, session_scope
FROM public.cash_sessions
WHERE session_scope = 'shared_cashbox'
  AND status = 'open';


-- [PASO 3 - OPCIONAL] Crear un corte de dia para establecer el limite del 21 de julio
-- Esto hara que la vista "Dia" en Gastos ya no muestre los gastos del 21 hacia atras.
-- NOTA: Si ya se abrio una nueva sesion shared_cashbox desde el POS, NO ejecutes este paso
-- sin antes cerrar esa sesion. Mejor abre el POS, inicia turno normalmente, y haz un corte de dia desde ahi.
