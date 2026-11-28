-- Private ledger storage: one independent Avícola Judá workspace per auth user.
create table if not exists public.juda_ledgers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.juda_ledgers enable row level security;
revoke all on table public.juda_ledgers from anon, public;
grant select, insert, update on table public.juda_ledgers to authenticated;

drop policy if exists "Owners can read their ledger" on public.juda_ledgers;
create policy "Owners can read their ledger"
  on public.juda_ledgers for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Owners can create their ledger" on public.juda_ledgers;
create policy "Owners can create their ledger"
  on public.juda_ledgers for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Owners can update their ledger" on public.juda_ledgers;
create policy "Owners can update their ledger"
  on public.juda_ledgers for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.save_juda_ledger(p_expected_revision bigint, p_payload jsonb)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_revision bigint;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión válida' using errcode = '28000';
  end if;
  if p_expected_revision < 0 or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Datos del libro no válidos' using errcode = '22023';
  end if;
  if octet_length(p_payload::text) > 25165824 then
    raise exception 'El respaldo supera el tamaño permitido' using errcode = '22001';
  end if;

  insert into public.juda_ledgers as current_ledger (user_id, payload, revision, updated_at)
  values (auth.uid(), p_payload, 1, now())
  on conflict (user_id) do update
    set payload = excluded.payload,
        revision = current_ledger.revision + 1,
        updated_at = now()
    where current_ledger.revision = p_expected_revision
  returning revision into saved_revision;

  if saved_revision is null then
    raise exception 'Los datos cambiaron en otro dispositivo' using errcode = '40001';
  end if;

  return saved_revision;
end;
$$;

revoke all on function public.save_juda_ledger(bigint, jsonb) from public, anon;
grant execute on function public.save_juda_ledger(bigint, jsonb) to authenticated;
