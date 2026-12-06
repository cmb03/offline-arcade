const S={snd:1};
let scene='home',xMute=false;
const CORE=['home'];
try{Object.assign(S,JSON.parse(localStorage.getItem('tth-set')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('tth-set',JSON.stringify(S))}catch(e){}};
const rnd=(a,b)=>a+Math.random()*(b-a);
