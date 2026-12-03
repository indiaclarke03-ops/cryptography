// Static 2D versions of every 3D scene, shown when WebGL is unavailable
// or the reader prefers reduced motion. Same captions as the 3D scenes.
// No three.js here, so these work even if the 3D library can't load.

const C = { bg: '#0e1326', ink: '#e8ecf7', dim: '#5d6890', faint: '#2a3456', acc: '#f5b13d', alice: '#5cc4f2', bob: '#6fdc9a', eve: '#ff6b84' };
const svg = (body, label, h = 400) => `<svg viewBox="0 0 800 ${h}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg"><rect width="800" height="${h}" rx="18" fill="${C.bg}"/>${body}</svg>`;
const t = (x, y, s, { size = 16, fill = C.ink, anchor = 'middle', weight = 600 } = {}) => `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" font-family="system-ui, sans-serif">${s}</text>`;
const alice = (x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.alice}"/>`;
const bob = (x, y, r = 16) => `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="5" fill="${C.bob}"/>`;
const eve = (x, y, r = 18) => `<path d="M${x} ${y - r} L${x + r} ${y + r * 0.8} L${x - r} ${y + r * 0.8} Z" fill="${C.eve}"/>`;
const arrow = (x1, y1, x2, y2, col = C.dim, w = 2, dash = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} marker-end="url(#ah)"/>`;
const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${C.dim}"/></marker></defs>`;

export const FALLBACKS = {
  hero: {
    captions: [
      'Alice types a message for Bob.',
      'It crosses the internet, passing through many machines on the way.',
      'Eve, sitting in the middle, quietly copies it. Without encryption she can read every word; with encryption she gets only gibberish.',
      "Bob receives it. With encryption on, only Bob's device has the key to unscramble it.",
    ],
    svg: () =>
      svg(
        `${defs}${alice(90, 200)}${t(90, 245, 'Alice')}${bob(710, 200)}${t(710, 245, 'Bob')}${eve(400, 90)}${t(400, 60, 'Eve')}
        <path d="M110 200 Q400 120 690 200" fill="none" stroke="${C.dim}" stroke-width="2" stroke-dasharray="6 6"/>
        <rect x="190" y="150" width="120" height="34" rx="8" fill="#f4f1e8"/>${t(250, 172, 'MEET AT 9', { fill: C.bg, size: 15 })}
        <rect x="490" y="150" width="120" height="34" rx="8" fill="#2a1a3a" stroke="${C.acc}"/>${t(550, 172, '#%&@$*?!Q', { fill: C.acc, size: 15 })}
        ${t(250, 210, 'without encryption', { size: 12, fill: C.dim })}${t(550, 210, 'with encryption', { size: 12, fill: C.dim })}
        <line x1="400" y1="110" x2="400" y2="150" stroke="${C.eve}" stroke-dasharray="4 4"/>
        ${t(400, 300, 'Eve can copy whatever passes. Encryption makes what she copies useless.', { size: 15, fill: C.ink, weight: 400 })}`,
        'Alice sends a message to Bob; Eve in the middle copies it. Without encryption she reads MEET AT 9; with encryption she sees only scrambled symbols.'
      ),
  },
  enigma: {
    captions: [
      'You press a key. First, the fast rotor clicks forward one place, so the wiring is in a new position.',
      'Electric current flows right to left through all three rotors. Each one swaps the letter for another.',
      'The reflector bounces it back through the rotors by a completely different route.',
      'A lamp lights with the output letter. Press the same key again and you get a different letter, because the rotors have moved.',
    ],
    svg: () => {
      const rot = (x, label) => `<rect x="${x - 45}" y="90" width="90" height="220" rx="16" fill="#26305a" stroke="#9aa6cc"/>${t(x, 335, label, { size: 13, fill: C.dim })}`;
      return svg(
        `${defs}<rect x="50" y="90" width="50" height="220" rx="10" fill="#7b86b0"/>${t(75, 335, 'Reflector', { size: 13, fill: C.dim })}
        ${rot(220, 'Slow rotor')}${rot(370, 'Middle rotor')}${rot(520, 'Fast rotor')}
        <rect x="660" y="90" width="70" height="220" rx="10" fill="#39446f"/>${t(695, 335, 'Keys / lamps', { size: 13, fill: C.dim })}
        <polyline points="700,130 565,130 475,190 415,190 325,160 265,160 175,240 100,240" fill="none" stroke="#6fd3ff" stroke-width="4"/>
        <polyline points="100,240 90,270 175,270 265,120 325,120 415,280 475,280 565,220 700,220" fill="none" stroke="${C.acc}" stroke-width="4"/>
        ${t(740, 135, 'A in', { size: 13, anchor: 'start', fill: '#6fd3ff' })}${t(740, 225, 'K out', { size: 13, anchor: 'start', fill: C.acc })}
        ${t(400, 60, 'Each key press: rotors step, current goes in, bounces back, a lamp lights.', { size: 15, weight: 400 })}`,
        'Three rotors between a reflector and the keyboard. A blue path goes in from key A through the rotors to the reflector, and an amber path returns by a different route to lamp K.'
      );
    },
  },
  aes: {
    captions: [
      'Swap: every block is replaced using a fixed lookup table, so its colour changes in a way that is hard to predict.',
      'Shift: the second row slides one place left, the third two, the fourth three.',
      'Mix: each column is stirred so every block affects all four blocks in its column (skipped in the last round).',
      'Add the key: a layer made from this round’s key is merged in. AES-128 repeats the round 10 times.',
    ],
    svg: () => {
      let cells = '';
      const hue = (r, c, k) => ((r * 53 + c * 97 + k * 71) % 300) + 190;
      const grid = (ox, k, label) => {
        let s = '';
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s += `<rect x="${ox + c * 34}" y="${120 + r * 34}" width="30" height="30" rx="6" fill="hsl(${hue(r, (c + (k === 2 ? r : 0)) % 4, k)},60%,45%)"/>`;
        return s + t(ox + 66, 290, label, { size: 13, fill: C.dim });
      };
      cells += grid(30, 0, 'Start') + grid(220, 1, '1. Swap') + grid(410, 2, '2. Shift rows') + grid(600, 3, '3. Mix + 4. Add key');
      return svg(`${cells}${t(400, 70, 'One AES round on the 16-byte state (colour = byte value)', { size: 15, weight: 400 })}${t(400, 340, '×10 rounds → thoroughly scrambled', { size: 14, fill: C.acc })}`, 'Four 4-by-4 grids of coloured blocks showing one AES round: swap, shift rows, mix columns and add the round key.');
    },
  },
  dh: {
    captions: [
      'Alice and Bob agree on a starting colour, out in the open. Eve gets a copy too.',
      'Each secretly picks their own colour. These never leave home.',
      'Each mixes a drop of their secret into the shared colour.',
      'They swap mixtures across the open channel. Eve copies both as they pass.',
      'Each adds their own secret to the mixture they received, and both get exactly the same colour. Eve only has the mixtures, and un-mixing paint is practically impossible.',
    ],
    svg: () => {
      const dot = (x, y, col, r = 18) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`;
      return svg(
        `${alice(80, 340)}${bob(720, 340)}${eve(400, 345)}${t(80, 380, 'Alice', { size: 13 })}${t(720, 380, 'Bob', { size: 13 })}${t(400, 385, 'Eve sees: yellow, orange, teal', { size: 13, fill: C.eve })}
        ${t(400, 40, 'Public colour', { size: 13, fill: C.dim })}${dot(400, 70, '#f4d24a')}
        ${dot(120, 140, '#f4d24a')}${t(165, 145, '+', { size: 22 })}${dot(210, 140, '#e5405e')}${t(210, 180, 'secret', { size: 12, fill: C.dim })}${t(255, 145, '=', { size: 22 })}${dot(300, 140, '#ec8a52')}
        ${dot(680, 140, '#f4d24a')}${t(635, 145, '+', { size: 22 })}${dot(590, 140, '#3b7de8')}${t(590, 180, 'secret', { size: 12, fill: C.dim })}${t(545, 145, '=', { size: 22 })}${dot(500, 140, '#8fae91')}
        <path d="M300 165 Q400 230 500 165" fill="none" stroke="${C.dim}" stroke-dasharray="5 5"/><path d="M500 115 Q400 50 300 115" fill="none" stroke="${C.dim}" stroke-dasharray="5 5"/>
        ${t(400, 225, 'swap mixtures', { size: 12, fill: C.dim })}
        ${dot(200, 270, '#a36a62', 26)}${dot(600, 270, '#a36a62', 26)}${t(400, 276, '← same final colour →', { size: 14, fill: C.bob })}`,
        'Paint mixing: a public yellow plus Alice’s secret red makes orange; plus Bob’s secret blue makes teal. They swap mixtures, add their own secret, and both get the same brown. Eve sees only yellow, orange and teal.'
      );
    },
  },
  padlock: {
    captions: [
      'Bob makes a padlock and hands out open copies to anyone who asks. That open padlock is his public key.',
      'Alice puts her message in a box and snaps Bob’s padlock shut. Anyone can lock it; no key needed.',
      'Eve grabs the box. She has a copy of the open padlock too, but no key that opens it.',
      'Only Bob’s private key fits. It turns, the lock springs open, and Bob reads the message.',
    ],
    svg: () =>
      svg(
        `<g transform="translate(120 120)"><path d="M20 60 V20 a40 40 0 0 1 80 0 V35" fill="none" stroke="#c9d0e6" stroke-width="12"/><rect x="0" y="60" width="120" height="100" rx="16" fill="#d9a63a"/>${t(60, 195, 'Public key: open padlock', { size: 13 })}</g>
        <g transform="translate(340 120)"><path d="M20 60 V20 a40 40 0 0 1 80 0 V60" fill="none" stroke="#c9d0e6" stroke-width="12"/><rect x="0" y="60" width="120" height="100" rx="16" fill="#d9a63a"/>${t(60, 195, 'Anyone can snap it shut', { size: 13 })}</g>
        <g transform="translate(560 140)"><circle cx="30" cy="40" r="22" fill="none" stroke="${C.bob}" stroke-width="10"/><rect x="50" y="35" width="90" height="10" fill="${C.bob}"/><rect x="115" y="45" width="10" height="20" fill="${C.bob}"/><rect x="130" y="45" width="10" height="14" fill="${C.bob}"/>${t(80, 175, 'Private key: only Bob has it', { size: 13 })}</g>`,
        'An open padlock labelled public key, the same padlock closed, and a key labelled private key that only Bob holds.'
      ),
  },
  hash: {
    captions: [
      'Your text drops into the hash function.',
      'Out comes a fixed-size fingerprint: 256 tiny switches, each on or off. Same text, same fingerprint, every time.',
      'Change just one character and about half of the 256 switches flip, with no pattern to follow. (Try it with the live demo below: the grid there updates as you type.)',
      'And there’s no way back. You can’t recover the text from its fingerprint.',
    ],
    svg: () =>
      svg(
        `${defs}<path d="M80 80 L220 80 L170 180 L130 180 Z" fill="#8fa2e0" opacity="0.35" stroke="#8fa2e0"/>${t(150, 60, 'text in', { size: 13 })}${t(150, 210, 'SHA-256', { size: 13, fill: C.dim })}
        ${arrow(180, 200, 330, 200, C.acc, 3)}
        ${Array.from({ length: 64 }, (_, i) => `<rect x="${350 + (i % 16) * 24}" y="${110 + Math.floor(i / 16) * 46 + ((i * 7) % 3 ? 20 : 0)}" width="16" height="${(i * 7) % 3 ? 14 : 34}" rx="3" fill="${(i * 7) % 3 ? '#3a4777' : C.acc}"/>`).join('')}
        ${t(540, 330, '256 bits (64 shown): tall = 1, short = 0', { size: 13, fill: C.dim })}
        <path d="M330 260 Q250 300 200 240" fill="none" stroke="${C.eve}" stroke-width="3"/>${t(250, 330, '✗ no way back', { size: 14, fill: C.eve })}`,
        'Text goes into a funnel labelled SHA-256 and comes out as a row of 256 on/off bars. A red arrow trying to go back is blocked.'
      ),
  },
  signature: {
    captions: [
      'Alice writes a promise: “I, Alice, promise to pay Bob £10 on Friday.”',
      'She seals it with her private key. The seal’s pattern is worked out from every word of the document.',
      'Bob checks the seal using Alice’s public key. It matches: the document really is from Alice, and unchanged.',
      'Eve changes one word: £10 becomes £1000. She can’t make Alice’s seal, so the old one stays.',
      'Bob checks again. The seal no longer matches the words: it’s rejected.',
    ],
    svg: () => {
      const doc = (x, amount, ok) => `<rect x="${x}" y="70" width="200" height="250" rx="10" fill="#f4f1e8"/>${t(x + 20, 120, 'I, Alice, promise', { size: 16, fill: '#1a1d2b', anchor: 'start' })}${t(x + 20, 150, 'to pay Bob', { size: 16, fill: '#1a1d2b', anchor: 'start' })}${t(x + 20, 185, amount, { size: 22, fill: ok ? '#1a1d2b' : '#c21d42', anchor: 'start', weight: 800 })}<circle cx="${x + 150}" cy="265" r="32" fill="#b3203f"/>${ok ? '' : `<path d="M${x + 140} 232 L${x + 155} 262 L${x + 145} 298" stroke="${C.bg}" stroke-width="4" fill="none"/>`}${t(x + 100, 355, ok ? '✓ valid' : '✗ rejected', { size: 16, fill: ok ? C.bob : C.eve })}`;
      return svg(`${doc(120, '£10', true)}${doc(480, '£1000', false)}${t(400, 200, '→ Eve edits →', { size: 14, fill: C.eve })}`, 'A document reading pay Bob £10 with an intact red seal, marked valid; the same document altered to £1000 with a cracked seal, marked rejected.');
    },
  },
  lattice: {
    captions: [
      'A lattice: every point you can reach by taking whole steps along the arrows.',
      'Pick a lattice point in secret, then nudge it off by a little random noise. That’s the orange target.',
      'Puzzle: which lattice point is nearest the target? With short, square arrows, rounding finds it. With long, skewed arrows for the very same points, rounding lands on the wrong point.',
      'In 2 or 3 dimensions you can see the answer. Real schemes use hundreds of dimensions, where the number of candidate points is astronomically large.',
    ],
    svg: () => {
      let d = '';
      for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) d += `<circle cx="${80 + i * 50 + j * 10}" cy="${80 + j * 55}" r="4" fill="#c6d2ff"/>`;
      return svg(
        `${defs}${d}<line x1="190" y1="190" x2="240" y2="190" stroke="#6fd3ff" stroke-width="4"/><line x1="190" y1="190" x2="200" y2="245" stroke="#6fdc9a" stroke-width="4"/>
        <circle cx="272" cy="212" r="9" fill="#ff9a3c"/>${t(272, 240, 'target', { size: 12, fill: '#ff9a3c' })}
        <line x1="272" y1="212" x2="250" y2="190" stroke="${C.bob}" stroke-width="2"/>${t(130, 340, 'Good arrows: rounding finds the nearest point', { size: 13, fill: C.bob, anchor: 'start' })}
        ${t(610, 120, '2 dims: 49 points', { size: 15 })}${t(610, 160, '3 dims: 343 points', { size: 15 })}${t(610, 200, '500 dims: ~10^422', { size: 15, fill: C.acc })}${t(610, 240, 'No picture to look at.', { size: 13, fill: C.dim })}`,
        'A grid of lattice points with two short basis arrows and an orange target just off a point; a note that 500 dimensions gives about 10 to the 422 candidate points.'
      );
    },
  },
  merkle: {
    captions: [
      'Make a stack of one-time signing keys: the leaves at the bottom. Each one gets a fingerprint.',
      'Hash the fingerprints together in pairs, level by level…',
      '…until one fingerprint is left: the root. The root is the public key.',
      'To sign, use one leaf and attach its neighbours on the way up (the authentication path).',
      'Anyone can re-hash up the path and check they reach the root. That leaf is now spent: never reuse it.',
    ],
    svg: () => {
      let s = '';
      const X = (L, i) => 400 + (i - (2 ** (3 - L) - 1) / 2) * 85 * 2 ** L;
      const Y = [320, 230, 140, 60];
      for (let L = 0; L < 3; L++) for (let i = 0; i < 2 ** (3 - L); i++) s += `<line x1="${X(L, i)}" y1="${Y[L]}" x2="${X(L + 1, i >> 1)}" y2="${Y[L + 1]}" stroke="${[0, 1, 2].includes(L) && i === [2, 1, 0][L] ? C.acc : C.dim}" stroke-width="2"/>`;
      const path = [[0, 2], [1, 1], [2, 0], [3, 0]];
      const sib = [[0, 3], [1, 0], [2, 1]];
      for (let L = 0; L < 4; L++)
        for (let i = 0; i < 2 ** (3 - L); i++) {
          const col = sib.some(([a, b]) => a === L && b === i) ? C.bob : L === 3 ? C.acc : path.some(([a, b]) => a === L && b === i) ? '#ffd27a' : L === 0 ? '#8fb4ff' : '#5d6ab0';
          s += `<rect x="${X(L, i) - 18}" y="${Y[L] - 18}" width="36" height="36" rx="8" fill="${col}"/>`;
        }
      return svg(`${s}${t(400, 30, 'Root = public key', { size: 13, fill: C.acc })}${t(400, 380, 'Signing with key 3: green = authentication path', { size: 13, fill: C.bob })}`, 'A binary tree of eight leaves hashing up to a root. Leaf 3 is highlighted with its sibling nodes in green forming the authentication path to the root.');
    },
  },
  quantum: {
    captions: [
      'An ordinary bit is a switch: off (0) or on (1).',
      'A qubit is like an arrow that can point anywhere on a sphere: a blend of 0 and 1, until you look.',
      'Measure it and it snaps to a plain 0 or 1.',
      'Today’s cryptography on a shelf.',
      'A large quantum computer would break RSA and elliptic curves (Shor), weaken AES-128 (Grover), and leave AES-256, SHA-256 and the post-quantum standards standing.',
    ],
    svg: () => {
      const tok = [['RSA', C.eve, '✗ broken'], ['ECC', C.eve, '✗ broken'], ['AES-128', C.acc, '~ weakened'], ['AES-256', C.bob, '✓'], ['SHA-256', C.bob, '✓'], ['ML-KEM', C.bob, '✓'], ['ML-DSA', C.bob, '✓'], ['SLH-DSA', C.bob, '✓']];
      return svg(
        `<rect x="80" y="40" width="60" height="90" rx="10" fill="#2b3460"/>${t(110, 150, 'bit: 0 or 1', { size: 13 })}
        <circle cx="320" cy="85" r="50" fill="none" stroke="#8fb4ff"/><ellipse cx="320" cy="85" rx="50" ry="14" fill="none" stroke="#8fb4ff" opacity="0.6"/><line x1="320" y1="85" x2="352" y2="52" stroke="${C.acc}" stroke-width="4"/>${t(320, 155, 'qubit: a blend', { size: 13 })}
        ${tok.map(([n, col, f], k) => `<rect x="${40 + k * 92}" y="230" width="80" height="60" rx="10" fill="#e9e4d6" stroke="${col}" stroke-width="4"/>${t(80 + k * 92, 266, n, { size: 13, fill: C.bg, weight: 800 })}${t(80 + k * 92, 315, f, { size: 12, fill: col })}`).join('')}
        <rect x="30" y="292" width="740" height="8" rx="4" fill="#3a2f55"/>`,
        'A classical bit as a switch, a qubit as an arrow on a sphere, and a shelf of algorithms: RSA and ECC broken, AES-128 weakened, AES-256, SHA-256, ML-KEM, ML-DSA and SLH-DSA still standing.'
      );
    },
  },
  timeline: {
    captions: ['The 3D journey is not shown. Use the list view of the timeline, which has every event.'],
    svg: () => svg(`${t(400, 200, 'Showing the list view of the timeline below.', { size: 16, weight: 400 })}`, 'Timeline list view notice', 400),
  },
};
