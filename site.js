// folders: hover opens on desktop, tap toggles on touch; videos play only while open
const folders = document.querySelectorAll('[data-folder]');
const touch = matchMedia('(hover: none)').matches;

function setVideos(f, on) {
  f.querySelectorAll('video').forEach(v => {
    if (on) { v.preload = 'auto'; v.play().catch(() => {}); }
    else { v.pause(); }
  });
}

folders.forEach(f => {
  f.addEventListener('mouseenter', () => setVideos(f, true));
  f.addEventListener('mouseleave', () => { if (!f.classList.contains('open')) setVideos(f, false); });
  f.addEventListener('focus', () => setVideos(f, true));
  f.addEventListener('click', e => {
    if (!touch) return;
    if (!f.classList.contains('open')) {
      e.preventDefault();
      folders.forEach(o => { if (o !== f) { o.classList.remove('open'); setVideos(o, false); } });
      f.classList.add('open');
      setVideos(f, true);
    }
  });
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== f) return;
      e.preventDefault();
      f.classList.toggle('open');
      setVideos(f, f.classList.contains('open'));
    }
  });
});

// on phones, the hero folder opens itself once so people see the move
if (touch) {
  const big = document.querySelector('.folder.big');
  if (big) setTimeout(() => big.classList.add('open'), 1400);
}

// delhi clock
const clock = document.querySelector('[data-clock]');
function tickClock() {
  if (!clock) return;
  const t = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date());
  clock.textContent = 'delhi ' + t;
}
tickClock(); setInterval(tickClock, 20000);

// count up the draftly numbers once, when they come into view
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const counters = document.querySelectorAll('[data-count]');
if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target; io.unobserve(el);
      const end = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      const t0 = performance.now(), dur = 1400;
      const step = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = pre + Math.round(end * e) + suf;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: .4 });
  counters.forEach(c => io.observe(c));
}

// automations: a working demo. type a dm or comment, watch it go through the rules and come back as a reply
const demo = document.querySelector('[data-demo]');
if (demo) {
  const thread = demo.querySelector('[data-thread]');
  const flow = demo.querySelector('[data-flow]');
  const form = demo.querySelector('[data-compose]');
  const input = form.querySelector('input');
  const sendBtn = form.querySelector('button');
  const slot = n => flow.querySelector(`[data-slot="${n}"]`);
  const node = n => flow.querySelector(`[data-node="${n}"]`);
  const pipe = n => flow.querySelector(`[data-pipe="${n}"]`);
  const meter = flow.querySelector('[data-meter]');
  const kind = flow.querySelector('[data-kind]');
  let mode = 'dm', busy = false, handled = 0, auto = true;
  const handles = ['@riya.k', '@dev.builds', '@studio.mira', '@ananya_s', '@kabir.eats', '@the.tara'];

  // the rules: first match wins. anything a bot could get wrong goes to a human.
  const rules = [
    { id: 'complaint', re: /(broken|damag|refund|cancel|wrong|late|not (received|delivered)|worst|scam|complain|angry|issue|problem|custom|wedding|bulk)/,
      out: 'hold', intent: 'complaint / custom', conf: 0,
      reply: () => 'held for you. this one needs a real person, so no bot reply went out.' },
    { id: 'price', re: /(price|pricing|cost|rate|kitna|kitne|charges|how much|₹|\brs\b|fees?)/,
      out: m => m === 'comment' ? 'dm' : 'reply', intent: 'price', conf: 94,
      reply: m => m === 'comment' ? 'sent you the price list in dms!' : 'hey! here’s the full price list → yourbrand.in/prices. want help picking one?' },
    { id: 'link', re: /(setup|link|guide|send|pdf|template|free|info)/,
      out: 'dm', intent: 'wants the link', conf: 97,
      reply: m => m === 'comment' ? 'check your dms 👀 link’s there.' : 'here you go → yourbrand.in/setup. shout if you get stuck.' },
    { id: 'collab', re: /(collab|partner|\bpr\b|sponsor|ugc|brand deal|work with|influencer)/,
      out: 'reply', intent: 'collab request', conf: 91,
      reply: () => 'love that! drop your details here → yourbrand.in/collab and the team replies within 24h.' },
    { id: 'faq', re: /(ship|deliver|cod|open|timing|hours|where|location|size|stock|available|return)/,
      out: 'reply', intent: 'faq', conf: 88,
      reply: () => 'we ship pan-india in 3–5 days, cod available. anything else?' },
    { id: 'love', re: /(love|amazing|fire|great|nice|wow|good|best|❤|🔥|😍)/,
      out: 'reply', intent: 'compliment', conf: 90,
      reply: () => 'thank youuu, this made our day 🤍' },
    { id: 'hi', re: /^(hi+|hello|hey+|hii+|yo|namaste)\b/,
      out: 'reply', intent: 'greeting', conf: 86,
      reply: () => 'hey! what can we help with: prices, collabs or an order?' },
  ];
  const fallback = { id: 'unsure', out: 'hold', intent: 'unclear', conf: 0,
    reply: () => 'not sure what this one wants, so it’s held for you. never guessed.' };

  const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
  const bubble = (cls, text, meta) => {
    const li = document.createElement('li');
    li.className = 'msg ' + cls;
    if (cls === 'typing') li.innerHTML = '<i></i><i></i><i></i>';
    else {
      li.innerHTML = '<small></small><span></span>';
      li.querySelector('small').textContent = meta;
      li.querySelector('span').textContent = text;
    }
    thread.appendChild(li);
    while (thread.children.length > 9) thread.removeChild(thread.firstChild);
    return li;
  };
  const light = (el, on = true) => el && el.classList.toggle('lit', on);
  const go = p => { p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); };
  const setMode = m => {
    mode = m;
    demo.querySelectorAll('[data-mode]').forEach(b => { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    input.placeholder = m === 'dm' ? 'type a dm…' : 'type a comment…';
    kind.textContent = m;
  };

  async function run(text, m = mode) {
    if (!text.trim()) return;
    busy = true; setMode(m);
    const t = text.trim().toLowerCase();
    const rule = rules.find(r => r.re.test(t)) || fallback;
    const out = typeof rule.out === 'function' ? rule.out(m) : rule.out;
    const who = handles[handled % handles.length];
    const t0 = performance.now();

    flow.classList.remove('run');
    flow.querySelectorAll('.lit').forEach(n => light(n, false));
    meter.style.width = '0';
    bubble('inb', text.trim(), `${m} · ${who}`);
    light(node('in')); slot('in').textContent = `“${text.trim()}”`;
    await wait(450); go(pipe(1));
    await wait(400); light(node('in'), false); light(node('brain'));
    slot('brain').textContent = 'reading… keywords · intent · tone';
    await wait(650);
    meter.style.width = rule.conf ? rule.conf + '%' : '18%';
    slot('brain').textContent = rule.conf ? `intent: ${rule.intent} · ${rule.conf}% sure` : `intent: ${rule.intent} · not sure`;
    await wait(500); go(pipe(2));
    await wait(350); light(node('brain'), false); flow.classList.add('run'); light(node(out));
    const typing = out !== 'hold' ? bubble('typing') : null;
    await wait(out !== 'hold' ? 700 : 300);
    typing && typing.remove();
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const label = out === 'hold' ? 'held · flagged for you' : out === 'dm' ? `${m === 'comment' ? 'comment → dm' : 'dm'} · ${secs}s` : `auto-reply · ${secs}s`;
    bubble(out === 'hold' ? 'held' : 'outb', rule.reply(m), label);
    handled++;
    slot('log').textContent = `${handled} handled · last: ${out === 'hold' ? 'held for a human' : 'replied in ' + secs + 's'}`;
    await wait(900);
    busy = false;
  }
  let chain = Promise.resolve();
  const send = (text, m) => { chain = chain.then(() => run(text, m)); };

  form.addEventListener('submit', e => { e.preventDefault(); auto = false; send(input.value, mode); input.value = ''; });
  input.addEventListener('focus', () => { auto = false; });
  demo.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { auto = false; setMode(b.dataset.mode); }));
  demo.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => { auto = false; send(b.dataset.say, b.dataset.m); }));

  // until someone tries it, it plays itself while on screen
  const script = [['price kya hai?', 'dm'], ['setup', 'comment'], ['do you guys do collabs?', 'dm'], ['can i get this customised for my wedding?', 'dm'], ['this is so good 🔥', 'comment']];
  let k = 0, timer = null;
  const tick = () => { if (!auto) { clearInterval(timer); timer = null; return; } if (busy) return; const [s, m] = script[k++ % script.length]; send(s, m); };
  new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting && auto && !timer) { tick(); timer = setInterval(tick, 4600); }
    else if (!e.isIntersecting && timer) { clearInterval(timer); timer = null; }
  }), { threshold: .3 }).observe(demo);
}

// about collage: the logos and cutouts move at different depths with the mouse
const collage = document.querySelector('[data-collage]');
if (collage && !reduce && !touch) {
  collage.addEventListener('pointermove', e => {
    const r = collage.getBoundingClientRect();
    collage.style.setProperty('--px', (((e.clientX - r.left) / r.width - .5) * 22).toFixed(1));
    collage.style.setProperty('--py', (((e.clientY - r.top) / r.height - .5) * 22).toFixed(1));
  });
  collage.addEventListener('pointerleave', () => { collage.style.setProperty('--px', 0); collage.style.setProperty('--py', 0); });
}

// glass keys drift a little with the mouse
if (!reduce && !touch) {
  const keys = document.querySelectorAll('.key');
  addEventListener('pointermove', e => {
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    keys.forEach((k, n) => {
      const d = (n % 2 ? -1 : 1) * (14 + n * 4);
      k.style.setProperty('--mx', (x * d).toFixed(1) + 'px');
      k.style.setProperty('--my', (y * d).toFixed(1) + 'px');
    });
  }, { passive: true });
}

// ramen ticket machine: pick services, the ticket writes the email
(() => {
  const box = document.querySelector('[data-ramen]'); if (!box) return;
  const list = box.querySelector('[data-list]'), go = box.querySelector('[data-go]'), no = box.querySelector('[data-no]');
  const btns = [...box.querySelectorAll('[data-item]')];
  let n = 1;
  const render = () => {
    const picked = btns.filter(b => b.classList.contains('on')).map(b => b.dataset.item);
    list.innerHTML = picked.length ? picked.map(p => `<li>${p}</li>`).join('') : '<li class="tk-empty">press a button. any button.</li>';
    const subj = picked.length ? 'ramen order: ' + picked.join(' + ') : 'ramen order';
    const body = 'hi aastha,\n\ni\'d like to order: ' + (picked.join(', ') || '...') + '\n\nbrand / account:\nwhat we need:\ntimeline:\n';
    go.href = 'mailto:aastharajputwork@gmail.com?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
  };
  btns.forEach(b => b.addEventListener('click', () => {
    if (b.classList.contains('rm-all')) { const on = !b.classList.contains('on'); btns.forEach(x => x.classList.toggle('on', on)); }
    else { b.classList.toggle('on'); box.querySelector('.rm-all').classList.toggle('on', btns.filter(x => !x.classList.contains('rm-all')).every(x => x.classList.contains('on'))); }
    b.setAttribute('aria-pressed', b.classList.contains('on'));
    no.textContent = String(++n).padStart(3, '0');
    render();
  }));
  btns.forEach(b => b.setAttribute('aria-pressed', 'false'));
  render();
})();
