-- Migration: Folio Recharges History & Atomic Admin Recharge RPC
-- Adds public.folio_recharges audit table and public.admin_add_folios RPC
-- so SuperAdmin adds billing folio packages cumulatively without overwriting history.

-- 1. Audit table for folio recharges
CREATE TABLE IF NOT EXISTS public.folio_recharges (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invitation_code_id bigint NOT NULL REFERENCES public.invitation_codes(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  previous_allocated integer,
  added_folios integer NOT NULL CHECK (added_folios > 0),
  new_allocated integer NOT NULL CHECK (new_allocated >= 0),
  consumed_at_recharge integer NOT NULL DEFAULT 0,
  remaining_after integer NOT NULL,
  notes text,
  created_by text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_folio_recharges_invitation_created
  ON public.folio_recharges (invitation_code_id, created_at DESC);

-- 2. Row Level Security (SuperAdmin only)
ALTER TABLE public.folio_recharges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow super admins to read folio recharges" ON public.folio_recharges;
CREATE POLICY "Allow super admins to read folio recharges"
  ON public.folio_recharges
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Allow super admins to insert folio recharges" ON public.folio_recharges;
CREATE POLICY "Allow super admins to insert folio recharges"
  ON public.folio_recharges
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

-- 3. Atomic RPC to add folio packages to a client license
CREATE OR REPLACE FUNCTION public.admin_add_folios(
  p_invitation_id bigint,
  p_amount integer,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.invitation_codes%ROWTYPE;
  v_base integer;
  v_new_allocated integer;
  v_remaining integer;
  v_recharge_id bigint;
  v_admin_email text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Access denied. Must be a super admin.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'La cantidad de folios a recargar debe ser mayor a 0.';
  END IF;

  -- Lock the target row to prevent concurrent recharge race conditions
  SELECT *
  INTO v_row
  FROM public.invitation_codes
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Licencia no encontrada (id: %).', p_invitation_id;
  END IF;

  v_base := COALESCE(v_row.allocated_folios, v_row.consumed_folios);
  v_new_allocated := v_base + p_amount;
  v_remaining := v_new_allocated - v_row.consumed_folios;
  v_admin_email := COALESCE(auth.jwt()->>'email', current_user);

  UPDATE public.invitation_codes
  SET allocated_folios = v_new_allocated
  WHERE id = p_invitation_id;

  INSERT INTO public.folio_recharges (
    invitation_code_id,
    user_id,
    previous_allocated,
    added_folios,
    new_allocated,
    consumed_at_recharge,
    remaining_after,
    notes,
    created_by
  )
  VALUES (
    v_row.id,
    v_row.used_by,
    v_row.allocated_folios,
    p_amount,
    v_new_allocated,
    v_row.consumed_folios,
    v_remaining,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    v_admin_email
  )
  RETURNING id INTO v_recharge_id;

  RETURN jsonb_build_object(
    'recharge_id', v_recharge_id,
    'invitation_code_id', v_row.id,
    'previous_allocated', v_row.allocated_folios,
    'added_folios', p_amount,
    'new_allocated', v_new_allocated,
    'consumed_folios', v_row.consumed_folios,
    'remaining_folios', v_remaining
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_add_folios(bigint, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_add_folios(bigint, integer, text) TO authenticated;
