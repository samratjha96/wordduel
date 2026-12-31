// Pure game rules shared by the phone client and both servers.

export const ROUNDS = 3;
export const ROUND_MS = 90_000;
export const GRACE_MS = 5_000;
export const SIZE = 4;
export const LONG_WORD = 6;
const MIN_COMMON = 45;

// Classic 16-dice set. The Q face plays as "Qu".
const DICE = [
  'AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS', 'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY',
  'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW', 'EIOSST', 'ELRTTY', 'HIMNUQ', 'HLNNRZ',
];

export const ADJ = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const r = Math.floor(i / SIZE), c = i % SIZE, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const rr = r + dr, cc = c + dc;
    if ((dr || dc) && rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE) out.push(rr * SIZE + cc);
  }
  return out;
});

export function basePoints(len) {
  if (len < 3) return 0;
  return [0, 0, 0, 10, 20, 40, 60, 90, 120][len] ?? 120 + (len - 8) * 40;
}

export const pathWord = (board, path) => path.map((i) => board.tiles[i]).join('');
export const pathMult = (board, path) => path.reduce((m, i) => m * board.mult[i], 1);
export const pathPoints = (board, path) => basePoints(pathWord(board, path).length) * pathMult(board, path);

function rollBoard(rand) {
  const dice = DICE.slice();
  for (let i = dice.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [dice[i], dice[j]] = [dice[j], dice[i]];
  }
  const tiles = dice.map((d) => {
    const ch = d[Math.floor(rand() * 6)].toLowerCase();
    return ch === 'q' ? 'qu' : ch;
  });
  const open = tiles.map((t, i) => i).filter((i) => tiles[i] !== 'qu');
  const x2 = open.splice(Math.floor(rand() * open.length), 1)[0];
  const x3 = open.splice(Math.floor(rand() * open.length), 1)[0];
  const mult = tiles.map(() => 1);
  mult[x2] = 2;
  mult[x3] = 3;
  return { tiles, mult };
}

// Every path that spells `w`; empty when the board cannot spell it.
function routes(board, w) {
  const out = [];
  const { tiles } = board;
  const dfs = (path, pos) => {
    if (pos === w.length) { out.push(path); return; }
    for (const j of ADJ[path.at(-1)]) {
      if (path.includes(j)) continue;
      const t = tiles[j];
      if (w.startsWith(t, pos)) dfs([...path, j], pos + t.length);
    }
  };
  for (let i = 0; i < tiles.length; i++) {
    if (w.startsWith(tiles[i], 0)) dfs([i], tiles[i].length);
  }
  return out;
}

// Every dictionary word the board can spell, mapped to its best possible points.
export function solve(board, words) {
  const have = new Uint8Array(26);
  for (const t of board.tiles) for (const ch of t) have[ch.charCodeAt(0) - 97]++;
  const need = new Uint8Array(26);
  const out = new Map();
  outer: for (const w of words) {
    need.fill(0);
    for (let k = 0; k < w.length; k++) {
      const c = w.charCodeAt(k) - 97;
      if (++need[c] > have[c]) continue outer;
    }
    const paths = routes(board, w);
    if (paths.length) out.set(w, Math.max(...paths.map((p) => pathPoints(board, p))));
  }
  return out;
}

// words.txt lists common words first, then "--", then the rest of the accepted words.
export function parseDict(text) {
  const lines = text.split('\n');
  const cut = lines.indexOf('--');
  const common = lines.slice(0, cut).filter(Boolean);
  return { words: lines.filter((w) => w && w !== '--'), common, commonSet: new Set(common) };
}

// Rerolls until the board holds enough familiar words to be fun.
export function makeBoard(dict, rand = Math.random) {
  let best = null;
  for (let tries = 0; tries < 30; tries++) {
    const board = rollBoard(rand);
    const n = solve(board, dict.common).size;
    if (!best || n > best.n) best = { board, n };
    if (n >= MIN_COMMON) break;
  }
  return best.board;
}

// Powers a bot can use against the player. Each use picks its own random tiles.
export const POWERS = {
  fog: { name: 'Fog', note: 'Half the letters are hidden until you touch them', tiles: 8 },
  toll: { name: 'No 3-letter words', note: 'Only your words of 4 letters or more count', tiles: 0 },
  freeze: { name: 'Frozen tiles', note: 'Three tiles stop working', tiles: 3 },
  dull: { name: 'No bonus tiles', note: 'The 2× and 3× tiles stop multiplying', tiles: 0 },
  thief: { name: 'Thief', note: 'It takes half the points of each word you find', tiles: 0 },
  bomb: { name: 'Bomb', note: 'Use the red tile in a word in time, or the bot gets 100 points', tiles: 1 },
  rage: { name: 'Bot scores double', note: 'Everything it finds is worth twice as much', tiles: 0 },
};
export const POWER_MS = 10_000;
export const BREAK_WORD = 5; // a word this long ends the active power, and LONG_WORD also stuns the bot
export const STUN_MS = 5_000;
export const BOMB_POINTS = 100;

// Solo opponents. `words` is a typical round's haul, `maxLen` the longest word they spot, `long`
// how likely each extra letter is to be spotted compared with a word one shorter, `aim` how often
// they notice the best route over the bonus tiles, and `miss` how many bad swipes they make per word.
export const BOTS = {
  easy: { name: 'Easy bot', words: 25, maxLen: 7, long: 0.75, aim: 0.65, miss: 0.18, powers: 1, pool: ['fog', 'toll', 'dull'] },
  medium: { name: 'Medium bot', words: 33, maxLen: 8, long: 0.95, aim: 0.85, miss: 0.12, powers: 2, pool: ['fog', 'toll', 'dull', 'freeze', 'thief'] },
  hard: { name: 'Hard bot', words: 36, maxLen: 9, long: 1.1, aim: 0.95, miss: 0.08, powers: 3, pool: Object.keys(POWERS) },
  extra: { name: 'Extra hard bot', words: 46, maxLen: 12, long: 1.4, aim: 1, miss: 0.04, powers: 4, pool: Object.keys(POWERS) },
};

// Plans a bot's round: `words` it finds and `misses` it swipes, each with `at` in ms into the round.
export function botPlay(board, solutions, commonSet, bot, rand = Math.random) {
  const count = Math.round(bot.words * (0.8 + rand() * 0.4));
  const pool = [...solutions.keys()]
    .filter((w) => commonSet.has(w) && w.length <= bot.maxLen)
    // Weighted sample without replacement: the largest rand^(1/weight) keys win.
    .map((w) => ({ w, key: rand() ** (1 / bot.long ** (w.length - 3)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    // Short words tend to come first, long ones later.
    .map(({ w }) => ({ w, effort: w.length + rand() * 4 }))
    .sort((a, b) => a.effort - b.effort)
    .map((x) => x.w);

  // One word often leads straight to a neighbour (rate, rates, rated), so those come in quick runs.
  const swipes = [];
  while (pool.length) {
    const stem = swipes.findLast((x) => x.w)?.w.slice(0, 3);
    const near = stem && rand() < 0.6 ? pool.findIndex((w) => w.startsWith(stem)) : -1;
    const [w] = pool.splice(Math.max(near, 0), 1);
    if (rand() < bot.miss) swipes.push({ len: w.length, think: 1 });
    swipes.push({ w, len: w.length, think: near >= 0 ? 0.25 : 1 });
  }

  // Swiping takes a fixed time per letter. The rest of the round is thinking, split unevenly:
  // random dry spells, longer pauses for longer words, and slower going as the easy words run out.
  const swipeMs = (x) => 500 + 170 * x.len;
  const weights = swipes.map((x, i) =>
    x.think * (0.3 - Math.log(1 - rand())) * (1 + 0.2 * (x.len - 3)) * (1 + i / swipes.length));
  const start = 1000 + rand() * 1500;
  const end = ROUND_MS - 500 - rand() * 5000;
  const thinking = Math.max(0, end - start - swipes.reduce((sum, x) => sum + swipeMs(x), 0));
  const perWeight = thinking / weights.reduce((a, b) => a + b, 0);
  const words = [];
  const misses = [];
  let at = start;
  swipes.forEach((x, i) => {
    at += weights[i] * perWeight + swipeMs(x);
    if (!x.w) { misses.push({ at }); return; }
    const mults = routes(board, x.w).map((p) => pathMult(board, p));
    const m = rand() < bot.aim ? Math.max(...mults) : mults[Math.floor(rand() * mults.length)];
    words.push({ w: x.w, p: basePoints(x.w.length) * m, at });
  });
  return { words, misses };
}

// Draws a bot's powers for one round. `casts` are its uses of them, never overlapping, in ms into the round.
export function drawPowers(board, solutions, commonSet, bot, rand = Math.random) {
  const draw = (list, n) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
  const powers = draw(bot.pool, bot.powers);
  // A bomb always sits on a tile that some short, familiar word uses.
  const short = [...solutions.keys()].filter((w) => commonSet.has(w) && w.length <= 4);
  const bombTile = () => draw(draw(routes(board, draw(short, 1)[0]), 1)[0], 1);
  const uses = bot.powers + 1;
  const slot = (ROUND_MS - 10_000) / uses;
  const casts = Array.from({ length: uses }, (_, i) => {
    const power = powers[i % powers.length];
    const at = 6_000 + slot * i + rand() * (slot - POWER_MS);
    return { power, at, until: at + POWER_MS, tiles: power === 'bomb' ? bombTile() : draw([...Array(16).keys()], POWERS[power].tiles) };
  });
  return { powers, casts };
}

export function possibleTotal(solutions) {
  let sum = 0;
  for (const p of solutions.values()) sum += p;
  return sum;
}

// A round is over once it was submitted or its clock (plus grace) ran out.
export function roundDone(play, now) {
  return !!play && (!!play.endedAt || (!!play.startedAt && now >= play.startedAt + ROUND_MS + GRACE_MS));
}

export function rawPoints(play) {
  return play ? play.words.reduce((s, w) => s + w.p, 0) : 0;
}

export function accuracy(play) {
  if (!play || !play.attempts) return null;
  return Math.round((100 * play.words.length) / play.attempts);
}

export function longest(play) {
  return play ? play.words.reduce((a, w) => (w.w.length > a.length ? w.w : a), '') : '';
}

// Once both players are done, a round compares raw points. Every word keeps its full points;
// `shared` only marks words the opponent also found.
export function settleRound(match, r, now) {
  const [a, b] = [match.plays[0][r], match.plays[1][r]];
  if (!roundDone(a, now) || !roundDone(b, now)) return null;
  const sets = [new Set(a.words.map((w) => w.w)), new Set(b.words.map((w) => w.w))];
  return [a, b].map((play, i) => ({
    points: rawPoints(play),
    words: play.words.map((w) => ({ ...w, shared: sets[1 - i].has(w.w) })),
  }));
}

// Declined invites and cancelled games are over without a result, and hidden from both players.
export const isClosed = (match) => match.status === 'declined' || match.status === 'cancelled';

// Everything the UI needs about a match from one player's point of view.
export function summarize(match, me, now) {
  const mi = match.players.indexOf(me);
  const oi = 1 - mi;
  const rounds = [];
  const won = [0, 0];
  const totals = [0, 0];
  let next = -1;
  for (let r = 0; r < ROUNDS; r++) {
    const mine = match.plays[mi][r];
    const theirs = match.plays[oi][r];
    const myDone = roundDone(mine, now);
    const theirDone = roundDone(theirs, now);
    const settled = settleRound(match, r, now);
    if (!myDone && next === -1) next = r;
    let winner = null;
    if (settled) {
      totals[0] += settled[mi].points;
      totals[1] += settled[oi].points;
      if (settled[mi].points !== settled[oi].points) {
        winner = settled[mi].points > settled[oi].points ? 'me' : 'them';
        won[winner === 'me' ? 0 : 1]++;
      }
    }
    rounds.push({
      r, mine, theirs, myDone, theirDone, settled,
      me: settled?.[mi] ?? null,
      them: settled?.[oi] ?? null,
      raw: rawPoints(mine),
      live: !!mine && !myDone,
      winner,
    });
  }
  const done = match.status === 'active' && rounds.every((x) => x.settled);
  let result = null;
  if (done) {
    if (won[0] !== won[1]) result = won[0] > won[1] ? 'win' : 'loss';
    else if (totals[0] !== totals[1]) result = totals[0] > totals[1] ? 'win' : 'loss';
    else result = 'tie';
  }
  return {
    opp: match.players[oi], mi, oi, rounds, next, won, totals, done, result,
    invitedMe: match.status === 'invited' && mi === 1,
    pendingThem: match.status === 'invited' && mi === 0,
  };
}
