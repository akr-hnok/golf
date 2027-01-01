// Lessons for each level: Novice, Amateur and Professional, three in each. Each lesson is one stroke on a real hole, and waits until the player has done it. They show what is new on the level, and why it is harder.
// play.R.lesson, { k: which lesson, tries, ok }, makes a round a lesson, and play.R.level says which level. Nothing of it is saved, and it has no score.
{
const tr = G.tr, play = G.play;
const S = G.scene, { dist } = G;
const { $, near, set, store } = G.words;
const { phone } = G.view;
const { begin, turn } = G.game;
const { menu } = G.menu;

const DONE = 'golf-taught';           // the levels whose lessons are done. Before there were lessons for each level it was 1
const { D, LEVELS } = G.words, { missAt, scape } = G.game, { turnTo } = G.menu;
// where the ball lies: the first place on the hole that suits the lesson, going out from the flag
const around = (h, from, to, fits) => { for (let d = from; d <= to; d += .5) for (let a = 0; a < 6.28; a += .2) { const b = { x:h.pin.x + Math.sin(a) * d, z:h.pin.z + Math.cos(a) * d }; if (fits(b, h.surf(b.x, b.z))) return b; } return { x:0, z:0 }; };
const tee = () => ({ x:0, z:0 });
const hold = () => phone.matches ? tr('Hold the Swing button') : tr('Hold Space or the Swing button'), tap = () => phone.matches ? tr('Tap Swing') : tr('Press again');
const left = () => dist(play.st, play.hole.pin), short = () => dist(play.st, play.shot) < dist(play.shot, play.hole.pin), far = () => dist(play.shot, play.hole.pin);
const there = m => play.st.mode === 'cup' || play.hole.surf(play.st.x, play.st.z) === 'green' || left() < m;   // on the green, or close enough
const timing = () => play.sw.missed ? tr`You also need a second press: ${phone.matches ? tr('tap Swing') : tr('press again')} as the bar comes down to the yellow line.` : '';
const word = n => n < 0 ? tr('to the left') : tr('to the right');
// The same stroke once more without anyone seeing it, but with something changed: how much did the wind do, or the press? No chance in it
const again = o => { const s = play.shot, h = play.hole, q = { power:s.power, err:s.err, wind:play.wind, ...o }, e = G.sim(G.launch({ x:s.x, z:s.z, dir:s.dir, club:G.CLUBS[s.club], power:q.power, err:q.err, curve:play.bend, height:play.high, left:!!play.P?.left, surf:s.surf, hole:h }), h, q.wind, () => .5, false, 1 / 240), x = e.x - s.x, z = e.z - s.z; return { side:Math.cos(s.dir) * x + Math.sin(s.dir) * z, long:Math.sin(s.dir) * x - Math.cos(s.dir) * z }; };
const CALM = { x:0, z:0 }, blown = () => { const a = again({}), b = again({ wind:CALM }); return { side:a.side - b.side, long:b.long - a.long }; };   // metres that the wind moved the ball to the right, and took off its length
const bent = () => Math.abs(play.sw.err) > .25 ? ' ' + (play.sw.err < 0 ? play.P.left ? tr('The second press was also early, which bends the ball right.') : tr('The second press was also early, which bends the ball left.') : play.P.left ? tr('The second press was also late, which bends the ball left.') : tr('The second press was also late, which bends the ball right.')) : '';
const press2 = () => tr`${tap()} at the yellow line!`;

// at: the hole. mark: the blue mark shows the power. wind: [to the right, along], in metres a second as seen from the ball towards the flag. aim, back and down: what to do now. judge: what went wrong, or ''. well: when it went right
const NOVICE = [
  { name:tr('The swing'), strokes:0, mark:true, ball:tee, aim:() => tr`${hold()}. The bar fills. Let go at the blue mark.`,
    judge:() => play.sw.power < .6 ? tr('That was a small swing. Hold a little longer, until the bar reaches the blue mark.') : '',
    well:() => tr('Straight at the flag. On Novice every shot flies straight, so the power is all you think of.') },
  { name:tr('The chip'), strokes:1, mark:true, ball:h => around(h, 12, 40, (b, s) => ['fairway', 'semi', 'fringe'].includes(s) && G.suggest(h, b).club.chip), aim:() => tr('Near the green you chip: the ball lands early and rolls the rest. The swing is the same. Let go at the blue mark.'),
    judge:() => there(0) ? '' : short() ? tr('A little short. Let go at the blue mark, not before it.') : tr('Too far. Let go at the blue mark, not after it.'),
    well:() => play.st.mode === 'cup' ? tr('In the hole! It does not get better than that.') : tr`On the green, ${near(left())} from the hole.` },
  { name:tr('The putt'), strokes:2, mark:true, ball:h => around(h, 4, 9, (b, s) => s === 'green'), aim:() => tr('Putts work the same way. Let go at the blue mark, and the ball rolls as far as the hole.'),
    judge:() => play.st.mode === 'cup' || left() < 1.2 ? '' : short() ? tr('Too soft. Hold until the blue mark.') : tr('Too hard. Let go at the blue mark.'),
    well:() => play.st.mode === 'cup' ? tr('In the hole!') : tr`Close, only ${near(left())} left. That one will drop next time.` },
];
const AMATEUR = [
  { name:tr('The second press'), strokes:0, ball:tee, aim:() => tr`Now you press twice. ${hold()} and let go at the top, then ${phone.matches ? tr('tap Swing') : tr('press again')} as the bar comes down to the yellow line.`, back:() => tr('Let go at the top!'), down:press2,
    judge:() => timing() || (play.sw.power < .6 ? tr('That was a small swing. Hold a little longer.') : ''),
    well:() => !play.sw.err ? tr('Right on the line. That is as straight as it gets.') : (() => { const side = again({}).side; return tr`You were a little ${play.sw.err < 0 ? play.P.left ? tr('early, which bends the ball right') : tr('early, which bends the ball left') : play.P.left ? tr('late, which bends the ball left') : tr('late, which bends the ball right')}. It ended ${D(Math.abs(side))} ${word(side)}. The closer to the line, the straighter.`; })() },
  { name:tr('Into the red'), strokes:0, ball:tee, aim:() => tr('Hold on past the top, into the red, and the ball goes further. But the bar comes down much faster, so be ready.'), back:() => tr('Hold on, into the red!'), down:press2,
    judge:() => play.sw.power < 1.03 ? tr('You let go before the red. Hold on a little longer.') : timing(),
    well:() => { const more = again({}).long - again({ power:1, err:0 }).long; return more > 3 ? tr`${D(more)} longer than a full swing pressed on the line. Use it when a small miss does not cost much.` : tr('The miss ate up the extra length. That is why the red is a risk: the bar is fast, and each miss costs more.'); } },
  { name:tr('Wind from the side'), strokes:0, wind:[7, 0], ball:tee, aim:() => tr`The wind blows to the right, as the arrow at the top shows. ${phone.matches ? tr('Drag the view') : tr('Use the arrow keys')} to aim left of the flag, and let the wind bring the ball back.`, back:() => tr`Let go at ${D(dist(play.P.ball, play.hole.pin))}!`, down:press2,
    judge:() => { if (timing()) return timing(); if (there(8)) return ''; const w = blown().side, a = G.heading(play.shot, play.hole.pin), off = Math.sin(a - play.shot.dir) * far(); return (off < w * .5 ? tr`The wind took the ball ${D(w)} to the right. Aim that far left of the flag.` : off > w * 1.6 ? tr`The wind took the ball ${D(w)} to the right, but you aimed ${D(off)} to the left.` : tr`The aim was good: the wind took the ball ${D(w)} to the right.`) + (bent() || (off >= w * .5 && off <= w * 1.6 ? ' ' + (short() ? tr('It was only short.') : tr('It was only long.')) : '')); },
    well:() => tr`The wind moved the ball ${D(Math.abs(blown().side))}, and you were ready for it.` },
];
const SETS = [
  { at:{ course:3, hole:0, tee:3 }, list:NOVICE, about:tr('One press. The swing, the chip and the putt'), end:tr('On Novice you choose the power, and the rest takes care of itself. On Amateur you also decide if the ball flies straight, and nobody shows you the power.') },
  { at:{ course:3, hole:3, tee:1 }, list:AMATEUR, about:tr('Two presses, the red, and wind from the side'), end:tr('On Amateur both the distance and the direction are up to you. Look at the arrow for the wind before every shot, and choose club and aim from that.') },
];
const setNow = () => SETS[play.R.level], now = () => setNow().list[play.R.lesson.k];
let shown = '';
const show = (title, text) => { if (shown === title + text) return; shown = title + text; $('teachT').textContent = title; $('teachS').textContent = text; $('teach').hidden = !text; };
const title = () => tr`${LEVELS[play.R.level][0]}, ${play.R.lesson.k + 1} of ${setNow().list.length}. ${now().name}`;
const doneList = () => { const d = store.get(DONE); return Array.isArray(d) ? d : d ? [0] : []; };

const T = G.teach = { on:() => !!play.R?.lesson, taught:() => doneList().length > 0, mark:() => play.R.lesson ? !!now().mark : play.R.level === 0 };
T.start = level => {
  const at = SETS[level].at; G.audio.start(); shown = ''; $('teachGo').hidden = $('teachOn').hidden = true; delete document.body.dataset.lesson;
  play.R = { mode:0, won:[], level, course:at.course, tee:at.tee, holes:[at.hole], i:0, seed:7, players:[{ id:0, kit:0, name:set.names[0], cpu:false, ...(set.hands[0] ? { left:true } : {}), scores:[] }], lesson:{ k:0, tries:0, ok:null } }; begin();
};
// Before every stroke: the ball goes back to where the lesson starts, with the wind that belongs to it.
T.place = () => {
  const p = play.R.players[0], l = play.R.lesson, h = play.hole; l.ok = null; p.holed = false; p.strokes = now().strokes; p.ball = now().ball(h);
  const [side, along] = now().wind || [0, 0], a = G.heading(p.ball, h.pin); play.wind = { x:Math.cos(a) * side + Math.sin(a) * along, z:Math.sin(a) * side - Math.cos(a) * along }; scape();
};
T.judge = () => {                    // after the stroke. The third try is always good enough
  const l = play.R.lesson, why = now().judge(); l.ok = !why || ++l.tries > 2; l.text = !why ? now().well() : l.ok ? why + ' ' + tr('This takes some practice, and you know how it works now. Let\'s go on.') : why + tr(' Try again.');
};
T.next = () => {
  const l = play.R.lesson, level = play.R.level; if (l.ok) { l.tries = 0; if (++l.k === setNow().list.length) {
    store.set(DONE, [...new Set([...doneList(), level])]); l.k--; l.end = true; document.body.dataset.lesson = 'end'; play.phase = 'taught'; show(tr`That was ${LEVELS[level][0]}`, setNow().end); $('teachGo').hidden = false; const on = $('teachOn'), more = level + 1 < SETS.length;
    on.hidden = !more; if (more) on.textContent = tr`On to ${LEVELS[level + 1][0]}`; $(more ? 'teachOn' : 'teachGo').focus(); return; } }
  T.place(); turn(); T.tick();
};
T.tick = () => {
  if (T.on() !== ('lesson' in document.body.dataset)) document.body.toggleAttribute('data-lesson', T.on()); if (!T.on()) return show('', ''); const l = play.R.lesson, p = play.phase, q = now(); if (l.end) return;
  show(title(), p === 'aim' ? q.aim() : p === 'back' || p === 'ready' ? q.back?.() || tr('Let go at the blue mark!') : p === 'down' ? q.down?.() || '' : p === 'rest' ? l.text : '');
};

// The page where a level is chosen, with what sets them apart.
T.page = () => {
  const d = doneList(), yes = tr('Yes'), no = '–', rows = [[tr('Blue mark for the power'), yes, no], [tr('Second press'), no, yes], [tr('Extra length in the red'), no, yes], [tr('Bigger hole, even greens'), yes, no], [tr('Wind and weather'), yes, yes]];
  $('learnP').innerHTML = SETS.map((q, i) => `<button type="button" data-i="${i}"><strong>${LEVELS[i][0]}${d.includes(i) ? `<em>${tr('Done')}</em>` : ''}</strong><span>${q.about}</span></button>`).join('');
  $('learnT').innerHTML = `<thead><tr><th></th>${LEVELS.map(l => `<th>${l[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(([h, ...a]) => `<tr><th>${h}</th>${a.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody>`;
};
$('learnP').onclick = e => { const b = e.target.closest('button'); if (b) T.start(+b.dataset.i); };
$('teachGo').onclick = () => { $('teachGo').hidden = $('teachOn').hidden = true; menu(); };
$('teachOn').onclick = () => T.start(play.R.level + 1);
$('bTeach').onclick = $('bTeach2').onclick = () => { if ($('how').open) $('how').close(); turnTo('learn'); };
$('levelGo').onclick = () => T.start(set.level);
}
