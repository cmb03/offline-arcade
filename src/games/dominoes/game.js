/* ---------- Dominoes ---------- */
const PIPC=['#2a1a10','#e8344a','#ff7a1a','#c99700','#1e9e55','#1f6fff','#8a4dff'],ENDC=['#ffffff','#ff5a6e','#ff9a4a','#ffd23f','#3fd47c','#5c9dff','#b28cff'];
const PIPS=[[],[[.5,.5]],[[.27,.27],[.73,.73]],[[.27,.27],[.5,.5],[.73,.73]],[[.27,.27],[.73,.27],[.27,.73],[.73,.73]],[[.27,.27],[.73,.27],[.5,.5],[.27,.73],[.73,.73]],[[.27,.24],[.73,.24],[.27,.5],[.73,.5],[.27,.76],[.73,.76]]];
const D={h:{1:[],2:[]},bone:[],chain:[],turn:1,sel:-1,sc:{1:0,2:0},phase:'play',mode:1,live:false,timer:0,passes:0,lastT:null,note:'',drawn:0,match:false};
const dOther=p=>p===1?2:1;
const dName=p=>dDemo?(p===1?'Blue':'Red'):D.mode===1?(p===1?'You':'CPU'):'Player '+p;
const isCPU=p=>dDemo||(D.mode===1&&p===2);
const pipSum=p=>D.h[p].reduce((s,t)=>s+t[0]+t[1],0);
function dHalf(v,x,y,u,rot){return PIPS[v].map(([px,py])=>`<circle cx="${(x+(rot?py:px)*u).toFixed(1)}" cy="${(y+(rot?px:py)*u).toFixed(1)}" r="${(u*.095).toFixed(1)}" fill="${PIPC[v]}"/>`).join('')}
function tileSVG(a,b,x,y,u,vert,hl){
  const w=vert?u:2*u,h=vert?2*u:u,r=u*.16;let o='';
  if(hl)o+=`<rect x="${x-u*.13}" y="${y-u*.13}" width="${w+u*.26}" height="${h+u*.26}" rx="${r*1.6}" fill="none" stroke="${hl}" stroke-width="${u*.12}"/>`;
  o+=`<rect x="${x+u*.05}" y="${y+u*.08}" width="${w}" height="${h}" rx="${r}" fill="rgba(0,0,0,.3)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fffaf0" stroke="#2a1a10" stroke-width="${u*.07}"/>`;
  o+=vert?`<line x1="${x+u*.18}" y1="${y+u}" x2="${x+u*.82}" y2="${y+u}" stroke="#2a1a10" stroke-width="${u*.05}"/>`+dHalf(a,x,y,u,0)+dHalf(b,x,y+u,u,0)
         :`<line x1="${x+u}" y1="${y+u*.18}" x2="${x+u}" y2="${y+u*.82}" stroke="#2a1a10" stroke-width="${u*.05}"/>`+dHalf(a,x,y,u,1)+dHalf(b,x+u,y,u,1);
  return o}
const handTile=t=>`<svg viewBox="-4 -4 58 108" aria-hidden="true">${tileSVG(t[0],t[1],0,0,50,true)}</svg>`;
const backTile=p=>`<svg viewBox="-4 -4 58 108" aria-hidden="true"><rect x="0" y="0" width="50" height="100" rx="8" fill="${COL[p]}" stroke="#2a1a10" stroke-width="3.5"/><rect x="9" y="9" width="32" height="82" rx="5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="3"/></svg>`;
function dOpts(t){if(!D.chain.length)return['R'];const L=D.chain[0][0],R=D.chain[D.chain.length-1][1],o=[];if(t[0]===L||t[1]===L)o.push('L');if((t[0]===R||t[1]===R)&&!(L===R&&o.length))o.push('R');return o}
const canPlay=p=>D.h[p].some(t=>dOpts(t).length);
function dDeal(){
  clearTimeout(D.timer);
  const all=[];for(let a=0;a<=6;a++)for(let b=a;b<=6;b++)all.push([a,b]);
  for(let i=all.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[all[i],all[j]]=[all[j],all[i]]}
  D.h[1]=all.splice(0,7);D.h[2]=all.splice(0,7);D.bone=all;D.chain=[];D.sel=-1;D.passes=0;D.lastT=null;D.drawn=0;D.note='';
  const rank=t=>(t[0]===t[1]?100:0)+t[0]+t[1],m=p=>Math.max(...D.h[p].map(rank));
  D.turn=m(1)>m(2)?1:2;
  D.note=dName(D.turn)+(D.turn===1&&D.mode===1&&!dDemo?' hold':' holds')+' the highest tile and '+(D.turn===1&&D.mode===1&&!dDemo?'go':'goes')+' first';
  $('dround').classList.add('hide');
  D.phase=D.mode===2&&!dDemo?'handoff':'play';
  dRender();dTurnStart();
}
function dTurnStart(){
  clearTimeout(D.timer);
  if(scene!=='dom')return;
  if(D.phase==='handoff'){$('dpTitle').textContent=dName(D.turn)+"'s turn";$('dpTitle').style.color=COL[D.turn];$('dpass').classList.remove('hide');return}
  if(D.phase==='play'&&isCPU(D.turn))D.timer=setTimeout(cpuDom,dDemo?850:700);
}
function dPlay(p,i,side){
  const t=D.h[p].splice(i,1)[0];let o;
  if(!D.chain.length){o=t.slice();D.chain.push(o)}
  else if(side==='L'){const L=D.chain[0][0];o=t[1]===L?[t[0],t[1]]:[t[1],t[0]];D.chain.unshift(o)}
  else{const R=D.chain[D.chain.length-1][1];o=t[0]===R?[t[0],t[1]]:[t[1],t[0]];D.chain.push(o)}
  D.lastT=o;D.passes=0;D.sel=-1;
  D.note=dName(p)+(D.drawn?` drew ${D.drawn} and`:'')+` played ${t[0]}–${t[1]}`;
  tone(260+30*(t[0]+t[1]),.07,'triangle',.13);tone(160,.05,'square',.05,0,.03);buzz(10);
  if(!D.h[p].length){dEnd(p,false);return}
  dNext();
}
function dDraw(p){if(!D.bone.length)return false;D.h[p].push(D.bone.pop());D.drawn++;tone(520,.07,'sine',.08,760);return true}
function dPass(p){D.passes++;D.note=dName(p)+(D.drawn?` drew ${D.drawn} and`:'')+' passed (no moves)';tone(220,.12,'triangle',.07,160);if(D.passes>=2){dEnd(0,true);return}dNext()}
function dNext(){D.turn=dOther(D.turn);D.sel=-1;D.drawn=0;D.phase=D.mode===2&&!dDemo?'handoff':'play';dRender();dTurnStart()}
function dNewEnd(t,s){if(!D.chain.length)return t[1];const v=s==='L'?D.chain[0][0]:D.chain[D.chain.length-1][1];return t[0]===v?t[1]:t[0]}
function cpuDom(){
  if(scene!=='dom'||D.phase!=='play')return;const p=D.turn;if(!isCPU(p))return;
  const lvl=dDemo?1:S.dl,c=[];D.h[p].forEach((t,i)=>dOpts(t).forEach(s=>c.push({i,s,t})));
  if(c.length){let pick=c[Math.random()*c.length|0];
    if(lvl===1){let bs=-1e9;for(const k of c){const ne=dNewEnd(k.t,k.s),keep=D.h[p].filter((t,j)=>j!==k.i&&(t[0]===ne||t[1]===ne)).length,v=k.t[0]+k.t[1]+(k.t[0]===k.t[1]?4:0)+keep*3+Math.random();if(v>bs){bs=v;pick=k}}}
    dPlay(p,pick.i,pick.s);return}
  if(D.bone.length){dDraw(p);D.note=dName(p)+' is drawing…';dRender();D.timer=setTimeout(cpuDom,dDemo?480:430);return}
  dPass(p);
}
function dEnd(w,blocked){
  clearTimeout(D.timer);let pts=0;
  if(blocked){const a=pipSum(1),b=pipSum(2);w=a<b?1:b<a?2:0}
  const loser=w?dOther(w):0;if(w)pts=pipSum(loser);
  if(w&&!dDemo)D.sc[w]+=pts;
  D.phase='round';D.match=!!w&&!dDemo&&D.sc[w]>=S.dt;
  dRender();
  if(dDemo){D.timer=setTimeout(dDeal,2400);return}
  const one=D.mode===1,you=one&&w===1;
  $('drTitle').textContent=D.match?(one?(w===1?'You win the match!':'CPU wins the match'):dName(w)+' wins the match!'):!w?"Blocked: it's a tie":one?(w===1?'You win the round!':'CPU wins the round'):dName(w)+' wins the round!';
  $('drTitle').style.color=w?COL[w]:'#ff6a13';
  $('drWhy').textContent=blocked?'Nobody could move, so the hand with fewer dots wins.':'Domino! '+(one&&w===1?'You':dName(w))+' played the last tile.';
  $('drPts').textContent=w?`+${pts} points: the dots left in ${one&&loser===1?'your':dName(loser)+"'s"} hand`:'Both hands had the same dots. No points this round.';
  $('drTiles').innerHTML=(w?D.h[loser]:[]).map(handTile).join('');
  $('drScore').textContent=`${dName(1)} ${D.sc[1]} · ${dName(2)} ${D.sc[2]} · playing to ${S.dt}`;
  $('drBtns').innerHTML=D.match?'<button class="btn" id="drAgain">Play again</button><button class="btn bw" id="drMenu">Menu</button>':'<button class="btn" id="drNext">Next round</button><button class="btn bw" id="drMenu">Menu</button>';
  if(D.match){$('drAgain').onclick=()=>dStart(D.mode);$('drMenu').onclick=()=>{D.live=false;openDMenu()};D.live=false}
  else{$('drNext').onclick=()=>{ac();dDeal()};$('drMenu').onclick=openDMenu}
  $('dround').classList.remove('hide');
  if(w&&(D.mode===2||you)){confetti();buzz([40,40,80]);[523,659,784,1046].forEach((f,k)=>tone(f,.18,'square',.09,0,.1+k*.09))}
  else if(w){[392,330,262].forEach((f,k)=>tone(f,.25,'triangle',.11,0,.1+k*.14))}
}
function drawBoard(){
  const el=$('dBoard'),W=el.clientWidth,H=el.clientHeight,svg=$('dSvg');if(!W||!H)return;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const n=D.chain.length;
  if(!n){svg.innerHTML=D.phase==='play'&&!isCPU(D.turn)?`<text x="${W/2}" y="${H/2}" text-anchor="middle" dominant-baseline="middle" fill="rgba(255,255,255,.7)" font-family="Rubik,system-ui" font-size="16" font-weight="700">Play any tile to start</text>`:'';return}
  const ws=D.chain.map(t=>t[0]===t[1]?1:2),tot=ws.reduce((a,b)=>a+b,0),pad=18,RH=2.3;let best=null;
  const cand=[];for(let C=4;C<=32;C++){let rows=1,cur=0;for(const w of ws){if(cur+w>C){rows++;cur=0}cur+=w}cand.push({C,rows,u:Math.min((W-2*pad)/(rows===1?tot:C),(H-2*pad)/(rows*RH),46)})}
  const mu=Math.max(...cand.map(c=>c.u));for(const c of cand)if(c.u>=mu*.85&&(!best||c.rows<best.rows||(c.rows===best.rows&&c.u>best.u)))best=c;
  const {C,u,rows}=best,R=[[]];let cur=0;
  D.chain.forEach((t,i)=>{if(cur+ws[i]>C){R.push([]);cur=0}R[R.length-1].push(i);cur+=ws[i]});
  const used=rows===1?tot:C,X0=(W-used*u)/2,Y0=(H-rows*RH*u)/2,sel=D.sel>=0;let out='';
  R.forEach((row,r)=>{const y=Y0+r*RH*u,rtl=r%2===1;let x=rtl?X0+used*u:X0;
    for(const i of row){const t=D.chain[i],w=ws[i]*u;if(rtl)x-=w;
      let hl=t===D.lastT?'#ffd23f':'';if(sel&&i===0)hl=ENDC[D.chain[0][0]];if(sel&&i===n-1)hl=ENDC[D.chain[n-1][1]];
      out+=t[0]===t[1]?tileSVG(t[0],t[1],x,y+(RH-2)*u/2,u,true,hl):tileSVG(rtl?t[1]:t[0],rtl?t[0]:t[1],x,y+(RH-1)*u/2,u,false,hl);
      if(!rtl)x+=w}});
  svg.innerHTML=out;
}
function dRender(){
  const bp=D.mode===2&&!dDemo?D.turn:1,tp=dOther(bp),play=D.phase==='play',mine=play&&!isCPU(D.turn)&&D.turn===bp;
  $('ds1').textContent=D.sc[1];$('ds2').textContent=D.sc[2];$('dsB').textContent=D.bone.length;
  $('dn1').textContent=dName(1);$('dn2').textContent=dName(2);
  $('dc1').classList.toggle('on',play&&D.turn===1);$('dc2').classList.toggle('on',play&&D.turn===2);
  const on=D.h[tp].length;$('dOpp').innerHTML=`<span>${dName(tp)} · ${on} tile${on===1?'':'s'}</span>`+`<i style="background:${COL[tp]}"></i>`.repeat(on);
  const hand=D.h[bp],hw=$('dHand').clientWidth||340,per=Math.min(Math.max(hand.length,1),9),tw=Math.max(28,Math.min(46,Math.floor((hw+6)/per)-6));
  $('dHand').style.setProperty('--tw',tw+'px');
  $('dHand').innerHTML=D.phase==='handoff'?hand.map(()=>`<span class="dt">${backTile(bp)}</span>`).join(''):hand.map((t,i)=>{const ok=mine&&dOpts(t).length>0;return `<button class="dt${mine?(ok?' ok':' no'):''}${i===D.sel?' sel':''}" data-i="${i}" aria-label="Tile ${t[0]} and ${t[1]}${ok?', playable':''}">${handTile(t)}</button>`}).join('');
  let act='';
  if(mine){
    if(D.sel>=0){const L=D.chain[0][0],R=D.chain[D.chain.length-1][1];act=`<button class="btn sm" data-side="L" style="background:${ENDC[L]};color:#2a1a10">Play on the ${L}</button><button class="btn sm" data-side="R" style="background:${ENDC[R]};color:#2a1a10">Play on the ${R}</button>`}
    else if(!canPlay(bp))act=D.bone.length?`<button class="btn sm b1" data-act="draw">Draw a tile (${D.bone.length} left)</button>`:`<button class="btn sm bw" data-act="pass">Pass</button>`;
  }
  $('dAct').innerHTML=act;
  const st=$('dStat');let t,bg=COL[D.turn];
  if(D.phase==='round')t='Round over',bg='#ff7a1a';
  else if(D.phase==='handoff')t='Pass the phone';
  else if(isCPU(D.turn))t=dDemo?dName(D.turn)+"'s turn":'CPU is thinking…';
  else t=D.mode===1?'Your turn':dName(D.turn)+"'s turn";
  st.textContent=t;st.style.background=bg;
  $('dHint').textContent=mine&&D.sel>=0?'This tile fits both ends. Pick a number.':mine&&!canPlay(bp)?(D.bone.length?'No tile fits. Draw from the boneyard.':'No tile fits and the boneyard is empty.'):D.note;
  drawBoard();
}
$('dHand').addEventListener('click',e=>{
  const b=e.target.closest('button.dt');if(!b||D.phase!=='play'||isCPU(D.turn))return;ac();
  const p=D.turn,i=+b.dataset.i,o=dOpts(D.h[p][i]);
  if(!o.length){b.classList.remove('bad');void b.offsetWidth;b.classList.add('bad');tone(140,.08,'square',.05);return}
  if(o.length===1){dPlay(p,i,o[0]);return}
  D.sel=D.sel===i?-1:i;dRender();
});
$('dAct').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||D.phase!=='play'||isCPU(D.turn))return;ac();const p=D.turn;
  if(b.dataset.side&&D.sel>=0){dPlay(p,D.sel,b.dataset.side);return}
  if(b.dataset.act==='draw'){dDraw(p);dRender()}else if(b.dataset.act==='pass')dPass(p);
});
const dRO=new ResizeObserver(()=>drawBoard());dRO.observe($('dBoard'));
window.addEventListener('resize',()=>{if(scene==='dom')dRender()});
function dHideCards(){for(const o of ['dround','dpass','dhelp'])$(o).classList.add('hide')}
function dStop(){dDemo=false;clearTimeout(D.timer)}
function dStartDemo(){dStop();dDemo=true;D.live=false;D.mode=1;D.sc={1:0,2:0};dDeal()}
function openDMenu(){clearTimeout(D.timer);dHideCards();segU.forEach(f=>f());$('dResume').classList.toggle('hide',!D.live);if(!D.live&&!dDemo)dStartDemo();show('dmenu')}
function dStart(mode){ac();dStop();dHideCards();D.mode=mode;D.live=true;D.sc={1:0,2:0};show(null);dDeal();tone(440,.1,'square',.08);tone(880,.15,'square',.08,0,.1)}
seg('dl','dl');seg('dt','dt');seg('dsnd','snd');
$('dgo1').onclick=()=>dStart(1);$('dgo2').onclick=()=>dStart(2);
$('dResume').onclick=()=>{ac();show(null);dRender();if(D.phase==='round')$('dround').classList.remove('hide');else dTurnStart()};
$('dMenuBtn').onclick=openDMenu;
$('dHome').onclick=()=>{dStop();dHideCards();scene='home';show('home')};
$('dpGo').onclick=()=>{ac();$('dpass').classList.add('hide');D.phase='play';dRender();dTurnStart()};
$('dHowM').onclick=$('dHelpBtn').onclick=()=>$('dhelp').classList.remove('hide');
$('dHelpOk').onclick=()=>$('dhelp').classList.add('hide');
$('pickDom').onclick=()=>{ac();scene='dom';openDMenu()};
