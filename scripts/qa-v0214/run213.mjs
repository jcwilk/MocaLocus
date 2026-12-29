import { open } from './lib213.mjs';
const mode=process.argv[2]||'desktop';
const h=await open(mode,'');
const {G,sleep,page}=h;
import { OUT as OUT_BASE } from './lib213.mjs';
const OUT=OUT_BASE+(process.env.RUN?process.env.RUN+'-':'');
const R={mode, keys:{}, shots:[]};
await page.screenshot({path:OUT+mode+'-splash.png'});
await h.start();
// controls check
const p0=(await G()).hero;
await h.holdDir(['left']); await sleep(500); await h.releaseAll(); await sleep(100);
const p1=(await G()).hero;
await h.holdDir(['up']); await sleep(400); await h.releaseAll(); await sleep(100);
const p2=(await G()).hero;
R.move={dx:+(p1.x-p0.x).toFixed(1), dyUp:+(p2.y-p1.y).toFixed(1), f:p2.f};
if(mode==='desktop'){
  // arrows
  const a0=(await G()).hero; await page.keyboard.down('ArrowRight'); await sleep(450); await page.keyboard.up('ArrowRight'); await sleep(80);
  const a1=(await G()).hero; R.move.arrowDx=+(a1.x-a0.x).toFixed(1);
  for (const k of ['Space','j','z']) { await h.waitFull(); const b=await G(); await page.keyboard.press(k==='Space'?' ':k); await sleep(60); const seen=await page.evaluate(async()=>{let s=false; const t0=performance.now(); while(performance.now()-t0<300){ if(window.__RWU__.hero.swingActive){s=true;break;} await new Promise(r=>requestAnimationFrame(r)); } return s;}); R.keys[k]=seen; await sleep(500); }
} else {
  await h.waitFull(); await h.attack(); const seen=await page.evaluate(async()=>{let s=false; const t0=performance.now(); while(performance.now()-t0<300){ if(window.__RWU__.hero.swingActive){s=true;break;} await new Promise(r=>requestAnimationFrame(r)); } return s;}); R.keys.attackBtn=seen;
}
await page.screenshot({path:OUT+mode+'-gameplay.png'});
// boss bounds sampling
await page.evaluate(()=>{ window.__B={minX:1e9,maxX:-1e9,minY:1e9,maxY:-1e9,n:0,windupShots:0,phases:{}}; });
// combat loop
const dist0=(g,t)=>Math.hypot(t.x-g.hero.x,t.y-g.hero.y);
const t0=Date.now(); let lastShot=0; let shots=0; let victory=false; const phases=new Set();
let heroHits=0; let prevHp={};
while(Date.now()-t0<240000){
  const g=await G(); phases.add(g.phase); if(process.env.TRACE && (Date.now()-(globalThis.__lt||0))>1500){globalThis.__lt=Date.now(); console.log('T',((Date.now()-t0)/1000).toFixed(0),'hero',[g.hero.x,g.hero.y,g.hero.f,g.hero.hp,g.hero.rc],'boss',[g.boss.x,g.boss.y,g.boss.hp,g.boss.state],'imps',g.imps.map(i=>[i.x,i.y,i.hp]),'comps',g.comps.map(c=>[c.x,c.y,c.hp]));}
  if(g.phase==='playing' && !g.paused && g.boss.alive && g.boss.state==='windup' && Math.hypot(g.boss.x-g.hero.x,g.boss.y-g.hero.y)<95){
    if(!R.windupShot){ await page.screenshot({path:OUT+mode+'-boss-windup.png'}); R.windupShot=true; }
    const dx=g.hero.x-g.boss.x, dy=g.hero.y-g.boss.y; const dirs=[];
    if(Math.abs(dx)>Math.abs(dy)) dirs.push(dx>=0?'right':'left'); else dirs.push(dy>=0?'down':'up');
    await h.holdDir(dirs); await sleep(60); continue; }
  if(g.phase==='victory'||g.phase==='defeat'){ victory=g.phase==='victory'; break; }
  if(g.paused){ await h.resume(); }
  // choose target: nearest alive imp, else boss
  const imps=g.imps.filter(i=>i.alive);
  let t, isBoss=false;
  if(imps.length){ t=imps.map(i=>({i,d:Math.hypot(i.x-g.hero.x,i.y-g.hero.y)})).sort((a,b)=>a.d-b.d)[0].i; } else { t=g.boss; isBoss=true; }
  const dx=t.x-g.hero.x, dy=t.y-g.hero.y;
  const horiz=Math.abs(dx)>=Math.abs(dy);
  const want = isBoss? 30 : 18;
  const along = horiz? Math.abs(dx) : Math.abs(dy);
  const minor = horiz? dy : dx;
  const faceDir = horiz? (dx>0?'right':'left') : (dy>0?'down':'up');
  const dirs=[];
  if(along>want+3) dirs.push(horiz?(dx>0?'right':'left'):(dy>0?'down':'up'));
  else if(along<want-8) dirs.push(horiz?(dx>0?'left':'right'):(dy>0?'up':'down'));
  if(Math.abs(minor)>3) dirs.push(horiz?(minor>0?'down':'up'):(minor>0?'right':'left'));
  const stuck = globalThis.__lp && Math.hypot(g.hero.x-globalThis.__lp[0], g.hero.y-globalThis.__lp[1])<1.5 && Date.now()-(globalThis.__lpt||0)>1200;
  if(!globalThis.__lp || Math.hypot(g.hero.x-globalThis.__lp[0], g.hero.y-globalThis.__lp[1])>=1.5){ globalThis.__lp=[g.hero.x,g.hero.y]; globalThis.__lpt=Date.now(); }
  const inReach = isBoss ? dist0(g,t) <= 50 : dist0(g,t) <= 24;
  if(stuck && inReach && Math.abs(minor)<8){ await h.releaseAll(); }
  else if(stuck){ globalThis.__det=(globalThis.__det||0)+1; const side=(globalThis.__det%2===1)?'up':'down'; const away = horiz ? (dx>0?'left':'right') : (dy>0?'up':'down'); await h.holdDir([side]); await sleep(650); await h.holdDir([side, away===side? (side==='up'?'down':'up') : (horiz?(dx>0?'right':'left'):(dy>0?'down':'up'))]); await sleep(500); await h.releaseAll(); globalThis.__lp=null; continue; }
  else if(dirs.length && !(g.hero.rc>=g.hero.rcm*0.98 && along<=want+6 && Math.abs(minor)<8)){ await h.holdDir(dirs); await sleep(45); continue; }
  await h.releaseAll();
  if(g.hero.f!==faceDir){ await h.face(faceDir); }
  if(g.hero.rc>=g.hero.rcm*0.98 && !g.hero.swing){ await h.attack(); heroHits++; R.atk=(R.atk||[]); R.atk.push([isBoss?'b':'i', +dist0(g,t).toFixed(0), g.hero.f]);
    if(isBoss && shots<1){ await sleep(120); await page.screenshot({path:OUT+mode+'-boss-fight.png'}); shots++; }
    await sleep(300);
  } else {
    // dodge away from boss windup?
    await sleep(40);
  }
  if(isBoss && g.boss.state==='windup' && !R.windupShot){ await page.screenshot({path:OUT+mode+'-boss-windup.png'}); R.windupShot=true; }
  // sample boss position
  await page.evaluate(()=>{const b=window.__RWU__.boss; const B=window.__B; B.minX=Math.min(B.minX,b.x); B.maxX=Math.max(B.maxX,b.x); B.minY=Math.min(B.minY,b.y); B.maxY=Math.max(B.maxY,b.y); B.n++;});
}
await h.releaseAll();
const end=await G();
R.end={phase:end.phase, heroHp:end.hero.hp, bossHp:end.boss.hp, imps:end.imps.map(i=>i.hp), secs:+((Date.now()-t0)/1000).toFixed(1), heroAttacks:heroHits};
R.bossRange=await page.evaluate(()=>window.__B);
await sleep(800);
await page.screenshot({path:OUT+mode+'-end-'+end.phase+'.png'});
// replay
if(end.phase==='victory'||end.phase==='defeat'){
  const regions=await page.evaluate(()=>window.__RWU__.uiRegions);
  R.endRegions=(regions||[]).map(r=>r.id);
  const pa=(end.phase && (await G()).L.summaryPlayAgain) || null;
  if(pa){ const p=h.ctr(pa); await h.tap(p.x,p.y); } else if(mode==='desktop') await page.keyboard.press('r'); else await page.keyboard.press('r');
  await sleep(1200);
  const rp=await G();
  R.replay={phase:rp.phase, heroHp:rp.hero.hp, bossHp:rp.boss.hp, imps:rp.imps.map(i=>[i.hp,i.alive]), via:pa?'play-again-tap':'r'};
  await page.screenshot({path:OUT+mode+'-replay.png'});
}
R.errors=h.errors;
console.log('RESULT '+JSON.stringify(R));
await h.close();
