const cv=$('c'),ctx=cv.getContext('2d');
const W=600,RIM=22,GOAL=210,PR=40,PK=22,MAXV=2300,ORB=26;
const COL={1:'#1f6fff',2:'#ff2d55'},DARK={1:'#0b3fae',2:'#b3123a'},NAME={1:'Blue',2:'Red'};
const POW={giant:{c:'#ffd23f',t:'GIANT!',d:'paddle'},multi:{c:'#b15cff',t:'MULTI-PUCK!',d:'chaos'},shield:{c:'#22c55e',t:'SHIELD!',d:'goal locked'},freeze:{c:'#5cc8ff',t:'FREEZE!',d:'rival slowed'}};
const AISPD=[480,800,1150,1650],AIERR=[70,34,12,0],AIDEL=[.14,.07,.03,0];
let H=1000,sc=1,ox=0,oy=0,land=false,dpr=1,SW=0,SH=0,table=null;
