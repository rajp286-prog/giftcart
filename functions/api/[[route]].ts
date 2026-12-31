import {Hono} from 'hono';
import {handle} from 'hono/cloudflare-pages';
import {bodyLimit} from 'hono/body-limit';
import {getCookie,setCookie,deleteCookie} from 'hono/cookie';
import {z} from 'zod';
import {catalog,Product} from '../../src/catalog';
export type Env={
 SUPABASE_URL?:string;
 SUPABASE_PUBLISHABLE_KEY?:string;
 SUPABASE_SERVICE_ROLE_KEY?:string;
 APP_MODE?:string;
 STAGING_CHECKOUT?:string;
 STAGING_ACCOUNT_LOGIN?:string;
};
type Vars={owner:string;uid?:string;email?:string;name?:string;authValid:boolean};
const app=new Hono<{Bindings:Env;Variables:Vars}>().basePath('/api');
const enc=new TextEncoder();
const hex=(b:ArrayBuffer)=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('');
const sha=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const b64url=(a:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const rand=()=>b64url(crypto.getRandomValues(new Uint8Array(32)).buffer);
const ready=(e:Env)=>!!(e.SUPABASE_URL&&e.SUPABASE_PUBLISHABLE_KEY&&e.SUPABASE_SERVICE_ROLE_KEY);
const stagingCheckout=(env:Env)=>ready(env)&&env.APP_MODE==='staging'&&env.STAGING_CHECKOUT==='true';
const stagingAccounts=(env:Env)=>ready(env)&&env.APP_MODE==='staging'&&env.STAGING_ACCOUNT_LOGIN==='true';
const rpc=async(e:Env,name:string,args:Record<string,unknown>={})=>{
 if(!ready(e))throw new Error('BACKEND_NOT_CONFIGURED');
 const r=await fetch(e.SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:e.SUPABASE_SERVICE_ROLE_KEY!,...(e.SUPABASE_SERVICE_ROLE_KEY!.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+e.SUPABASE_SERVICE_ROLE_KEY}),'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok){const j=await r.json().catch(()=>({})) as any;throw new Error(typeof j.message==='string'?j.message:'DATABASE_UNAVAILABLE')}return r.status===204?null:await r.json();
};
const authFetch=(e:Env,path:string,init:RequestInit={})=>fetch(e.SUPABASE_URL+'/auth/v1'+path,{...init,headers:{apikey:e.SUPABASE_PUBLISHABLE_KEY!,'Content-Type':'application/json',...init.headers},signal:AbortSignal.timeout(8000)});
const cookies={httpOnly:true,secure:true,sameSite:'Lax' as const,path:'/'};
const line=z.object({id:z.string().uuid(),qty:z.number().int().min(1).max(20),text:z.string().trim().max(100).default('')}).strict();
const lines=z.array(line).max(20);
const secure=(c:any)=>new URL(c.req.url).protocol==='https:';
const setSession=(c:any,s:any)=>{if(!s.access_token||!s.refresh_token)throw Error('AUTH_FAILED');setCookie(c,'gc_at',s.access_token,{...cookies,secure:secure(c),maxAge:3600});setCookie(c,'gc_rt',s.refresh_token,{...cookies,secure:secure(c),maxAge:30*86400});};
app.use('*',bodyLimit({maxSize:65536,onError:c=>c.json({error:'Request too large'},413)}));
app.use('*',async(c,next)=>{
 c.header('Cache-Control','no-store');c.header('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD','OPTIONS'].includes(c.req.method)){
  const origin=c.req.header('Origin');if(origin!==new URL(c.req.url).origin)return c.json({error:'Invalid request origin'},403);
 }
 let guest=getCookie(c,'gc_guest');if(!guest||!/^[A-Za-z0-9_-]{43}$/.test(guest)){guest=rand();setCookie(c,'gc_guest',guest,{...cookies,secure:secure(c),maxAge:30*86400});}
 c.set('owner','g:'+await sha(guest));c.set('authValid',false);
 const at=getCookie(c,'gc_at');
 if(at&&stagingAccounts(c.env)){
  try{const r=await authFetch(c.env,'/user',{headers:{Authorization:'Bearer '+at}});if(r.ok){const u=await r.json() as any;if(typeof u.id==='string'&&u.id){c.set('uid',u.id);c.set('email',u.email);c.set('name',typeof u.user_metadata?.full_name==='string'?u.user_metadata.full_name:undefined);c.set('owner','u:'+u.id);c.set('authValid',true);}}else if(!['/api/me','/api/auth/logout','/api/auth/refresh','/api/auth/google','/api/auth/callback'].includes(c.req.path)&&(/^\/api\/(orders|checkout|payments|cart|admin)(\/|$)/.test(c.req.path)))return c.json({error:'Session expired, please sign in again'},401)}catch{return c.json({error:'Authentication temporarily unavailable'},503)}
 }
 await next();
});
app.onError((e,c)=>{const safe=['CART_CONFLICT','IDEMPOTENCY_CONFLICT','INSUFFICIENT_STOCK','INVALID_CART','INVALID_QUANTITY','INVALID_ITEM','UNAVAILABLE_PRODUCT','ORDER_NOT_FOUND','ORDER_NOT_PAYABLE','ORDER_NOT_CANCELLABLE','INVALID_ADJUSTMENT','FORBIDDEN'];if(e instanceof z.ZodError)return c.json({error:'Please review the supplied values'},400);if(safe.includes(e.message))return c.json({error:e.message.toLowerCase().replaceAll('_',' ')},e.message==='FORBIDDEN'?403:e.message==='ORDER_NOT_FOUND'?404:409);return c.json({error:'Service temporarily unavailable. Please try again.'},503)});
async function body(c:any){try{return await c.req.json()}catch{throw new z.ZodError([])}}
async function rate(c:any,key:string,limit:number){if(!ready(c.env))return false;const ip=c.req.header('CF-Connecting-IP')||'local';return !!await rpc(c.env,'gc_rate',{p_bucket:key+':'+await sha(ip),p_limit:limit})}
app.get('/config',c=>c.json({backend:ready(c.env),google:false,emailAuth:stagingAccounts(c.env),checkout:stagingCheckout(c.env),mode:c.env.APP_MODE||'staging'}));
app.get('/products',async c=>{let p:Product[]=ready(c.env)?await rpc(c.env,'gc_catalog') as Product[]:catalog;const q=(c.req.query('q')||'').slice(0,100).toLowerCase();const cat=c.req.query('category');if(q)p=p.filter(x=>(x.name+' '+x.description+' '+x.category+' '+x.tags.join(' ')).toLowerCase().includes(q));if(cat&&cat!=='All')p=p.filter(x=>x.category===cat);return c.json({products:p,demo:!ready(c.env)})});
app.get('/me',async c=>c.json({user:c.get('authValid')?{id:c.get('uid'),email:c.get('email'),name:c.get('name')}:null,admin:c.get('authValid')&&ready(c.env)?await rpc(c.env,'gc_admin',{p_user:c.get('uid')}):false}));
const emailSchema=z.string().trim().email().max(254).transform(v=>v.toLowerCase());
const passwordSchema=z.string().min(8).max(128);
async function authLimit(c:any,key:string,email:string,limit:number){
 if(!await rate(c,key,limit))return false;
 return !!await rpc(c.env,'gc_rate',{p_bucket:key+':email:'+await sha(email),p_limit:limit});
}
async function acceptSession(c:any,s:any){
 if(typeof s.user?.id!=='string'||!s.user.email_confirmed_at||typeof s.access_token!=='string'||typeof s.refresh_token!=='string')return c.json({error:'Verify your email before signing in.'},401);
 const guest=getCookie(c,'gc_guest');
 if(guest&&/^[A-Za-z0-9_-]{43}$/.test(guest))await rpc(c.env,'gc_merge_cart',{p_guest:'g:'+await sha(guest),p_user:'u:'+s.user.id}).catch(()=>null);
 setSession(c,s);return c.json({ok:true});
}
app.get('/auth/google',c=>c.json({error:'Google sign-in is not offered'},404));
app.get('/auth/callback',c=>c.redirect('/?login=failed'));
app.post('/auth/login',async c=>{
 if(!stagingAccounts(c.env))return c.json({error:'Staging sign-in is disabled'},503);
 const x=z.object({email:emailSchema,password:passwordSchema}).strict().parse(await body(c));
 if(!await authLimit(c,'login',x.email,5))return c.json({error:'Too many attempts. Please wait and try again.'},429);
 const r=await authFetch(c.env,'/token?grant_type=password',{method:'POST',body:JSON.stringify(x)});
 if(!r.ok)return c.json({error:'Check your email, password and email verification.'},401);
 return acceptSession(c,await r.json());
});
app.post('/auth/refresh',async c=>{const rt=getCookie(c,'gc_rt');if(!rt||!stagingAccounts(c.env))return c.json({error:'Sign in required'},401);const r=await authFetch(c.env,'/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:rt})});if(!r.ok)return c.json({error:'Sign in required'},401);setSession(c,await r.json());return c.json({ok:true})});
app.post('/auth/logout',async c=>{const at=getCookie(c,'gc_at');if(at&&stagingAccounts(c.env))await authFetch(c.env,'/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+at}}).catch(()=>null);deleteCookie(c,'gc_at',{path:'/'});deleteCookie(c,'gc_rt',{path:'/'});return c.json({ok:true})});
app.get('/cart',async c=>c.json(ready(c.env)?await rpc(c.env,'gc_cart',{p_owner:c.get('owner')}):{version:0,items:[],demo:true}));
app.put('/cart',async c=>{if(!ready(c.env))return c.json({error:'Persistent cart not configured'},503);const x=z.object({version:z.number().int().nonnegative(),items:lines}).strict().parse(await body(c));return c.json(await rpc(c.env,'gc_cart',{p_owner:c.get('owner'),p_items:x.items,p_version:x.version}))});
app.post('/delivery/quote',async c=>{const {pin}=z.object({pin:z.string().regex(/^[1-9][0-9]{5}$/)}).parse(await body(c));return c.json({pin,estimate:'3–7 business days',verified:false,notice:'Illustrative estimate only; courier serviceability is not connected.'})});
app.post('/ai/gift-finder',async c=>{const q=z.object({occasion:z.string().max(70),recipient:z.string().max(70),budget:z.number().int().min(100).max(100000),interests:z.string().max(150).default('')}).parse(await body(c));let p:Product[]=ready(c.env)?await rpc(c.env,'gc_catalog') as Product[]:catalog;const words=(q.occasion+' '+q.recipient+' '+q.interests).toLowerCase().split(/\W+/).filter(x=>x.length>2);const matched=p.filter(x=>x.available>0&&x.price<=q.budget*100).map(x=>({p:x,score:words.filter(w=>(x.name+' '+x.tags.join(' ')+' '+x.description).toLowerCase().includes(w)).length})).sort((a,b)=>b.score-a.score||a.p.price-b.p.price).slice(0,3).map(x=>x.p);return c.json({products:matched,method:'catalogue-matching',note:ready(c.env)?'Recommendations are based on occasion, budget and available catalogue products.':'Recommendations are based on occasion, budget and available demo catalogue products.'})});
app.post('/checkout',async c=>{
 if(!stagingCheckout(c.env))return c.json({error:'Staging checkout is disabled'},503);
 if(!await rate(c,'checkout',10))return c.json({error:'Too many checkout attempts. Try again later.'},429);
 const input=z.object({request_id:z.string().uuid(),items:lines.min(1)}).strict().parse(await body(c));
 return c.json(await rpc(c.env,'gc_prepare',{
  p_owner:c.get('owner'),
  p_request:input.request_id,
  p_hash:await sha(JSON.stringify(input.items)),
  p_items:input.items,
 }));
});
app.post('/orders/:id/confirm-staging',async c=>{
 if(!stagingCheckout(c.env))return c.json({error:'Staging checkout is disabled'},503);
 if(!await rate(c,'staging-confirm',10))return c.json({error:'Too many confirmation attempts'},429);
 const id=z.string().uuid().parse(c.req.param('id'));
 return c.json(await rpc(c.env,'gc_confirm_staging',{p_owner:c.get('owner'),p_id:id}));
});
app.get('/orders',async c=>c.json({orders:ready(c.env)?await rpc(c.env,'gc_orders',{p_owner:c.get('owner')}):[]}));
app.get('/orders/:id',async c=>{const id=z.string().uuid().parse(c.req.param('id'));const r=ready(c.env)?await rpc(c.env,'gc_orders',{p_owner:c.get('owner'),p_id:id}) as any[]:[];return r.length?c.json(r[0]):c.json({error:'Order not found'},404)});
app.post('/orders/:id/cancel',async c=>{if(!ready(c.env))return c.json({error:'Backend unavailable'},503);const id=z.string().uuid().parse(c.req.param('id'));return c.json(await rpc(c.env,'gc_cancel_pending',{p_owner:c.get('owner'),p_id:id}))});
app.post('/admin/inventory/adjust',async c=>{if(!c.get('uid')||!ready(c.env))return c.json({error:'Sign in required'},401);const x=z.object({id:z.string().uuid(),delta:z.number().int().min(-1000).max(1000)}).parse(await body(c));return c.json(await rpc(c.env,'gc_admin_stock',{p_user:c.get('uid'),p_id:x.id,p_delta:x.delta}))});
app.notFound(c=>c.json({error:'Route not found'},404));
export const onRequest=handle(app);
export {app};
