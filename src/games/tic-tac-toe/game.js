/* ---------- Tic Tac Toe ---------- */
const LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],ORDER=[4,0,2,6,8,1,3,5,7],TC={X:'#1f6fff',O:'#ff2d55'};
const T={b:Array(9).fill(''),q:{X:[],O:[]},turn:'X',starter:'O',over:false,busy:false,sc:{X:0,O:0,D:0},last:-1,timer:0,dtimer:0,w:null,hist:[],live:false};
const opp=p=>p==='X'?'O':'X';
const MARK={X:'<svg viewBox="0 0 100 100" aria-hidden="true"><path class="mk ol" pathLength="100" d="M25 25L75 75"/><path class="mk ol d2" pathLength="100" d="M75 25L25 75"/><path class="mk c" pathLength="100" d="M25 25L75 75"/><path class="mk c d2" pathLength="100" d="M75 25L25 75"/></svg>',
  O:'<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="mk ol" pathLength="100" cx="50" cy="50" r="27"/><circle class="mk c" pathLength="100" cx="50" cy="50" r="27"/></svg>'};
function tWin(b){for(const l of LINES)if(b[l[0]]&&b[l[0]]===b[l[1]]&&b[l[0]]===b[l[2]])return{w:b[l[0]],l};return null}
function tPlay(st,i,p){const b=st.b.slice(),q={X:st.q.X.slice(),O:st.q.O.slice()};b[i]=p;q[p].push(i);let gone=-1;if(S.tv&&q[p].length>3){gone=q[p].shift();b[gone]=''}return{b,q,gone}}
function heur(b,p){let s=0;const o=opp(p);for(const l of LINES){let m=0,n=0;for(const i of l){if(b[i]===p)m++;else if(b[i]===o)n++}if(!n)s+=m*m;if(!m)s-=n*n}return s}
function nega(st,p,d,a,bt){const w=tWin(st.b);if(w)return w.w===p?1000+d:-1000-d;const e=ORDER.filter(i=>!st.b[i]);if(!e.length)return 0;if(!d)return heur(st.b,p);
  let best=-1e9;for(const i of e){const v=-nega(tPlay(st,i,p),opp(p),d-1,-bt,-a);if(v>best)best=v;if(v>a)a=v;if(a>=bt)break}return best}
function bestMove(st,p,d){let bv=-1e9,opts=[];for(const i of ORDER){if(st.b[i])continue;const v=-nega(tPlay(st,i,p),opp(p),d-1,-1e9,1e9);if(v>bv){bv=v;opts=[i]}else if(v===bv)opts.push(i)}return opts[Math.random()*opts.length|0]}
function findWin(st,p){for(const i of ORDER)if(!st.b[i]){const w=tWin(tPlay(st,i,p).b);if(w&&w.w===p)return i}return -1}
function cpuPick(p,lvl){
  const st={b:T.b,q:T.q},o=opp(p),e=ORDER.filter(i=>!T.b[i]),rand=()=>e[Math.random()*e.length|0],r=Math.random();
  if(lvl===0){if(r<.45){const w=findWin(st,p);if(w>=0)return w}if(r<.3){const k=findWin(st,o);if(k>=0)return k}return rand()}
  if(lvl===1){const w=findWin(st,p);if(w>=0)return w;const k=findWin(st,o);if(k>=0)return k;return r<.7?bestMove(st,p,S.tv?4:3):rand()}
  return bestMove(st,p,S.tv?7:9);
}
const cells=()=>$('board').querySelectorAll('.cell');
$('board').insertAdjacentHTML('afterbegin',Array.from({length:9},(_,i)=>`<button class="cell" data-i="${i}" data-v=""></button>`).join(''));
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const L=$('conf'),cs=['#ffd23f','#1f6fff','#ff2d55','#22c55e','#ff7a1a'];
  for(let i=0;i<70;i++){const s=document.createElement('i');s.style.left=Math.random()*100+'%';s.style.background=cs[i%5];s.style.setProperty('--dx',rnd(-140,140)+'px');s.style.setProperty('--r',rnd(-720,720)+'deg');s.style.animationDelay=rnd(0,.3)+'s';s.style.animationDuration=rnd(1.1,1.9)+'s';L.appendChild(s);setTimeout(()=>s.remove(),2400)}}
function shakeBoard(){const f=$('frame');f.classList.remove('sh');void f.offsetWidth;f.classList.add('sh')}
function poof(i){const c=cells()[i];c.classList.remove('old');c.classList.add('poof');c.dataset.v='';setTimeout(()=>{if(!c.dataset.v){c.innerHTML='';c.classList.remove('poof','x','o','new')}},320)}
function tRender(){
  const w=T.w,oldI=S.tv&&!T.over&&T.q[T.turn].length===3?T.q[T.turn][0]:-1,one=S.tm===1&&!tDemo;
  cells().forEach((c,i)=>{const v=T.b[i];
    if(c.dataset.v!==v){c.dataset.v=v;if(v){c.classList.remove('poof');c.innerHTML=MARK[v];c.classList.add('new');c.classList.toggle('x',v==='X');c.classList.toggle('o',v==='O')}else if(!c.classList.contains('poof')){c.innerHTML='';c.classList.remove('x','o','new')}}
    c.classList.toggle('old',i===oldI);c.classList.toggle('win',!!w&&w.l.includes(i));
    c.setAttribute('aria-label','Square '+(i+1)+(v?', '+v:', empty'))});
  const st=$('tStat');let t,bg,fg='#fff';
  if(w){t=one?(w.w==='X'?'You win!':'CPU wins!'):w.w+' wins!';bg=TC[w.w]}
  else if(T.over){t='Draw!';bg='#ffd23f';fg='#2a1a10'}
  else if(T.busy){t='CPU is thinking…';bg=TC.O}
  else{t=one?'Your turn':T.turn+"'s turn";bg=TC[T.turn]}
  st.textContent=t;st.style.background=bg;st.style.color=fg;
  $('tHint').textContent=T.over?'Tap the board for the next round':oldI>=0?(one?'Your faded mark vanishes when you play':T.turn+"'s faded mark vanishes on this move"):'';
  $('sX').textContent=T.sc.X;$('sO').textContent=T.sc.O;$('sD').textContent=T.sc.D;
  $('nX').textContent=one?'You':'X';$('nO').textContent=one?'CPU':'O';
  $('cX').classList.toggle('on',!T.over&&T.turn==='X');$('cO').classList.toggle('on',!T.over&&T.turn==='O');
  $('tUndo').disabled=tDemo||!T.hist.some(h=>S.tm===2||h.turn==='X');
}
function drawWinLine(l){const c=i=>[(i%3)*100+50,((i/3)|0)*100+50],a=c(l[0]),b=c(l[2]),ex=(b[0]-a[0])*.2,ey=(b[1]-a[1])*.2,svg=$('wl');
  for(const ln of svg.querySelectorAll('line')){ln.setAttribute('x1',a[0]-ex);ln.setAttribute('y1',a[1]-ey);ln.setAttribute('x2',b[0]+ex);ln.setAttribute('y2',b[1]+ey)}
  svg.classList.remove('show');void svg.getBoundingClientRect();svg.classList.add('show')}
const snap=()=>({b:T.b.slice(),q:{X:T.q.X.slice(),O:T.q.O.slice()},turn:T.turn,over:T.over,w:T.w,sc:{...T.sc}});
function place(i){
  if(T.over||T.b[i])return;
  if(!tDemo)T.hist.push(snap());
  const p=T.turn,r=tPlay({b:T.b,q:T.q},i,p);T.b=r.b;T.q=r.q;T.last=i;
  tone(p==='X'?620:430,.1,'triangle',.13);buzz(12);
  if(r.gone>=0){poof(r.gone);tone(950,.2,'sine',.05,260,.05)}
  const w=tWin(T.b);
  if(w){T.over=true;T.w=w;if(!tDemo)T.sc[w.w]++;tRender();drawWinLine(w.l);
    if(tDemo)return;
    if(S.tm===2||w.w==='X'){confetti();buzz([40,40,80]);[523,659,784,1046].forEach((f,k)=>tone(f,.18,'square',.09,0,.15+k*.09))}
    else{shakeBoard();[392,330,262].forEach((f,k)=>tone(f,.25,'triangle',.11,0,.15+k*.14))}
    return}
  if(!T.b.includes('')){T.over=true;if(!tDemo)T.sc.D++;tRender();if(!tDemo){shakeBoard();tone(330,.18,'square',.07,0,.1);tone(330,.18,'square',.07,0,.32)}return}
  T.turn=opp(p);tRender();
  if(!tDemo&&S.tm===1&&T.turn==='O')cpuTurn();
}
function undo(){
  if(tDemo||!T.hist.length)return;
  clearTimeout(T.timer);T.busy=false;
  let h=T.hist.pop();if(S.tm===1)while(h.turn!=='X'&&T.hist.length)h=T.hist.pop();
  T.b=h.b;T.q=h.q;T.turn=h.turn;T.over=h.over;T.w=h.w;T.sc=h.sc;
  $('wl').classList.remove('show');tRender();tone(520,.12,'triangle',.08,260);
  if(S.tm===1&&T.turn==='O'&&!T.over)cpuTurn();
}
function cpuTurn(){T.busy=true;tRender();clearTimeout(T.timer);T.timer=setTimeout(()=>{T.busy=false;if(scene==='ttt'&&!T.over&&!tDemo)place(cpuPick('O',S.tl))},480)}
function newRound(){clearTimeout(T.timer);T.busy=false;T.b=Array(9).fill('');T.q={X:[],O:[]};T.hist=[];T.starter=opp(T.starter);T.turn=T.starter;T.over=false;T.w=null;T.last=-1;$('wl').classList.remove('show');tRender();if(!tDemo&&S.tm===1&&T.turn==='O')cpuTurn()}
function tReset(){T.sc={X:0,O:0,D:0};T.starter='O';newRound()}
function stopDemo(){tDemo=false;clearTimeout(T.dtimer)}
function startDemo(){stopDemo();clearTimeout(T.timer);tDemo=true;T.live=false;tReset();
  const step=()=>{if(!tDemo||scene!=='ttt')return;if(T.over)newRound();else place(cpuPick(T.turn,Math.random()<.5?1:2));T.dtimer=setTimeout(step,T.over?1700:750)};
  T.dtimer=setTimeout(step,600)}
function openTMenu(){clearTimeout(T.timer);T.busy=false;segU.forEach(f=>f());$('tResume').classList.toggle('hide',!T.live);if(!T.live&&!tDemo)startDemo();show('tmenu')}
function tStart(mode){ac();S.tm=mode;save();stopDemo();T.live=true;tReset();show(null);tone(440,.1,'square',.08);tone(880,.15,'square',.08,0,.1)}
$('board').addEventListener('click',e=>{if(tDemo)return;ac();if(T.over){newRound();return}const c=e.target.closest('.cell');if(!c||T.busy)return;if(S.tm===1&&T.turn!=='X')return;place(+c.dataset.i)});
const tRestart=()=>{T.live=false;$('tResume').classList.add('hide');startDemo()};
seg('tl','tl',tRestart);seg('tv','tv',tRestart);seg('tsnd','snd');
$('tgo1').onclick=()=>tStart(1);$('tgo2').onclick=()=>tStart(2);
$('tResume').onclick=()=>{ac();show(null);if(!T.over&&S.tm===1&&T.turn==='O')cpuTurn()};
$('tUndo').onclick=()=>{ac();undo()};
$('tMenuBtn').onclick=openTMenu;
$('tHome').onclick=()=>{stopDemo();clearTimeout(T.timer);T.busy=false;scene='home';show('home')};
$('pickTtt').onclick=()=>{ac();scene='ttt';openTMenu();tRender()};
$('pickHockey').onclick=()=>{ac();toMenu()};
$('hBack').onclick=()=>{scene='home';show('home')};
tReset();
