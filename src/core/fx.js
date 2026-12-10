/* ---------- effects ---------- */
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const L=$('conf'),cs=['#ffd23f','#1f6fff','#ff2d55','#22c55e','#ff7a1a'];
  for(let i=0;i<70;i++){const s=document.createElement('i');s.style.left=Math.random()*100+'%';s.style.background=cs[i%5];s.style.setProperty('--dx',rnd(-140,140)+'px');s.style.setProperty('--r',rnd(-720,720)+'deg');s.style.animationDelay=rnd(0,.3)+'s';s.style.animationDuration=rnd(1.1,1.9)+'s';L.appendChild(s);setTimeout(()=>s.remove(),2400)}}
