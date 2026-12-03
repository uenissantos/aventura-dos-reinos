const stage=document.getElementById('stage'),box=document.getElementById('box');
const board=createBoard(stage,true);let scale=1;
function layout(){const r=MAP_W/MAP_H,w=Math.min(box.clientWidth,box.clientHeight*r)*scale*0.98;stage.style.width=w+'px';board.fit()}
addEventListener('resize',layout);layout();
async function poll(){
 try{const r=await fetch('/api/state',{cache:'no-store'});if(r.ok){const s=await r.json();
  if(s.tvScale&&s.tvScale!==scale){scale=s.tvScale;layout()}
  board.update(s);
  document.getElementById('players').innerHTML=(s.players||[]).map(p=>`<span class="chip">${p.name}: ${p.pos}</span>`).join('');
  document.getElementById('tvTurn').textContent=s.winner?'🏆 '+s.winner+' venceu!':(s.players&&s.players.length?'Vez de '+s.players[s.turn].name:'Aguardando partida…');
 }}catch(e){}
 setTimeout(poll,110);
}
poll();
