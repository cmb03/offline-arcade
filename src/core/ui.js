/* ---------- UI ---------- */
const OPEN={};let onShow=null;
function show(id){if(onShow)onShow(id);for(const g of ARC.reg){$(g.menu).classList.toggle('hide',g.menu!==id);$(g.screen).classList.toggle('hide',scene!==g.scene)}}
const segU=[];
function seg(id,key,cb){const el=$(id),upd=()=>el.querySelectorAll('button').forEach(b=>b.classList.toggle('on',String(S[key])===b.dataset.v));upd();segU.push(upd);el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S[key]=+b.dataset.v;upd();save();ac();if(cb)cb()})}
