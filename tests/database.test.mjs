import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, candle, mug, openDatabase, otherUser } from './database.mjs';

test('checkout, cart and access rules run against the checked-in migrations', async t => {
  const db = await openDatabase();
  t.after(() => db.close());
  const query = async (sql, params) => (await db.query(sql, params)).rows;
  const value = async (sql, params) => (await query(sql, params))[0].result;
  const prepare = (owner, id, hash, items) => value(
    'select public.gc_prepare($1,$2,$3,$4) as result', [owner,id,hash,JSON.stringify(items)],
  );
  const stock = id => value('select available as result from giftcart.products where id=$1', [id]);
  const user = 'u:'+admin;
  const guest = 'g:fixture';
  const firstLine = { id:candle, qty:1 };

  await t.test('cart versions are enforced and guest carts merge into the signed-in cart', async () => {
    const cart = (owner, items, version) => value('select public.gc_cart($1,$2,$3) as result', [owner,JSON.stringify(items),version]);
    await cart(user,[{id:mug,qty:1,text:'For you'}],0);
    await cart(guest,[firstLine],0);
    await assert.rejects(cart(guest,[],0), /CART_CONFLICT/);
    await query('select public.gc_merge_cart($1,$2)',[guest,user]);
    const merged=await value('select public.gc_cart($1) as result',[user]);
    assert.equal(merged.items.length,2);
    assert.equal((await value('select public.gc_cart($1) as result',[guest])).items.length,0);
  });

  await t.test('server prices, idempotency, owner checks and cancellation', async () => {
    const request = randomUUID();
    const order = await prepare(user,request,'same',[{...firstLine,price:1}]);
    assert.equal(order.amount,77800);
    assert.equal(order.shipping,7900);
    assert.equal(order.status,'reserved');
    assert.equal(order.owner,undefined);
    assert.deepEqual(await prepare(user,request,'same',[firstLine]),order);
    await assert.rejects(prepare(user,request,'different',[firstLine]),/IDEMPOTENCY_CONFLICT/);
    assert.equal(await stock(candle),11);
    assert.deepEqual(await value('select public.gc_orders($1,$2) as result',['u:'+otherUser,order.id]),[]);
    await assert.rejects(query('select public.gc_cancel_pending($1,$2)',['u:'+otherUser,order.id]),/ORDER_NOT_FOUND/);
    await query('select public.gc_cancel_pending($1,$2)',[user,order.id]);
    await query('select public.gc_cancel_pending($1,$2)',[user,order.id]);
    assert.equal(await stock(candle),12);
  });

  await t.test('expiry releases inventory once and expired reservations cannot confirm', async () => {
    const order=await prepare(user,randomUUID(),'expiry',[firstLine]);
    await query('update giftcart.orders set expires_at=now()-interval \'1 minute\' where id=$1',[order.id]);
    await assert.rejects(query('select public.gc_confirm_staging($1,$2)',[user,order.id]),/ORDER_NOT_PAYABLE/);
    assert.equal(await value('select public.gc_expire() as result'),1);
    assert.equal(await value('select public.gc_expire() as result'),0);
    assert.equal(await stock(candle),12);
  });

  await t.test('a failed checkout rolls back earlier line reservations and only one attempt gets the last item', async () => {
    await query('update giftcart.products set available=1 where id=$1',[mug]);
    await assert.rejects(prepare(user,randomUUID(),'rollback',[firstLine,{id:mug,qty:2}]),/INSUFFICIENT_STOCK/);
    assert.equal(await stock(candle),12);
    const attempts=await Promise.allSettled([
      prepare(user,randomUUID(),'first',[{id:mug,qty:1}]),
      prepare(guest,randomUUID(),'second',[{id:mug,qty:1}]),
    ]);
    const orders=attempts.filter(result=>result.status==='fulfilled');
    assert.equal(orders.length,1);
    assert.match(attempts.find(result=>result.status==='rejected').reason.message,/INSUFFICIENT_STOCK/);
    const confirmed=await value('select public.gc_confirm_staging($1,$2) as result',[user,orders[0].value.id]);
    assert.equal(confirmed.status,'staging_confirmed');
    assert.equal(await stock(mug),0);
  });

  await t.test('public users cannot call privileged RPCs and stock adjustment checks the admin role', async () => {
    await query('insert into auth.users values ($1),($2)',[admin,otherUser]);
    await query('insert into giftcart.admins values ($1)',[admin]);
    await assert.rejects(query('select public.gc_admin_stock($1,$2,1)',[otherUser,mug]),/FORBIDDEN/);
    await query('select public.gc_admin_stock($1,$2,1)',[admin,mug]);
    for (const role of ['anon','authenticated']) {
      await db.exec('set role '+role);
      await assert.rejects(query('select public.gc_expire()'),/permission denied/);
      await assert.rejects(query('select * from giftcart.orders'),/permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    assert.equal((await value('select public.gc_catalog() as result')).length,6);
    await db.exec('reset role');
  });
});
