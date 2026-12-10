/* ---------- UI ---------- */
const OPEN={};let onShow=null;
function show(id){if(onShow)onShow(id);for(const o of ['menu','paused','over','tmenu','dmenu'])$(o).classList.toggle('hide',o!==id);$('ttt').classList.toggle('hide',scene!=='ttt');$('dom').classList.toggle('hide',scene!=='dom');for(const g of ARC.reg){$(g.menu).classList.toggle('hide',g.menu!==id);$(g.screen).classList.toggle('hide',scene!==g.scene)}$('pause').style.display=!id&&scene==='hockey'?'block':'none'}
function recLine(){const n=rec.w+rec.l;$('rec').textContent=n?`Your record vs CPU: ${rec.w} win${rec.w===1?'':'s'}, ${rec.l} loss${rec.l===1?'':'es'}`:''}
const segU=[];
function seg(id,key,cb){const el=$(id),upd=()=>el.querySelectorAll('button').forEach(b=>b.classList.toggle('on',String(S[key])===b.dataset.v));upd();segU.push(upd);el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S[key]=+b.dataset.v;upd();save();ac();if(cb)cb()})}
