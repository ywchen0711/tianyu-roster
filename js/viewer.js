/*
 * 天宇點將錄・像素譜 — the roster viewer.
 * Phaser 3, WebGL: every sprite sheet has a normal map, so Light2D lights it from a low sunset sun, a cool rim
 * light and every qi flash. Bloom, colour grading and a vignette finish the HD-2D look.
 * The list and info panel are plain HTML over the canvas.
 */
(() => {
  const W = 1200, H = 672, S = 3;          // canvas; the backdrop is 400x224 drawn at 3x
  const CX = 760, FY = 455, SCALE = 3.6;   // where the figure stands
  const TIERS = { A: ['資料完整', '#7fd08a'], B: ['資料部分', '#e6c46a'], C: ['依名號推想', '#d98a7a'] };
  const RATES = { idle: 8, walk: 10, attack: 13, guard: 12, hurt: 12, death: 10, victory: 8 };
  const LOOPS = ['idle', 'walk'];
  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const hex = (c) => parseInt(c.replace('#', ''), 16);

  let R = null;            // assets/roster.json
  let scene = null;
  let cur = null;          // current character entry
  let facing = 'w';        // w = facing left (the sheets as drawn), e = mirrored copy
  let auto = false, autoTimer = null;
  let faction = 'all';

  /* ---------------- the stage ---------------- */

  class Stage extends Phaser.Scene {
    constructor() { super('stage'); }

    preload() {
      this.load.image('bg', ['assets/bg.png', 'assets/bg_n.png']);
      this.load.image('thumbs', 'assets/thumbs.png');
      this.load.json('roster', 'assets/roster.json');
    }

    canvasTex(key, w, h, draw) {
      const t = this.textures.createCanvas(key, w, h);
      draw(t.getContext(), w, h);
      t.refresh();
    }

    create() {
      scene = this;
      R = this.cache.json.get('roster');
      this.canvasTex('glow', 64, 64, (c) => {
        const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      });
      this.canvasTex('shadow', 64, 16, (c) => {
        const g = c.createRadialGradient(32, 8, 0, 32, 8, 30);
        g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, 64, 16);
      });
      this.canvasTex('mist', 512, 128, (c, w, h) => {
        for (let i = 0; i < 40; i++) {
          const x = rand(0, w), y = rand(30, h - 30), r = rand(30, 70);
          const g = c.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, 'rgba(255,230,220,.18)'); g.addColorStop(1, 'rgba(255,230,220,0)');
          c.fillStyle = g; c.fillRect(0, 0, w, h);
        }
      });

      this.lights.enable().setAmbientColor(0x8c7c90);
      this.add.image(0, 0, 'bg').setOrigin(0).setScale(S).setPipeline('Light2D');
      this.sun = this.lights.addLight(1240, 40, 1700, 0xffa868, 1.25);
      this.fill = this.lights.addLight(CX - 120, FY - 60, 560, 0xffd2b0, 0.65);
      this.rim = this.lights.addLight(CX + 260, FY - 160, 480, 0x8fa8ff, 0.6);
      this.mist = this.add.tileSprite(0, 380, W, 128, 'mist').setOrigin(0).setAlpha(0.5).setDepth(3);
      this.add.particles(0, 0, 'glow', {
        x: { min: 0, max: W }, y: H + 10, lifespan: 7000, speedY: { min: -40, max: -15 }, speedX: { min: -10, max: 10 },
        scale: { start: 0.12, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffb060, 0xff7040, 0xffe0a0],
        blendMode: 'ADD', frequency: 260,
      }).setDepth(5);

      this.shadow = this.add.image(CX, FY + 4, 'shadow').setScale(3, 2.4).setDepth(9);
      this.fig = this.add.sprite(CX, FY, '__DEFAULT').setScale(SCALE).setDepth(10).setVisible(false);
      this.fig.on('animationcomplete', (a) => { if (!LOOPS.includes(a.key.split('|')[2])) this.playAnim('idle'); });

      const cam = this.cameras.main;
      if (cam.postFX) {
        cam.postFX.addBloom(0xffffff, 1, 1, 0.9, 0.5, 4);
        const cm = cam.postFX.addColorMatrix(); cm.saturate(0.12); cm.contrast(0.08, true);
        cam.postFX.addVignette(0.5, 0.5, 0.92, 0.36);
      }
      buildUI();
      const start = new URLSearchParams(location.search).get('c');
      const first = R.characters.find((c) => c.id === start && c.sheet) || R.characters.find((c) => c.sheet);
      if (first) select(first.id);
      if (new URLSearchParams(location.search).has('auto')) toggleAuto();
    }

    update(t, dt) { this.mist.tilePositionX += dt * 0.012; }

    show(ch) {
      const key = `${ch.id}_${facing}`;
      const go = () => {
        this.makeAnims(ch, key);
        this.fig.setTexture(key, 0).setVisible(true).setPipeline('Light2D');
        this.fig.setOrigin(0.5, (R.cell - 12) / R.cell);
        this.playAnim('idle');
      };
      if (this.textures.exists(key)) return go();
      const base = `assets/chars/${ch.id}${facing === 'e' ? '_e' : ''}`;
      this.load.spritesheet({ key, url: `${base}.png`, normalMap: `${base}_n.png`,
        frameConfig: { frameWidth: R.cell, frameHeight: R.cell } });
      this.load.once('complete', () => { if (cur === ch) go(); });
      this.load.start();
    }

    makeAnims(ch, key) {
      for (const [anim, info] of Object.entries(ch.sheet.anims)) {
        const k = `${key}|${anim}`;
        if (this.anims.exists(k)) continue;
        const start = info.row * ch.sheet.columns;
        this.anims.create({ key: k, frames: this.anims.generateFrameNumbers(key, { start, end: start + info.frames - 1 }),
          frameRate: RATES[anim] || 11, repeat: LOOPS.includes(anim) ? -1 : 0 });
      }
    }

    playAnim(anim) {
      const k = `${cur.id}_${facing}|${anim}`;
      if (this.anims.exists(k)) this.fig.play(k);
    }

    /* a named move: calligraphy card, the clip, then light and sparks in the move's colour */
    move(m) {
      this.playAnim(m.key);
      this.card(m.name, m.color);
      const tint = hex(m.color || '#ffd080');
      const dir = facing === 'w' ? -1 : 1;
      const x = CX + dir * 70, y = FY - 70;
      this.time.delayedCall(320, () => {
        const l = this.lights.addLight(x, y, 420, tint, 2.6);
        this.tweens.add({ targets: l, intensity: 0, duration: 900, onComplete: () => this.lights.removeLight(l) });
        const fx = m.fx || 'qi';
        if (fx === 'qi' || fx === 'throw') {
          const orb = this.add.image(x, y, 'glow').setScale(1.6).setTint(tint).setBlendMode('ADD').setDepth(20);
          const ol = this.lights.addLight(x, y, 260, tint, 2);
          this.tweens.add({ targets: [orb, ol], x: x + dir * 420, duration: 600, ease: 'Quad.In',
            onComplete: () => { orb.destroy(); this.lights.removeLight(ol); this.burst(x + dir * 420, y, tint); } });
        } else if (fx === 'rain') {
          for (let i = 0; i < 14; i++) this.time.delayedCall(i * 50, () => {
            const sx = x + dir * rand(80, 420);
            const d = this.add.image(sx, y - 260, 'glow').setScale(0.5, 1.6).setTint(tint).setBlendMode('ADD').setDepth(20);
            this.tweens.add({ targets: d, y: FY - 10, duration: 320, onComplete: () => { d.destroy(); this.burst(sx, FY - 10, tint, 0.6); } });
          });
        } else if (fx === 'burst' || fx === 'aura') {
          const ring = this.add.image(CX, FY - 60, 'glow').setScale(0.5).setTint(tint).setBlendMode('ADD').setDepth(11);
          this.tweens.add({ targets: ring, scale: 9, alpha: 0, duration: 800, onComplete: () => ring.destroy() });
        } else if (fx === 'slash') {
          for (let i = 0; i < 3; i++) this.time.delayedCall(i * 110, () => this.burst(x + dir * (40 + i * 50), y + rand(-30, 30), tint, 0.9));
        } else {
          this.burst(x + dir * 60, y, tint);
        }
      });
    }

    burst(x, y, tint, s = 1) {
      const g = this.add.image(x, y, 'glow').setScale(2.4 * s).setTint(tint).setBlendMode('ADD').setDepth(24);
      this.tweens.add({ targets: g, scale: 4 * s, alpha: 0, duration: 380, onComplete: () => g.destroy() });
      const p = this.add.particles(x, y, 'glow', { speed: { min: 80, max: 260 }, lifespan: 420, scale: { start: 0.25 * s, end: 0 },
        tint, blendMode: 'ADD', emitting: false }).setDepth(25);
      p.explode(18);
      this.time.delayedCall(600, () => p.destroy());
      this.cameras.main.shake(120, 0.004 * s);
    }

    card(text, color) {
      if (this.cardObj) this.cardObj.destroy();
      const c = this.add.container(CX - 40, 120).setDepth(40);
      const sweep = this.add.graphics();
      sweep.fillStyle(0x0b0608, 0.82).fillRect(-260, -42, 520, 84);
      sweep.fillStyle(hex(color || '#c03030'), 0.9).fillRect(-260, 38, 520, 4);
      const t = this.add.text(0, 0, text, { fontFamily: '"LXGW WenKai TC", "Noto Serif TC", serif', fontSize: '54px',
        fontStyle: 'bold', color: '#f8e6c0', stroke: '#2a0c10', strokeThickness: 6 }).setOrigin(0.5);
      c.add([sweep, t]);
      c.setScale(1.4, 0.2).setAlpha(0);
      this.tweens.add({ targets: c, scaleX: 1, scaleY: 1, alpha: 1, duration: 180, ease: 'Back.Out' });
      this.tweens.add({ targets: c, alpha: 0, delay: 1300, duration: 400, onComplete: () => c.destroy() });
      this.cardObj = c;
    }
  }

  /* ---------------- the HTML side ---------------- */

  function thumb(ch, size = 40) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = R.cell;
    if (ch.thumb !== undefined) {
      const src = scene.textures.get('thumbs').getSourceImage();
      const cols = Math.floor(src.width / R.cell);
      cv.getContext('2d').drawImage(src, (ch.thumb % cols) * R.cell, Math.floor(ch.thumb / cols) * R.cell, R.cell, R.cell, 0, 0, R.cell, R.cell);
    }
    cv.style.width = cv.style.height = `${size}px`;
    return cv;
  }

  function buildUI() {
    const tabs = $('tabs');
    const all = [['all', '全部'], ...R.factions.map((f) => [f.id, f.name])];
    for (const [id, name] of all) {
      const b = document.createElement('button');
      b.textContent = name; b.dataset.f = id;
      b.onclick = () => { faction = id; renderList(); };
      tabs.appendChild(b);
    }
    $('search').oninput = renderList;
    $('face').onclick = () => { facing = facing === 'w' ? 'e' : 'w'; if (cur) scene.show(cur); };
    $('auto').onclick = toggleAuto;
    $('menu').onclick = () => $('side').classList.toggle('open');
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'f') $('face').click();
      else if (k === 'a') toggleAuto();
      else if (k === 'arrowdown' || k === 'arrowup') step(k === 'arrowdown' ? 1 : -1);
      else if (/^[1-9]$/.test(k)) { const b = $('moves').children[+k - 1]; if (b) b.click(); }
    });
    renderList();
  }

  function visible() {
    const q = $('search').value.trim();
    return R.characters.filter((c) => (faction === 'all' || c.faction === faction) &&
      (!q || c.name.includes(q) || (c.title || '').includes(q) || c.moves.some((m) => m.name.includes(q))));
  }

  function renderList() {
    for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.f === faction);
    const ul = $('list'); ul.innerHTML = '';
    for (const ch of visible()) {
      const li = document.createElement('li');
      li.dataset.id = ch.id;
      if (!ch.sheet) li.classList.add('none');
      if (cur && cur.id === ch.id) li.classList.add('sel');
      li.appendChild(thumb(ch));
      const s = document.createElement('span');
      s.innerHTML = `<span class="n"></span><span class="t"></span>`;
      s.firstChild.textContent = ch.name;
      s.lastChild.textContent = ch.sheet ? (ch.title || '') : '繪製中';
      li.appendChild(s);
      li.onclick = () => { if (ch.sheet) { select(ch.id); $('side').classList.remove('open'); } };
      ul.appendChild(li);
    }
  }

  function step(d) {
    const v = visible().filter((c) => c.sheet);
    if (!v.length) return;
    const i = Math.max(0, v.findIndex((c) => cur && c.id === cur.id));
    select(v[(i + d + v.length) % v.length].id);
  }

  function select(id) {
    cur = R.characters.find((c) => c.id === id);
    history.replaceState(null, '', `?c=${id}`);
    for (const li of $('list').children) li.classList.toggle('sel', li.dataset.id === id);
    const sel = $('list').querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
    $('name').textContent = cur.name;
    const [tl, tc] = TIERS[cur.tier] || TIERS.C;
    $('tier').textContent = tl; $('tier').style.color = tc;
    $('title').textContent = cur.title || '';
    $('look').textContent = cur.look || '';
    $('dl').href = `assets/chars/${cur.id}.png`;
    const mv = $('moves'); mv.innerHTML = '';
    const add = (label, fn, cls, tip) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; if (cls) b.className = cls; if (tip) b.title = tip; mv.appendChild(b); };
    const has = (a) => cur.sheet.anims[a];
    if (has('idle')) add('待機', () => scene.playAnim('idle'));
    if (has('walk')) add('行走', () => scene.playAnim('walk'));
    if (has('attack')) add(cur.attack || '攻擊', () => scene.playAnim('attack'));
    for (const m of cur.moves) if (has(m.key)) add(m.name, () => scene.move(m), m.src ? 'ult made' : 'ult', m.src ? '自擬招式：依名號或兵器設計，非原作招式' : '原作招式');
    if (has('guard')) add('守勢', () => scene.playAnim('guard'));
    if (has('hurt')) add('受擊', () => scene.playAnim('hurt'));
    if (has('death')) add('倒下', () => scene.playAnim('death'));
    if (has('victory')) add('勝利', () => scene.playAnim('victory'));
    scene.show(cur);
  }

  function toggleAuto() {
    auto = !auto;
    $('auto').classList.toggle('on', auto);
    clearTimeout(autoTimer);
    if (!auto) return;
    let i = 0;
    const tick = () => {
      const btns = [...$('moves').children];
      if (i >= btns.length) { i = 0; step(1); autoTimer = setTimeout(tick, 1200); return; }
      btns[i++].click();
      autoTimer = setTimeout(tick, 1900);
    };
    tick();
  }

  new Phaser.Game({
    type: Phaser.WEBGL, parent: 'game', width: W, height: H, backgroundColor: '#0b0710', pixelArt: true,
    scale: { mode: Phaser.Scale.ENVELOP, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [Stage],
  });
})();
