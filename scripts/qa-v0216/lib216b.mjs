import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const OUT = process.env.QA_OUT || path.join('/opt/cursor/artifacts/mocalocus-v0216b');
export const BASE = process.env.BASE || 'http://127.0.0.1:4173/MocaLocus/';
const UA='Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
export function vpFor(mode){ return mode==='desktop' ? {viewport:{width:1280,height:720}} : mode==='portrait' ? {viewport:{width:412,height:915},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,userAgent:UA} : {viewport:{width:915,height:412},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,userAgent:UA}; }
export async function open(mode, query=''){
  const touch=mode!=='desktop';
  const b=await chromium.launch(); const ctx=await b.newContext({...vpFor(mode),serviceWorkers:'block'}); const page=await ctx.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  page.on('pageerror',e=>errors.push('pageerror: '+e));
  await page.goto(BASE+query+(query?'&':'?')+'cb='+Date.now(),{waitUntil:'networkidle'}); await page.waitForFunction(()=>window.__RWU__); await page.waitForTimeout(600);
  const sleep=ms=>page.waitForTimeout(ms);
  const G=()=>page.evaluate(()=>{const g=window.__RWU__; const s=g.state;
    const e=x=>({id:x.id,x:+x.x.toFixed(1),y:+x.y.toFixed(1),hp:+x.hp.toFixed(1),alive:x.alive,state:x.state});
    return {phase:g.phase,paused:g.paused,version:s.version,hero:{x:+g.hero.x.toFixed(1),y:+g.hero.y.toFixed(1),f:g.hero.facing,rc:g.hero.recharge,rcm:g.hero.rechargeMax,swing:g.hero.swingActive,hp:g.hero.hp},imps:g.imps.map(e),boss:e(g.boss),L:g.layout};});
  const tap=async(x,y)=>{ if(!touch) await page.mouse.click(x,y); else await page.touchscreen.tap(x,y); };
  const ctr=r=>({x:r.x+r.w/2,y:r.y+r.h/2});
  let cdp=null,stickDown=false; const held=new Set(); const KEY={left:'a',right:'d',up:'w',down:'s'};
  const VEC={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
  async function stick(dx,dy){ const q=await G(); const t=q.L.touchControls; if(!cdp) cdp=await ctx.newCDPSession(page);
    if(!stickDown){ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:t.stickCenterX,y:t.stickCenterY,id:1}]}); stickDown=true; }
    const r=t.stickOuterRadius*0.9; await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:t.stickCenterX+dx*r,y:t.stickCenterY+dy*r,id:1}]}); }
  async function stickOff(){ if(stickDown&&cdp){ await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); stickDown=false; } }
  async function holdDir(dirs){ let dx=0,dy=0; for(const d of dirs){dx+=VEC[d][0]; dy+=VEC[d][1];}
    if(touch){ if(dx||dy){ const n=Math.hypot(dx,dy); await stick(dx/n,dy/n);} else await stickOff(); }
    else { for(const d of Object.keys(KEY)){ const want=dirs.includes(d); if(want&&!held.has(d)){await page.keyboard.down(KEY[d]); held.add(d);} if(!want&&held.has(d)){await page.keyboard.up(KEY[d]); held.delete(d);} } } }
  async function releaseAll(){ await holdDir([]); }
  async function attack(){ if(!touch) await page.keyboard.press('j'); else { const q=await G(); const a=q.L.touchControls.attackBtn; await page.touchscreen.tap(a.x+a.w/2,a.y+a.h/2);} }
  async function start(){ const q=await G(); const p=ctr(q.L.splashPlay); await tap(p.x,p.y); await page.waitForFunction(()=>['playing','intro'].includes(window.__RWU__.phase),null,{timeout:8000}); await sleep(900); }
  async function pause(){ const q=await G(); if(q.paused) return; if(!touch) await page.keyboard.press('p'); else { const p=ctr(q.L.pauseBtn); await tap(p.x,p.y);} await sleep(250); }
  async function resume(){ const q=await G(); if(!q.paused) return; if(!touch) await page.keyboard.press('p'); else { const p=ctr(q.L.pauseBtn); await tap(p.x,p.y);} await sleep(120); }
  async function face(dir){ await holdDir([dir]); await sleep(touch?14:6); await releaseAll(); await sleep(60); return (await G()).hero.f; }
  async function close(){ await releaseAll(); await ctx.close(); await b.close(); }
  return {page,errors,touch,mode,sleep,G,tap,ctr,holdDir,releaseAll,attack,start,pause,resume,face,close};
}
