create schema if not exists giftcart;
revoke all on schema giftcart from public;
create table giftcart.products (
  id uuid primary key,
  sku text not null unique,
  name text not null,
  category text not null,
  description text not null,
  tags text[] not null,
  price integer not null check (price between 1 and 10000000),
  art text not null,
  personalized boolean not null,
  available integer not null check (available >= 0),
  lead_days integer not null check (lead_days > 0),
  active boolean not null default true
);
create table giftcart.carts (
  owner text primary key,
  version integer not null default 0,
  items jsonb not null default '[]'
);
create table giftcart.orders (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  request_id uuid not null,
  request_hash text not null,
  status text not null check (status in ('reserved', 'staging_confirmed', 'cancelled', 'expired')),
  amount integer not null check (amount > 0),
  shipping integer not null check (shipping >= 0),
  items jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  unique (owner, request_id)
);
create index on giftcart.orders (expires_at) where status = 'reserved';
create index on giftcart.orders (owner, created_at desc);
create table giftcart.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table giftcart.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  attempts integer not null,
  primary key (bucket, window_start)
);
alter table giftcart.products enable row level security;
alter table giftcart.carts enable row level security;
alter table giftcart.orders enable row level security;
alter table giftcart.admins enable row level security;
alter table giftcart.rate_limits enable row level security;

create function public.gc_catalog() returns jsonb language sql stable security definer set search_path = ''
as $$
 select coalesce(jsonb_agg(to_jsonb(p) - 'active' order by p.name), '[]')
 from giftcart.products p where active;
$$;

create function public.gc_admin(p_user uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from giftcart.admins where user_id = p_user); $$;

create function public.gc_admin_stock(p_user uuid, p_id uuid, p_delta integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare remaining integer;
begin
  if not public.gc_admin(p_user) then raise exception 'FORBIDDEN'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta::bigint) > 1000 then raise exception 'INVALID_ADJUSTMENT'; end if;
  update giftcart.products set available = available + p_delta
  where id = p_id and available + p_delta >= 0 returning available into remaining;
  if not found then raise exception 'INVALID_ADJUSTMENT'; end if;
  return jsonb_build_object('id', p_id, 'available', remaining);
end; $$;

create function public.gc_rate(p_bucket text, p_limit integer) returns boolean
language sql security definer set search_path = '' as $$
  insert into giftcart.rate_limits as rates values (p_bucket, date_trunc('minute', now()), 1)
  on conflict (bucket, window_start) do update set attempts = least(rates.attempts + 1, 1000000)
  returning attempts <= p_limit;
$$;

create function public.gc_cart(p_owner text, p_items jsonb default null, p_version integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result giftcart.carts;
begin
  if p_items is null then
    select * into result from giftcart.carts where owner = p_owner;
    if not found then return '{"version":0,"items":[]}'::jsonb; end if;
  else
    if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 20 then raise exception 'INVALID_CART'; end if;
    insert into giftcart.carts(owner) values (p_owner) on conflict do nothing;
    update giftcart.carts set items = p_items, version = version + 1
    where owner = p_owner and version = p_version returning * into result;
    if not found then raise exception 'CART_CONFLICT'; end if;
  end if;
  return jsonb_build_object('version', result.version, 'items', result.items);
end; $$;

create function public.gc_merge_cart(p_guest text, p_user text) returns void
language plpgsql security definer set search_path = '' as $$
declare guest_items jsonb;
begin
  delete from giftcart.carts where owner = p_guest returning items into guest_items;
  if guest_items is null then return; end if;
  insert into giftcart.carts as existing(owner, version, items) values (p_user, 1, guest_items)
  on conflict (owner) do update set version = existing.version + 1, items = (
    select coalesce(jsonb_agg(merged.item order by merged.priority, merged.item), '[]')
    from (
      select distinct on (item->>'id', item->>'text') item, priority
      from (select value as item, 0 as priority from jsonb_array_elements(existing.items)
            union all select value, 1 from jsonb_array_elements(excluded.items)) combined
      order by item->>'id', item->>'text', priority
    ) merged
    where merged.priority = 0 or (select jsonb_array_length(existing.items)) < 20
  );
  update giftcart.carts set items = (
    select coalesce(jsonb_agg(value order by ordinality), '[]')
    from jsonb_array_elements(items) with ordinality where ordinality <= 20
  ) where owner = p_user and jsonb_array_length(items) > 20;
end; $$;

revoke all on function public.gc_catalog(), public.gc_admin(uuid), public.gc_admin_stock(uuid,uuid,integer),
 public.gc_rate(text,integer), public.gc_cart(text,jsonb,integer), public.gc_merge_cart(text,text)
 from public, anon, authenticated;
grant execute on function public.gc_catalog(), public.gc_admin(uuid), public.gc_admin_stock(uuid,uuid,integer),
 public.gc_rate(text,integer), public.gc_cart(text,jsonb,integer), public.gc_merge_cart(text,text)
 to service_role;
