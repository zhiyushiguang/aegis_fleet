(function(){
 'use strict';
 const shell=document.getElementById('gameShell'),stage=document.getElementById('gameStage'),poster=document.getElementById('readyPoster'),close=document.getElementById('closeGame'),fileNote=document.getElementById('fileNote');
 let frame=null;
 if(location.protocol==='file:'){fileNote.hidden=false;}
 const go=()=>shell.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 function play(){
  go();
  if(location.protocol==='file:'){fileNote.hidden=false;return;}
  if(frame){frame.focus();return;}
  frame=document.createElement('iframe');frame.id='deepGame';frame.title='深海回声潜航游戏';frame.allow='autoplay; fullscreen; gamepad';frame.src='web/game.html';frame.setAttribute('allowfullscreen','');
  frame.addEventListener('load',()=>{try{frame.contentWindow.focus();}catch(_){}});
  poster.hidden=true;stage.appendChild(frame);close.hidden=false;
 }
 document.querySelectorAll('[data-play]').forEach(button=>button.addEventListener('click',play));
 close.addEventListener('click',()=>{if(frame){frame.remove();frame=null;}poster.hidden=false;close.hidden=true;});
 document.getElementById('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await shell.requestFullscreen();}catch(_){shell.classList.toggle('expanded');}if(frame)frame.focus();});
 document.addEventListener('fullscreenchange',()=>{document.getElementById('fullscreen').textContent=document.fullscreenElement?'退出全屏 ↙':'全屏 ↗';});
 if(new URLSearchParams(location.search).get('play')==='1'&&location.protocol!=='file:')play();
})();
