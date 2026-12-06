const S={mode:1,diff:1,target:7,pow:1,snd:1};
let scene='home',xMute=false;
const CORE=['home','hockey'];
try{Object.assign(S,JSON.parse(localStorage.getItem('tth-set')||'{}'))}catch(e){}
let rec={w:0,l:0};try{rec=JSON.parse(localStorage.getItem('tth-rec'))||rec}catch(e){}
const save=()=>{try{localStorage.setItem('tth-set',JSON.stringify(S));localStorage.setItem('tth-rec',JSON.stringify(rec))}catch(e){}};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a);
