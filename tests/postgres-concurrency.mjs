import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const binaries=process.env.GIFTCART_POSTGRES_BIN;
assert.ok(binaries,'Set GIFTCART_POSTGRES_BIN to the bin directory of a local PostgreSQL installation.');
const scratch=await mkdtemp(join(tmpdir(),'giftcart-postgres-test-'));
const data=join(scratch,'data');
const probe=createServer().listen(0,'127.0.0.1');
await once(probe,'listening');
const {port}=probe.address();
await new Promise(resolve=>probe.close(resolve));
const executable=name=>join(binaries,name+(process.platform==='win32'?'.exe':''));
function run(program,args){
  const result=spawnSync(executable(program),args,{encoding:'utf8',windowsHide:true,timeout:30000});
  assert.equal(result.status,0,result.error?.message||result.stderr||result.stdout);
}

function newClient(applicationName){
  return new pg.Client({
    host:'127.0.0.1',port,user:'giftcart_test',database:'postgres',
    application_name:applicationName,connectionTimeoutMillis:3000,statement_timeout:12000,
  });
}

const admin=newClient('giftcart-check-admin');
const first=newClient('giftcart-check-first');
const second=newClient('giftcart-check-second');
const item='10000000-0000-4000-8000-000000000001';
const request=(client,owner)=>client.query(
  'select public.gc_prepare($1,$2,$3,$4) as reservation',
  [owner,randomUUID(),owner,JSON.stringify([{id:item,qty:1}])],
);
let started=false;
let contender;
try {
  run('initdb',['-D',data,'-U','giftcart_test','-A','trust','--no-locale','-E','UTF8']);
  run('pg_ctl',['-D',data,'-l',join(scratch,'postgres.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start']);
  started=true;
  await Promise.all([admin.connect(),first.connect(),second.connect()]);
  await admin.query('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users (id uuid primary key)');
  for(const file of ['migrations/001_giftcart.sql','migrations/002_cart_operations.sql','seed.sql']){
    await admin.query(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'));
  }
  await admin.query('update giftcart.products set available=1 where id=$1',[item]);
  await first.query('begin');
  const winner=await request(first,'g:first');
  assert.equal(winner.rows[0].reservation.status,'reserved');
  contender=request(second,'g:second').then(()=>null,error=>error);
  let waiting=false;
  for(let attempt=0;attempt<100&&!waiting;attempt++){
    waiting=(await admin.query("select wait_event_type='Lock' as waiting from pg_stat_activity where application_name='giftcart-check-second'")).rows[0]?.waiting;
    if(!waiting)await delay(25);
  }
  assert.ok(waiting,'The second PostgreSQL connection should wait for the product lock.');
  await first.query('commit');
  assert.match((await contender)?.message||'',/INSUFFICIENT_STOCK/);
  assert.deepEqual((await admin.query('select available from giftcart.products where id=$1',[item])).rows,[{available:0}]);
  assert.equal((await admin.query('select count(*)::int as count from giftcart.orders')).rows[0].count,1);
  console.log('Two native PostgreSQL connections contended for the last item. One reservation succeeded.');
} finally {
  await first.end().catch(()=>{});
  await contender;
  await Promise.allSettled([admin.end(),second.end()]);
  if(started)run('pg_ctl',['-D',data,'-m','fast','-w','stop']);
}
