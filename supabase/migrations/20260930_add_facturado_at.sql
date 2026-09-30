-- Fase 3: marca de tiempo del claim de facturacion.
-- Permite al portal auto-liberar tickets vendados por un proceso que murio
-- (claim viejo >= 3 minutos sin factura local y sin CFDI en Facturama).

alter table public.sales
  add column if not exists facturado_at timestamptz;

-- Los claims existentes pasan a considerarse "viejos" 3 minutos despues
-- de correr esta migracion, por lo que quedan auto-liberables.
update public.sales
set facturado_at = now()
where coalesce(facturado, false) = true
  and facturado_at is null;

create or replace function public.claim_sale_for_invoicing(p_sale_id bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.sales
  set facturado = true,
      facturado_at = now()
  where id = p_sale_id
    and coalesce(facturado, false) = false;

  return found;
end;
$$;

grant execute on function public.claim_sale_for_invoicing(bigint) to anon, authenticated, service_role;

comment on column public.sales.facturado_at is
  'Momento en que se reclamo el ticket para timbrarlo; usado para liberar claims obsoletos.';
