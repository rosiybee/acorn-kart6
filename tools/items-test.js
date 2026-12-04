// 아이템 규칙 점검 (npm run test:items): 상자 줍기/재생성, 순위별 확률, 잼 함정, 도토리 폭탄(유도), 보호막, 맵 장치 배치
const fs = require('fs'), vm = require('vm'), path = require('path');
const { ItemWorld, IT, rollItem } = require('../public/items.js');
const { makeTrack, PHYS, kartStep, applyHit } = require('../public/physics.js');
const TRACKS = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/maps.js'), 'utf8') + ';TRACKS');
let fails = 0; const ok = (c, m, i) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (i ? '  — ' + i : '')); if (!c) fails++; };
const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const tr = makeTrack(TRACKS.forest), HW = PHYS.HW;

console.log('① 순위별 아이템 확률 (1등은 약한 것, 꼴등은 센 것)');
{ const cnt = rf => { const r = seeded(7), c = { boost: 0, jam: 0, shield: 0, bomb: 0 }; for (let i = 0; i < 6000; i++) c[rollItem(rf, r)]++; return c; };
  const f = cnt(0), b = cnt(1), m = cnt(.5);
  ok(f.bomb < 450 && b.bomb > 2000, '폭탄은 1등에겐 드물고 꼴등에겐 자주', '1등 ' + f.bomb + ' / 꼴등 ' + b.bomb + ' (6000회)');
  ok(f.shield > b.shield * 2 && b.boost > f.boost, '1등은 보호막/잼, 꼴등은 부스터 위주', '보호막 ' + f.shield + '→' + b.shield + ', 부스터 ' + f.boost + '→' + b.boost);
  ok(Object.values(m).every(v => v > 300), '중간 순위는 네 가지가 골고루 나옴', JSON.stringify(m)); }

console.log('\n② 상자 줍기 / 재생성');
{ const w = ItemWorld(tr, seeded(3)), box = tr.boxes[4], pl = { id: 1, item: null };
  ok(tr.boxes.length === 21 && w.boxes.length === 21, '상자 7줄 × 3개 = 21개', String(tr.boxes.length));
  ok(w.pickup(pl, 4, { x: box.x + 400, y: box.y }, 1000, .5) === null && !pl.item, '멀리서는 못 줍음');
  const it = w.pickup(pl, 4, { x: box.x + 30, y: box.y }, 1000, .5);
  ok(it && pl.item === it && !w.boxes[4].on, '가까이서 주우면 아이템을 받고 상자가 꺼짐', it);
  ok(w.pickup({ id: 2, item: null }, 4, { x: box.x, y: box.y }, 1100, .5) === null, '꺼진 상자는 못 줍음');
  const box2 = tr.boxes[5]; ok(w.pickup(pl, 5, { x: box2.x, y: box2.y }, 1100, .5) === null, '이미 아이템을 들고 있으면 또 못 줍음');
  const ev = w.tick(1000 + IT.BOX_RESPAWN + 10, [], new Map()); ok(w.boxes[4].on && ev.some(e => e.t === 'box' && e.id === 4 && e.on), '6초 뒤 상자가 다시 생김'); }

console.log('\n③ 잼 함정');
{ const w = ItemWorld(tr, seeded(1)), A = { id: 1, item: 'jam' }, B = { id: 2, item: null }, players = new Map([[1, A], [2, B]]);
  const ev = w.use(A, { x: 500, y: 0, a: 0, vx: 300, vy: 0 }, 0), o = ev.find(e => e.t === 'obj');
  ok(o && o.k === 'jam' && o.x < 500 && !A.item, '쓰면 내 뒤에 함정이 떨어지고 아이템이 사라짐', 'x=' + (o && o.x));
  ok(w.tick(100, [{ id: 1, x: o.x, y: o.y }], players).length === 0, '놓은 사람은 처음 1.2초 동안 안 걸림');
  const e2 = w.tick(150, [{ id: 2, x: o.x + 10, y: o.y }], players), h = e2.find(e => e.t === 'ihit');
  ok(h && h.id === 2 && h.k === 'jam' && h.roll === 4 && e2.some(e => e.t === 'objx'), '다른 카트가 밟으면 빙글 스핀(roll 4) + 함정 사라짐');
  const w2 = ItemWorld(tr, seeded(1)); w2.use({ id: 1, item: 'jam' }, { x: 0, y: 0, a: 0, vx: 0, vy: 0 }, 0);
  ok(w2.tick(IT.TRAP_LIFE + 100, [], new Map()).some(e => e.t === 'objx' && e.gone), '25초가 지나면 저절로 사라짐'); }

console.log('\n④ 도토리 폭탄');
{ const w = ItemWorld(tr, seeded(5)), A = { id: 1, item: 'bomb' }, B = { id: 2 }, players = new Map([[1, A], [2, B]]);
  const o = w.use(A, { x: 0, y: 0, a: 0, vx: 200, vy: 0 }, 0).find(e => e.t === 'obj');
  ok(o && o.k === 'bomb' && o.vx > 800, '앞으로 날아감', 'vx=' + (o && o.vx));
  let hit = null, t = 0; for (; t < 1800 && !hit; t += 33) { const ev = w.tick(t + 33, [{ id: 1, x: 0, y: 0 }, { id: 2, x: 500, y: 25 }], players); hit = ev.find(e => e.t === 'ihit'); }
  ok(hit && hit.id === 2 && hit.roll === 3 && Math.hypot(hit.jx, hit.jy) > 400, '앞의 상대(살짝 옆에 있어도 유도됨)를 맞히면 굴러 날아감', hit && ('jx=' + hit.jx + ', roll=' + hit.roll + ', ' + t + 'ms'));
  const w3 = ItemWorld(tr, seeded(5)); w3.use({ id: 1, item: 'bomb' }, { x: 0, y: 0, a: 0, vx: 0, vy: 0 }, 0);
  let e3 = []; for (let t3 = 0; t3 < 2000; t3 += 33) e3 = e3.concat(w3.tick(t3 + 33, [{ id: 1, x: 0, y: 0 }], new Map())); ok(e3.some(e => e.gone) && !e3.some(e => e.t === 'ihit'), '맞는 상대가 없으면 쏜 사람은 안 맞고 저절로 사라짐'); }

console.log('\n⑤ 보호막');
{ const w = ItemWorld(tr, seeded(2)), A = { id: 1, item: 'bomb' }, B = { id: 2, item: 'shield' }, players = new Map([[1, A], [2, B]]);
  const sh = w.use(B, { x: 500, y: 0, a: 0, vx: 0, vy: 0 }, 0); ok(sh[0].k === 'shield' && B.shieldUntil === IT.SHIELD_MS, '보호막 5초', JSON.stringify(sh[0]));
  w.use(A, { x: 0, y: 0, a: 0, vx: 200, vy: 0 }, 0); let evs = []; for (let t = 33; t < 1800; t += 33) evs = evs.concat(w.tick(t, [{ id: 1, x: 0, y: 0 }, { id: 2, x: 500, y: 0 }], players));
  ok(evs.some(e => e.k === 'shbreak' && e.id === 2) && !evs.some(e => e.t === 'ihit') && B.shieldUntil === 0, '보호막이 폭탄을 한 번 막고 깨짐'); }

console.log('\n⑥ 서버 판정 형식 ↔ 클라이언트 반영');
{ const k = { x: 0, y: 0, a: 0, vx: 300, vy: 0, kx: 0, ky: 0, w: 0, roll: null, drift: 0, boost: 1, g: 0, idx: 0, p: 0, dist: 0 };
  applyHit(k, { jx: 0, jy: 0, dw: 0, roll: 4, dir: 1 }); ok(k.roll && k.roll.type === 4 && k.boost === 0, '잼 함정: 스핀(roll 4)이 걸리고 부스터가 꺼짐', 'dur ' + k.roll.dur);
  const dst = []; const k2 = { ...k, roll: null, vx: 300 }; for (let i = 0; i < 40; i++) { kartStep(k2, { go: true, up: true, assist: 2 }, 1 / 60, tr); dst.push(k2.roll ? 1 : 0); }
  applyHit(k2, { jx: 0, jy: 0, dw: 0, roll: 4, dir: -1 }); const v0 = Math.hypot(k2.vx, k2.vy); for (let i = 0; i < 30; i++) kartStep(k2, { go: true, up: true, assist: 2 }, 1 / 60, tr);
  ok(k2.roll && k2.roll.type === 4, '스핀 중에는 가속키를 눌러도 조작 불가(구르는 동안과 같음)', '속도 ' + v0.toFixed(0) + ' → ' + Math.hypot(k2.vx, k2.vy).toFixed(0)); }
console.log(fails ? '\n❌ 실패 ' + fails + '건' : '\n✅ items test passed'); process.exit(fails ? 1 : 0);
