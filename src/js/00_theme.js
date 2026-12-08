// ===== 00_theme.js =====
// ---------- colour theme: "Crimson & Steel" (one place for UI / HUD / menu / title colours) ----------
// Fighter identity colours (each character's own colour in 03b_chars.js) are NOT theme colours.
const THEME = {
  bg: '#121014', panel: '#1d1a20', panel2: '#2a252d', line: '#3a3340',
  text: '#f3efe8', muted: '#b3aaa0',
  accent: '#d7263d',   // crimson
  silver: '#e8e1d4',   // warm silver highlight
  p1: '#e63946',       // player 1 red
  p2: '#2ec4b6',       // player 2 teal
  energy: '#f4a259',   // meters / ultimate amber
};
const themeHex = k => parseInt(THEME[k].slice(1), 16); // e.g. new THREE.Color(themeHex('p1'))
