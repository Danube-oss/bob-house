const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
if (menuButton && nav) {
  menuButton.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(open));
  });
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
  }));
}

const bubbleLayer = document.querySelector('.bubble-layer');
function makeBubble() {
  if (!bubbleLayer) return;
  const b = document.createElement('span');
  b.className = 'bubble';
  const s = 8 + Math.random() * 22;
  b.style.width = `${s}px`;
  b.style.height = `${s}px`;
  b.style.left = `${Math.random() * 100}%`;
  b.style.animationDuration = `${7 + Math.random() * 8}s`;
  bubbleLayer.appendChild(b);
  setTimeout(() => b.remove(), 16000);
}
for (let i = 0; i < 12; i++) setTimeout(makeBubble, i * 350);
setInterval(makeBubble, 900);

const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const dateEl = document.getElementById('game-date');
if (dateEl) {
  dateEl.textContent = `Défi du ${today.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}
const seed = Number(dateKey.replaceAll('-', ''));

function mulberry32(a) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const titles = {
  yakazu: ['Yakazu 9 × 9', 'Chaque suite horizontale ou verticale de N cases blanches contient tous les chiffres de 1 à N, sans répétition.'],
  sudoku: ['Sudoku 9 × 9', 'Remplis la grille avec les chiffres de 1 à 9 : chaque ligne, chaque colonne et chaque carré 3 × 3 doit contenir tous les chiffres une seule fois.'],
  binary: ['Binary 8 × 8', 'Place 4 zéros et 4 uns par ligne et par colonne. Jamais trois chiffres identiques côte à côte, et aucune ligne ou colonne identique.'],
  mots: ['Mots fléchés 10 × 10', 'Lis les définitions dans les cases teintées et suis les flèches (→ / ↓). Clique deux fois sur une case pour changer le sens d’écriture.'],
  wordle: ['Wordle du jour', 'Trouve le mot français secret (5 ou 7 lettres) en 6 essais maximum pour débloquer sa définition !'],
  puissance4: ['Puissance 4', 'Aligne 4 jetons de ta couleur horizontalement, verticalement ou en diagonale — à deux ou contre l’ordi (Moyen / Expert).'],
  timesup: ['Time’s Up de la coloc', 'Fais deviner un maximum de mots avant la fin du chrono ! Enchaîne les manches et bats le score de la team.']
};

let active = 'yakazu';
let state = {
  yakazuDiff: 'facile',
  sudokuDiff: 'facile',
  wordleLength: 5,
  p4Mode: 'ai',      // 'ai' | 'pvp'
  p4Diff: 'moyen',   // 'moyen' | 'expert'
  tuDuration: 45
};

const content = document.getElementById('game-content');
const feedback = document.getElementById('game-feedback');
const check = document.getElementById('check-game');
const reset = document.getElementById('reset-game');

function setFeedback(text, type = '') {
  if (!feedback) return;
  feedback.textContent = text;
  feedback.className = 'game-feedback ' + type;
}

function cleanupActiveGame() {
  if (state.tuTimer) {
    clearInterval(state.tuTimer);
    state.tuTimer = null;
  }
  if (state.p4AiTimeout) {
    clearTimeout(state.p4AiTimeout);
    state.p4AiTimeout = null;
  }
  if (state.keyHandler) {
    document.removeEventListener('keydown', state.keyHandler);
    state.keyHandler = null;
  }
}

/* Utilitaire barre de difficulté pour Yakazu et Sudoku */
function renderDifficultyBar(currentDiff, onSelect) {
  const bar = document.createElement('div');
  bar.className = 'diff-bar';

  const levels = [
    { id: 'facile', label: '🟢 Facile' },
    { id: 'moyen', label: '🟠 Moyen' },
    { id: 'difficile', label: '🔴 Difficile' }
  ];

  levels.forEach(lvl => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn' + (currentDiff === lvl.id ? ' active' : '');
    btn.textContent = lvl.label;
    btn.addEventListener('click', () => {
      if (currentDiff !== lvl.id) onSelect(lvl.id);
    });
    bar.appendChild(btn);
  });

  return bar;
}

function render() {
  cleanupActiveGame();
  if (!content) return;
  document.getElementById('game-title').textContent = titles[active][0];
  document.getElementById('game-description').textContent = titles[active][1];
  content.innerHTML = '';
  setFeedback('À toi de jouer !');

  const hideCheck = ['wordle', 'puissance4', 'timesup'].includes(active);
  if (check) check.style.display = hideCheck ? 'none' : 'inline-block';

  if (active === 'yakazu') renderYakazu();
  if (active === 'sudoku') renderSudoku();
  if (active === 'binary') renderBinary();
  if (active === 'mots') renderMots();
  if (active === 'wordle') renderWordle();
  if (active === 'puissance4') renderPuissance4();
  if (active === 'timesup') renderTimesUp();
}

/* =========================================================
   1. YAKAZU 9x9 QUOTIDIEN (FACILE / MOYEN / DIFFICILE)
   ========================================================= */
function isValidYakazuGrid(grid) {
  const size = grid.length;
  const checkSeg = (seg) => {
    if (seg.length === 0) return true;
    const n = seg.length;
    if (new Set(seg).size !== n) return false;
    return seg.every(v => v >= 1 && v <= n);
  };

  for (let r = 0; r < size; r++) {
    let seg = [];
    for (let c = 0; c <= size; c++) {
      const v = c < size ? grid[r][c] : 0;
      if (v === 0) { if (!checkSeg(seg)) return false; seg = []; }
      else seg.push(v);
    }
  }
  for (let c = 0; c < size; c++) {
    let seg = [];
    for (let r = 0; r <= size; r++) {
      const v = r < size ? grid[r][c] : 0;
      if (v === 0) { if (!checkSeg(seg)) return false; seg = []; }
      else seg.push(v);
    }
  }
  return true;
}

function countYakazuSolutions(mask, givensMap, limit = 2, maxSteps = 2500) {
  const size = 9;
  const hSeg = Array.from({ length: size }, () => Array(size).fill(null));
  const vSeg = Array.from({ length: size }, () => Array(size).fill(null));

  for (let r = 0; r < size; r++) {
    let start = 0;
    for (let c = 0; c <= size; c++) {
      if (c === size || mask[r][c] === 1) {
        const len = c - start;
        const cells = [];
        for (let k = start; k < c; k++) cells.push([r, k]);
        cells.forEach(([rr, cc]) => hSeg[rr][cc] = { len, cells });
        start = c + 1;
      }
    }
  }

  for (let c = 0; c < size; c++) {
    let start = 0;
    for (let r = 0; r <= size; r++) {
      if (r === size || mask[r][c] === 1) {
        const len = r - start;
        const cells = [];
        for (let k = start; k < r; k++) cells.push([k, c]);
        cells.forEach(([rr, cc]) => vSeg[rr][cc] = { len, cells });
        start = r + 1;
      }
    }
  }

  const grid = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      if (mask[r][c] === 1) return 0;
      return givensMap[r][c] || null;
    })
  );

  const unknowns = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (mask[r][c] === 0 && !grid[r][c]) {
        unknowns.push({ r, c, maxVal: Math.min(hSeg[r][c].len, vSeg[r][c].len) });
      }
    }
  }

  let solutions = 0;
  let steps = 0;

  function backtrack() {
    if (solutions >= limit || ++steps > maxSteps) return;

    let bestIdx = -1;
    let bestCandidates = null;
    let minOpts = 10;

    for (let i = 0; i < unknowns.length; i++) {
      const { r, c, maxVal } = unknowns[i];
      if (grid[r][c] !== null) continue;

      const used = new Set();
      hSeg[r][c].cells.forEach(([rr, cc]) => { if (grid[rr][cc]) used.add(grid[rr][cc]); });
      vSeg[r][c].cells.forEach(([rr, cc]) => { if (grid[rr][cc]) used.add(grid[rr][cc]); });

      const opts = [];
      for (let v = 1; v <= maxVal; v++) {
        if (!used.has(v)) opts.push(v);
      }
      if (opts.length === 0) return;
      if (opts.length < minOpts) {
        minOpts = opts.length;
        bestIdx = i;
        bestCandidates = opts;
        if (minOpts === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return;
    }

    const { r, c } = unknowns[bestIdx];
    for (const val of bestCandidates) {
      grid[r][c] = val;
      backtrack();
      grid[r][c] = null;
      if (solutions >= limit || steps > maxSteps) return;
    }
  }

  backtrack();
  return steps > maxSteps ? limit : solutions;
}

function getDailyYakazu(variant, difficulty = 'facile') {
  const diffOffset = difficulty === 'facile' ? 0 : difficulty === 'moyen' ? 10007 : 20011;
  const size = 9;

  const masksByDiff = {
    facile: [
      [
        [0,0,0,0,0,1,0,0,0],
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,1,0],
        [1,0,0,0,0,0,0,0,0],
        [0,0,0,0,1,0,0,0,0],
        [0,0,0,0,0,0,0,0,1],
        [0,1,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0],
        [0,0,0,1,0,0,0,0,0]
      ],
      [
        [0,0,0,1,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0],
        [0,1,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,1],
        [0,0,0,0,1,0,0,0,0],
        [1,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,1,0],
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,1,0,0,0]
      ]
    ],
    moyen: [
      [
        [0,0,0,0,1,0,0,0,0],
        [0,1,0,0,0,0,0,1,0],
        [0,0,0,0,0,1,0,0,0],
        [0,0,1,0,0,0,0,0,0],
        [1,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,1,0,0],
        [0,0,0,1,0,0,0,0,0],
        [0,1,0,0,0,0,0,1,0],
        [0,0,0,0,1,0,0,0,0]
      ],
      [
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0],
        [1,0,0,0,0,0,0,0,0],
        [0,0,0,0,1,0,0,0,1],
        [0,1,0,0,0,0,0,1,0],
        [1,0,0,0,1,0,0,0,0],
        [0,0,0,0,0,0,0,0,1],
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0]
      ]
    ],
    difficile: [
      [
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,1,0,0,0],
        [0,0,0,0,0,0,0,0,1],
        [0,1,0,0,0,0,0,0,0],
        [0,0,0,0,1,0,0,0,0],
        [0,0,0,0,0,0,0,1,0],
        [1,0,0,0,0,0,0,0,0],
        [0,0,0,1,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0]
      ],
      [
        [0,0,0,0,1,0,0,0,0],
        [0,0,0,0,0,0,0,1,0],
        [0,1,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,1,0,0],
        [0,0,1,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,1],
        [1,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,1,0,0,0],
        [0,0,0,1,0,0,0,0,0]
      ]
    ]
  };

  const pool = masksByDiff[difficulty] || masksByDiff.facile;

  for (let attempt = 0; attempt < 30; attempt++) {
    const curVariant = variant + diffOffset + attempt;
    const rand = mulberry32(curVariant);
    const mask = pool[curVariant % pool.length].map(row => [...row]);
    if (curVariant % 4 >= 2) mask.forEach(row => row.reverse());
    if (curVariant % 8 >= 4) mask.reverse();

    const hSeg = Array.from({ length: size }, () => Array(size).fill(null));
    const vSeg = Array.from({ length: size }, () => Array(size).fill(null));

    for (let r = 0; r < size; r++) {
      let start = 0;
      for (let c = 0; c <= size; c++) {
        if (c === size || mask[r][c] === 1) {
          const len = c - start;
          const cells = [];
          for (let k = start; k < c; k++) cells.push([r, k]);
          cells.forEach(([rr, cc]) => hSeg[rr][cc] = { len, cells });
          start = c + 1;
        }
      }
    }

    for (let c = 0; c < size; c++) {
      let start = 0;
      for (let r = 0; r <= size; r++) {
        if (r === size || mask[r][c] === 1) {
          const len = r - start;
          const cells = [];
          for (let k = start; k < r; k++) cells.push([k, c]);
          cells.forEach(([rr, cc]) => vSeg[rr][cc] = { len, cells });
          start = r + 1;
        }
      }
    }

    const grid = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => (mask[r][c] === 1 ? 0 : null))
    );

    const blanks = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (mask[r][c] === 0) {
          blanks.push({
            r,
            c,
            maxVal: Math.min(hSeg[r][c].len, vSeg[r][c].len),
            spread: Math.abs(hSeg[r][c].len - vSeg[r][c].len)
          });
        }
      }
    }
    blanks.sort((a, b) => a.maxVal - b.maxVal || b.spread - a.spread);

    let genSteps = 0;
    function solve(idx) {
      if (++genSteps > 25000) return false;
      if (idx === blanks.length) return true;
      const { r, c, maxVal } = blanks[idx];
      const used = new Set();
      hSeg[r][c].cells.forEach(([rr, cc]) => { if (grid[rr][cc]) used.add(grid[rr][cc]); });
      vSeg[r][c].cells.forEach(([rr, cc]) => { if (grid[rr][cc]) used.add(grid[rr][cc]); });

      const candidates = [];
      for (let v = 1; v <= maxVal; v++) {
        if (!used.has(v)) candidates.push(v);
      }
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }

      for (const val of candidates) {
        grid[r][c] = val;
        if (solve(idx + 1)) return true;
        grid[r][c] = null;
      }
      return false;
    }

    if (solve(0) && isValidYakazuGrid(grid)) {
      const targetGivensCount = difficulty === 'facile' ? 40 : difficulty === 'moyen' ? 30 : 22;
      const givensMap = grid.map(row => [...row]);
      const whiteCoords = blanks.map(b => [b.r, b.c]);
      for (let i = whiteCoords.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [whiteCoords[i], whiteCoords[j]] = [whiteCoords[j], whiteCoords[i]];
      }

      let currentCount = whiteCoords.length;
      for (const [r, c] of whiteCoords) {
        if (currentCount <= targetGivensCount) break;
        const backup = givensMap[r][c];
        givensMap[r][c] = 0;
        if (countYakazuSolutions(mask, givensMap, 2, 2000) === 1) {
          currentCount--;
        } else {
          givensMap[r][c] = backup;
        }
      }

      const givens = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (givensMap[r][c] > 0) givens.push([r, c]);
        }
      }

      return { sol: grid, givens };
    }
  }

  return getDailyYakazu(variant + 100, difficulty);
}

function renderYakazu() {
  const diff = state.yakazuDiff || 'facile';
  const container = document.createElement('div');
  container.className = 'grid-game-container';
  container.appendChild(renderDifficultyBar(diff, (newDiff) => {
    state.yakazuDiff = newDiff;
    render();
  }));

  const puzzle = getDailyYakazu(seed, diff);
  const size = 9;
  const wrap = document.createElement('div');
  wrap.className = 'yakazu-board';
  state.inputs = [];
  state.yakazuSol = puzzle.sol;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const val = puzzle.sol[r][c];
      if (val === 0) {
        const black = document.createElement('div');
        black.className = 'yakazu-cell black';
        wrap.appendChild(black);
      } else {
        const el = document.createElement('input');
        const fixed = puzzle.givens.some(([a, b]) => a === r && b === c);
        el.className = 'yakazu-cell' + (fixed ? ' given' : '');
        el.inputMode = 'numeric';
        el.maxLength = 1;
        el.value = fixed ? val : '';
        el.dataset.r = r;
        el.dataset.c = c;
        if (fixed) el.disabled = true;

        el.addEventListener('input', () => {
          el.value = el.value.replace(/[^1-9]/g, '').slice(0, 1);
        });
        el.addEventListener('keydown', (e) => handleGridArrows(e, state.inputs, r, c, 9));
        state.inputs.push(el);
        wrap.appendChild(el);
      }
    }
  }
  container.appendChild(wrap);
  content.appendChild(container);
}

/* =========================================================
   2. SUDOKU 9x9 QUOTIDIEN (FACILE / MOYEN / DIFFICILE)
   ========================================================= */
function countSudokuSolutions(board, limit = 2) {
  let minOpts = 10;
  let targetR = -1;
  let targetC = -1;
  let bestCandidates = null;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) {
        const used = new Set();
        for (let i = 0; i < 9; i++) {
          if (board[r][i]) used.add(board[r][i]);
          if (board[i][c]) used.add(board[i][c]);
        }
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const v = board[br + dr][bc + dc];
            if (v) used.add(v);
          }
        }
        const opts = [];
        for (let v = 1; v <= 9; v++) if (!used.has(v)) opts.push(v);
        if (opts.length === 0) return 0;
        if (opts.length < minOpts) {
          minOpts = opts.length;
          targetR = r;
          targetC = c;
          bestCandidates = opts;
        }
      }
    }
  }

  if (targetR === -1) return 1;

  let count = 0;
  for (const val of bestCandidates) {
    board[targetR][targetC] = val;
    count += countSudokuSolutions(board, limit - count);
    board[targetR][targetC] = 0;
    if (count >= limit) return count;
  }
  return count;
}

function getDailySudoku(variant, difficulty = 'facile') {
  const diffOffset = difficulty === 'facile' ? 999 : difficulty === 'moyen' ? 5555 : 8888;
  const rand = mulberry32(variant + diffOffset);

  const base = [
    [1,2,3, 4,5,6, 7,8,9],
    [4,5,6, 7,8,9, 1,2,3],
    [7,8,9, 1,2,3, 4,5,6],

    [2,3,4, 5,6,7, 8,9,1],
    [5,6,7, 8,9,1, 2,3,4],
    [8,9,1, 2,3,4, 5,6,7],

    [3,4,5, 6,7,8, 9,1,2],
    [6,7,8, 9,1,2, 3,4,5],
    [9,1,2, 3,4,5, 6,7,8]
  ];

  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const digitMap = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const rowBands = shuffle([0, 1, 2]);
  const rowOrder = rowBands.flatMap(b => shuffle([0, 1, 2]).map(r => b * 3 + r));
  const colBands = shuffle([0, 1, 2]);
  const colOrder = colBands.flatMap(b => shuffle([0, 1, 2]).map(c => b * 3 + c));

  const sol = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => digitMap[base[rowOrder[r]][colOrder[c]] - 1])
  );

  const targetClues = difficulty === 'facile' ? 40 : difficulty === 'moyen' ? 32 : 26;
  const puzzleGrid = sol.map(row => [...row]);

  const pairs = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 9; c++) {
      if (r === 4 && c > 4) continue;
      pairs.push([[r, c], [8 - r, 8 - c]]);
    }
  }
  const shuffledPairs = shuffle(pairs);

  let clues = 81;
  for (const [[r1, c1], [r2, c2]] of shuffledPairs) {
    if (clues <= targetClues) break;
    const sameCell = (r1 === r2 && c1 === c2);
    const b1 = puzzleGrid[r1][c1];
    const b2 = puzzleGrid[r2][c2];

    puzzleGrid[r1][c1] = 0;
    puzzleGrid[r2][c2] = 0;

    const testCopy = puzzleGrid.map(row => [...row]);
    if (countSudokuSolutions(testCopy, 2) === 1) {
      clues -= sameCell ? 1 : 2;
    } else {
      puzzleGrid[r1][c1] = b1;
      puzzleGrid[r2][c2] = b2;
    }
  }

  const givens = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (puzzleGrid[r][c] !== 0) givens.push([r, c]);
    }
  }

  return { sol, givens };
}

function renderSudoku() {
  const diff = state.sudokuDiff || 'facile';
  const container = document.createElement('div');
  container.className = 'grid-game-container';
  container.appendChild(renderDifficultyBar(diff, (newDiff) => {
    state.sudokuDiff = newDiff;
    render();
  }));

  const puzzle = getDailySudoku(seed, diff);
  const wrap = document.createElement('div');
  wrap.className = 'sudoku-board';
  state.inputs = [];
  state.sudokuSol = puzzle.sol;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const el = document.createElement('input');
      const fixed = puzzle.givens.some(([a, b]) => a === r && b === c);
      el.className = 'sudoku-cell' + (fixed ? ' given' : '');
      el.inputMode = 'numeric';
      el.maxLength = 1;
      el.value = fixed ? puzzle.sol[r][c] : '';
      el.dataset.r = r;
      el.dataset.c = c;
      if (fixed) el.disabled = true;

      el.addEventListener('input', () => {
        el.value = el.value.replace(/[^1-9]/g, '').slice(0, 1);
      });
      el.addEventListener('keydown', (e) => handleGridArrows(e, state.inputs, r, c, 9));
      state.inputs.push(el);
      wrap.appendChild(el);
    }
  }
  container.appendChild(wrap);
  content.appendChild(container);
}

/* =========================================================
   3. BINARY 8x8 QUOTIDIEN
   ========================================================= */
function countBinarySolutions(board, limit = 2) {
  const grid = board.map(r => [...r]);

  function canPlace(r, c, val) {
    grid[r][c] = val;

    let r0 = 0, r1 = 0;
    for (let j = 0; j < 8; j++) {
      const v = grid[r][j];
      if (v === '0') r0++;
      else if (v === '1') r1++;
      if (j >= 2 && v !== '.' && v === grid[r][j - 1] && v === grid[r][j - 2]) {
        grid[r][c] = '.';
        return false;
      }
    }
    if (r0 > 4 || r1 > 4) { grid[r][c] = '.'; return false; }

    let c0 = 0, c1 = 0;
    for (let i = 0; i < 8; i++) {
      const v = grid[i][c];
      if (v === '0') c0++;
      else if (v === '1') c1++;
      if (i >= 2 && v !== '.' && v === grid[i - 1][c] && v === grid[i - 2][c]) {
        grid[r][c] = '.';
        return false;
      }
    }
    if (c0 > 4 || c1 > 4) { grid[r][c] = '.'; return false; }

    if (r0 + r1 === 8) {
      const rowStr = grid[r].join('');
      for (let i = 0; i < 8; i++) {
        if (i !== r && !grid[i].includes('.') && grid[i].join('') === rowStr) {
          grid[r][c] = '.';
          return false;
        }
      }
    }

    if (c0 + c1 === 8) {
      const colStr = grid.map(row => row[c]).join('');
      for (let j = 0; j < 8; j++) {
        if (j !== c) {
          const other = grid.map(row => row[j]);
          if (!other.includes('.') && other.join('') === colStr) {
            grid[r][c] = '.';
            return false;
          }
        }
      }
    }

    grid[r][c] = '.';
    return true;
  }

  let solutions = 0;
  function backtrack(pos) {
    if (solutions >= limit) return;
    while (pos < 64 && grid[Math.floor(pos / 8)][pos % 8] !== '.') pos++;
    if (pos === 64) {
      solutions++;
      return;
    }
    const r = Math.floor(pos / 8);
    const c = pos % 8;
    for (const val of ['0', '1']) {
      if (canPlace(r, c, val)) {
        grid[r][c] = val;
        backtrack(pos + 1);
        grid[r][c] = '.';
        if (solutions >= limit) return;
      }
    }
  }

  backtrack(0);
  return solutions;
}

function generateFullBinaryGrid(rand) {
  const grid = Array.from({ length: 8 }, () => Array(8).fill('.'));

  function canPlace(r, c, val) {
    grid[r][c] = val;
    let r0 = 0, r1 = 0;
    for (let j = 0; j < 8; j++) {
      const v = grid[r][j];
      if (v === '0') r0++;
      else if (v === '1') r1++;
      if (j >= 2 && v !== '.' && v === grid[r][j - 1] && v === grid[r][j - 2]) {
        grid[r][c] = '.';
        return false;
      }
    }
    if (r0 > 4 || r1 > 4) { grid[r][c] = '.'; return false; }

    let c0 = 0, c1 = 0;
    for (let i = 0; i < 8; i++) {
      const v = grid[i][c];
      if (v === '0') c0++;
      else if (v === '1') c1++;
      if (i >= 2 && v !== '.' && v === grid[i - 1][c] && v === grid[i - 2][c]) {
        grid[r][c] = '.';
        return false;
      }
    }
    if (c0 > 4 || c1 > 4) { grid[r][c] = '.'; return false; }

    if (r0 + r1 === 8) {
      const rowStr = grid[r].join('');
      for (let i = 0; i < 8; i++) {
        if (i !== r && !grid[i].includes('.') && grid[i].join('') === rowStr) {
          grid[r][c] = '.';
          return false;
        }
      }
    }
    if (c0 + c1 === 8) {
      const colStr = grid.map(row => row[c]).join('');
      for (let j = 0; j < 8; j++) {
        if (j !== c) {
          const other = grid.map(row => row[j]);
          if (!other.includes('.') && other.join('') === colStr) {
            grid[r][c] = '.';
            return false;
          }
        }
      }
    }

    grid[r][c] = '.';
    return true;
  }

  function fill(pos) {
    if (pos === 64) return true;
    const r = Math.floor(pos / 8);
    const c = pos % 8;
    const choices = rand() < 0.5 ? ['0', '1'] : ['1', '0'];
    for (const val of choices) {
      if (canPlace(r, c, val)) {
        grid[r][c] = val;
        if (fill(pos + 1)) return true;
        grid[r][c] = '.';
      }
    }
    return false;
  }

  fill(0);
  return grid;
}

function getDailyBinary(variant) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const rand = mulberry32(variant + 7777 + attempt * 131);
    const sol = generateFullBinaryGrid(rand);
    const mask = sol.map(r => [...r]);

    const rowCount = Array(8).fill(8);
    const colCount = Array(8).fill(8);

    const coords = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) coords.push([r, c]);
    }
    for (let i = coords.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [coords[i], coords[j]] = [coords[j], coords[i]];
    }

    coords.sort((a, b) => (rowCount[b[0]] + colCount[b[1]]) - (rowCount[a[0]] + colCount[a[1]]));

    for (let pass = 0; pass < 2; pass++) {
      for (const [r, c] of coords) {
        if (mask[r][c] === '.') continue;
        if (rowCount[r] <= 1 || colCount[c] <= 1) continue;

        const backup = mask[r][c];
        mask[r][c] = '.';
        if (countBinarySolutions(mask, 2) === 1) {
          rowCount[r]--;
          colCount[c]--;
        } else {
          mask[r][c] = backup;
        }
      }
    }

    if (Math.max(...rowCount) <= 3 && Math.max(...colCount) <= 3) {
      return { sol, mask };
    }
  }

  const rand = mulberry32(variant + 9999);
  const sol = generateFullBinaryGrid(rand);
  const mask = sol.map(r => [...r]);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const backup = mask[r][c];
      mask[r][c] = '.';
      if (countBinarySolutions(mask, 2) !== 1) mask[r][c] = backup;
    }
  }
  return { sol, mask };
}

function renderBinary() {
  const puzzle = getDailyBinary(seed);
  const wrap = document.createElement('div');
  wrap.className = 'binary-board';
  state.inputs = [];
  state.solution = puzzle.sol;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const el = document.createElement('button');
      el.className = 'binary-box';
      el.type = 'button';
      const givenChar = puzzle.mask[r][c];
      if (givenChar !== '.') {
        el.textContent = givenChar;
        el.classList.add('given');
        if (givenChar === '0') el.classList.add('val-zero');
        if (givenChar === '1') el.classList.add('val-one');
      } else {
        el.textContent = '';
        el.addEventListener('click', () => {
          const cur = el.textContent.trim();
          const next = cur === '' ? '0' : cur === '0' ? '1' : '';
          el.textContent = next;
          el.classList.toggle('val-zero', next === '0');
          el.classList.toggle('val-one', next === '1');
        });
      }
      state.inputs.push(el);
      wrap.appendChild(el);
    }
  }
  content.appendChild(wrap);
}

/* =========================================================
   4. MOTS FLÉCHÉS 10x10 STYLE JOURNAL
   ========================================================= */
const MF_PRESET_GRIDS = [
  {
    rows: 10,
    cols: 10,
    cells: [
      [
        { t: 'C', clues: [] },
        { t: 'C', clues: [{ dir: '↓', text: 'Gens de mer' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Sable fin' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Moqueries' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Ancien comptoir' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Venues au monde' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Cri d’arène' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Pointe côtière' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Plan d’eau' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Point cardinal' }] }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Flux marin' }] },
        { t: 'L', v: 'M' }, { t: 'L', v: 'A' }, { t: 'L', v: 'R' }, { t: 'L', v: 'E' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Promontoire' }] },
        { t: 'L', v: 'C' }, { t: 'L', v: 'A' }, { t: 'L', v: 'P' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Sable d’arène' }] },
        { t: 'L', v: 'A' }, { t: 'L', v: 'R' }, { t: 'L', v: 'E' }, { t: 'L', v: 'N' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Cri de corrida' }] },
        { t: 'L', v: 'O' }, { t: 'L', v: 'L' }, { t: 'L', v: 'E' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Moquerie' }] },
        { t: 'L', v: 'R' }, { t: 'L', v: 'I' }, { t: 'L', v: 'S' }, { t: 'L', v: 'E' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Étendue d’eau' }] },
        { t: 'L', v: 'L' }, { t: 'L', v: 'A' }, { t: 'L', v: 'C' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Anciens comptoirs' }] },
        { t: 'L', v: 'I' }, { t: 'L', v: 'N' }, { t: 'L', v: 'D' }, { t: 'L', v: 'E' }, { t: 'L', v: 'S' },
        { t: 'C', clues: [{ dir: '→', text: 'Direction' }] },
        { t: 'L', v: 'S' }, { t: 'L', v: 'U' }, { t: 'L', v: 'D' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Venu au monde' }] },
        { t: 'L', v: 'N' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Astre du jour' }, { dir: '↓', text: 'Direction' }] },
        { t: 'L', v: 'S' }, { t: 'L', v: 'O' }, { t: 'L', v: 'L' }, { t: 'L', v: 'E' }, { t: 'L', v: 'I' }, { t: 'L', v: 'L' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Levant' }] },
        { t: 'L', v: 'E' }, { t: 'L', v: 'S' }, { t: 'L', v: 'T' },
        { t: 'C', clues: [{ dir: '→', text: 'Rocher marin' }, { dir: '↓', text: 'Cristal marin' }] },
        { t: 'L', v: 'R' }, { t: 'L', v: 'E' }, { t: 'L', v: 'C' }, { t: 'L', v: 'I' }, { t: 'L', v: 'F' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Sel marin' }] },
        { t: 'L', v: 'S' }, { t: 'L', v: 'E' }, { t: 'L', v: 'L' },
        { t: 'C', clues: [{ dir: '→', text: 'Plante marine' }, { dir: '↓', text: 'Métal jaune' }] },
        { t: 'L', v: 'A' }, { t: 'L', v: 'L' }, { t: 'L', v: 'G' }, { t: 'L', v: 'U' }, { t: 'L', v: 'E' }
      ],
      [
        { t: 'C', clues: [{ dir: '↓', text: 'Or pur' }] },
        { t: 'C', clues: [{ dir: '→', text: 'Ondes marines' }] },
        { t: 'L', v: 'V' }, { t: 'L', v: 'A' }, { t: 'L', v: 'G' }, { t: 'L', v: 'U' }, { t: 'L', v: 'E' }, { t: 'L', v: 'S' },
        { t: 'C', clues: [{ dir: '→', text: 'Note' }] },
        { t: 'L', v: 'R' }
      ],
      [
        { t: 'L', v: 'O' }, { t: 'L', v: 'R' },
        { t: 'C', clues: [{ dir: '→', text: 'Vastes mers' }] },
        { t: 'L', v: 'O' }, { t: 'L', v: 'C' }, { t: 'L', v: 'E' }, { t: 'L', v: 'A' }, { t: 'L', v: 'N' }, { t: 'L', v: 'S' },
        { t: 'L', v: 'E' }
      ]
    ]
  },
  {
    rows: 10,
    cols: 10,
    cells: [
      [
        { t: 'C', clues: [] },
        { t: 'C', clues: [{ dir: '↓', text: 'Tour lumineuse' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Grains de plage' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Onde du large' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Plage de galets' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Vent léger' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Liquide vital' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Saison chaude' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Terre isolée' }] },
        { t: 'C', clues: [{ dir: '↓', text: 'Fleuve d’Égypte' }] }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Fanal côtier' }] },
        { t: 'L', v: 'P' }, { t: 'L', v: 'H' }, { t: 'L', v: 'A' }, { t: 'L', v: 'R' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Eau douce' }] },
        { t: 'L', v: 'E' }, { t: 'L', v: 'A' }, { t: 'L', v: 'U' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Recueil de cartes' }] },
        { t: 'L', v: 'A' }, { t: 'L', v: 'T' }, { t: 'L', v: 'L' }, { t: 'L', v: 'A' }, { t: 'L', v: 'S' },
        { t: 'C', clues: [{ dir: '→', text: 'Été' }] },
        { t: 'L', v: 'E' }, { t: 'L', v: 'T' }, { t: 'L', v: 'E' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Petites îles' }] },
        { t: 'L', v: 'I' }, { t: 'L', v: 'L' }, { t: 'L', v: 'O' }, { t: 'L', v: 'T' }, { t: 'L', v: 'S' },
        { t: 'C', clues: [{ dir: '→', text: 'Terre entourée d’eau' }] },
        { t: 'L', v: 'I' }, { t: 'L', v: 'L' }, { t: 'L', v: 'E' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Grains fins' }] },
        { t: 'L', v: 'S' }, { t: 'L', v: 'A' }, { t: 'L', v: 'B' }, { t: 'L', v: 'L' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Fleuve africain' }] },
        { t: 'L', v: 'N' }, { t: 'L', v: 'I' }, { t: 'L', v: 'L' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Crustacé' }] },
        { t: 'L', v: 'C' }, { t: 'L', v: 'R' },
        { t: 'C', clues: [{ dir: '→', text: 'Étendue corallienne' }, { dir: '↓', text: 'Abri côtier' }] },
        { t: 'L', v: 'L' }, { t: 'L', v: 'A' }, { t: 'L', v: 'G' }, { t: 'L', v: 'O' }, { t: 'L', v: 'N' }, { t: 'L', v: 'S' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Port' }] },
        { t: 'L', v: 'P' }, { t: 'L', v: 'O' }, { t: 'L', v: 'R' }, { t: 'L', v: 'T' },
        { t: 'C', clues: [{ dir: '→', text: 'Petite embarcation' }, { dir: '↓', text: 'Dune' }] },
        { t: 'L', v: 'C' }, { t: 'L', v: 'A' }, { t: 'L', v: 'N' }, { t: 'L', v: 'O' }
      ],
      [
        { t: 'C', clues: [{ dir: '→', text: 'Colline de sable' }] },
        { t: 'L', v: 'D' }, { t: 'L', v: 'U' }, { t: 'L', v: 'N' }, { t: 'L', v: 'E' },
        { t: 'C', clues: [{ dir: '→', text: 'Mousse des vagues' }, { dir: '↓', text: 'Note' }] },
        { t: 'L', v: 'E' }, { t: 'L', v: 'C' }, { t: 'L', v: 'U' }, { t: 'L', v: 'M' }
      ],
      [
        { t: 'C', clues: [{ dir: '↓', text: 'Métal précieux' }] },
        { t: 'C', clues: [{ dir: '→', text: 'Toiles des mâts' }] },
        { t: 'L', v: 'V' }, { t: 'L', v: 'O' }, { t: 'L', v: 'I' }, { t: 'L', v: 'L' }, { t: 'L', v: 'E' }, { t: 'L', v: 'S' },
        { t: 'C', clues: [{ dir: '→', text: 'Île' }] },
        { t: 'L', v: 'R' }
      ],
      [
        { t: 'L', v: 'O' }, { t: 'L', v: 'R' },
        { t: 'C', clues: [{ dir: '→', text: 'Bords de mer' }] },
        { t: 'L', v: 'R' }, { t: 'L', v: 'I' }, { t: 'L', v: 'V' }, { t: 'L', v: 'A' }, { t: 'L', v: 'G' }, { t: 'L', v: 'E' },
        { t: 'L', v: 'E' }
      ]
    ]
  }
];

function renderMots() {
  if (typeof state.mfGridOffset !== 'number') state.mfGridOffset = 0;
  const gridIndex = (seed + state.mfGridOffset) % MF_PRESET_GRIDS.length;
  const puzzle = MF_PRESET_GRIDS[gridIndex];

  const container = document.createElement('div');
  container.className = 'mf-container';

  const dirBar = document.createElement('div');
  dirBar.className = 'mf-dir-bar';
  dirBar.innerHTML = `
    <span>Sens : <strong id="mf-dir-label">Horizontal (→)</strong></span>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="mf-toggle-dir" id="mf-toggle-btn">Changer de sens ⇄</button>
      <button type="button" class="mf-toggle-dir" id="mf-next-grid">Nouvelle grille 📰 (${gridIndex + 1}/${MF_PRESET_GRIDS.length})</button>
    </div>
  `;
  container.appendChild(dirBar);

  const grid = document.createElement('div');
  grid.className = 'mf-grid';
  grid.style.gridTemplateColumns = `repeat(${puzzle.cols}, 58px)`;

  state.mfDir = 'H';
  state.mfInputs = [];
  state.mfMatrix = Array.from({ length: puzzle.rows }, () => Array(puzzle.cols).fill(null));

  const updateDirLabel = () => {
    const lbl = document.getElementById('mf-dir-label');
    if (lbl) lbl.textContent = state.mfDir === 'H' ? 'Horizontal (→)' : 'Vertical (↓)';
    highlightActiveWord();
  };

  dirBar.querySelector('#mf-toggle-btn').addEventListener('click', () => {
    state.mfDir = state.mfDir === 'H' ? 'V' : 'H';
    updateDirLabel();
  });

  dirBar.querySelector('#mf-next-grid').addEventListener('click', () => {
    state.mfGridOffset = (state.mfGridOffset + 1) % MF_PRESET_GRIDS.length;
    render();
  });

  function highlightActiveWord() {
    state.mfInputs.forEach(inp => inp.parentElement.classList.remove('mf-highlight'));
    const activeEl = document.activeElement;
    if (!activeEl || !activeEl.dataset.r) return;
    const r = +activeEl.dataset.r, c = +activeEl.dataset.c;
    if (state.mfDir === 'H') {
      for (let i = c; i >= 0 && state.mfMatrix[r][i]; i--) state.mfMatrix[r][i].parentElement.classList.add('mf-highlight');
      for (let i = c; i < puzzle.cols && state.mfMatrix[r][i]; i++) state.mfMatrix[r][i].parentElement.classList.add('mf-highlight');
    } else {
      for (let i = r; i >= 0 && state.mfMatrix[i][c]; i--) state.mfMatrix[i][c].parentElement.classList.add('mf-highlight');
      for (let i = r; i < puzzle.rows && state.mfMatrix[i][c]; i++) state.mfMatrix[i][c].parentElement.classList.add('mf-highlight');
    }
  }

  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      const cellData = puzzle.cells[r][c];
      const cell = document.createElement('div');

      if (cellData.t === 'C') {
        const isCorner = r === 0 && c === 0 && cellData.clues.length === 0;
        cell.className = 'mf-cell mf-clue' + (isCorner ? ' mf-corner-brand' : cellData.clues.length === 0 ? ' mf-empty-block' : '');
        if (isCorner) {
          cell.innerHTML = `<span class="mf-brand-tag">BOB<br>PRESSE</span>`;
        } else {
          if (cellData.clues.length > 1) cell.classList.add('mf-double-clue');
          cellData.clues.forEach(cl => {
            const item = document.createElement('div');
            item.className = 'mf-clue-item';
            item.innerHTML = `<span class="mf-text">${cl.text}</span><span class="mf-arrow">${cl.dir}</span>`;
            cell.appendChild(item);
          });
        }
      } else {
        cell.className = 'mf-cell mf-letter';
        const input = document.createElement('input');
        input.maxLength = 1;
        input.dataset.r = r;
        input.dataset.c = c;
        input.dataset.ans = cellData.v;
        input.setAttribute('aria-label', `Ligne ${r + 1}, colonne ${c + 1}`);

        input.addEventListener('mousedown', () => {
          if (document.activeElement === input) {
            state.mfDir = state.mfDir === 'H' ? 'V' : 'H';
            updateDirLabel();
          }
        });
        input.addEventListener('focus', highlightActiveWord);

        input.addEventListener('input', () => {
          const clean = input.value.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, '').slice(0, 1);
          input.value = clean;
          if (clean) {
            const nextR = state.mfDir === 'V' ? r + 1 : r;
            const nextC = state.mfDir === 'H' ? c + 1 : c;
            if (nextR < puzzle.rows && nextC < puzzle.cols && state.mfMatrix[nextR][nextC]) {
              state.mfMatrix[nextR][nextC].focus();
            }
          }
        });

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !input.value) {
            const prevR = state.mfDir === 'V' ? r - 1 : r;
            const prevC = state.mfDir === 'H' ? c - 1 : c;
            if (prevR >= 0 && prevC >= 0 && state.mfMatrix[prevR][prevC]) {
              state.mfMatrix[prevR][prevC].focus();
            }
          } else if (e.key === 'ArrowRight' && c + 1 < puzzle.cols && state.mfMatrix[r][c + 1]) {
            state.mfDir = 'H'; updateDirLabel(); state.mfMatrix[r][c + 1].focus();
          } else if (e.key === 'ArrowLeft' && c - 1 >= 0 && state.mfMatrix[r][c - 1]) {
            state.mfDir = 'H'; updateDirLabel(); state.mfMatrix[r][c - 1].focus();
          } else if (e.key === 'ArrowDown' && r + 1 < puzzle.rows && state.mfMatrix[r + 1][c]) {
            state.mfDir = 'V'; updateDirLabel(); state.mfMatrix[r + 1][c].focus();
          } else if (e.key === 'ArrowUp' && r - 1 >= 0 && state.mfMatrix[r - 1][c]) {
            state.mfDir = 'V'; updateDirLabel(); state.mfMatrix[r - 1][c].focus();
          }
        });

        cell.appendChild(input);
        state.mfInputs.push(input);
        state.mfMatrix[r][c] = input;
      }
      grid.appendChild(cell);
    }
  }

  container.appendChild(grid);
  content.appendChild(container);
}

/* =========================================================
   5. WORDLE — 5 LETTRES & 7 LETTRES + DICTIONNAIRE
   ========================================================= */
const DICTIONARY_5 = [
  { word: 'BULLE', def: 'n.f. — Petite sphère remplie d’air ou de gaz qui remonte à la surface de l’eau.' },
  { word: 'PLAGE', def: 'n.f. — Étendue de sable ou de galets au bord de la mer.' },
  { word: 'ALGUE', def: 'n.f. — Plante aquatique sans tige ni racine poussant dans les océans.' },
  { word: 'SABLE', def: 'n.m. — Matière minérale constituée de petits grains provenant de l’érosion des roches.' },
  { word: 'OCEAN', def: 'n.m. — Vaste étendue d’eau salée couvrant la majeure partie du globe.' },
  { word: 'CORAL', def: 'adj. — Relatif au corail ou au chœur musical.' },
  { word: 'MAREE', def: 'n.f. — Mouvement journalier d’élévation et d’abaissement du niveau de la mer.' },
  { word: 'PHARE', def: 'n.m. — Tour élevée munie d’un puissant foyer lumineux pour guider les navires.' },
  { word: 'VAGUE', def: 'n.f. — Onde à la surface de la mer soulevée par le vent.' },
  { word: 'CRABE', def: 'n.m. — Crustacé marin à carapace large et dix pattes dont deux pinces.' },
  { word: 'EPAVE', def: 'n.f. — Ce qui reste d’un navire naufragé au fond de l’eau ou sur le rivage.' },
  { word: 'VOILE', def: 'n.f. — Grande pièce de toile fixée aux mâts pour propulser un bateau grâce au vent.' },
  { word: 'RECIF', def: 'n.m. — Chaîne de rochers ou de coraux à fleur d’eau.' },
  { word: 'PLUME', def: 'n.f. — Élément léger qui recouvre le corps des oiseaux.' },
  { word: 'ARBRE', def: 'n.m. — Grand végétal ligneux dont la tige est appelée tronc.' },
  { word: 'LIVRE', def: 'n.m. — Assemblage de feuilles imprimées et réunies sous une couverture.' },
  { word: 'POMME', def: 'n.f. — Fruit charnu du pommier, rond et croquant.' },
  { word: 'NUAGE', def: 'n.m. — Amas de gouttelettes d’eau en suspension dans l’atmosphère.' },
  { word: 'TIGRE', def: 'n.m. — Grand félin d’Asie au pelage roux rayé de noir.' },
  { word: 'ANCRE', def: 'n.f. — Pièce métallique lourde qui sert à immobiliser un navire sur le fond.' },
  { word: 'FJORD', def: 'n.m. — Ancienne vallée glaciaire envahie par les eaux marines.' },
  { word: 'HOULE', def: 'n.f. — Mouvement ondulatoire de la mer provoqué par un vent lointain.' },
  { word: 'BRISE', def: 'n.f. — Vent léger et régulier soufflant près des côtes.' },
  { word: 'COQUE', def: 'n.f. — Enveloppe extérieure d’un navire assurant sa flottabilité.' },
  { word: 'BARRE', def: 'n.f. — Gouvernail d’un bateau ou banc de sable à l’entrée d’un port.' },
  { word: 'CANOT', def: 'n.m. — Petite embarcation légère mue à la rame ou au moteur.' },
  { word: 'DIGUE', def: 'n.f. — Ouvrage destiné à contenir les eaux ou à protéger un port des vagues.' },
  { word: 'GALET', def: 'n.m. — Fragment de roche poli par le frottement des vagues ou des rivières.' },
  { word: 'GREVE', def: 'n.f. — Terrain plat et uni composé de sable et de gravier au bord de la mer.' },
  { word: 'LAGON', def: 'n.m. — Étendue d’eau peu profonde séparée de la mer par un récif corallien.' },
  { word: 'MORUE', def: 'n.f. — Poisson des mers froides très apprécié pour sa chair.' },
  { word: 'ORAGE', def: 'n.m. — Perturbation atmosphérique accompagnée d’éclairs, de tonnerre et d’averses.' },
  { word: 'PERLE', def: 'n.f. — Petite bille nacrée formée à l’intérieur de certains mollusques.' },
  { word: 'ROCHE', def: 'n.f. — Matériau minéral solide constituant l’écorce terrestre.' },
  { word: 'ASTRE', def: 'n.m. — Tout corps céleste naturel brillant dans le ciel.' },
  { word: 'DELTA', def: 'n.m. — Embouchure triangulaire d’un fleuve divisé en plusieurs bras.' },
  { word: 'ECUME', def: 'n.f. — Mousse blanche qui se forme à la surface de l’eau agitée.' },
  { word: 'FLORE', def: 'n.f. — Ensemble des espèces végétales d’une région ou d’un milieu.' },
  { word: 'FAUNE', def: 'n.f. — Ensemble des espèces animales vivant dans un espace géographique donné.' },
  { word: 'GLACE', def: 'n.f. — Eau congelée et solidifiée par le froid.' },
  { word: 'FLEUR', def: 'n.f. — Organe reproducteur souvent coloré et parfumé des plantes.' },
  { word: 'FORET', def: 'n.f. — Grande étendue de terrain couverte d’arbres.' },
  { word: 'MONDE', def: 'n.m. — Ensemble de la Terre et de l’humanité.' },
  { word: 'TERRE', def: 'n.f. — Planète habitée par l’espèce humaine ou sol sur lequel on marche.' },
  { word: 'MAGIE', def: 'n.f. — Art de produire des phénomènes inexplicables en apparence.' },
  { word: 'MATIN', def: 'n.m. — Premières heures du jour, du lever du soleil à midi.' },
  { word: 'MELON', def: 'n.m. — Plante potagère rampante à gros fruit sucré et parfumé.' },
  { word: 'MERLE', def: 'n.m. — Oiseau passereau au plumage noir et au bec jaune orangé.' },
  { word: 'METAL', def: 'n.m. — Corps simple conducteur de la chaleur et de l’électricité.' },
  { word: 'MUSEE', def: 'n.m. — Lieu où sont conservées et exposées des œuvres d’art ou des collections.' },
  { word: 'NEIGE', def: 'n.f. — Précipitation atmosphérique formée de cristaux de glace blancs.' },
  { word: 'NOEUD', def: 'n.m. — Entrelacement serré d’un fil, d’un ruban ou d’un cordage.' },
  { word: 'OLIVE', def: 'n.f. — Fruit ovale de l’olivier dont on extrait l’huile.' },
  { word: 'OMBRE', def: 'n.f. — Zone sombre créée par un corps opaque interceptant la lumière.' },
  { word: 'OPERA', def: 'n.m. — Œuvre dramatique entièrement mise en musique et chantée.' },
  { word: 'ORGUE', def: 'n.m. — Grand instrument de musique à vent et à tuyaux.' },
  { word: 'OUTIL', def: 'n.m. — Instrument fabriqué pour exécuter un travail manuel.' },
  { word: 'OZONE', def: 'n.m. — Gaz bleuâtre présent dans la haute atmosphère filtrant les rayons UV.' },
  { word: 'PANDA', def: 'n.m. — Grand mammifère noir et blanc d’Asie se nourrissant de bambou.' },
  { word: 'PHOTO', def: 'n.f. — Image obtenue par photographie.' },
  { word: 'PIANO', def: 'n.m. — Instrument de musique à clavier et à cordes frappées.' },
  { word: 'POIRE', def: 'n.f. — Fruit charnu du poirier, plus large à la base qu’au sommet.' },
  { word: 'PORTE', def: 'n.f. — Ouverture pratiquée dans un mur pour entrer ou sortir.' },
  { word: 'POULE', def: 'n.f. — Femelle du coq élevée pour ses œufs et sa chair.' },
  { word: 'RADIO', def: 'n.f. — Transmission de sons à distance par ondes électromagnétiques.' },
  { word: 'RAYON', def: 'n.m. — Faisceau de lumière ou segment reliant le centre d’un cercle à son bord.' },
  { word: 'REINE', def: 'n.f. — Femme qui exerce le pouvoir royal ou épouse d’un roi.' },
  { word: 'REPAS', def: 'n.m. — Nourriture prise à heures régulières au cours de la journée.' },
  { word: 'ROMAN', def: 'n.m. — Œuvre d’imagination en prose assez longue.' },
  { word: 'ROUGE', def: 'adj. — Qui est de la couleur du sang ou du coquelicot.' },
  { word: 'ROUTE', def: 'n.f. — Voie terrestre aménagée pour la circulation des véhicules.' },
  { word: 'RUBAN', def: 'n.m. — Bande étroite et souple de tissu.' },
  { word: 'RUCHE', def: 'n.f. — Abri aménagé pour recevoir un essaim d’abeilles.' },
  { word: 'RUGBY', def: 'n.m. — Sport collectif se jouant avec un ballon ovale.' },
  { word: 'SALON', def: 'n.m. — Pièce de réception d’une habitation.' },
  { word: 'SAVON', def: 'n.m. — Produit détergent utilisé pour se laver ou nettoyer.' },
  { word: 'SCENE', def: 'n.f. — Partie d’un théâtre où jouent les acteurs.' },
  { word: 'SIEGE', def: 'n.m. — Meuble fait pour s’asseoir.' },
  { word: 'SIGNE', def: 'n.m. — Indice visible permettant de reconnaître ou d’indiquer quelque chose.' },
  { word: 'SOEUR', def: 'n.f. — Personne de sexe féminin par rapport aux autres enfants des mêmes parents.' },
  { word: 'SONDE', def: 'n.f. — Instrument destiné à explorer ou mesurer un milieu inaccessible.' },
  { word: 'SOUPE', def: 'n.f. — Potage composé de bouillon et de légumes.' },
  { word: 'STADE', def: 'n.m. — Terrain aménagé pour la pratique des sports entouré de gradins.' },
  { word: 'STYLE', def: 'n.m. — Manière personnelle de s’exprimer, d’écrire ou de créer.' },
  { word: 'SUCRE', def: 'n.m. — Substance alimentaire cristallisée à saveur douce.' },
  { word: 'TABLE', def: 'n.f. — Meuble composé d’un plateau horizontal soutenu par des pieds.' },
  { word: 'TAPIS', def: 'n.m. — Pièce d’étoffe épaisse dont on recouvre un parquet ou un escalier.' },
  { word: 'TASSE', def: 'n.f. — Petit récipient muni d’une anse servant à boire des boissons chaudes.' },
  { word: 'TAUPE', def: 'n.f. — Petit mammifère insectivore souterrain au pelage noir velouté.' },
  { word: 'TEMPS', def: 'n.m. — Milieu indéfini dans lequel se succèdent les événements.' },
  { word: 'TEXTE', def: 'n.m. — Ensemble des mots et des phrases qui constituent un écrit.' },
  { word: 'THEME', def: 'n.m. — Sujet principal d’une œuvre, d’un discours ou d’une réflexion.' },
  { word: 'TOILE', def: 'n.f. — Tissu de lin, de chanvre ou de coton.' },
  { word: 'TRAIN', def: 'n.m. — Convoi ferroviaire composé d’une locomotive et de wagons.' },
  { word: 'TRONC', def: 'n.m. — Tige principale ligneuse d’un arbre.' },
  { word: 'USINE', def: 'n.f. — Établissement industriel équipé de machines pour fabriquer des produits.' },
  { word: 'VERBE', def: 'n.m. — Mot qui exprime une action ou un état et qui se conjugue.' },
  { word: 'VERRE', def: 'n.m. — Matière transparente et cassante ou récipient à boire.' },
  { word: 'VESTE', def: 'n.f. — Vêtement à manches couvrant le haut du corps.' },
  { word: 'VILLE', def: 'n.f. — Agglomération urbaine importante.' },
  { word: 'VIRUS', def: 'n.m. — Agent infectieux microscopique se multipliant dans les cellules vivantes.' },
  { word: 'WAGON', def: 'n.m. — Véhicule ferroviaire servant au transport des voyageurs ou des marchandises.' },
  { word: 'ZEBRE', def: 'n.m. — Équidé sauvage d’Afrique au pelage rayé de bandes noires et blanches.' }
];

const DICTIONARY_7 = [
  { word: 'BALEINE', def: 'n.f. — Grand mammifère marin pouvant atteindre plusieurs dizaines de mètres.' },
  { word: 'MEDUSEE', def: 'n.f. — Organisme marin gélatineux à corps en forme de cloche et tentacules.' },
  { word: 'HOMARD', def: 'n.m. — Crustacé marin à grosses pinces vivant sur les fonds rocheux.' },
  { word: 'CREVETTE', def: 'n.f. — Petit crustacé marin ou d’eau douce très prisé en cuisine.' },
  { word: 'SOUVENIR', def: 'n.m. — Image ou trace laissée dans la mémoire par un événement passé.' },
  { word: 'SOLEIL', def: 'n.m. — Étoile lumineuse du système solaire.' },
  { word: 'PLANETE', def: 'n.f. — Corps céleste gravitant autour d’une étoile.' },
  { word: 'GALAXIE', def: 'n.f. — Vaste ensemble d’étoiles, de gaz et de poussières.' },
  { word: 'HORIZON', def: 'n.m. — Ligne apparente où le ciel semble toucher la terre ou la mer.' },
  { word: 'TEMPETE', def: 'n.f. — Violente perturbation météorologique accompagnée de vents forts.' },
  { word: 'MOUETTE', def: 'n.f. — Oiseau marin au plumage blanc, gris et noir fréquentant les côtes.' },
  { word: 'GOELAND', def: 'n.m. — Grand oiseau de mer au cri puissant et au bec robuste.' },
  { word: 'COURANT', def: 'n.m. — Déplacement continu d’une masse d’eau ou d’air.' },
  { word: 'PROFOND', def: 'adj. — Qui s’étend loin vers le bas ou qui est intense.' },
  { word: 'HARPON', def: 'n.m. — Arme de jet munie d’une pointe barbelée attachée à une corde.' },
  { word: 'BATEAU', def: 'n.m. — Embarcation capable de flotter et de se déplacer sur l’eau.' },
  { word: 'VOILIER', def: 'n.m. — Navire propulsé principalement par la force du vent sur ses voiles.' },
  { word: 'MATELOT', def: 'n.m. — Marin d’équipage travaillant à bord d’un navire.' },
  { word: 'CAPTAIN', def: 'n.m. — Commandant d’un navire ou d’un aéronef.' },
  { word: 'AUBADE', def: 'n.f. — Sérénade donnée au lever du jour.' },
  { word: 'AVENTURE', def: 'n.f. — Expérience hors du commun pleine d’imprévus.' },
  { word: 'BONHEUR', def: 'n.m. — État de satisfaction durable et de joie profonde.' },
  { word: 'CAVERNE', def: 'n.f. — Grande cavité souterraine creusée naturellement dans la roche.' },
  { word: 'CHATEAU', def: 'n.m. — Grande demeure fortifiée ou seigneuriale.' },
  { word: 'CHEMINE', def: 'v. — Avance sur un chemin ou progresse.' },
  { word: 'CITRON', def: 'n.m. — Agrume jaune à pulpe acide et parfumée.' },
  { word: 'COLGATE', def: 'n.m. — Marque célèbre de dentifrice (clin d’œil matinal).' },
  { word: 'CONCERT', def: 'n.m. — Représentation musicale en public.' },
  { word: 'CUISINE', def: 'n.f. — Art de préparer les plats ou pièce où l’on cuisine.' },
  { word: 'DIAMANT', def: 'n.m. — Pierre précieuse composée de carbone cristallisé extrêmement dur.' },
  { word: 'DINOSAURE', def: 'n.m. — Reptile préhistorique disparu à la fin du Crétacé.' },
  { word: 'DOCTEUR', def: 'n.m. — Médecin ou titulaire d’un doctorat.' },
  { word: 'ECLAIRE', def: 'v. — Illumine ou apporte de la lumière.' },
  { word: 'ENERGIE', def: 'n.f. — Capacité d’un système à fournir un travail ou de la chaleur.' },
  { word: 'ENIGME', def: 'n.f. — Problème difficile à résoudre ou parole obscure.' },
  { word: 'ETOILES', def: 'n.f.pl. — Astres lumineux visibles dans le ciel nocturne.' },
  { word: 'FANTOME', def: 'n.m. — Apparition supposée d’un défunt ou illusion.' },
  { word: 'FESTINS', def: 'n.m.pl. — Grands repas copieux et festifs.' },
  { word: 'FLAMME', def: 'n.f. — Gaz incandescent produit par une combustion.' },
  { word: 'FONTANE', def: 'n.f. — Source d’eau aménagée ou jet d’eau décoratif.' },
  { word: 'FROMAGE', def: 'n.m. — Produit laitier affiné ou frais.' },
  { word: 'GUITARE', def: 'n.f. — Instrument de musique à cordes pincées.' },
  { word: 'HISTOIRE', def: 'n.f. — Récit d’événements passés ou fictifs.' },
  { word: 'HIVERNA', def: 'v. — Passe l’hiver dans un abri ou sous un climat doux.' },
  { word: 'HUMOUR', def: 'n.m. — Forme d’esprit drôle, ironique ou décalée.' },
  { word: 'INSTANT', def: 'n.m. — Très court espace de temps.' },
  { word: 'JARDINS', def: 'n.m.pl. — Terrains cultivés où poussent fleurs, arbres et légumes.' },
  { word: 'JOURNAL', def: 'n.m. — Publication périodique d’actualités ou carnet intime.' },
  { word: 'LANTERN', def: 'n.f. — Lampe portative protégée par une vitre.' },
  { word: 'LUMIERE', def: 'n.f. — Rayonnement électromagnétique visible par l’œil humain.' },
  { word: 'MAGIQUE', def: 'adj. — Qui relève de la magie ou qui émerveille.' },
  { word: 'MAISON', def: 'n.f. — Bâtiment destiné à l’habitation.' },
  { word: 'MARCHER', def: 'v. — Se déplacer à pied en posant un pied devant l’autre.' },
  { word: 'MELODIE', def: 'n.f. — Suite organisée de notes formant un air musical.' },
  { word: 'MIROIRS', def: 'n.m.pl. — Surfaces réfléchissantes.' },
  { word: 'MONTAGN', def: 'n.f. — Relief élevé à forte pente.' },
  { word: 'MUSIQUE', def: 'n.f. — Art de combiner les sons et les rythmes.' },
  { word: 'MYSTERE', def: 'n.m. — Ce qui est difficile à expliquer ou caché.' },
  { word: 'NAVIRE', def: 'n.m. — Grand bateau destiné à la navigation maritime.' },
  { word: 'NUAGES', def: 'n.m.pl. — Masses de gouttelettes ou cristaux de glace dans le ciel.' },
  { word: 'OISEAUX', def: 'n.m.pl. — Vertébrés à plumes et ailes.' },
  { word: 'ORANGES', def: 'n.f.pl. — Agrumes à chair juteuse et sucrée.' },
  { word: 'OURAGAN', def: 'n.m. — Cyclone tropical aux vents extrêmement violents.' },
  { word: 'PAIN', def: 'n.m. — Aliment de base à base de farine, d’eau, de levure et de sel.' },
  { word: 'PALMIER', def: 'n.m. — Arbre tropical au tronc élancé et aux grandes palmes.' },
  { word: 'PARADIS', def: 'n.m. — Lieu d’une beauté ou d’un bonheur parfait.' },
  { word: 'PASSION', def: 'n.f. — Émotion intense ou goût très vif pour une activité.' },
  { word: 'PAYSAGE', def: 'n.m. — Étendue naturelle ou aménagée visible d’un coup d’œil.' },
  { word: 'PEINTRE', def: 'n.m. — Artiste qui pratique la peinture.' },
  { word: 'PENSEES', def: 'n.f.pl. — Idées, réflexions ou fleurs des jardins.' },
  { word: 'PICNICK', def: 'n.m. — Repas pris en plein air.' },
  { word: 'PLUIES', def: 'n.f.pl. — Chutes d’eau condensée des nuages.' },
  { word: 'POESIES', def: 'n.f.pl. — Œuvres poétiques.' },
  { word: 'POISSON', def: 'n.m. — Vertébré aquatique muni de nageoires et de branchies.' },
  { word: 'POMMIER', def: 'n.m. — Arbre fruitier produisant des pommes.' },
  { word: 'PORTAIL', def: 'n.m. — Grande porte d’entrée d’une propriété ou d’un édifice.' },
  { word: 'POTAGER', def: 'n.m. — Jardin consacré à la culture des légumes.' },
  { word: 'POUSSIN', def: 'n.m. — Jeune oiseau qui vient d’éclore, notamment de la poule.' },
  { word: 'PREMIER', def: 'adj. — Qui occupe le rang numéro un.' },
  { word: 'PRINCES', def: 'n.m.pl. — Fils de souverain ou membres d’une famille princière.' },
  { word: 'PROBLEME', def: 'n.m. — Question complexe ou difficulté à résoudre.' },
  { word: 'PROMESS', def: 'n.f. — Engagement verbal ou moral de faire quelque chose.' },
  { word: 'PYRAMID', def: 'n.f. — Monument à base polygonale et faces triangulaires.' },
  { word: 'QUARTET', def: 'n.m. — Groupe de quatre musiciens ou pièce pour quatre voix/instruments.' },
  { word: 'RACINES', def: 'n.f.pl. — Parties souterraines d’une plante fixant celle-ci au sol.' },
  { word: 'RAISINS', def: 'n.m.pl. — Fruits de la vigne poussant en grappes.' },
  { word: 'RECOLTE', def: 'n.f. — Action de cueillir ou de moissonner les cultures.' },
  { word: 'REFLETS', def: 'n.m.pl. — Images renvoyées par une surface lisse ou l’eau.' },
  { word: 'REGARDS', def: 'n.m.pl. — Façons de fixer ou d’observer quelque chose.' },
  { word: 'REMPART', def: 'n.m. — Muraille fortifiée entourant une ville ou une place.' },
  { word: 'REUNION', def: 'n.f. — Rassemblement de personnes pour échanger ou décider.' },
  { word: 'REVEILS', def: 'n.m.pl. — Sorties du sommeil ou appareils sonores matinaux.' },
  { word: 'RIVIERE', def: 'n.f. — Cours d’eau se jetant dans un autre cours d’eau ou un lac.' },
  { word: 'ROCHERS', def: 'n.m.pl. — Grosses masses de pierre ou de roche.' },
  { word: 'ROMANCE', def: 'n.f. — Histoire d’amour ou court poème chanté.' },
  { word: 'ROULEAU', def: 'n.m. — Cylindre autour duquel s’enroule une matière souple.' },
  { word: 'RUISSEAU', def: 'n.m. — Petit cours d’eau naturel.' },
  { word: 'SABLONS', def: 'n.m.pl. — Sables fins ou terrains sablonneux.' },
  { word: 'SAISONS', def: 'n.f.pl. — Divisions de l’année liées au climat et à l’astronomie.' },
  { word: 'SALADES', def: 'n.f.pl. — Préparations culinaires à base de crudités ou laitues.' },
  { word: 'SANGLER', def: 'v. — Attache solidement avec une sangle.' },
  { word: 'SARDINE', def: 'n.f. — Petit poisson marin argenté très présent en Bretagne.' },
  { word: 'SAVOURE', def: 'v. — Apprécie lentement un goût ou un moment agréable.' },
  { word: 'SECRETS', def: 'n.m.pl. — Choses tenues cachées ou connues de peu de personnes.' },
  { word: 'SENTIER', def: 'n.m. — Petit chemin étroit, souvent en forêt ou en montagne.' },
  { word: 'SERPENT', def: 'n.m. — Reptile allongé sans pattes.' },
  { word: 'SILENCE', def: 'n.m. — Absence de bruit ou calme profond.' },
  { word: 'SOIREES', def: 'n.f.pl. — Moments de la soirée ou fêtes nocturnes.' },
  { word: 'SOLDATS', def: 'n.m.pl. — Militaires du rang.' },
  { word: 'SOMMETS', def: 'n.m.pl. — Points les plus élevés d’une montagne ou d’une courbe.' },
  { word: 'SONNAGE', def: 'n.m. — Action de sonder ou d’explorer un milieu.' },
  { word: 'SOURIRE', def: 'n.m. — Expression du visage marquée par une légère ouverture des lèvres et de la joie.' },
  { word: 'SPECTRE', def: 'n.m. — Apparition fantomatique ou répartition d’ondes/couleurs.' },
  { word: 'STATUES', def: 'n.f.pl. — Sculptures représentant un être vivant.' },
  { word: 'SURPRIS', def: 'adj. — Étonné par un événement inattendu.' },
  { word: 'TAMBOUR', def: 'n.m. — Instrument de percussion à membrane.' },
  { word: 'TENTATE', def: 'n.f. — Action de tenter ou de séduire.' },
  { word: 'TERRAIN', def: 'n.m. — Étendue de sol ou domaine d’action.' },
  { word: 'TORRENT', def: 'n.m. — Cours d’eau rapide et impétueux en pente.' },
  { word: 'TOURNES', def: 'v. — Fait pivoter ou change de direction.' },
  { word: 'TRESORS', def: 'n.m.pl. — Richesses précieuses cachées ou accumulées.' },
  { word: 'TROUPEAU', def: 'n.m. — Groupe d’animaux élevés ou déplacés ensemble.' },
  { word: 'TULIPES', def: 'n.f.pl. — Fleurs printanières à corolle en coupe.' },
  { word: 'UNIFORM', def: 'adj. — Qui a la même forme ou la même intensité partout.' },
  { word: 'VACANCE', def: 'n.f. — Période de repos ou poste non pourvu.' },
  { word: 'VAGUES', def: 'n.f.pl. — Ondulations de la surface de l’eau.' },
  { word: 'VAISSEA', def: 'n.m. — Grand navire ou vaisseau sanguin.' },
  { word: 'VALLEES', def: 'n.f.pl. — Dépressions allongées entre des reliefs.' },
  { word: 'VAPEURS', def: 'n.f.pl. — Gaz issus de l’évaporation d’un liquide.' },
  { word: 'VELOURS', def: 'n.m. — Tissu doux et épais couvert d’un fin duvet.' },
  { word: 'VILLAGE', def: 'n.m. — Petite agglomération rurale.' },
  { word: 'VIOLONS', def: 'n.m.pl. — Instruments à cordes frottées.' },
  { word: 'VOYAGES', def: 'n.m.pl. — Déplacements lointains ou aventures.' },
  { word: 'ZEBRES', def: 'n.m.pl. — Équidés rayés d’Afrique.' }
].map(item => ({
  word: item.word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(),
  def: item.def
})).filter(item => item.word.length === 7);

const RAW_FRENCH_WORDS = `
abaca abats abbes abces abime abois aboli abord about abris abuse abymes
acces accus achat acier acide acnes actes actif adieu admet admis adore
adulte aeres affin affut agace agape agate agent agiles agios agite agneau
agora agree agues aident aigle aigre aigu aigues ailee ailes aille aiment
aimes ainsi airent aires aisee aises ajonc ajout album alent alerte algue
alias alibi alien alise alite allez allie alors alpes alpha alpin altos
amant ambre amene amere amers amies aminci amiral amitie amont amour ample
amphi amuse anale anaux ancre aneth anges angle angor anima anime anion
annee annexe anons antan antre aorte aphte aplomb appel appui apres aptes
arabe arbre arceau arche arcon ardeur arene arete argent argile argon argot
armes armee armer armure arome arpent arret arroi arsins astre atome atour
atout atroce aucun audace augure aulne aunes aupres auquel auras aurez
aurore aussi autant auteur autos autre avale avant avare avarie avenir
averse aveux avide aviez avions avise avive avoir avons avoue avril ayant
azote azurs
babeurre babil bache bacon badge baffe bagne bague baies baigne baille
bains baiser baisse balai balas balcon balise balle ballet ballon bambou
banal bancs bande banni banque baquet barbes barde barge baril barman
baron barre barres baser bases basse basson batard bateau batie batir
batis baton battu baume baver baveux bazar beante beants beau beaux bebes
beche bedon beige beler belge belle belon benie benin benir benis benit
berce beret berge berne betes beton beugle beurre biais bible biche
bide bidon biens biere bifton bigle bijou bilan bile billes billet binaire
bique bisou bistro bitume bizarre blague blaire blame blanc blase bleme
blesse bleue bleus blind blocage blocus blond bloque blouse blouson bobine
bocal boeuf boire boise boites bolide bombe bonde bondi bonheur bonjour
bonne bonte bonus bordes bordel borgne borne bosse bossu botte bouc
bouche boucle bouder bouees bouffe bouge bougie bougon boule boulon boulot
bouquet bourde bourg bourre bourse bouton bovin boxe boyau braise brame
branche brandi branle braque brasier brave bravo brebis breche bref brefs
bride brieve brille brin brioche brique brise broche brode bronze brosse
brouet broute broye bruine bruit brume brune bruns brusque brute buche
budget buffet buisson bulbe bulle bureau burin busard buste buter butin
butor buvait buvez
cabale cabane cabas cabine cable cacao cache cachet cachot cactus cadeau
cadenas cadet cadre cafard cafe cageot cagoule cahier caillou caisse
calcul cale calice calme calot calque camarade camelot camera camion
camper campus canal canape canard cancer caniche canif canine canne
canon canot cantine canton capot caprice capsule capte capture capuche
caquet carafe carats carbone carcan cargo carie carmin carnet carotte
carpe carre carrosse carte carton cascade casque casse cassette castor
catin cauchemar cause caution cavale caveau caverne caviar cedre ceindre
ceint celeste celle celui cendre cense cent centre cercle cerf cerise
cerne certain cerveau cesse chacun chagrin chaine chair chaise chaleur
chalet chalut chambre chameau champ chance change chanson chant chaos
chapeau chaque charbon charge chariot charme charrue chasse chat chateau
chaton chaud chauffe chaume chauve chef chemin chemise chene chenil
cheque cher chere cheri cheval cheveu chevre chez chien chiffon chiffre
chimie chine chiot choc choeur choisir choix chope choque chose chou
chute cible cicatrice cidre ciel cierge cigale cigare cil cime ciment
cinq cintre cirage circon cirer cirque ciseau citadin citer citoyen
citron civet civil clair clame clapet claque clarte classe clavier clef
clefs clerc client climat clinique cloche cloison clone clore clos
clou clouer clown club cochon cocon code coeur coffre coiffe coin
colere colis collage colle collier colline colon colonne combat comble
comedie comete comique comite comme commis commun compact compas complet
complot compte concert concis concours conduit confie confit confort
conge congere congre connu conquete conseil console consomme constate
contact conte content contenu contre convoi copie coq coque coquet
coquille corail corbeau corbeille corde cordon corne cornet corniche
corps correct cortege costume coteau cote coton coude coudre coule
couleur couloir coup coupe couple coupole courage courant courir couronne
cours course court cousin couteau coutume couvent couver couvert crabe
crachat craie crainte crane crapaud craque cravate crayon creche credit
creme creneau crepe crepi crepuscule crete creuser creux cri crier
crime criniere crise cristal critique croc crochet crochu croire croix
croque crosse crotte croute croyance cru cruel cruelle crustace cube
cueillir cuiller cuir cuire cuisine cuisse cuivre culotte culte culture
cumul cupide cure curieux cuve cycle cygne cylindre
dague daim dalle dame danger danse dard date dauphin debat debit
debris debut decede decent dechet decide declin decor decrit dedans
dedie defaut defend defile defini defunt degage degat degel degre
dehors deja dejeuner delai delice delire delit delivre delta deluge
demain demande demeure demi demon demontre dense dent dentelle depart
depense depit deplace deplie deplore depose depot depuis depute derange
derive dernier derobe deroule derriere deserte desespoir desir desordre
dessin dessous dessus destin detail detend detente deteste detient
detour detruit dette deuil devant devenir devin devise devoir devore
diable dialogue diamant dicte dicton dieu differe difficile diffuse
digere digne digue dilue dimanche dimension diminue dinde diner diode
diplome dire direct dirige discern discipline discours discret discute
disparu disperse dispose dispute disque distance distrait dit divers
divin divise divorce dix dizaine docteur document dodo dogme doigt
domaine dome domicile domine dommage dompte don donc donjon donne
dont dorer dormir dort dos dose dossier dot douane double douceur
douche douleur doute doux douzaine dragon drap drapeau dresse droit
droite drole du duc duel dune duo dupe durable durant durcir dure
durer duvet
eau ebauche ebene ebloui ebranche ebranle ebreche ecarte echange echantillon
echappe echarpe echec echelle echo eclair eclat eclipse ecluse ecole
ecorce ecorche ecoule ecoute ecran ecrase ecrevisse ecrier ecrire ecrit
ecrivain ecrou ecroule ecume ecureuil edifie edition eduque efface
effare effectue effet efficace effleure effondre effort effraie effroi
egal egale egalite egard egare eglantier eglise egoiste egorge egout
ehonte elan elargi elastique electeur electricite electron elegant element
elephant eleve elime elire elite eloge eloigne elu email emballe
embarque embarras embauche embellit embete embleme embouche embrasse
embrume embuche emerde emet emeute emigre eminent emission emmene
emoi emotion emousse empare empeche empereur empeste empile empire
emplacement emplir emploi employe emporte empreinte emprisonne emprunt
emu en encadre encaisse enceinte encens enchaine enchante enchere
enclin enclume encolure encombre encore encourage encre encroute endette
endive endort endosse endroit enduit endurant energie enerve enfance
enfant enfer enferme enfile enfin enflamme enfle enfonce enfoui enfreint
enfuit engage engin englouti engourdi engrais engrenage enivre enjambe
enjeu enleve ennemi ennui enonce enorme enquete enrage enraye enrichi
enrobe enrole enroule enseigne ensemble ensemence enserre enseveli
ensoleille ensorcelle ensuite entaille entame entasse entend enterre
entete enthousiasme entier entonne entorse entoure entraide entrain
entrave entre entretien enumere envahi enveloppe envers envie environ
envisage envol envoie epais epaisse epanche epanoui epargne eparpille
epars epate epaule epave epee epeler eperon epervier epi epice epier
epieu epilogue epinard epine epingle episode epluche eponge epoque
epouse epouvante epreuve epris eprouve epuise epure equerre equilibre
equipage equipe equivalent erable ere erige ermite errance erre erreur
erudit eruption escabeau escadre escalade escale escalier escargot
escarpement esclave escorte escroc espace espadon espece esperance
espere espion espoir esprit esquif esquisse esquive essai essaim essence
essieu essor essuie est estame estampe estime estomac estrade estropie
etabli etable etage etagere etain etalage etale etalon etame etanche
etang etape etat etau etaye ete eteint etend etendard etendu eternel
eternue ether etincelle etire etoffe etoile etonne etouffe etourdi
etrange etranger etrangle etre etreinte etrier etroit etude etudiant
etui euro evacue evade evalue evangile evanoui evapore eveil evenement
eventail eventre eveque evident evier evite evolue evoque exact exagere
exalte examen examine exauce excede excellent excepte exces excite
exclame exclu excuse execute exemple exerce exhale exhibe exige exil
existe exode exotique expand expanse expatrie expectative expedie
experience expert expire explique exploit explore explosion exporte
expose expres exprime expulse exquis extase exterieur externe extirpe
extorque extra extrait extreme exuberance
fable fabrique facade face facette fache facile facon facteur faction
facture fade fagot faible failli faim faineant faire faisan faisceau
fait falaise falloir falot falsifie fameux familial famille famine
fanatique fane fanfare fantaisie fantasme fantome farce fardeau farine
farouche fatal fatigue fauche faucon faufile faune faussaire fausse
faute fauteuil fauve faveur favori fecond fee feindre feinte fele felicite
felin femelle feminin femme fend fendre fenetre fente fer ferie ferme
ferment fermete feroce ferraille fesse festin festival fete fetide
feu feuillage feuille feutre feve fevrier fiacre fiable fiancailles
fibre ficelle fiche fichier fictif fidele fiel fier fierte fievre figaro
fige figue figure fil filament filature file filet filiale filiere
fille film filon fils filtre fin final finance finesse finir fiole
firme fissure fixe flacon flagrant flair flamant flambeau flamme flan
flanc flaque flatter fleau fleche flechit flegme flemme fletrit fleur
fleuve flexible flic floc flocon floraison flore flot flotte flou
fluide flute flux foie foin foire fois folie folle fonce fonction
fond fondation fonde fondre fonds fontaine fonte football forage force
forer forestier foret forfait forge forme formel formule fort forteresse
fortune fosse fossile fou foudre fouet fougere fougue fouille fouine
foule four fourbe fourche fourmi fournaise fourneau fournir fourrage
fourrure foyer fracas fraction fragile fragment fraiche fraise framboise
franc franchir francois frange frapper fraude frayeur frein frelon
fremir frene frequence frere fresque fret friand friche friction
frigo frileux frime fringale fripe frire frise frisson frite froid
froisse fromage front frontiere frotte fruit frustre fugace fugitif
fugue fuir fuite fumee fumer fumier funebre funerailles fureur furieux
fuseau fusee fusil fusion futile futur
gabarit gachette gachis gadget gaffe gage gagne gai gaiete gaillard
gain gaine gala galant galerie galet galette galle gallon galop
gambade gamin gamme gant garage garantie garcon garde gardien gare
garer garnir garnison garrot gaspillage gateau gater gauche gaufre
gaulois gave gazon geant geindre gel gelee geler gelule gemeau
gemir gemme gencive gendarme gendre gene general genereux genese
genet genevrier genie genou genre gens gentil geographie geolier
gerbe gercer gerer germain germe gesier geste gestion gibier gifle
gigantesque gigot gilet girafe girouette gisement git gitan givre
glace glacier glacon glaive gland glande glane glisse global globe
gloire glorieux glouton gluant glucose gluten goal gobelet gober
godet goeland goinfre golfe gomme gond gondole gonfle gorge gosier
gothique gouffre goujat goujon goulot goulu gourde gourmand gousse
gout gouter goutte gouverne grace gracieuse grade gradin grain graine
graisse grammaire grand grandeur grange granit granule grappe grappin
gras gratifie gratin gratis gratte gratuit grave gravier gravir
gravure gre gredin greffe grele grelot grenade grenier grenouille
gres gresille greve grief griffe griffon grignote grillage grille
grillon grimace grimpe grince griotte grippe gris grive grogne
grommelle gronde gros grosse grossier grotte groupe gruau grue
gue guenon guepe guere guerir guerison guerre guet guette gueule
gui guichet guide guidon guignol guilde guillemet guimauve guirlande
guise guitare gustatif gymnastique gymnase
habile habille habit habitant habite habitude hache haie haine hair
haleine halete hall halle halte hamac hameau hamecon hampe hanche
hangar hanneton hanter happer harangue haras harcele harde hardi
hareng hargne haricot harmonie harnais harpe hasard hate hater
hausse haut hauteur havre heberge hebete helas helice hemorragie
hennir herbe herisson heritage herite hermine heroique heros heron
hesite hetre heure heureux heurte hibou hideux hier hierarchie
hirondelle hisse histoire hiver hobby hobereau hochet hollande homard
hommage homme honnete honneur honore honte hopital hoquet horizon
horloge hormone horreur hors hospice hostie hostile hote hotel
houblon houille houle houppe hourra housse houx hublot huche hue
huile huit huitre humain humble humide humilie humour huppe hurle
hutte hyene hymne hypnose hypothese
ici ideal idee identique idiot idole igloo ignare ignore ile ilot
illusion illustre image imagine imbecile imite immense immeuble
immobile immonde immortel immunite impact impair imparfait impasse
impatient impaye impeccable imperial impermeable impertinent impetueux
impitoyable implacable implante implique implore impoli importe
importun impose impossible impot impotent impregne impression imprime
imprevu imprudent impur inacheve inactif inadapte inaltere inanime
inapercu inapte inattendu inaugure incapable incendie incertain
incessant incident incline inclus incognito incolore incommode
incomparable incomplet incompris inconnu inconscient inconsistent
inconstant incontestable inconvenient incorrect incorrigible incredule
incroyable incruste inculpe incurable indecent indecis indefinissable
indemne independant indescriptible indesirable index indicateur
indice indifferent indigene indigeste indigne indique indirect
indiscret indispensable indispose individu indolent indomptable
indulgent industrie inebranlable inedit inefficace inegal ineluctable
inepte inepuisable inerte inertie inespere inestimable inevitable
inexact inexcusable inexistant inexorable inexperience inexplicable
inexploite inexpressif inextinguible infaillible infame infanterie
infarctus infatigable infect infelicite inferieur infernal infidele
infiltre infime infini infirmier inflammable inflammation inflation
inflechit inflige influence influx informe infortune infraction
infructueux infuse ingenieur ingenieu ingerat ingrat ingredient
inhabite inhale inherent inhibe inhume inimitable inimaginable
inintelligible ininterrompu inique initial initie injecte injure
injuste inlassable inne innocent innombrable innovant inoccupe
inocule inodore inoffensif inonde inopine inoubliable inoui inquiet
inquiete inquietude insalubre insatiable inscription inscrire insecte
inseparable insere insidieux insigne insignifiant insinue insipide
insiste insolent insolite insoluble insomnie insouciant inspecte
inspire instable installe instant instaure instinct institue
instructeur instruction instruire instrument insu insuffisant
insulaire insulte insupportable insurge intact integral integre
intellectuel intelligence intelligent intelligible intempestif intemperie
intense intensite intente intention intercede intercepte interdit
interessant interesse interet interieur interimaire interjection
interlocuteur intermediaire interminable interne interpelle interpose
interprete interroge interrompt intersection intervalle intervient
intestin intime intimide intitule intolerable intolerant intonation
intoxique intraitable intransigeant intrepide intrigue intrinseque
introduit introuvable intrus intuition inusable inutile invaincu
invalide invariable invasion invective inventaire invente inverse
investigue investit invetere invincible invisible invite involontaire
invraisemblable iode ionique irascible iris irlande ironie irradie
irraisonnable irrealisable irrecevable irreconciliable irrecusable
irredeemable irreductible irreel irreflechi irrefutable irregulier
irreligieux irremplacable irreparable irreprochable irresistible
irresolu irrespectueux irresponsable irreverencieux irreversible
irrevocable irrigue irrite irruption islam islande isole issue
italie itineraire ivoire ivre ivresse ivrogne
jabot jacasse jacinthe jade jadis jaillit jalon jalousie jaloux
jamais jambe jambon janvier japon jappe jardin jargon jarre
jarret jasmin jaspe jauge jaune jaunisse javelot je jean jeter
jeton jeu jeudi jeune jeunesse joie joindre joint joli jonc
jongle joue jouer jouet joueur jouflu joug jouir jour journal
journee joute joyau joyeux jubile judas judiciaire judicieux juge
jugement juger juif juillet juin jumeau jumelle jument jungle
jupe jupon jure juron jus jusque juste justesse justice justifie
juteux
kangourou kayak kepi kilo kilogramme kilometre kiosque klaxon
la labeur labyrinthe lac lacer lacet lache lachete lacune lagune
lai laid laideur laine laisse lait laiton laitu lame lamentable
lamente lampe lance lancinant lande lange langue languir laniere
lanterne lapin laps laque lard large largeur larme larve laser
lassant lasse lassitude latent lateral latin latte laurier lavabo
lavande laver laveur lavoir laxiste layette le lecher lecon lecteur
lecture legal legende leger legion legislateur legitime legs legume
lendemain lent lenteur leopard lepre lequel lerot lessive leste
lethargie lettre leur leurre levain levant lever levier levre
levrier lexique lezard liaison liane liard liasse libelulle liberal
libere liberte libraire libre licence liche licite licorne lie
liege lien lier lierre lieu lieutenant lievre ligne ligue lilas
limace limaille lime limite limon limpide lin linceul linge lingot
linotte lion liqueur liquide lire lis liseron lisiere lisse liste
lit litanie literie litiere litige litre litterature littoral
livide livrable livraison livre livret lobe local locataire location
locomotive loge logement loger logique logis loi loin lointain
loisir long longer longevite longitude longueur loque loquet lorgne
lors losange lot loterie lotion lotissement louange louche louer
loup loupe lourd lourdeur loutre loyal loyaute loyer lucarne lucide
luciole lucratif lueur lugubre lui luire luisant lumiere lumineux
lunaire lundi lune lunette lustre lutin lutte lutter luxe luxure
lycee lynx lyre
macabre macadam macaroni macerer mache machine machoire macon
madame mademoiselle madrigal magasin magazine mage magicien magie
magistral magistrat magnanime magnetique magnifique magot mai maigre
maigrir maille maillet maillon maillot main maintenant maintenir
mairie mais maison maitre maitrise majeste majeur majorite majuscule
mal malade maladie maladresse malaise malchance male malediction
malefice malentendu malfaiteur malgre malheur malhonnete malice
maligne malin malle malnutrition malodorant malpropre malsain maltraite
maman mamelle mammifere mammouth manche manchot mandat manege
mangeable manger mangue maniable manie maniere manifeste manipule
manivelle manne mannequin manoeuvre manoir manque mansarde manteau
manuel manufacture manuscrit manutention mappemonde maquereau maquette
maquillage maquille marais maratre maraude marbre marc marchand
marche marchepied mardi mare marecage marechal maree margarine
marge marginal marguerite mari mariage marie marin marinade marine
marionnette maritime marjolaine marmelade marmite marmot marmotte
maroc maroquin marotte marque marquis marraine marre marron mars
marteau martial martyr merveille masculin masque massacre masse
massif massue mastic masure mat matelas matelot materiel maternel
mathematique matiere matin matinal matinee matou matrice matricule
maturite maudire maudit maussade mauvais mauve maxime maximum
mayonnaise mecanicien mecanique mecanisme mechant meche mecompte
meconnaissable meconnu mecontent medaille medecin medecine media
mediocre medite mediterranee medium meduse mefait mefiance mefie
megarde megot meilleur melancolie melange mele melese melodie melon
membrane membre meme memoire memorable menace menage menager mendiant
mene meneur menhir menotte mensonge mensuel mental menteur menthe
mention menton mentir menu menuisier mepris meprise mer merci
mercredi mercure merde mere merite merlan merle merveille mesaventure
mesquin message messager messe mesure metal metamorphose metaphore
metayeur meteore meteo methode metier metre metropole mets mettre
meuble meugle meule meunier meurtre meurtrier meute mexique miaule
miche microbe microcosme microphone microscope midi miel mien miette
mieux mignon migraine mijote milan milieu militaire mille milliard
millier millimetre million mime mimosa mince mine minerai mineral
minet mineur miniature minime minimum ministere ministre minuit
minuscule minute minutieux miracle mirage miroir misanthrope mise
miserable misere misericorde missile mission mistral mitaine mite
mitige mitoyen mitraille mixte mobile mobilier mobilise mode modele
modere moderne modeste modifie module moelle moelleux moeurs moi
moindre moine moineau moins mois moisi moisson moite moitie molaire
mole molecule mollesse mollet moment momie mon monarchie monarque
monastere mondial moniteur monnaie monochrome monocle monologue
monopole monotone monstre montagne montant monte montee monter montre
monture monument moque moquerie moral morale morceau mordre morfond
morgue moribond morne morose mors morsure mort mortel mortier morue
morve mosquee mot moteur motif motion motive moto motte mou mouche
moucheron mouchoir moudre moue mouette moufle mouille moule moulin
mourir mousquet mousse moustache moustique moutarde mouton mouvement
moyen moyenne moyeu mue muet mufle mugir muguet mulatre mulet
multicolore multiple multiplie multitude municipal munir munition
mur muraille mure murir murmure muscle muse museau musee museliere
musical musicien musique musulman mutation mutile mutin mutuel
myope myosotis myrte mystere mystique mythe mythologie
nacre nage nageoire nager nageur naif nain naissance naitre naivete
nappe narcisse narine narquois narrateur nation national natte naturel
nature naufrage nausee naval navet navigateur navigue navire ne
neanmoins neant nebuleuse necessaire necessite nectar nef negatif
neglige negoce negre neige nenuphar nerf nerveux net nettoie neuf
neutre neveu nez ni niais niche nickel nicotine nid niece nier
nigaud nimbe niveau noble noblesse noce nocturne noel noeud noir
noirceur noircir noisette noix nom nomade nombre nombreux nombril
nomme non nonchalant nord normal norme norvege nostalgie notable
notaire note notice notifie notion notre noue nougat nouille nourrice
nourrir nourriture nouveau nouveaute nouvelle novembre noyau noyer
nu nuage nuance nudite nuire nuisible nuit nul nullite numero
nuque nutrition nymphe
oasis obeir obeissance obelisque obese obesite objecte objectif
objet obligation oblige oblique obliterer oblong obscur obscurite
obsede obseques observatoire observe obstacle obstine obstructif
obtient obus occasion occident occulte occupant occupation occupe
occurrence ocean ocre octobre octroie oculaire ode odeur odieux
odorat oeil oeuf oeuvre offense offensif office officiel offre
ogive ogre oie oignon oiseau oisif olive olivier ombrage ombre
ombrelle omelette omettre omission omnibus omnipresent omniscient
omoplate on once oncle onde ondee ondule onereux ongle onguent
onze opaque opera operateur operation opere opine opium opposant
oppose opposition oppresse opprime opticien optique optimisme option
opulence or oracle orage orageux oraison oral orange orangeade
orateur orbite orchestre orchidee ordinaire ordonnance ordonne ordre
ordure oree oreille oreiller orfevre organe organise organisme orgie
orgueil orient oriental orifice originaire original origine orme
orne orniere orphelin orteil orthodoxe orthographe ortie os oscille
ose oseille oser osier ossature ossements ostensible otage otarie
oter ou oubli oublier ouest oui ouie ouragan ourlet ours oursin
outil outillage outrage outrance outre ouvert ouverture ouvrage
ouvre ouvrier ouvrir ovale ovation oxyde oxygene ozone
pacifique pacotille pacte pagaie page pagination pagne paie paiement
paien paille pain pair paire paisible paix palais pale palefrenier
palet palette paleur palier palissade palme palmier palombe palote
palpable palpe palpite pamela pamplemousse pan panache pancarte
panda pandemonium panegerique panier panique panne panneau panoplie
panorama pansement pantalon panthere pantin pantoufle paon papa
papaye pape papeterie papier papillon papotage paque paquet par
parabole parachute parade paradis paradoxe parafe paragraphe paraitre
parallele paralyse parapet parapluie parasite paratonnerre parc
parcelle parchemin parcourir parcours pardessus pardon pardonner
pareil parent parenthese paresse parfait parfum pari parier paris
parjure parking parlement parle parleur parmi parodie paroi paroisse
parole parquet parrain parseme part partage partenaire parterre
parti partial participation participe particulier partie partir partisan
partition partout parure parvenir parvis pas passage passager
passant passe passeport passerelle passion passoire pasteque pasteur
pastille pate patee patelin patent paternel pathetique patience
patient patin patine patinoire patir patisserie patois patrie patrimoine
patriote patron patrouille patte paturage pature paume paupiere pause
pauvre pauvrete pavane pave pavillon pavois paye payer pays paysage
paysan peau peche pecheur pedale pedagogie peigne peindre peine
peintre peinture pelage pele pelerine pelle pellicule pelote pelouse
peluche penal penaud penche pend pendant pendre pendule penetre
penible peniche peninsule penitence pensee penser penseur pensif
pension pente pepin pepiniere percer percevoir perche perchoir perd
perdant perdre perdrix pere perfection perfide perfore performance
peril perimetre periode peripherie perir periscope perle permanence
permanent permet permis permission permuta perpendiculaire perpetuel
perplexe perron perroquet perruche perruque persecute persevere persienne
persil persiste personnage personnalite personne perspective persuade
perte pertinent perturbe pervers pesant peser pessimiste peste
petale petard petille petit petitesse petrir petrole peu peuple
peur peureux peut peut-etre phare pharmacie phase phenomene philosophe
philosophie phoque phosphore photo photographie phrase physique
pianiste piano pic pichet picore picote pie piece pied piege
pierre pieton pieu pieuvre pigeon pignon pile piler pilier pillage
pille pilote pilule piment pin pince pinceau pincer pingouin pinson
pintade pioche pion pionnier pipe piquant pique piquet piqure
pirate pire pirouette pis piscine piste pistolet piston piteux
pitie piton pittoresque pivot place placement placer plafond plage
plaidoirie plaidoyer plaie plaindre plaine plainte plaire plaisance
plaisant plaisanterie plaisir plan planche plancher plane planete
planeur planifie plante plantureux plaque plaquette plastique plat
plateau platine platre plausible plein pleurer pleuvoir pli plier
plomb plomberie plonge plongeon plongeur pluie plumage plume
plupart pluriel plus plusieurs plutot pneu poche pochette poele
poeme poesie poete poids poignard poignee poignet poil poincon
poing point pointe pointu poire poireau poison poisson poitrine
poivre poivron pole police policier polir politesse politique
pollue polo polygone pommade pomme pommier pompe pompier ponce
ponctuel pondre poney pont ponton populace populaire population
porc porcelaine porche porc-epic pore port portable portail porte
portefeuille portemanteau porter porteur portiere portion portrait
pose poser positif position possede possession possible postal
poste posterieur postiche posture pot potage poteau potence potentiel
poterie potier potion pou poubelle pouce poudre poulailler poulain
poule poulet poulie poulpe pouls poumon poupe poupee pour pourboire
pourceau pourcentage pourchasse pourparler pourquoi pourri pourriture
poursuite poursuivre pourtant pourvoir pousse pousser poussiere
poussin poutre pouvoir prairie pratique pre prealable peau preau
precaution precedent precepte preche precieux precipice precipite
precis precision precoce predecesseur predire prediction preference
prefere prefixe prejudice prejuge preleve preliminaire prelude
premature premier prendre prenom preoccupation preoccupe prepare
pres presage presbytere prescription prescrire presence present
presentation presente preservatif preserve president preside presqu'ile
presse pression prestige presume pret pretend prete preter pretexte
pretre preuve prevaloir prevenir preventif previsible prevision
prevoir prevoyant prie priere primaire prime primitif prince princesse
principal principe printemps priorite prise prison prisonnier prive
privilege prix probable probabilite probe probleme procede proceder
proces procession prochain proche proclame procure prodigieux prodige
producteur production produire produit profane profession professeur
profil profit profite profond profondeur programme progres progresse
proie projecteur projection projet prolonge promenade promener
promesse promet prometteur promoteur promotion prompt pronom prononce
propagande propage prophete propice proportion propos propose propre
proprete proprietaire propriete prose prospecte prospere prosterne
protecteur protection protege proteste protocole prototype proue
prouesse prouve provenance provenir proverbe province provision
provisoire provoque proximite prudent prune prunier psaume pseudonyme
psychologie puant public publication publicite publie puce pudeur
puis puiser puisque puissance puissant puits pull pullule pulmonaire
pulpe pulsation pulverise punaise punir punition pupille pupitre
pur puree purete purge purifie pus putois pyramide python
quai qualifie qualite quand quant quantite quarantaine quarante
quart quartier quartz quasi quatorze quatre quatre-vingts que
quel quelconque quelque quelqu'un quenouille querelle question quete
queue qui quiconque quietude quille quincaillerie quinzaine quinze
quitte quitter quoi quoique quotidien quotient
rabais rabattre rabbin rabot raccommode raccourci raccourcir race
rachat racheter racine racisme racler raconter rade radeau radiateur
radiation radical radieux radio radis radote rafale raffine rafle
rafraichir rage ragout raide raideur raie rail raillerie raisin
raison raisonnable raisonne rajeunir rajoute ralentir rale rallie
rallonge rallume ramage ramasse rame rameau ramener rameur ramifie
ramolli rampe ramper rancart rance rancoeur rancon rancune randonnee
rang rangee ranger ranime rapace rape rapide rapidite rapiece
rappel rappeler rapport rapporter rapproche rare rarete ras rasade
raser rasoir rassasie rassemble rassis rassure rat ratatouille rate
rateau rater ratifie ration rattache rattrape rauque ravage ravalement
rave ravi ravie ravin ravir ravissant ravitaille raye rayon rayonne
reacteur reaction reagir realisable realise realisme realite rebelle
rebond rebondir rebord rebrousse rebut recalcitant recense recent
recepisse reception recette recevoir recueil recueillir recul reculer
reculons recupere redaction redemarre redevable redevance redevenir
redige redit redouble redoutable redoute redresse reduire reduit
reel reelu refaire refection referent referme reflechi reflechir
reflet reflexe reflexion reforme refoule refrain refrigerateur
refuge refugie refus refuser regagne regal regale regard regarder
regate regie regime region registre regle reglement regler regne
regner regret regretter regulier rein reine reitere rejet rejeter
rejoindre rejouir relache relais relance relater relatif relation
relayer releve relever relief relier religieux religion relique
relire reluisant remarie remarquable remarque remblai rembourse
remede remercier remettre remonte remords remorque rempart remplace
remplir remporte remue remuneration remunere renard rencherit
rencontre rendement rendez-vous rendormir rendre rene renegat renferme
renfle renforce renfort rengaine renie renifle renne renom renommee
renonce renouveau renouvelle renseignement renseigne rente rentree
rentrer renverse renvoie repaire repaitre repandre reparable reparation
repare repart repartir repas repasse repere repertoire repeter
repete repit replace replie replique repond repondre reponse reportage
repos reposer repousse reprend reprendre represaille represente
reprime reprise reproche reproduction reproduire reptile republique
repugnance repugne reputation repute requiem requin requis requete
reseau reserve reservoir reside residence resident residu resigne
resine resistance resistant resiste resolu resolution resoudre
respect respectable respecte respectueux respiration respire
resplendit responsable ressemblance ressemble ressemelle ressenti
ressentir resserre ressort ressortir ressource ressuscita restaure
reste rester restitue resultat resulte resume retabli retablir
retard retarder retenir retentir retenue reticence retire retomber
retour retourner retrace retraite retranche retrecit retribue
retrograde retrouve reunion reunir reussir reussite revanche reve
reveil reveiller reveler revenir revenu rever reverence revers
revetement revetir revise revision revivre revoir revolte revolution
revolver revue rez-de-chaussee rhabiller rhinoceros rhubarbe rhume
riant ribambelle ricaner riche richesse ricochet ride rideau ridicule
rien rigide rigole rigoureux rigueur rime rincer riposte rire
risque risquer rivage rival rive riviere rixe riz robe robinet
robot robuste roc rocaille roche rocher rodeur roder rognon roi
role romain roman romance romancier romantique rompre rond ronde
rondeur rondin ronfle ronge rongeur rose roseau rosee rosier
rossignol roti rotir rotule rouage roue rouge rougeole rougeur
rougir rouille rouleau roulement rouler roulette roulis route
routine roux royal royaume ruban rubis ruche rude rudesse rudimentaire
rue ruelle ruer rugir rugueux ruine ruiner ruisseau rumeur ruminant
rupture rural ruse ruser rustique rythme
sabbat sable sabot sabre sac saccade sachet sacoche sacre sacrifice
sacrifie sadique safran sagacite sage sagesse saigner saillie sain
saint sainte saintete saisir saison salade salaire sale salete
saliere salir salive salle salon salopette salubre saluer salut
salutation salve samedi sanctuaire sandale sang sanglant sangle
sanglier sanglot sanguin sanitaire sans sante saphir sapin sarcasme
sarcelle sardine satin satire satisfaction satisfait sauce saucisse
saucisson sauf sauge saule saumon saupoudre saut sauter sauterelle
sauvage sauvegarde sauve sauver sauveur savant savate saveur
savoir savon savourer scandale scarabee sceau scelerat scene
sceptique schisme science scientifique scie scier scintille scission
scolaire score scorpion scribe scrupule scrute sculpter sculpteur
sculpture se seance seau sec sechage secher secheresse second
seconde secourir secours secousse secret secretaire secteur section
seculaire securite sedentaire sediment seduction seduire segment
seigneur sein seisme seizieme seize sejour sel selection selle
selon semelle semence semer semestre semi semoule senat sens
sensation sense sensible sensuel sentence sentier sentiment sentir
seoir separer septembre septieme sepulcre sequence sereine serenite
serf sergent serie serieux serin seringue serment sermon serpent
serre serrer serrure servante service serviette servir serviteur
seuil seul seulement seve severe severite sevrer sexe sexuel
short si siecle siege sien sieste siffle sifflet signal signature
signe signer significatif signifie silence silencieux silex silhouette
sillage sillon similaire simple simplicite simplifie simulacre
simule simultane sincere sincerite singe singulier sinistre sinon
sinueux siren site situation situe six sixieme ski sobre societe
soeur soi soie soif soigne soigneux soin soir soiree soit soixante
sol solaire soldat solde soleil solennel solfege solidaire solidarite
solide solitude sollicite solo solution sombre somme sommeil sommet
somptueux son sondage sonde songe songer sonner sonnette sonore
sorcier sorciere sordide sort sortable sorte sortie sortir sot
sottise sou souci soucieux soudain soude souder souffle souffler
souffrance souffrir souhait souhaiter souille soulage souleve soulier
souligne soumettre soumis soupape soupcon soupconne soupe souper
soupir soupirer souple souplesse source sourcil sourd sourdine
sourire souris sous soustrait soutane soute soutenir soutien souterrain
souvenir souvent souverain soja spacieux spatule special specialiste
specialite spectacle spectateur spectre specule sperme sphere
spirale spirituel splendide sponsor spontane sport sportif squelette
stabilite stable stade stage stagnation stagnant stalle station
stationne statue stature statut sterile sterilise stigmate stimule
stock stocke stop store strident strie structure stupefait stupeur
suave subit subitement sublime submerge subordonne subsiste substance
substitue subtil subvention succede succes successeur successif
succombe succulent sucer sucre sucrerie sud suer sueur suffire
suffisant suffoque suggere suggestion suicide suie suif suivre
sujet sulfate sulfure sultan superbe supercherie superficie superficiel
superflu superieur supermarche superstition supper supplie support
supporte suppose supprime supreme sur surabondance surete surface
surgir surlendemain surmonte surnom surpasser surplus surprendre
surprise sursaut sursauter sursis surtout surveillance surveille
survient survivre suspect suspend suspendre suspens suspicion svelte
syllabe symbole symetrie sympathie sympathique symphonie symptome
synagogue syndicat synonyme synthese systeme
tabac tablier tabou tabouret tache tacher tact tactique taille
tailler tailleur taire talent talisman talon talus tambour tamis
tampon tandis tangente tangible taniere tant tante tantot taon
tapage tape taper tapis tapisserie taquin taquine tard tarder
tarif tarir tarte tartine tas tasse tasser tater tatonne tatouage
taudis taupe taureau taux taverne taxe taxi te teint teinte
teinture tel telegramme telephone telescope television temerite
temoignage temoin tempe temperament temperature tempete temple
temporaire temps tenace tenaille tenant tendance tendre tendresse
tenebres teneur tenir tennis tension tentacule tentation tente
tenter tenue terme terminal termine termite ternir terrain terrasse
terrestre terreur terrible terrien terrier terrifie territoire terroir
tertre tes testament tete tetine tetu texte textile texture
the theatre theme theorie therapeutique thermal thermometre these
thon thym tiare tibia tic tiede tien tierce tiers tige tigre
tilleul timbre timide timidite tintamarre tinte tir tirage tirer
tiroir tisane tison tisser tissu titre titube toast toi toile
toilette toison toit toiture tole tolerance tolere tomate tombe
tombeau tomber tome ton tondeuse tondre tonneau tonner tonnerre
toque torche tordre tornade torpille torrent torse tort tortue
torture tot total touche toucher touffe touffu toujours toupie
tour tourbe tourbillon tourelle tourisme touriste tourment tourne
tournesol tournoi tourtereau tous tousser tout toutefois toux
trac trace tracer tracteur tradition trafic tragique trahir trahison
train traineau trainer trait traite traitement traiter traitre
trajet trame tramway tranche tranquille transaction transat transcrit
transfere transforme transfuse transgresse transige transit transition
translucide transmet transparent transpire transplante transporte
transpose transversal trapeze traque travail travailler travailleur
travers traverse travesti trebuche trefle treille treize trembler
tremplin trempe trente trepas trepied tres tresor tresse tri
triangle tribu tribunal tribut triche tricot trident trie trier
trimestre tringle trinite trinome triomphe tripe triple tripote
triste tristesse trivial troc troene trois troisieme trombe trombone
trompe tromper trompette tronc trone troncon trop trophee tropical
tropique troquer trot trotter trottoir trou trouble troubler
trouer troupe troupeau trousse trouver truand truc truffe truite
tu tube tuer tuile tulipe tumeur tumulte tunnel turban turbine
turbulent turc tutelle tuteur tutoyer tuyau tympan type typhus
typique tyran
ulcere ulterieur ultime ultra un unanime uni uniforme
unifie union unique unir unite univers universel universite urbain
urgence urgent urine urne usage usager user usine ustensile usuel
usure usurpe utile utilise utilite utopie
vacance vacant vacarme vaccin vache vacille vagabond vague vain
vaincre vaincu vainqueur vaisseau vaisselle valable valet valeur
valide valise vallee vallon valoir valse value valve vampire
vanille vanite vanne vantard vante vapeur variable variante variation
varice varie variete variole vase vaste vautour veau vecu
vegetal vegetation vehemente vehicule veille veiller veine velours
velu vendange vendeur vendre vendredi veneneux veneration venere
vengeance venger venimeux venin venir vent vente ventilateur ventre
ver veracite verbal verbe verdatre verdict verdure vereux verge
verger veridique verifie veritable verite vermeil vermin vernis
verre verrou verrue vers versant verse verser version verso
vert verte vertical vertige vertu verve vesicule vessie veste
vestiaire vestige vetement veteran veterinaire vetir vetu veuf
veuve vexation vexe viable viaduc viande vibrant vibration vibre
vicaire vice vicieux victime victoire victorieux vide vider vie
vieillard vieillesse vieillir vierge vieux vif vigilance vigilant
vigne vignoble vigueur vil vilain villa village ville vin vinaigre
vingt vingtaine viol violation violence violent violet violette
violon vipere virage vire virement virer virgule viril virtuel
virulent virus vis visage vis-a-vis viscere visee viser visible
visiere vision visite visiter visiteur visqueux visser vital
vitamine vite vitesse vitrail vitre vitrine vivace vivant vivier
vivre vocabulaire vocal vocation voeu vogue voici voie voila
voile voiler voilier voir voisin voisinage voiture voix vol
volaille volant volatil volcan volee voler volet voleur voliere
volonte volontiers voltige volume volupte vomir vorace vote voter
votre vouer vouloir vous voute voyage voyager voyageur voyant
voyelle voyou vrai vraiment vraisemblable vrille vu vue vulgaire
wagon
xeres
yacht yaourt yeux yoga
zebre zele zenith zero zeste zigzag zinc zizanie zodiac
zone zoologie zouave
`;

const allNormalizedWords = RAW_FRENCH_WORDS
  .split(/\s+/)
  .map(w => w.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());

const frenchWords5 = new Set([
  ...DICTIONARY_5.map(d => d.word),
  ...allNormalizedWords.filter(w => /^[A-Z]{5}$/.test(w))
]);

const frenchWords7 = new Set([
  ...DICTIONARY_7.map(d => d.word),
  ...allNormalizedWords.filter(w => /^[A-Z]{7}$/.test(w))
]);

function renderWordle() {
  const wordLen = state.wordleLength === 7 ? 7 : 5;
  const dict = wordLen === 7 ? DICTIONARY_7 : DICTIONARY_5;
  const validSet = wordLen === 7 ? frenchWords7 : frenchWords5;

  const entry = dict[(seed + (wordLen === 7 ? 31 : 0)) % dict.length];
  state.word = entry.word;
  state.definition = entry.def;
  state.wordLen = wordLen;
  state.validSet = validSet;
  state.guesses = [];
  state.currentGuess = '';
  state.gameOver = false;
  state.keyStates = {};

  const wrap = document.createElement('div');
  wrap.className = 'wordle-wrap';

  const lenBar = document.createElement('div');
  lenBar.className = 'diff-bar';
  [5, 7].forEach(len => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn' + (wordLen === len ? ' active' : '');
    btn.textContent = `${len} lettres`;
    btn.addEventListener('click', () => {
      if (state.wordleLength !== len) {
        state.wordleLength = len;
        render();
      }
    });
    lenBar.appendChild(btn);
  });

  const board = document.createElement('div');
  board.className = 'wordle-board';
  board.style.gridTemplateColumns = `repeat(${wordLen}, minmax(36px, 46px))`;

  for (let i = 0; i < 6 * wordLen; i++) {
    const tile = document.createElement('div');
    tile.className = 'wordle-tile';
    if (wordLen === 7) tile.classList.add('len-7');
    board.appendChild(tile);
  }

  const defBox = document.createElement('div');
  defBox.className = 'wordle-def-box hidden';
  defBox.id = 'wordle-def-box';

  const keyboard = document.createElement('div');
  keyboard.className = 'wordle-keyboard';
  const rows = [
    ['A','Z','E','R','T','Y','U','I','O','P'],
    ['Q','S','D','F','G','H','J','K','L','M'],
    ['ENTRÉE','W','X','C','V','B','N','⌫']
  ];

  rows.forEach(rowKeys => {
    const rowEl = document.createElement('div');
    rowEl.className = 'wordle-kb-row';
    rowKeys.forEach(k => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wordle-key' + (k.length > 1 ? ' wide' : '');
      btn.textContent = k;
      btn.dataset.key = k;
      btn.addEventListener('click', () => handleWordleKey(k));
      rowEl.appendChild(btn);
    });
    keyboard.appendChild(rowEl);
  });

  wrap.append(lenBar, board, defBox, keyboard);
  content.appendChild(wrap);
  state.board = board;
  state.keyboard = keyboard;

  state.keyHandler = (e) => {
    if (active !== 'wordle' || state.gameOver) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') { e.preventDefault(); handleWordleKey('ENTRÉE'); }
    else if (e.key === 'Backspace') { e.preventDefault(); handleWordleKey('⌫'); }
    else if (/^[a-zA-ZÀ-ÿ]$/.test(e.key)) {
      const letter = e.key.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      handleWordleKey(letter);
    }
  };
  document.addEventListener('keydown', state.keyHandler);
  setFeedback(`Mot de ${wordLen} lettres à trouver en 6 essais !`);
}

function handleWordleKey(key) {
  if (state.gameOver) return;
  const len = state.wordLen || 5;
  if (key === '⌫') {
    if (state.currentGuess.length > 0) {
      state.currentGuess = state.currentGuess.slice(0, -1);
      updateCurrentWordleRow();
    }
    return;
  }
  if (key === 'ENTRÉE') {
    submitWordleGuess();
    return;
  }
  if (state.currentGuess.length < len && /^[A-Z]$/.test(key)) {
    state.currentGuess += key;
    updateCurrentWordleRow();
  }
}

function updateCurrentWordleRow() {
  const len = state.wordLen || 5;
  const row = state.guesses.length;
  for (let i = 0; i < len; i++) {
    const tile = state.board.children[row * len + i];
    tile.textContent = state.currentGuess[i] || '';
    tile.classList.toggle('filled', Boolean(state.currentGuess[i]));
  }
}

function submitWordleGuess() {
  const len = state.wordLen || 5;
  const word = state.currentGuess;
  if (word.length !== len) {
    setFeedback(`Le mot doit comporter ${len} lettres.`);
    return;
  }
  if (!state.validSet.has(word)) {
    setFeedback(`« ${word} » n'est pas dans le dictionnaire du jeu.`);
    return;
  }

  const row = state.guesses.length;
  state.guesses.push(word);
  state.currentGuess = '';

  const answer = state.word.split('');
  const result = Array(len).fill('absent');

  for (let i = 0; i < len; i++) {
    if (word[i] === answer[i]) { result[i] = 'correct'; answer[i] = null; }
  }
  for (let i = 0; i < len; i++) {
    if (result[i] !== 'correct') {
      const k = answer.indexOf(word[i]);
      if (k !== -1) { result[i] = 'present'; answer[k] = null; }
    }
  }

  for (let i = 0; i < len; i++) {
    const tile = state.board.children[row * len + i];
    tile.textContent = word[i];
    tile.classList.add(result[i]);

    const letter = word[i];
    const prev = state.keyStates[letter];
    if (result[i] === 'correct' || (result[i] === 'present' && prev !== 'correct') || (!prev && result[i] === 'absent')) {
      state.keyStates[letter] = result[i];
      const keyBtn = state.keyboard.querySelector(`[data-key="${letter}"]`);
      if (keyBtn) {
        keyBtn.classList.remove('correct', 'present', 'absent');
        keyBtn.classList.add(result[i]);
      }
    }
  }

  const defBox = document.getElementById('wordle-def-box');
  if (word === state.word) {
    state.gameOver = true;
    setFeedback('Bravo ! Mot trouvé, champion·ne de la Bob House 🏆');
    defBox.innerHTML = `<strong>📖 ${state.word}</strong> : ${state.definition}`;
    defBox.classList.remove('hidden');
  } else if (state.guesses.length === 6) {
    state.gameOver = true;
    setFeedback(`Dommage ! Le mot était ${state.word}.`);
    defBox.innerHTML = `<strong>📖 ${state.word}</strong> : ${state.definition}`;
    defBox.classList.remove('hidden');
  } else {
    setFeedback(`${6 - state.guesses.length} essai(s) restant(s).`);
  }
}

/* =========================================================
   6. PUISSANCE 4 (2 JOUEURS OU ORDI : MOYEN & EXPERT)
   ========================================================= */
const P4_ROWS = 6;
const P4_COLS = 7;

function createEmptyP4Board() {
  return Array.from({ length: P4_ROWS }, () => Array(P4_COLS).fill(0)); // 0 vide, 1 joueur 1 (rouge), 2 joueur 2 / IA (jaune)
}

function getP4AvailableRow(board, col) {
  if (col < 0 || col >= P4_COLS) return -1;
  for (let r = P4_ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function checkP4Winner(board) {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (let r = 0; r < P4_ROWS; r++) {
    for (let c = 0; c < P4_COLS; c++) {
      const player = board[r][c];
      if (!player) continue;
      for (const [dr, dc] of dirs) {
        const line = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr >= 0 && nr < P4_ROWS && nc >= 0 && nc < P4_COLS && board[nr][nc] === player) {
            line.push([nr, nc]);
          } else {
            break;
          }
        }
        if (line.length === 4) return { winner: player, cells: line };
      }
    }
  }
  const full = board.every(row => row.every(cell => cell !== 0));
  return full ? { winner: 0, cells: [] } : null;
}

function scoreP4Window(windowArr, aiPlayer = 2, humanPlayer = 1) {
  let score = 0;
  const aiCount = windowArr.filter(v => v === aiPlayer).length;
  const humCount = windowArr.filter(v => v === humanPlayer).length;
  const emptyCount = windowArr.filter(v => v === 0).length;

  if (aiCount === 4) score += 10000;
  else if (aiCount === 3 && emptyCount === 1) score += 120;
  else if (aiCount === 2 && emptyCount === 2) score += 18;

  if (humCount === 3 && emptyCount === 1) score -= 140;
  else if (humCount === 2 && emptyCount === 2) score -= 14;

  return score;
}

function evaluateP4Position(board, aiPlayer = 2, humanPlayer = 1) {
  let score = 0;
  const centerCol = Math.floor(P4_COLS / 2);
  let centerCount = 0;
  for (let r = 0; r < P4_ROWS; r++) {
    if (board[r][centerCol] === aiPlayer) centerCount++;
  }
  score += centerCount * 12;

  // Horizontal
  for (let r = 0; r < P4_ROWS; r++) {
    for (let c = 0; c <= P4_COLS - 4; c++) {
      score += scoreP4Window([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], aiPlayer, humanPlayer);
    }
  }
  // Vertical
  for (let c = 0; c < P4_COLS; c++) {
    for (let r = 0; r <= P4_ROWS - 4; r++) {
      score += scoreP4Window([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], aiPlayer, humanPlayer);
    }
  }
  // Diagonale descendante
  for (let r = 0; r <= P4_ROWS - 4; r++) {
    for (let c = 0; c <= P4_COLS - 4; c++) {
      score += scoreP4Window([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], aiPlayer, humanPlayer);
    }
  }
  // Diagonale montante
  for (let r = 3; r < P4_ROWS; r++) {
    for (let c = 0; c <= P4_COLS - 4; c++) {
      score += scoreP4Window([board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]], aiPlayer, humanPlayer);
    }
  }
  return score;
}

function getOrderedP4Cols(board) {
  const order = [3, 2, 4, 1, 5, 0, 6];
  return order.filter(c => getP4AvailableRow(board, c) !== -1);
}

function chooseP4AIMove(board, difficulty) {
  const validCols = getOrderedP4Cols(board);
  if (validCols.length === 0) return -1;

  // 1. Victoire immédiate ou blocage immédiat systématique
  for (const col of validCols) {
    const r = getP4AvailableRow(board, col);
    board[r][col] = 2;
    const win = checkP4Winner(board);
    board[r][col] = 0;
    if (win && win.winner === 2) return col;
  }

  for (const col of validCols) {
    const r = getP4AvailableRow(board, col);
    board[r][col] = 1;
    const win = checkP4Winner(board);
    board[r][col] = 0;
    if (win && win.winner === 1) return col;
  }

  // Niveau MOYEN : évaluation 1 coup + légère part d'aléatoire pour rester humain
  if (difficulty === 'moyen') {
    let bestScore = -Infinity;
    let candidates = [];
    for (const col of validCols) {
      const r = getP4AvailableRow(board, col);
      board[r][col] = 2;
      let sc = evaluateP4Position(board, 2, 1) + (Math.random() - 0.5) * 28;
      // Pénaliser si le coup offre une victoire directe à l'adversaire au tour suivant
      const oppCols = getOrderedP4Cols(board);
      for (const oc of oppCols) {
        const orow = getP4AvailableRow(board, oc);
        board[orow][oc] = 1;
        const ow = checkP4Winner(board);
        board[orow][oc] = 0;
        if (ow && ow.winner === 1) sc -= 500;
      }
      board[r][col] = 0;
      if (sc > bestScore) {
        bestScore = sc;
        candidates = [col];
      } else if (Math.abs(sc - bestScore) < 4) {
        candidates.push(col);
      }
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Niveau EXPERT : Minimax avec élagage alpha-bêta (profondeur 6)
  function minimax(b, depth, alpha, beta, maximizing) {
    const res = checkP4Winner(b);
    if (res) {
      if (res.winner === 2) return 100000 + depth * 500;
      if (res.winner === 1) return -100000 - depth * 500;
      return 0;
    }
    if (depth === 0) {
      return evaluateP4Position(b, 2, 1);
    }

    const cols = getOrderedP4Cols(b);
    if (maximizing) {
      let maxEval = -Infinity;
      for (const col of cols) {
        const r = getP4AvailableRow(b, col);
        b[r][col] = 2;
        const ev = minimax(b, depth - 1, alpha, beta, false);
        b[r][col] = 0;
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const col of cols) {
        const r = getP4AvailableRow(b, col);
        b[r][col] = 1;
        const ev = minimax(b, depth - 1, alpha, beta, true);
        b[r][col] = 0;
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  let bestScore = -Infinity;
  let bestCol = validCols[0];
  for (const col of validCols) {
    const r = getP4AvailableRow(board, col);
    board[r][col] = 2;
    const score = minimax(board, 6, -Infinity, Infinity, false);
    board[r][col] = 0;
    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }
  return bestCol;
}

function renderPuissance4() {
  state.p4Board = createEmptyP4Board();
  state.p4Turn = 1;
  state.p4Over = false;
  state.p4WinCells = [];

  const wrap = document.createElement('div');
  wrap.className = 'p4-wrap';

  const controls = document.createElement('div');
  controls.className = 'p4-controls';

  const modeBar = document.createElement('div');
  modeBar.className = 'diff-bar';

  const aiBtn = document.createElement('button');
  aiBtn.type = 'button';
  aiBtn.className = 'diff-btn' + (state.p4Mode === 'ai' ? ' active' : '');
  aiBtn.textContent = '🤖 Contre l’ordi';
  aiBtn.addEventListener('click', () => {
    state.p4Mode = 'ai';
    render();
  });

  const pvpBtn = document.createElement('button');
  pvpBtn.type = 'button';
  pvpBtn.className = 'diff-btn' + (state.p4Mode === 'pvp' ? ' active' : '');
  pvpBtn.textContent = '👥 À 2 joueurs';
  pvpBtn.addEventListener('click', () => {
    state.p4Mode = 'pvp';
    render();
  });

  modeBar.append(aiBtn, pvpBtn);
  controls.appendChild(modeBar);

  if (state.p4Mode === 'ai') {
    const diffBar = document.createElement('div');
    diffBar.className = 'diff-bar';
    [
      { id: 'moyen', label: '🟠 Ordi Moyen' },
      { id: 'expert', label: '🔴 Ordi Expert' }
    ].forEach(lvl => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diff-btn' + (state.p4Diff === lvl.id ? ' active' : '');
      btn.textContent = lvl.label;
      btn.addEventListener('click', () => {
        if (state.p4Diff !== lvl.id) {
          state.p4Diff = lvl.id;
          render();
        }
      });
      diffBar.appendChild(btn);
    });
    controls.appendChild(diffBar);
  }

  const colButtons = document.createElement('div');
  colButtons.className = 'p4-col-buttons';
  for (let c = 0; c < P4_COLS; c++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'p4-drop-btn';
    btn.textContent = '↓';
    btn.setAttribute('aria-label', `Jouer colonne ${c + 1}`);
    btn.addEventListener('click', () => handleP4Move(c));
    colButtons.appendChild(btn);
  }

  const boardEl = document.createElement('div');
  boardEl.className = 'p4-board';

  for (let r = 0; r < P4_ROWS; r++) {
    for (let c = 0; c < P4_COLS; c++) {
      const slot = document.createElement('div');
      slot.className = 'p4-slot';
      slot.dataset.r = r;
      slot.dataset.c = c;
      slot.addEventListener('click', () => handleP4Move(c));
      const disc = document.createElement('div');
      disc.className = 'p4-disc';
      slot.appendChild(disc);
      boardEl.appendChild(slot);
    }
  }

  wrap.append(controls, colButtons, boardEl);
  content.appendChild(wrap);
  state.p4BoardEl = boardEl;
  updateP4View();

  if (state.p4Mode === 'ai') {
    setFeedback(`À toi de jouer (Jetons 🔴) contre l’ordi (${state.p4Diff === 'expert' ? 'Expert' : 'Moyen'}) !`);
  } else {
    setFeedback('Joueur 1 (🔴) commence !');
  }
}

function updateP4View() {
  if (!state.p4BoardEl) return;
  const winSet = new Set((state.p4WinCells || []).map(([r, c]) => `${r},${c}`));
  state.p4BoardEl.querySelectorAll('.p4-slot').forEach(slot => {
    const r = Number(slot.dataset.r);
    const c = Number(slot.dataset.c);
    const val = state.p4Board[r][c];
    const disc = slot.querySelector('.p4-disc');
    disc.className = 'p4-disc';
    if (val === 1) disc.classList.add('p1');
    if (val === 2) disc.classList.add('p2');
    if (winSet.has(`${r},${c}`)) disc.classList.add('win');
  });
}

function handleP4Move(col) {
  if (state.p4Over) return;
  if (state.p4Mode === 'ai' && state.p4Turn === 2) return;

  const row = getP4AvailableRow(state.p4Board, col);
  if (row === -1) {
    setFeedback('Cette colonne est pleine, choisis-en une autre !');
    return;
  }

  state.p4Board[row][col] = state.p4Turn;
  updateP4View();

  const outcome = checkP4Winner(state.p4Board);
  if (outcome) {
    state.p4Over = true;
    state.p4WinCells = outcome.cells;
    updateP4View();
    if (outcome.winner === 0) {
      setFeedback('Match nul ! Grille pleine 🤝');
    } else if (state.p4Mode === 'ai') {
      setFeedback(outcome.winner === 1 ? 'Bravo ! Tu as battu l’ordi 🏆' : 'L’ordi a aligné 4 jetons ! Réessaie 🤖');
    } else {
      setFeedback(`Victoire du Joueur ${outcome.winner} (${outcome.winner === 1 ? '🔴' : '🟡'}) 🏆`);
    }
    return;
  }

  if (state.p4Mode === 'ai') {
    state.p4Turn = 2;
    setFeedback('L’ordi réfléchit...');
    state.p4AiTimeout = setTimeout(() => {
      if (active !== 'puissance4' || state.p4Over) return;
      const aiCol = chooseP4AIMove(state.p4Board, state.p4Diff || 'moyen');
      const aiRow = getP4AvailableRow(state.p4Board, aiCol);
      if (aiRow !== -1) {
        state.p4Board[aiRow][aiCol] = 2;
        updateP4View();
        const aiOutcome = checkP4Winner(state.p4Board);
        if (aiOutcome) {
          state.p4Over = true;
          state.p4WinCells = aiOutcome.cells;
          updateP4View();
          if (aiOutcome.winner === 0) setFeedback('Match nul ! Grille pleine 🤝');
          else setFeedback('L’ordi a aligné 4 jetons ! Réessaie 🤖');
          return;
        }
      }
      state.p4Turn = 1;
      setFeedback('À toi de jouer (🔴) !');
    }, 360);
  } else {
    state.p4Turn = state.p4Turn === 1 ? 2 : 1;
    setFeedback(`Au tour du Joueur ${state.p4Turn} (${state.p4Turn === 1 ? '🔴' : '🟡'}) !`);
  }
}
/* =========================================================
   7. TIME'S UP DE LA COLOC (2 ÉQUIPES + 3 MANCHES + 30/50/70/100 MOTS)
   ========================================================= */
const TIMES_UP_WORDS = [
  // Personnages, figures & pop culture (1 mot)
  'ASTÉRIX', 'OBÉLIX', 'PIKACHU', 'BATMAN', 'SPIDERMAN', 'ZORRO', 'TARZAN', 'DRACULA',
  'PINOCCHIO', 'CENDRILLON', 'SHREK', 'GANDALF', 'VOLDEMORT', 'YODA', 'MARIO', 'CLÉOPÂTRE',
  'NAPOLÉON', 'MOZART', 'EINSTEIN', 'PICASSO', 'BEYONCÉ', 'ZIDANE', 'MBAPPÉ', 'SHAKIRA',

  // Animaux
  'CAMÉLÉON', 'PIEUVRE', 'FLAMANT', 'PINGOUIN', 'KANGOUROU', 'CROCODILE', 'HÉRISSON', 'HIBOU',
  'CHAMEAU', 'DAUPHIN', 'REQUIN', 'MÉDUSE', 'HOMARD', 'GOÉLAND', 'PANDA', 'KOALA',
  'AUTRUCHE', 'SCORPION', 'MOUTON', 'ÉCUREUIL', 'CHAUVE-SOURIS', 'HIPPOPOTAME', 'MOUSTIQUE', 'ESCARGOT',

  // Objets du quotidien & insolites
  'PARAPLUIE', 'BOUSSOLE', 'ASPIRATEUR', 'GRILLE-PAIN', 'CASSEROLE', 'TIRE-BOUCHON', 'HAMAC', 'JUMELLE',
  'TÉLESCOPE', 'MENOTTES', 'PERCEUSE', 'TONDEUSE', 'BROUETTE', 'EXTINCTEUR', 'SABLIER', 'MÉTRONOME',
  'STÉTHOSCOPE', 'MICROPHONE', 'GUITARE', 'ACCORDÉON', 'TROMPETTE', 'BATTERIE', 'CHANDELLE',
  'BOUGIE', 'BRIQUET', 'ALLUMETTE', 'CISEAUX', 'AGRAFEUSE', 'TROMBONE', 'ÉPONGE', 'PASSOIRE',

  // Métiers & personnages types
  'POMPIER', 'ASTRONAUTE', 'CHIRURGIEN', 'DENTISTE', 'BOULANGER', 'MAGICIAN', 'PIRATE', 'COWBOY',
  'NINJA', 'SAMOURAÏ', 'CHEVALIER', 'VAMPIRE', 'FANTÔME', 'SORCIÈRE', 'CLOWN', 'FUNAMBULE',
  'DETECTIVE', 'ARBITRE', 'PLOMBIER', 'ARCHITECTE', 'JARDINIER', 'PHOTOGRAPHE', 'CAPITAINE', 'MAÎTRE-NAGEUR',

  // Nourriture & boissons
  'CROISSANT', 'RACLETTE', 'FONDUE', 'CAMEMBERT', 'SPAGHETTI', 'ARTICHAUT', 'ANANAS', 'PASTÈQUE',
  'PIMENT', 'CORNICHON', 'CHANTILLY', 'GUACAMOLE', 'SUSHI', 'BRETZEL', 'CHAMPAGNE', 'EXPRESSO',

  // Sports, loisirs & actions
  'MARATHON', 'ESCRIME', 'SURF', 'BOWLING', 'PÉTANQUE', 'KARAOKE', 'SIESTE', 'HOQUET',
  'CAUCHEMAR', 'SOMNAMBULE', 'VERTIGE', 'FRISSON', 'CHATOUILLE', 'ÉTERNUEMENT', 'BAILLEMENT', 'GRIMACE',

  // Lieux & nature
  'VOLCAN', 'AVALANCHE', 'ICEBERG', 'CACTUS', 'IGLOO', 'PYRAMIDE', 'LABYRINTHE', 'PHARE',
  'TOURBILLON', 'ARC-EN-CIEL', 'ÉCLIPSE', 'TSUNAMI', 'OASIS', 'GEYSER', 'CAVERNE', 'FALAISE'
];

const UNIQUE_TIMES_UP_WORDS = [...new Set(TIMES_UP_WORDS)];

const TIMES_UP_ROUNDS = [
  {
    num: 1,
    title: 'Manche 1 — Description libre',
    rule: 'Parle librement pour faire deviner le mot (sans le dire ni utiliser sa racine). Tu peux passer !',
    canPass: true
  },
  {
    num: 2,
    title: 'Manche 2 — Un seul mot',
    rule: 'Tu n’as le droit de prononcer qu’UN SEUL MOT pour faire deviner. Tu peux passer si besoin !',
    canPass: true
  },
  {
    num: 3,
    title: 'Manche 3 — Mime',
    rule: 'Interdiction de parler ou de faire des bruits ! Mime uniquement. Tu peux passer si besoin !',
    canPass: true
  }
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderTimesUp() {
  const duration = state.tuDuration || 45;
  const deckSize = state.tuDeckSize || 30;
  const gameWords = shuffleArray(UNIQUE_TIMES_UP_WORDS).slice(0, deckSize);

  state.tu = {
    gameWords,
    remaining: shuffleArray(gameWords),
    roundIndex: 0,           // 0, 1, 2
    currentTeam: 0,          // 0 = Équipe 1, 1 = Équipe 2
    teamScores: [0, 0],      // Score total de l'Équipe 1 et de l'Équipe 2
    timeLeft: duration,
    running: false,
    gameFinished: false
  };

  const wrap = document.createElement('div');
  wrap.className = 'tu-wrap';

  const topBar = document.createElement('div');
  topBar.className = 'tu-top-bar';
  topBar.style.flexWrap = 'wrap';
  topBar.style.gap = '10px';

  // Durée du chrono
  const durGroup = document.createElement('div');
  durGroup.className = 'diff-bar';
  [30, 45, 60].forEach(sec => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn' + (duration === sec ? ' active' : '');
    btn.textContent = `⏱️ ${sec}s`;
    btn.addEventListener('click', () => {
      if (state.tuDuration !== sec) {
        state.tuDuration = sec;
        render();
      }
    });
    durGroup.appendChild(btn);
  });

  // Nombre de mots (30 / 50 / 70 / 100)
  const countGroup = document.createElement('div');
  countGroup.className = 'diff-bar';
  [30, 50, 70, 100].forEach(cnt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn' + (deckSize === cnt ? ' active' : '');
    btn.textContent = `🃏 ${cnt} mots`;
    btn.addEventListener('click', () => {
      if (state.tuDeckSize !== cnt) {
        state.tuDeckSize = cnt;
        render();
      }
    });
    countGroup.appendChild(btn);
  });

  // Indicateurs : Manche, Équipe active, Temps, Mots restants, Scores des 2 équipes
  const statsEl = document.createElement('div');
  statsEl.className = 'tu-stats';
  statsEl.innerHTML = `
    <span class="tu-pill">🎯 <strong id="tu-round-badge">Manche 1/3</strong></span>
    <span class="tu-pill">👥 Tour : <strong id="tu-team-turn">Équipe 1</strong></span>
    <span class="tu-pill">⏱️ <strong id="tu-time">${duration}s</strong></span>
    <span class="tu-pill">🃏 Restants : <strong id="tu-left">${deckSize}/${deckSize}</strong></span>
    <span class="tu-pill">🔵 Éq. 1 : <strong id="tu-score-1">0</strong></span>
    <span class="tu-pill">🟡 Éq. 2 : <strong id="tu-score-2">0</strong></span>
  `;

  topBar.append(durGroup, countGroup, statsEl);

  const cardEl = document.createElement('div');
  cardEl.className = 'tu-card';
  cardEl.innerHTML = `
    <div class="tu-card-label" id="tu-round-title">${TIMES_UP_ROUNDS[0].title}</div>
    <div class="tu-word" id="tu-word">ÉQUIPE 1 — PRÊTE ?</div>
    <div class="tu-hint" id="tu-hint">${TIMES_UP_ROUNDS[0].rule}</div>
  `;

  const btnsEl = document.createElement('div');
  btnsEl.className = 'tu-btns';

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'button button-primary';
  startBtn.id = 'tu-start-btn';
  startBtn.textContent = '▶ Lancer (Équipe 1)';

  const foundBtn = document.createElement('button');
  foundBtn.type = 'button';
  foundBtn.className = 'tu-btn tu-found';
  foundBtn.id = 'tu-found-btn';
  foundBtn.textContent = '✅ Trouvé (+1)';
  foundBtn.disabled = true;

  const passBtn = document.createElement('button');
  passBtn.type = 'button';
  passBtn.className = 'tu-btn tu-pass';
  passBtn.id = 'tu-pass-btn';
  passBtn.textContent = '⏭ Passer';
  passBtn.disabled = true;

  btnsEl.append(startBtn, foundBtn, passBtn);
  wrap.append(topBar, cardEl, btnsEl);
  content.appendChild(wrap);

  function getTeamLabel(teamIdx) {
    return teamIdx === 0 ? 'Équipe 1 (🔵)' : 'Équipe 2 (🟡)';
  }

  function stopTimer() {
    if (state.tuTimer) {
      clearInterval(state.tuTimer);
      state.tuTimer = null;
    }
    state.tu.running = false;
  }

  function updateUI() {
    const tu = state.tu;
    const roundInfo = TIMES_UP_ROUNDS[tu.roundIndex] || TIMES_UP_ROUNDS[2];

    const roundBadge = document.getElementById('tu-round-badge');
    const teamTurnEl = document.getElementById('tu-team-turn');
    const roundTitleEl = document.getElementById('tu-round-title');
    const hintEl = document.getElementById('tu-hint');
    const wordEl = document.getElementById('tu-word');
    const score1El = document.getElementById('tu-score-1');
    const score2El = document.getElementById('tu-score-2');
    const leftEl = document.getElementById('tu-left');
    const timeEl = document.getElementById('tu-time');

    if (roundBadge) roundBadge.textContent = `Manche ${tu.roundIndex + 1}/3`;
    if (teamTurnEl) teamTurnEl.textContent = getTeamLabel(tu.currentTeam);
    if (roundTitleEl) roundTitleEl.textContent = tu.gameFinished ? 'PARTIE TERMINÉE 🏆' : roundInfo.title;
    if (score1El) score1El.textContent = String(tu.teamScores[0]);
    if (score2El) score2El.textContent = String(tu.teamScores[1]);
    if (leftEl) leftEl.textContent = `${tu.remaining.length}/${tu.gameWords.length}`;
    if (timeEl) timeEl.textContent = `${tu.timeLeft}s`;

    if (tu.gameFinished) {
      const [s1, s2] = tu.teamScores;
      const winnerText = s1 > s2
        ? 'VICTOIRE ÉQUIPE 1 (🔵) !'
        : s2 > s1
          ? 'VICTOIRE ÉQUIPE 2 (🟡) !'
          : 'ÉGALITÉ PARFAITE !';
      wordEl.textContent = winnerText;
      hintEl.textContent = `Score final — Équipe 1 : ${s1} pt(s) • Équipe 2 : ${s2} pt(s)`;
      startBtn.textContent = '🔄 Nouvelle partie';
      startBtn.disabled = false;
      foundBtn.disabled = true;
      passBtn.disabled = true;
      return;
    }

    hintEl.textContent = roundInfo.rule;

    if (tu.running) {
      wordEl.textContent = tu.remaining[0] || '';
      startBtn.disabled = true;
      foundBtn.disabled = false;
      passBtn.disabled = !roundInfo.canPass || tu.remaining.length <= 1;
      passBtn.style.opacity = roundInfo.canPass ? '1' : '0.45';
    } else {
      foundBtn.disabled = true;
      passBtn.disabled = true;
      startBtn.disabled = false;
      startBtn.textContent = `▶ Lancer (${getTeamLabel(tu.currentTeam)})`;
    }
  }

  function handleEndOfRoundDeck() {
    const tu = state.tu;
    stopTimer();

    // On passe la main à l'autre équipe pour la suite
    tu.currentTeam = tu.currentTeam === 0 ? 1 : 0;

    if (tu.roundIndex < 2) {
      tu.roundIndex++;
      tu.remaining = shuffleArray(tu.gameWords);
      tu.timeLeft = duration;
      const nextRound = TIMES_UP_ROUNDS[tu.roundIndex];
      document.getElementById('tu-word').textContent = `${getTeamLabel(tu.currentTeam)} — ${nextRound.title.toUpperCase()}`;
      setFeedback(`Plus de mots ! Fin de la manche. ${getTeamLabel(tu.currentTeam)} commence la ${nextRound.title}.`);
      updateUI();
    } else {
      tu.gameFinished = true;
      const [s1, s2] = tu.teamScores;
      const msg = s1 > s2
        ? `Victoire de l'Équipe 1 (${s1} à ${s2}) 🏆`
        : s2 > s1
          ? `Victoire de l'Équipe 2 (${s2} à ${s1}) 🏆`
          : `Égalité (${s1} partout) 🤝`;
      setFeedback(`Les 3 manches sont terminées ! ${msg}`);
      updateUI();
    }
  }

  function startTurn() {
    const tu = state.tu;
    if (tu.gameFinished) {
      render();
      return;
    }

    stopTimer();
    tu.running = true;
    tu.timeLeft = duration;
    updateUI();
    setFeedback(`C'est au tour de ${getTeamLabel(tu.currentTeam)} — ${TIMES_UP_ROUNDS[tu.roundIndex].title} !`);

    state.tuTimer = setInterval(() => {
      tu.timeLeft--;
      const timeEl = document.getElementById('tu-time');
      if (timeEl) timeEl.textContent = `${tu.timeLeft}s`;

      if (tu.timeLeft <= 0) {
        stopTimer();
        // Temps écoulé : on passe automatiquement à l'autre équipe
        tu.currentTeam = tu.currentTeam === 0 ? 1 : 0;
        tu.timeLeft = duration;
        document.getElementById('tu-word').textContent = `TEMPS ÉCOULÉ ! AU TOUR DE ${getTeamLabel(tu.currentTeam).toUpperCase()}`;
        setFeedback(`Temps écoulé ! C'est maintenant à ${getTeamLabel(tu.currentTeam)} (${tu.remaining.length} mot(s) restant(s)).`);
        updateUI();
      }
    }, 1000);
  }

  startBtn.addEventListener('click', startTurn);

  foundBtn.addEventListener('click', () => {
    const tu = state.tu;
    if (!tu.running || tu.remaining.length === 0) return;

    tu.remaining.shift();
    tu.teamScores[tu.currentTeam]++;

    if (tu.remaining.length === 0) {
      handleEndOfRoundDeck();
    } else {
      updateUI();
      setFeedback(`+1 pour ${getTeamLabel(tu.currentTeam)} ! Plus que ${tu.remaining.length} mot(s) (${tu.timeLeft}s).`);
    }
  });

  passBtn.addEventListener('click', () => {
    const tu = state.tu;
    const roundInfo = TIMES_UP_ROUNDS[tu.roundIndex];
    if (!tu.running || !roundInfo.canPass || tu.remaining.length <= 1) return;

    const skippedWord = tu.remaining.shift();
    tu.remaining.push(skippedWord);
    updateUI();
    setFeedback('Mot passé ! Il reviendra plus tard dans la manche.');
  });

  updateUI();
}
/* =========================================================
   UTILITAIRE NAVIGATION + VÉRIFICATION GLOBALE
   ========================================================= */
function handleGridArrows(e, inputs, r, c, size = 8) {
  const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (!dirs[e.key]) return;
  e.preventDefault();
  const [dr, dc] = dirs[e.key];
  let nr = r + dr, nc = c + dc;
  while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
    const target = inputs.find(el => +el.dataset.r === nr && +el.dataset.c === nc && !el.disabled);
    if (target) { target.focus(); break; }
    nr += dr; nc += dc;
  }
}

function verify() {
  if (active === 'yakazu') {
    const size = 9;
    const grid = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => {
        if (state.yakazuSol[r][c] === 0) return 0;
        const el = state.inputs.find(x => +x.dataset.r === r && +x.dataset.c === c);
        return Number(el.value) || null;
      })
    );
    if (grid.flat().includes(null)) {
      setFeedback('Remplis toutes les cases blanches avant de vérifier !');
      return;
    }
    const ok = isValidYakazuGrid(grid);
    setFeedback(ok
      ? `Yakazu 9 × 9 (${state.yakazuDiff}) résolu ! Vous êtes la fierté de Bikini Bottom 🏆`
      : 'Pas encore : chaque suite de N cases blanches doit contenir tous les chiffres de 1 à N sans doublon.'
    );
  }

  if (active === 'sudoku') {
    const grid = Array.from({ length: 9 }, (_, r) =>
      Array.from({ length: 9 }, (_, c) => {
        const el = state.inputs.find(x => +x.dataset.r === r && +x.dataset.c === c);
        return Number(el.value) || null;
      })
    );
    if (grid.flat().includes(null)) {
      setFeedback('Remplis toutes les cases du Sudoku avant de vérifier !');
      return;
    }
    let ok = true;
    const isSet1to9 = (arr) => new Set(arr).size === 9 && arr.every(v => v >= 1 && v <= 9);
    for (let i = 0; i < 9; i++) {
      if (!isSet1to9(grid[i])) ok = false;
      if (!isSet1to9(grid.map(row => row[i]))) ok = false;
    }
    for (let br = 0; br < 3; br++) {
      for (let bc = 0; bc < 3; bc++) {
        const box = [];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) box.push(grid[br * 3 + r][bc * 3 + c]);
        }
        if (!isSet1to9(box)) ok = false;
      }
    }
    setFeedback(ok
      ? `Sudoku 9 × 9 (${state.sudokuDiff}) validé ! Esprit limpide comme l’eau du lagon 🏆`
      : 'Pas encore : vérifie qu’il n’y a aucun doublon sur les lignes, colonnes ou carrés 3 × 3.'
    );
  }

  if (active === 'binary') {
    const vals = state.inputs.map(x => x.textContent.trim());
    if (vals.includes('')) {
      setFeedback('Complète toutes les cases avec 0 ou 1 avant de vérifier !');
      return;
    }
    const grid = Array.from({ length: 8 }, (_, r) => vals.slice(r * 8, r * 8 + 8));

    for (let r = 0; r < 8; r++) {
      const line = grid[r].join('');
      if (grid[r].filter(x => x === '0').length !== 4) {
        setFeedback(`Ligne ${r + 1} : il faut exactement quatre 0 et quatre 1.`);
        return;
      }
      if (/000|111/.test(line)) {
        setFeedback(`Ligne ${r + 1} : pas de triple (000 ou 111) autorisé.`);
        return;
      }
    }

    for (let c = 0; c < 8; c++) {
      const col = grid.map(row => row[c]);
      const line = col.join('');
      if (col.filter(x => x === '0').length !== 4) {
        setFeedback(`Colonne ${c + 1} : il faut exactement quatre 0 et quatre 1.`);
        return;
      }
      if (/000|111/.test(line)) {
        setFeedback(`Colonne ${c + 1} : pas de triple (000 ou 111) autorisé.`);
        return;
      }
    }

    for (let a = 0; a < 8; a++) {
      for (let b = a + 1; b < 8; b++) {
        if (grid[a].join('') === grid[b].join('')) {
          setFeedback(`Les lignes ${a + 1} et ${b + 1} sont identiques !`);
          return;
        }
        const ca = grid.map(row => row[a]).join('');
        const cb = grid.map(row => row[b]).join('');
        if (ca === cb) {
          setFeedback(`Les colonnes ${a + 1} et ${b + 1} sont identiques !`);
          return;
        }
      }
    }

    setFeedback('Grille binaire validée ! Cerveau de méduse, mais en mieux 🏆');
  }

  if (active === 'mots') {
    if (state.mfInputs.some(inp => !inp.value)) {
      setFeedback('Il reste encore des cases vides dans la grille !');
      return;
    }
    const allCorrect = state.mfInputs.every(inp => inp.value.toUpperCase() === inp.dataset.ans);
    setFeedback(allCorrect ? 'Bravo ! Mots fléchés 100 % réussis 🏆' : 'Il y a au moins une lettre incorrecte, relis bien les définitions !');
  }
}

document.querySelectorAll('.game-tab').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.game-tab').forEach(b => b.classList.toggle('active', b === btn));
  active = btn.dataset.game;
  render();
}));

if (check) check.addEventListener('click', verify);
if (reset) reset.addEventListener('click', render);
render();

/* =========================================================
   VISIONNEUSE PHOTO (LIGHTBOX) POUR COLOCS & SOUVENIRS
   ========================================================= */
window.cloudPhotoPaths = new Map();

(function initLightbox() {
  const lb = document.getElementById('lightbox');
  const lbImg = document.getElementById('lb-img');
  const lbCaption = document.getElementById('lb-caption');
  const lbClose = document.getElementById('lb-close');
  const lbPrev = document.getElementById('lb-prev');
  const lbNext = document.getElementById('lb-next');
  const lbDelete = document.getElementById('lb-delete');

  if (!lb || !lbImg) return;

  let currentAlbum = [];
  let currentIndex = 0;
  let currentTitle = '';
  let currentTriggerImg = null;

  function updateLightboxView() {
    const currentUrl = currentAlbum[currentIndex];
    lbImg.src = currentUrl;
    lbImg.alt = currentTitle;
    const counter = currentAlbum.length > 1 ? ` (${currentIndex + 1} / ${currentAlbum.length})` : '';
    lbCaption.textContent = `${currentTitle}${counter}`;

    const single = currentAlbum.length <= 1;
    lbPrev.classList.toggle('hidden', single);
    lbNext.classList.toggle('hidden', single);

    if (lbDelete) {
      const isCloudPhoto = window.cloudPhotoPaths.has(currentUrl);
      lbDelete.classList.toggle('hidden', !isCloudPhoto);
    }
  }

  function openLightbox(photos, startIndex, title, triggerImg) {
    currentAlbum = photos;
    currentIndex = startIndex;
    currentTitle = title;
    currentTriggerImg = triggerImg;
    updateLightboxView();
    lb.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lb.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function stepLightbox(delta) {
    if (currentAlbum.length <= 1) return;
    currentIndex = (currentIndex + delta + currentAlbum.length) % currentAlbum.length;
    updateLightboxView();
  }

  document.querySelectorAll('.portrait-photo, .memory-photo').forEach(img => {
    img.addEventListener('click', () => {
      const rawList = img.dataset.photos;
      const photos = rawList
        ? rawList.split(',').map(s => s.trim()).filter(Boolean)
        : [img.getAttribute('src')];

      const figure = img.closest('figure');
      const title = figure?.querySelector('figcaption b')?.textContent
        || img.alt
        || 'Souvenir Bob House';

      openLightbox(photos, 0, title, img);
    });
  });

  lbDelete?.addEventListener('click', async () => {
    const currentUrl = currentAlbum[currentIndex];
    const storagePath = window.cloudPhotoPaths.get(currentUrl);
    if (!storagePath || !window.deleteCloudPhoto) return;

    if (!confirm('Supprimer définitivement cette photo de l’album ?')) return;

    lbDelete.disabled = true;
    lbDelete.textContent = 'Suppression...';

    const ok = await window.deleteCloudPhoto(storagePath);

    lbDelete.disabled = false;
    lbDelete.textContent = '🗑️ Supprimer cette photo';

    if (!ok) {
      alert('Erreur lors de la suppression (vérifie la permission DELETE sur Supabase).');
      return;
    }

    window.cloudPhotoPaths.delete(currentUrl);
    currentAlbum.splice(currentIndex, 1);

    if (currentTriggerImg) {
      currentTriggerImg.dataset.photos = currentAlbum.join(', ');
    }

    if (currentAlbum.length === 0) {
      closeLightbox();
    } else {
      currentIndex = currentIndex % currentAlbum.length;
      updateLightboxView();
    }
  });

  lbClose.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click', () => stepLightbox(-1));
  lbNext.addEventListener('click', () => stepLightbox(1));

  lb.addEventListener('click', (e) => {
    if (e.target === lb) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (lb.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
  });
})();

/* =========================================================
   GALERIE PRIVÉE & UPLOAD SUPABASE
   ========================================================= */
(function initPrivateGallery() {
  const SUPABASE_URL = 'https://pigluqwmsdvmjnhkxfss.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_-dlK2vH7HrHsQLHoJ2mnUw_ANWjpLsQ';
  const COLOC_EMAIL = 'coloc@bobhouse.fr';

  if (!window.supabase || SUPABASE_URL.includes('TON-PROJET')) return;
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  window.deleteCloudPhoto = async (storagePath) => {
    const { error } = await sb.storage.from('souvenirs').remove([storagePath]);
    return !error;
  };

  const lockBox = document.getElementById('souvenirs-lock');
  const unlockedBox = document.getElementById('souvenirs-unlocked');
  const unlockForm = document.getElementById('unlock-form');
  const pwdInput = document.getElementById('souvenirs-password');
  const lockError = document.getElementById('lock-error');
  const lockBtn = document.getElementById('lock-btn');

  const uploadForm = document.getElementById('upload-form');
  const albumSelect = document.getElementById('album-select');
  const photoInput = document.getElementById('photo-input');
  const fileNameSpan = document.getElementById('file-name');
  const uploadStatus = document.getElementById('upload-status');
  const uploadBtn = document.getElementById('upload-btn');

  photoInput?.addEventListener('change', () => {
    fileNameSpan.textContent = photoInput.files[0] ? photoInput.files[0].name : 'Aucun fichier';
  });

  function compressImage(file) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.82);
      };
      img.onerror = () => resolve(file);
      img.src = url;
    });
  }

  async function loadCloudPhotos() {
    window.cloudPhotoPaths.clear();
    const figures = document.querySelectorAll('.memory[data-album]');

    for (const fig of figures) {
      const album = fig.dataset.album;
      const img = fig.querySelector('.memory-photo');
      if (!img) continue;

      if (!img.dataset.basePhotos) {
        img.dataset.basePhotos = img.dataset.photos || img.getAttribute('src');
      }

      const baseList = img.dataset.basePhotos.split(',').map(s => s.trim()).filter(Boolean);

      const { data: files, error } = await sb.storage.from('souvenirs').list(album, {
        limit: 100,
        sortBy: { column: 'created_at', order: 'desc' }
      });

      if (error || !files) {
        img.dataset.photos = baseList.join(', ');
        continue;
      }

      const validFiles = files.filter(f => f.name && !f.name.startsWith('.'));
      if (validFiles.length === 0) {
        img.dataset.photos = baseList.join(', ');
        continue;
      }

      const paths = validFiles.map(f => `${album}/${f.name}`);
      const { data: signed } = await sb.storage.from('souvenirs').createSignedUrls(paths, 7200);

      if (signed) {
        const cloudUrls = [];
        signed.forEach((item, idx) => {
          if (item.signedUrl) {
            cloudUrls.push(item.signedUrl);
            window.cloudPhotoPaths.set(item.signedUrl, paths[idx]);
          }
        });
        img.dataset.photos = [...cloudUrls, ...baseList].join(', ');
      }
    }
  }

  function setUnlocked(isUnlocked) {
    lockBox.classList.toggle('hidden', isUnlocked);
    unlockedBox.classList.toggle('hidden', !isUnlocked);
    if (isUnlocked) loadCloudPhotos();
  }

  sb.auth.getSession().then(({ data: { session } }) => {
    setUnlocked(Boolean(session));
  });

  unlockForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    lockError.textContent = 'Vérification...';
    const { error } = await sb.auth.signInWithPassword({
      email: COLOC_EMAIL,
      password: pwdInput.value
    });

    if (error) {
      lockError.textContent = '❌ Mauvais mot de passe, essaie encore !';
    } else {
      lockError.textContent = '';
      pwdInput.value = '';
      setUnlocked(true);
    }
  });

  lockBtn?.addEventListener('click', async () => {
    await sb.auth.signOut();
    setUnlocked(false);
  });

  uploadForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = photoInput.files[0];
    if (!file) return;

    uploadBtn.disabled = true;
    uploadStatus.textContent = 'Compression et envoi en cours... 🫧';

    try {
      const compressed = await compressImage(file);
      const album = albumSelect.value;
      const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;
      const path = `${album}/${safeName}`;

      const { error } = await sb.storage.from('souvenirs').upload(path, compressed, {
        contentType: 'image/jpeg',
        upsert: false
      });

      if (error) throw error;

      uploadStatus.textContent = '✅ Photo ajoutée à l’album !';
      photoInput.value = '';
      fileNameSpan.textContent = 'Aucun fichier';
      await loadCloudPhotos();
    } catch (err) {
      uploadStatus.textContent = '❌ Erreur lors de l’envoi : ' + err.message;
    } finally {
      uploadBtn.disabled = false;
    }
  });
})();