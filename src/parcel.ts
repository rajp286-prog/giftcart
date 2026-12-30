// All coordinates refer to the supplied 1536 x 1024 artwork.
export function animateParcel(canvas: HTMLCanvasElement, replay: {current: () => void}, playing:boolean) {
  const ctx = canvas.getContext("2d")!;
  const image = new Image();

  let frame = 0, start = 0, previous = 0;
  const mobile = window.matchMedia("(max-width:760px)");
  let inView = true;
  const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(entries => {inView = entries[0]?.isIntersecting ?? true;}, {rootMargin:"80px"}) : null;
  observer?.observe(canvas);
  image.onload = () => {
    // Cache individual cutouts so only compositing is needed during flight.
    function sprite(x:number,y:number,w:number,h:number,d:string,key=false) {
      const layer = document.createElement("canvas");
      layer.width=w; layer.height=h;
      const c=layer.getContext("2d")!;
      c.translate(-x,-y);
      c.clip(new Path2D(d),"evenodd");
      c.drawImage(image,0,0);
      if(key || x===0 && y===537) {
        const pixels=c.getImageData(0,0,w,h), a=pixels.data;
        for(let i=0;i<a.length;i+=4) {
          const r=a[i],g=a[i+1],b=a[i+2];
          if(y===537 ? r<g+52 || r<b+35 : b>r+28 && b>g+24 || (r>232 && g>205 && b<150) ||
             (x===670 && r>g*1.45 && b<110)) a[i+3]=0;
        }
        c.putImageData(pixels,0,0);
      }
      return {layer,x,y,w,h};
    }
    const lid=sprite(965,0,325,270,"M970 88L997 38L1042 46Q1012 25 1048 -2L1100 -2Q1124 15 1137 55Q1152 0 1191 13L1225 25Q1248 34 1229 71Q1300 72 1278 143Q1285 170 1262 177L1270 208L1245 265L1044 200Z");
    // The perfume overlaps the lid in the print. Rebuild the underside
    // so it is also complete while the bottle is still inside the box.
    const underside=lid.layer.getContext("2d")!;
    underside.save();
    underside.resetTransform();
    underside.globalCompositeOperation="source-atop";
    const shade=underside.createLinearGradient(173,174,161,251);
    shade.addColorStop(0,"#211b40"); shade.addColorStop(1,"#453970");
    underside.fillStyle=shade;
    underside.fill(new Path2D("M123 128L253 168L278 265L107 223Z"));
    underside.fillStyle="#483e72";
    underside.fill(new Path2D("M123 128L253 168L265 213L108 163Z"));
    underside.restore();
    const camera=sprite(856,90,148,160,"M864 151Q855 123 881 115L949 97Q968 92 973 119L999 202Q1003 216 982 222L903 245Q882 250 877 222Z");
    const plant=sprite(670,147,241,255,"M674 150H754L778 165L820 173L853 197L859 207L894 248L902 325L890 320L858 319L853 343L785 346L765 400H711L696 268L674 226Z",true);
    const perfume=sprite(1090,163,120,145,"M1148 167L1205 186L1200 206L1184 202L1178 219L1204 230L1177 302L1095 275L1122 201L1150 207L1158 193L1143 185Z");
    const phones=sprite(1250,149,187,185,"M1256 290Q1244 252 1279 212Q1325 147 1381 151Q1468 163 1402 268Q1401 323 1353 329Q1335 331 1315 313Q1293 323 1270 308Z M1298 227Q1325 201 1321 198Q1369 161 1409 187Q1412 218 1392 238Q1352 219 1328 263Q1314 224 1298 227Z");
    const bear=sprite(924,230,252,210,"M925 254L1068 230L1091 237L1080 306L1153 303L1153 350L1125 360L1170 391L1154 433L948 432L928 377L972 342L927 298Z",true);
    const chocolate=sprite(786,313,138,132,"M787 381L805 353L868 316L911 369L898 389L901 408L866 405L853 440L819 387L793 392Z");
    const photos=sprite(1145,280,142,215,"M1209 284L1283 311L1213 490L1147 466Z");
    const box=sprite(820,330,393,285,"M824 521L866 405L901 414L898 373L941 401L955 403L970 419L1014 378L1053 390L1068 413L1104 413L1148 431L1169 410L1147 466L1206 487L1165 577L1044 612Z");
    const lower=sprite(0,537,930,193,"M0 632H318L530 650L670 610L720 570L919 537V575L732 606L673 700L430 726L0 730Z");
    const floor=sprite(0,588,1536,166,"M421 715L580 687L650 655L718 596L747 591L970 590L1044 613L1126 589H1495L1536 615V754H421Z");
    const right=sprite(1220,315,316,300,"M1262 376C1357 339 1399 292 1485 337Q1574 356 1510 481Q1459 580 1536 565V614Q1439 530 1476 413Q1487 310 1430 352Q1329 420 1243 425Z");
    let currentLift=0;
    function draw(s:ReturnType<typeof sprite>,dx=0,dy=0,angle=0,scale=1) {
      ctx.save();
      ctx.translate(s.x+s.w/2+dx,s.y+s.h/2+dy);
      ctx.rotate(angle);ctx.scale(scale,scale);
      if(s===lid) {
        const closed=1-currentLift;
        ctx.transform(1,closed*.093,0,1-.54*closed,0,0);
      }
      ctx.drawImage(s.layer,-s.w/2,-s.h/2);
      ctx.restore();
    }
    const clamp=(n:number)=>Math.min(1,Math.max(0,n));
    const ease=(n:number)=>1-(1-clamp(n))**3;
    function render(now:number) {
      cancelAnimationFrame(frame);
      if(playing) frame=requestAnimationFrame(render);
      if(playing && mobile.matches && (!inView || document.hidden)) return;
      if(now-previous<(mobile.matches?40:25) && playing) return;
      previous=now;
      // Open once, then let every gift float continuously until replay.
      const time=!playing?10:(now-start)/1000;
      const t=!playing?0:(now-start)/1000;
      const wave=(phase:number)=>!playing?0:Math.sin(t*1.75+phase);
      const lift=clamp((time-.55)/1.45);
      const open=lift*lift*(3-2*lift);
      ctx.clearRect(0,0,1536,754);
      const bg=ctx.createRadialGradient(1500,10,10,1400,18,765);
      bg.addColorStop(0,"#a19aff");bg.addColorStop(.58,"#5a4cce");bg.addColorStop(1,"#2d228a");
      ctx.fillStyle=bg;
      ctx.fill(new Path2D("M890 0H1536V750L643 675C866 518 577 395 757 153Q792 90 890 0"));
      const floorFade=ctx.createLinearGradient(0,504,0,589);
      floorFade.addColorStop(0,"#4031ad00");
      floorFade.addColorStop(1,"#4031ad");
      ctx.fillStyle=floorFade;
      ctx.fillRect(734,504,802,85);
      draw(floor);
      // Keep the lower collection artwork out of the moving scene.
      ctx.fillStyle="#fff8f0";
      ctx.fill(new Path2D("M410 714Q570 748 737 726Q810 718 924 727Q1130 745 1324 723L1536 751V754H410Z"));
      const stageEdge=ctx.createLinearGradient(1270,713,1520,734);
      stageEdge.addColorStop(0,"#9995ff");stageEdge.addColorStop(1,"#8d86ff");
      ctx.fillStyle=stageEdge;
      ctx.fill(new Path2D("M1320 712H1478L1509 746L1320 723Z"));
      // Continue the gold plinth behind the box when it rises.
      ctx.fillStyle="#ffe06d";
      ctx.fill(new Path2D("M968 590L1044 615L1129 589Z"));
      ctx.fillStyle="#57302c70";ctx.filter="blur(5px)";
      ctx.beginPath();ctx.ellipse(1045,616,112+wave(1)*6,10+wave(1)*2,0,0,Math.PI*2);ctx.fill();ctx.filter="none";
      // Satin loops behind the flying objects.
      const ribbon=ctx.createLinearGradient(621,0,1536,0);
      ["#920012","#ff3545","#ab0010","#fc4859","#9c0012","#ff3c46","#86000c"].forEach((v,i)=>ribbon.addColorStop(i/6,v));
      ctx.fillStyle=ribbon;
      const a=wave(0)*12;
      ctx.globalAlpha=clamp((time-1.2)*2.4);
      ctx.fill(new Path2D(`M738 273C520 ${246+a} 655 ${46+a} 810 ${88+a}C949 127 886 319 991 344C847 317 953 221 832 ${159+a}C692 ${39+a} 552 ${229+a} 738 264Z M1220 182C1355 218 1233 ${11+a} 1536 ${100+a}V${147+a}C1265 ${-4+a} 1346 232 1220 193Z`));
      ctx.globalAlpha=1;
      const sway=wave(1)*11;
      ctx.fill(new Path2D(`M1090 447L1267 ${374+sway}L1248 ${425+sway}L1070 472Z`));
      draw(right,0,sway);
      // A travelling wave along the foreground ribbon, anchored at the parcel.
      ctx.fillStyle=ribbon;
      ctx.fill(new Path2D("M714 592Q802 550 915 545L948 558Q834 575 714 595Z"));
      const strip = mobile.matches?5:2;
      for(let i=0;i<735;i+=strip) {
        const dy=wave(-i/106)*9*(1-i/742);
        ctx.drawImage(lower.layer,i,0,strip,193,i,537+dy,strip,193);
      }
      const bob=wave(1)*22-15;
      currentLift=open;
      const liftLid=()=>draw(lid,-94*(1-open),285*(1-open)+wave(2)*9+2,wave(0)*.014,1.23-.23*open);
      if(open>.86) liftLid();
      [chocolate,plant,camera,phones,perfume,bear,photos].forEach((s,i)=>{
        const progress=ease((time-1.02-i*.072)/1.58);
        if(!progress)return;
        const x=1025-s.x-s.w/2,y=435-s.y-s.h/2;
        draw(s,x*(1-progress),y*(1-progress)+wave(i*1.21)*(i===5?9:13)+bob*.3,wave(i)*.018,progress);
      });
      draw(box,0,bob*open);
      if(open<=.86) liftLid();
    }
    replay.current=()=>{start=performance.now();previous=0;render(start)};
    replay.current();

  };
  image.src="/images/giftcart-graded.png";
  return ()=>{image.onload=null;observer?.disconnect();cancelAnimationFrame(frame);replay.current=()=>{}};
}
