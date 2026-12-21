-- Migration: Atomic RPC to remove a client license / invitation code from SuperAdmin
-- Only deletes the row from public.invitation_codes (and cascades to public.folio_recharges).
-- Preserves historical profiles, sales, invoices, and auth.users intact.

CREATE OR REPLACE FUNCTION public.admin_delete_invitation_code(
  p_invitation_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.invitation_codes%ROWTYPE;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Access denied. Must be a super admin.';
  END IF;

  SELECT *
  INTO v_row
  FROM public.invitation_codes
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Licencia no encontrada (id: %).', p_invitation_id;
  END IF;

  DELETE FROM public.invitation_codes
  WHERE id = p_invitation_id;

  RETURN jsonb_build_object(
    'deleted_id', v_row.id,
    'deleted_code', v_row.code,
    'had_used_by', v_row.used_by IS NOT NULL,
    'consumed_folios', v_row.consumed_folios
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_invitation_code(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_invitation_code(bigint) TO authenticated;
