/* Offline Arcade: Four in a Row (self-contained; plugs in through window.ARC) */
(()=>{
const A=window.ARC;if(!A)return;
const $=A.$,S=A.S,COL=A.COL;
if(S.c4l==null)S.c4l=1;

document.head.insertAdjacentHTML('beforeend',`<style>
{{> games/four-in-a-row/style.css}}
</style>`);

const UNDO='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3L1.5 6.5 5 10M2 6.5h7a4.5 4.5 0 010 9H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.querySelector('#home .card').insertAdjacentHTML('beforeend',`{{> games/four-in-a-row/tile.html}}`);

document.body.insertAdjacentHTML('beforeend',`
{{> games/four-in-a-row/markup.html}}`);
A.reg.push({scene:'c4',menu:'c4menu',screen:'c4'});

{{> games/four-in-a-row/engine.js}}

/* ---------- game state ---------- */
const G={b:Array(42).fill(0),h:Array(7).fill(0),turn:1,starter:2,moves:[],over:false,win:null,mode:1,live:false,demo:false,timer:0,wtimer:0,busy:false,sc:{1:0,2:0},last:-1};
const nameOf=p=>G.demo||G.mode===2?(p===1?'Blue':'Red'):(p===1?'You':'CPU');
const isCpu=p=>G.demo||(G.mode===1&&p===2);
const human=()=>!G.demo&&!G.over&&!G.busy&&!isCpu(G.turn);
function newGame(){clearTimeout(G.timer);clearTimeout(G.wtimer);G.b.fill(0);G.h.fill(0);G.moves=[];G.over=false;G.win=null;G.busy=false;G.last=-1;G.starter=3-G.starter;G.turn=G.starter;render();next()}
function next(){if(G.over)return;if(isCpu(G.turn)){G.busy=true;render();G.timer=setTimeout(cpu,G.demo?750:420)}}
function cpu(){G.busy=false;if(A.getScene()!=='c4'||G.over)return;play(choose(G.turn,G.demo?(Math.random()<.5?0:1):S.c4l))}
function play(c){
  if(G.over||G.h[c]>=6)return;
  const p=G.turn,r=drop(G.b,G.h,c,p);G.moves.push({c,p});G.last=r*7+c;
  A.tone(300-r*15,.1,'triangle',.14,0,.14+(r+1)*.05);A.buzz(12);
  const w=lineAt(G.b,r,c,p);
  if(w){G.over=true;G.win={p,cells:w};if(!G.demo)G.sc[p]++;render();
    G.wtimer=setTimeout(()=>{for(const i of w){const d=document.querySelector(`#c4Board .c4-c[data-i="${i}"] .c4-d`);if(d)d.classList.add('win')}},520);
    if(G.demo){G.timer=setTimeout(newGame,2000);return}
    if(G.mode===2||p===1){setTimeout(()=>{A.confetti();A.buzz([40,40,80])},450);[523,659,784,1046].forEach((f,k)=>A.tone(f,.18,'square',.09,0,.5+k*.09))}
    else[392,330,262].forEach((f,k)=>A.tone(f,.25,'triangle',.11,0,.5+k*.14));
    return}
  if(G.moves.length===42){G.over=true;render();if(G.demo)G.timer=setTimeout(newGame,2000);else{A.tone(330,.18,'square',.07,0,.4);A.tone(330,.18,'square',.07,0,.62)}return}
  G.turn=3-p;render();next();
}
function undo(){
  if(G.demo||!G.moves.length)return;A.ac();clearTimeout(G.timer);clearTimeout(G.wtimer);G.busy=false;
  if(G.over&&G.win)G.sc[G.win.p]--;G.over=false;G.win=null;
  do{const m=G.moves.pop();undrop(G.b,G.h,m.c);G.turn=m.p}while(G.mode===1&&G.turn!==1&&G.moves.length);
  const lm=G.moves[G.moves.length-1];G.last=lm?(6-G.h[lm.c])*7+lm.c:-1;
  render(false);A.tone(520,.12,'triangle',.08,260);next();
}
function render(anim=true){
  const hum=human();let h='';
  for(let i=0;i<42;i++){const r=(i/7)|0,c=i%7,v=G.b[i];
    h+=`<button class="c4-c${hum&&!v&&r===5-G.h[c]?' hint':''}" data-i="${i}" aria-label="Column ${c+1}${v?', '+(v===1?'blue':'red'):''}">`+(v?`<span class="c4-d ${v===1?'b':'r'}${anim&&i===G.last?' new':''}${G.win&&!anim&&G.win.cells.includes(i)?' win':''}" style="--d:${r+1}"></span>`:'')+'</button>'}
  $('c4Board').innerHTML=h;
  $('c4s1').textContent=G.sc[1];$('c4s2').textContent=G.sc[2];$('c4n1').textContent=nameOf(1);$('c4n2').textContent=nameOf(2);
  $('c4c1').classList.toggle('on',!G.over&&G.turn===1);$('c4c2').classList.toggle('on',!G.over&&G.turn===2);
  const st=$('c4Stat');let t,bg=COL[G.turn];
  if(G.over){if(G.win){t=G.mode===1&&!G.demo?(G.win.p===1?'You win!':'CPU wins'):nameOf(G.win.p)+' wins!';bg=COL[G.win.p]}else{t='Draw!';bg='#ffd23f'}}
  else if(isCpu(G.turn))t=G.demo?nameOf(G.turn)+"'s turn":'CPU is thinking…';
  else t=G.mode===1?'Your turn':nameOf(G.turn)+"'s turn";
  st.textContent=t;st.style.background=bg;st.style.color=G.over&&!G.win?'#2a1a10':'#fff';
  $('c4Hint').textContent=G.over?'Tap the board for the next game.':!G.moves.length?(G.mode===1&&!G.demo?(G.starter===1?'You go first this game.':'CPU goes first this game.'):nameOf(G.starter)+' goes first this game.'):'';
  $('c4Undo').disabled=G.demo||!G.moves.some(m=>G.mode===2||m.p===1);
}

/* ---------- menus ---------- */
function openMenu(){clearTimeout(G.timer);G.busy=false;A.segU.forEach(f=>f());$('c4rules').classList.add('hide');
  $('c4Resume').classList.toggle('hide',!G.live);
  if(!G.live&&!G.demo){G.demo=true;G.sc={1:0,2:0};newGame()}A.mute(G.demo);A.show('c4menu')}
function start(mode){A.ac();clearTimeout(G.timer);G.demo=false;A.mute(false);G.mode=mode;G.live=true;G.sc={1:0,2:0};G.starter=2;A.show(null);newGame();A.tone(440,.1,'square',.08);A.tone(880,.15,'square',.08,0,.1)}
$('c4Board').addEventListener('click',e=>{
  if(G.demo)return;A.ac();
  if(G.over){newGame();return}
  const q=e.target.closest('.c4-c');if(!q||!human())return;const c=+q.dataset.i%7;
  if(G.h[c]>=6){A.tone(140,.08,'square',.05);return}
  play(c);
});
A.seg('c4l','c4l');A.seg('c4snd','snd');
$('c4go1').onclick=()=>start(1);$('c4go2').onclick=()=>start(2);
$('c4Resume').onclick=()=>{A.ac();A.mute(false);A.show(null);render(false);next()};
$('c4Undo').onclick=undo;
$('c4MenuBtn').onclick=openMenu;
$('c4Home').onclick=()=>{clearTimeout(G.timer);G.demo=false;G.busy=false;A.mute(false);A.setScene('home');A.show('home')};
$('c4HowM').onclick=$('c4RulesBtn').onclick=()=>$('c4rules').classList.remove('hide');
$('c4RulesOk').onclick=()=>$('c4rules').classList.add('hide');
$('pickC4').onclick=()=>{A.ac();A.setScene('c4');openMenu()};
render(false);
})();
