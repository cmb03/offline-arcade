/* Offline Arcade: Sudoku (self-contained; plugs in through window.ARC) */
(()=>{
const A=window.ARC;if(!A)return;
const $=A.$,S=A.S;
if(S.sdl==null)S.sdl=1;if(S.sdm==null)S.sdm=1;if(!S.sdBest)S.sdBest={};

document.head.insertAdjacentHTML('beforeend',`<style>
{{> games/sudoku/style.css}}
</style>`);

const IC={
 undo:'<path d="M7 5L3 9l4 4M3.5 9H13a5 5 0 010 10H9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
 erase:'<path d="M14 4l6 6-9 9H6l-3-3zM9 9l6 6M11 19h9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
 pencil:'<path d="M4 20l1.5-5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
 hint:'<path d="M9 17h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
 notes:'<g fill="currentColor"><circle cx="6" cy="6" r="1.8"/><circle cx="12" cy="6" r="1.8"/><circle cx="18" cy="6" r="1.8"/><circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/><circle cx="6" cy="18" r="1.8"/><circle cx="12" cy="18" r="1.8"/><circle cx="18" cy="18" r="1.8"/></g>'};
const ic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const LV=['Easy','Medium','Hard'];

document.querySelector('#home .card').insertAdjacentHTML('beforeend',`{{> games/sudoku/tile.html}}`);

document.body.insertAdjacentHTML('beforeend',`
{{> games/sudoku/markup.html}}`);
A.reg.push({scene:'sd',menu:'sdmenu',screen:'sd'});

{{> games/sudoku/engine.js}}

/* ---------- game state ---------- */
const G={p:null,sol:null,v:null,n:null,lvl:1,sel:-1,pen:false,hist:[],err:0,hints:0,el:0,done:false,live:false,run:false,demo:false,timer:0,last:-1};
const D={p:null,sol:null,v:null,timer:0};
const fmt=s=>`${s/60|0}:${String(s%60|0).padStart(2,'0')}`;
function load(pz,lvl){G.p=pz.p;G.sol=pz.sol;G.v=pz.p.slice();G.n=Array(81).fill(0);G.lvl=lvl;G.sel=-1;G.hist=[];G.err=0;G.hints=0;G.el=0;G.done=false;G.last=-1}
function persist(){try{S.sdSave=G.live&&!G.done?{p:G.p,sol:G.sol,v:G.v,n:G.n,lvl:G.lvl,el:G.el|0,err:G.err,hints:G.hints}:null;A.save()}catch(e){}}
function snap(){G.hist.push({v:G.v.slice(),n:G.n.slice()});if(G.hist.length>300)G.hist.shift()}
const cand=(v,i)=>{let m=0x3FE;for(const j of PEERS[i])if(v[j])m&=~(1<<v[j]);return m};
function place(i,d){
  G.v[i]=d;G.n[i]=0;G.last=i;
  if(d===G.sol[i]){for(const j of PEERS[i])G.n[j]&=~(1<<d);A.tone(560+d*30,.07,'triangle',.11)}
  else{G.err++;if(S.sdm){A.tone(160,.14,'square',.06);A.buzz(30)}else A.tone(560+d*30,.07,'triangle',.11)}
  checkDone();
}
function checkDone(){
  if(G.v.every((x,i)=>x===G.sol[i])){
    G.done=true;G.run=false;G.sel=-1;persist();render();
    const best=S.sdBest[G.lvl],t=G.el|0,rec=!G.hints&&(!best||t<best);if(rec){S.sdBest[G.lvl]=t;A.save()}
    $('sdoWhy').textContent=`${LV[G.lvl]} puzzle in ${fmt(t)}`+(G.err?` · ${G.err} mistake${G.err>1?'s':''}`:'')+(G.hints?` · ${G.hints} hint${G.hints>1?'s':''}`:'');
    $('sdoBest').textContent=G.hints?'Hints were used, so this one doesn’t count toward your best time.':rec&&best?'New best time!':rec?'Your first '+LV[G.lvl].toLowerCase()+' solve without hints!':`Best: ${fmt(best)}`;
    setTimeout(()=>{$('sdover').classList.remove('hide');A.confetti();A.buzz([40,40,80]);[523,659,784,1046,1318].forEach((f,k)=>A.tone(f,.18,'square',.09,0,k*.09))},500);
  }
}
function digit(d){
  if(!G.run||G.done)return;A.ac();const i=G.sel;if(i<0||G.p[i])return;
  if(G.pen){if(G.v[i])return;snap();G.n[i]^=1<<d;A.tone(900,.03,'square',.03)}
  else{snap();if(G.v[i]===d){G.v[i]=0;G.last=-1}else place(i,d)}
  persist();render();
}
function erase(){if(!G.run||G.done)return;A.ac();const i=G.sel;if(i<0||G.p[i]||(!G.v[i]&&!G.n[i]))return;snap();G.v[i]=0;G.n[i]=0;G.last=-1;persist();render()}
function hint(){
  if(!G.run||G.done)return;A.ac();
  let i=G.sel;if(i<0||G.p[i]||G.v[i]===G.sol[i]){const open=[...Array(81).keys()].filter(k=>G.v[k]!==G.sol[k]);if(!open.length)return;i=open[Math.random()*open.length|0]}
  snap();G.hints++;G.sel=i;G.v[i]=G.sol[i];G.n[i]=0;G.last=i;for(const j of PEERS[i])G.n[j]&=~(1<<G.sol[i]);A.tone(740,.12,'sine',.08,1100);checkDone();persist();render();
}
function fillNotes(){if(!G.run||G.done)return;A.ac();snap();for(let i=0;i<81;i++)if(!G.v[i])G.n[i]=cand(G.v,i);A.tone(700,.1,'sine',.06,1000);persist();render()}
function undo(){if(!G.run||G.done||!G.hist.length)return;A.ac();const h=G.hist.pop();G.v=h.v;G.n=h.n;G.last=-1;A.tone(520,.1,'triangle',.07,260);persist();render()}
function render(){
  const demo=G.demo&&D.v,v=demo?D.v:G.v,p=demo?D.p:G.p,sol=demo?D.sol:G.sol;
  if(!v)return;
  const sel=demo?-1:G.sel,sv=sel>=0?v[sel]:0,bd=$('sdBoard');let h='';
  for(let i=0;i<81;i++){const r=i/9|0,c=i%9,x=v[i],g=!!p[i],peer=sel>=0&&(PEERS[sel].includes(i)),same=sv&&x===sv;
    const err=!demo&&S.sdm&&x&&!g&&x!==sol[i];
    let cls='sd-c'+(c%3===2&&c<8?' br':'')+(r%3===2&&r<8?' bb':'')+(g?' g':'')+(i===sel?' sel':same?' same':peer?' peer':'')+(err?' err':'')+((demo?D.last:G.last)===i?' pop':'');
    let inner=x?String(x):'';
    if(!x&&!demo&&G.n[i]){inner='<span class="sd-n">';for(let d=1;d<=9;d++)inner+=`<span${sv===d&&G.n[i]&(1<<d)?' class="hl"':''}>${G.n[i]&(1<<d)?d:''}</span>`;inner+='</span>'}
    h+=`<button class="${cls}" data-i="${i}" aria-label="Row ${r+1} column ${c+1}${x?', '+x:', empty'}">${inner}</button>`}
  bd.innerHTML=h;bd.style.setProperty('--cs',(bd.clientWidth/9)+'px');
  if(demo){$('sdLvl').textContent='Demo';$('sdTime').textContent='–';$('sdErr').textContent='0';return}
  const cnt=Array(10).fill(0);for(let i=0;i<81;i++)if(v[i]&&v[i]===sol[i])cnt[v[i]]++;
  $('sdPad').classList.toggle('pen',G.pen);
  $('sdPad').innerHTML=[1,2,3,4,5,6,7,8,9].map(d=>`<button class="sd-k${cnt[d]>=9?' done':''}" data-d="${d}" aria-label="${d}${G.pen?' pencil':''}">${d}<small>${9-cnt[d]||''}</small></button>`).join('');
  $('sdPen').classList.toggle('on',G.pen);$('sdPenL').textContent=G.pen?'Pencil on':'Pencil off';
  $('sdUndo').disabled=!G.hist.length||G.done;
  $('sdLvl').textContent=LV[G.lvl]+(G.done?' · solved':!S.sdm&&G.v.every(x=>x)?': not quite right':'');$('sdTime').textContent=fmt(G.el);$('sdErr').textContent=G.err;$('sdErrWrap').style.visibility=S.sdm?'visible':'hidden';
}
setInterval(()=>{if(G.run&&!G.done&&A.getScene()==='sd'&&!document.hidden){G.el++;$('sdTime').textContent=fmt(G.el);if(G.el%15===0)persist()}},1000);

/* ---------- demo behind the menu ---------- */
function demoStep(){
  if(!G.demo||A.getScene()!=='sd')return;
  if(!D.v||D.v.every(x=>x)){const pz=makePuzzle(0);D.p=pz.p;D.sol=pz.sol;D.v=pz.p.slice();D.last=-1}
  else{const open=[...Array(81).keys()].filter(i=>!D.v[i]);const i=open[Math.random()*open.length|0];D.v[i]=D.sol[i];D.last=i}
  render();D.timer=setTimeout(demoStep,D.v.every(x=>x)?1800:280);
}
function stopDemo(){G.demo=false;clearTimeout(D.timer)}

/* ---------- menus ---------- */
function bestLine(){const b=S.sdBest||{},parts=LV.map((n,k)=>b[k]?`${n} ${fmt(b[k])}`:'').filter(Boolean);$('sdBestL').textContent=parts.length?'Best times: '+parts.join(' · '):''}
function openMenu(){
  G.run=false;persist();A.segU.forEach(f=>f());for(const o of ['sdover','sdrules'])$(o).classList.add('hide');
  if(G.done)G.live=false;
  $('sdResume').classList.toggle('hide',!G.live);
  if(!G.live&&!G.demo){G.demo=true;A.mute(true);demoStep()}else A.mute(G.demo);
  bestLine();A.show('sdmenu');render();
}
function newPuzzle(){
  A.ac();stopDemo();A.mute(false);$('sdLvl').textContent='Making a puzzle…';
  setTimeout(()=>{load(makePuzzle(S.sdl),S.sdl);G.live=true;G.run=true;G.pen=false;$('sdover').classList.add('hide');A.show(null);render();persist();A.tone(440,.1,'square',.08);A.tone(880,.15,'square',.08,0,.1)},30);
}
$('sdBoard').addEventListener('click',e=>{const q=e.target.closest('.sd-c');if(!q||!G.run||G.done)return;A.ac();const i=+q.dataset.i;G.sel=G.sel===i?-1:i;G.last=-1;render()});
$('sdPad').addEventListener('click',e=>{const k=e.target.closest('.sd-k');if(k)digit(+k.dataset.d)});
$('sdUndo').onclick=undo;$('sdErase').onclick=erase;$('sdHint').onclick=hint;$('sdFill').onclick=fillNotes;
$('sdPen').onclick=()=>{A.ac();G.pen=!G.pen;A.tone(G.pen?880:660,.05,'square',.05);render()};
A.seg('sdl','sdl');A.seg('sdm','sdm',()=>render());A.seg('sdsnd','snd');
$('sdNew').onclick=newPuzzle;$('sdoNew').onclick=newPuzzle;
$('sdResume').onclick=()=>{A.ac();stopDemo();A.mute(false);G.run=true;G.last=-1;A.show(null);render()};
$('sdMenuBtn').onclick=openMenu;$('sdoMenu').onclick=openMenu;
$('sdHome').onclick=()=>{G.run=false;stopDemo();A.mute(false);persist();A.setScene('home');A.show('home')};
$('sdHowM').onclick=$('sdRulesBtn').onclick=()=>$('sdrules').classList.remove('hide');
$('sdRulesOk').onclick=()=>$('sdrules').classList.add('hide');
$('pickSd').onclick=()=>{A.ac();A.setScene('sd');openMenu()};
document.addEventListener('keydown',e=>{
  if(A.getScene()!=='sd'||!G.run||G.done)return;
  if(/^[1-9]$/.test(e.key))digit(+e.key);
  else if(e.key==='Backspace'||e.key==='Delete'||e.key==='0')erase();
  else if(e.key==='p'||e.key==='n'){G.pen=!G.pen;render()}
  else if(e.key==='z'&&(e.metaKey||e.ctrlKey))undo();
  else if(e.key.startsWith('Arrow')){e.preventDefault();let i=G.sel<0?40:G.sel;const r=i/9|0,c=i%9;i=e.key==='ArrowUp'?((r+8)%9)*9+c:e.key==='ArrowDown'?((r+1)%9)*9+c:e.key==='ArrowLeft'?r*9+(c+8)%9:r*9+(c+1)%9;G.sel=i;render()}
});
window.addEventListener('resize',()=>{if(A.getScene()==='sd')render()});
/* restore a puzzle in progress */
const sv=S.sdSave;
if(sv&&sv.p&&sv.sol&&sv.v){G.p=sv.p;G.sol=sv.sol;G.v=sv.v;G.n=sv.n||Array(81).fill(0);G.lvl=sv.lvl||0;G.el=sv.el||0;G.err=sv.err||0;G.hints=sv.hints||0;G.live=true}
window.__sudoku={makePuzzle,solve};
})();
