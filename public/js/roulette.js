// roulette.js — animated European wheel + full betting board.
(async () => {
  UI.mountHeader('roulette');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  const player = await CasinoAPI.ensure();
  UI.setName(player.name); UI.setBalance(player.balanceCents, false);

  const WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
  const RED = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
  const colorOf = n => n===0 ? 'green' : (RED.has(n) ? 'red':'black');
  const SEG = 360/37;

  // ---------- draw wheel ----------
  const svg = document.getElementById('wheel');
  const CX=160, CY=160, R=158;
  const NS='http://www.w3.org/2000/svg';
  WHEEL.forEach((n,i)=>{
    const a0=(i*SEG-90-SEG/2)*Math.PI/180, a1=((i+1)*SEG-90-SEG/2)*Math.PI/180;
    const p=document.createElementNS(NS,'path');
    const x0=CX+R*Math.cos(a0),y0=CY+R*Math.sin(a0),x1=CX+R*Math.cos(a1),y1=CY+R*Math.sin(a1);
    p.setAttribute('d',`M${CX},${CY} L${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} Z`);
    p.setAttribute('fill', n===0?'#0e7a4e':(RED.has(n)?'#c0392b':'#141414'));
    p.setAttribute('stroke','#e7c874'); p.setAttribute('stroke-width','.6');
    svg.appendChild(p);
    const am=(i*SEG-90)*Math.PI/180, tr=R-16;
    const t=document.createElementNS(NS,'text');
    t.setAttribute('x',CX+tr*Math.cos(am)); t.setAttribute('y',CY+tr*Math.sin(am));
    t.setAttribute('fill','#fff'); t.setAttribute('font-size','11'); t.setAttribute('font-weight','800');
    t.setAttribute('text-anchor','middle'); t.setAttribute('dominant-baseline','central');
    t.setAttribute('transform',`rotate(${i*SEG+90+ (i*SEG>90&&i*SEG<270?180:0)} ${CX+tr*Math.cos(am)} ${CY+tr*Math.sin(am)})`);
    t.textContent=n; svg.appendChild(t);
  });
  const hub=document.createElementNS(NS,'circle');
  hub.setAttribute('cx',CX);hub.setAttribute('cy',CY);hub.setAttribute('r',44);
  hub.setAttribute('fill','#2b1a10');hub.setAttribute('stroke','#e7c874');hub.setAttribute('stroke-width','3');
  svg.appendChild(hub);
  const ball=document.getElementById('ball');

  // ---------- betting board ----------
  const board=document.getElementById('board');
  const grid=document.createElement('div'); grid.className='grid'; board.appendChild(grid);
  const numAt=(row,col)=> row===0?3*(col+1): row===1?3*col+2:3*col+1;
  const cellByNum={};

  // Zero
  const zero=document.createElement('div'); zero.className='cell green zero'; zero.textContent='0';
  zero.style.gridColumn='1'; zero.style.gridRow='1/4'; grid.appendChild(zero);
  cellByNum[0]=zero;
  zero.onclick=()=>placeBet({type:'straight',numbers:[0]}, zero);

  for(let row=0;row<3;row++){
    for(let col=0;col<12;col++){
      const n=numAt(row,col);
      const c=document.createElement('div');
      c.className='cell '+colorOf(n); c.textContent=n;
      c.style.gridColumn=(col+2); c.style.gridRow=(row+1);
      c.onclick=()=>placeBet({type:'straight',numbers:[n]}, c);
      grid.appendChild(c); cellByNum[n]=c;
    }
    // column bet (2:1)
    const colId=[3,2,1][row];
    const cb=document.createElement('div'); cb.className='cell col'; cb.textContent='2:1';
    cb.style.gridColumn='14'; cb.style.gridRow=(row+1);
    cb.onclick=()=>placeBet({type:'column',numbers:[colId]}, cb);
    grid.appendChild(cb);
  }

  // outside bets row
  const out=document.createElement('div'); out.className='outside'; board.appendChild(out);
  const mk=(cls,label,bet)=>{const d=document.createElement('div');d.className='obet '+cls;d.textContent=label;
    d.onclick=()=>placeBet(bet,d);out.appendChild(d);return d;};
  const blank=document.createElement('div');blank.style.gridColumn='1';out.appendChild(blank);
  mk('','1st 12',{type:'dozen',numbers:[1]});
  mk('','2nd 12',{type:'dozen',numbers:[2]});
  mk('','3rd 12',{type:'dozen',numbers:[3]});
  const blank2=document.createElement('div');out.appendChild(blank2);
  // second outside row (even money)
  const blank3=document.createElement('div');blank3.style.gridColumn='1';out.appendChild(blank3);
  mk('','1-18',{type:'low',numbers:[]});
  mk('','EVEN',{type:'even',numbers:[]});
  mk('red','RED',{type:'red',numbers:[]});
  const b4=document.createElement('div');out.appendChild(b4);
  out.style.gridTemplateColumns='44px repeat(3,1fr) 52px';
  // third row
  const blank4=document.createElement('div');blank4.style.gridColumn='1';out.appendChild(blank4);
  mk('black','BLACK',{type:'black',numbers:[]});
  mk('','ODD',{type:'odd',numbers:[]});
  mk('','19-36',{type:'high',numbers:[]});
  const b5=document.createElement('div');out.appendChild(b5);

  // ---------- inside-edge hotspots (split/street/corner/six-line) ----------
  function buildHotspots(){
    board.querySelectorAll('.hotspot').forEach(h=>h.remove());
    const br=board.getBoundingClientRect();
    const rect=n=>{const r=cellByNum[n].getBoundingClientRect();return {l:r.left-br.left,t:r.top-br.top,w:r.width,h:r.height,cx:r.left-br.left+r.width/2,cy:r.top-br.top+r.height/2};};
    const add=(x,y,w,h,bet)=>{const hs=document.createElement('div');hs.className='hotspot';
      hs.style.left=(x-w/2)+'px';hs.style.top=(y-h/2)+'px';hs.style.width=w+'px';hs.style.height=h+'px';
      hs.onclick=(e)=>{e.stopPropagation();placeBetAt(bet,x,y);};board.appendChild(hs);};
    for(let row=0;row<3;row++)for(let col=0;col<12;col++){
      const n=numAt(row,col);const r=rect(n);
      if(col<11){const n2=numAt(row,col+1);add(r.l+r.w,r.cy,14,r.h-12,{type:'split',numbers:[n,n2]});}
      if(row<2){const n3=numAt(row+1,col);add(r.cx,r.t+r.h,r.w-12,14,{type:'split',numbers:[n,n3]});}
      if(col<11&&row<2){const a=n,b=numAt(row,col+1),c=numAt(row+1,col),d=numAt(row+1,col+1);
        add(r.l+r.w,r.t+r.h,14,14,{type:'corner',numbers:[a,b,c,d]});}
    }
    // streets (bottom edge of each visual column trio) + six-lines
    for(let col=0;col<12;col++){
      const bn=numAt(2,col);const r=rect(bn);
      add(r.cx,r.t+r.h,r.w-12,12,{type:'street',numbers:[numAt(0,col),numAt(1,col),numAt(2,col)]});
      if(col<11){add(r.l+r.w,r.t+r.h,14,12,{type:'sixline',numbers:[numAt(0,col),numAt(1,col),numAt(2,col),numAt(0,col+1),numAt(1,col+1),numAt(2,col+1)]});}
    }
  }
  requestAnimationFrame(buildHotspots);
  window.addEventListener('resize',()=>requestAnimationFrame(buildHotspots));

  // ---------- bet state ----------
  const chipTray=Chips.tray(document.getElementById('chipTray'));
  let bets=[]; let locked=false;
  const totalBetEl=document.getElementById('totalBet');
  function refreshTotal(){const t=bets.reduce((a,b)=>a+b.amountCents,0);totalBetEl.textContent=UI.usd(t);}
  function betKey(bet){return bet.type+':'+bet.numbers.join(',');}

  function placeBet(bet,cellEl){
    const r=cellEl.getBoundingClientRect();const br=board.getBoundingClientRect();
    placeBetAt(bet,r.left-br.left+r.width/2,r.top-br.top+r.height/2);
  }
  function placeBetAt(bet,x,y){
    if(locked) return;
    const amt=chipTray.value;
    if(UI.getBalance() < committed()+amt){UI.toast('Insufficient balance','lose');Sound.sfx.lose();return;}
    const k=betKey(bet);
    let ex=bets.find(b=>betKey(b)===k);
    if(ex){ex.amountCents+=amt;} else {ex={...bet,amountCents:amt,x,y};bets.push(ex);}
    Sound.sfx.chipStack();
    renderChips();refreshTotal();
  }
  function committed(){return bets.reduce((a,b)=>a+b.amountCents,0);}
  function renderChips(){
    board.querySelectorAll('.bet-chip').forEach(c=>c.remove());
    bets.forEach(b=>{
      const c=document.createElement('div');c.className='bet-chip';
      c.style.left=b.x+'px';c.style.top=b.y+'px';
      c.style.setProperty('--c',Chips.COLOR[nearestDenom(b.amountCents)]);
      c.innerHTML=`<span>${short(b.amountCents)}</span>`;
      board.appendChild(c);
    });
  }
  const nearestDenom=c=>{let d=500;for(const v of Chips.DENOMS)if(c>=v)d=v;return d;};
  const short=c=>{const d=c/100;return d>=1000?(d/1000)+'K':d;};

  document.getElementById('clearBtn').onclick=()=>{if(locked)return;bets=[];renderChips();refreshTotal();Sound.sfx.click();};
  document.getElementById('undoBtn').onclick=()=>{if(locked)return;bets.pop();renderChips();refreshTotal();Sound.sfx.click();};

  // ---------- spin ----------
  const spinBtn=document.getElementById('spinBtn');
  spinBtn.onclick=async()=>{
    if(locked) return;
    if(bets.length===0){UI.toast('Place a bet first','lose');return;}
    locked=true; setLocked(true); UI.setPending(true);
    let resp;
    try{
      resp=await CasinoAPI.roulette(bets.map(b=>({type:b.type,numbers:b.numbers,amountCents:b.amountCents})),false);
    }catch(e){
      UI.setPending(false);setLocked(false);locked=false;
      UI.toast(e.status===402?'Insufficient balance':'Spin failed','lose');Sound.sfx.lose();return;
    }
    // hold result; play animation for a minimum duration
    await animateSpin(resp.result.number);
    reveal(resp);
    UI.setPending(false);setLocked(false);locked=false;
  };
  function setLocked(v){[spinBtn,document.getElementById('clearBtn'),document.getElementById('undoBtn')]
    .forEach(b=>b.classList.toggle('locked',v));
    board.classList.toggle('locked',v);spinBtn.textContent=v?'SPINNING…':'SPIN';}

  function animateSpin(number){
    return new Promise(res=>{
      const k=WHEEL.indexOf(number);
      const dur=4200*UI.speed();
      const wheelTurns=5, ballTurns=8;
      const wheelEnd=360*wheelTurns - k*SEG;   // pocket k ends at top pointer
      const t0=performance.now();
      const stopBall=Sound.ball();
      const rOuter=150, rInner=116;
      function frame(t){
        const p=Math.min(1,(t-t0)/dur);
        const ease=1-Math.pow(1-p,3);
        const wAng=wheelEnd*ease;
        svg.style.transform=`rotate(${wAng}deg)`;
        // ball orbits opposite, decelerating; spirals inward in last 35%
        const bAng=-(360*ballTurns)*ease;         // ends at 0 (top)
        const rp=p<0.65?rOuter:rOuter-(rOuter-rInner)*((p-0.65)/0.35);
        const th=(bAng)*Math.PI/180;
        ball.style.left=(170+rp*Math.sin(th))+'px';
        ball.style.top=(170-rp*Math.cos(th))+'px';
        if(p<1) requestAnimationFrame(frame);
        else { stopBall(); Sound.sfx.click(); setTimeout(res,250); }
      }
      requestAnimationFrame(frame);
    });
  }

  const histEl=document.getElementById('history');
  const resultNum=document.getElementById('resultNum');
  function reveal(resp){
    const n=resp.result.number;const col=colorOf(n);
    resultNum.textContent=n;resultNum.className='result-num '+col;
    // highlight winning cells
    board.querySelectorAll('.cell.win').forEach(c=>c.classList.remove('win'));
    if(cellByNum[n]) cellByNum[n].classList.add('win');
    // history
    const h=document.createElement('div');h.className='hist '+col;h.textContent=n;
    histEl.prepend(h); while(histEl.children.length>14) histEl.lastChild.remove();
    // money
    UI.setBalance(resp.balanceCents);
    const net=resp.netCents;
    if(net>0){
      UI.toast(`${n} ${col.toUpperCase()} · Won ${UI.usd(resp.totalReturn)}`,'win');
      // fly winning chips back to balance
      bets.filter(b=>resp.breakdown.find(x=>x.type===b.type&&x.numbers.join()===b.numbers.join()&&x.won))
        .forEach((b,i)=>UI.flyChip(cellByNum[n]||board, document.getElementById('hudBalance'), Chips.COLOR[nearestDenom(b.amountCents)], i*80));
      if(net>=UI.getBalance()*0.05 || net>=20000) UI.celebrate(net>=50000);
    } else {
      UI.toast(`${n} ${col.toUpperCase()} · No win`,'lose');Sound.sfx.lose();
    }
    // clear board bets for next spin
    setTimeout(()=>{bets=[];renderChips();refreshTotal();},900);
  }
})();
