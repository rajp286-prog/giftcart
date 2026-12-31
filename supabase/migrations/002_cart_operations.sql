create function giftcart.order_view(p_order giftcart.orders) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(p_order) - array['owner','request_id','request_hash']::text[];
$$;

create function public.gc_prepare(p_owner text, p_request uuid, p_hash text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  previous giftcart.orders;
  product giftcart.products;
  entry record;
  reserved_items jsonb := '[]';
  subtotal integer := 0;
  delivery_fee integer;
begin
  -- A concurrent retry must read the committed first result before reserving stock.
  perform pg_advisory_xact_lock(hashtextextended(p_owner || ':' || p_request::text, 0));
  select * into previous from giftcart.orders where owner = p_owner and request_id = p_request;
  if found then
    if previous.request_hash <> p_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return giftcart.order_view(previous);
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID_CART'; end if;
  if jsonb_array_length(p_items) not between 1 and 20 then raise exception 'INVALID_CART'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as items(id uuid, qty integer)
    group by id having sum(qty) > 20
  ) then raise exception 'INVALID_QUANTITY'; end if;
  -- Lock in product ID order even when two customers submit different cart orders.
  for entry in select id, qty, coalesce(text, '') as message
    from jsonb_to_recordset(p_items) as items(id uuid, qty integer, text text)
    order by id
  loop
    if entry.id is null or entry.qty is null or entry.qty not between 1 and 20
       or length(entry.message) > 100 then raise exception 'INVALID_ITEM'; end if;
    select * into product from giftcart.products where id = entry.id and active for update;
    if not found then raise exception 'UNAVAILABLE_PRODUCT'; end if;
    if not product.personalized and entry.message <> '' then raise exception 'INVALID_ITEM'; end if;
    if product.available < entry.qty then raise exception 'INSUFFICIENT_STOCK'; end if;
    update giftcart.products set available = available - entry.qty where id = entry.id;
    subtotal := subtotal + product.price * entry.qty;
    reserved_items := reserved_items || jsonb_build_array(jsonb_build_object(
      'id', product.id, 'name', product.name, 'quantity', entry.qty,
      'unit_price', product.price, 'text', entry.message
    ));
  end loop;
  delivery_fee := case when subtotal >= 149900 then 0 else 7900 end;
  insert into giftcart.orders(owner, request_id, request_hash, items, amount, shipping, status)
  values (p_owner, p_request, p_hash, reserved_items, subtotal + delivery_fee, delivery_fee, 'reserved')
  returning * into previous;
  return giftcart.order_view(previous);
end; $$;

create function giftcart.release_stock(p_items jsonb) returns void
language plpgsql set search_path = '' as $$
declare entry record;
begin
  for entry in select id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as items(id uuid, quantity integer) group by id order by id
  loop
    update giftcart.products set available = available + entry.quantity where id = entry.id;
  end loop;
end; $$;

create function public.gc_orders(p_owner text, p_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(giftcart.order_view(o) order by o.created_at desc), '[]')
  from (select * from giftcart.orders where owner = p_owner and (p_id is null or id = p_id)
        order by created_at desc limit 50) o;
$$;

create function public.gc_cancel_pending(p_owner text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare current_order giftcart.orders;
begin
  select * into current_order from giftcart.orders where owner = p_owner and id = p_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if current_order.status = 'cancelled' then return giftcart.order_view(current_order); end if;
  if current_order.status <> 'reserved' then raise exception 'ORDER_NOT_CANCELLABLE'; end if;
  perform giftcart.release_stock(current_order.items);
  update giftcart.orders set status = 'cancelled' where id = p_id returning * into current_order;
  return giftcart.order_view(current_order);
end; $$;

create function public.gc_confirm_staging(p_owner text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare current_order giftcart.orders;
begin
  select * into current_order from giftcart.orders where owner = p_owner and id = p_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if current_order.status = 'staging_confirmed' then return giftcart.order_view(current_order); end if;
  if current_order.status <> 'reserved' or current_order.expires_at <= clock_timestamp() then raise exception 'ORDER_NOT_PAYABLE'; end if;
  update giftcart.orders set status = 'staging_confirmed' where id = p_id returning * into current_order;
  return giftcart.order_view(current_order);
end; $$;

create function public.gc_expire() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  expired_items jsonb;
  expired_count integer;
begin
  with due as (
    select id from giftcart.orders where status = 'reserved' and expires_at <= clock_timestamp()
    order by expires_at limit 100 for update skip locked
  ), expired as (
    update giftcart.orders o set status = 'expired' from due
    where o.id = due.id returning o.items
  )
  select count(*), coalesce(jsonb_agg(items), '[]') into expired_count, expired_items from expired;
  perform giftcart.release_stock((select coalesce(jsonb_agg(line), '[]')
    from jsonb_array_elements(expired_items) orders(lines)
    cross join lateral jsonb_array_elements(lines) lines(line)));
  delete from giftcart.rate_limits where window_start < now() - interval '1 day';
  return expired_count;
end; $$;

revoke all on function public.gc_prepare(text,uuid,text,jsonb), public.gc_orders(text,uuid),
 public.gc_cancel_pending(text,uuid), public.gc_confirm_staging(text,uuid), public.gc_expire()
 from public, anon, authenticated;
grant execute on function public.gc_prepare(text,uuid,text,jsonb), public.gc_orders(text,uuid),
 public.gc_cancel_pending(text,uuid), public.gc_confirm_staging(text,uuid), public.gc_expire()
 to service_role;
