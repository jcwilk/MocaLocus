import { open, OUT } from './lib213.mjs';
const mode=process.argv[2]||'desktop', stanceName=process.argv[3]||'spread';
const h=await open(mode,'');
const {G,sleep,page}=h;
try{
await h.start();
await page.evaluate(()=>{const s=window.__RWU__.state; for(const i of s.imps){i.alive=false;i.hp=0;}});
if(stanceName==='spread'){
 await h.pause();
 let g=await G();
 for(const id of ['comp-sel-all','stance-spread']){
   g=await G();
   const r=[...(g.L.pausedCompanionSelect||[]),...(g.L.pausedStances||[])].find(r=>r.id===id);
   const p=h.ctr(r);await h.tap(p.x,p.y);await sleep(200);
 }
 await h.resume();
}
await page.evaluate(()=>{const s=window.__RWU__.state;s.hero.x=Math.max(100,s.boss.x-180);s.hero.y=375;});
await sleep(1000);
await page.evaluate(()=>{
 const M=window.__M={frames:0,minPeer:1e9,minHero:1e9,viol:0,visual:0,behind:0,behindFeetCovered:0,sameDepth:0,inFront:0,feetInside:0,badgeFrames:0,badgeHead:0,badgeBadge:0,samples:{},comp:{}};
 const ov=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
 const circ=(x,y,r,b)=>{const nx=Math.max(b[0],Math.min(x,b[2])),ny=Math.max(b[1],Math.min(y,b[3]));return Math.hypot(x-nx,y-ny)<r;};
 const P=CanvasRenderingContext2D.prototype, oa=P.arc, oe=P.ellipse;
 let icons=[],shadows=[];
 P.ellipse=function(x,y,rx,ry,...rest){
   if(this.fillStyle==='rgba(20, 30, 12, 0.35)')shadows.push({x,y,rx});
   return oe.call(this,x,y,rx,ry,...rest);
 };
 P.arc=function(x,y,r,...rest){
   if(typeof this.fillStyle==='string'&&this.fillStyle.replace(/ /g,'')==='rgba(6,4,2,0.92)')icons.push({x,y,r});
   return oa.call(this,x,y,r,...rest);
 };
 // Measure badges immediately when the fill is made, using shadows from the same rendered frame.
 const of=P.fill;
 let cur=null;
 const ob=P.beginPath;
 P.beginPath=function(){cur=null;return ob.call(this);};
 const oa2=P.arc;
 P.arc=function(x,y,r,...rest){cur={x,y,r};return oa2.call(this,x,y,r,...rest);};

 const f=()=>{
  if(M.stop)return;
  requestAnimationFrame(f);
  const g=window.__RWU__,s=g.state;
  if(s.phase!=='playing')return;
  const cs=s.companions.filter(c=>!c.ko&&c.alive),b=s.boss,now=performance.now();
  let mp=1e9,mh=1e9;
  for(let i=0;i<cs.length;i++){
    mh=Math.min(mh,Math.hypot(cs[i].x-s.hero.x,cs[i].y-s.hero.y));
    for(let j=i+1;j<cs.length;j++)mp=Math.min(mp,Math.hypot(cs[i].x-cs[j].x,cs[i].y-cs[j].y));
  }
  
 M.extra??={outFrames:0,outSamples:[],violStart:0,maxViolMs:0,attackViol:0,bounds:[1e9,-1e9,1e9,-1e9]};
 {const E=M.extra;let out=false;
 for(const c of cs){
  E.bounds=[Math.min(E.bounds[0],c.x),Math.max(E.bounds[1],c.x),Math.min(E.bounds[2],c.y),Math.max(E.bounds[3],c.y)];
  if(c.x<40||c.x>920||c.y<100||c.y>400){out=true;if(E.outSamples.length<3)E.outSamples.push([c.role,+c.x.toFixed(1),+c.y.toFixed(1)]);}
 }
 if(out)E.outFrames++;
 const v=mp<47.5||mh<71.5;
 if(v){if(!E.violStart)E.violStart=now;E.maxViolMs=Math.max(E.maxViolMs,now-E.violStart);if(cs.some(c=>c.swingActive))E.attackViol++;}
 else E.violStart=0;
 }

 M.frames++; {const hd=Math.hypot(s.hero.x-b.x,s.hero.y-b.y); M.heroDistSum=(M.heroDistSum||0)+hd; M.avgHeroBoss=+(M.heroDistSum/M.frames).toFixed(1);}   M.minPeer=Math.min(M.minPeer,mp);M.minHero=Math.min(M.minHero,mh);
  if(mp<47.5||mh<71.5)M.viol++;
  const boxes=[[b.x-22,b.y-39.5,b.x+22,b.y-2],[b.x-30,b.y-26,b.x-20,b.y-4]];
  const types=new Set();
  for(const c of cs){
    const body=[[c.x-6,c.y-22,c.x+6,c.y-6],[c.x-6,c.y-32,c.x+6,c.y-20]];
    const visual=b.alive&&body.some(q=>boxes.some(z=>ov(q,z))||circ(b.x,b.y-49.5,16,q));
    const feet=b.alive&&(boxes.some(z=>c.x>=z[0]&&c.x<=z[2]&&c.y>=z[1]&&c.y<=z[3])||Math.hypot(c.x-b.x,c.y-(b.y-49.5))<=16);
    if(visual){
      const dy=c.y-b.y;
      const type=Math.abs(dy)<=8?'sameDepth':dy<0?'behind':'inFront';
      types.add(type);
      if(type==='behind'&&feet)types.add('behindFeetCovered');
      M.samples[type]??={role:c.role,dx:+(c.x-b.x).toFixed(1),dy:+dy.toFixed(1)};
    }
    if(feet)types.add('feetInside');
    const C=M.comp[c.role]||(M.comp[c.role]={swings:0,prev:false,x:c.x,y:c.y,movedAt:now,swingAt:now,maxStill:0,maxNoSwing:0,jumps:0,minDist:1e9,ko:false});
    if(c.swingActive&&!C.prev){C.swings++;C.swingAt=now;}
    C.prev=c.swingActive;
    const d=Math.hypot(c.x-C.x,c.y-C.y);
    if(d>20)C.jumps++;
    if(d>1){C.x=c.x;C.y=c.y;C.movedAt=now;}
    C.maxStill=Math.max(C.maxStill,(now-C.movedAt)/1000);
    C.maxNoSwing=Math.max(C.maxNoSwing,(now-C.swingAt)/1000);
    C.minDist=Math.min(C.minDist,Math.hypot(c.x-b.x,c.y-b.y));
  }
  for(const c of s.companions)if(c.ko&&M.comp[c.role])M.comp[c.role].ko=true;
  if(['behind','sameDepth','inFront'].some(t=>types.has(t)))M.visual++;
  for(const t of types)M[t]++;

  // Badge overlap with badges only here; head coverage is checked from screenshots and the bunched test.
  icons=[];shadows=[];
  s.hero.hp=160;
  for(const c of s.companions)if(!c.ko)c.hp=c.maxHp;
  if(b.hp<180)b.hp=440;
 };
 requestAnimationFrame(f);
 M._icons=()=>({icons,shadows});
});
// The badge recorder below is independent of animation-frame ordering.
await page.evaluate(()=>{
 const M=window.__M,P=CanvasRenderingContext2D.prototype;
 const g=window.__RWU__;
 let shadows=[],icons=[];
 const oe=P.ellipse,oa=P.arc,ofr=P.fillRect;
 // Meadow starts each rendered frame with a dark fill.
 P.fillRect=function(x,y,w,h){
   if(this.fillStyle==='#1a2818'){finish();}
   return ofr.call(this,x,y,w,h);
 };
 let scale=1;
 P.ellipse=function(x,y,rx,ry,...rest){
   shadows.push({x,y,rx,color:this.fillStyle});
   return oe.call(this,x,y,rx,ry,...rest);
 };
 let arc=null;
 P.arc=function(x,y,r,...rest){
   arc={x,y,r};
   if(this.fillStyle?.replace?.(/ /g,'')==='rgba(6,4,2,0.92)'){}
   return oa.call(this,x,y,r,...rest);
 };
 const of=P.fill;
 P.fill=function(...args){
   if(arc&&this.fillStyle?.replace?.(/ /g,'')==='rgba(6,4,2,0.92)'){
     // Backup: collect badge and evaluate later in the same frame at the hero? 
     icons.push({...arc});
   }
   arc=null;
   return of.apply(this,args);
 };
 const os=P.strokeRect;
 // Derive camera from the fact that companion shadows are drawn first.
 let lastBoss=null;
 function finish(){shadows=[];icons=[];lastBoss=null;}
 const oe2=P.ellipse;
 // Boss shadow is 28 world units; use it to get scale.
 // All relevant entities are sampled through their shadows in render order.
 P.ellipse=function(x,y,rx,ry,...rest){
   const ret=oe2.call(this,x,y,rx,ry,...rest);
   return ret;
 };
 // Evaluate badges after drawing by hooking text: the last stage still isn't guaranteed.
 // Instead process on the next fillText of the HUD is unnecessary; use requestAnimationFrame sampling below.
 window.__badgeData={get shadows(){return shadows},get icons(){return icons},clear:finish};
});

await page.evaluate(()=>{
 const s=window.__RWU__.state;
 const D=window.__D={}; let src='other';
 for(const k of ['front','flank','back','hero','other']) D[k]={swings:0,hits:0,damage:0};
 function hook(o,key,fn){
   let v=o[key];
   Object.defineProperty(o,key,{configurable:true,enumerable:true,get(){return v;},set(n){fn(v,n);v=n;}});
 }
 for(const c of s.companions){
   hook(c,'swingFrame',(a,n)=>{src=c.role;});
   hook(c,'swingActive',(a,n)=>{if(!a&&n)D[c.role].swings++;});
 }
 hook(s.hero,'swingFrame',()=>{src='hero';});
 hook(s.hero,'swingActive',()=>{src='hero';});
 hook(s.stats,'statsSeed',()=>{src='hero';});
 const oldAdd=Set.prototype.add;
 Set.prototype.add=function(v){if(this===s.hero.swingHitIds)src='hero';return oldAdd.call(this,v);};
 const b=s.boss;
 hook(b,'hp',(a,n)=>{if(n<a){D[src].hits++;D[src].damage+=a-n;}});
});

const t0=Date.now(); let shots=0;
while(Date.now()-t0<14000){
 const g=await G(); if(g.phase!=='playing')break;
 const t=g.boss,dx=t.x-g.hero.x,dy=t.y-g.hero.y,d=Math.hypot(dx,dy);
 if(shots<3 && Date.now()-t0>2500+shots*4500){await h.releaseAll();await page.screenshot({path:OUT+mode+'-'+stanceName+'-far2-'+(++shots)+'.png'});continue;}
 if(false && t.state==='windup'&&d<110){
   await h.holdDir(Math.abs(dx)>Math.abs(dy)?[dx>=0?'right':'left']:[dy>=0?'down':'up']);await sleep(80);continue;
 }
 // Approach and stay just outside the boss without dealing too much damage.

 const dirs=[];
 if(d<145){
   // Retreat along the axis with the most open space.
   let candidates=[['right',t.x<480?0:0]];
   if(g.hero.x < t.x-20) dirs.push(g.hero.x>100?'left':'right');
   else if(g.hero.x>t.x+20) dirs.push(g.hero.x<860?'right':'left');
   else dirs.push(t.x<480?'right':'left');
   if(Math.abs(g.hero.y-365)>18)dirs.push(g.hero.y<365?'down':'up');
   await h.holdDir(dirs);await sleep(80);
 }else{await h.releaseAll();await sleep(100);}
}
const M=await page.evaluate(()=>{
 const M=window.__M;M.stop=true;
 for(const c of Object.values(M.comp)){for(const k of ['maxStill','maxNoSwing'])c[k]=+c[k].toFixed(1);c.minDist=+c.minDist.toFixed(1);delete c.prev;delete c.x;delete c.y;delete c.movedAt;delete c.swingAt;}
 M.minPeer=+M.minPeer.toFixed(1);M.minHero=+M.minHero.toFixed(1);
 delete M.badgeFrames;delete M.badgeHead;delete M.badgeBadge;
 return M;
});
const g=await G();
const D=await page.evaluate(()=>window.__D);
console.log('DAMAGE '+JSON.stringify(D));
console.log('RESULT '+JSON.stringify({mode,stanceName,...M,bossHp:g.boss.hp,phase:g.phase,tel:g.tel.map(c=>[c.stance,c.ko]),version:g.version,errors:h.errors}));
}finally{await h.close();}
