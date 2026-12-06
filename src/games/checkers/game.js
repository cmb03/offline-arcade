/* Offline Arcade: Checkers (self-contained; plugs in through window.ARC) */
(()=>{
const A=window.ARC;if(!A)return;
const $=A.$,S=A.S,COL=A.COL;
if(S.ckl==null)S.ckl=1;if(S.ckf==null)S.ckf=1;

document.head.insertAdjacentHTML('beforeend',`<style>
{{> games/checkers/style.css}}
</style>`);

const UNDO='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3L1.5 6.5 5 10M2 6.5h7a4.5 4.5 0 010 9H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.querySelector('#home .card').insertAdjacentHTML('beforeend',`{{> games/checkers/tile.html}}`);

document.body.insertAdjacentHTML('beforeend',`
{{> games/checkers/markup.html}}`);
A.reg.push({scene:'ck',menu:'ckmenu',screen:'ck'});

{{> games/checkers/engine.js}}

/* ---------- game state ---------- */
const G={b:initB(),turn:1,hist:[],last:[],sel:-1,part:null,mode:1,live:false,demo:false,timer:0,quiet:0,over:false,res:null,busy:false,moves:[],note:''};
const nameOf=s=>G.demo?(s===1?'Blue':'Red'):G.mode===1?(s===1?'You':'CPU'):(s===1?'Blue':'Red');
const isCpu=s=>G.demo||(G.mode===1&&s===-1);
const human=()=>!G.demo&&!G.over&&!G.busy&&!isCpu(G.turn);
const count=s=>G.b.filter(p=>p*s>0).length;
const starts=(a,pre)=>pre.every((v,k)=>a[k]===v);
const sideCol=s=>COL[s===1?1:2];

function reset(){clearTimeout(G.timer);G.b=initB();G.turn=1;G.hist=[];G.last=[];G.sel=-1;G.part=null;G.quiet=0;G.over=false;G.res=null;G.busy=false;G.note='';G.moves=gen(G.b,1);$('ckover').classList.add('hide');render();next()}
function next(){if(G.over)return;if(isCpu(G.turn)){G.busy=true;render();G.timer=setTimeout(cpu,G.demo?650:450)}}
function cpu(){G.busy=false;if(A.getScene()!=='ck'||G.over)return;const m=pick(G.b,G.turn,G.demo?(Math.random()<.5?0:1):S.ckl);if(m)commit(m)}
function commit(m){
  G.hist.push({b:G.b,turn:G.turn,quiet:G.quiet,last:G.last});
  G.b=apply(G.b,m);G.last=m.path;G.quiet=m.caps.length?0:G.quiet+1;G.sel=-1;G.part=null;
  const who=nameOf(G.turn);G.note=m.caps.length?`${who} captured ${m.caps.length} piece${m.caps.length>1?'s':''}${m.crown?' and got crowned':''}`:m.crown?`${who} got a king!`:'';
  A.tone(m.caps.length?300:520,.08,'triangle',.12);if(m.caps.length)A.tone(190,.1,'square',.06,0,.05);
  if(m.crown)[660,880,1100].forEach((f,k)=>A.tone(f,.1,'square',.07,0,.1+k*.07));A.buzz(m.caps.length?25:10);
  G.turn=-G.turn;G.moves=gen(G.b,G.turn);
  if(!G.moves.length)end(-G.turn,count(G.turn)?'moves':'pieces');
  else if(G.quiet>=80)end(0,'quiet');
  else if(G.demo&&G.hist.length>160){G.over=true;G.timer=setTimeout(reset,1200)}
  render();if(!G.over)next();
}
function end(w,why){
  G.over=true;G.res={w,why};render();
  if(G.demo){G.timer=setTimeout(reset,1800);return}
  const one=G.mode===1,lose=w?nameOf(-w):'';
  $('ckoTitle').textContent=!w?'Draw':one?(w===1?'You win!':'CPU wins'):nameOf(w)+' wins!';
  $('ckoTitle').style.color=w?sideCol(w):'#ff6a13';
  $('ckoWhy').textContent=why==='quiet'?'80 moves in a row with no capture.':why==='pieces'?(one&&w===-1?'You have':lose+' has')+' no pieces left.':(one&&w===-1?'You have':lose+' has')+' no legal moves left.';
  $('ckover').classList.remove('hide');
  if(w&&(!one||w===1)){A.confetti();A.buzz([40,40,80]);[523,659,784,1046].forEach((f,k)=>A.tone(f,.18,'square',.09,0,.1+k*.09))}
  else if(w)[392,330,262].forEach((f,k)=>A.tone(f,.25,'triangle',.11,0,.1+k*.14));
}
function undo(){
  if(G.demo)return;A.ac();clearTimeout(G.timer);G.busy=false;
  if(G.part){G.part=null;render();return}
  if(!G.hist.length)return;
  let h=G.hist.pop();if(G.mode===1)while(h.turn!==1&&G.hist.length)h=G.hist.pop();
  G.b=h.b;G.turn=h.turn;G.quiet=h.quiet;G.last=h.last;G.sel=-1;G.over=false;G.res=null;G.note='';
  $('ckover').classList.add('hide');G.moves=gen(G.b,G.turn);render();A.tone(520,.12,'triangle',.08,260);next();
}
function stepTo(pre,cands){const done=cands.find(m=>m.path.length===pre.length);if(done){commit(done);return}G.part=pre;G.sel=-1;A.tone(420,.06,'triangle',.1);render()}
function tap(i){
  if(!human())return;A.ac();const ms=G.moves;
  if(G.part){const nx=ms.filter(m=>starts(m.path,G.part)&&m.path[G.part.length]===i);if(nx.length)stepTo(G.part.concat(i),nx);return}
  const p=G.b[i];
  if(p*G.turn>0){
    if(ms.some(m=>m.path[0]===i)){G.sel=G.sel===i?-1:i;G.note='';A.tone(700,.04,'square',.04)}
    else{G.sel=-1;G.note=ms.length&&ms[0].caps.length&&S.ckf?'You have to jump. Use a glowing piece.':"That piece can't move right now."}
    render();return}
  if(G.sel>=0){const nx=ms.filter(m=>m.path[0]===G.sel&&m.path[1]===i);if(nx.length){stepTo([G.sel,i],nx);return}}
  G.sel=-1;render();
}
function render(){
  const disp=G.b.slice();let gone=[],cur=-1;
  if(G.part){const m=G.moves.find(m=>starts(m.path,G.part)),f=G.part[0];cur=G.part[G.part.length-1];disp[cur]=disp[f];disp[f]=0;gone=m.caps.slice(0,G.part.length-1)}
  const hum=human(),ms=G.moves,forced=hum&&!G.part&&ms.length&&ms[0].caps.length&&S.ckf,mov=new Set(ms.map(m=>m.path[0]));
  let tg=[];if(hum){if(G.part)tg=ms.filter(m=>starts(m.path,G.part)).map(m=>m.path[G.part.length]);else if(G.sel>=0)tg=ms.filter(m=>m.path[0]===G.sel).map(m=>m.path[1])}
  let h='';
  for(let i=0;i<64;i++){const r=i>>3,c=i&7,dk=(r+c)%2===1,p=disp[i];
    h+=`<button class="ck-q${dk?' dk':''}${dk&&G.last.includes(i)?' last':''}${tg.includes(i)?' tg':''}" data-i="${i}"${dk?'':' tabindex="-1" disabled'} aria-label="Row ${8-r}, column ${c+1}${p?(p>0?', blue':', red')+(Math.abs(p)===2?' king':''):''}">`+
      (p?`<span class="ck-p ${p>0?'b':'r'}${Math.abs(p)===2?' k':''}${i===G.sel||i===cur?' sel':''}${forced&&mov.has(i)?' can':''}${gone.includes(i)?' gone':''}"></span>`:'')+'</button>'}
  $('ckBoard').innerHTML=h;
  $('cks1').textContent=count(1);$('cks2').textContent=count(-1);$('ckn1').textContent=nameOf(1);$('ckn2').textContent=nameOf(-1);
  $('ckc1').classList.toggle('on',!G.over&&G.turn===1);$('ckc2').classList.toggle('on',!G.over&&G.turn===-1);
  const st=$('ckStat');let t,bg=sideCol(G.turn);
  if(G.over&&G.res){const w=G.res.w;t=!w?'Draw':G.mode===1&&!G.demo?(w===1?'You win!':'CPU wins'):nameOf(w)+' wins!';bg=w?sideCol(w):'#ff7a1a'}
  else if(G.part)t='Keep jumping!';
  else if(isCpu(G.turn))t=G.demo?nameOf(G.turn)+"'s turn":'CPU is thinking…';
  else t=G.mode===1?'Your turn':nameOf(G.turn)+"'s turn";
  st.textContent=t;st.style.background=bg;
  $('ckHint').textContent=G.over?'Undo takes back the last move, or tap Menu for a new game.':G.part?'Tap the next landing square.':forced&&G.sel<0?'A jump is available, so you have to take it.':G.note;
  $('ckUndo').disabled=G.demo||(!G.part&&!G.hist.some(x=>G.mode===2||x.turn===1));
}

/* ---------- menus ---------- */
function openMenu(){clearTimeout(G.timer);G.busy=false;A.segU.forEach(f=>f());for(const o of ['ckover','ckrules'])$(o).classList.add('hide');
  if(G.over)G.live=false;$('ckResume').classList.toggle('hide',!G.live);
  if(!G.live&&!G.demo){G.demo=true;reset()}A.mute(G.demo);A.show('ckmenu')}
function start(mode){A.ac();G.demo=false;A.mute(false);G.mode=mode;G.live=true;A.show(null);reset();A.tone(440,.1,'square',.08);A.tone(880,.15,'square',.08,0,.1)}
function restartDemo(){G.live=false;$('ckResume').classList.add('hide');G.demo=true;A.mute(true);reset()}
$('ckBoard').addEventListener('click',e=>{const q=e.target.closest('.ck-q');if(q)tap(+q.dataset.i)});
A.seg('ckl','ckl');A.seg('ckf','ckf',restartDemo);A.seg('cksnd','snd');
$('ckgo1').onclick=()=>start(1);$('ckgo2').onclick=()=>start(2);
$('ckResume').onclick=()=>{A.ac();A.mute(false);A.show(null);render();next()};
$('ckUndo').onclick=undo;
$('ckMenuBtn').onclick=openMenu;
$('ckHome').onclick=()=>{clearTimeout(G.timer);G.demo=false;G.busy=false;A.mute(false);A.setScene('home');A.show('home')};
$('ckoAgain').onclick=()=>start(G.mode);$('ckoSee').onclick=()=>$('ckover').classList.add('hide');$('ckoMenu').onclick=()=>{G.live=false;openMenu()};
$('ckHowM').onclick=$('ckRulesBtn').onclick=()=>$('ckrules').classList.remove('hide');
$('ckRulesOk').onclick=()=>$('ckrules').classList.add('hide');
$('pickCk').onclick=()=>{A.ac();A.setScene('ck');openMenu()};
G.moves=gen(G.b,1);render();
})();
