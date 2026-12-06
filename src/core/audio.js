/* ---------- sound ---------- */
let AC=null;
function ac(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume().catch(()=>{});}
function tone(f,d,type,v,f2,delay=0){if(!S.snd||!AC||(demo&&(scene==='hockey'||scene==='home'))||(scene==='ttt'&&tDemo)||(scene==='dom'&&dDemo)||(xMute&&!CORE.includes(scene)))return;try{const t=AC.currentTime+delay,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const buzz=ms=>{if((!demo||(scene==='ttt'&&!tDemo)||(scene==='dom'&&!dDemo)||(!CORE.includes(scene)&&!xMute))&&navigator.vibrate)try{navigator.vibrate(ms)}catch(e){}};
