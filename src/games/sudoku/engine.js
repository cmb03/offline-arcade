/* ---------- generator and solver ---------- */
const BX=[],PEERS=[];
for(let i=0;i<81;i++){const r=i/9|0,c=i%9;BX[i]=(r/3|0)*3+(c/3|0)}
for(let i=0;i<81;i++){const r=i/9|0,c=i%9,s=new Set();for(let k=0;k<9;k++){s.add(r*9+k);s.add(k*9+c)}const br=(r/3|0)*3,bc=(c/3|0)*3;for(let a=0;a<3;a++)for(let b=0;b<3;b++)s.add((br+a)*9+bc+b);s.delete(i);PEERS[i]=[...s]}
const bits=m=>{let n=0;while(m){m&=m-1;n++}return n};
function solve(g,limit,rand){
  const r=Array(9).fill(0),c=Array(9).fill(0),b=Array(9).fill(0),emp=[];
  for(let i=0;i<81;i++){const v=g[i];if(v){const m=1<<v,ri=i/9|0,ci=i%9;if((r[ri]|c[ci]|b[BX[i]])&m)return 0;r[ri]|=m;c[ci]|=m;b[BX[i]]|=m}else emp.push(i)}
  let n=0;
  const rec=()=>{
    let best=-1,bm=0,bc=10;
    for(const i of emp){if(g[i])continue;const m=~(r[i/9|0]|c[i%9]|b[BX[i]])&0x3FE,k=bits(m);if(k<bc){bc=k;best=i;bm=m;if(k<2)break}}
    if(best<0){n++;return}if(!bc)return;
    const ri=best/9|0,ci=best%9,bi=BX[best],ds=[1,2,3,4,5,6,7,8,9];
    if(rand)for(let k=8;k>0;k--){const j=Math.random()*(k+1)|0;[ds[k],ds[j]]=[ds[j],ds[k]]}
    for(const v of ds){if(!(bm&(1<<v)))continue;const m=1<<v;g[best]=v;r[ri]|=m;c[ci]|=m;b[bi]|=m;rec();if(n>=limit)return;g[best]=0;r[ri]&=~m;c[ci]&=~m;b[bi]&=~m}
  };
  rec();return n;
}
function makePuzzle(lvl){
  const sol=Array(81).fill(0);solve(sol,1,true);
  const p=sol.slice(),target=[40,32,25][lvl],order=[...Array(81).keys()];
  for(let k=80;k>0;k--){const j=Math.random()*(k+1)|0;[order[k],order[j]]=[order[j],order[k]]}
  let givens=81;
  for(const i of order){if(givens<=target)break;const v=p[i];p[i]=0;if(solve(p.slice(),2,false)!==1)p[i]=v;else givens--}
  return{p,sol};
}
