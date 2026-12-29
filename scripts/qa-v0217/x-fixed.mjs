import fs from 'node:fs';
import path from 'node:path';
import { open } from '../qa-v0216/lib216b.mjs';
const mode=process.argv[2]||'desktop';
const TAG=process.env.TAG||'';
const VER=process.env.VER||'218';
const h=await open(mode,'');const {page,sleep,G}=h;
const OUT=process.env.QA_CAPTURES||path.join('/opt/cursor/artifacts/mocalocus-v0218/captures'+VER, TAG);
if (TAG) fs.mkdirSync(OUT, { recursive: true });
const R={mode,log:[],bot:'fullrun-v3-close-combat'};
try{
 await h.start();

 if(process.env.VIDEO==='1'){}
 await page.evaluate(()=>{
  const s0=window.__RWU__.state;
  const P=window.__perf={start:s0.elapsed,frames:0,swings:[],hit:[],longFrames:0,lastReal:performance.now(),realStart:performance.now(),maxDt:0};
  let prevSwing=false,prevImp=s0.imps.map(i=>i.hp);
  const f=()=>{
   const g=window.__RWU__,s=g.state,now=performance.now();
   if(s===s0 && g.phase==='playing'){
    P.frames++;const dt=now-P.lastReal;if(dt>100)P.longFrames++;P.maxDt=Math.max(P.maxDt,dt);
    P.end=s.elapsed;P.realEnd=now;
    const h=s.hero;
    if(h.swingActive&&!prevSwing){
      const es=[...(s.boss.alive?[s.boss]:[]),...s.imps.filter(i=>i.alive)];
      es.sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y));
      const e=es[0];
      P.swings.push([+s.elapsed.toFixed(2),+h.x.toFixed(1),+h.y.toFixed(1),h.facing,e?e.id:null,e?+(e.x-h.x).toFixed(1):0,e?+(e.y-h.y).toFixed(1):0]);
    }
    prevSwing=h.swingActive;
    s.imps.forEach((im,k)=>{if(im.hp<prevImp[k])P.hit.push([+s.elapsed.toFixed(2),im.id,+(prevImp[k]-im.hp).toFixed(1)]);prevImp[k]=im.hp;});
   }
   P.lastReal=now;
   if(!P.done)requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
 });

 const INIT=process.env.INIT;
 if(INIT){
  await page.evaluate((INIT)=>{
   const s=window.__RWU__.state;
   s.companions.forEach(c=>{c.ko=true;c.hp=0;});
   const C={
    corner:{h:[54,378.3],i:[49,391],boss:false},
    'corner-boss':{h:[54,378.3],i:[49,391],boss:true},
    obstacle:{h:[154.1,386],i:[110,391],boss:false},
    overlap:{h:[400,250],i:[400,250],boss:false},insideobstacle:{h:[200,358.2],i:[200,329],boss:false}
   }[INIT];
   s.hero.x=C.h[0];s.hero.y=C.h[1];
   if(!C.boss){s.boss.alive=false;s.boss.hp=0;s.boss.state='dead';}
   else{s.boss.x=166;s.boss.y=369;}
   s.imps.forEach((im,n)=>{if(n>0){im.alive=false;im.hp=0;}else{im.x=C.i[0];im.y=C.i[1];im.hp=55;im.aiPhase='approach';}});
  },INIT);
 }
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
 let detourCooldown=0,detourCount=0,lastDamageT=Date.now(),lastTargetKey='';
 const free=(x,y)=>x>=54&&x<=906&&y>=114&&y<=386&&!blocked(x,y,14);
 while(Date.now()-t0<Number(process.env.LIMIT||200000)){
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
  if(bossAlive&&s.boss.state==='windup'&&db<105){
    const cands=[['left',-1,0],['right',1,0],['up',0,-1],['down',0,1]].map(([n,x,y])=>{
      let score=0;
      for(const r of [12,24,36])if(free(hx+x*r,hy+y*r))score=r;else break;
      const nx=hx+x*score,ny=hy+y*score;
      return {n,score:score?Math.hypot(nx-s.boss.x,ny-s.boss.y)+score*0.2:-1e9};
    }).sort((a,b)=>b.score-a.score);
    if(cands[0].score>-1e8){await h.holdDir([cands[0].n]);await sleep(90);continue;}
  }
  if(bossAlive&&s.boss.state==='sweepWindup'&&db<90){
    const d=s.boss.dir; let dirs;
    if(d==='down'||d==='up'){ dirs=hx>=s.boss.x?['right','left']:['left','right']; }
    else { dirs=hy>=s.boss.y?['down','up']:['up','down']; }
    const vv={left:[-12,0],right:[12,0],up:[0,-12],down:[0,12]};
    const pick=dirs.find(n=>free(hx+vv[n][0],hy+vv[n][1]))||dirs[0];
    await h.holdDir([pick]);await sleep(90);continue;
  }
  // choose target
  let target=null,isBoss=false;
  const nearThreat=live.filter(i=>Math.hypot(i.x-hx,i.y-hy)<75).sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0];
  if(!bossAlive){ target=live.sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0]; }
  else if(nearThreat && !(db<60 && Math.hypot(nearThreat.x-hx,nearThreat.y-hy)>40)) target=nearThreat;
  if(!target && bossAlive){target=s.boss;isBoss=true;}
  if(!target){await sleep(100);continue;}
  const tx=target.x, ty=target.y;
  const targetKey=String(target.id??(isBoss?'boss':''))+':'+Math.round(target.hp);
  if(targetKey!==lastTargetKey){lastTargetKey=targetKey;lastDamageT=Date.now();}
  const d=Math.hypot(tx-hx,ty-hy);
  // A real player who cannot land a chop steps into open ground and attacks again.
  if(!isBoss && d<65 && Date.now()-lastDamageT>2500){
    const candidates=[[-1,0], [1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    const scored=candidates.map(([x,y])=>{
      const n=Math.hypot(x,y);x/=n;y/=n;
      let dist=0;
      for(const r of [10,20,30,40,50]){if(free(hx+x*r,hy+y*r))dist=r;else break;}
      const ex=hx+x*dist,ey=hy+y*dist;
      const center=-Math.hypot(ex-480,ey-250)*0.08;
      return {x,y,score:dist+center};
    }).sort((a,b)=>b.score-a.score);
    const c=scored[0],dirs=[];
    if(c.x>.1)dirs.push('right');if(c.x<-.1)dirs.push('left');
    if(c.y>.1)dirs.push('down');if(c.y<-.1)dirs.push('up');
    await h.holdDir(dirs);await sleep(400);await h.releaseAll();
    lastDamageT=Date.now();lastMoveT=Date.now();continue;
  }
  const dx=tx-hx, dy=ty-hy;
  const horiz=Math.abs(dx)>=Math.abs(dy);
  const face=horiz?(dx>0?'right':'left'):(dy>0?'down':'up');
  const reach=isBoss?46:30;
  if(d<=reach && (los(hx,hy,tx,ty)||d<=30)){
    // align on minor axis only when there is room; otherwise attack from here
    const minor=horiz?dy:dx;
    const closeStall=Date.now()-lastDamageT>1200;
    if(Math.abs(minor)>7 && d>0 && !(closeStall) && !( !isBoss && d<23)){
      const ad=horiz?(minor>0?'down':'up'):(minor>0?'right':'left');
      const vv={left:[-8,0],right:[8,0],up:[0,-8],down:[0,8]}[ad];
      if(free(hx+vv[0],hy+vv[1])){await h.holdDir([ad]);await sleep(35);await h.releaseAll();}
      else await h.releaseAll();
    }else await h.releaseAll();
    if((await G()).hero.f!==face) await h.face(face);
    const q=await G();
    // use a fast chop if full chops have not damaged the nearby enemy
    const fast=!isBoss&&closeStall&&q.hero.rc>=q.hero.rcm*0.12;
    if((q.hero.rc>=q.hero.rcm*0.98||fast)&&!q.hero.swing){await h.attack();await sleep(260);} else await sleep(40);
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
  if(Date.now()-lastMoveT>700 && Date.now()>=detourCooldown){
    detourCount++;detourUntil=Date.now()+450;detourCooldown=Date.now()+1100;
    const opts=[];
    const primary=horiz?(hy<250?['down','up']:['up','down']):(hx<480?['right','left']:['left','right']);
    const back=horiz?(dx>0?'left':'right'):(dy>0?'up':'down');
    for(const o of [...primary,back]){
      const vv={left:[-16,0],right:[16,0],up:[0,-16],down:[0,16]}[o];
      if(free(hx+vv[0],hy+vv[1]))opts.push(o);
    }
    detourDir=opts.length?opts[(detourCount-1)%opts.length]:primary[0];
  }
  if(Date.now()<detourUntil){await h.holdDir([detourDir]);await sleep(80);continue;}
  const dirs=[];if(Math.abs(wx-hx)>4)dirs.push(wx>hx?'right':'left');if(Math.abs(wy-hy)>4)dirs.push(wy>hy?'down':'up');
  await h.holdDir(dirs);await sleep(50);
 }
 await h.releaseAll();
 R.perf=await page.evaluate(()=>{const P=window.__perf;P.done=true;const real=(P.realEnd-P.realStart)/1000;return {version:window.__RWU__.state.version,game:+(P.end-P.start).toFixed(2),real:+real.toFixed(2),fps:+(P.frames/real).toFixed(1),longFrames:P.longFrames,maxDt:+P.maxDt.toFixed(0),swings:P.swings,impHits:P.hit};});
 const end=await G();
 R.end={phase:end.phase,heroHp:end.hero.hp,bossHp:end.boss.hp,imps:end.imps.map(i=>i.hp),secs:+((Date.now()-t0)/1000).toFixed(1)};
 R.comps=await page.evaluate(()=>window.__RWU__.state.companions.map(c=>[c.id,+c.hp.toFixed(0),c.ko]));
 R.stats=await page.evaluate(()=>{const st=window.__RWU__.state.stats;return {quickSweeps:st.quickSweeps,damageTaken:st.damageTaken};});
 await sleep(600);
 if (TAG) await page.screenshot({path:path.join(OUT, mode+'-end-'+end.phase+'.png')});
 if(['victory','defeat'].includes(end.phase)){const pa=end.L.summaryPlayAgain;if(pa){const p=h.ctr(pa);await h.tap(p.x,p.y);}else await page.keyboard.press('r');await sleep(1200);const rp=await G();R.replay={phase:rp.phase,heroHp:rp.hero.hp,bossHp:rp.boss.hp,via:pa?'play-again-tap':'r'};}
 R.errors=h.errors;
 console.log('RESULT '+JSON.stringify(R));
}finally{await h.close();}
