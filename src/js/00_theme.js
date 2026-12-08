// ===== 00_theme.js =====
// ---------- colour theme: "Navy, Cream & Tangerine" (one place for UI / HUD / menu / title colours) ----------
// Fighter identity colours (each character's own colour in 03b_chars.js) are NOT theme colours.
const THEME = {
  bg: '#0e1726', panel: '#15223a', panel2: '#1e2e4a', line: '#2d4064',
  text: '#f5ecd9', muted: '#a8b3c4',
  accent: '#f28c28',   // tangerine
  silver: '#f5ecd9',   // warm cream highlight
  p1: '#e5484d',       // player 1 coral red
  p2: '#2bb3a3',       // player 2 teal
  energy: '#ffc94a',   // meters / ultimate gold
};
const themeHex = k => parseInt(THEME[k].slice(1), 16); // e.g. new THREE.Color(themeHex('p1'))
