seg('diff','diff');seg('target','target');seg('pow','pow');seg('snd','snd');
function start(mode){ac();S.mode=mode;save();demo=false;newMatch();state='play';show(null);banner('FACE OFF!','First to '+S.target,'#ff7a1a');tone(440,.1,'square',.08);tone(880,.15,'square',.08,0,.1)}
function toMenu(){scene='hockey';demo=true;newMatch();state='play';segU.forEach(f=>f());show('menu');recLine()}
function showOver(){
  state='over';const w=winner;
  if(S.mode===1){if(w===1)rec.w++;else rec.l++;save();$('winner').textContent=w===1?'You win!':'CPU wins!'}
  else $('winner').textContent=NAME[w]+' wins!';
  $('winner').style.color=COL[w];$('final').textContent=`${score[1]} – ${score[2]}`;$('final').style.color='#2a1a10';
  $('again').className='btn '+(w===1?'b1':'b2');show('over');
  if(w===1||S.mode===2)[523,659,784,1046,1318].forEach((f,i)=>tone(f,.2,'square',.08,0,i*.1));else[392,330,262,196].forEach((f,i)=>tone(f,.25,'triangle',.1,0,i*.14));
}
function pause(){if(demo||state==='over'||state==='pause')return;pstate=state;state='pause';$('pinfo').textContent=`${S.mode===1?'You':'Blue'} ${score[1]} – ${score[2]} ${S.mode===1?'CPU':'Red'} · first to ${S.target}`;show('paused')}
let pstate='play';
$('go1').onclick=()=>start(1);$('go2').onclick=()=>start(2);
$('pause').onclick=pause;
$('resume').onclick=()=>{state=pstate;show(null);lastT=performance.now()};
$('restart').onclick=()=>start(S.mode);$('quit').onclick=toMenu;
$('again').onclick=()=>start(S.mode);$('tomenu').onclick=toMenu;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='p'){if(state==='pause')$('resume').click();else pause()}});
window.addEventListener('resize',resize);
$('pickHockey').onclick=()=>{ac();toMenu()};
$('hBack').onclick=()=>{scene='home';show('home')};
