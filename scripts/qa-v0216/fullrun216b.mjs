import fs from 'node:fs';
import path from 'node:path';
import { open, OUT as QA_OUT } from './lib216b.mjs';
const mode = process.argv[2] || 'desktop';
const TAG = process.env.TAG || mode + '-r1';
const h = await open(mode, '');
const { page, sleep, G } = h;
const OUT = path.join(QA_OUT, 'fullrun-' + TAG.replace(/\//g, '-') + '-');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const R={mode,log:[],bot:'fullrun-v2'};
try{
 await h.start();
 const t0=Date.now();
 const obs=await page.evaluate(()=>window.__RWU__.state.obstacles.map(o=>({...o})));
 const cell=10, X0=40,Y0=100,NX=89,NY=31;
 const blocked=(x,y,pad)=>obs.some(o=>x>o.x-pad&&x<o.x+o.w+pad&&y>o.y-pad&&y<o.y+o.h+pad);
 function path(sx,sy,tx,ty){
  const id=(i,j)=>j*NX+i;
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const si=cl(Math.round((sx-X0)/cell),0,NX-1),sj=cl(Math.round((sy-Y0)/cell),0,NY-1);
  const prev=new Map(); const q=[[si,sj]]; prev.set(id(si,sj),null);
  let goal=null, best=null, bestD=1e9;
  while(q.length){const [i,j]=q.shift();const x=X0+i*cell,y=Y0+j*cell;const dd=Math.hypot(x-tx,y-ty);
    if(dd<bestD){bestD=dd;best=[i,j];}
    if(dd<24){goal=[i,j];break;}
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const a=i+di,b=j+dj;if(a<0||b<0||a>=NX||b>=NY)continue;const k=id(a,b);if(prev.has(k))continue;const px=X0+a*cell,py=Y0+b*cell;
      if(blocked(px,py,16)&&Math.hypot(px-sx,py-sy)>20&&Math.hypot(px-tx,py-ty)>26)continue;
      // no corner cutting through obstacle corners
      if(di&&dj&&(blocked(X0+a*cell,Y0+j*cell,16)||blocked(X0+i*cell,Y0+b*cell,16)))continue;
      prev.set(k,[i,j]);q.push([a,b]);}}
  const g=goal||best; if(!g)return null;
  const pts=[];let c=g;while(c){pts.push([X0+c[0]*cell,Y0+c[1]*cell]);c=prev.get(id(c[0],c[1]));}return pts.reverse();
 }
 function los(ax,ay,bx,by){const n=Math.ceil(Math.hypot(bx-ax,by-ay)/5);for(let k=1;k<n;k++){const x=ax+(bx-ax)*k/n,y=ay+(by-ay)*k/n;if(blocked(x,y,15))return false;}return true;}
 let lastLog=0, lastPos=null, lastMoveT=Date.now(), detourUntil=0, detourDir=null;
 while(Date.now()-t0<200000){
  const g=await G();
  if(g.phase!=='playing')break;
  if(g.paused)await h.resume();
  const s=await page.evaluate(()=>{const s=window.__RWU__.state;return {imps:s.imps.map(i=>({id:i.id,x:i.x,y:i.y,hp:i.hp,alive:i.alive,p:i.aiPhase})),boss:{x:s.boss.x,y:s.boss.y,hp:s.boss.hp,state:s.boss.state,alive:s.boss.alive,dir:s.boss.quickSweepDir}};});
  const hx=g.hero.x, hy=g.hero.y;
  if(Date.now()-lastLog>2000){lastLog=Date.now();R.log.push([+((Date.now()-t0)/1000).toFixed(0),[hx,hy,g.hero.hp],[+s.boss.x.toFixed(0),+s.boss.y.toFixed(0),+s.boss.hp.toFixed(0),s.boss.state],s.imps.map(i=>[+i.x.toFixed(0),+i.y.toFixed(0),i.hp,i.alive?i.p:'dead'])]);}
  // stuck detection
  if(!lastPos||Math.hypot(hx-lastPos[0],hy-lastPos[1])>3){lastPos=[hx,hy];lastMoveT=Date.now();}
  const live=s.imps.filter(i=>i.alive);
  const bossAlive=s.boss.alive&&s.boss.hp>0;
  // dodge boss attacks
  const db=Math.hypot(s.boss.x-hx,s.boss.y-hy);
  if(bossAlive&&s.boss.state==='windup'&&db<105){const dx=hx-s.boss.x,dy=hy-s.boss.y;const dirs=[];if(Math.abs(dx)>Math.abs(dy))dirs.push(dx>=0?'right':'left');else dirs.push(dy>=0?'down':'up');await h.holdDir(dirs);await sleep(90);continue;}
  if(bossAlive&&s.boss.state==='sweepWindup'&&db<90){
    // step out perpendicular to sweep dir if inside its side
    const d=s.boss.dir; let dirs=[];
    if(d==='down'||d==='up'){ dirs.push(hx>=s.boss.x?'right':'left'); } else { dirs.push(hy>=s.boss.y?'down':'up'); }
    await h.holdDir(dirs);await sleep(90);continue;
  }
  // choose target
  let target=null,isBoss=false;
  const nearThreat=live.filter(i=>Math.hypot(i.x-hx,i.y-hy)<75).sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0];
  if(!bossAlive){ target=live.sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0]; }
  else if(nearThreat && !(db<60 && Math.hypot(nearThreat.x-hx,nearThreat.y-hy)>40)) target=nearThreat;
  if(!target && bossAlive){target=s.boss;isBoss=true;}
  if(!target){await sleep(100);continue;}
  const tx=target.x, ty=target.y;
  const d=Math.hypot(tx-hx,ty-hy);
  const dx=tx-hx, dy=ty-hy;
  const horiz=Math.abs(dx)>=Math.abs(dy);
  const face=horiz?(dx>0?'right':'left'):(dy>0?'down':'up');
  const reach=isBoss?46:30;
  if(d<=reach && los(hx,hy,tx,ty)){
    // align on minor axis then face and attack
    const minor=horiz?dy:dx;
    if(Math.abs(minor)>7){await h.holdDir([horiz?(minor>0?'down':'up'):(minor>0?'right':'left')]);await sleep(35);await h.releaseAll();}
    else await h.releaseAll();
    if((await G()).hero.f!==face) await h.face(face);
    const q=await G();
    if(q.hero.rc>=q.hero.rcm*0.98&&!q.hero.swing){await h.attack();await sleep(260);} else await sleep(40);
    continue;
  }
  let wx=tx, wy=ty;
  if(!los(hx,hy,tx,ty) || d>60){
    const pts=path(hx,hy,tx,ty);
    if(pts&&pts.length>1){
      // furthest point with straight line from hero
      let k=1; for(let j=1;j<pts.length;j++){ if(los(hx,hy,pts[j][0],pts[j][1])) k=j; else break; }
      wx=pts[k][0]; wy=pts[k][1];
      if(k===pts.length-1 && Math.hypot(wx-hx,wy-hy)<12){wx=tx;wy=ty;}
    }
  }
  if(Date.now()-lastMoveT>1500){ // stuck: sidestep perpendicular
    if(Date.now()>detourUntil){detourUntil=Date.now()+600; detourDir = horiz ? (hy<250?'down':'up') : (hx<480?'right':'left');}
    await h.holdDir([detourDir]); await sleep(80); continue;
  }
  const dirs=[];if(Math.abs(wx-hx)>4)dirs.push(wx>hx?'right':'left');if(Math.abs(wy-hy)>4)dirs.push(wy>hy?'down':'up');
  await h.holdDir(dirs);await sleep(50);
 }
 await h.releaseAll();
 const end=await G();
 R.end={phase:end.phase,heroHp:end.hero.hp,bossHp:end.boss.hp,imps:end.imps.map(i=>i.hp),secs:+((Date.now()-t0)/1000).toFixed(1)};
 R.comps=await page.evaluate(()=>window.__RWU__.state.companions.map(c=>[c.id,+c.hp.toFixed(0),c.ko]));
 R.stats=await page.evaluate(()=>{const st=window.__RWU__.state.stats;return {quickSweeps:st.quickSweeps,damageTaken:st.damageTaken};});
 await sleep(600);
 await page.screenshot({path:OUT+mode+'-end-'+end.phase+'.png'});
 if(['victory','defeat'].includes(end.phase)){const pa=end.L.summaryPlayAgain;if(pa){const p=h.ctr(pa);await h.tap(p.x,p.y);}else await page.keyboard.press('r');await sleep(1200);const rp=await G();R.replay={phase:rp.phase,heroHp:rp.hero.hp,bossHp:rp.boss.hp,via:pa?'play-again-tap':'r'};}
 R.errors=h.errors;
 console.log('RESULT '+JSON.stringify(R));
}finally{await h.close();}
