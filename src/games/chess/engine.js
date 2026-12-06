/* ---------- rules engine ---------- */
const KN=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]],KG=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]],BD=[[-1,-1],[-1,1],[1,-1],[1,1]],RD=[[-1,0],[1,0],[0,-1],[0,1]],QD=BD.concat(RD);
const isW=p=>p!==''&&p===p.toUpperCase(),sideOf=p=>p===''?'':isW(p)?'w':'b',inb=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const VAL={P:100,N:320,B:330,R:500,Q:900,K:0};
const PST={
P:[0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0],
N:[-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
B:[-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
R:[0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0],
Q:[-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
K:[-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20]};
function initSt(){const back='rnbqkbnr',b=Array(64).fill('');for(let c=0;c<8;c++){b[c]=back[c];b[8+c]='p';b[48+c]='P';b[56+c]=back[c].toUpperCase()}return{b,t:'w',cs:'KQkq',ep:-1,hm:0}}
function attacked(b,sq,by){
  const r=sq>>3,c=sq&7,w=by==='w',pr=w?r+1:r-1,P=w?'P':'p',N=w?'N':'n',K=w?'K':'k',B=w?'B':'b',R=w?'R':'r',Q=w?'Q':'q';
  if(pr>=0&&pr<8){if(c>0&&b[pr*8+c-1]===P)return true;if(c<7&&b[pr*8+c+1]===P)return true}
  for(const [dr,dc] of KN){const rr=r+dr,cc=c+dc;if(inb(rr,cc)&&b[rr*8+cc]===N)return true}
  for(const [dr,dc] of KG){const rr=r+dr,cc=c+dc;if(inb(rr,cc)&&b[rr*8+cc]===K)return true}
  for(const [dr,dc] of BD){let rr=r+dr,cc=c+dc;while(inb(rr,cc)){const p=b[rr*8+cc];if(p){if(p===B||p===Q)return true;break}rr+=dr;cc+=dc}}
  for(const [dr,dc] of RD){let rr=r+dr,cc=c+dc;while(inb(rr,cc)){const p=b[rr*8+cc];if(p){if(p===R||p===Q)return true;break}rr+=dr;cc+=dc}}
  return false;
}
const other=t=>t==='w'?'b':'w';
const kingSq=(b,t)=>b.indexOf(t==='w'?'K':'k');
const inCheck=st=>attacked(st.b,kingSq(st.b,st.t),other(st.t));
function pseudo(st){
  const ms=[],b=st.b,t=st.t,o=other(t);
  for(let i=0;i<64;i++){const p=b[i];if(!p||sideOf(p)!==t)continue;const r=i>>3,c=i&7,U=p.toUpperCase();
    const add=(to,x)=>{ms.push({f:i,t:to,p,cap:b[to],pr:'',ep:false,cs:'',...x})};
    if(U==='P'){const d=t==='w'?-1:1,r1=r+d,last=t==='w'?0:7,start=t==='w'?6:1;
      const pawn=(to,x)=>{if(r1===last)for(const q of 'QRBN')add(to,{...x,pr:t==='w'?q:q.toLowerCase()});else add(to,x)};
      if(r1>=0&&r1<8){
        if(!b[r1*8+c]){pawn(r1*8+c);if(r===start&&!b[(r+2*d)*8+c])add((r+2*d)*8+c)}
        for(const dc of [-1,1]){const cc=c+dc;if(cc<0||cc>7)continue;const to=r1*8+cc;
          if(b[to]&&sideOf(b[to])===o)pawn(to);else if(to===st.ep)add(to,{ep:true,cap:t==='w'?'p':'P'})}}
    }else if(U==='N'||U==='K'){
      for(const [dr,dc] of U==='N'?KN:KG){const rr=r+dr,cc=c+dc;if(!inb(rr,cc))continue;const to=rr*8+cc;if(!b[to]||sideOf(b[to])===o)add(to)}
      if(U==='K'){const home=t==='w'?60:4;
        if(i===home&&!attacked(b,i,o)){
          const k=t==='w'?'K':'k',q=t==='w'?'Q':'q',rk=t==='w'?'R':'r';
          if(st.cs.includes(k)&&b[home+3]===rk&&!b[home+1]&&!b[home+2]&&!attacked(b,home+1,o)&&!attacked(b,home+2,o))add(home+2,{cs:k});
          if(st.cs.includes(q)&&b[home-4]===rk&&!b[home-1]&&!b[home-2]&&!b[home-3]&&!attacked(b,home-1,o)&&!attacked(b,home-2,o))add(home-2,{cs:q});
        }}
    }else{
      for(const [dr,dc] of U==='B'?BD:U==='R'?RD:QD){let rr=r+dr,cc=c+dc;while(inb(rr,cc)){const to=rr*8+cc;if(!b[to])add(to);else{if(sideOf(b[to])===o)add(to);break}rr+=dr;cc+=dc}}
    }
  }
  return ms;
}
function make(st,m){
  const b=st.b.slice();b[m.t]=m.pr||m.p;b[m.f]='';
  if(m.ep)b[m.t+(st.t==='w'?8:-8)]='';
  if(m.cs==='K'){b[61]='R';b[63]=''}else if(m.cs==='Q'){b[59]='R';b[56]=''}else if(m.cs==='k'){b[5]='r';b[7]=''}else if(m.cs==='q'){b[3]='r';b[0]=''}
  let cs=st.cs;if(m.p==='K')cs=cs.replace(/[KQ]/g,'');if(m.p==='k')cs=cs.replace(/[kq]/g,'');
  for(const [sq,f] of [[63,'K'],[56,'Q'],[7,'k'],[0,'q']])if(m.f===sq||m.t===sq)cs=cs.replace(f,'');
  const U=m.p.toUpperCase();
  return{b,t:other(st.t),cs,ep:U==='P'&&Math.abs(m.t-m.f)===16?(m.f+m.t)/2:-1,hm:U==='P'||m.cap?0:st.hm+1};
}
const legal=st=>pseudo(st).filter(m=>{const n=make(st,m);return!attacked(n.b,kingSq(n.b,st.t),n.t)});
function evalSt(st){let v=0;const b=st.b;for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const U=p.toUpperCase();if(isW(p))v+=VAL[U]+PST[U][i];else v-=VAL[U]+PST[U][(7-(i>>3))*8+(i&7)]}return st.t==='w'?v:-v}
const mscore=m=>(m.cap?VAL[m.cap.toUpperCase()]*10-VAL[m.p.toUpperCase()]:0)+(m.pr?8000:0);
let nodes=0,deadline=0,stop=false;
function qs(st,a,bt,d){
  if((++nodes&1023)===0&&Date.now()>deadline)stop=true;if(stop)return 0;
  const sp=evalSt(st);if(sp>=bt)return sp;if(sp>a)a=sp;if(d<=0)return a;
  const ms=pseudo(st).filter(m=>m.cap||m.pr).sort((x,y)=>mscore(y)-mscore(x));
  for(const m of ms){const n=make(st,m);if(attacked(n.b,kingSq(n.b,st.t),n.t))continue;const v=-qs(n,-bt,-a,d-1);if(stop)return 0;if(v>=bt)return v;if(v>a)a=v}
  return a;
}
function ab(st,d,a,bt,ply){
  if((++nodes&1023)===0&&Date.now()>deadline)stop=true;if(stop)return 0;
  if(d<=0)return qs(st,a,bt,4);
  const ms=pseudo(st).sort((x,y)=>mscore(y)-mscore(x));let best=-1e9,any=false;
  for(const m of ms){const n=make(st,m);if(attacked(n.b,kingSq(n.b,st.t),n.t))continue;any=true;
    const v=-ab(n,d-1,-bt,-a,ply+1);if(stop)return 0;if(v>best)best=v;if(v>a)a=v;if(a>=bt)break}
  if(!any)return inCheck(st)?-100000+ply:0;
  return best;
}
function choose(st,lvl){
  const root=legal(st).sort((x,y)=>mscore(y)-mscore(x));if(root.length<2)return root[0];
  nodes=0;stop=false;
  if(lvl===0){deadline=Date.now()+400;let best=root[0],bv=-1e9;for(const m of root){const v=-qs(make(st,m),-1e9,1e9,2)+Math.random()*140;if(v>bv){bv=v;best=m}}return best}
  const maxD=lvl===1?2:4,noise=lvl===1?12:3;deadline=Date.now()+(lvl===1?700:1500);
  let best=root[0];
  for(let d=1;d<=maxD;d++){let a=-1e9,bm=null;
    for(const m of root){const v=-ab(make(st,m),d-1,-1e9,-a+noise,1)+Math.random()*noise;if(stop)break;if(!bm||v>a){a=v;bm=m}}
    if(stop)break;best=bm;root.sort((x,y)=>(y===bm)-(x===bm));if(Date.now()>deadline)break}
  return best;
}
const key=st=>st.b.map(x=>x||'.').join('')+st.t+st.cs+st.ep;
function lowMaterial(b){const rest=b.filter(p=>p&&p.toUpperCase()!=='K');return!rest.length||(rest.length===1&&'NBnb'.includes(rest[0]))}
const sqName=i=>'abcdefgh'[i&7]+(8-(i>>3));
