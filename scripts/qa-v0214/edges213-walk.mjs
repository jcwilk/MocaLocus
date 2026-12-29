import { open, OUT } from './lib213.mjs';
for(const mode of ['desktop','portrait','landscape']){
 const h=await open(mode,'');
 try{
 await h.start();
 await h.page.evaluate(()=>{const s=window.__RWU__.state;s.imps.forEach(i=>i.alive=false);setInterval(()=>{s.hero.hp=160;s.boss.x=480;s.boss.y=400;},30);});
 const route=[['top',['up'],3000],['topleft',['left'],6000],['left',['down'],3000],['bottomleft',['left'],1500],['bottomright',['right'],9000],['topright',['up'],3000]];
 for(const [name,dirs,ms] of route){
   await h.holdDir(dirs);
   let prev=null,still=0;
   for(let t=0;t<ms;t+=200){
     await h.sleep(200);const g=await h.G();
     if(prev&&Math.hypot(g.hero.x-prev.x,g.hero.y-prev.y)<.5){still++;if(still>=3)break;}else still=0;
     prev=g.hero;
   }
   await h.releaseAll();await h.sleep(700);
   const g=await h.G();
   console.log(JSON.stringify({mode,name,hero:[g.hero.x,g.hero.y],phase:g.phase}));
   await h.page.screenshot({path:OUT+mode+'-walkedge-'+name+'.png'});
 }
 console.log(mode,'errors',JSON.stringify(h.errors));
 }finally{await h.close();}
}
