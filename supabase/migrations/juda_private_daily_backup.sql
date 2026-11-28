create schema if not exists juda_private;
revoke all on schema juda_private from public, anon, authenticated;
create table juda_private.backup_writers(token_hash bytea primary key check(octet_length(token_hash)=32),account_name text unique not null);
create table juda_private.daily_backups(account_name text not null,backup_day date not null,revision bigint not null,saved_at timestamptz not null default now(),ledger jsonb not null,primary key(account_name,backup_day));
alter table juda_private.backup_writers enable row level security;
alter table juda_private.daily_backups enable row level security;
revoke all on juda_private.backup_writers,juda_private.daily_backups from public,anon,authenticated;
create function juda_private.store_backup(p_token text,p_ledger jsonb,p_saved_at timestamptz) returns bigint language plpgsql security definer set search_path='' as $$
declare account_key text;ledger_revision bigint;stored_revision bigint;target_day date := (p_saved_at at time zone 'America/Lima')::date;
begin
select w.account_name into strict account_key from juda_private.backup_writers w where w.token_hash=pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8'));
ledger_revision := (p_ledger->>'revision')::bigint;
if target_day is null or ledger_revision is null or ledger_revision<1 or (p_ledger->>'version') is distinct from '1' or pg_catalog.jsonb_typeof(p_ledger->'tickets') is distinct from 'array' or pg_catalog.jsonb_typeof(p_ledger->'receipts') is distinct from 'array' then raise exception 'Respaldo inválido'; end if;
insert into juda_private.daily_backups as b(account_name,backup_day,revision,ledger) values(account_key,target_day,ledger_revision,p_ledger) on conflict(account_name,backup_day) do update set revision=excluded.revision,ledger=excluded.ledger,saved_at=now() where b.revision<excluded.revision;
select b.revision into strict stored_revision from juda_private.daily_backups b where b.account_name=account_key and b.backup_day=target_day;
return stored_revision;end $$;
revoke all on function juda_private.store_backup(text,jsonb,timestamptz) from public,authenticated,anon;
grant usage on schema juda_private to anon;
grant execute on function juda_private.store_backup(text,jsonb,timestamptz) to anon;
create function public.juda_backup(p_token text,p_ledger jsonb,p_saved_at timestamptz) returns bigint language sql security invoker set search_path='' as $$ select juda_private.store_backup(p_token,p_ledger,p_saved_at); $$;
revoke all on function public.juda_backup(text,jsonb,timestamptz) from public,authenticated,anon;
grant execute on function public.juda_backup(text,jsonb,timestamptz) to anon;