/* ---------- rules engine ---------- */
const ok=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const dirs=p=>Math.abs(p)===2?[[-1,-1],[-1,1],[1,-1],[1,1]]:p>0?[[-1,-1],[-1,1]]:[[1,-1],[1,1]];
const crownRow=p=>p>0?0:7;
function initB(){const b=Array(64).fill(0);for(let r=0;r<8;r++)for(let c=0;c<8;c++)if((r+c)%2===1){if(r<3)b[r*8+c]=-1;else if(r>4)b[r*8+c]=1}return b}
function jumps(b,p,out,path,caps){
  const at=path[path.length-1],r=at>>3,c=at&7;let any=false;
  for(const [dr,dc] of dirs(p)){
    const lr=r+2*dr,lc=c+2*dc;if(!ok(lr,lc))continue;
    const m=(r+dr)*8+c+dc,l=lr*8+lc;
    if(b[m]*p<0&&!caps.includes(m)&&b[l]===0){
      any=true;const np=path.concat(l),nc=caps.concat(m);
      if(Math.abs(p)===1&&lr===crownRow(p))out.push({path:np,caps:nc,crown:true});
      else if(!jumps(b,p,out,np,nc))out.push({path:np,caps:nc,crown:false});
    }
  }
  return any;
}
function gen(b,s){
  const caps=[],steps=[];
  for(let i=0;i<64;i++){const p=b[i];if(p*s<=0)continue;
    const bb=b.slice();bb[i]=0;jumps(bb,p,caps,[i],[]);
    const r=i>>3,c=i&7;
    for(const [dr,dc] of dirs(p)){const nr=r+dr,nc=c+dc;if(ok(nr,nc)&&b[nr*8+nc]===0)steps.push({path:[i,nr*8+nc],caps:[],crown:Math.abs(p)===1&&nr===crownRow(p)})}}
  return caps.length&&S.ckf?caps:caps.concat(steps);
}
function apply(b,m){const nb=b.slice(),f=m.path[0],t=m.path[m.path.length-1];let p=nb[f];nb[f]=0;for(const c of m.caps)nb[c]=0;if(m.crown)p=p>0?2:-2;nb[t]=p;return nb}
function ev(b,s){let v=0;for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const r=i>>3,c=i&7,man=Math.abs(p)===1;let x=man?100:175;
  if(man){x+=(p>0?7-r:r)*4;if(r===(p>0?7:0))x+=8}if(c>1&&c<6&&r>1&&r<6)x+=6;v+=p>0?x:-x}return v*s}
function nega(b,s,d,a,bt){const ms=gen(b,s);if(!ms.length)return -10000-d;if(!d)return ev(b,s);
  ms.sort((x,y)=>y.caps.length-x.caps.length);let best=-1e9;
  for(const m of ms){const v=-nega(apply(b,m),-s,d-1,-bt,-a);if(v>best)best=v;if(v>a)a=v;if(a>=bt)break}return best}
function pick(b,s,lvl){const ms=gen(b,s);if(!ms.length)return null;const d=[1,4,6][lvl],noise=[70,10,2][lvl];let best=null,bv=-1e9;
  for(const m of ms){const v=-nega(apply(b,m),-s,d-1,-1e9,1e9)+Math.random()*noise;if(v>bv){bv=v;best=m}}return best}
