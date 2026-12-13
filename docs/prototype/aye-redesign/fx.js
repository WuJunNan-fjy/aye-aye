/* ==========================================================================
   fx.js —— 灵动层里唯一需要 JS 的部分：粒子带（.band）
   一排贴着容器底边的小圆点，密度随时间起伏。整站只有这一处是「活的」彩色。
   强度由宿主状态决定：.is-busy（AI 在执行）= 1，.is-focus（你在输入）= 0.45，其余 0。
   零依赖、零外链；命中 prefers-reduced-motion 时只画一帧静止的。
   ========================================================================== */
(function () {
  'use strict';

  var CELL = 4;          /* 点距（CSS px） */
  var R = 1.15;          /* 点半径（CSS px） */
  var MAX_STACK = 4;     /* 一列最多叠几个点 */
  var H = 18;            /* 画布高度（与 .band 一致） */

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------- 主题 token（带缓存，避免每帧读 computed style） ---------------- */
  var tokens = { accent: '', ink: '', at: -1e9 };
  function readTokens() {
    var now = performance.now();
    if (now - tokens.at < 400) return tokens;
    var cs = getComputedStyle(document.documentElement);
    tokens.accent = cs.getPropertyValue('--accent').trim() || '#9DB4F0';
    tokens.ink = cs.getPropertyValue('--ink').trim() || '#F2F2EE';
    tokens.at = now;
    return tokens;
  }
  if (window.MutationObserver) {
    new MutationObserver(function () { tokens.at = -1e9; })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /* ---------------- 确定性伪随机：同一个格子在同一时间片里稳定，不会每帧乱跳 ---------------- */
  function hash(i, k) {
    var n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  /* ---------------- 强度：宿主状态 → 0..1 ---------------- */
  function levelOf(el) {
    var attr = el.getAttribute('data-level');
    if (attr != null && attr !== '') return clamp(parseFloat(attr) || 0, 0, 1);
    var box = el.parentNode;
    if (!box || !box.classList) return 0;
    if (box.classList.contains('is-busy')) return 1;
    if (box.classList.contains('is-focus')) return 0.45;
    return 0;
  }

  /* ---------------- 一条粒子带 ---------------- */
  function band(el) {
    var cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    el.appendChild(cv);
    var ctx = cv.getContext('2d');
    var w = 0, dpr = 1;
    var cur = 0, raf = 0, t0 = performance.now();
    var ro = null;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth;
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.round(H * dpr);
    }

    function draw(t) {
      var tk = readTokens();
      var target = levelOf(el);
      cur += (target - cur) * 0.12;
      if (Math.abs(target - cur) < 0.002) cur = target;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, H);
      if (cur < 0.01 || w < 8) return;

      var cols = Math.floor(w / CELL);
      var sec = t / 1000;
      var tick = Math.floor(sec * 7);       /* 闪烁的时间片：每 ~140ms 换一次 */
      for (var i = 0; i < cols; i++) {
        var x = i * CELL + CELL / 2;
        var u = x / w;
        /* 三层不同波长的起伏 + 一层位置偏置（左疏右密）+ 一层闪烁 */
        var env = 0.5 + 0.5 * Math.sin(x * 0.012 - sec * 0.8);
        var ripple = 0.5 + 0.5 * Math.sin(x * 0.05 + sec * 2.1);
        var drift = 0.5 + 0.5 * Math.sin(x * 0.004 + sec * 0.35 + 2.0);
        var bias = 0.34 + 0.66 * smooth(0.12, 0.78, u);
        var spark = hash(i, tick);
        var a = (env * 0.5 + ripple * 0.3 + drift * 0.2) * bias * (0.62 + 0.38 * spark) * cur;
        var stack = Math.round(a * MAX_STACK);
        if (stack < 1) continue;
        for (var j = 0; j < stack; j++) {
          var y = H - 3 - j * CELL;
          var alpha = clamp(a * 1.5, 0, 1) * (1 - j * 0.26);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = (j === stack - 1 && a > 0.55) ? tk.ink : tk.accent;
          ctx.beginPath();
          ctx.arc(x, y, R, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function loop() {
      raf = 0;
      draw(performance.now() - t0);
      if (cur > 0.01 || levelOf(el) > 0) raf = requestAnimationFrame(loop);
    }
    function kick() { if (!raf && !reduce) raf = requestAnimationFrame(loop); }

    resize();
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { resize(); if (reduce) draw(900); else kick(); });
      ro.observe(el);
    }

    if (reduce) {
      /* 静止一帧：取一个好看的固定相位 */
      cur = levelOf(el);
      draw(900);
    } else {
      kick();
    }

    return {
      /* 宿主状态变化后调用一次即可（也会被 ResizeObserver / 主题切换唤醒） */
      update: function () { if (reduce) { cur = levelOf(el); draw(900); } else kick(); },
      destroy: function () {
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        if (cv.parentNode) cv.parentNode.removeChild(cv);
      }
    };
  }

  /* ---------------- 自动挂载：任何 [data-fx="band"] 出现就接上 ---------------- */
  var live = [];
  function scan() {
    var nodes = document.querySelectorAll('[data-fx="band"]:not([data-fx-on])');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('data-fx-on', '');
      try { live.push(band(nodes[i])); } catch (e) { /* 画不出来就留空，不影响主流程 */ }
    }
    if (live.length > 8) live.splice(0, live.length - 8).forEach(function (b) { try { b.destroy(); } catch (e) { /* 忽略 */ } });
  }

  /* 状态类切换（is-busy / is-focus）不触发 childList，所以调用方在切换后显式调一次 FX.scan()。
     这里的观察器只管「新的 .band 出现」，并做 140ms 去抖——吉祥物引擎每帧都在改 SVG，不能每帧扫。 */
  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      scan();
      for (var i = 0; i < live.length; i++) live[i].update();
    }, 140);
  }

  window.FX = { band: band, scan: schedule };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
  else schedule();

  if (window.MutationObserver) {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
})();
