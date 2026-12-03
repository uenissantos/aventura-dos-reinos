const stage=document.getElementById('stage'),box=document.getElementById('box'),ov=document.getElementById('overlay'),snd=document.getElementById('sound');
const board=createBoard(stage,true);let scale=1;
function layout(){const r=MAP_W/MAP_H,w=Math.min(box.clientWidth,box.clientHeight*r)*scale*0.98;stage.style.width=w+'px';board.fit()}
addEventListener('resize',layout);layout();
/* música (a TV toca quando o celular manda) */
let audio=null,wantMusic=false,loading=false;
async function ensureAudio(){
 if(audio||loading)return;loading=true;
 try{const r=await fetch('img/musica.mp3');const b=await r.blob();audio=new Audio(URL.createObjectURL(b));audio.loop=true;audio.volume=.7}catch(e){}
 loading=false;
}
async function musicSync(){
 if(wantMusic){await ensureAudio();if(audio&&audio.paused){audio.play().then(()=>{snd.style.display='none'}).catch(()=>{snd.style.display='block'})}}
 else{if(audio&&!audio.paused)audio.pause();snd.style.display='none'}
}
function unlock(){if(wantMusic)musicSync()}
['click','keydown','touchstart'].forEach(e=>addEventListener(e,unlock));
async function poll(){
 try{const r=await fetch('/api/state',{cache:'no-store'});if(r.ok){const s=await r.json();
  if(s.tvScale&&s.tvScale!==scale){scale=s.tvScale;layout()}
  board.update(s);
  renderOverlay(ov,s,false);
  const m=!!s.music;if(m!==wantMusic){wantMusic=m;musicSync()}
  document.getElementById('players').innerHTML=(s.players||[]).map(p=>`<span class="chip">${p.name}: ${posName(p.pos)}${p.skip>0?' ⏸'+p.skip:''}</span>`).join('');
  document.getElementById('tvTurn').textContent=s.winner?'🏆 '+s.winner+' venceu!':(s.players&&s.players.length?'Vez de '+s.players[s.turn].name:'Aguardando partida…');
 }}catch(e){}
 setTimeout(poll,110);
}
poll();
