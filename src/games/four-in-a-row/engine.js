/* ---------- rules and CPU ---------- */
const ORD=[3,2,4,1,5,0,6],DIRS=[[0,1],[1,0],[1,1],[1,-1]];
function drop(b,h,c,p){const r=5-h[c];b[r*7+c]=p;h[c]++;return r}
function undrop(b,h,c){h[c]--;b[(5-h[c])*7+c]=0}
function lineAt(b,r,c,p){for(const [dr,dc] of DIRS){const cells=[r*7+c];for(const s of [1,-1]){let rr=r+dr*s,cc=c+dc*s;while(rr>=0&&rr<6&&cc>=0&&cc<7&&b[rr*7+cc]===p){cells.push(rr*7+cc);rr+=dr*s;cc+=dc*s}}if(cells.length>=4)return cells}return null}
const WIN=[];for(let r=0;r<6;r++)for(let c=0;c<7;c++)for(const [dr,dc] of DIRS){const er=r+3*dr,ec=c+3*dc;if(er>=0&&er<6&&ec>=0&&ec<7)WIN.push([0,1,2,3].map(k=>(r+k*dr)*7+c+k*dc))}
function ev(b,p){const o=3-p;let s=0;for(let r=0;r<6;r++){const v=b[r*7+3];if(v===p)s+=6;else if(v===o)s-=6}
  for(const w of WIN){let m=0,n=0;for(const i of w){if(b[i]===p)m++;else if(b[i]===o)n++}
    if(!n){if(m===3)s+=50;else if(m===2)s+=10}else if(!m){if(n===3)s-=60;else if(n===2)s-=10}}return s}
let nodes=0,deadline=0,stop=false;
function nega(b,h,p,d,a,bt,ply){
  if((++nodes&2047)===0&&Date.now()>deadline)stop=true;if(stop)return 0;
  for(const c of ORD){if(h[c]>=6)continue;const r=drop(b,h,c,p),w=lineAt(b,r,c,p);undrop(b,h,c);if(w)return 100000-ply}
  if(!d)return ev(b,p);
  let best=-1e9,any=false;
  for(const c of ORD){if(h[c]>=6)continue;any=true;drop(b,h,c,p);const v=-nega(b,h,3-p,d-1,-bt,-a,ply+1);undrop(b,h,c);if(stop)return 0;if(v>best)best=v;if(v>a)a=v;if(a>=bt)break}
  return any?best:0;
}
function choose(p,lvl){
  const b=G.b.slice(),h=G.h.slice(),cols=ORD.filter(c=>h[c]<6);
  const wins=(c,q)=>{const r=drop(b,h,c,q),w=lineAt(b,r,c,q);undrop(b,h,c);return!!w};
  if(lvl===0){if(Math.random()<.7){const w=cols.find(c=>wins(c,p));if(w!=null)return w}
    if(Math.random()<.5){const k=cols.find(c=>wins(c,3-p));if(k!=null)return k}
    if(Math.random()<.35)return cols[Math.random()*cols.length|0]}
  const maxD=[2,5,14][lvl],noise=[40,4,.5][lvl];deadline=Date.now()+[300,500,1300][lvl];nodes=0;stop=false;
  let best=cols[0];
  for(let d=1;d<=maxD;d++){let a=-1e9,bv=-1e9,bm=null;
    for(const c of [best,...cols.filter(x=>x!==best)]){const r=drop(b,h,c,p);const v=(lineAt(b,r,c,p)?100000:-nega(b,h,3-p,d-1,-1e9,-a,1))+Math.random()*noise;undrop(b,h,c);if(stop)break;if(v>bv){bv=v;bm=c}if(v>a)a=v}
    if(stop)break;best=bm;if(bv>50000||Date.now()>deadline)break}
  return best;
}
