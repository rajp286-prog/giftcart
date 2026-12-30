

import { MovingGift } from "./MovingGift";
import { ShoppingBag, UserRound } from "lucide-react";
import {useState, type CSSProperties} from "react";

import "./approved-home.css";

const occasions = [
  ["Birthday", "occasion=birthday", "18 450 163 184"],
  ["Just because", "collection=just-because", "185 450 166 184"],
  ["Anniversary", "occasion=anniversary", "354 450 164 184"],
  ["Thank you", "occasion=thank-you", "519 450 175 190"],
];
const collections = [
  ["For the sentimental", "/shop?personalisable=true&collection=sentimental", "0 716 495 308", "polygon(0 6%,41% 6%,76% 1%,80% 18%,100% 21%,100% 53%,97% 60%,99% 73%,91% 100%,0 100%)"],
  ["For the impossible to shop for", "/gift-finder?q=Suggest+something+for+someone+who+has+everything", "487 737 536 287", "polygon(13% 0,100% 0,100% 100%,0 100%,0 69%,3% 58%,0 35%)"],
  ["For the little joys", "/shop?maxPrice=1500&collection=little-joys", "1019 710 517 314", "polygon(0 10%,52% 7%,80% 0,100% 4%,100% 100%,7% 100%,0 78%)"],
];

function Artwork({ crop }: {crop: string}) {
  return <svg viewBox={crop} aria-hidden="true"><image href="/images/giftcart-graded.png" width="1536" height="1024" /></svg>;
}

export default function ApprovedHome({count,onCart,onAccount,onShop,onFinder}:{count:number;onCart:()=>void;onAccount:()=>void;onShop:(category:string,query:string,maxPrice?:number)=>void;onFinder:(query:string)=>void}) {
  const [q,setQ]=useState("");
  return (
    <div className="giftcart">
      <header>
        <a href="/" aria-label="Giftcart home"><img src="/images/giftcart-logo.png" alt="Giftcart" /></a>
        <nav>
          <a href="/shop" onClick={e=>{e.preventDefault();onShop("All","")}}>Discover</a>
          <a href="/shop?personalisable=true" onClick={e=>{e.preventDefault();onShop("Personalised","")}}>Make it personal</a>
          <a href="/gift-finder" onClick={e=>{e.preventDefault();onFinder("")}}>AI Gift Finder</a>
        </nav>
        <button type="button" aria-label="Open cart" onClick={onCart}>
          <ShoppingBag strokeWidth={1.9}/>{!!count && <b>{count}</b>}
        </button>
        <a aria-label="Account" href="/auth" onClick={e=>{e.preventDefault();onAccount()}}><UserRound strokeWidth={2}/></a>
      </header>
      <section className="intro">
        <h1>
          <svg viewBox="0 0 653 220" role="img" aria-label="Good gifts. Great feelings.">
            <text x="0" y="91" fontSize="109" textLength="527" lengthAdjust="spacingAndGlyphs">Good gifts.</text>
            <text x="0" y="191" fontSize="103" textLength="643" lengthAdjust="spacingAndGlyphs">Great feelings.</text>
          </svg>
        </h1>
        <form action="/gift-finder" onSubmit={e=>{e.preventDefault();onFinder(q)}}>
          <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 9Q16 21 28 23Q16 25 14 37Q12 25 0 23Q12 21 14 9M30 0Q31 8 39 9Q31 10 30 18Q29 10 21 9Q29 8 30 0"/></svg>
          <input name="q" aria-label="Who are you surprising?" placeholder="Who are you surprising?" autoComplete="off" enterKeyHint="search" value={q} onChange={e=>setQ(e.target.value)}/>
          <button>Find their gift</button>
        </form>
        <nav aria-label="Shop by occasion">
          {occasions.map(([label,query],index) =>
            <a key={label} aria-label={label} href={"/shop?"+query} onClick={e=>{e.preventDefault();onShop("All",label==="Just because"?"friend":label.toLowerCase())}}><img src={"/images/giftcart-"+["birthday","just-because","anniversary","thank-you"][index]+".png"} alt="" /></a>)}
        </nav>
      </section>
      <MovingGift/>
      <nav className="collections" aria-label="Gift collections">
        {collections.map(([label,url,crop,clipPath]) =>
          <a key={label} href={url} aria-label={label} style={{"--crop":clipPath} as CSSProperties} onClick={e=>{e.preventDefault();if(label==="For the impossible to shop for")onFinder("someone who has everything");else onShop(label==="For the sentimental"?"Personalised":"All","",label==="For the little joys"?150000:undefined)}}><Artwork crop={crop}/></a>)}
      </nav>
    </div>
  );
}
