
(function () {
    var secs = [].slice.call(document.querySelectorAll('.sec'));
    var nav = document.getElementById('nav'), panel = document.getElementById('panel'), slot = document.getElementById('slot');
    var hudName = document.getElementById('hudName');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var active = -1, webgl = false, btns = [];

    secs.forEach(function (s, i) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = s.dataset.label;
        b.addEventListener('click', function () { hideIntro(); select(i) });
        nav.appendChild(b); btns.push(b);
    });

    function hideIntro() { var el = document.getElementById('intro'); if (el) el.style.display = 'none' }
    function setSimple(on) {
        document.body.classList.toggle('simple', on);
        document.getElementById('mode').textContent = on ? 'Modo 3D' : 'Modo simples';
        if (on) { panel.classList.remove('open'); hideIntro(); window.scrollTo(0, 0) }
        else if (webgl) { resize() }
    }
    function select(i) {
        if (document.body.classList.contains('simple')) { var t = secs[i]; t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); return }
        active = i;
        secs.forEach(function (s) { s.classList.remove('on') });
        slot.innerHTML = '';
        if (i >= 0) {
            var c = secs[i].cloneNode(true); c.classList.add('on'); c.removeAttribute('id'); slot.appendChild(c);
            panel.classList.add('open'); panel.scrollTop = 0;
            hudName.textContent = secs[i].dataset.label.toUpperCase();
        } else { panel.classList.remove('open'); hudName.textContent = 'NÚCLEO CENTRAL' }
        btns.forEach(function (b, j) { b.setAttribute('aria-current', j === i ? 'true' : 'false') });
        if (webgl) focusNode(i);
    }
    document.getElementById('go').onclick = function () { hideIntro(); if (!webgl) setSimple(true) };
    document.getElementById('skip').onclick = function () { setSimple(true) };
    document.getElementById('mode').onclick = function () { setSimple(!document.body.classList.contains('simple')) };
    document.getElementById('close').onclick = function () { select(-1) };
    document.addEventListener('keydown', function (e) {
        if (document.body.classList.contains('simple') || phase !== 'world') return;
        if (e.key === 'Escape') select(-1);
        else if (e.key === 'ArrowRight' && mode !== 'walk') { hideIntro(); select((active + 1) % secs.length) }
        else if (e.key === 'ArrowLeft' && mode !== 'walk') { hideIntro(); select((active <= 0 ? secs.length : active) - 1) }
    });

    /* ---------- 3D ---------- */
    var canvas = document.getElementById('stage'), ren, scene, cam, webgl = false;
    var mode = 'orbit', nodes = [], hits = [], hover = -1, lastIn = 0, keys = {}, joy = { x: 0, y: 0 };
    var T, S, ray, mouse, core, rings = [], pulses = [], orbiters, pGeo, pArr, city2;
    var cols = [0x48d9f2, 0x48d9f2, 0x9b7bff, 0x9b7bff, 0x48d9f2, 0x9b7bff], R = 8, LIM = 27;
    var prompt_ = document.getElementById('prompt'), mapC = document.getElementById('map'), mx = mapC.getContext('2d'), helpEl = document.getElementById('hudHelp');
    try { if (!window.THREE) throw 0; ren = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'low-power' }); webgl = true } catch (e) { webgl = false }
    var HELP = { orbit: 'Arraste para girar · roda do mouse = zoom · botão direito/Shift = mover · clique num módulo para voar até ele · ← → alternam setores', walk: 'Arraste para olhar · WASD/setas para andar · Shift corre · clique no chão para ir · E abre o módulo próximo' };
    function lerpA(a, b, k) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k }
    function setMode(m) {
        mode = m; var w = m === 'walk';
        document.getElementById('modeW').textContent = w ? 'Órbita' : 'Caminhar';
        document.body.classList.toggle('walk', w);
        helpEl.textContent = HELP[m];
        if (!webgl) return;
        if (w) {
            var p = S.pos.clone(); p.y = 1.7; var l = Math.hypot(p.x, p.z) || 1;
            if (l < 4 || l > LIM) { var s = Math.min(Math.max(l, 4), LIM) / l; p.x *= s; p.z *= s }
            T.pos.copy(p); T.yaw = Math.atan2(p.x, p.z); T.pitch = .02;
        } else { T.yaw = Math.atan2(S.pos.x, S.pos.z); T.pitch = .45; T.dist = 16; T.c.set(0, 0, 0); if (active >= 0) focusNode(active) }
    }
    function focusNode(i) {
        if (!webgl) return;
        if (mode === 'walk') {
            if (i < 0) return;
            var p = nodes[i].position, l = Math.hypot(p.x, p.z);
            T.pos.set(p.x - p.x / l * 5, 1.7, p.z - p.z / l * 5); T.yaw = Math.atan2(-p.x / l, -p.z / l); T.pitch = .05; return;
        }
        if (i < 0) { T.c.set(0, 0, 0); T.dist = 16; T.pitch = .45; return }
        var q = nodes[i].position; T.c.set(q.x, q.y, q.z); T.dist = 7; T.yaw = Math.atan2(q.x, q.z) + .5; T.pitch = .22;
    }
    function resize() {
        if (!webgl) return; var w = window.innerWidth, h = window.innerHeight;
        ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 1.25 : 1.75));
        ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    function label(txt, col) {
        var c = document.createElement('canvas'); c.width = 512; c.height = 96; var g = c.getContext('2d');
        g.font = '700 40px system-ui,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#e8eefc'; g.shadowColor = col; g.shadowBlur = 14; g.fillText(txt.toUpperCase(), 256, 60);
        var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, fog: false })); s.scale.set(5, .94, 1); return s;
    }
    function basic(c, o, add) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }) }
    function init() {
        var V3 = THREE.Vector3;
        scene = new THREE.Scene(); scene.background = new THREE.Color(0x080d18); scene.fog = new THREE.Fog(0x080d18, 18, 60);
        cam = new THREE.PerspectiveCamera(58, 1, .1, 120); cam.rotation.order = 'YXZ';
        T = { yaw: .8, pitch: .45, dist: 16, c: new V3(), pos: new V3(0, 1.7, 12) };
        S = { yaw: .8, pitch: .9, dist: 36, c: new V3(), pos: new V3(0, 8, 20) };
        scene.add(new THREE.AmbientLight(0x6680aa, .9));
        var pl = new THREE.PointLight(0x48d9f2, 2.2, 40); pl.position.set(0, 3, 0); scene.add(pl);
        var pl2 = new THREE.PointLight(0x9b7bff, 1.6, 50); pl2.position.set(10, 8, 10); scene.add(pl2);
        /* núcleo + anéis giroscópicos */
        core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), new THREE.MeshStandardMaterial({ color: 0x111b30, emissive: 0x48d9f2, emissiveIntensity: .5, flatShading: true, metalness: .6, roughness: .3 }));
        core.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), new THREE.MeshBasicMaterial({ color: 0x48d9f2, wireframe: true, transparent: true, opacity: .25 })));
        scene.add(core);
        var sc = document.createElement('canvas'); sc.width = sc.height = 512; var sg = sc.getContext('2d');
        var gr = sg.createRadialGradient(256, 256, 10, 256, 256, 256); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.2, 'rgba(72,217,242,.55)'); gr.addColorStop(.6, 'rgba(155,123,255,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 512, 512);
        sg.lineWidth = 5; for (var sa = 0; sa < 5; sa++) { sg.strokeStyle = sa % 2 ? 'rgba(155,123,255,.7)' : 'rgba(72,217,242,.8)'; sg.beginPath(); for (var sr = 20; sr < 250; sr += 3) { var an0 = sa * 1.2566 + sr * .035; sg.lineTo(256 + Math.cos(an0) * sr, 256 + Math.sin(an0) * sr) } sg.stroke() }
        swirl = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); scene.add(swirl);
        [2.6, 3.2, 3.8].forEach(function (r, i) { var m = new THREE.Mesh(new THREE.TorusGeometry(r, .035, 6, 80), basic(i === 1 ? 0x9b7bff : 0x48d9f2, .8, true)); m.userData.s = .4 + i * .25; scene.add(m); rings.push(m) });
        orbiters = new THREE.Group();
        for (var k = 0; k < 20; k++) { var b = new THREE.Mesh(new THREE.BoxGeometry(.18, .18, .18), new THREE.MeshBasicMaterial({ color: k % 2 ? 0x9b7bff : 0x48d9f2 })); var a = k / 20 * 6.283; b.position.set(Math.cos(a) * 4.6, Math.sin(k * 2) * .9, Math.sin(a) * 4.6); orbiters.add(b) }
        scene.add(orbiters);
        /* chão: plataforma, grade, anel de caminho, pulsos */
        var plat = new THREE.Mesh(new THREE.CircleGeometry(R + 3, 64), new THREE.MeshStandardMaterial({ color: 0x0b1426, metalness: .7, roughness: .5 })); plat.rotation.x = -Math.PI / 2; plat.position.y = -2.52; plat.name = 'ground'; scene.add(plat);
        var grid = new THREE.GridHelper(80, 80, 0x26365a, 0x121c34); grid.position.y = -2.55; scene.add(grid);
        var path = new THREE.Mesh(new THREE.TorusGeometry(R, .05, 6, 120), basic(0x48d9f2, .6, true)); path.rotation.x = Math.PI / 2; path.position.y = -2.5; scene.add(path);
        for (var p = 0; p < 2; p++) { var pu = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 64), basic(0x48d9f2, .5, true)); pu.rotation.x = -Math.PI / 2; pu.position.y = -2.48; pu.userData.o = p * .5; scene.add(pu); pulses.push(pu) }
        /* cidade de dados (instanciada) */
        var N = 150, bg = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0x0e1730, metalness: .5, roughness: .6 }), N),
            iw = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0x48d9f2, wireframe: true, transparent: true, opacity: .32 }), N), d = new THREE.Object3D();
        for (var j = 0; j < N; j++) {
            var an = Math.random() * 6.283, rr = 17 + Math.random() * 22, h = 1.5 + Math.pow(Math.random(), 2) * 14, w = 1 + Math.random() * 1.8;
            d.position.set(Math.cos(an) * rr, -2.5 + h / 2, Math.sin(an) * rr); d.scale.set(w, h, w); d.updateMatrix(); im.setMatrixAt(j, d.matrix); iw.setMatrixAt(j, d.matrix)
        }
        scene.add(im); scene.add(iw); wo = [plat, grid, path, im, iw].concat(pulses);
        /* módulos */
        secs.forEach(function (s, i) {
            var a = i / secs.length * 6.283, g = new THREE.Group(); g.position.set(Math.cos(a) * R, .5, Math.sin(a) * R);
            var m = new THREE.Mesh(new THREE.OctahedronGeometry(.9), new THREE.MeshStandardMaterial({ color: 0x111b30, emissive: cols[i], emissiveIntensity: .6, flatShading: true, metalness: .5, roughness: .4 })); g.add(m);
            var ro = new THREE.Mesh(new THREE.TorusGeometry(1.4, .03, 6, 40), basic(cols[i], .9, true)); ro.rotation.x = Math.PI / 2; g.add(ro); g.userData.ro = ro;
            var pil = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3, 6), basic(cols[i], .4, true)); pil.position.y = -1.5; g.add(pil);
            var bm = new THREE.Mesh(new THREE.CylinderGeometry(.05, .3, 16, 10, 1, true), basic(cols[i], .18, true)); bm.position.y = 8; g.add(bm);
            var base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, .25, 6), new THREE.MeshStandardMaterial({ color: 0x111b30, emissive: cols[i], emissiveIntensity: .25 })); base.position.y = -2.9; g.add(base);
            var lb = label(s.dataset.label, '#' + cols[i].toString(16)); lb.position.y = 2; g.add(lb);
            var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3(-g.position.x, -3, -g.position.z)]), new THREE.LineBasicMaterial({ color: cols[i], transparent: true, opacity: .25 })); g.add(ln);
            var hit = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.i = i; g.add(hit); hits.push(hit);
            g.userData.mesh = m; scene.add(g); nodes.push(g);
        });
        /* partículas ascendentes */
        var NP = 320; pArr = new Float32Array(NP * 3); for (var q = 0; q < NP; q++) { pArr[q * 3] = (Math.random() - .5) * 60; pArr[q * 3 + 1] = Math.random() * 18 - 2.5; pArr[q * 3 + 2] = (Math.random() - .5) * 60 }
        pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
        scene.add(new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x9b7bff, size: .09, transparent: true, opacity: .8 })));
        ray = new THREE.Raycaster(); mouse = new THREE.Vector2();
        bindInput(); window.addEventListener('resize', resize); resize(); T.pos.set(0, 1.7, 12); loop.last = performance.now(); loop();
    }
    function pick(x, y) { if (phase !== 'world') return -1; mouse.set(x / window.innerWidth * 2 - 1, -y / window.innerHeight * 2 + 1); ray.setFromCamera(mouse, cam); var h = ray.intersectObjects(hits); return h.length ? h[0].object.userData.i : -1 }
    function ground(x, y) { mouse.set(x / window.innerWidth * 2 - 1, -y / window.innerHeight * 2 + 1); ray.setFromCamera(mouse, cam); var g = scene.getObjectByName('ground'), h = ray.intersectObject(g); return h.length ? h[0].point : null }
    function clampPos(v, r) { var l = Math.hypot(v.x, v.z); if (l > r) { v.x *= r / l; v.z *= r / l } }
    function bindInput() {
        var ptr = {}, drag = null, pd = 0;
        canvas.addEventListener('contextmenu', function (e) { e.preventDefault() });
        canvas.addEventListener('pointerdown', function (e) {
            canvas.setPointerCapture(e.pointerId); ptr[e.pointerId] = { x: e.clientX, y: e.clientY }; drag = { moved: 0, pan: e.button === 2 || e.shiftKey }; lastIn = performance.now();
            var ids = Object.keys(ptr); if (ids.length === 2) { var a = ptr[ids[0]], b = ptr[ids[1]]; pd = Math.hypot(a.x - b.x, a.y - b.y) }
        });
        canvas.addEventListener('pointermove', function (e) {
            var p = ptr[e.pointerId];
            if (!p) { if (e.pointerType === 'mouse') { hover = pick(e.clientX, e.clientY); canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab' } return }
            lastIn = performance.now(); var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
            var ids = Object.keys(ptr);
            if (ids.length === 2) { var a = ptr[ids[0]], b = ptr[ids[1]], nd = Math.hypot(a.x - b.x, a.y - b.y); if (mode === 'orbit') T.dist = Math.min(32, Math.max(4, T.dist * pd / nd)); pd = nd; drag.moved = 99; return }
            if (!drag) return; drag.moved += Math.abs(dx) + Math.abs(dy);
            if (mode === 'walk') { T.yaw -= dx * .004; T.pitch = Math.max(-1.2, Math.min(1.2, T.pitch - dy * .004)) }
            else if (drag.pan) { var s = T.dist * .0016, c = Math.cos(T.yaw), sn = Math.sin(T.yaw); T.c.x -= c * dx * s; T.c.z += sn * dx * s; T.c.y = Math.max(-1, Math.min(6, T.c.y + dy * s)); clampPos(T.c, LIM) }
            else { T.yaw -= dx * .005; T.pitch = Math.max(-.05, Math.min(1.45, T.pitch + dy * .005)) }
        });
        function up(e) {
            var was = ptr[e.pointerId]; delete ptr[e.pointerId];
            if (phase === 'world' && was && drag && drag.moved < 6 && Object.keys(ptr).length === 0) {
                var i = pick(e.clientX, e.clientY);
                if (i >= 0) select(i);
                else {
                    var g = ground(e.clientX, e.clientY);
                    if (g) { if (mode === 'walk') { T.pos.set(g.x, 1.7, g.z); clampPos(T.pos, LIM) } else if (active < 0) { T.c.set(g.x * .6, 0, g.z * .6) } }
                    if (active >= 0 && !g) select(-1)
                }
            }
            if (Object.keys(ptr).length === 0) drag = null;
        }
        canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('wheel', function (e) { e.preventDefault(); lastIn = performance.now(); if (mode === 'orbit') T.dist = Math.min(32, Math.max(4, T.dist * (1 + e.deltaY * .001))) }, { passive: false });
        window.addEventListener('keydown', function (e) { var k = e.key.toLowerCase(); keys[k] = 1; lastIn = performance.now(); if (mode === 'walk' && k === 'e' && near >= 0) select(near) });
        window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = 0 });
        /* joystick (toque) */
        var st = document.getElementById('stick'), kn = st.firstChild, sid = null;
        function mv(e) { var r = st.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, l = Math.min(1, Math.hypot(x, y) / (r.width / 2)), a = Math.atan2(y, x); joy.x = Math.cos(a) * l; joy.y = Math.sin(a) * l; kn.style.transform = 'translate(' + joy.x * 30 + 'px,' + joy.y * 30 + 'px)' }
        st.addEventListener('pointerdown', function (e) { sid = e.pointerId; st.setPointerCapture(sid); mv(e) });
        st.addEventListener('pointermove', function (e) { if (e.pointerId === sid) mv(e) });
        function so() { sid = null; joy.x = joy.y = 0; kn.style.transform = '' }
        st.addEventListener('pointerup', so); st.addEventListener('pointercancel', so);
        prompt_.addEventListener('click', function () { if (near >= 0) select(near) });
    }
    var near = -1;
    function loop() {
        requestAnimationFrame(loop);
        if (document.body.classList.contains('simple') || document.hidden) { loop.last = performance.now(); return }
        var now = performance.now(), dt = Math.min(.05, (now - loop.last) / 1000); loop.last = now; var t = now / 1000;
        /* movimento */
        if (mode === 'walk') {
            var f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y, rt = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x, sp = (keys.shift ? 11 : 6) * dt;
            if (f || rt) {
                var sn = Math.sin(T.yaw), cs = Math.cos(T.yaw); T.pos.x += (-sn * f + cs * rt) * sp; T.pos.z += (-cs * f - sn * rt) * sp; T.pos.y = 1.7; clampPos(T.pos, LIM);
                var l = Math.hypot(T.pos.x, T.pos.z); if (l < 2.8 && l > 0) { T.pos.x *= 2.8 / l; T.pos.z *= 2.8 / l }
            }
        } else if (active < 0 && !reduce && (phase === 'gate' || now - lastIn > 4500)) T.yaw += dt * (phase === 'gate' ? .18 : .12);
        var k = reduce ? 1 : 1 - Math.exp(-dt * 5);
        S.yaw = lerpA(S.yaw, T.yaw, k); S.pitch += (T.pitch - S.pitch) * k; S.dist += (T.dist - S.dist) * k; S.c.lerp(T.c, k); S.pos.lerp(T.pos, k);
        if (mode === 'walk') { cam.position.copy(S.pos); cam.rotation.set(S.pitch, S.yaw, 0) }
        else { var cp = Math.cos(S.pitch); cam.position.set(S.c.x + Math.sin(S.yaw) * cp * S.dist, S.c.y + Math.sin(S.pitch) * S.dist + .5, S.c.z + Math.cos(S.yaw) * cp * S.dist); cam.lookAt(S.c) }
        /* animações */
        if (!reduce) {
            core.rotation.y = t * .3; core.rotation.x = t * .15;
            rings.forEach(function (r, i) { r.rotation.x = t * r.userData.s * (i % 2 ? 1 : -1) + i; r.rotation.y = t * r.userData.s * .7 + i * 2 });
            orbiters.rotation.y = t * .25;
            pulses.forEach(function (p) { var u = (t * .18 + p.userData.o) % 1; p.scale.setScalar(1 + u * (R + 3)); p.material.opacity = .5 * (1 - u) });
            nodes.forEach(function (g, i) { var on = i === hover || i === active; g.userData.mesh.rotation.y = t * .7 + i; g.userData.mesh.scale.setScalar(on ? 1.3 : 1 + Math.sin(t * 2 + i) * .05); g.userData.ro.rotation.z = t * (on ? 2 : .6); g.position.y = .5 + Math.sin(t * 1.2 + i) * .12 });
            for (var q = 1; q < pArr.length; q += 3) { pArr[q] += dt * .5; if (pArr[q] > 16) pArr[q] = -2.5 } pGeo.attributes.position.needsUpdate = true;
        }
        /* proximidade (modo caminhar) */
        near = -1;
        if (mode === 'walk') { var bd = 4.6; nodes.forEach(function (g, i) { var d = Math.hypot(g.position.x - S.pos.x, g.position.z - S.pos.z); if (d < bd) { bd = d; near = i } }) }
        if (near >= 0 && active !== near) { prompt_.textContent = 'Pressione E · abrir ' + secs[near].dataset.label; prompt_.style.display = 'block' } else prompt_.style.display = 'none';
        if (Math.abs(cam.fov - fovT) > .05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * (reduce ? 60 : 4)); cam.updateProjectionMatrix() }
        if (swirl.visible) { spin += dt * (warping ? 5 : .4); swirl.lookAt(cam.position); swirl.rotateZ(spin) }
        ren.render(scene, cam); if (phase === 'world') minimap();
    }
    function minimap() {
        var s = 60 / (LIM + 2), vx = S.pos.x, vz = S.pos.z, yaw = S.yaw, sc = mode === 'walk' ? 1 : 1;
        if (mode !== 'walk') { vx = cam.position.x; vz = cam.position.z }
        mx.clearRect(0, 0, 120, 120); mx.fillStyle = 'rgba(8,13,24,.8)'; mx.beginPath(); mx.arc(60, 60, 59, 0, 6.283); mx.fill(); mx.strokeStyle = '#26365a'; mx.stroke();
        mx.strokeStyle = 'rgba(72,217,242,.4)'; mx.beginPath(); mx.arc(60, 60, R * s, 0, 6.283); mx.stroke();
        nodes.forEach(function (g, i) { mx.fillStyle = i === active ? '#fff' : '#' + cols[i].toString(16); mx.beginPath(); mx.arc(60 + g.position.x * s, 60 + g.position.z * s, i === active ? 4 : 3, 0, 6.283); mx.fill() });
        mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(60 + vx * s, 60 + vz * s, 3, 0, 6.283); mx.fill();
        mx.strokeStyle = '#fff'; mx.beginPath(); mx.moveTo(60 + vx * s, 60 + vz * s); mx.lineTo(60 + vx * s - Math.sin(yaw) * 10, 60 + vz * s - Math.cos(yaw) * 10); mx.stroke();
    }
    document.getElementById('modeW').onclick = function () { hideIntro(); setMode(mode === 'walk' ? 'orbit' : 'walk') };
    var flash = document.getElementById('flash'), phase = 'gate', fovT = 58, swirl, wo = [], spin = 0, warping = false;
    function showIntro() { document.getElementById('intro').style.display = 'flex' }
    function setPhase(ph) {
        phase = ph; var w = ph === 'world'; document.body.classList.toggle('world', w);
        wo.concat(nodes).forEach(function (o) { o.visible = w }); swirl.visible = !w;
        scene.background.set(w ? 0x080d18 : 0x04070f); scene.fog.color.set(w ? 0x080d18 : 0x04070f);
        cam.fov = 58; fovT = 58; cam.updateProjectionMatrix();
        if (mode === 'walk') setMode('orbit'); select(-1); T.c.set(0, 0, 0); S.c.set(0, 0, 0);
        if (w) { hideIntro(); T.dist = 16; T.pitch = .45; S.dist = 34; S.pitch = .9 }
        else { T.dist = 11; T.pitch = .25; S.dist = 18; S.pitch = .25; showIntro() }
    }
    function enterPortal() {
        if (!webgl) { setSimple(true); return }
        document.getElementById('intro').style.display = 'none';
        if (reduce) { setPhase('world'); return }
        warping = true; T.c.set(0, 0, 0); T.dist = .3; T.pitch = .08; fovT = 125;
        setTimeout(function () { flash.classList.add('on') }, 1100);
        setTimeout(function () { setPhase('world'); warping = false; flash.classList.remove('on') }, 1700);
    }
    function exitPortal() {
        if (reduce) { setPhase('gate'); return }
        flash.classList.add('on'); setTimeout(function () { setPhase('gate'); flash.classList.remove('on') }, 500);
    }
    document.getElementById('go').onclick = enterPortal;
    document.getElementById('exit').onclick = exitPortal;
    document.getElementById('mode').onclick = function () { var on = !document.body.classList.contains('simple'); setSimple(on); if (!on && phase === 'gate') showIntro() };
    if (webgl) { try { init(); setMode('orbit'); setPhase('gate') } catch (e) { webgl = false } }
    if (!webgl) { document.getElementById('go').textContent = 'Ver portfólio'; document.getElementById('hud').style.display = 'none'; document.getElementById('mode').style.display = 'none'; document.getElementById('modeW').style.display = 'none' }
})();
