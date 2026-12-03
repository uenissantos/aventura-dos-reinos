const COORDS={1:[173,257],2:[172,332],3:[173,405],4:[247,415],5:[337,419],6:[350,491],7:[348,574],8:[348,658],9:[305,710],10:[242,709],11:[161,716],12:[143,794],13:[143,872],14:[142,956],15:[141,1031],16:[194,1103],17:[280,1102],18:[357,1103],19:[430,1087],20:[431,995],21:[435,912],22:[463,836],23:[551,829],24:[652,833],25:[654,916],26:[651,1002],27:[694,1105],28:[768,1102],29:[863,1104],30:[964,1094],31:[970,972],32:[973,883],33:[971,779],34:[971,672],35:[963,574],36:[856,568],37:[762,567],38:[666,568],39:[568,568],40:[476,562],41:[472,429],42:[469,328],43:[483,239],44:[593,235],45:[692,234],46:[750,306],47:[753,399],48:[869,464],49:[998,462],50:[1055,376],51:[1060,277],52:[1056,178],53:[1160,132],54:[1260,196],55:[1261,295],56:[1257,393],57:[1182,470],58:[1143,568],59:[1234,673],60:[1335,590],61:[1338,494],62:[1338,396],63:[1338,287],64:[1407,237],65:[1492,282],66:[1486,393],67:[1494,488],68:[1490,590],69:[1491,688],70:[1399,759],71:[1284,755],72:[1178,755],73:[1069,763],74:[1054,860],75:[1051,961],76:[1055,1064],77:[1173,1123],78:[1253,1124],79:[1345,1127]};
const MAP_W=1561,MAP_H=1214,END=79,START=[175,190];
const HOLES=[15,26,38,49,55,61,71,76];
const SHORTCUTS={4:10,10:4,21:25,25:21,60:68,68:60};
const WAY={8:[[350,710]],15:[[143,1103]],21:[[433,833]],26:[[650,1104]],45:[[750,236]],47:[[750,463]],49:[[1055,463]],52:[[1055,131]],53:[[1260,131]],56:[[1257,469]],57:[[1147,469]],58:[[1147,673]],59:[[1334,673]],63:[[1338,240]],64:[[1492,240]],69:[[1490,757]],76:[[1057,1124]]};
const CHARS={
 Dinossauro:{img:'img/dinossauro.png',n:5,ratio:269/240,h:72},
 Guerreiro:{img:'img/guerreiro.png',n:5,ratio:150/240,h:92},
 Anjo:{img:'img/anjo.png',n:5,ratio:193/240,h:86},
 Mago:{img:'img/mago.png',n:5,ratio:270/240,h:88}
};
const ALIASES={Dinossauro:['dinossauro','dino','dinosauro'],Guerreiro:['guerreiro'],Anjo:['anjo'],Mago:['mago']};
function housePos(n){return n<=0?START:COORDS[n]}

function createBoard(stage,smooth){
 stage.innerHTML='<img class="map" src="img/mapa.jpg" draggable="false"><div class="holes"></div><div class="tokens"></div>';
 if(smooth)stage.classList.add('smooth');
 const holesEl=stage.querySelector('.holes'),tokEl=stage.querySelector('.tokens');
 HOLES.forEach(n=>{const d=document.createElement('div');d.className='hole';d.style.left=(COORDS[n][0]/MAP_W*100)+'%';d.style.top=(COORDS[n][1]/MAP_H*100)+'%';d.style.animationDelay=(-n*0.37)+'s';holesEl.appendChild(d)});
 let toks={},key='',hf=0;
 function fit(){stage.style.setProperty('--u',(stage.clientWidth/MAP_W)+'px')}
 function build(players){
  tokEl.innerHTML='';toks={};
  players.forEach(p=>{
   const c=CHARS[p.name];if(!c)return;
   const el=document.createElement('div');el.className='token';
   el.innerHTML='<div class="body"><div class="bubble"></div><div class="flip"><div class="sprite"></div></div></div>';
   const sp=el.querySelector('.sprite');
   sp.style.cssText=`height:calc(var(--u)*${c.h});width:calc(var(--u)*${c.h*c.ratio});background:url(${c.img}) 0 0/${c.n*100}% 100% no-repeat`;
   tokEl.appendChild(el);
   toks[p.name]={el,body:el.querySelector('.body'),bubble:el.querySelector('.bubble'),flip:el.querySelector('.flip'),sp,c,f:0,walking:false};
  });
 }
 function update(s){
  const ps=s.players||[];
  const k=ps.map(p=>p.name).join(',');
  if(k!==key){key=k;build(ps)}
  ps.forEach((p,i)=>{
   const t=toks[p.name];if(!t)return;
   const off=(i-(ps.length-1)/2)*30;
   t.el.style.left=((p.x+off)/MAP_W*100)+'%';
   t.el.style.top=((p.y+16)/MAP_H*100)+'%';
   t.el.style.zIndex=Math.round(p.y)+(s.turn===i?5:0);
   t.body.style.transform=`scale(${p.scale})rotate(${p.rot}deg)`;
   t.body.style.opacity=p.op;
   t.flip.style.transform=`scaleX(${p.face})`;
   t.walking=!!p.walking;
   const txt=(s.label&&s.label.name===p.name)?s.label.text:'';
   if(t.bubble.textContent!==txt){t.bubble.textContent=txt;t.bubble.classList.toggle('show',!!txt)}
   t.el.classList.toggle('turn',s.turn===i&&!s.winner);
  });
 }
 setInterval(()=>{
  hf=(hf+1)%6;
  stage.querySelectorAll('.hole').forEach(h=>h.style.backgroundPosition=(hf*20)+'% 0');
  for(const n in toks){const t=toks[n];t.f=t.walking?(t.f+1)%t.c.n:0;t.sp.style.backgroundPosition=(t.f*100/(t.c.n-1))+'% 0'}
 },105);
 fit();addEventListener('resize',fit);
 return{update,fit};
}
