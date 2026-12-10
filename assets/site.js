(() => {
  'use strict';
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.querySelector('.theme-toggle');
  const syncThemeLabel = () => {
    const light = root.dataset.theme !== 'dark';
    toggle.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    document.querySelector('meta[name="theme-color"]').content = light ? '#f0f9fc' : '#193044';
  };
  syncThemeLabel();
  toggle.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('heyao-theme-v2', root.dataset.theme); } catch (_) { /* Storage can be disabled. */ }
    syncThemeLabel();
  });

  const sections = [...document.querySelectorAll('main > section')];
  const navLinks = [...document.querySelectorAll('.nav-links a')];
  let scrollQueued = false;
  const updateNavigation = () => {
    let active = sections[0];
    const activationLine = Math.max(150, Math.min(240, window.innerHeight * .25));
    for (const section of sections) if (section.getBoundingClientRect().top <= activationLine) active = section;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) active = sections[sections.length - 1];
    for (const link of navLinks) {
      if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    scrollQueued = false;
  };
  addEventListener('scroll', () => {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(updateNavigation); }
  }, { passive: true });
  addEventListener('resize', updateNavigation, { passive: true });
  updateNavigation();

  if ('IntersectionObserver' in window && !motion.matches) {
    const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.remove('is-pending'); revealObserver.unobserve(entry.target); }
    }), { threshold: .06 });
    sections.forEach(section => { section.classList.add('reveal', 'is-pending'); revealObserver.observe(section); });
    motion.addEventListener('change', event => {
      if (event.matches) { sections.forEach(section => section.classList.remove('is-pending')); revealObserver.disconnect(); }
    });
  }

  const dialog = document.querySelector('.image-dialog');
  const preview = dialog.querySelector('img');
  const caption = dialog.querySelector('p');
  let scrollBeforeDialog = '';
  document.querySelectorAll('.project-gallery img').forEach(img => {
    img.loading = 'lazy';
    img.decoding = 'async';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'image-zoom';
    button.setAttribute('aria-label', 'Enlarge ' + img.alt);
    img.replaceWith(button);
    button.append(img);
    button.addEventListener('click', () => {
      if (typeof dialog.showModal !== 'function') { window.open(img.src, '_blank', 'noopener'); return; }
      preview.src = img.src;
      preview.alt = img.alt;
      caption.textContent = img.alt;
      scrollBeforeDialog = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      dialog.showModal();
    });
  });
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.body.style.overflow = scrollBeforeDialog;
    requestAnimationFrame(updateNavigation);
  });

  const canvas = document.querySelector('#network-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const header = document.querySelector('header');
  let width = 0, height = 0, nodes = [], edges = [], frame = 0, lastPaint = 0, visible = true;
  const pointer = { x: -1000, y: -1000 };
  let pulses = [];
  let previousNearest = -1;
  let lastPulse = -1000;
  let seed = 71;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const setup = () => {
    width = header.clientWidth;
    height = header.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    seed = 71;
    const count = width < 600 ? 26 : 52;
    nodes = Array.from({ length: count }, (_, i) => ({
      x: (width < 600 ? .06 : .32) * width + random() * width * (width < 600 ? .9 : .65),
      y: 26 + random() * (height - 52), phase: random() * Math.PI * 2,
      r: i % 7 === 0 ? 3 : 1.6,
    }));
    edges = [];
    const seen = new Set();
    nodes.forEach((node, i) => {
      nodes.map((n, j) => ({ j, d: Math.hypot(n.x - node.x, n.y - node.y) }))
        .filter(n => n.j !== i).sort((a, b) => a.d - b.d).slice(0, 3).forEach(({ j }) => {
          const key = [Math.min(i, j), Math.max(i, j)].join(':');
          if (!seen.has(key)) { seen.add(key); edges.push([i, j]); }
        });
    });
    pulses = [];
    previousNearest = -1;
    draw(performance.now());
  };
  const draw = now => {
    ctx.clearRect(0, 0, width, height);
    const light = root.dataset.theme !== 'dark';
    const colors = light
      ? { hot: 'rgba(20,125,151,.60)', edge: 'rgba(56,123,150,.20)', packet: 'rgba(16,130,153,.8)', glow: 'rgba(30,147,165,.35)', pulse: '#197f98', nearest: '#136d87', hub: '#258da1', node: '#6a9cad', ring: 'rgba(20,125,151,.20)' }
      : { hot: 'rgba(148,221,229,.65)', edge: 'rgba(119,183,204,.22)', packet: 'rgba(173,236,236,.85)', glow: 'rgba(148,221,229,.5)', pulse: '#e2ffff', nearest: '#ccffff', hub: '#94dde5', node: '#83afc1', ring: 'rgba(148,221,229,.23)' };
    const time = motion.matches ? 0 : now * .00015;
    const positions = nodes.map(n => ({ x: n.x + Math.sin(time + n.phase) * 7, y: n.y + Math.cos(time * .7 + n.phase) * 9 }));
    let nearest = -1, nearestDistance = 130;
    positions.forEach((n, i) => { const d = Math.hypot(pointer.x - n.x, pointer.y - n.y); if (d < nearestDistance) { nearest = i; nearestDistance = d; } });
    if (!motion.matches && nearest !== -1 && (nearest !== previousNearest || now - lastPulse > 1100)) {
      let previous = -1, current = nearest;
      for (let hop = 0; hop < 4; hop++) {
        const candidates = edges.filter(e => e.includes(current)).map(e => e[0] === current ? e[1] : e[0]).filter(i => i !== previous);
        if (!candidates.length) break;
        const next = candidates[Math.floor(random() * candidates.length)];
        pulses.push({ a: current, b: next, start: now + hop * 480, duration: 600 });
        previous = current; current = next;
      }
      lastPulse = now;
    }
    previousNearest = nearest;
    edges.forEach(([a, b], i) => {
      const hot = a === nearest || b === nearest;
      ctx.beginPath(); ctx.moveTo(positions[a].x, positions[a].y); ctx.lineTo(positions[b].x, positions[b].y);
      ctx.strokeStyle = hot ? colors.hot : colors.edge;
      ctx.lineWidth = hot ? 1.3 : .7; ctx.stroke();
      if (!motion.matches && i % 9 === 0) {
        const t = ((now * .00012 + i * .137) % 1);
        const x = positions[a].x + (positions[b].x - positions[a].x) * t;
        const y = positions[a].y + (positions[b].y - positions[a].y) * t;
        ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fillStyle = colors.packet; ctx.fill();
      }
    });
    pulses = pulses.filter(p => now < p.start + p.duration);
    pulses.forEach(p => {
      if (now < p.start) return;
      const t = (now - p.start) / p.duration, a = positions[p.a], b = positions[p.b];
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
      glow.addColorStop(0, colors.glow); glow.addColorStop(1, 'rgba(101,228,220,0)');
      ctx.fillStyle = glow; ctx.fillRect(x - 16, y - 16, 32, 32);
      ctx.beginPath(); ctx.arc(x, y, 2.7, 0, Math.PI * 2); ctx.fillStyle = colors.pulse; ctx.fill();
    });
    positions.forEach((n, i) => {
      ctx.beginPath(); ctx.arc(n.x, n.y, nodes[i].r + (i === nearest ? 1.7 : 0), 0, Math.PI * 2);
      ctx.fillStyle = i === nearest ? colors.nearest : (i % 7 === 0 ? colors.hub : colors.node); ctx.fill();
      if (i % 7 === 0) { ctx.beginPath(); ctx.arc(n.x, n.y, 9, 0, Math.PI * 2); ctx.strokeStyle = colors.ring; ctx.lineWidth = .8; ctx.stroke(); }
    });
  };
  const animate = now => {
    frame = 0;
    if (!visible || document.hidden || motion.matches) return;
    if (now - lastPaint >= 32) { draw(now); lastPaint = now; }
    frame = requestAnimationFrame(animate);
  };
  const resume = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!motion.matches && visible && !document.hidden) frame = requestAnimationFrame(animate);
    else draw(performance.now());
  };
  header.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const bounds = header.getBoundingClientRect();
    pointer.x = event.clientX - bounds.left; pointer.y = event.clientY - bounds.top;
  }, { passive: true });
  header.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1000; });
  if ('ResizeObserver' in window) new ResizeObserver(setup).observe(header);
  else addEventListener('resize', setup, { passive: true });
  if ('IntersectionObserver' in window) new IntersectionObserver(entries => { visible = entries[0].isIntersecting; resume(); }).observe(header);
  document.addEventListener('visibilitychange', resume);
  motion.addEventListener('change', resume);
  new MutationObserver(() => draw(performance.now())).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  setup(); resume();
})();
