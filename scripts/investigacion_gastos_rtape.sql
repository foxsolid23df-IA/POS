-- ============================================================
-- INVESTIGACIÓN: Gastos del 21 de julio - Cuenta r.tape
-- Ejecutar en Supabase SQL Editor, un bloque a la vez
-- ============================================================

-- [BLOQUE 1] Identificar al usuario r.tape
-- Buscar el user_id por email
SELECT id, email, raw_user_meta_data->>'full_name' as nombre, created_at
FROM auth.users
WHERE email = 'rtape@cintas.com';

-- Si no aparece por email, buscar en profiles
SELECT p.*, u.email
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE u.email ILIKE '%rtape%' OR p.full_name ILIKE '%rtape%' OR p.store_name ILIKE '%rtape%';


-- ============================================================
-- [BLOQUE 2] Sesiones de caja abiertas
-- ============================================================
SELECT 
  id,
  terminal_id,
  staff_name,
  opening_fund,
  status,
  opened_at,
  closed_at,
  session_scope
FROM public.cash_sessions
WHERE status = 'open'
ORDER BY opened_at DESC;


-- ============================================================
-- [BLOQUE 3] Últimos 10 cortes de caja (turno y día)
-- ============================================================
SELECT 
  id,
  cut_type,
  staff_name,
  start_time,
  end_time,
  sales_count,
  sales_total,
  expected_cash,
  actual_cash,
  difference,
  entradas_total,
  salidas_total,
  opening_fund,
  created_at
FROM public.cash_cuts
ORDER BY created_at DESC
LIMIT 10;


-- ============================================================
-- [BLOQUE 4] Gastos del 21 de julio 2026
-- ============================================================
SELECT 
  cm.id,
  cm.session_id,
  cm.terminal_id,
  cm.amount,
  cm.concept,
  cm.category,
  cm.reference,
  cm.notes,
  cm.expense_status,
  cm.cancelled_at,
  cm.cancellation_reason,
  cm.cancelled_by_staff_name,
  cm.edited_at,
  cm.created_at,
  cm.staff_name,
  cs.opened_at as session_opened_at,
  cs.closed_at as session_closed_at,
  cs.status as session_status
FROM public.cash_movements cm
LEFT JOIN public.cash_sessions cs ON cs.id = cm.session_id
WHERE cm.movement_type = 'salida'
  AND cm.is_expense = true
  AND cm.created_at >= '2026-07-21T00:00:00Z'
  AND cm.created_at < '2026-07-22T00:00:00Z'
ORDER BY cm.created_at;


-- ============================================================
-- [BLOQUE 5] ¿La sesión de los gastos del 21 julio ya fue cerrada?
-- ============================================================
SELECT 
  cs.id,
  cs.staff_name,
  cs.opening_fund,
  cs.status,
  cs.opened_at,
  cs.closed_at,
  cs.session_scope,
  cs.terminal_id
FROM public.cash_sessions cs
WHERE cs.id IN (
  SELECT DISTINCT cm.session_id
  FROM public.cash_movements cm
  WHERE cm.movement_type = 'salida'
    AND cm.is_expense = true
    AND cm.created_at >= '2026-07-21T00:00:00Z'
    AND cm.created_at < '2026-07-22T00:00:00Z'
);


-- ============================================================
-- [BLOQUE 6] Cortes que cubren el 21 de julio
-- ¿Hay algún corte cuyo rango incluya esa fecha?
-- ============================================================
SELECT 
  id,
  cut_type,
  staff_name,
  start_time,
  end_time,
  sales_count,
  expected_cash,
  difference,
  entradas_total,
  salidas_total,
  created_at
FROM public.cash_cuts
WHERE start_time <= '2026-07-22T00:00:00Z'
  AND end_time >= '2026-07-21T00:00:00Z'
ORDER BY created_at DESC;


-- ============================================================
-- [BLOQUE 7] Resumen de gastos por día (últimos 7 días)
-- Para ver tendencia y confirmar que el 21 tiene gastos
-- ============================================================
SELECT 
  DATE(created_at) as fecha,
  COUNT(*) as total_gastos,
  SUM(CASE WHEN expense_status != 'cancelled' THEN amount ELSE 0 END) as monto_activo,
  SUM(CASE WHEN expense_status = 'cancelled' THEN amount ELSE 0 END) as monto_cancelado,
  COUNT(CASE WHEN expense_status = 'cancelled' THEN 1 END) as cancelados,
  COUNT(CASE WHEN expense_status != 'cancelled' THEN 1 END) as activos
FROM public.cash_movements
WHERE movement_type = 'salida'
  AND is_expense = true
  AND created_at >= NOW() - INTERVAL '7 days'
GROUP BY DATE(created_at)
ORDER BY fecha DESC;
