/* 관계도 그림 — 기억의 [관계도] 칸('이름 → 이름: 관계' 한 줄씩)을 SVG 로 그린다.
   chat.html(기억 창)과 settings.html(모양 고르기)이 같이 쓴다. 의존성 없음.
   쓰는 법: RelMap.svg(모양id, 글, 그림id) → SVG 문자열('' = 그릴 관계 없음), RelMap.wire(svg요소) */
(() => {
const W = 520, CX = W / 2;
const STYLES = [['hub', '중심형'], ['list', '목록형'], ['tree', '위아래'], ['pairs', '관계 쌍'], ['stars', '별자리']];
const SAMPLE = `- 지안 → 나: 소꿉친구, 몰래 좋아함
- 나 → 지안: 믿는 친구
- 지안 → 서윤: 라이벌
- 서윤 → 나: 호기심
- 도현 → 지안: 오빠, 과보호
- 나 → 도현: 경계
- 서윤 → 도현: 적대
- 하린 → 나: 짝사랑`;

/* 모델이 글머리(-)나 -> 를 붙여도 받는다. 안 맞는 줄·자기 자신은 버린다. */
function parse(text){
  const names = [], edges = [];
  for (const line of String(text || '').split('\n')){
    const m = line.match(/^\s*[-*•·]?\s*(.+?)\s*(?:→|->|⇒)\s*(.+?)\s*[:：]\s*(.+?)\s*$/);
    if (!m || m[1] === m[2]) continue;
    const [, a, b, label] = m;
    for (const n of [a, b]) if (!names.includes(n)) names.push(n);
    edges.push({a, b, label});
  }
  return {names, edges};
}
// 라벨 낱말로 색을 고른다. 앞에 있는 규칙이 이긴다(“몰래 좋아함” 이 친구보다 연애색).
const TONES = [
  ['#f472b6', /연인|좋아|사랑|호감|설렘/, '연애·호감'],
  ['#ef4444', /원수|증오|적대|혐오|경계|적$/, '적대·경계'],
  ['#f59e0b', /라이벌|경쟁|질투/, '라이벌'],
  ['#60a5fa', /가족|오빠|언니|형|누나|동생|부모|엄마|아빠/, '가족'],
  ['#34d399', /친구|동료|믿|신뢰|동맹/, '친구·신뢰']];
const GRAY = '#9ca3af';
const tone = s => (TONES.find(([, re]) => re.test(s)) || [GRAY])[0];
// 인물마다 고정 색 (관계 색과 별개 — 사람 구분용)
const PAL = ['#f5442e', '#a78bfa', '#22d3ee', '#facc15', '#4ade80', '#fb923c', '#f472b6', '#60a5fa'];
const color = (names, n) => PAL[names.indexOf(n) % PAL.length];

// 이름·라벨은 모델 출력이라 SVG 문자열에 그냥 넣으면 안 된다
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const chars = s => [...String(s)];
const short = (s, n) => chars(s).length > n ? chars(s).slice(0, n - 1).join('') + '…' : String(s);
// shortcut: 글자 폭 어림(한글 1em, 그 밖 .58em). 글꼴이 크게 다르면 알약이 살짝 남거나 모자란다.
const textW = (s, size) => chars(s).reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 1 : .58), 0) * size;
const f1 = v => v.toFixed(1);
const deg = (edges, n) => edges.filter(e => e.a === n || e.b === n).length;
// '나'가 있으면 나, 없으면 연결이 가장 많은 인물
const pickHub = ({names, edges}) => names.includes('나') ? '나' : [...names].sort((x, y) => deg(edges, y) - deg(edges, x))[0];
const svg = (h, body) => `<svg viewBox="0 0 ${W} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,'Malgun Gothic',sans-serif">${body}</svg>`;

/* p→q 곡선. bend 는 진행 방향의 왼쪽으로 휘는 정도라 A→B 와 B→A 가 저절로 반대쪽으로 갈린다.
   양 끝을 각 노드 반지름만큼 잘라 화살표가 원 밖에서 멈춘다. */
function curve(p, q, bend, r1, r2 = r1){
  const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1;
  const c = {x: (p.x + q.x) / 2 - dy / L * bend, y: (p.y + q.y) / 2 + dx / L * bend};
  const trim = (f, t, r) => { const vx = t.x - f.x, vy = t.y - f.y, l = Math.hypot(vx, vy) || 1;
    return {x: f.x + vx / l * r, y: f.y + vy / l * r}; };
  const s = trim(p, c, r1), e = trim(q, c, r2);
  return {d: `M${f1(s.x)},${f1(s.y)} Q${f1(c.x)},${f1(c.y)} ${f1(e.x)},${f1(e.y)}`,
          mid: {x: .25 * s.x + .5 * c.x + .25 * e.x, y: .25 * s.y + .5 * c.y + .25 * e.y}};
}
// 화살촉(색마다)·노드 그라데이션·빛 번짐. 한 페이지에 SVG 가 여럿일 수 있어 id 앞에 그림 id 를 붙인다.
const defs = id => '<defs>' + [...TONES.map(t => t[0]), GRAY].map(c =>
  `<marker id="${id}-${c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${c}"/></marker>`).join('') +
  `<radialGradient id="${id}-nf" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#2e2e2e"/><stop offset="1" stop-color="#121212"/></radialGradient>` +
  `<filter id="${id}-glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
// 라벨 알약 — 선 위에 얹혀도 읽히게 배경을 깐다
function tag(p, s, c, bg = '#101010'){
  const t = short(s, 14), w = textW(t, 12) + 16;
  return `<rect x="${f1(p.x - w / 2)}" y="${f1(p.y - 10.5)}" width="${f1(w)}" height="21" rx="10.5" fill="${bg}" stroke="${c}" stroke-opacity=".5"/>` +
    `<text x="${f1(p.x)}" y="${f1(p.y + 4.5)}" text-anchor="middle" font-size="12" fill="${c}">${esc(t)}</text>`;
}
const title = s => `<title>${esc(s)}</title>`;
const eAttr = (a, b) => `class="e" data-a="${esc(a)}" data-b="${esc(b)}"`;
const nAttr = n => `class="n" data-n="${esc(n)}" style="cursor:pointer"`;
// 왕복 관계만 크게 벌린다 — 한쪽 관계까지 휘면 라벨이 엉뚱한 데 몰린다
const spread = (edges, e, base) => edges.some(x => x.a === e.b && x.b === e.a) ? base : base * .25;
// 관계선 하나 = 곡선 + 라벨. rad(n) 은 그 인물 원의 반지름.
function link(id, pos, rad, e, bend, o = {}){
  const c = tone(e.label), k = curve(pos[e.a], pos[e.b], bend, rad(e.a), rad(e.b));
  return `<g ${eAttr(e.a, e.b)}${o.dim ? ' opacity=".75"' : ''}>${title(`${e.a} → ${e.b}: ${e.label}`)}` +
    `<path d="${k.d}" fill="none" stroke="${c}" stroke-width="${o.w || 1.8}"${o.dash ? ' stroke-dasharray="5 4"' : ''} marker-end="url(#${id}-${c.slice(1)})"/>` +
    tag(k.mid, e.label, c, o.bg) + '</g>';
}
function bubble(id, p, name, r, ring, glow){
  return `<g ${nAttr(name)}>${title(name)}` +
    (glow ? `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${r + 6}" fill="${glow}" opacity=".45" filter="url(#${id}-glow)"/>` : '') +
    `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${r}" fill="url(#${id}-nf)" stroke="${ring}" stroke-width="2"/>` +
    `<text x="${f1(p.x)}" y="${f1(p.y + 4.5)}" text-anchor="middle" font-size="${r >= 30 ? 14 : 13}" font-weight="${glow ? 700 : 500}" fill="#f2f2f2">${esc(short(name, 4))}</text></g>`;
}
const PW = 84;   // 이름 알약 폭
const pill = (x, y, name, dot) => `<g ${nAttr(name)}>${title(name)}<rect x="${x}" y="${y - 13}" width="${PW}" height="26" rx="13" fill="#1f1f1f" stroke="#3a3a3a"/>` +
  `<circle cx="${x + 14}" cy="${y}" r="4.5" fill="${dot}"/><text x="${x + 47}" y="${y + 4.5}" text-anchor="middle" font-size="13" fill="#eee">${esc(short(name, 4))}</text></g>`;
const arrow = (id, x1, x2, y, c) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${c}" stroke-width="1.7" stroke-opacity=".85" marker-end="url(#${id}-${c.slice(1)})"/>`;

/* 중심형 — 중심 인물을 가운데, 둘레 인물의 테두리는 중심과의 관계 색. 중심과 무관한 선은 점선 */
function drawHub(d, id){
  const {names, edges} = d, hub = pickHub(d), others = names.filter(n => n !== hub), CY = 200;
  const R = others.length > 6 ? 170 : 155, pos = {[hub]: {x: CX, y: CY}};
  others.forEach((n, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / others.length;
    pos[n] = {x: CX + R * 1.25 * Math.cos(a), y: CY + R * Math.sin(a)}; });   // 가로로 넓은 타원
  // 연결이 많을수록 원이 조금 크다
  const rad = n => n === hub ? 34 : 24 + Math.min(3, deg(edges, n)) * 2;
  const mine = e => e.a === hub || e.b === hub;
  const toward = n => edges.find(e => e.a === hub && e.b === n) || edges.find(e => e.a === n && e.b === hub);
  return svg(CY * 2, defs(id) + `<ellipse cx="${CX}" cy="${CY}" rx="${R * 1.25}" ry="${R}" fill="none" stroke="#262626" stroke-dasharray="2 6"/>` +
    edges.filter(e => !mine(e)).map(e => link(id, pos, rad, e, 40, {dash: 1, dim: 1})).join('') +
    edges.filter(mine).map(e => link(id, pos, rad, e, spread(edges, e, 50))).join('') +
    names.map(n => n === hub ? bubble(id, pos[n], n, rad(n), '#f5442e', '#f5442e')
      : bubble(id, pos[n], n, rad(n), toward(n) ? tone(toward(n).label) : '#444')).join(''));
}
/* 목록형 — 주는 사람별로 묶고, 그 아래 한 줄씩 ──라벨──▶ [받는 사람]. 폰에서 가장 잘 읽힌다 */
function drawList(d, id){
  const {names, edges} = d; let y = 8, s = defs(id);
  for (const n of names) {
    const out = edges.filter(e => e.a === n);
    if (!out.length) continue;
    s += `<g ${nAttr(n)}><circle cx="18" cy="${y + 13}" r="5.5" fill="${color(names, n)}"/>` +
      `<text x="32" y="${y + 18}" font-size="14" font-weight="700" fill="#eee">${esc(short(n, 14))}</text>` +
      `<text x="${W - 10}" y="${y + 18}" text-anchor="end" font-size="12" fill="#666">${out.length}개</text></g>`;
    y += 30;
    for (const e of out) { const c = tone(e.label), cy = y + 17;
      s += `<g ${eAttr(e.a, e.b)}>${title(`${e.a} → ${e.b}: ${e.label}`)}<rect x="8" y="${y}" width="${W - 16}" height="34" rx="9" fill="#191919"/>` +
        arrow(id, 24, W - PW - 26, cy, c) + tag({x: (24 + W - PW - 26) / 2, y: cy}, e.label, c, '#191919') +
        pill(W - PW - 16, cy, e.b, color(names, e.b)) + '</g>';
      y += 40; }
    y += 10;
  }
  return svg(y, s);
}
/* 위아래 — 중심 인물을 위에, 나머지를 아래 줄에(6명 넘으면 지그재그 두 줄).
   아래 줄끼리의 관계는 모두 아래로 휘게 해 위쪽(중심 인물 선)과 안 섞이게 하고,
   왕복은 되돌아오는 쪽을 더 깊게 휘어 겹치지 않게 한다 */
function drawTree(d, id){
  const {names, edges} = d, top = pickHub(d), low = names.filter(n => n !== top);
  const two = low.length > 6, gap = (W - 90) / Math.max(1, low.length - 1), pos = {[top]: {x: CX, y: 56}};
  low.forEach((n, i) => pos[n] = {x: low.length === 1 ? CX : 45 + i * gap, y: two && i % 2 ? 275 : 225});
  const rad = n => n === top ? 32 : 26;
  const mine = e => e.a === top || e.b === top;
  const down = e => { const dx = pos[e.b].x - pos[e.a].x;
    return Math.sign(dx || 1) * (Math.max(34, Math.abs(dx) * .3) + (dx < 0 ? 26 : 0)); };
  return svg(two ? 400 : 345, defs(id) + `<line x1="24" y1="140" x2="${W - 24}" y2="140" stroke="#222" stroke-dasharray="2 6"/>` +
    edges.filter(e => !mine(e)).map(e => link(id, pos, rad, e, down(e), {dim: 1})).join('') +
    edges.filter(mine).map(e => link(id, pos, rad, e, spread(edges, e, 50))).join('') +
    names.map(n => n === top ? bubble(id, pos[n], n, rad(n), '#f5442e', '#f5442e')
      : bubble(id, pos[n], n, rad(n), color(names, n))).join(''));
}
/* 관계 쌍 — 두 사람 사이를 카드 한 장에. 위 화살표 A→B, 아래 화살표 B→A.
   배지: 한쪽만 = 일방, 양쪽 같은 색 = 쌍방, 색이 다르면 = 엇갈림 */
function drawPairs(d, id){
  const {names, edges} = d, pairs = [];
  for (const e of edges) {
    let p = pairs.find(p => (p.a === e.a && p.b === e.b) || (p.a === e.b && p.b === e.a));
    if (!p) pairs.push(p = {a: e.a, b: e.b});
    p[e.a === p.a ? 'ab' : 'ba'] = e.label;
  }
  const kind = p => !p.ab || !p.ba ? ['일방', GRAY] : tone(p.ab) === tone(p.ba) ? ['쌍방', '#34d399'] : ['엇갈림', '#f59e0b'];
  const x1 = 12 + PW + 8, x2 = W - 12 - PW - 8;
  let s = defs(id);
  pairs.forEach((p, i) => { const top = 8 + i * 90, y = top + 44, [k, kc] = kind(p);
    const tip = [p.ab && `${p.a} → ${p.b}: ${p.ab}`, p.ba && `${p.b} → ${p.a}: ${p.ba}`].filter(Boolean).join('\n');
    s += `<g ${eAttr(p.a, p.b)}>${title(tip)}<rect x="4" y="${top}" width="${W - 8}" height="82" rx="12" fill="#191919" stroke="#262626"/>` +
      `<rect x="12" y="${top + 7}" width="${f1(textW(k, 11) + 16)}" height="18" rx="9" fill="${kc}" fill-opacity=".16"/>` +
      `<text x="20" y="${top + 20}" font-size="11" font-weight="600" fill="${kc}">${k}</text>` +
      pill(12, y, p.a, color(names, p.a)) + pill(W - 12 - PW, y, p.b, color(names, p.b)) +
      (p.ab ? arrow(id, x1, x2, y - 6, tone(p.ab)) + tag({x: CX, y: y - 22}, p.ab, tone(p.ab), '#191919') : '') +
      (p.ba ? arrow(id, x2, x1, y + 6, tone(p.ba)) + tag({x: CX, y: y + 22}, p.ba, tone(p.ba), '#191919') : '') + '</g>';
  });
  return svg(pairs.length * 90 + 8, s);
}
/* 별자리 — 남색 하늘, 반짝이는 별, 빛나는 인물. 연결이 많을수록 더 밝게 빛난다 */
function drawStars(d, id){
  const {names, edges} = d, H = 380, CY = 185;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;  // 그릴 때마다 같은 하늘
  // 움직임 줄이기를 켠 사람에겐 별을 반짝이지 않는다
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let s = defs(id) + `<defs><radialGradient id="${id}-sky" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#1b2140"/><stop offset="1" stop-color="#07080f"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" rx="10" fill="url(#${id}-sky)"/>`;
  for (let i = 0; i < 100; i++) { const o = (rnd() * .6 + .2).toFixed(2);
    s += `<circle cx="${f1(rnd() * W)}" cy="${f1(rnd() * H)}" r="${(rnd() * 1.1 + .2).toFixed(2)}" fill="#fff" opacity="${o}">` +
      (still || i % 3 ? '' : `<animate attributeName="opacity" values="${o};1;${o}" dur="${(2 + rnd() * 3).toFixed(1)}s" repeatCount="indefinite"/>`) + '</circle>'; }
  const pos = {};
  names.forEach((n, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / names.length, R = i % 2 ? 95 : 145;
    pos[n] = {x: CX + R * 1.3 * Math.cos(a), y: CY + R * Math.sin(a)}; });
  s += edges.map(e => link(id, pos, () => 13, e, spread(edges, e, 46), {w: 1.3, bg: '#0b0d1a', dim: 1})).join('');
  names.forEach(n => { const p = pos[n], c = color(names, n), g = 9 + Math.min(4, deg(edges, n)) * 2.5;
    s += `<g ${nAttr(n)}>${title(n)}<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${g}" fill="${c}" opacity=".8" filter="url(#${id}-glow)"/>` +
      `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="4" fill="#fff"/>` +
      `<text x="${f1(p.x)}" y="${f1(p.y + 28)}" text-anchor="middle" font-size="13" fill="#dfe6ff" stroke="#0b0d1a" stroke-width="3" paint-order="stroke">${esc(short(n, 6))}</text></g>`; });
  return svg(H, s);
}
const DRAW = {hub: drawHub, list: drawList, tree: drawTree, pairs: drawPairs, stars: drawStars};

/* 인물을 가리키면 그 사람과 엮인 선·줄·인물만 남기고 흐리게. 폰은 탭(빈 곳 탭하면 해제). */
function wire(el){
  if (!el) return;
  const nodes = el.querySelectorAll('.n'), lines = el.querySelectorAll('.e');
  const focus = n => { const near = new Set([n]);
    lines.forEach(e => { const hot = e.dataset.a === n || e.dataset.b === n;
      e.classList.toggle('hot', hot); if (hot) { near.add(e.dataset.a); near.add(e.dataset.b); } });
    nodes.forEach(x => x.classList.toggle('hot', near.has(x.dataset.n)));
    el.classList.add('rm-focus'); };
  nodes.forEach(g => { g.onmouseenter = () => focus(g.dataset.n);
    g.onmouseleave = () => el.classList.remove('rm-focus');
    g.onclick = ev => { ev.stopPropagation(); focus(g.dataset.n); }; });
  el.onclick = () => el.classList.remove('rm-focus');
}
// 흐리게 하는 규칙은 여기서 한 번만 넣는다 — 두 페이지에 CSS 를 따로 두지 않게
const st = document.createElement('style');
st.textContent = 'svg .e,svg .n{transition:opacity .15s}svg.rm-focus .e:not(.hot),svg.rm-focus .n:not(.hot){opacity:.12}';
document.head.appendChild(st);

window.RelMap = {
  STYLES, SAMPLE, TONES, GRAY, parse, wire,
  // 모르는 모양 이름(옛 설정 등)은 중심형으로
  svg: (style, text, id = 'rm') => { const d = parse(text); return d.edges.length ? (DRAW[style] || drawHub)(d, id) : ''; },
};
})();
