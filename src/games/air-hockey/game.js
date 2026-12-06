/* ---------- input ---------- */
const ptrs=new Map();
function aim(p,f){const d=pads[p];if(d){d.tx=f.x;d.ty=f.y}}
cv.addEventListener('pointerdown',e=>{if(demo||state==='pause')return;ac();const f=toField(e.clientX,e.clientY);const p=S.mode===1?1:(f.y>H/2?1:2);ptrs.set(e.pointerId,p);aim(p,f);try{cv.setPointerCapture(e.pointerId)}catch(_){}});
cv.addEventListener('pointermove',e=>{if(demo)return;let p=ptrs.get(e.pointerId);if(!p&&e.pointerType==='mouse'&&S.mode===1)p=1;if(p)aim(p,toField(e.clientX,e.clientY))});
const lift=e=>ptrs.delete(e.pointerId);cv.addEventListener('pointerup',lift);cv.addEventListener('pointercancel',lift);

/* ---------- AI (always thinks it is the top player) ---------- */
function reflX(x){const r=PK,w=W-2*r;let t=(x-r)%(2*w);if(t<0)t+=2*w;return r+(t>w?2*w-t:t)}
function ai(p,dt){
  const d=pads[p],lvl=demo?1:S.diff,m=y=>p===2?y:H-y,mv=v=>p===2?v:-v;
  aiT[p]-=dt;if(aiT[p]>0)return;aiT[p]=AIDEL[lvl];
  let k=null,best=1e9;for(const q of pucks){const s=m(q.y)+(mv(q.vy)<0?-250:0);if(s<best){best=s;k=q}}
  let tx=W/2,ty=H*.14;
  if(k){
    const ky=m(k.y),kvy=mv(k.vy),dy=m(d.y),err=AIERR[lvl];
    if(ky<H/2&&kvy>-650){
      if(dy<ky-8&&ky>d.R+k.r+6){const gx=W/2+rnd(-.3,.3)*GOAL,gy=H+60,L=Math.hypot(gx-k.x,gy-ky)||1;tx=k.x+(gx-k.x)/L*34+rnd(-err,err)*.3;ty=ky+(gy-ky)/L*34}
      else if(ky>d.R+k.r+6){tx=k.x+(d.x<k.x?-1:1)*(d.R+k.r+4);ty=ky-(d.R+k.r+12)}
      else{const side=k.x<W/2?-1:1,wx=k.x+side*(d.R+k.r-14);if(wx>d.R&&wx<W-d.R){tx=wx;ty=Math.max(d.R,ky)}else{tx=W/2-side*60;ty=H*.24}}
    }else{
      let px=k.x;if(kvy<0){const t=(ky-H*.16)/(-kvy);px=reflX(k.x+k.vx*t)}
      tx=W/2+(px-W/2)*(kvy<-650?.85:.55)+rnd(-err,err);ty=kvy<-650?H*.1:H*.15;
    }
  }
  d.tx=tx;d.ty=p===2?ty:H-ty;
}
const isAI=p=>demo||(S.mode===1&&p===2);

/* ---------- physics ---------- */
function spark(x,y,col,n,spd,life=.5,size=5){for(let i=0;i<n&&parts.length<400;i++){const a=rnd(0,6.28),s=rnd(.2,1)*spd;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,life:rnd(.6,1)*life,col,size:rnd(.5,1)*size})}}
function post(k,px,py){const dx=k.x-px,dy=k.y-py,L=Math.hypot(dx,dy);if(L<k.r&&L>0){const nx=dx/L,ny=dy/L;k.x=px+nx*k.r;k.y=py+ny*k.r;const vn=k.vx*nx+k.vy*ny;if(vn<0){k.vx-=1.85*vn*nx;k.vy-=1.85*vn*ny;wall(k)}}}
function wall(k){if(k.hc<=0){tone(150,.05,'square',.05);k.hc=.05}}
function stepPuck(k,h){
  if(k.dead)return;
  k.x+=k.vx*h;k.y+=k.vy*h;const fr=1-.28*h;k.vx*=fr;k.vy*=fr;
  for(const p of [1,2]){const d=pads[p];let dx=k.x-d.x,dy=k.y-d.y,L=Math.hypot(dx,dy);const m=d.R+k.r;
    if(L<m){if(L<1e-3){dx=0;dy=p===1?-1:1;L=1}const nx=dx/L,ny=dy/L;k.x=d.x+nx*m;k.y=d.y+ny*m;
      const vn=(k.vx-d.vx)*nx+(k.vy-d.vy)*ny;
      if(vn<0){const j=-1.9*vn;k.vx+=j*nx;k.vy+=j*ny;k.last=p;
        if(k.hc<=0){const s=Math.min(j,2400);tone(200+s*.3,.08,'triangle',.08+s/9000);if(s>700){spark(k.x-nx*k.r,k.y-ny*k.r,COL[p],Math.min(18,s/90|0),s*.35);shake=Math.max(shake,s/320)}k.hc=.06}}}}
  const sp=Math.hypot(k.vx,k.vy);if(sp>MAXV){k.vx*=MAXV/sp;k.vy*=MAXV/sp}
  if(k.x<k.r){k.x=k.r;if(k.vx<0){k.vx=-k.vx*.92;wall(k)}}else if(k.x>W-k.r){k.x=W-k.r;if(k.vx>0){k.vx=-k.vx*.92;wall(k)}}
  const gl=W/2-GOAL/2,gr=W/2+GOAL/2;
  for(const [end,def,scorer] of [[0,2,1],[H,1,2]]){
    const far=end===0?k.y<k.r:k.y>H-k.r;if(!far)continue;
    const mouth=k.x>gl&&k.x<gr,open=mouth&&!pads[def].shield;
    if(open){post(k,gl,end);post(k,gr,end);
      if(end===0?k.y<0:k.y>H)k.x=clamp(k.x,gl+k.r,gr-k.r);
      if(end===0?k.y<-k.r:k.y>H+k.r)goal(scorer,k)}
    else{k.y=end===0?k.r:H-k.r;const into=end===0?k.vy<0:k.vy>0;if(into){k.vy=-k.vy*.92;wall(k);if(mouth){spark(k.x,end,'#22c55e',10,500);tone(900,.12,'sine',.08,400)}}}
  }
  if(k.dead)return;
  for(const p of [1,2]){const d=pads[p],dx=k.x-d.x,dy=k.y-d.y,L=Math.hypot(dx,dy),m=d.R+k.r;if(L<m&&L>1e-3){d.x=clamp(k.x-dx/L*m,d.R,W-d.R);d.y=p===1?clamp(k.y-dy/L*m,H/2+d.R*.15,H-d.R):clamp(k.y-dy/L*m,d.R,H/2-d.R*.15)}}
}
function puckPuck(a,b){if(a.dead||b.dead)return;const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),m=a.r+b.r;if(L<m&&L>0){const nx=dx/L,ny=dy/L,o=(m-L)/2;a.x-=nx*o;a.y-=ny*o;b.x+=nx*o;b.y+=ny*o;const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(vn<0){a.vx+=vn*nx;a.vy+=vn*ny;b.vx-=vn*nx;b.vy-=vn*ny;wall(a)}}}

function banner(t,sub,col){if(demo)return;banners=banners.filter(b=>b.t>.15);banners.push({t:0,dur:1.3,text:t,sub,col})}
function goal(scorer,k){
  k.dead=true;if(state==='ending')return;
  score[scorer]++;
  const gy=scorer===1?0:H;spark(k.x,gy,COL[scorer],60,900,1.1,8);spark(k.x,gy,'#ffd23f',30,700,1,6);
  shake=22;flash={p:scorer,t:.5};buzz([60,40,90]);
  [523,659,784,1046].forEach((f,i)=>tone(f,.16,'square',.09,0,i*.08));
  if(demo){if(score[scorer]>98)score={1:0,2:0};return}
  const you=S.mode===1;banner('GOAL!',you?(scorer===1?'Nice shot':'CPU scores'):NAME[scorer]+' scores',COL[scorer]);
  if(score[scorer]>=S.target){state='ending';endT=1.5;winner=scorer}
}
function grab(p,o){
  const P=POW[o.type],opp=p===1?2:1;
  if(o.type==='giant')pads[p].giant=8;
  else if(o.type==='shield')pads[p].shield=7;
  else if(o.type==='freeze')pads[opp].frozen=4;
  else{const dir=p===1?-1:1;for(let i=0;i<2&&pucks.length<5;i++){const q=mkPuck(o.x+(i?28:-28),o.y,(i?1:-1)*rnd(250,450),dir*rnd(450,700));q.last=p;pucks.push(q)}}
  spark(o.x,o.y,P.c,36,650,.8,7);tone(300,.3,'sawtooth',.08,1300);buzz(40);
  banner(P.t,(S.mode===1?(p===1?'You':'CPU'):NAME[p])+(o.type==='freeze'?' froze '+(S.mode===1?(p===1?'the CPU':'you'):NAME[opp]):' got '+P.d),P.c);
}

function update(dt){
  for(const p of [1,2]){const d=pads[p];d.giant=Math.max(0,d.giant-dt);d.frozen=Math.max(0,d.frozen-dt);d.shield=Math.max(0,d.shield-dt);d.R+=((d.giant?66:PR)-d.R)*Math.min(1,dt*10)}
  for(const p of [1,2])if(isAI(p))ai(p,dt);
  const N=8,h=dt/N,st={};
  for(const p of [1,2]){const d=pads[p],R=d.R;
    const tx=clamp(d.tx,R,W-R),ty=p===1?clamp(d.ty,H/2+R*.15,H-R):clamp(d.ty,R,H/2-R*.15);
    let mx=isAI(p)?AISPD[demo?1:S.diff]:5000;if(d.frozen)mx=Math.min(mx,330);
    let dx=tx-d.x,dy=ty-d.y;const L=Math.hypot(dx,dy),m=mx*dt;if(L>m){dx*=m/L;dy*=m/L}
    st[p]={x:d.x,y:d.y,dx,dy};d.vx=dx/dt;d.vy=dy/dt}
  for(let i=1;i<=N;i++){
    for(const p of [1,2]){const d=pads[p],s=st[p];d.x+=s.dx/N;d.y+=s.dy/N}
    for(const k of pucks)stepPuck(k,h);
    for(let a=0;a<pucks.length;a++)for(let b=a+1;b<pucks.length;b++)puckPuck(pucks[a],pucks[b]);
  }
  for(const k of pucks){k.hc-=dt;k.trail.push(k.x,k.y);if(k.trail.length>20)k.trail.splice(0,2)}
  pucks=pucks.filter(k=>!k.dead);
  for(const k of pucks){const cx=k.x<PR+k.r+6||k.x>W-PR-k.r-6,cy=k.y<PR+k.r+6||k.y>H-PR-k.r-6;
    if(cx&&cy&&Math.hypot(k.vx,k.vy)<200){k.stuck+=dt;if(k.stuck>.6){k.vx=(k.x<W/2?1:-1)*rnd(550,750);k.vy=(k.y<H/2?1:-1)*rnd(380,520);k.stuck=0;spark(k.x,k.y,'#ffffff',18,380,.5,6);tone(700,.14,'sine',.06,280)}}else k.stuck=0}
  if(!pucks.length&&state==='play'){state='goal';goalTimer=1.2;serveTo=0}
  if(state==='goal'){goalTimer-=dt;if(goalTimer<=0){const last=flash.p||1;serve(last===1?2:1);state='play'}}
  if(state==='ending'){endT-=dt;if(endT<=0)showOver()}
  if(S.pow&&(state==='play')){
    powTimer-=dt;
    if(powTimer<=0&&!pows.length){const types=Object.keys(POW);pows.push({x:rnd(90,W-90),y:H/2+rnd(-.17,.17)*H,type:types[Math.random()*types.length|0],t:0});powTimer=rnd(7,11)}
  }
  for(const o of pows){o.t+=dt;for(const k of pucks)if(!o.gone&&k.last&&Math.hypot(k.x-o.x,k.y-o.y)<k.r+ORB){o.gone=true;grab(k.last,o)}if(o.t>10)o.gone=true}
  pows=pows.filter(o=>!o.gone);
}
function updateFx(dt){
  for(const q of parts){q.t+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=1-3*dt;q.vy*=1-3*dt}
  parts=parts.filter(q=>q.t<q.life);
  for(const b of banners)b.t+=dt;banners=banners.filter(b=>b.t<b.dur);
  shake=Math.max(0,shake-dt*50);flash.t=Math.max(0,flash.t-dt);
}

/* ---------- drawing ---------- */
function circ(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill()}
const angFor=p=>S.mode===2&&!demo?(p===2?Math.PI:0):(land?Math.PI/2:0);
function txt(s,x,y,size,col,ang,outline){ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.font=size+'px Bungee, Impact, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';if(outline){ctx.lineJoin='round';ctx.lineWidth=size*.18;ctx.strokeStyle='#2a1a10';ctx.strokeText(s,0,0)}ctx.fillStyle=col;ctx.fillText(s,0,0);ctx.restore()}
function drawPad(d){
  const R=d.R,x=d.x,y=d.y;
  ctx.fillStyle='rgba(20,30,60,.2)';circ(x+5,y+7,R);
  if(d.giant){ctx.strokeStyle='#ffd23f';ctx.lineWidth=5;ctx.globalAlpha=.5+.4*Math.sin(performance.now()/90);ctx.beginPath();ctx.arc(x,y,R+8,0,6.29);ctx.stroke();ctx.globalAlpha=1}
  ctx.fillStyle=DARK[d.p];circ(x,y,R);ctx.fillStyle=COL[d.p];circ(x,y,R*.86);
  ctx.fillStyle=DARK[d.p];circ(x,y,R*.52);ctx.fillStyle=COL[d.p];circ(x,y,R*.42);
  ctx.fillStyle='rgba(255,255,255,.55)';circ(x-R*.14,y-R*.16,R*.15);
  ctx.lineWidth=3;ctx.strokeStyle='#2a1a10';ctx.beginPath();ctx.arc(x,y,R,0,6.29);ctx.stroke();
  if(d.frozen){ctx.fillStyle='rgba(190,235,255,.62)';circ(x,y,R);ctx.strokeStyle='#fff';ctx.lineWidth=3;for(let i=0;i<3;i++){const a=i*Math.PI/3+performance.now()/900;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*R*.7,y+Math.sin(a)*R*.7);ctx.lineTo(x-Math.cos(a)*R*.7,y-Math.sin(a)*R*.7);ctx.stroke()}}
}
function drawOrb(o){
  const P=POW[o.type],pulse=1+.08*Math.sin(o.t*8),r=ORB*pulse*Math.min(1,o.t*4),x=o.x,y=o.y;
  ctx.globalAlpha=o.t>8.5?.4+.6*(Math.sin(o.t*20)>0):1;
  ctx.fillStyle=P.c;ctx.globalAlpha*=.25;circ(x,y,r*1.7);ctx.globalAlpha=o.t>8.5?ctx.globalAlpha*4:1;
  ctx.fillStyle=P.c;circ(x,y,r);ctx.lineWidth=3;ctx.strokeStyle='#2a1a10';ctx.beginPath();ctx.arc(x,y,r,0,6.29);ctx.stroke();
  ctx.strokeStyle='#2a1a10';ctx.fillStyle='#2a1a10';ctx.lineWidth=3.5;ctx.lineCap='round';const s=r*.5;
  if(o.type==='giant'){ctx.beginPath();ctx.arc(x,y,s,0,6.29);ctx.stroke();circ(x,y,s*.35)}
  else if(o.type==='multi'){circ(x-s*.7,y+s*.4,s*.32);circ(x+s*.7,y+s*.4,s*.32);circ(x,y-s*.55,s*.32)}
  else if(o.type==='shield'){ctx.beginPath();ctx.moveTo(x-s,y-s*.7);ctx.lineTo(x+s,y-s*.7);ctx.lineTo(x+s*.7,y+s*.4);ctx.lineTo(x,y+s);ctx.lineTo(x-s*.7,y+s*.4);ctx.closePath();ctx.stroke()}
  else{for(let i=0;i<3;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*s,y+Math.sin(a)*s);ctx.lineTo(x-Math.cos(a)*s,y-Math.sin(a)*s);ctx.stroke()}}
  ctx.globalAlpha=1;
}
function draw(){
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#241631';ctx.fillRect(0,0,cv.width,cv.height);
  const m=fieldM(),sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
  ctx.setTransform(m[0]*dpr,m[1]*dpr,m[2]*dpr,m[3]*dpr,(m[4]+sx)*dpr,(m[5]+sy)*dpr);
  if(table)ctx.drawImage(table,-RIM,-RIM,W+2*RIM,H+2*RIM);
  if(flash.t>0){ctx.fillStyle=COL[flash.p];ctx.globalAlpha=flash.t*.5;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}
  if(!demo){ctx.globalAlpha=.16;txt(String(score[1]),W/2,H*.72,170,COL[1],angFor(1));txt(String(score[2]),W/2,H*.28,170,COL[2],angFor(2));ctx.globalAlpha=1}
  for(const [p,y] of [[1,H],[2,0]])if(pads[p]&&pads[p].shield){const a=Math.min(1,pads[p].shield)*(.75+.25*Math.sin(performance.now()/80));ctx.globalAlpha=a;ctx.fillStyle='#22c55e';ctx.fillRect(W/2-GOAL/2-6,y-(p===1?10:0),GOAL+12,10);ctx.globalAlpha=a*.25;ctx.fillRect(W/2-GOAL/2,y-(p===1?40:-30)-(p===1?0:30),GOAL,40);ctx.globalAlpha=1}
  for(const o of pows)drawOrb(o);
  for(const k of pucks){const sp=Math.hypot(k.vx,k.vy);if(sp>350){const n=k.trail.length/2;for(let i=0;i<n-1;i++){ctx.globalAlpha=(i/n)*.45*Math.min(1,(sp-350)/900);ctx.fillStyle=k.last?COL[k.last]:'#ffd23f';circ(k.trail[i*2],k.trail[i*2+1],k.r*(.4+.6*i/n))}ctx.globalAlpha=1}}
  for(const k of pucks){ctx.fillStyle='rgba(20,30,60,.22)';circ(k.x+4,k.y+5,k.r);ctx.fillStyle='#26202b';circ(k.x,k.y,k.r);ctx.lineWidth=6;ctx.strokeStyle='#ffd23f';ctx.beginPath();ctx.arc(k.x,k.y,k.r-4,0,6.29);ctx.stroke();ctx.fillStyle='rgba(255,255,255,.35)';circ(k.x-6,k.y-7,4.5)}
  for(const p of [1,2])if(pads[p])drawPad(pads[p]);
  for(const q of parts){ctx.globalAlpha=1-q.t/q.life;ctx.fillStyle=q.col;ctx.fillRect(q.x-q.size/2,q.y-q.size/2,q.size,q.size)}ctx.globalAlpha=1;
  for(const b of banners){
    const t=b.t,pop=t<.25?1+.5*Math.sin((t/.25)*Math.PI)*(1-t/.25)+(t/.25-1)*.6:1,s=Math.max(.2,pop),fade=t>b.dur-.3?(b.dur-t)/.3:1;
    ctx.globalAlpha=fade;
    const spots=S.mode===2?[[1,H*.68],[2,H*.32]]:[[1,H/2]];
    for(const [p,y] of spots){const a=angFor(p),big=land&&S.mode===1?78:60;ctx.save();ctx.translate(W/2,y);ctx.rotate(a);ctx.scale(s,s);txt(b.text,0,-12,big,b.col,0,true);if(b.sub)txt(b.sub,0,big*.62,24,'#2a1a10',0,false);ctx.restore()}
    ctx.globalAlpha=1;
  }
}

/* ---------- loop ---------- */
let lastT=performance.now();
function frame(now){const dt=Math.min(.033,(now-lastT)/1000)||.016;lastT=now;
  if(scene!=='home'&&scene!=='hockey'){requestAnimationFrame(frame);return}
  if(state!=='pause'&&state!=='over')update(dt);updateFx(dt);draw();requestAnimationFrame(frame)}
