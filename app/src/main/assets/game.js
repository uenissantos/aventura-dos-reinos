const chars=[['Dinossauro','🦖'],['Guerreiro','🛡️'],['Anjo','😇'],['Paladino','⚜️'],['Mago','🧙'],['Espadachim','⚔️']];
const bridges={6:14,16:23,27:35,39:48},traps={9:5,18:12,31:24,43:36,54:47};
const $=id=>document.getElementById(id);
let chosen=new Set(),players=[],turn=0,undoStack=[],winner=null;
function say(t){$('message').textContent=t}
function choices(){
 $('characterChoices').innerHTML=chars.map(([n,e])=>`<button class="choice ${chosen.has(n)?'selected':''}" data-n="${n}"><span>${e}</span>${n}</button>`).join('');
 document.querySelectorAll('.choice').forEach(b=>b.onclick=()=>{let n=b.dataset.n;if(chosen.has(n))chosen.delete(n);else if(chosen.size<4)chosen.add(n);else say('O limite é de quatro jogadores.');choices()});
}
function tileNumber(r,c){return r%2===0?r*10+c+1:r*10+10-c}
function draw(){
 let html='';
 for(let r=0;r<6;r++)for(let c=0;c<10;c++){
  const n=tileNumber(r,c),mark=bridges[n]?'🌉':traps[n]?'⚠️':n===60?'🏰':'';
  const tokens=players.filter(p=>p.pos===n).map(p=>p.emoji).join('');
  const type=bridges[n]?'bridge':traps[n]?'trap':n===60?'finish':'';
  html+=`<div class="tile ${type}" data-house="${n}"><span class="house-number">${n}</span><span class="mark">${mark}</span><div class="tokens">${tokens}</div></div>`;
 }
 $('board').innerHTML=html;
 $('players').innerHTML=players.map((p,i)=>`<div class="player"><b>${p.emoji} ${p.name} ${i===turn&&!winner?'◀':''}</b><strong>Casa ${p.pos}/60</strong></div>`).join('')||'Nenhum jogador ainda';
 $('playerSelect').innerHTML='<option value="">Personagem</option>'+players.map(p=>`<option>${p.name}</option>`).join('');
 $('currentTurn').textContent=winner?'🏆 '+winner:players.length?players[turn].name:'Configure os jogadores';
 if(window.AndroidGame)AndroidGame.publishState(JSON.stringify({players,turn,winner}));
}
function start(){
 if(chosen.size<2)return say('Escolha ao menos dois personagens.');
 players=[...chosen].map(n=>({name:n,emoji:chars.find(x=>x[0]===n)[1],pos:1}));
 turn=0;winner=null;undoStack=[];draw();say('A aventura começou! Vez de '+players[0].name);
}
function move(name,steps){
 if(!players.length||winner)return say('Comece ou reinicie a partida.');
 const i=players.findIndex(p=>p.name.toLowerCase()===String(name).toLowerCase());
 if(i<0)return say('Esse personagem não participa desta partida.');
 if(i!==turn)return say('Agora é a vez de '+players[turn].name+'. Não movi ninguém.');
 if(!Number.isInteger(steps)||steps<1||steps>6)return say('Resultado inválido. O dado deve mostrar de 1 a 6.');
 undoStack.push(JSON.stringify({players,turn,winner}));
 const p=players[i],from=p.pos,landing=Math.min(60,from+steps);
 let destination=landing,msg=`${p.name}: avançou ${steps} casa(s), de ${from} para ${landing}.`;
 if(bridges[landing]){destination=bridges[landing];msg+=` Ponte: avanço até a casa ${destination}.`;}
 else if(traps[landing]){destination=traps[landing];msg+=` Armadilha na casa ${landing}: recua até ${destination}.`;}
 p.pos=destination;
 if(destination===60){winner=p.name;msg+=` ${p.name} venceu!`;}
 else{turn=(turn+1)%players.length;msg+=` Próximo jogador: ${players[turn].name}.`;}
 draw();say(msg);
}
function undo(){
 if(!undoStack.length)return say('Nada para desfazer.');
 const s=JSON.parse(undoStack.pop());players=s.players;turn=s.turn;winner=s.winner;draw();say('Jogada desfeita.');
}
const nums={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6};
function normalize(s){return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
window.onVoiceResult=raw=>{
 const words=normalize(raw).match(/[a-z0-9]+/g)||[];
 const current=players[turn];
 if(!current)return say('Primeiro comece uma partida.');
 const name=normalize(current.name);
 if(!words.includes(name))return say(`Comando não aplicado. É a vez de ${current.name}; diga "${current.name}, quatro casas", por exemplo.`);
 const found=words.filter(w=>nums[w]||/^[1-6]$/.test(w));
 if(found.length!==1)return say('Não consegui identificar um único número de 1 a 6. Nenhuma peça foi movida.');
 const steps=nums[found[0]]||Number(found[0]);
 move(current.name,steps);
};
window.onVoiceStatus=msg=>{ $('voiceStatus').textContent=msg; };
$('startBtn').onclick=start;
$('resetBtn').onclick=()=>{chosen.clear();players=[];turn=0;winner=null;undoStack=[];choices();draw();say('Partida reiniciada.');};
$('moveBtn').onclick=()=>move($('playerSelect').value,Number($('stepsSelect').value));
$('undoBtn').onclick=undo;
$('voiceBtn').onclick=()=>{
 if(!players.length)return say('Comece uma partida antes de usar a voz.');
 if(window.AndroidGame){$('voiceStatus').textContent='Preparando microfone…';AndroidGame.startVoice();}
};
$('tvBtn').onclick=()=>{let u=AndroidGame.enableTv();say(u.startsWith('http')?'Abra na TV (mesmo Wi-Fi): '+u:u);if(u.startsWith('http')&&navigator.clipboard)navigator.clipboard.writeText(u).catch(()=>{});};
choices();draw();
