import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { openDatabase } from './database.mjs';

const db = await openDatabase();
const operations = {
  gc_catalog: [],
  gc_rate: ['p_bucket','p_limit'],
  gc_cart: ['p_owner','p_items','p_version'],
  gc_orders: ['p_owner','p_id'],
  gc_prepare: ['p_owner','p_request','p_hash','p_items'],
  gc_confirm_staging: ['p_owner','p_id'],
  gc_cancel_pending: ['p_owner','p_id'],
};
const rpc = createServer(async (request,response) => {
  response.setHeader('Content-Type','application/json');
  try {
    const name=request.url.split('/').at(-1);
    if(!Object.hasOwn(operations,name)){
      response.writeHead(404).end('{}');
      return;
    }
    let body='';
    for await(const chunk of request)body+=chunk;
    const input=JSON.parse(body);
    const args=operations[name].filter(key=>Object.hasOwn(input,key)).map(key=>
      key==='p_items'?JSON.stringify(input[key]):input[key],
    );
    const slots=args.map((_,index)=>'$'+(index+1)).join(',');
    const result=await db.query('select public.'+name+'('+slots+') as value',args);
    response.end(JSON.stringify(result.rows[0].value));
  }catch(error){
    response.writeHead(409).end(JSON.stringify({message:error.message}));
  }
});
rpc.listen(0,'127.0.0.1');
await once(rpc,'listening');

const portProbe=createServer().listen(0,'127.0.0.1');
await once(portProbe,'listening');
const port=portProbe.address().port;
await new Promise(resolve=>portProbe.close(resolve));

const base='http://127.0.0.1:'+port;
const wrangler=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
const worker=spawn(process.execPath,[wrangler,'pages','dev','dist','--ip','127.0.0.1','--port',String(port),
  '--binding','APP_MODE=staging','--binding','STAGING_CHECKOUT=true',
  '--binding','SUPABASE_URL=http://127.0.0.1:'+rpc.address().port,
  '--binding','SUPABASE_PUBLISHABLE_KEY=local-test-fixture',
  '--binding','SUPABASE_SERVICE_ROLE_KEY=local-test-fixture',
],{env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
let workerLog='';
worker.stdout.on('data',chunk=>{workerLog=(workerLog+chunk).slice(-3600);});
worker.stderr.on('data',chunk=>{workerLog=(workerLog+chunk).slice(-3600);});

let browser;
try {
  let ready=false;
  for(let attempt=0;attempt<80&&!ready&&worker.exitCode===null;attempt++){
    ready=await fetch(base+'/api/config').then(response=>response.ok).catch(()=>false);
    if(!ready)await delay(250);
  }
  assert.ok(ready,'Cloudflare Pages did not start: '+workerLog);
  assert.equal((await fetch(base+'/api/config').then(response=>response.json())).checkout,true);
  const home=await fetch(base);
  assert.equal(home.headers.get('x-frame-options'),'DENY');
  assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal((await fetch(base+'/api/unknown')).status,404);

  const crossOrigin=await fetch(base+'/api/checkout',{
    method:'POST',headers:{Origin:'https://example.invalid','Content-Type':'application/json'},body:'{}',
  });
  assert.equal(crossOrigin.status,403);

  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const assetErrors=[];
  const externalRequests=[];
  const errors=[];
  page.on('request',request=>{if(new URL(request.url()).origin!==base)externalRequests.push(request.url());});
  page.on('requestfailed',request=>assetErrors.push(request.url()));
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await page.getByRole('link',{name:'Browse gifts'}).click();
  await page.getByRole('heading',{name:'The Slow Sunday'}).waitFor();
  const search=page.getByRole('textbox',{name:'Search gifts'});
  await search.fill('no such gift');
  await page.getByText('No gifts matched.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Show all gifts'}).click();

  const view=page.getByRole('button',{name:'View Your Everyday Cup'});
  await view.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog',{name:'Your Everyday Cup'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:'Your Everyday Cup'}).waitFor({state:'hidden'});
  assert.equal(await view.evaluate(element=>element===document.activeElement),true);
  await view.click();
  await page.getByRole('textbox',{name:'Make it personal',exact:false}).fill('Best wishes');
  await page.getByRole('button',{name:'Add to gift bag'}).click();
  await page.getByRole('button',{name:'Gift bag',exact:false}).click();
  await page.getByRole('button',{name:'Review staging checkout'}).click();
  await page.getByRole('button',{name:'Reserve test order'}).click();
  const order=page.getByRole('region',{name:'Latest staging order'});
  await order.getByText('Status: Reserved').waitFor();
  const orderId=(await page.evaluate(async()=>await fetch('/api/orders').then(response=>response.json()))).orders[0].id;
  assert.equal((await fetch(base+'/api/orders/'+orderId)).status,404);
  assert.equal((await fetch(base+'/api/admin/inventory/adjust',{
    method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}',
  })).status,401);
  await order.getByRole('button',{name:'Confirm test order'}).click();
  await order.getByText('Status: Confirmed for staging').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Account',exact:true}).click();
  await page.getByText('Confirmed for staging',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(assetErrors,[]);
  assert.deepEqual(externalRequests,[]);
  console.log('Cloudflare Pages, migrated database, mobile UI, keyboard, privacy and staging checkout passed.');
} finally {
  await browser?.close();
  await new Promise(resolve=>rpc.close(resolve));
  if(worker.exitCode===null){
    const stopped=once(worker,'exit');
    if(process.platform==='win32'){
      const cleanup=spawn('taskkill.exe',['/pid',String(worker.pid),'/t','/f'],{stdio:'ignore'});
      await once(cleanup,'exit');
    }else{
      worker.kill();
    }
    await stopped;
  }
  await db.close();
}
