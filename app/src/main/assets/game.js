const $=id=>document.getElementById(id);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function tween(ms,fn){return new Promise(res=>{const t0=performance.now();(function f(t){const k=Math.min(1,(t-t0)/ms);fn(k);if(k<1)requestAnimationFrame(f);else res()})(t0)})}
const SCALES=[['Ajustar',1],['Grande',.85],['Médio',.7],['Pequeno',.55]];
let chosen=[],players=[],turn=0,winner=null,busy=false,label=null,epoch=0;
let phoneScale=+(localStorage.getItem('ps')||1),tvScale=+(localStorage.getItem('ts')||1),voiceOn=false,lastPush=0;
const board=createBoard($('stage'));
function say(t){$('message').textContent=t}
function snapshot(){return{players:players.map(p=>({name:p.name,pos:p.pos,x:p.x,y:p.y,face:p.face,walking:p.walking,scale:p.scale,rot:p.rot,op:p.op})),turn,winner,label,tvScale}}
function push(force){
 const s=snapshot();board.update(s);
 const now=performance.now();
 if(window.AndroidGame&&(force||now-lastPush>80)){lastPush=now;AndroidGame.publishState(JSON.stringify(s))}
}
function renderUI(){
 $('players').innerHTML=players.map((p,i)=>`<div class="player"><b>${p.name} ${i===turn&&!winner?'◀':''}</b><strong>Casa ${p.pos}/${END}</strong></div>`).join('')||'Nenhum jogador ainda';
 $('currentTurn').textContent=winner?'🏆 '+winner:players.length?players[turn].name:'Configure os jogadores';
 $('manualWho').textContent=players.length&&!winner?players[turn].name+':':'—';
 $('manualBtns').innerHTML=[1,2,3,4,5,6].map(n=>`<button data-n="${n}" ${busy||winner||!players.length?'disabled':''}>${n}</button>`).join('');
 document.querySelectorAll('#manualBtns button').forEach(b=>b.onclick=()=>{if(players.length)move(players[turn].name,+b.dataset.n)});
 push(true);
}
function thumb(n){const c=CHARS[n];return `<div class="thumb" style="height:64px;width:${64*c.ratio}px;background-image:url(${c.img});background-size:${c.n*100}% 100%"></div>`}
function choices(){
 $('characterChoices').innerHTML=Object.keys(CHARS).map(n=>`<button class="choice ${chosen.includes(n)?'selected':''}" data-n="${n}">${thumb(n)}${n}</button>`).join('');
 document.querySelectorAll('.choice').forEach(b=>b.onclick=()=>{const n=b.dataset.n;const i=chosen.indexOf(n);if(i>=0)chosen.splice(i,1);else if(chosen.length<4)chosen.push(n);choices()});
}
function sizeButtons(){
 const mk=(id,cur,key)=>{$(id).innerHTML=SCALES.map(([t,v])=>`<button class="alt ${cur===v?'on':''}" data-v="${v}">${t}</button>`).join('');
  $(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{const v=+b.dataset.v;if(key==='ps')phoneScale=v;else tvScale=v;localStorage.setItem(key,v);applySizes()})};
 mk('phoneSizes',phoneScale,'ps');mk('tvSizes',tvScale,'ts');
}
function applySizes(){$('stage').style.width=(phoneScale*100)+'%';board.fit();sizeButtons();push(true)}
function start(){
 if(chosen.length<2)return say('Escolha ao menos dois personagens.');
 epoch++;busy=false;label=null;
 players=chosen.map(n=>({name:n,pos:0,x:START[0],y:START[1],face:1,walking:false,scale:1,rot:0,op:1}));
 turn=0;winner=null;renderUI();say('A aventura começou! Vez de '+players[0].name);
}
function reset(){epoch++;busy=false;chosen=[];players=[];turn=0;winner=null;label=null;choices();renderUI();say('Partida reiniciada.')}
function setLabel(name,text){label={name,text};push(true)}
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
async function move(name,steps){
 if(busy)return say('Aguarde o movimento terminar.');
 if(!players.length||winner)return say('Comece ou reinicie a partida.');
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
  const pts=(WAY[h-1]||[]).concat([COORDS[h]]);
  await walkTo(p,pts,0.3,ep);if(ep!==epoch)return;
  p.pos=h;
 }
 let msg=`${p.name} parou na casa ${p.pos}.`;
 if(p.pos===END){winner=p.name;msg=`🏆 ${p.name} chegou ao FIM e venceu!`}
 else if(HOLES.includes(p.pos)){
  const land=p.pos;
  const cand=[];for(let b=3;b<=10;b++){const d=land-b;if(d>=1&&!HOLES.includes(d)&&!SHORTCUTS[d])cand.push(b)}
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
 if(!winner)turn=(turn+1)%players.length;
 if(!winner)msg+=` Próximo: ${players[turn].name}.`;
 busy=false;renderUI();say(msg);
}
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
