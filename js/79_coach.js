// =========================================================================
// 79. WHAT GOT THROUGH (2026-12-30): one line on the end screen that says which enemy cost the castle the most and what
// answers it, so the next try starts with an idea instead of a guess. Counts real damage at the gate (`leak`, engine).
// After a loss also: gold left unspent, or full towers without a path. Text only. `?coach=0` = off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || /[?&]coach=0\b/.test(location.search)) return;
  const P = GameEngine.prototype, F = n => Math.round(n).toLocaleString('en-US');
  const TIP = {
    shield: ['נושאי המגן', 'הם חוסמים חץ וקסם מלפנים. תפגע בהם בפיצוץ, מהגב או עם המלך.'],
    runner: ['הרצים', 'הם מתחמקים מחיצים. תאט אותם בכפור, ואז פיצוץ תופס את כולם.'],
    soldier: ['הלוחמים', 'הם פשוט הרבה. מגדל שפוגע באזור שווה יותר מעוד חץ.'],
    sapper: ['החבלנים', 'אחד מהם בשער כואב כמו ארבעה לוחמים. תשמור להם את המטאור, רחוק מהטירה.'],
    boss: ['הענקים', 'תשמור להם את ההקפאה. צלף או קללה מורידים אותם מהר.']
  };
  P.coachLine = function (win) {
    const L = this.leak || {}, all = Object.values(L).reduce((a, b) => a + b, 0), top = Object.keys(L).sort((a, b) => L[b] - L[a])[0], out = [];
    if (top && TIP[top] && all > 0) out.push(`<b>${TIP[top][0]} עשו ${Math.round(100 * L[top] / all)}% מהנזק לטירה.</b> ${TIP[top][1]}`);
    if (!win && this.coins >= 120) {
      const free = typeof TowerPaths !== 'undefined' ? this.pads.filter(p => TowerPaths.open(p)).length : 0;
      out.push(free ? `נשארו לך ${F(this.coins)} זהב ו־${free === 1 ? 'מגדל מלא אחד' : free + ' מגדלים מלאים'} בלי דרך.` : `נשארו לך ${F(this.coins)} זהב שלא הוצאת.`);
    }
    return out.join('<br>');
  };
  const st = document.createElement('style'); st.textContent = '.ke-coach{margin:10px 2px 12px;padding:9px 12px;border-radius:12px;background:rgba(91,62,34,.12);color:#4a3420;font-size:14px;line-height:1.45;text-align:right}.ke-coach b{color:#8a2d12}'; document.head.appendChild(st);
  const base = P.showEndOverlay;
  P.showEndOverlay = function (win) {
    const r = base.apply(this, arguments), at = document.querySelector('#ks-end .ke-parts'); if (!at) return r;
    let el = document.querySelector('#ks-end .ke-coach'); if (!el) { el = document.createElement('div'); el.className = 'ke-coach'; at.parentNode.insertBefore(el, at.nextSibling); }
    const h = this.endlessMode ? '' : this.coachLine(win); el.innerHTML = h; el.style.display = h ? '' : 'none';
    return r;
  };
  const reset = P.resetGame; P.resetGame = function () { this.leak = {}; return reset.apply(this, arguments); };
})();
