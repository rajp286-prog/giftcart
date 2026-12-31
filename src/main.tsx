import {useState,useEffect,useMemo,useRef,useId,FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {Gift,Search,Heart,ShoppingBag,User,ArrowUpRight,ArrowRight,Plus,Minus,X,Sparkles,Package,Truck,ShieldCheck,Menu,ChevronDown,MapPin,Settings,CheckCircle} from 'lucide-react';
import {catalog,Product} from './catalog';
import './style.css';
import {Drawer} from './Drawer';
import ApprovedHome from './ApprovedHome';
import {GiftBanner} from './MovingGift';
type Line={id:string;qty:number;text:string};
type Config={backend:boolean;emailAuth:boolean;checkout:boolean;mode:string};
type Order={id:string;status:string;amount:number;shipping:number;expires_at:string;created_at:string;items:{name:string;quantity:number;price:number}[]};
const orderLabel=(status:string)=>({
 reserved:'Reserved',
 staging_confirmed:'Confirmed for staging',
 cancelled:'Cancelled',
 expired:'Expired',
}[status]||status);
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n/100);
const getSaved=()=>{try{const a=JSON.parse(localStorage.getItem('gc-cart')||'[]');return Array.isArray(a)?a.filter(x=>typeof x.id==='string'&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=20&&typeof x.text==='string').slice(0,20):[]}catch{return []}};
async function api(path:string,opts:RequestInit={}):Promise<any>{let r=await fetch('/api'+path,{...opts,headers:{'Content-Type':'application/json',...opts.headers},credentials:'same-origin'});if(!r.ok){const j=await r.json().catch(()=>({})) as any;throw Error(j.error||'Service unavailable')}return r.json()}
function Art({type,color='',label=''}:{type:string;color?:string;label?:string}){
 const id=useId();return <svg role="img" aria-label={label||type+' product illustration'} viewBox="0 0 320 240" className="product-art">
 <defs><linearGradient id={id+'w'} x2="1" y2="1"><stop stopColor="#fdf5df"/><stop offset="1" stopColor="#c9a97a"/></linearGradient><linearGradient id={id+'g'} x2="1" y2="1"><stop stopColor="#79947a"/><stop offset="1" stopColor="#244a3c"/></linearGradient><linearGradient id={id+'p'} x2=".8" y2="1"><stop stopColor="#ffdfcc"/><stop offset="1" stopColor="#bf735b"/></linearGradient><filter id={id+'s'}><feGaussianBlur stdDeviation="8"/></filter></defs>
 <ellipse cx="160" cy="211" rx="103" ry="15" fill="#393125" opacity=".18" filter={'url(#'+id+'s)'}/>
 {type==='mug'&&<g transform="rotate(-8 160 128)"><path d="M216 85c70-13 72 82 4 83" fill="none" stroke="#b78e69" strokeWidth="27"/><path d="M216 85c65-13 67 76 4 77" fill="none" stroke="#f9e8c9" strokeWidth="15"/><rect x="90" y="63" width="136" height="133" rx="29" fill={'url(#'+id+'w)'}/><ellipse cx="158" cy="64" rx="68" ry="18" fill="#fff5dc"/><ellipse cx="158" cy="64" rx="56" ry="10" fill="#76594d"/><text x="158" y="136" fill="#25463b" fontFamily="Georgia" fontSize="22" textAnchor="middle" fontStyle="italic">you.</text><path d="M110 86v63" stroke="#fff" strokeWidth="6" opacity=".35" strokeLinecap="round"/></g>}
 {type==='candle'&&<g><rect x="97" y="75" width="127" height="123" rx="16" fill="#68462b"/><rect x="104" y="81" width="113" height="111" rx="13" fill="#ba8b60"/><ellipse cx="160" cy="77" rx="63" ry="19" fill="#e0bd84"/><ellipse cx="160" cy="77" rx="51" ry="12" fill="#ffedcc"/><path d="M160 71q-13-22 3-35 17 23-3 35" fill="#ffb35b"/><rect x="119" y="112" width="83" height="61" rx="2" fill="#f9ecd6"/><text x="160" y="136" textAnchor="middle" fontFamily="Georgia" fontSize="13" fill="#32433b">SLOW</text><text x="160" y="151" textAnchor="middle" fontFamily="Georgia" fontSize="13" fill="#32433b">SUNDAY</text></g>}
 {type==='box'&&<g transform="rotate(-8 160 130)"><path d="M55 115l105-54 105 54-105 57z" fill="#e7aa86"/><path d="M55 115v69l105 36v-48z" fill="#965d46"/><path d="M160 172v48l105-36v-69z" fill="#be795c"/><path d="M55 115l105 55 105-55-105-54z" fill={'url(#'+id+'p)'}/><path d="M108 88l105 55v61M212 88l-105 55v56" fill="none" stroke="#f8e1b5" strokeWidth="14"/><path d="M160 116c-57-31-48-53-20-32l20 32c55-35 50-55 23-33z" fill="#f3e3b8" stroke="#fff2da" strokeWidth="3"/></g>}
 {type==='frame'&&<g transform="rotate(7 160 125)"><rect x="90" y="29" width="143" height="184" rx="3" fill="#6f573c"/><rect x="97" y="36" width="129" height="170" fill={'url(#'+id+'w)'}/><rect x="109" y="49" width="105" height="144" fill="#fff7e6"/><rect x="121" y="61" width="81" height="98" fill="#e0ab92"/><circle cx="177" cy="88" r="19" fill="#f6d19c"/><path d="M121 142l25-37 25 29 31-41v66h-81z" fill="#709178"/><text x="162" y="179" textAnchor="middle" fontFamily="Georgia" fontSize="10" fill="#3d5c49">our little world</text></g>}
 {type==='journal'&&<g transform="rotate(-12 160 135)"><rect x="84" y="46" width="155" height="163" rx="8" fill="#5d6048"/><rect x="90" y="49" width="147" height="157" rx="5" fill="#f1e7c8"/><rect x="78" y="40" width="151" height="161" rx="9" fill={'url(#'+id+'g)'}/><path d="M91 42v155" stroke="#b3c6a7" strokeWidth="3"/><path d="M208 41v160" stroke="#e0c99c" strokeWidth="8"/><text x="154" y="104" textAnchor="middle" fontFamily="Georgia" fontSize="18" fill="#f3e0b7">The Next</text><text x="154" y="125" textAnchor="middle" fontFamily="Georgia" fontSize="18" fill="#f3e0b7">Chapter</text><path d="M133 146h41" stroke="#d4bb83"/></g>}
 {type==='plant'&&<g><path d="M117 135l11 63q32 22 65 0l12-63z" fill={'url(#'+id+'p)'}/><ellipse cx="161" cy="135" rx="45" ry="12" fill="#504b2f"/><path d="M160 137V49M160 92l-42-41M160 115l48-48M160 83l32-59" stroke="#427358" strokeWidth="6" fill="none"/><path d="M160 93C93 94 81 51 108 46c23-9 46 18 52 47M164 115c17-49 64-66 77-43 8 26-40 52-77 43M160 69c-18-42 5-69 26-48 19 18-6 47-26 48M158 130c-41 1-65-35-45-46 22-12 40 22 45 46" fill={'url(#'+id+'g)'}/></g>}
 </svg>
}
function ProductImage({type,label=''}:{type:string;label?:string}){
 return <Art type={type} label={label}/>;
}
function App(){
 const [products,setProducts]=useState<Product[]>(catalog),[config,setConfig]=useState<Config>({backend:false,emailAuth:false,checkout:false,mode:'staging'}),[user,setUser]=useState<{email?:string,name?:string,id:string}|null>(null),[admin,setAdmin]=useState(false);
 const [query,setQuery]=useState(''),[cat,setCat]=useState('All'),[cart,setCart]=useState<Line[]>(getSaved),[favorites,setFavorites]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('gc-favs')||'[]')}catch{return []}}),[panel,setPanel]=useState<'cart'|'finder'|'account'|'saved'|'admin'|null>(null),[detail,setDetail]=useState<Product|null>(null),[text,setText]=useState(''),[msg,setMsg]=useState(''),[results,setResults]=useState<Product[]>([]),[finding,setFinding]=useState(false),[orders,setOrders]=useState<Order[]>([]),[checkout,setCheckout]=useState(false),[pin,setPin]=useState(''),[delivery,setDelivery]=useState(''),[busy,setBusy]=useState(false),[currentOrder,setCurrentOrder]=useState<Order|null>(null);
 const [showShop,setShowShop]=useState(location.pathname==='/shop'),[maxGiftPrice,setMaxGiftPrice]=useState<number|undefined>(undefined);
 const [f,setF]=useState({occasion:'Birthday',recipient:'Friend',budget:1500,interests:''});
 const [authEmail,setAuthEmail]=useState(''),[authPassword,setAuthPassword]=useState(''),[authError,setAuthError]=useState(''),[authBusy,setAuthBusy]=useState(false);
 const [catalogState,setCatalogState]=useState<'loading'|'ready'|'error'>('loading');
 const [orderState,setOrderState]=useState<'loading'|'ready'|'error'>('ready');
 async function authSubmit(event:FormEvent){
  event.preventDefault();
  setAuthBusy(true);
  setAuthError('');
  try{
   await api('/auth/login',{method:'POST',body:JSON.stringify({email:authEmail,password:authPassword})});
   const session=await api('/me');
   if(!session.user)throw Error('Sign-in could not be completed.');
   setUser(session.user);
   setAdmin(session.admin);
   setAuthPassword('');
   setCurrentOrder(null);
   checkoutKey.current=null;
   await loadOrders();
  }catch(error){
   setAuthError(error instanceof Error ? error.message : 'Sign-in unavailable.');
  }finally{
   setAuthBusy(false);
  }
 }
 const cartSync=useRef<{version:number;last:string;loaded:boolean;busy:boolean}|null>(null);
 const [cartRevision,setCartRevision]=useState(0);
 const checkoutKey=useRef<{payload:string;id:string}|null>(null);
 const count=cart.reduce((n,l)=>n+l.qty,0);const subtotal=cart.reduce((n,l)=>n+(products.find(p=>p.id===l.id)?.price||0)*l.qty,0);
 const shipping=subtotal>=149900||!subtotal?0:7900;
 function notify(s:string){setMsg(s);setTimeout(()=>setMsg(m=>m===s?'':m),3000)}
 async function reload(){
  setCatalogState('loading');
  try{
   const response=await api('/products');
   setProducts(response.products);
   setCatalogState('ready');
  }catch{
   setCatalogState('error');
  }
 }
 async function loadOrders(){
  setOrderState('loading');
  try{
   const response=await api('/orders');
   setOrders(response.orders);
   setOrderState('ready');
  }catch{
   setOrderState('error');
  }
 }
 useEffect(()=>{
  void api('/config').then(setConfig).catch(()=>{}).finally(()=>{
   void reload();
   void api('/me').then(session=>{setUser(session.user);setAdmin(session.admin)}).catch(()=>{});
  });
 },[]);
 useEffect(()=>{
  if(!user&&!config.backend)localStorage.setItem('gc-cart',JSON.stringify(cart));
 },[cart,user,config.backend]);

 useEffect(()=>{
  if(!config.backend)return;
  const controller=new AbortController();
  const sync={version:0,last:'',loaded:false,busy:false};
  cartSync.current=sync;
  api('/cart',{signal:controller.signal}).then(response=>{
   if(controller.signal.aborted)return;
   sync.version=response.version;
   sync.last=JSON.stringify(response.items);
   sync.loaded=true;
   setCart(response.version===0&&!user?getSaved():response.items);
   setCartRevision(revision=>revision+1);
  }).catch(()=>{
   if(!controller.signal.aborted)notify('Saved cart unavailable.');
  });
  return ()=>{
   controller.abort();
   if(cartSync.current===sync)cartSync.current=null;
  };
 },[config.backend,user?.id]);

 useEffect(()=>{
  const sync=cartSync.current;
  const payload=JSON.stringify(cart);
  if(!sync?.loaded||sync.busy||payload===sync.last)return;
  const timer=setTimeout(async()=>{
   if(cartSync.current!==sync)return;
   sync.busy=true;
   try{
    const response=await api('/cart',{method:'PUT',body:JSON.stringify({version:sync.version,items:cart})});
    sync.version=response.version;
    sync.last=JSON.stringify(response.items);
    if(cartSync.current===sync){sync.busy=false;setCartRevision(revision=>revision+1);}
   }catch(error){
    if(cartSync.current!==sync)return;
    try{
     if(error instanceof Error&&error.message.includes('conflict')){
      const response=await api('/cart');
      if(cartSync.current!==sync)return;
      sync.version=response.version;
      sync.last=JSON.stringify(response.items);
      setCart(response.items);
      notify('Cart updated in another tab. Showing the saved version.');
     }else{
      notify('Cart could not be saved. Change an item to retry.');
     }
    }catch{
     notify('Saved cart unavailable.');
    }
   }finally{
    sync.busy=false;
   }
  },250);
  return()=>clearTimeout(timer);
 },[cart,cartRevision,user?.id,config.backend]);
 useEffect(()=>{localStorage.setItem('gc-favs',JSON.stringify(favorites))},[favorites]);
 const filtered=useMemo(()=>products.filter(p=>(!maxGiftPrice||p.price<=maxGiftPrice)&&(cat==='All'||p.category===cat)&&(!query||[p.name,p.description,p.category,...p.tags].join(' ').toLowerCase().includes(query.toLowerCase()))),[products,cat,query,maxGiftPrice]);
 const cats=['All','Personalised','Hampers','Self-care','Stationery','Home'];
 function add(product:Product,personal=''){
  const existing=cart.find(line=>line.id===product.id&&line.text===personal);
  const total=cart.filter(line=>line.id===product.id).reduce((sum,line)=>sum+line.qty,0);
  if(total>=Math.min(product.available,20)||(!existing&&cart.length>=20)){
   notify('Availability or bag limit reached.');
   return;
  }
  setCart(existing?cart.map(line=>line===existing?{...line,qty:line.qty+1}:line):[...cart,{id:product.id,qty:1,text:personal}]);
  setDetail(null);
  notify('Added to your gift bag.');
 }
 const choose=(p:Product)=>{setDetail(p);setText('');setDelivery('');setPin('')};
 function fav(id:string){setFavorites(old=>old.includes(id)?old.filter(i=>i!==id):[...old,id])}
 async function finder(e:FormEvent){e.preventDefault();setFinding(true);try{const a=await api('/ai/gift-finder',{method:'POST',body:JSON.stringify(f)});setResults(a.products)}catch{let keywords=[f.occasion,f.recipient,f.interests].map(x=>x.toLowerCase());setResults(products.filter(p=>p.price<=f.budget*100&&p.available>0).sort((a,b)=>keywords.filter(k=>b.tags.includes(k)).length-keywords.filter(k=>a.tags.includes(k)).length).slice(0,3))}finally{setFinding(false)}}
 function openPanel(p:typeof panel){setPanel(p);setCheckout(false);if(p==='account')void loadOrders()}
 async function prepare(event:FormEvent){
  event.preventDefault();
  if(!config.checkout||busy)return;
  setBusy(true);
  try{
   const payload=JSON.stringify(cart);
   if(checkoutKey.current?.payload!==payload)checkoutKey.current={payload,id:crypto.randomUUID()};
   const order=await api('/checkout',{method:'POST',body:JSON.stringify({request_id:checkoutKey.current!.id,items:cart})});
   setCurrentOrder(order);
   setCheckout(false);
   setCart([]);
   checkoutKey.current=null;
   void reload();
  }catch(error){
   notify(error instanceof Error ? error.message : 'Reservation failed.');
   void reload();
  }finally{
   setBusy(false);
  }
 }
 async function changeOrder(order:Order,action:'cancel'|'confirm-staging'){
  setBusy(true);
  try{
   const updated=await api('/orders/'+order.id+'/'+action,{method:'POST'});
   setCurrentOrder(updated);
   await Promise.all([reload(),loadOrders()]);
  }catch(error){
   notify(error instanceof Error ? error.message : 'Order could not be updated.');
   void loadOrders();
  }finally{
   setBusy(false);
  }
 }
 const card=(p:Product)=>(
  <article className="product" key={p.id}>
   <div className={'art-bg '+p.art}>
    <span className="tag">{p.personalized?'Personalised':p.category}</span>
    <button className={'fav '+(favorites.includes(p.id)?'selected':'')} aria-label={'Save '+p.name}
     aria-pressed={favorites.includes(p.id)} onClick={()=>fav(p.id)}>
     <Heart size={19} fill={favorites.includes(p.id)?'currentColor':'none'}/>
    </button>
    <button type="button" className="product-preview" aria-label={'View '+p.name} onClick={()=>choose(p)}>
     <ProductImage type={p.art} label={p.name}/>
    </button>
   </div>
   <div className="product-info">
    <div><h3>{p.name}</h3><p>{p.description}</p></div>
    <strong>{money(p.price)}</strong>
   </div>
   <button className="add" disabled={p.available<1} onClick={()=>p.personalized?choose(p):add(p)}>
    {p.available<1?'Out of stock':p.personalized?'Personalise':'Add to bag'}
    {p.available>0&&<Plus size={16}/>}
   </button>
  </article>
 );
 function goShop(category:string,term:string,maxPrice?:number){setCat(category);setQuery(term);setMaxGiftPrice(maxPrice);setShowShop(true);history.pushState({},'','/shop');window.scrollTo(0,0);}
 function goFinder(term:string){if(term)setF(f=>({...f,interests:term}));openPanel('finder');}
 useEffect(()=>{const handler=()=>{setShowShop(location.pathname==='/shop');setPanel(null);};window.addEventListener('popstate',handler);return()=>window.removeEventListener('popstate',handler)},[]);
 useEffect(()=>{if(location.pathname==='/auth')openPanel('account');if(location.pathname==='/gift-finder')openPanel('finder');},[]);
 return <><a className="skip-link" href="#main-content">Skip to content</a>{!showShop?<ApprovedHome count={count} onCart={()=>openPanel('cart')} onAccount={()=>openPanel('account')} onShop={goShop} onFinder={goFinder}/>:<><header className="store-head"><a href="/" className="logo" onClick={e=>{e.preventDefault();setShowShop(false);history.pushState({},'','/');window.scrollTo(0,0)}}><Gift size={24}/> GiftCart</a><nav><button onClick={()=>goShop('All','')}>Discover</button><button onClick={()=>goShop('Personalised','')}>Make it personal</button><button onClick={()=>goFinder('')}>Gift Finder</button></nav><div className="nav-icons"><button aria-label="Saved gifts" onClick={()=>openPanel('saved')}><Heart size={21}/></button><button aria-label="Account" onClick={()=>openPanel('account')}><User size={21}/></button><button aria-label={"Gift bag, "+count+" items"} className="bag" onClick={()=>openPanel('cart')}><ShoppingBag size={21}/><b>{count}</b></button></div></header><GiftBanner title="Discover gifts" subtitle="Find thoughtful gifts for every occasion."/><main id="main-content"> <div className="benefits"><div><Gift/> <span><strong>Personal by design</strong><small>Make a gift truly theirs</small></span></div><div><Truck/> <span><strong>Plan the moment</strong><small>Check estimated delivery</small></span></div><div><ShieldCheck/> <span><strong>Thoughtful checkout</strong><small>Staging checkout available when enabled</small></span></div></div>
 <section className="section" id="occasions"><div className="section-heading"><div><span className="eyebrow">EVERY MOMENT COUNTS</span><h2>What are we celebrating?</h2></div><span>Find the perfect little something.</span></div><div className="occasion-grid">{[['🎂','Birthday','birthday'],['♡','Anniversary','anniversary'],['✴','Thank you','thank you'],['⌂','New home','housewarming'],['✦','Just because','friend']].map(([i,n,q])=><button key={n} onClick={()=>{setQuery(q);setCat('All');document.getElementById('shop')?.scrollIntoView({behavior:'smooth'})}}><span>{i}</span>{n}<ArrowUpRight size={16}/></button>)}</div></section>
 <section className="section products-section" id="shop"><div className="section-heading"><div><span className="eyebrow">THE GOOD STUFF</span><h2>Gifts with a little magic.</h2></div><span>{filtered.length} thoughtful finds</span></div><div className="toolbar"><div className="tabs">{cats.map(x=><button aria-pressed={cat===x} className={cat===x?'active':''} key={x} onClick={()=>{setCat(x);setQuery('');setMaxGiftPrice(undefined)}}>{x}</button>)}</div><label className="search"><Search size={18}/><input aria-label="Search gifts" placeholder="Search for something special…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear search"><X size={16}/></button>}</label></div>{catalogState==="loading"&&<p role="status">Checking availability…</p>}{catalogState==="error"&&<p role="status">Live availability is temporarily unavailable. <button type="button" onClick={reload}>Retry</button></p>}<div className="product-grid">{filtered.map(card)}</div>{!filtered.length&&<div className="empty">No gifts matched. Try another occasion or search term.<button onClick={()=>{setCat('All');setQuery('');setMaxGiftPrice(undefined)}}>Show all gifts</button></div>}</section>
 <section className="finder-banner"><span className="eyebrow">A SMALL SPARK OF INSPIRATION</span><h2>Not sure what to give?</h2><p>Tell us a little about them. We’ll narrow it down to gifts that suit the moment and your budget.</p><button className="primary" onClick={()=>openPanel('finder')}>Try the gift finder <Sparkles size={19}/></button></section></main></>}
 <footer><div><a className="logo" href="/"><Gift size={24}/>GiftCart</a><p>Thoughtful gifts, made personal.</p></div><div><a href="/shop" onClick={e=>{e.preventDefault();goShop("All","")}}>Shop gifts</a><button onClick={()=>openPanel('finder')}>Gift finder</button><button onClick={()=>openPanel('account')}>Account & orders</button></div><small>Staging catalogue. Orders are for testing and will not be shipped.</small></footer>
 {msg&&!detail&&!panel&&<div className="toast" role="status"><CheckCircle size={19}/>{msg}</div>}
 {detail&&<Drawer label={detail.name} onDismiss={()=>setDetail(null)}>{msg&&<p role="status" className="notice">{msg}</p>}<div className="drawer-header"><h2>{detail.name}</h2><button aria-label="Close" onClick={()=>setDetail(null)}><X/></button></div><div className={'art-bg '+detail.art}><ProductImage type={detail.art} label={detail.name}/></div><p>{detail.available>0?("Usually ready to dispatch in "+detail.lead_days+" business days (illustrative)."):"Out of stock"}</p><p>{detail.description}</p><h3>{money(detail.price)}</h3>{detail.personalized&&<label>Make it personal<input maxLength={100} placeholder="Name or short message" value={text} onChange={e=>setText(e.target.value)}/>{text&&<div className="personal-preview">Preview: <em>{text}</em></div>}</label>}<label>Check delivery estimate<div className="inline"><input value={pin} onChange={e=>setPin(e.target.value)} maxLength={6} placeholder="6-digit PIN"/><button className="secondary" onClick={async()=>{try{const x=await api('/delivery/quote',{method:'POST',body:JSON.stringify({pin})});setDelivery(x.estimate+' (estimate only)')}catch{setDelivery('Enter a valid six-digit PIN.')}}}>Check</button></div></label>{delivery&&<p className="muted">{delivery}</p>}<button className="primary full" disabled={detail.available<1} onClick={()=>add(detail,text.trim())}>Add to gift bag <ShoppingBag size={18}/></button></Drawer>}
 {panel&&<Drawer label={panel==="cart"?"Gift bag":panel} onDismiss={()=>setPanel(null)}>{msg&&!detail&&<p role="status" className="notice">{msg}</p>}<div className="drawer-header"><h2>{panel==='cart'?'Your gift bag':panel==='finder'?'Find their gift':panel==='saved'?'Saved gifts':panel==='admin'?'Inventory':'Your account'}</h2><button aria-label="Close" onClick={()=>setPanel(null)}><X/></button></div>
 {panel==='cart'&&<>
  {!cart.length&&!currentOrder&&<div className="empty"><ShoppingBag size={42}/><p>Your bag is empty.</p><button className="primary" onClick={()=>setPanel(null)}>Continue browsing</button></div>}
  {cart.map((item,index)=>{
   const product=products.find(p=>p.id===item.id);
   const total=cart.filter(line=>line.id===item.id).reduce((sum,line)=>sum+line.qty,0);
   return (
    <div className="cart-line" key={item.id+':'+item.text}>
     <div><b>{product?.name||'Unavailable gift'}</b><small>{item.text||product?.category}</small></div>
     <div className="qty">
      <button aria-label={'Decrease '+(product?.name||'quantity')} disabled={busy} onClick={()=>setCart(items=>items.map((line,i)=>i===index?{...line,qty:line.qty-1}:line).filter(line=>line.qty>0))}><Minus size={14}/></button>
      {item.qty}
      <button aria-label={'Increase '+(product?.name||'quantity')} disabled={busy||!product||total>=Math.min(20,product.available)} onClick={()=>setCart(items=>items.map((line,i)=>i===index?{...line,qty:line.qty+1}:line))}><Plus size={14}/></button>
     </div>
     {product&&<strong>{money(product.price*item.qty)}</strong>}
     {!product&&<button onClick={()=>setCart(items=>items.filter((_,i)=>i!==index))}>Remove</button>}
    </div>
   );
  })}
  {cart.length>0&&<>
   <div className="totals">
    <div>Subtotal <strong>{money(subtotal)}</strong></div>
    <div>Estimated shipping <strong>{shipping?money(shipping):'Free'}</strong></div>
    <div className="total">Estimated total <strong>{money(subtotal+shipping)}</strong></div>
   </div>
   {!config.checkout?<p className="notice">Staging checkout is unavailable. No payments are collected.</p>:
    checkout?<form onSubmit={prepare}>
     <p className="notice">This reserves sample inventory for 15 minutes. No payment or delivery details are collected.</p>
     <button className="primary full" disabled={busy||catalogState!=='ready'}>{busy?'Reserving…':'Reserve test order'}</button>
    </form>:<button className="primary full" onClick={()=>setCheckout(true)}>Review staging checkout <ArrowRight/></button>}
  </>}
  {currentOrder&&<section className="notice" aria-label="Latest staging order">
   <b>Staging order {currentOrder.id.slice(0,8)} · {money(currentOrder.amount)}</b>
   <p>Status: {orderLabel(currentOrder.status)}</p>
   {currentOrder.status==='reserved'&&<button className="primary full" disabled={busy} onClick={()=>changeOrder(currentOrder,'confirm-staging')}>Confirm test order</button>}
   <button className="secondary full" onClick={()=>api('/orders/'+currentOrder.id).then(setCurrentOrder).catch(error=>notify(error.message))}>Refresh status</button>
  </section>}
 </>}
 {panel==='finder'&&<><p>Tell us about the person you’re shopping for.</p><form onSubmit={finder} className="form"><label>Occasion<select value={f.occasion} onChange={e=>setF({...f,occasion:e.target.value})}>{['Birthday','Anniversary','Thank you','Graduation','Housewarming','Just because'].map(x=><option key={x}>{x}</option>)}</select></label><label>Recipient<select value={f.recipient} onChange={e=>setF({...f,recipient:e.target.value})}>{['Friend','Couple','Parents','Office','Partner'].map(x=><option key={x}>{x}</option>)}</select></label><label>Budget (₹)<input type="number" min="100" max="100000" value={f.budget} onChange={e=>setF({...f,budget:Number(e.target.value)})}/></label><label>Interests<input value={f.interests} onChange={e=>setF({...f,interests:e.target.value})} placeholder="e.g. coffee, plants, stationery"/></label><button className="primary full">{finding?'Finding gifts…':'Find my gifts'} <Sparkles size={17}/></button></form><div className="mini-products">{results.map(p=><div key={p.id}><div className={'thumb '+p.art}><ProductImage type={p.art} label={p.name}/></div><b>{p.name}</b><strong>{money(p.price)}</strong><button onClick={()=>choose(p)} className="secondary">View</button></div>)}</div>{results.length>0&&<p className="muted">Matches from your budget and catalogue preferences.</p>}</>}
 {panel==='saved'&&<div className="mini-products">{products.filter(p=>favorites.includes(p.id)).map(p=><div key={p.id}><div className={'thumb '+p.art}><ProductImage type={p.art} label={p.name}/></div><b>{p.name}</b><button className="secondary" onClick={()=>choose(p)}>View</button></div>)}{!favorites.length&&<p>Tap the heart on any gift to save it.</p>}</div>}
 {panel==='account'&&<>
  {user?<><p>Signed in as <b>{user.name||user.email}</b></p><button className="secondary" onClick={()=>api('/auth/logout',{method:'POST'}).then(()=>{setUser(null);setAdmin(false);setOrders([]);setCurrentOrder(null);checkoutKey.current=null;void loadOrders()}).catch(error=>notify(error.message))}>Sign out</button></>:
   config.emailAuth?<form onSubmit={authSubmit} className="form">
    <p>Sign in with a staging account.</p>
    <label>Email address<input type="email" autoComplete="username" required maxLength={254} value={authEmail} onChange={event=>setAuthEmail(event.target.value)}/></label>
    <label>Password<input type="password" autoComplete="current-password" required minLength={8} maxLength={128} value={authPassword} onChange={event=>setAuthPassword(event.target.value)}/></label>
    {authError&&<p role="alert">{authError}</p>}
    <button className="primary full" disabled={authBusy}>{authBusy?'Signing in…':'Sign in'}</button>
   </form>:<p className="notice">Account sign-in is disabled in this environment. Guest orders are tied to this browser.</p>}
  <h3>Staging orders</h3>
  {orderState==='loading'?<p role="status">Loading orders…</p>:
   orderState==='error'?<p role="status">Orders are unavailable. <button onClick={loadOrders}>Retry</button></p>:
   orders.length?orders.map(order=><div key={order.id} className="order">
    <b>{order.id.slice(0,8)} · {orderLabel(order.status)}</b><span>{money(order.amount)}</span>
    <p>{order.items.map(item=>item.name+' × '+item.quantity).join(', ')}</p>
    {order.status==='reserved'&&<div className="order-actions">
     <button className="secondary" disabled={busy} onClick={()=>changeOrder(order,'cancel')}>Cancel reservation</button>
     {config.checkout&&<button className="secondary" disabled={busy} onClick={()=>changeOrder(order,'confirm-staging')}>Confirm test order</button>}
    </div>}
   </div>):<p>No orders found.</p>}
  {admin&&<button className="secondary" onClick={()=>openPanel('admin')}><Settings size={17}/> Manage inventory</button>}
 </>}
 {panel==='admin'&&<>{products.map(p=><div className="order inventory-line" key={p.id}><div className="inventory-product"><div className="thumb"><ProductImage type={p.art} label={p.name}/></div><b>{p.name}</b></div><span>{p.available} available</span><button onClick={()=>api('/admin/inventory/adjust',{method:'POST',body:JSON.stringify({id:p.id,delta:1})}).then(reload).catch(e=>notify(e.message))}>+ stock</button></div>)}</>}
 </Drawer>}
 </>}
createRoot(document.getElementById('root')!).render(<App/>);
