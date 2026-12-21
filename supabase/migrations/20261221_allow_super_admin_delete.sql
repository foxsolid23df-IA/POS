-- Migration: Allow SuperAdmin to remove other SuperAdmins safely
-- Adds DELETE RLS policy (preventing self-deletion) and an atomic RPC
-- that prevents deleting yourself or the last remaining super admin.

DROP POLICY IF EXISTS "Allow super admins to delete other admins" ON public.super_admins;
CREATE POLICY "Allow super admins to delete other admins"
  ON public.super_admins
  FOR DELETE
  TO authenticated
  USING (
    public.is_super_admin()
    AND LOWER(email) <> LOWER(COALESCE(auth.jwt()->>'email', ''))
  );

CREATE OR REPLACE FUNCTION public.admin_remove_super_admin(
  p_admin_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.super_admins%ROWTYPE;
  v_caller_email text;
  v_total_admins integer;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Access denied. Must be a super admin.';
  END IF;

  v_caller_email := LOWER(COALESCE(auth.jwt()->>'email', ''));

  SELECT *
  INTO v_target
  FROM public.super_admins
  WHERE id = p_admin_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Administrador no encontrado.';
  END IF;

  IF LOWER(v_target.email) = v_caller_email THEN
    RAISE EXCEPTION 'No puedes eliminar tu propia cuenta de administrador.';
  END IF;

  SELECT COUNT(*) INTO v_total_admins FROM public.super_admins;
  IF v_total_admins <= 1 THEN
    RAISE EXCEPTION 'No se puede eliminar al último Super Administrador.';
  END IF;

  DELETE FROM public.super_admins
  WHERE id = p_admin_id;

  RETURN jsonb_build_object(
    'deleted_id', v_target.id,
    'deleted_email', v_target.email,
    'remaining_admins', v_total_admins - 1
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_super_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_remove_super_admin(uuid) TO authenticated;
