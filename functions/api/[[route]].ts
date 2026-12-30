import {Hono} from 'hono';
import {handle} from 'hono/cloudflare-pages';
import {getCookie,setCookie,deleteCookie} from 'hono/cookie';
import {z} from 'zod';
import {catalog,Product} from '../../src/catalog';
type Env={SUPABASE_URL?:string;SUPABASE_PUBLISHABLE_KEY?:string;SUPABASE_SERVICE_ROLE_KEY?:string;GOOGLE_CONFIGURED?:string;EMAIL_AUTH_CONFIGURED?:string;ALLOW_CHECKOUT?:string;APP_MODE?:string;RAZORPAY_KEY_ID?:string;RAZORPAY_KEY_SECRET?:string;RAZORPAY_WEBHOOK_SECRET?:string;AI?:Ai};
type Vars={owner:string;uid?:string;email?:string;name?:string;authValid:boolean};
const app=new Hono<{Bindings:Env;Variables:Vars}>().basePath('/api');
const enc=new TextEncoder();
const hex=(b:ArrayBuffer)=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('');
const sha=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const b64url=(a:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const rand=()=>b64url(crypto.getRandomValues(new Uint8Array(32)).buffer);
const eq=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const ready=(e:Env)=>!!(e.SUPABASE_URL&&e.SUPABASE_PUBLISHABLE_KEY&&e.SUPABASE_SERVICE_ROLE_KEY);
const paymentReady=(e:Env)=>ready(e)&&e.ALLOW_CHECKOUT==='true'&&e.RAZORPAY_KEY_ID?.startsWith('rzp_test_')&&!!e.RAZORPAY_KEY_SECRET&&!!e.RAZORPAY_WEBHOOK_SECRET;
const rpc=async(e:Env,name:string,args:Record<string,unknown>={})=>{
 if(!ready(e))throw new Error('BACKEND_NOT_CONFIGURED');
 const r=await fetch(e.SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:e.SUPABASE_SERVICE_ROLE_KEY!,...(e.SUPABASE_SERVICE_ROLE_KEY!.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+e.SUPABASE_SERVICE_ROLE_KEY}),'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok){const j=await r.json().catch(()=>({})) as any;throw new Error(typeof j.message==='string'?j.message:'DATABASE_UNAVAILABLE')}return r.status===204?null:await r.json();
};
const authFetch=(e:Env,path:string,init:RequestInit={})=>fetch(e.SUPABASE_URL+'/auth/v1'+path,{...init,headers:{apikey:e.SUPABASE_PUBLISHABLE_KEY!,'Content-Type':'application/json',...init.headers},signal:AbortSignal.timeout(8000)});
const cookies={httpOnly:true,secure:true,sameSite:'Lax' as const,path:'/'};
const line=z.object({id:z.string().uuid(),qty:z.number().int().min(1).max(20),text:z.string().trim().max(100).default('')}).strict();
const lines=z.array(line).max(20);
const details=z.object({name:z.string().trim().min(2).max(80),email:z.string().email().max(150),phone:z.string().regex(/^\+?[0-9]{10,13}$/),address:z.string().trim().min(10).max(300),city:z.string().trim().min(2).max(80),pin:z.string().regex(/^[1-9][0-9]{5}$/),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict();
const secure=(c:any)=>new URL(c.req.url).protocol==='https:';
const setSession=(c:any,s:any)=>{if(!s.access_token||!s.refresh_token)throw Error('AUTH_FAILED');setCookie(c,'gc_at',s.access_token,{...cookies,secure:secure(c),maxAge:3600});setCookie(c,'gc_rt',s.refresh_token,{...cookies,secure:secure(c),maxAge:30*86400});};
app.use('*',async(c,next)=>{
 c.header('Cache-Control','no-store');c.header('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD','OPTIONS'].includes(c.req.method)&&!c.req.path.endsWith('/webhooks/razorpay')){
  const origin=c.req.header('Origin');if(origin!==new URL(c.req.url).origin)return c.json({error:'Invalid request origin'},403);
  const len=Number(c.req.header('Content-Length')||0);if(len>65536)return c.json({error:'Request too large'},413);
 }
 if(c.req.path.endsWith('/webhooks/razorpay'))return await next();
 let guest=getCookie(c,'gc_guest');if(!guest||!/^[A-Za-z0-9_-]{43}$/.test(guest)){guest=rand();setCookie(c,'gc_guest',guest,{...cookies,secure:secure(c),maxAge:30*86400});}
 c.set('owner','g:'+await sha(guest));c.set('authValid',false);
 const at=getCookie(c,'gc_at');
 if(at&&ready(c.env)){
  try{const r=await authFetch(c.env,'/user',{headers:{Authorization:'Bearer '+at}});if(r.ok){const u=await r.json() as any;if(typeof u.id==='string'&&u.id){c.set('uid',u.id);c.set('email',u.email);c.set('name',typeof u.user_metadata?.full_name==='string'?u.user_metadata.full_name:undefined);c.set('owner','u:'+u.id);c.set('authValid',true);}}else if(!['/api/me','/api/auth/logout','/api/auth/refresh','/api/auth/google','/api/auth/callback'].includes(c.req.path)&&(/^\/api\/(orders|checkout|payments|cart|admin)(\/|$)/.test(c.req.path)))return c.json({error:'Session expired, please sign in again'},401)}catch{return c.json({error:'Authentication temporarily unavailable'},503)}
 }
 await next();
});
app.onError((e,c)=>{const safe=['CART_CONFLICT','IDEMPOTENCY_CONFLICT','INSUFFICIENT_STOCK','INVALID_CART','INVALID_QUANTITY','INVALID_ITEM','UNAVAILABLE_PRODUCT','ORDER_NOT_FOUND','ORDER_NOT_PAYABLE','ORDER_NOT_CANCELLABLE','INVALID_ADJUSTMENT','FORBIDDEN'];if(e instanceof z.ZodError)return c.json({error:'Please review the supplied values'},400);if(safe.includes(e.message))return c.json({error:e.message.toLowerCase().replaceAll('_',' ')},e.message==='FORBIDDEN'?403:409);return c.json({error:'Service temporarily unavailable. Please try again.'},503)});
async function body(c:any){const bytes=await c.req.text();if(bytes.length>65536)throw Error('INVALID_CART');try{return JSON.parse(bytes)}catch{throw new z.ZodError([])}}
async function rate(c:any,key:string,limit:number){if(!ready(c.env))return false;const ip=c.req.header('CF-Connecting-IP')||'local';return !!await rpc(c.env,'gc_rate',{p_bucket:key+':'+await sha(ip),p_limit:limit})}
app.get('/config',c=>c.json({backend:ready(c.env),google:false,emailAuth:ready(c.env)&&c.env.EMAIL_AUTH_CONFIGURED==='true',checkout:Boolean(paymentReady(c.env)),mode:c.env.APP_MODE||'staging',testPayments:true}));
app.get('/products',async c=>{let p:Product[]=ready(c.env)?await rpc(c.env,'gc_catalog') as Product[]:catalog;const q=(c.req.query('q')||'').slice(0,100).toLowerCase();const cat=c.req.query('category');if(q)p=p.filter(x=>(x.name+' '+x.description+' '+x.category+' '+x.tags.join(' ')).toLowerCase().includes(q));if(cat&&cat!=='All')p=p.filter(x=>x.category===cat);return c.json({products:p,demo:!ready(c.env)})});
app.get('/me',async c=>c.json({user:c.get('authValid')?{id:c.get('uid'),email:c.get('email'),name:c.get('name')}:null,admin:c.get('authValid')&&ready(c.env)?await rpc(c.env,'gc_admin',{p_user:c.get('uid')}):false}));
const emailSchema=z.string().trim().email().max(254).transform(v=>v.toLowerCase());
const passwordSchema=z.string().min(8).max(128);
const signupSchema=z.object({name:z.string().trim().min(2).max(80),email:emailSchema,password:passwordSchema}).strict();
const emailEnabled=(c:any)=>ready(c.env)&&c.env.EMAIL_AUTH_CONFIGURED==='true';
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
app.post('/auth/signup',async c=>{
 if(!emailEnabled(c))return c.json({error:'Email registration is not enabled yet.'},503);
 const x=signupSchema.parse(await body(c));
 if(!await authLimit(c,'signup',x.email,3))return c.json({error:'Please wait before requesting another code.'},429);
 const r=await authFetch(c.env,'/signup',{method:'POST',body:JSON.stringify({email:x.email,password:x.password,data:{full_name:x.name}})});
 if(r.status===429)return c.json({error:'Please wait before requesting another code.'},429);
 if(!r.ok){const j=await r.json().catch(()=>({})) as any;if(!['user_already_exists','email_exists'].includes(j.error_code||j.code))return c.json({error:'Registration could not be completed. Please check your details and try again.'},400);}
 // Never establish a session directly after signup. OTP verification is mandatory.
 return c.json({ok:true,message:'If this address is eligible, a verification code will be sent.'});
});
app.post('/auth/verify',async c=>{
 if(!emailEnabled(c))return c.json({error:'Email verification is not enabled yet.'},503);
 const x=z.object({email:emailSchema,code:z.string().regex(/^\d{6}$/)}).strict().parse(await body(c));
 if(!await authLimit(c,'verify',x.email,5))return c.json({error:'Too many attempts. Please wait and try again.'},429);
 const r=await authFetch(c.env,'/verify',{method:'POST',body:JSON.stringify({email:x.email,token:x.code,type:'email'})});
 if(!r.ok)return c.json({error:'Invalid or expired verification code.'},400);
 return acceptSession(c,await r.json());
});
app.post('/auth/resend',async c=>{
 if(!emailEnabled(c))return c.json({error:'Email verification is not enabled yet.'},503);
 const x=z.object({email:emailSchema}).strict().parse(await body(c));
 if(!await authLimit(c,'resend',x.email,2))return c.json({error:'Please wait before requesting another code.'},429);
 const r=await authFetch(c.env,'/resend',{method:'POST',body:JSON.stringify({email:x.email,type:'signup'})});
 if(r.status===429)return c.json({error:'Please wait before requesting another code.'},429);
 if(!r.ok&&r.status>=500)return c.json({error:'Email service unavailable. Please try later.'},503);
 return c.json({ok:true,message:'If this address is eligible, a new code will be sent.'});
});
app.post('/auth/login',async c=>{
 if(!emailEnabled(c))return c.json({error:'Email sign-in is not enabled yet.'},503);
 const x=z.object({email:emailSchema,password:passwordSchema}).strict().parse(await body(c));
 if(!await authLimit(c,'login',x.email,5))return c.json({error:'Too many attempts. Please wait and try again.'},429);
 const r=await authFetch(c.env,'/token?grant_type=password',{method:'POST',body:JSON.stringify(x)});
 if(!r.ok)return c.json({error:'Check your email, password and email verification.'},401);
 return acceptSession(c,await r.json());
});
app.post('/auth/refresh',async c=>{const rt=getCookie(c,'gc_rt');if(!rt||!ready(c.env))return c.json({error:'Sign in required'},401);const r=await authFetch(c.env,'/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:rt})});if(!r.ok)return c.json({error:'Sign in required'},401);setSession(c,await r.json());return c.json({ok:true})});
app.post('/auth/logout',async c=>{const at=getCookie(c,'gc_at');if(at&&ready(c.env))await authFetch(c.env,'/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+at}}).catch(()=>null);deleteCookie(c,'gc_at',{path:'/'});deleteCookie(c,'gc_rt',{path:'/'});return c.json({ok:true})});
app.get('/cart',async c=>c.json(ready(c.env)?await rpc(c.env,'gc_cart',{p_owner:c.get('owner')}):{version:0,items:[],demo:true}));
app.put('/cart',async c=>{if(!ready(c.env))return c.json({error:'Persistent cart not configured'},503);const x=z.object({version:z.number().int().nonnegative(),items:lines}).strict().parse(await body(c));return c.json(await rpc(c.env,'gc_cart',{p_owner:c.get('owner'),p_items:x.items,p_version:x.version}))});
app.post('/delivery/quote',async c=>{const {pin}=z.object({pin:z.string().regex(/^[1-9][0-9]{5}$/)}).parse(await body(c));return c.json({pin,estimate:'3–7 business days',verified:false,notice:'Illustrative estimate only; courier serviceability is not connected.'})});
app.post('/ai/gift-finder',async c=>{const q=z.object({occasion:z.string().max(70),recipient:z.string().max(70),budget:z.number().int().min(100).max(100000),interests:z.string().max(150).default('')}).parse(await body(c));let p:Product[]=ready(c.env)?await rpc(c.env,'gc_catalog') as Product[]:catalog;const words=(q.occasion+' '+q.recipient+' '+q.interests).toLowerCase().split(/\W+/).filter(x=>x.length>2);const matched=p.filter(x=>x.available>0&&x.price<=q.budget*100).map(x=>({p:x,score:words.filter(w=>(x.name+' '+x.tags.join(' ')+' '+x.description).toLowerCase().includes(w)).length})).sort((a,b)=>b.score-a.score||a.p.price-b.p.price).slice(0,3).map(x=>x.p);return c.json({products:matched,method:'catalogue-matching',note:ready(c.env)?'Recommendations are based on occasion, budget and available catalogue products.':'Recommendations are based on occasion, budget and available demo catalogue products.'})});
app.post('/checkout',async c=>{
 if(!paymentReady(c.env))return c.json({error:'Checkout is disabled until test payments and database are configured'},503);
 if(!await rate(c,'checkout',5))return c.json({error:'Too many checkout attempts. Try again later.'},429);
 const x=z.object({request_id:z.string().uuid(),items:lines.min(1),details}).strict().parse(await body(c));
 if(x.details.date&&new Date(x.details.date+'T00:00:00Z').getTime()<Date.now()-86400000)return c.json({error:'Choose a future delivery date'},400);
 return c.json(await rpc(c.env,'gc_prepare',{p_owner:c.get('owner'),p_request:x.request_id,p_hash:await sha(JSON.stringify({items:x.items,details:x.details})),p_items:x.items,p_details:x.details}));
});
app.post('/payments/initiate',async c=>{
 if(!paymentReady(c.env))return c.json({error:'Test payments unavailable'},503);if(!await rate(c,'payment',5))return c.json({error:'Too many requests'},429);
 const {id}=z.object({id:z.string().uuid()}).parse(await body(c));const p=await rpc(c.env,'gc_payment_claim',{p_owner:c.get('owner'),p_id:id}) as any;
 if(!p.create)return p.gateway_order?c.json({key:c.env.RAZORPAY_KEY_ID,order_id:p.gateway_order,amount:p.amount,currency:'INR'}):c.json({error:'Payment attempt requires reconciliation. Do not retry blindly.'},409);
 try{const r=await fetch('https://api.razorpay.com/v1/orders',{method:'POST',headers:{Authorization:'Basic '+btoa(c.env.RAZORPAY_KEY_ID+':'+c.env.RAZORPAY_KEY_SECRET),'content-type':'application/json'},body:JSON.stringify({amount:p.amount,currency:'INR',receipt:id}),signal:AbortSignal.timeout(9000)});const o=await r.json() as any;if(!r.ok||typeof o.id!=='string')throw Error('PAYMENT_UNKNOWN');await rpc(c.env,'gc_payment_attach',{p_id:id,p_gateway:o.id,p_state:'created'});return c.json({key:c.env.RAZORPAY_KEY_ID,order_id:o.id,amount:p.amount,currency:'INR'})}catch{await rpc(c.env,'gc_payment_attach',{p_id:id,p_gateway:null,p_state:'unknown'}).catch(()=>null);return c.json({error:'Payment creation uncertain. Contact support before retrying.'},503)}
});
app.post('/webhooks/razorpay',async c=>{
 if(!ready(c.env)||!c.env.RAZORPAY_WEBHOOK_SECRET)return c.json({error:'Unavailable'},503);
 const raw=await c.req.text();if(raw.length>65536)return c.json({error:'Too large'},413);const signature=c.req.header('X-Razorpay-Signature')||'';
 const key=await crypto.subtle.importKey('raw',enc.encode(c.env.RAZORPAY_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);const expected=hex(await crypto.subtle.sign('HMAC',key,enc.encode(raw)));if(!eq(expected,signature))return c.json({error:'Invalid signature'},401);
 const x=JSON.parse(raw);if(x.event!=='payment.captured')return c.json({ok:true});
 const e=x.payload?.payment?.entity;if(!e||e.status!=='captured'||!e.order_id||!e.id||!Number.isInteger(e.amount))return c.json({error:'Invalid event'},400);
 const event=c.req.header('X-Razorpay-Event-Id')||await sha(raw);await rpc(c.env,'gc_capture',{p_event:event,p_gateway:e.order_id,p_payment:e.id,p_amount:e.amount,p_currency:e.currency});return c.json({ok:true})
});
app.get('/orders',async c=>c.json({orders:ready(c.env)?await rpc(c.env,'gc_orders',{p_owner:c.get('owner')}):[]}));
app.get('/orders/:id',async c=>{const id=z.string().uuid().parse(c.req.param('id'));const r=ready(c.env)?await rpc(c.env,'gc_orders',{p_owner:c.get('owner'),p_id:id}) as any[]:[];return r.length?c.json(r[0]):c.json({error:'Order not found'},404)});
app.post('/orders/:id/cancel',async c=>{if(!ready(c.env))return c.json({error:'Backend unavailable'},503);const id=z.string().uuid().parse(c.req.param('id'));return c.json(await rpc(c.env,'gc_cancel_pending',{p_owner:c.get('owner'),p_id:id}))});
app.post('/admin/inventory/adjust',async c=>{if(!c.get('uid')||!ready(c.env))return c.json({error:'Sign in required'},401);const x=z.object({id:z.string().uuid(),delta:z.number().int().min(-1000).max(1000)}).parse(await body(c));return c.json(await rpc(c.env,'gc_admin_stock',{p_user:c.get('uid'),p_id:x.id,p_delta:x.delta}))});
app.notFound(c=>c.json({error:'Route not found'},404));
export const onRequest=handle(app);
export {app};
