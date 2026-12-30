"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { animateParcel } from "./parcel";

export function MovingGift() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const replay = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState<boolean | null>(null);
  useEffect(() => {
    const saved = sessionStorage.getItem("giftcart-motion");
    setPlaying(saved ? saved !== "paused" : !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (playing === null) return;
    return animateParcel(canvas.current!, replay, playing);
  }, [playing]);
  const changeMotion = (enabled: boolean) => {
    sessionStorage.setItem("giftcart-motion", enabled ? "playing" : "paused");
    setPlaying(enabled);
  };
  return <div className="gift-motion">
    <canvas ref={canvas} width="1536" height="754" aria-hidden="true" data-motion={playing ? "on" : "off"}/>
    <button className="replay" type="button" aria-label="Replay gift box opening" title="Open the gift again" onClick={() => playing ? replay.current() : changeMotion(true)}/>
    <button type="button" className="motion-toggle" aria-label={playing ? "Pause animations" : "Play animations"} onClick={() => changeMotion(!playing)}>
      {playing ? <Pause size={15} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}
    </button>
  </div>;
}

export function GiftBanner({title, subtitle}: {title:string; subtitle:string}) {
  const key = title.toLowerCase();
  const tone = key.includes("anniversary") || key.includes("sentimental") ? "rose" : key.includes("thank") || key.includes("little joys") ? "peach" : key.includes("finder") || key.includes("personal") ? "lilac" : key.includes("welcome") || key.includes("just because") ? "mint" : "gold";
  return <section className="gift-banner" data-tone={tone}>
    <div><h1>{title}</h1><p>{subtitle}</p></div>
    <MovingGift/>
  </section>;
}
