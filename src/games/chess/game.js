/* Offline Arcade: Chess (self-contained; plugs in through window.ARC) */
(()=>{
const A=window.ARC;if(!A)return;
const $=A.$,S=A.S;
if(S.chl==null)S.chl=1;

document.head.insertAdjacentHTML('beforeend',`<style>
{{> games/chess/style.css}}
</style>`);

const UNDO='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3L1.5 6.5 5 10M2 6.5h7a4.5 4.5 0 010 9H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GLY={K:'♚︎',Q:'♛︎',R:'♜︎',B:'♝︎',N:'♞︎',P:'♟︎'};
const NAMES={K:'king',Q:'queen',R:'rook',B:'bishop',N:'knight',P:'pawn'};
document.querySelector('#home .card').insertAdjacentHTML('beforeend',`{{> games/chess/tile.html}}`);

document.body.insertAdjacentHTML('beforeend',`
{{> games/chess/markup.html}}`);
A.reg.push({scene:'ch',menu:'chmenu',screen:'ch'});

{{> games/chess/engine.js}}

/* ---------- game state ---------- */
const G={st:initSt(),hist:[],keys:[],last:null,sel:-1,mode:1,live:false,demo:false,timer:0,over:false,res:null,busy:false,moves:[],note:'',promo:null};
const nameOf=t=>G.demo||G.mode===2?(t==='w'?'White':'Black'):(t==='w'?'You':'CPU');
const isCpu=t=>G.demo||(G.mode===1&&t==='b');
const human=()=>!G.demo&&!G.over&&!G.busy&&!isCpu(G.st.t);
function reset(){clearTimeout(G.timer);G.st=initSt();G.hist=[];G.keys=[key(G.st)];G.last=null;G.sel=-1;G.over=false;G.res=null;G.busy=false;G.note='';G.promo=null;G.moves=legal(G.st);for(const o of ['chover','chpromo'])$(o).classList.add('hide');render();next()}
function next(){if(G.over)return;if(isCpu(G.st.t)){G.busy=true;render();G.timer=setTimeout(cpu,G.demo?750:300)}}
function cpu(){G.busy=false;if(A.getScene()!=='ch'||G.over)return;const m=choose(G.st,G.demo?(Math.random()<.6?0:1):S.chl);if(m)commit(m)}
function commit(m){
  G.hist.push({st:G.st,last:G.last,note:G.note});
  const mover=G.st.t;G.st=make(G.st,m);G.last={f:m.f,t:m.t};G.keys.push(key(G.st));G.sel=-1;
  const U=m.p.toUpperCase();
  G.note=`${nameOf(mover)}: ${m.cs?(m.cs.toUpperCase()==='K'?'castled kingside':'castled queenside'):`${NAMES[U]} ${sqName(m.f)} → ${sqName(m.t)}${m.cap?`, took the ${NAMES[m.cap.toUpperCase()]}`:''}${m.pr?`, promoted to ${NAMES[m.pr.toUpperCase()]}`:''}`}`;
  A.tone(m.cap?300:480,.07,'triangle',.12);if(m.cap)A.tone(180,.08,'square',.05,0,.04);A.buzz(m.cap?20:8);
  G.moves=legal(G.st);const chk=inCheck(G.st);
  if(!G.moves.length)end(chk?mover:'',chk?'mate':'stalemate');
  else if(G.st.hm>=100)end('','fifty');
  else if(G.keys.filter(k=>k===G.keys[G.keys.length-1]).length>=3)end('','rep');
  else if(lowMaterial(G.st.b))end('','material');
  else{if(chk)A.tone(880,.15,'square',.07,0,.08);if(G.demo&&G.hist.length>160){G.over=true;G.timer=setTimeout(reset,1200)}}
  render();if(!G.over)next();
}
function end(w,why){
  G.over=true;G.res={w,why};render();
  if(G.demo){G.timer=setTimeout(reset,2200);return}
  const one=G.mode===1;
  $('choTitle').textContent=why==='mate'?(one?(w==='w'?'Checkmate! You win':'Checkmate. CPU wins'):`Checkmate! ${nameOf(w)} wins`):'Draw';
  $('choTitle').style.color=why==='mate'?(w==='w'?'#1f6fff':'#ff2d55'):'#ff6a13';
  $('choWhy').textContent={mate:'The king is attacked and has no way out.',stalemate:'Stalemate: no legal moves, but the king is not in check.',fifty:'50 moves each with no capture or pawn move.',rep:'The same position came up three times.',material:'Not enough pieces left for either side to checkmate.'}[why];
  $('chover').classList.remove('hide');
  if(why==='mate'&&(!one||w==='w')){A.confetti();A.buzz([40,40,80]);[523,659,784,1046].forEach((f,k)=>A.tone(f,.18,'square',.09,0,.1+k*.09))}
  else if(why==='mate')[392,330,262].forEach((f,k)=>A.tone(f,.25,'triangle',.11,0,.1+k*.14));
}
function undo(){
  if(G.demo||!G.hist.length)return;A.ac();clearTimeout(G.timer);G.busy=false;
  let h;do{h=G.hist.pop();G.keys.pop()}while(G.mode===1&&h.st.t!=='w'&&G.hist.length);
  G.st=h.st;G.last=h.last;G.note='';G.sel=-1;G.over=false;G.res=null;G.promo=null;
  for(const o of ['chover','chpromo'])$(o).classList.add('hide');G.moves=legal(G.st);render();A.tone(520,.12,'triangle',.08,260);next();
}
function tap(i){
  if(!human())return;A.ac();const b=G.st.b,p=b[i];
  if(G.sel>=0){const ms=G.moves.filter(m=>m.f===G.sel&&m.t===i);
    if(ms.length>1){G.promo=ms;$('chPromoBtns').innerHTML='QRBN'.split('').map(q=>`<button data-q="${q}"><span class="ch-p ${G.st.t==='w'?'w':'k'}">${GLY[q]}</span><small>${NAMES[q]}</small></button>`).join('');$('chpromo').classList.remove('hide');return}
    if(ms.length===1){commit(ms[0]);return}}
  if(p&&sideOf(p)===G.st.t){
    if(G.moves.some(m=>m.f===i)){G.sel=G.sel===i?-1:i;A.tone(700,.04,'square',.04)}
    else{G.sel=-1;G.note=inCheck(G.st)?'Your king is in check. That piece can’t help.':'That piece has no legal moves.'}
    render();return}
  G.sel=-1;render();
}
function tray(capturedBy){
  // pieces of the opposite colour that capturedBy has taken
  const start={P:8,N:2,B:2,R:2,Q:1},b=G.st.b,victim=capturedBy==='w'?'b':'w',have={P:0,N:0,B:0,R:0,Q:0};
  for(const p of b)if(p&&sideOf(p)===victim&&p.toUpperCase()!=='K')have[p.toUpperCase()]++;
  let out='',lost=0;for(const U of 'QRBNP'){const n=Math.max(0,start[U]-have[U]);lost+=n*VAL[U];out+=`<span class="${victim==='w'?'w':'k'}">${GLY[U]}</span>`.repeat(n)}
  return{out,lost};
}
function render(){
  const st=G.st,b=st.b,hum=human(),tg=[],cp=[];
  if(hum&&G.sel>=0)for(const m of G.moves)if(m.f===G.sel)(m.cap?cp:tg).push(m.t);
  const chk=inCheck(st)?kingSq(b,st.t):-1;
  let h='';
  for(let i=0;i<64;i++){const r=i>>3,c=i&7,p=b[i];
    const cls='ch-q'+((r+c)%2?' dk':'')+(G.last&&(G.last.f===i||G.last.t===i)?' last':'')+(i===G.sel?' sel':'')+(tg.includes(i)?' tg':'')+(cp.includes(i)?' cp':'')+(i===chk?' chk':'');
    h+=`<button class="${cls}" data-i="${i}" aria-label="${sqName(i)}${p?', '+(isW(p)?'white ':'black ')+NAMES[p.toUpperCase()]:''}">`+(c===0?`<i class="rk">${8-r}</i>`:'')+(r===7?`<i class="fl">${'abcdefgh'[c]}</i>`:'')+(p?`<span class="ch-p ${isW(p)?'w':'k'}">${GLY[p.toUpperCase()]}</span>`:'')+'</button>'}
  const bd=$('chBoard');bd.innerHTML=h;bd.style.setProperty('--fs',Math.max(18,bd.clientWidth/8*.82)+'px');
  const tw=tray('w'),tb=tray('b'),diff=tw.lost-tb.lost;
  $('chTrayTop').innerHTML=tb.out+(diff<0?`<b>+${-diff/100|0}</b>`:'');
  $('chTrayBot').innerHTML=tw.out+(diff>0?`<b>+${diff/100|0}</b>`:'');
  $('chnW').textContent=nameOf('w');$('chnB').textContent=nameOf('b');
  $('chcW').classList.toggle('on',!G.over&&st.t==='w');$('chcB').classList.toggle('on',!G.over&&st.t==='b');
  const s=$('chStat');let t;
  if(G.over&&G.res)t=G.res.why==='mate'?(G.mode===1&&!G.demo?(G.res.w==='w'?'You win!':'CPU wins'):nameOf(G.res.w)+' wins!'):G.res?'Draw':'';
  else if(isCpu(st.t))t=G.demo?nameOf(st.t)+' to move':'CPU is thinking…';
  else t=(G.mode===1?'Your move':nameOf(st.t)+' to move')+(chk>=0?': check!':'');
  if(G.over&&!G.res)t='Game over';
  s.textContent=t;s.style.background=st.t==='w'&&!G.over?'#fffaf0':G.over?'#ff7a1a':'#2a1a10';s.style.color=st.t==='w'&&!G.over?'#2a1a10':'#fff';
  $('chHint').textContent=G.over?'Undo takes back the last move, or tap Menu for a new game.':hum&&chk>=0&&G.sel<0?'Check! Protect your king.':hum&&G.sel>=0?'Dots are moves, rings are captures.':G.note;
  $('chUndo').disabled=G.demo||!G.hist.some(x=>G.mode===2||x.st.t==='w');
}

/* ---------- menus ---------- */
function openMenu(){clearTimeout(G.timer);G.busy=false;A.segU.forEach(f=>f());for(const o of ['chover','chrules','chpromo'])$(o).classList.add('hide');
  if(G.over)G.live=false;$('chResume').classList.toggle('hide',!G.live);
  if(!G.live&&!G.demo){G.demo=true;reset()}A.mute(G.demo);A.show('chmenu')}
function start(mode){A.ac();G.demo=false;A.mute(false);G.mode=mode;G.live=true;A.show(null);reset();A.tone(440,.1,'square',.08);A.tone(880,.15,'square',.08,0,.1)}
$('chBoard').addEventListener('click',e=>{const q=e.target.closest('.ch-q');if(q)tap(+q.dataset.i)});
$('chPromoBtns').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!G.promo)return;const m=G.promo.find(m=>m.pr.toUpperCase()===b.dataset.q);G.promo=null;$('chpromo').classList.add('hide');if(m)commit(m)});
$('chPromoX').onclick=()=>{G.promo=null;$('chpromo').classList.add('hide')};
A.seg('chl','chl');A.seg('chsnd','snd');
$('chgo1').onclick=()=>start(1);$('chgo2').onclick=()=>start(2);
$('chResume').onclick=()=>{A.ac();A.mute(false);A.show(null);render();next()};
$('chUndo').onclick=undo;
$('chMenuBtn').onclick=openMenu;
$('chHome').onclick=()=>{clearTimeout(G.timer);G.demo=false;G.busy=false;A.mute(false);A.setScene('home');A.show('home')};
$('choAgain').onclick=()=>start(G.mode);$('choSee').onclick=()=>$('chover').classList.add('hide');$('choMenu').onclick=()=>{G.live=false;openMenu()};
$('chHowM').onclick=$('chRulesBtn').onclick=()=>$('chrules').classList.remove('hide');
$('chRulesOk').onclick=()=>$('chrules').classList.add('hide');
$('pickCh').onclick=()=>{A.ac();A.setScene('ch');openMenu()};
window.addEventListener('resize',()=>{if(A.getScene()==='ch')render()});
G.moves=legal(G.st);
/* engine self-test hook for automated checks */
window.__chessPerft=(d,st=initSt())=>{const f=(s,d)=>{if(!d)return 1;let n=0;for(const m of legal(s))n+=f(make(s,m),d-1);return n};return f(st,d)};
window.__chessLoad=fen=>{clearTimeout(G.timer);G.busy=false;G.sel=-1;G.st=__chessFen(fen);G.hist=[];G.keys=[key(G.st)];G.moves=legal(G.st);G.over=false;render()};
window.__chessFen=fen=>{const [pl,t,cs,ep]=fen.split(' '),b=[];for(const ch of pl.replace(/\//g,''))if(/\d/.test(ch))for(let k=0;k<+ch;k++)b.push('');else b.push(ch);const e=ep&&ep!=='-'?('abcdefgh'.indexOf(ep[0])+(8-+ep[1])*8):-1;return{b,t,cs:cs==='-'?'':cs,ep:e,hm:0}};
})();
