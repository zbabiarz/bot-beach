// Run in the dev page's console: 24 bots, 8 fast-forwarded minutes. Expect nan 0, dupes 0, stuck [], late 0.
(async()=>{
 const {crew}=beachTest, L=await import('/src/world/layout.ts'), N=await import('/src/world/nav.ts'), S=await import('/src/state.ts');
 const {Crew}=await import('/src/world/crew.ts'); const nav=new N.Nav(L.BLOCKED);
 const c=new Crew(), b=new Map(); let now=Date.now(); const shapes=S.SHAPES, out={bots:24,nan:0,inside:0,dupes:0,slowest:0,reach:{},stuck:[],seated:0,late:0};
 for(let i=0;i<24;i++) S.applyEvent(b,{type:'hello',botId:'b'+i,at:now,name:'B'+i,role:'r',shape:shapes[i%12],color:'#ff7a1a'});
 c.sync(b,now,true); let t=0, table=[]; const since={};
 for(let k=0;k<30*60*8;k++){ const dt=1/30; t+=dt; now+=1000*dt;
  if(k%30===0){ const id='b'+Math.floor(Math.random()*24), x=b.get(id); const r=Math.random();
    S.applyEvent(b, x.status==='working'? (r<.3?{type:'needs_you',botId:id,at:now,task:'q'}:{type:'finished',botId:id,at:now,task:'j'}) : x.status==='needs'?{type:'finished',botId:id,at:now,task:'j'}:{type:'started',botId:id,at:now,task:'j'}); }
  // Every 20 seconds a different table is called, or everyone is let go.
  if(k%600===0) c.gather(table=[...b.keys()].sort(()=>Math.random()-.5).slice(0,[0,2,6,6][Math.floor(Math.random()*4)]));
  if(k%8===0) c.sync(b,now,false);
  c.update(dt,t);
  if(k%5===0){ const ids=[]; for(const s of c.surfers.values()){ if(!isFinite(s.pos.x+s.pos.y+s.pos.z+s.yaw)) out.nan++;
    if(s.phase==='walk'&&s.activity!=='celebrating'){ if(since[s.id]?.to!==s.spot.id) since[s.id]={at:t,to:s.spot.id}; const d=t-since[s.id].at; if(d>out.slowest) out.slowest=d; if(d>25) out.stuck.push(s.id+':'+s.spot.id);
      const dd=Math.min(...L.BLOCKED.map(q=>Math.max(Math.abs(s.pos.x-q.x)-q.w/2,Math.abs(s.pos.z-q.z)-q.d/2))); if(dd<-0.75) out.inside++; }
    else delete since[s.id];
    ids.push(s.phase==='there'&&/^(seat|table)/.test(s.spot.id)?'chair'+s.spot.x+','+s.spot.z:s.spot.id); if(s.phase==='there') out.reach[s.activity+'/'+s.spot.pose]=(out.reach[s.activity+'/'+s.spot.pose]||0)+1; }
    if(new Set(ids).size!==ids.length){ out.dupes++; const d=ids.find((x,i)=>ids.indexOf(x)!==i); (out.who??={})[d]=[...c.surfers.values()].filter((_,i)=>ids[i]===d).map(s=>s.activity+'/'+s.spot.id+'/'+s.phase).join(' & '); }
    if(k%600===595) for(const id of table) { const s=c.surfers.get(id); if(s.activity==='huddle'&&s.spot.id.startsWith('seat')&&s.phase==='there') out.seated++; else out.late++; } }
 }
 out.stuck=[...new Set(out.stuck)].slice(0,8); out.slowest=+out.slowest.toFixed(1); return JSON.stringify(out);
})()
