// game.js — match‑3 with moves, target, shuffle, and hint
(() => {
  const width = 8;
  const colors = ['red','orange','yellow','green','blue','purple'];
  const targetBase = 1000;
  const movesBase = 25;

  const boardEl = document.getElementById('board');
  const scoreEl = document.getElementById('score');
  const movesLeftEl = document.getElementById('movesLeft');
  const targetEl = document.getElementById('target');
  const levelEl = document.getElementById('level');
  const statusEl = document.getElementById('status');
  const btnReset = document.getElementById('btnReset');
  const btnShuffle = document.getElementById('btnShuffle');
  const btnHint = document.getElementById('btnHint');

  let cells = [];
  let score = 0;
  let movesLeft = movesBase;
  let target = targetBase;
  let level = 1;
  let dragSrc = null;
  let busy = false;

  function idx(x,y){ return y*width + x; }
  function xy(i){ return {x: i % width, y: Math.floor(i / width)}; }
  function randColor(){ return colors[Math.floor(Math.random()*colors.length)]; }

  function makeCell(i){
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.setAttribute('role','gridcell');
    const gem = document.createElement('div');
    gem.className = 'gem ' + randColor();
    gem.draggable = true;
    gem.dataset.index = i;
    attachDnD(gem);
    cell.appendChild(gem);
    return cell;
  }

  function attachDnD(el){
    el.addEventListener('dragstart', e => {
      if(busy || el.classList.contains('blank')){ e.preventDefault(); return; }
      dragSrc = +el.dataset.index;
      e.dataTransfer.setData('text/plain', dragSrc);
    });
    el.addEventListener('dragover', e => e.preventDefault());
    el.addEventListener('drop', e => {
      e.preventDefault();
      if(busy) return;
      const src = dragSrc ?? +e.dataTransfer.getData('text/plain');
      const dest = +e.currentTarget.dataset.index;
      trySwap(src, dest);
      dragSrc = null;
    });
    el.addEventListener('dragend', () => { dragSrc = null; });

    // touch
    let touchStart = null;
    el.addEventListener('touchstart', e => {
      if(busy || el.classList.contains('blank')) return;
      touchStart = { idx: +el.dataset.index, x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, {passive:true});
    el.addEventListener('touchmove', e => {
      if(!touchStart) return;
      e.preventDefault();
      const dx = e.touches[0].clientX - touchStart.x;
      const dy = e.touches[0].clientY - touchStart.y;
      if(Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
      const {x,y} = xy(touchStart.idx);
      let nx=x, ny=y;
      if(Math.abs(dx) > Math.abs(dy)) nx += (dx>0?1:-1); else ny += (dy>0?1:-1);
      if(nx<0||nx>=width||ny<0||ny>=width){ touchStart=null; return; }
      const dest = idx(nx,ny);
      trySwap(touchStart.idx, dest);
      touchStart = null;
    }, {passive:false});
    el.addEventListener('touchend', ()=> touchStart=null);
  }

  function getGem(i){ return cells[i]; }
  function getColor(i){
    const g = getGem(i);
    return colors.find(c => g.classList.contains(c)) || 'blank';
  }
  function setColor(i,c){
    const g = getGem(i);
    colors.forEach(k => g.classList.remove(k));
    g.classList.toggle('blank', c==='blank');
    if(c!=='blank') g.classList.add(c);
  }

  function areAdj(a,b){
    const ax=a%width, ay=Math.floor(a/width);
    const bx=b%width, by=Math.floor(b/width);
    return (a!==b) && ((ax===bx && Math.abs(ay-by)===1) || (ay===by && Math.abs(ax-bx)===1));
  }

  function createBoard(){
    boardEl.innerHTML='';
    cells = [];
    for(let i=0;i<width*width;i++){
      const cell = makeCell(i);
      boardEl.appendChild(cell);
      cells.push(cell.firstElementChild);
    }
    // remove immediate matches on start
    stabilize(true);
    score = 0; movesLeft = movesBase; target = targetBase; level = 1;
    renderHud();
    status('Make matches to reach the target!');
  }

  function renderHud(){
    scoreEl.textContent = score;
    movesLeftEl.textContent = movesLeft;
    targetEl.textContent = target;
    levelEl.textContent = level;
  }

  function status(msg){ statusEl.textContent = msg; }

  function swap(a,b){
    const ca = getColor(a), cb = getColor(b);
    setColor(a, cb); setColor(b, ca);
  }

  function trySwap(a,b){
    if(!areAdj(a,b)) return;
    swap(a,b);
    const made = hasMatchAround([a,b]);
    if(made){
      consumeMove();
      stabilize(false);
    } else {
      // swap back
      swap(a,b);
    }
  }

  function consumeMove(){
    movesLeft--;
    renderHud();
    if(movesLeft < 0) movesLeft = 0;
  }

  function findRow(n){
    const hits = [];
    for(let y=0;y<width;y++){
      for(let x=0;x<=width-n;x++){
        const base = idx(x,y);
        const c = getColor(base);
        if(c==='blank') continue;
        let ok = true;
        for(let k=1;k<n;k++){ if(getColor(idx(x+k,y))!==c){ ok=false; break; } }
        if(ok) hits.push([ ...Array(n).keys() ].map(k=> idx(x+k,y)));
      }
    }
    return hits;
  }
  function findCol(n){
    const hits = [];
    for(let x=0;x<width;x++){
      for(let y=0;y<=width-n;y++){
        const base = idx(x,y);
        const c = getColor(base);
        if(c==='blank') continue;
        let ok=true;
        for(let k=1;k<n;k++){ if(getColor(idx(x,y+k))!==c){ ok=false; break; } }
        if(ok) hits.push([ ...Array(n).keys() ].map(k=> idx(x,y+k)));
      }
    }
    return hits;
  }

  function unique(listOfLists){
    const s = new Set();
    listOfLists.forEach(g => g.forEach(i=>s.add(i)));
    return Array.from(s);
  }

  function clearMatches(){
    // prioritize bigger matches for scoring
    const fives = unique([...findRow(5), ...findCol(5)]);
    const fours = unique([...findRow(4), ...findCol(4)]);
    const threes = unique([...findRow(3), ...findCol(3)]);

    const all = [...new Set([...fives, ...fours, ...threes])];
    if(all.length===0) return 0;

    all.forEach(i => setColor(i, 'blank'));
    // scoring
    score += fives.length*120 + fours.length*40 + (threes.length - fours.length - fives.length)*10;
    renderHud();
    return all.length;
  }

  function fallAndFill(){
    for(let x=0;x<width;x++){
      for(let y=width-1;y>=0;y--){
        const i = idx(x,y);
        if(getColor(i)==='blank'){
          // pull from above
          for(let k=y-1;k>=0;k--){
            const j = idx(x,k);
            if(getColor(j)!=='blank'){
              setColor(i, getColor(j));
              setColor(j, 'blank');
              break;
            }
          }
        }
      }
      // fill top
      for(let y=0;y<width;y++){
        const i = idx(x,y);
        if(getColor(i)==='blank'){
          setColor(i, randColor());
        }
      }
    }
  }

  function hasMatchAround(indices){
    // quick check using standard find for 3
    const set = new Set();
    indices.forEach(i => {
      const {x,y} = xy(i);
      for(let dx=-2;dx<=2;dx++){
        for(let dy=-2;dy<=2;dy++){
          const nx=x+dx, ny=y+dy;
          if(nx>=0&&nx<width&&ny>=0&&ny<width) set.add(idx(nx,ny));
        }
      }
    });
    const matched = new Set(unique([...findRow(3), ...findCol(3)]));
    for(const i of set){ if(matched.has(i)) return true; }
    return false;
  }

  function stabilize(initial){
    if(busy) return;
    busy = true;
    const loop = () => {
      const cleared = clearMatches();
      if(cleared>0){
        fallAndFill();
        setTimeout(loop, 120);
      } else {
        busy = false;
        if(initial){
          // ensure no immediate matches on start
          const any = unique([...findRow(3), ...findCol(3)]).length>0;
          if(any){ stabilize(true); return; }
        } else {
          // check end state
          checkWinLose();
          // auto reshuffle if no moves
          if(!hasAnyMove()){
            status('No moves — shuffled!');
            shuffle();
          }
        }
      }
    };
    loop();
  }

  function checkWinLose(){
    if(score >= target){
      level++;
      target = Math.round(target * 1.4);
      movesLeft = movesBase + Math.max(0, 5 - level); // tiny scaling
      renderHud();
      status('Level up! New target set.');
    } else if(movesLeft === 0){
      status('Out of moves! Press Reset to try again.');
    } else {
      status('');
    }
  }

  function shuffle(){
    // Fisher–Yates shuffle the colors (keep counts)
    const pool = cells.map((_,i)=>getColor(i));
    for(let i=pool.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    cells.forEach((_,i)=> setColor(i, pool[i]));
    stabilize(false);
  }

  function hasAnyMove(){
    // brute-force: see if any adjacent swap yields a match
    for(let i=0;i<width*width;i++){
      const {x,y} = xy(i);
      const dirs = [[1,0],[0,1]]; // right & down to avoid dup checks
      for(const [dx,dy] of dirs){
        const nx=x+dx, ny=y+dy;
        if(nx<0||nx>=width||ny<0||ny>=width) continue;
        swap(i, idx(nx,ny));
        const ok = hasMatchAround([i, idx(nx,ny)]);
        swap(i, idx(nx,ny)); // swap back
        if(ok) return true;
      }
    }
    return false;
  }

  function highlightHint(){
    clearHint();
    // try to find one swappable pair
    for(let i=0;i<width*width;i++){
      const {x,y} = xy(i);
      const dirs = [[1,0],[0,1],[-1,0],[0,-1]];
      for(const [dx,dy] of dirs){
        const nx=x+dx, ny=y+dy;
        if(nx<0||nx>=width||ny<0||ny>=width) continue;
        swap(i, idx(nx,ny));
        const ok = hasMatchAround([i, idx(nx,ny)]);
        swap(i, idx(nx,ny));
        if(ok){
          getGem(i).classList.add('hintPulse');
          getGem(idx(nx,ny)).classList.add('hintPulse');
          return true;
        }
      }
    }
    return false;
  }
  function clearHint(){
    cells.forEach(g => g.classList.remove('hintPulse'));
  }

  // buttons
  btnReset.addEventListener('click', () => { createBoard(); });
  btnShuffle.addEventListener('click', () => { if(!busy){ shuffle(); status('Shuffled'); } });
  btnHint.addEventListener('click', () => { if(!busy){ if(!highlightHint()) status('No moves found'); else status('Try swapping the pulsing tiles'); } });

  // init
  createBoard();
})();