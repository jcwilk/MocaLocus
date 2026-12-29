import { open, OUT } from './lib213.mjs';
const h=await open('portrait','');
const {page,sleep}=h;
try{
 await h.start();
 await page.evaluate(()=>{
  const s=window.__RWU__.state;
  s.imps.forEach(i=>i.alive=false);
  s.boss.alive=true;
  // Keep a distant boss alive so the game does not end; park it each tick.
  setInterval(()=>{s.hero.hp=160;s.boss.x=480;s.boss.y=250;s.boss.hitFlash=0;},20);
  const P=CanvasRenderingContext2D.prototype,old=P.fillRect,oa=P.arc;
  window.__shapes={};
  const pos=function(x,y){const c=this.canvas,b=c.getBoundingClientRect(),m=this.getTransform();const p=new DOMPoint(x,y).matrixTransform(m);return [p.x/c.width*b.width,p.y/c.height*b.height];};
  P.fillRect=function(x,y,w,hh){
   if(this.fillStyle==='#3d6bb5')window.__shapes.torso=[...pos.call(this,x,y),...pos.call(this,x+w,y+hh)];
   return old.call(this,x,y,w,hh);
  };
  P.arc=function(x,y,r,...a){
   if(this.fillStyle==='#e8c8a0'){const c=pos.call(this,x,y),e=pos.call(this,x+r,y),f=pos.call(this,x,y+r);window.__shapes.lastHead=[c[0]-(e[0]-c[0]),c[1]-(f[1]-c[1]),e[0],f[1]];}
   return oa.call(this,x,y,r,...a);
  };
 });
 // Park companions out of the way is unnecessary; hide them to isolate head measurements.
 await page.evaluate(()=>{for(const c of window.__RWU__.state.companions){c.alive=false;}});
 const routes=[
  ['top',[['up']]],
  ['topleft',[['left']]],
  ['left',[['down']]],
  ['bottomleft',[['left']]],
  ['bottom',[['right','partial']]],
 ];
 async function go(dirs,limit=8000){
   let prev=null,still=0;
   await h.holdDir(dirs);
   for(let t=0;t<limit;t+=150){
     await sleep(150);
     await h.holdDir(dirs);
     const g=await h.G();
     if(prev && Math.hypot(g.hero.x-prev.x,g.hero.y-prev.y)<.3){still++;if(still>=2)break;}else still=0;
     prev=g.hero;
   }
   await h.releaseAll();
 }
 async function toward(x,y){
   // axis-separated touch movement
   for(const axis of ['x','y']){
    let prev=null,still=0;
    for(let i=0;i<100;i++){
      const g=await h.G(),d=(axis==='x'?x:y)-g.hero[axis];
      if(Math.abs(d)<=2)break;
      const dir=axis==='x'?(d>0?'right':'left'):(d>0?'down':'up');
      await h.holdDir([dir]);await sleep(Math.min(140,Math.max(15,Math.abs(d)*4)));await h.releaseAll();
      if(prev!==null&&Math.abs(g.hero[axis]-prev)<.2){still++;if(still>=4)break;}else still=0;
      prev=g.hero[axis];
    }
    await h.releaseAll();
   }
 }
 async function shot(name){
   await h.releaseAll();await sleep(650);
   const g=await h.G();
   const data=await page.evaluate(()=>({shapes:window.__shapes}));
   console.log(JSON.stringify({name,hero:[g.hero.x,g.hero.y],phase:g.phase,arena:g.L.arena,...data}));
   await page.screenshot({path:OUT+'portrait-touch-edge-'+name+'.png'});
 }
 console.log('start',JSON.stringify((await h.G()).hero));
 await go(['up']);await shot('top');
 await go(['left']);await shot('topleft');
 await go(['down']);await shot('left-lower');
 await go(['up']); 
 // left midpoint: move down from top-left to clear middle area
 await toward(54,250);await go(['left'],800);await shot('left');
 await go(['down']);await go(['left'],800);await shot('bottomleft');

 // Cross along the bottom, bypassing obstacle at x560..604,y320..360.
 await toward(480,400);await go(['down'],800);await shot('bottom');
 // Go around lower obstacle by traveling above it.
 await toward(480,290);
 await toward(650,290);
 await toward(906,290);
 await go(['right'],1000);await shot('right');
 await go(['up']);await go(['right'],1000);await shot('topright');
 await go(['down']);await go(['right'],1000);await shot('bottomright');
 console.log('errors',JSON.stringify(h.errors));
}finally{await h.close();}
