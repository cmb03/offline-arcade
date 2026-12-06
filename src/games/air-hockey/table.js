let state='menu',demo=true,pucks=[],pads={},pows=[],parts=[],banners=[],score={1:0,2:0};
let shake=0,powTimer=6,goalTimer=0,serveTo=1,endT=0,winner=0,aiT={1:0,2:0},flash={p:0,t:0};

function mkPad(p){const y=p===1?H*.84:H*.16;return{p,x:W/2,y,tx:W/2,ty:y,vx:0,vy:0,R:PR,giant:0,frozen:0,shield:0}}
function mkPuck(x,y,vx=0,vy=0){return{x,y,vx,vy,r:PK,last:0,trail:[],hc:0,dead:false,stuck:0}}
function newMatch(){score={1:0,2:0};pads={1:mkPad(1),2:mkPad(2)};pucks=[];pows=[];parts=[];banners=[];powTimer=rnd(5,8);serve(Math.random()<.5?1:2);ptrs.clear()}
function serve(p){pucks.push(mkPuck(W/2+rnd(-60,60),p===1?H*.66:H*.34))}

/* ---------- layout ---------- */
function resize(){
  dpr=Math.min(window.devicePixelRatio||1,2);SW=innerWidth;SH=innerHeight;
  cv.width=Math.round(SW*dpr);cv.height=Math.round(SH*dpr);
  land=SW>SH;const sh=Math.min(SW,SH),lg=Math.max(SW,SH),oldH=H;
  H=clamp((lg/sh)*(W+2*RIM)-2*RIM,W*1.3,W*2);
  sc=Math.min(sh/(W+2*RIM),lg/(H+2*RIM));
  if(land){ox=(SW-H*sc)/2;oy=(SH-W*sc)/2}else{ox=(SW-W*sc)/2;oy=(SH-H*sc)/2}
  const k=H/oldH;for(const o of [...pucks,...pows,...Object.values(pads)]){o.y*=k;if('ty' in o)o.ty*=k}
  buildTable();
  const b=$('pause');
  if(land){b.style.left=(ox+H*sc/2-22)+'px';b.style.top=Math.max(4,oy-RIM*sc/2-22)+'px'}
  else{b.style.top=(oy+H*sc/2-22)+'px';b.style.left=Math.max(4,ox-RIM*sc/2-22)+'px'}
}
const fieldM=()=>land?[0,-sc,sc,0,ox,oy+W*sc]:[sc,0,0,sc,ox,oy];
const toField=(sx,sy)=>land?{x:W-(sy-oy)/sc,y:(sx-ox)/sc}:{x:(sx-ox)/sc,y:(sy-oy)/sc};
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function buildTable(){
  const k=sc*dpr,c=document.createElement('canvas');
  c.width=Math.ceil((W+2*RIM)*k);c.height=Math.ceil((H+2*RIM)*k);
  const g=c.getContext('2d');g.scale(k,k);g.translate(RIM,RIM);
  rr(g,-RIM+2,-RIM+2,W+2*RIM-4,H+2*RIM-4,34);
  const rg=g.createLinearGradient(-RIM,0,W+RIM,0);rg.addColorStop(0,'#ff8c2e');rg.addColorStop(.5,'#ff7a1a');rg.addColorStop(1,'#e86300');
  g.fillStyle=rg;g.fill();g.lineWidth=4;g.strokeStyle='#2a1a10';g.stroke();
  rr(g,-RIM+7,-RIM+7,W+2*RIM-14,H+2*RIM-14,28);g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=2.5;g.stroke();
  rr(g,0,0,W,H,16);const lg=g.createLinearGradient(0,0,W,H);lg.addColorStop(0,'#f8fcff');lg.addColorStop(1,'#d9e6f1');
  g.fillStyle=lg;g.fill();g.lineWidth=3;g.strokeStyle='#c24e00';g.stroke();
  g.save();rr(g,0,0,W,H,16);g.clip();
  g.fillStyle='rgba(40,70,110,.15)';
  for(let y=13,r=0;y<H;y+=26,r++)for(let x=13+(r%2)*13;x<W;x+=26){g.beginPath();g.arc(x,y,2.2,0,6.29);g.fill()}
  for(const [y,p,a0] of [[H,1,Math.PI],[0,2,0]]){
    g.beginPath();g.arc(W/2,y,GOAL*.78,a0,a0+Math.PI);g.fillStyle=COL[p];g.globalAlpha=.08;g.fill();
    g.globalAlpha=.6;g.lineWidth=5;g.strokeStyle=COL[p];g.stroke();g.globalAlpha=1}
  g.strokeStyle='#e8344a';g.lineWidth=6;g.beginPath();g.moveTo(0,H/2);g.lineTo(W,H/2);g.stroke();
  g.lineWidth=4;g.beginPath();g.arc(W/2,H/2,92,0,6.29);g.stroke();
  g.fillStyle='#e8344a';g.beginPath();g.arc(W/2,H/2,10,0,6.29);g.fill();
  g.restore();
  g.fillStyle='#1a1020';rr(g,W/2-GOAL/2,-RIM+3,GOAL,RIM,7);g.fill();rr(g,W/2-GOAL/2,H-3,GOAL,RIM,7);g.fill();
  table=c;
}
