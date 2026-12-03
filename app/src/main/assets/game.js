const $=id=>document.getElementById(id);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const raf=cb=>document.hidden?setTimeout(()=>cb(performance.now()),40):requestAnimationFrame(cb);
function tween(ms,fn){return new Promise(res=>{const t0=performance.now();(function f(t){const k=Math.min(1,Math.max(0,(performance.now()-t0)/ms));fn(k);if(k<1)raf(f);else res()})(t0)})}
const SCALES=[['Ajustar',1],['Grande',.85],['Médio',.7],['Pequeno',.55]];
let chosen=[],players=[],turn=0,winner=null,busy=false,label=null,epoch=0,phase='setup',viewScore=false;
let wins=JSON.parse(localStorage.getItem('wins')||'{}');Object.keys(CHARS).forEach(n=>wins[n]=wins[n]||0);
let musicOn=localStorage.getItem('music')!=='0',tvOn=false,exitArm=0;
let phoneScale=+(localStorage.getItem('ps')||1),tvScale=+(localStorage.getItem('ts')||1),voiceOn=false,lastPush=0;
const board=createBoard($('stage'));
const bgm=$('bgm');
function say(t){$('message').textContent=t}
function snapshot(){return{players:players.map(p=>({name:p.name,pos:p.pos,skip:p.skip,x:p.x,y:p.y,face:p.face,walking:p.walking,scale:p.scale,rot:p.rot,op:p.op})),turn,winner,label,tvScale,phase,scores:wins,music:musicOn&&phase==='play'&&players.length>0&&tvOn}}
function push(force){
 const s=snapshot();board.update(s);
 const now=performance.now();
 if(window.AndroidGame&&(force||now-lastPush>80)){lastPush=now;AndroidGame.publishState(JSON.stringify(s))}
}
function saveWins(){localStorage.setItem('wins',JSON.stringify(wins))}
function renderUI(){
 $('players').innerHTML=players.map((p,i)=>`<div class="player"><b>${p.name} ${i===turn&&!winner?'◀':''}${p.skip>0?`<span class="badge">preso: ${p.skip}</span>`:''}</b><strong>Casa ${posName(p.pos)}</strong></div>`).join('')||'Nenhum jogador ainda';
 $('currentTurn').textContent=winner?'🏆 '+winner:players.length?players[turn].name:'Configure os jogadores';
 $('manualWho').textContent=players.length&&!winner?players[turn].name+':':'—';
 $('manualBtns').innerHTML=[1,2,3,4,5,6].map(n=>`<button data-n="${n}" ${busy||winner||!players.length?'disabled':''}>${n}</button>`).join('');
 document.querySelectorAll('#manualBtns button').forEach(b=>b.onclick=()=>{if(players.length)move(players[turn].name,+b.dataset.n)});
 const s=snapshot();
 renderOverlay($('overlay'),(viewScore&&phase==='play')?Object.assign({},s,{phase:'score'}):s,true);
 bindOverlay();
 audioSync();
 push(true);
}
function bindOverlay(){
 const b=id=>$(id);
 if(b('ovAgain'))b('ovAgain').onclick=()=>{viewScore=false;if(players.length)restartSame();else renderUI()};
 if(b('ovNew'))b('ovNew').onclick=()=>{viewScore=false;reset()};
 if(b('ovZero'))b('ovZero').onclick=()=>{Object.keys(wins).forEach(k=>wins[k]=0);saveWins();$('overlay')._key='';renderUI()};
 if(b('ovClose'))b('ovClose').onclick=()=>{if(phase==='score'){viewScore=false;reset()}else{viewScore=false;$('overlay')._key='';renderUI()}};
}
function thumb(n){return thumbHtml(n,64)}
function choices(){
 $('characterChoices').innerHTML=Object.keys(CHARS).map(n=>`<button class="choice ${chosen.includes(n)?'selected':''}" data-n="${n}">${thumb(n)}${n} <small>🏆 ${wins[n]||0}</small></button>`).join('');
 document.querySelectorAll('.choice').forEach(b=>b.onclick=()=>{const n=b.dataset.n;const i=chosen.indexOf(n);if(i>=0)chosen.splice(i,1);else if(chosen.length<4)chosen.push(n);choices()});
}
function sizeButtons(){
 const mk=(id,cur,key)=>{$(id).innerHTML=SCALES.map(([t,v])=>`<button class="alt ${cur===v?'on':''}" data-v="${v}">${t}</button>`).join('');
  $(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{const v=+b.dataset.v;if(key==='ps')phoneScale=v;else tvScale=v;localStorage.setItem(key,v);applySizes()})};
 mk('phoneSizes',phoneScale,'ps');mk('tvSizes',tvScale,'ts');
}
function applySizes(){$('stage').style.width=(phoneScale*100)+'%';board.fit();sizeButtons();push(true)}
function newPlayers(){return chosen.map(n=>({name:n,pos:0,skip:0,x:START[0],y:START[1],face:1,walking:false,scale:1,rot:0,op:1}))}
function start(){
 if(chosen.length<2)return say('Escolha ao menos dois personagens.');
 epoch++;busy=false;label=null;phase='play';viewScore=false;
 players=newPlayers();turn=0;winner=null;renderUI();say('A aventura começou! Vez de '+players[0].name);
}
function restartSame(){
 epoch++;busy=false;label=null;phase='play';winner=null;
 players=newPlayers();turn=0;renderUI();say('Nova partida! Vez de '+players[0].name);
}
function reset(){epoch++;busy=false;chosen=[];players=[];turn=0;winner=null;label=null;phase='setup';viewScore=false;choices();renderUI();say('Partida reiniciada.')}
function setLabel(name,text){label={name,text};push(true)}
function wayBack(h){return(WAY[h-1]||[]).slice().reverse().concat([h-1<=0?START:COORDS[h-1]])}
async function walkTo(p,pts,speed,ep){
 p.walking=true;
 for(const [tx,ty] of pts){
  const x0=p.x,y0=p.y,d=Math.hypot(tx-x0,ty-y0);
  if(d<1)continue;
  if(Math.abs(tx-x0)>6)p.face=tx>x0?1:-1;
  await tween(d/speed,k=>{p.x=x0+(tx-x0)*k;p.y=y0+(ty-y0)*k;push()});
  if(ep!==epoch)return;
 }
 p.walking=false;push(true);
}
const SPECIAL=n=>HOLES.includes(n)||SHORTCUTS[n]||SIGNS.includes(n)||n===TRAP;
function nextTurn(){
 let guard=0;
 do{
  turn=(turn+1)%players.length;
  const q=players[turn];
  if(q.skip>0){q.skip--;setLabel(q.name,q.skip>0?`Perdeu a vez! Faltam ${q.skip}`:'Perdeu a vez! (última)');say(`${q.name} perdeu a vez${q.skip>0?` (faltam ${q.skip})`:''}.`);}
  else break;
 }while(++guard<50);
}
async function move(name,steps){
 if(busy)return say('Aguarde o movimento terminar.');
 if(!players.length||winner||phase!=='play')return say('Comece ou reinicie a partida.');
 const i=players.findIndex(p=>p.name===name);
 if(i<0)return say('Esse personagem não participa desta partida.');
 if(i!==turn)return say('Agora é a vez de '+players[turn].name+'. Não movi ninguém.');
 if(!Number.isInteger(steps)||steps<1||steps>6)return say('Resultado inválido. O dado vai de 1 a 6.');
 const ep=epoch,p=players[i];
 busy=true;renderUI();
 setLabel(p.name,`Andar ${steps} ${steps>1?'casas':'casa'}`);
 say(`${p.name}: andar ${steps} ${steps>1?'casas':'casa'}.`);
 const from=p.pos,target=Math.min(END,from+steps);
 for(let h=from+1;h<=target;h++){
  await walkTo(p,(WAY[h-1]||[]).concat([COORDS[h]]),0.3,ep);if(ep!==epoch)return;
  p.pos=h;
 }
 let msg=`${p.name} parou na casa ${p.pos}.`,won=false;
 if(p.pos>=END){won=true}
 else if(HOLES.includes(p.pos)){
  const land=p.pos;
  const cand=[];for(let b=3;b<=10;b++){const d=land-b;if(d>=1&&!SPECIAL(d))cand.push(b)}
  const back=cand.length?cand[Math.floor(Math.random()*cand.length)]:3,dest=Math.max(1,land-back);
  setLabel(p.name,`Caiu no buraco negro! Volta ${back} casas`);
  say(`${p.name} caiu no buraco negro da casa ${land}! Volta ${back} casas, para a casa ${dest}.`);
  await sleep(1400);if(ep!==epoch)return;
  await tween(900,k=>{p.scale=1-k;p.rot=k*720;p.op=1-k;push()});
  if(ep!==epoch)return;
  p.pos=dest;p.x=COORDS[dest][0];p.y=COORDS[dest][1];
  await tween(600,k=>{p.scale=k;p.rot=(1-k)*-360;p.op=k;push()});
  p.scale=1;p.rot=0;p.op=1;
  msg=`${p.name} caiu no buraco negro (casa ${land}) e voltou ${back} casas, para a casa ${dest}.`;
 }
 else if(SHORTCUTS[p.pos]){
  const from2=p.pos,dest=SHORTCUTS[from2];
  setLabel(p.name,`Atalho! Da casa ${from2} para a ${dest}`);
  say(`${p.name} caiu na casa ${from2} e pegou o atalho até a casa ${dest}!`);
  await sleep(1200);if(ep!==epoch)return;
  await walkTo(p,[COORDS[dest]],0.3,ep);if(ep!==epoch)return;
  p.pos=dest;
  msg=`${p.name} pegou o atalho da casa ${from2} para a ${dest}.`;
 }
 else if(SIGNS.includes(p.pos)){
  const land=p.pos;
  setLabel(p.name,'Placa INÍCIO! Volta ao começo');
  say(`${p.name} caiu na placa INÍCIO da casa ${land} e volta ao começo!`);
  await sleep(1400);if(ep!==epoch)return;
  for(let h=land;h>=1;h--){
   await walkTo(p,wayBack(h),0.75,ep);if(ep!==epoch)return;
   p.pos=h-1;
  }
  p.x=START[0];p.y=START[1];p.face=1;p.pos=0;push(true);
  msg=`${p.name} caiu na placa INÍCIO (casa ${land}) e voltou ao começo.`;
 }
 else if(p.pos===TRAP){
  const lose=2+Math.floor(Math.random()*3);
  setLabel(p.name,`Alçapão! Perde a vez ${lose} rodadas`);
  say(`${p.name} caiu no alçapão da casa 79! Perde a vez por ${lose} rodadas.`);
  await sleep(1200);if(ep!==epoch)return;
  await tween(500,k=>{p.scale=1-k*.85;p.op=1-k*.6;push()});
  if(ep!==epoch)return;
  await tween(500,k=>{p.scale=.15+k*.85;p.op=.4+k*.6;push()});
  p.scale=1;p.op=1;p.skip=lose;
  msg=`${p.name} caiu no alçapão e perde a vez por ${lose} rodadas.`;
 }
 if(won){
  await walkTo(p,[],1,ep);
  winner=p.name;wins[winner]=(wins[winner]||0)+1;saveWins();
  setLabel(p.name,'🏆 Cheguei ao FIM!');
  busy=false;phase='trophy';renderUI();say(`🏆 ${p.name} chegou ao FIM e venceu!`);
  await sleep(1500);if(ep!==epoch)return;
  phase='trophy';renderUI();
  await sleep(6500);if(ep!==epoch)return;
  phase='score';renderUI();
  return;
 }
 nextTurn();
 msg+=` Próximo: ${players[turn].name}.`;
 busy=false;renderUI();say(msg);
}
/* música: TV se estiver espelhando, senão o celular */
function audioSync(){
 const want=musicOn&&phase==='play'&&players.length>0&&!tvOn;
 $('musicBtn').textContent=musicOn?'🎵 Música: ligada':'🔇 Música: desligada';
 if(window.AndroidGame&&AndroidGame.setPhoneMusic)AndroidGame.setPhoneMusic(want);
 if(want){if(bgm.paused)bgm.play().catch(()=>{})}else if(!bgm.paused)bgm.pause();
}
$('musicBtn').onclick=()=>{musicOn=!musicOn;localStorage.setItem('music',musicOn?'1':'0');renderUI()};
$('scoreBtn').onclick=()=>{viewScore=true;$('overlay')._key='';renderUI()};
setInterval(()=>{
 if(!window.AndroidGame)return;
 let t=false;try{t=AndroidGame.tvConnected()}catch(e){}
 if(t!==tvOn){tvOn=t;$('overlay')._key='';renderUI()}
},2000);
$('exitBtn').onclick=()=>{
 const now=Date.now();
 if(now-exitArm<4000){if(window.AndroidGame)AndroidGame.exitApp();return}
 exitArm=now;$('exitBtn').textContent='⏻ Toque de novo para encerrar';
 setTimeout(()=>{$('exitBtn').textContent='⏻ Encerrar app'},4000);
};
/* voz */
const NUMS={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10};
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function parse(raw){
 const w=norm(raw).match(/[a-z0-9]+/g)||[];
 const names=Object.keys(CHARS).filter(n=>ALIASES[n].some(a=>w.includes(a)));
 const nums=[...new Set(w.filter(x=>NUMS[x]||/^\d{1,2}$/.test(x)).map(x=>NUMS[x]||+x))];
 return{names,nums};
}
window.onVoiceResult=alts=>{
 if(typeof alts==='string')alts=[alts];
 const ps=alts.map(parse).filter(r=>r.names.length===1);
 if(!ps.length)return;
 const r=ps.find(r=>r.nums.length===1&&r.nums[0]>=1&&r.nums[0]<=6)||ps[0];
 if(busy)return say('Aguarde o movimento terminar.');
 if(r.nums.length!==1)return say(`Ouvi "${r.names[0]}", mas não entendi o número. Fale de novo.`);
 move(r.names[0],r.nums[0]);
};
window.onVoiceStatus=m=>{$('voiceStatus').textContent=m};
window.onVoiceState=on=>{voiceOn=on;$('voiceBtn').textContent=on?'🎙️ Microfone ligado (tocar para desligar)':'🎙️ Ligar microfone';$('voiceBtn').classList.toggle('on',on);if(!on)$('voiceStatus').textContent='Desligada'};
$('voiceBtn').onclick=()=>{
 if(!window.AndroidGame)return say('Microfone só funciona no aplicativo.');
 if(voiceOn)AndroidGame.stopVoice();else AndroidGame.startVoice();
};
$('startBtn').onclick=start;$('resetBtn').onclick=reset;
$('tvBtn').onclick=()=>{if(!window.AndroidGame)return;const u=AndroidGame.enableTv();say(u.startsWith('http')?'Abra na TV (mesmo Wi-Fi): '+u:u);if(u.startsWith('http')&&navigator.clipboard)navigator.clipboard.writeText(u).catch(()=>{})};
choices();applySizes();renderUI();
