// =========================================================================
// 13. IMPROVEMENT REQUESTS — players send ideas to a Supabase table.
// The publishable key can only INSERT (row level security: no read, update or delete).
// =========================================================================
const FeedbackBox = {
  url: 'https://upyoqgwlpxrhevsrqeul.supabase.co/rest/v1/improvement_requests',
  key: 'sb_publishable_3cq9voWCoyTez9N7Kp0mPg_QncJs46D',
  MIN_GAP_MS: 60 * 1000,   // one request a minute
  MAX_PER_DAY: 5,

  init() {
    this.overlay = document.getElementById('feedback-overlay');
    if (!this.overlay) return;
    this.textEl = document.getElementById('feedback-text');
    this.nameEl = document.getElementById('feedback-name');
    this.statusEl = document.getElementById('feedback-status');
    this.sendBtn = document.getElementById('feedback-send-btn');
    document.querySelectorAll('.feedback-open-btn').forEach(b => b.addEventListener('click', () => this.open()));
    document.getElementById('feedback-close-btn').addEventListener('click', () => this.close());
    this.sendBtn.addEventListener('click', () => this.send());
    try { this.nameEl.value = localStorage.getItem('kingshot_feedback_name') || ''; } catch (_) {}
  },

  open() { this.setStatus(''); this.overlay.classList.remove('hidden'); this.textEl.focus(); },
  close() { this.overlay.classList.add('hidden'); },
  setStatus(msg, kind = '') { this.statusEl.textContent = msg; this.statusEl.className = 'feedback-status ' + kind; },

  history() {
    try { return JSON.parse(localStorage.getItem('kingshot_feedback_sent') || '[]'); } catch (_) { return []; }
  },

  async send() {
    const text = this.textEl.value.trim();
    const name = this.nameEl.value.trim().slice(0, 60);
    if (text.length < 3) return this.setStatus('כתוב קצת יותר 🙂', 'err');
    const now = Date.now();
    const sent = this.history().filter(t => now - t < 24 * 3600 * 1000);
    if (sent.length && now - sent[sent.length - 1] < this.MIN_GAP_MS) return this.setStatus('רגע, אפשר לשלוח בקשה אחת בדקה.', 'err');
    if (sent.length >= this.MAX_PER_DAY) return this.setStatus('הגעת ל־5 בקשות היום. תודה! אפשר שוב מחר.', 'err');
    this.sendBtn.disabled = true;
    this.setStatus('שולח...');
    try {
      const badge = document.getElementById('map-name-badge');
      const mapId = badge ? badge.textContent.slice(0, 60) : null;
      const res = await fetch(this.url, {
        method: 'POST',
        headers: { apikey: this.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ text: text.slice(0, 1000), name: name || null, map_id: mapId })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      sent.push(now);
      try {
        localStorage.setItem('kingshot_feedback_sent', JSON.stringify(sent));
        localStorage.setItem('kingshot_feedback_name', name);
      } catch (_) {}
      this.textEl.value = '';
      this.setStatus('נשלח! תודה, זה עובר ישר למפתח.', 'ok');
    } catch (err) {
      this.setStatus('לא הצלחתי לשלוח כרגע. נסה שוב עוד מעט.', 'err');
    } finally {
      this.sendBtn.disabled = false;
    }
  }
};

FeedbackBox.init();
