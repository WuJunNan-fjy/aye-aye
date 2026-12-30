// Adapted from aye-frontend/src/components/chat/Seaside.tsx
function mountCoast(sky) {
    const coast = document.createElement('canvas');
    const brush = sky.getContext('2d');
    const ink = coast.getContext('2d');
    if (!brush || !ink)
        return;
    const pi = Math.PI, cos = Math.cos, sin = Math.sin;
    let w = 0, h = 0, water = 0, night = false, unit = 1, pixel = 1, beamX = 0, beamY = 0, clock = 0, last = 0, raf = 0, seed = 55;
    let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.body.hasAttribute('data-static');
    function random() {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    const colour = (a, b) => (night ? b : a);
    function paint(c, path, fill, stroke, weight = 1) {
        const p = new Path2D(path);
        if (fill) {
            c.fillStyle = fill;
            c.fill(p);
        }
        if (stroke) {
            c.lineWidth = weight;
            c.strokeStyle = stroke;
            c.stroke(p);
        }
    }
    function line(c, x, y, u, v, color, width = 1) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(u, v);
        c.stroke();
    }
    function oval(c, x, y, r, s, color) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, r, s, 0, 0, pi * 2);
        c.fill();
    }
    function band(c, y0, y1, stops) {
        const p = c.createLinearGradient(0, y0, 0, y1);
        stops.forEach(([offset, col]) => p.addColorStop(offset, col));
        return p;
    }
    function haze(c, x, y, rx, ry, color) {
        c.save();
        c.translate(x, y);
        c.scale(rx, ry);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + '00');
        c.fillStyle = g;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
    }
    function hill(x0, y0, length, height, col) {
        const c = ink;
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x0, y0);
        let drift = 0;
        for (let x = 0; x < length; x += 1.5) {
            const z = x / length;
            drift = drift * 0.89 + random() * 1.7 - 0.8;
            const a = (0.69 + 0.19 * sin(z * 16) + 0.12 * sin(z * 35 + 0.7)) * sin(pi * z);
            c.lineTo(x0 + x, y0 - height * a - drift);
        }
        c.lineTo(x0 + length, y0);
        c.fill();
    }
    function cloud(x, y, s) {
        const c = ink;
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        const lumps = Array.from({ length: 40 }, (_, i) => {
            const dx = random() * 250 - 125;
            const r = (8 + random() * 27) * (1 - Math.abs(dx) / 135);
            return [dx, -r * (0.4 + random() * 0.55), 1.35 * r, r * 0.9];
        });
        for (const [dx, dy, r, a] of lumps)
            oval(c, dx, dy, r, a, colour('#fffaf2', '#505878'));
        for (const [dx, dy, r, a] of lumps)
            oval(c, dx, dy + 6, r, a, colour('#f8ede1', '#343e60'));
        c.globalAlpha *= 0.74;
        for (let i = 0; i < 42; i++) {
            const dx = random() * 340 - 170;
            oval(c, dx, random() * 11 - 3, random() * 33 + 6, 0.5 + random() * 2, colour('#fffcf2', '#3a4361'));
        }
        c.restore();
    }
    function lighthouse(x, y, s) {
        const c = ink;
        beamX = x;
        beamY = y - 96 * s;
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        c.lineJoin = 'round';
        const red = colour('#ce5137', '#b95346'), shade = colour('#ad3e2d', '#743944');
        const cream = colour('#fff5de', '#bbc8d1'), wall = colour('#f5dfbd', '#627692'), shadow = colour('#b7bbc2', '#36445e');
        const dark = colour('#334754', '#17233e'), light = colour('#96d0dc', '#ffca71');
        // Keeper's cottage, with dormers, chimney, and copper roofs.
        paint(c, 'M-88 1V-22L-72-38H-28L-14-21V0Z', wall);
        paint(c, 'M-71-38H-29L-12-20H-56Z', shade);
        paint(c, 'M-88 0V-20L-72-37L-56-20V1Z', cream);
        paint(c, 'M-91-20L-72-40H-30L-14-22H-56L-72-35L-87-19Z', red);
        paint(c, 'M-45-31v-12h6v14Z', dark);
        paint(c, 'M-80 0v-14h8V0Z', dark);
        for (const u of [-65, -49, -34]) {
            c.fillStyle = dark;
            c.fillRect(u, -15, 7, 9);
            c.fillStyle = light;
            c.fillRect(u + 1, -14, 5, 6);
        }
        // Tower, sunlit side, gallery rails, glazing and weather vane.
        paint(c, 'M-18 1L-10-84H10L18 1Z', cream);
        paint(c, 'M2 1 4-84H10L18 1Z', shadow);
        paint(c, 'M-14-35L-12-57Q0-53 12-57L14-35Q1-30-14-35Z', red);
        paint(c, 'M3-33V-55L12-57 14-35Z', shade);
        paint(c, 'M-13-80H13L17-86H-17Z', dark);
        paint(c, 'M-10-86V-105H10V-86Z', dark);
        paint(c, 'M-8-90V-102H8V-90Z', light);
        for (const u of [-4, 4])
            line(c, u, -103, u, -89, dark, 1);
        paint(c, 'M-14-104Q-8-114 0-114Q10-114 14-104Z', red);
        line(c, 0, -114, 0, -127, dark, 1.7);
        paint(c, 'M0-126Q9-122 17-126L14-121Q7-119 0-120Z', red);
        line(c, -16, -93, 16, -93, dark, 1);
        for (let u = -16; u <= 16; u += 4)
            line(c, u, -93, u, -86, dark, 0.9);
        for (const y of [-74, -50, -26]) {
            c.fillStyle = dark;
            c.fillRect(-5, y, 4, 7);
        }
        paint(c, 'M-7 0V-12Q-3-18 1-12V0Z', dark);
        if (night) {
            haze(c, -48, -10, 12, 14, '#ffaf495e');
            haze(c, 0, -96, 50, 50, '#ffbf5559');
            oval(c, 0, -96, 6, 5, '#ffe9a6');
        }
        c.restore();
    }
    function tree(c, x, y, r) {
        line(c, x, y, x, y - 1.1 * r, colour('#694e36', '#152239'), 1.3);
        for (let i = 0; i < 58; i++) {
            const v = random(), dx = (random() - 0.5) * r * 0.56 * sin(pi * v);
            oval(c, x + dx, y - r * (0.15 + v), r * (0.08 + 0.08 * random()), r * 0.14, dx < 0 ? colour('#527a55', '#234151') : colour('#355e54', '#172f42'));
        }
    }
    function bluff(side, base, length, z) {
        const c = ink;
        c.save();
        c.translate(side === 1 ? w : 0, base);
        c.scale(-side * z, z);
        const top = (u) => -9 +
            Math.pow(Math.max(0, (u / length - 0.46) / 0.54), 1.8) * Math.max(118, (h - base) / z + 20) +
            3.4 * sin(u * 0.04) +
            1.8 * cos(u * 0.092);
        c.beginPath();
        c.moveTo(0, 300);
        for (let i = 0; i <= length; i += 2)
            c.lineTo(i, top(i) + random() * 3);
        c.lineTo(length, 300);
        c.fillStyle = band(c, -10, 100, [
            [0, colour('#aac781', '#527373')],
            [0.45, colour('#7fa775', '#36605f')],
            [1, colour('#33715b', '#1a3c43')],
        ]);
        c.fill();
        for (let i = 0; i < 3600; i++) {
            const x = random() * length, y = top(x) + random() * 164;
            c.globalAlpha = 0.25 + 0.68 * random();
            const v = random();
            const col = v < 0.28
                ? colour('#ffc76f', '#70ae99')
                : v < 0.39
                    ? colour('#fbfcde', '#adc2bc')
                    : v < 0.58
                        ? colour('#31675b', '#193847')
                        : colour('#638c5b', '#25545c');
            if (v < 0.07)
                oval(c, x, y, 1.3, 1, colour('#fff3a1', '#ffe095'));
            else
                line(c, x, y, x - 2 + random() * 5, y - 2 - random() * 5, col, 0.4 + random() * 0.7);
        }
        c.globalAlpha = 1;
        for (let i = 0; i < 22; i++) {
            const x = random() * length * 0.82, y = top(x) + 24 + random() * 64;
            oval(c, x, y, 6 + random() * 14, 8 + random() * 8, colour('#477d57', '#224b48'));
            for (let k = 0; k < 38; k++)
                oval(c, x + random() * 26 - 13, y + random() * 16 - 9, 1 + random() * 3, 1 + random() * 5, k % 3 ? colour('#5f975a', '#2c5652') : colour('#437456', '#204344'));
        }
        for (let i = 0; i < 170; i++) {
            const x = random() * length, y = top(x) + random() * 120;
            oval(c, x, y, random() * 1.8 + 0.65, random() * 1.5 + 0.4, i % 2 ? colour('#fffad8', '#6b9b9a') : colour('#f0aa4b', '#4a838c'));
        }
        c.restore();
    }
    function redraw() {
        if (!sky.clientWidth || !sky.clientHeight)
            return;
        night = document.documentElement.classList.contains('dark');
        seed = 157;
        w = Math.max(1, sky.clientWidth);
        h = Math.max(1, sky.clientHeight);
        pixel = Math.min(2, Math.max(1.25, devicePixelRatio));
        unit = Math.min(w < 660 ? 0.74 : 1.22, h / 295, w / 645);
        water = h * 0.68;
        const c = ink;
        sky.width = coast.width = Math.round(w * pixel);
        sky.height = coast.height = Math.round(h * pixel);
        c.setTransform(pixel, 0, 0, pixel, 0, 0);
        c.lineCap = 'round';
        c.fillStyle = band(c, 0, water, [
            [0, colour('#fcfbf800', '#151a2100')],
            [0.33, colour('#ebf4f670', '#1b293f80')],
            [0.75, colour('#c5e4f6', '#294361')],
            [1, colour('#ffebcf', '#59617d')],
        ]);
        c.fillRect(0, 0, w, h);
        haze(c, w * 0.24, water - 23, 280 * unit, 112 * unit, colour('#ffe8c9', '#89739c91'));
        if (!night) {
            c.globalAlpha = 0.77;
            cloud(0.03 * w, water - 52 * unit, 1.26 * unit);
            cloud(0.33 * w, water - 21 * unit, 0.57 * unit);
            cloud(0.69 * w, water - 39 * unit, 0.87 * unit);
            cloud(w * 0.95, water - 69 * unit, 1.17 * unit);
            c.globalAlpha = 1;
        }
        else {
            haze(c, 0.36 * w, water, 380 * unit, 139 * unit, '#367387a6');
            const x = w * 0.18, y = water - 83 * unit;
            haze(c, x, y, 56 * unit, 56 * unit, '#fee9b946');
            c.save();
            c.translate(x, y);
            c.scale(unit, unit);
            paint(c, 'M-5 -14A15 15 0 1 0 14 4A13 13 0 0 1 -5 -14Z', '#ffedbf');
            c.restore();
            c.globalAlpha = 0.26;
            cloud(0.095 * w, water - 39 * unit, 1.12 * unit);
            cloud(0.65 * w, water - 21 * unit, 0.76 * unit);
            c.globalAlpha = 1;
        }
        for (let i = 0; i < 8; i++)
            hill(-w * 0.15 + i * w * 0.155, water + 1, w * (0.18 + 0.18 * random()), unit * (8 + 34 * random()), i % 2 ? colour('#b8ced5', '#3e5273') : colour('#a8c6d1', '#415576'));
        hill(-16, water + 2, 0.28 * w, 49 * unit, colour('#8eafb8', '#233e59'));
        hill(0.52 * w, water + 1, 0.54 * w, 34 * unit, colour('#90b5bf', '#274860'));
        c.fillStyle = band(c, water, h, [
            [0, colour('#a1cfdb', '#386276')],
            [0.48, colour('#64b3c7', '#1e4a61')],
            [1, colour('#378fae', '#142e48')],
        ]);
        c.fillRect(0, water, w, h);
        for (let i = 0; i < w * 1.55; i++) {
            const x = random() * w, y = water + random() * (h - water);
            line(c, x, y, x + random() * 34, y, random() > 0.5 ? colour('#ffffff57', '#98d5df3d') : colour('#2e75982b', '#0b304359'), 0.3 + random());
        }
        hill(-94, water + 10 * unit, w * 0.34, 46 * unit, colour('#609692', '#19364b'));
        hill(w * 0.71, water + 4 * unit, w * 0.4, 55 * unit, colour('#72a8a1', '#234958'));
        const s = unit * (w < 600 ? 0.92 : 1), x = w - Math.min(w * 0.19, 151 * s), y = water + 8 * s;
        tree(c, x + 51 * s, y, 55 * s);
        tree(c, x + 68 * s, y + 3 * s, 72 * s);
        tree(c, x + 85 * s, y, 38 * s);
        lighthouse(x, y, s);
        // A rocky outcrop joins the cottage to the grassy bank.
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        paint(c, 'M-111 6 -92 -2 -13 -4 47 -6 95 0 106 37 -35 32 -91 15Z', colour('#688e72', '#2b514e'));
        for (let j = 0; j < 77; j++) {
            const dx = random() * 116 - 112;
            oval(c, dx, 2 + random() * 7, random() * 6 + 1, random() * 5 + 1, j % 3 ? colour('#80a665', '#305659') : colour('#507955', '#1c4242'));
        }
        c.restore();
        bluff(1, y + 4 * s, Math.min((w * 0.51) / s, 421), s);
        bluff(-1, water + 50 * s, Math.min((w * 0.38) / s, 331), s);
        // Fine print grain remains still when water and stars move.
        const grain = c.getImageData(0, 0, coast.width, coast.height);
        for (let i = 0; i < grain.data.length; i += 4) {
            const n = (random() - 0.5) * (night ? 5 : 8);
            for (let j = i; j < i + 3; j++)
                grain.data[j] += n;
        }
        c.putImageData(grain, 0, 0);
        renderScene();
    }
    function renderScene() {
        if (!w || !h)
            return;
        const c = brush, t = clock;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, sky.width, sky.height);
        c.drawImage(coast, 0, 0);
        c.setTransform(pixel, 0, 0, pixel, 0, 0);
        seed = 3021;
        if (night) {
            for (let i = 0; i < w * 0.074; i++) {
                const x = random() * w, y = random() * water * 0.87;
                if (x > w * 0.23 && x < w * 0.77 && y < water * 0.36)
                    continue;
                c.globalAlpha = (0.48 + 0.43 * sin(t * 0.84 + i)) * Math.min(1, y / 65);
                oval(c, x, y, random() + 0.4, 1, '#c4e7fe');
            }
            c.globalAlpha = 0.43 + 0.29 * cos(t * 0.92);
            const length = Math.min(w * 0.54, 340 * unit), angle = sin(t * 0.92) * 24 * unit;
            const g = c.createLinearGradient(beamX - length, 0, beamX, 0);
            g.addColorStop(0, '#fff7bd00');
            g.addColorStop(0.86, '#ffecac4a');
            g.addColorStop(1, '#ffdea284');
            c.beginPath();
            c.moveTo(beamX, beamY);
            c.lineTo(beamX - length, beamY + angle - 36 * unit);
            c.lineTo(beamX - length, beamY + angle + 38 * unit);
            c.fillStyle = g;
            c.fill();
            haze(c, beamX, beamY, 42 * unit, 42 * unit, '#ffe29599');
            c.globalAlpha = 1;
        }
        else {
            c.save();
            c.translate(w * 0.21 + sin(t * 0.19) * 24, water - unit * 97);
            c.scale(unit, unit);
            for (let j = 0; j < 5; j++) {
                const u = 16 * j, v = sin(t * 2.4 + j) * 1.7 + cos(j * 1.45) * 7;
                const span = 4.5 + (j % 3);
                c.beginPath();
                c.moveTo(u - span, v - 3);
                c.quadraticCurveTo(u - 1, v - 3 + sin(t * 2 + j) * 2, u, v);
                c.quadraticCurveTo(u + 1, v - 3 + sin(t * 2 + j) * 2, u + span, v - 3);
                c.lineWidth = 1;
                c.strokeStyle = '#456273';
                c.stroke();
            }
            c.restore();
        }
        for (let i = 0; i < 210; i++) {
            const x = widthPoint(random(), i, t), y = water + random() * (h - water);
            c.globalAlpha = Math.pow(0.5 + 0.5 * sin(t * 1.15 + i), 4) * 0.82;
            line(c, x, y, x + 1 + 10 * random(), y, colour('#ffffff', '#c6f4eb'), 0.4 + random() * 1.4);
        }
        c.globalAlpha = 1;
        const boat = w * (0.427 + 0.06 * sin(t * 0.091)), hull = water + (h - water) * 0.31 + sin(t * 1.7) * unit;
        c.save();
        c.translate(boat, hull);
        c.scale(unit, unit);
        c.rotate(0.046 * sin(t * 1.7));
        oval(c, 1, 5, 22, 1.45, colour('#ffffff8f', '#bae5ff75'));
        paint(c, 'M-17-3H17L11 3H-9Z', colour('#374e61', '#0e2438'));
        line(c, 2, -34, 2, 0, colour('#7e6752', '#c4c2b4'), 1.2);
        paint(c, 'M0-33Q-1-20-14-6H0Z', colour('#fffdf5', '#93a5b9'));
        paint(c, 'M4-29L16-6H4Z', colour('#eb895c', '#d99962'));
        if (night) {
            haze(c, 4, -5, 11, 11, '#ffda7cab');
            oval(c, 5, -6, 1.7, 1.7, '#fff4b7');
        }
        c.restore();
    }
    function widthPoint(u, i, t) {
        return w * (0.24 + u * 0.47) + sin(i + t * 0.5) * 4;
    }
    function tick(now) {
        if (!moving || document.hidden)
            return;
        if (now - last >= 49) {
            clock += last ? Math.min(0.2, (now - last) / 1000) : 0;
            last = now;
            renderScene();
        }
        raf = requestAnimationFrame(tick);
    }
    function animateScene() {
        cancelAnimationFrame(raf);
        last = 0;
        if (moving && !document.hidden)
            raf = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(redraw);
    resize.observe(sky);
    const theme = new MutationObserver(redraw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', animateScene);
    animateScene();
    return () => {
        resize.disconnect();
        theme.disconnect();
        document.removeEventListener('visibilitychange', animateScene);
        cancelAnimationFrame(raf);
    };
}
