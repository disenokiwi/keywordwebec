"use strict";

/* ---------- Menú móvil ---------- */
(() => {
  const nav = document.getElementById("nav");
  const btn = nav.querySelector(".nav__menu");
  const set = open => { nav.classList.toggle("is-open", open); btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", () => set(!nav.classList.contains("is-open")));
  nav.querySelectorAll("#nav-links a").forEach(a => a.addEventListener("click", () => set(false)));
  addEventListener("keydown", e => { if (e.key === "Escape") set(false); });
})();

/* ---------- Menú desplegable: En otros países ---------- */
(() => {
  const drop = document.querySelector(".nav__drop");
  if (!drop) return;
  const btn = drop.querySelector("button");
  const menu = drop.querySelector(".nav__sub");
  const set = open => { btn.setAttribute("aria-expanded", String(open)); menu.hidden = !open; };
  btn.addEventListener("click", e => { e.stopPropagation(); set(menu.hidden); });
  document.addEventListener("click", e => { if (!drop.contains(e.target)) set(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { set(false); btn.focus(); } });
  menu.querySelectorAll("a").forEach(a => a.addEventListener("click", () => set(false)));
})();

/* ---------- Nav al hacer scroll ---------- */
(() => {
  const nav = document.getElementById("nav");
  const on = () => nav.classList.toggle("is-scrolled", scrollY > 40);
  addEventListener("scroll", on, { passive: true }); on();
})();

/* ---------- Aparición al hacer scroll ---------- */
(() => {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: .15 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));
})();

/* ---------- Texto que se ilumina palabra por palabra ----------
   Envuelve cada palabra (sin tocar las negritas) y la enciende según el avance del scroll.
   El texto sigue siendo el mismo para lectores de pantalla. */
(() => {
  const blocks = [...document.querySelectorAll("[data-words]")];
  if (!blocks.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sets = blocks.map(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const words = [];
    nodes.forEach(node => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const s = document.createElement("span");
        s.className = "w"; s.textContent = part;
        frag.append(s); words.push(s);
      });
      node.replaceWith(frag);
    });
    return { el, words };
  });
  const update = () => sets.forEach(({ el, words }) => {
    const r = el.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .35)));
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle("is-lit", i < n));
  });
  let raf = 0;
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });
  addEventListener("resize", update);
  update();
})();

/* ---------- Servicios: índice lateral ----------
   Marca el servicio y el área que se está leyendo; al elegir un área, la abre. */
(() => {
  const index = document.querySelector(".sv-index");
  if (!index) return;
  const svcItems = [...index.querySelectorAll("ol > li")];
  const svcLinks = svcItems.map(li => li.querySelector(".sv-index__svc"));
  const sections = svcLinks.map(a => document.getElementById(a.getAttribute("href").slice(1)));
  const subLinks = [...index.querySelectorAll("ul a")];
  const subs = subLinks.map(a => document.getElementById(a.getAttribute("href").slice(1)));
  const list = index.querySelector("ol");

  function update() {
    const line = innerHeight * 0.35;
    let s = 0;
    sections.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) s = i; });
    svcItems.forEach((li, i) => li.classList.toggle("is-on", i === s));
    svcLinks.forEach((a, i) => i === s ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
    let k = -1;
    subs.forEach((el, i) => { if (sections[s].contains(el) && (el.tagName === 'DETAILS' ? el.open : el.getBoundingClientRect().top <= line)) k = i; });
    subLinks.forEach((a, i) => i === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
    const on = svcLinks[s];
    if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: on.parentElement.offsetLeft - 16, behavior: "smooth" });
  }
  let raf = 0;
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });
  addEventListener("resize", update);
  update();

  subs.forEach(el => el.addEventListener('toggle', update));
  const openArea = id => { const el = document.getElementById(id); if (el && el.tagName === "DETAILS") el.open = true; };
  subLinks.forEach(a => a.addEventListener("click", () => openArea(a.getAttribute("href").slice(1))));
  if (location.hash) openArea(location.hash.slice(1));
})();

/* ---------- Blog: filtro por área ---------- */
(() => {
  const bar = document.querySelector(".bl-filters");
  if (!bar) return;
  const items = [...document.querySelectorAll(".bl-body [data-area]")];
  const none = document.getElementById("bl-none");
  bar.querySelectorAll("button").forEach(btn => btn.addEventListener("click", () => {
    const f = btn.dataset.area;
    bar.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    let shown = 0;
    items.forEach(el => { const on = f === "all" || el.dataset.area === f; el.hidden = !on; if (on) shown++; });
    if (none) none.hidden = shown > 0;
  }));
})();

/* ---------- Hero: video de fondo (sin audio) ----------
   Versión liviana según el ancho de pantalla. No se carga si la persona pidió
   reducir movimiento o ahorro de datos (queda la imagen fija). Se pausa fuera
   de pantalla y con el botón (requisito de accesibilidad). */
(() => {
  const video = document.getElementById("hero-video");
  const btn = document.getElementById("hero-toggle");
  if (!video || !btn) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  if (reduce || saveData) return;
  video.muted = true;
  video.src = innerWidth < 760 ? video.dataset.srcSm : video.dataset.srcLg;
  btn.hidden = false;
  const label = btn.querySelector("span");
  let userPaused = false;
  const setBtn = paused => { btn.setAttribute("aria-pressed", String(paused)); label.textContent = paused ? "Reproducir video" : "Pausar video"; };
  const tryPlay = () => video.play().then(() => setBtn(false)).catch(() => setBtn(true));
  btn.addEventListener("click", () => {
    userPaused = !video.paused ? true : false;
    if (userPaused) { video.pause(); setBtn(true); } else { tryPlay(); }
  });
  new IntersectionObserver(([e]) => {
    if (userPaused) return;
    if (e.isIntersecting) tryPlay(); else video.pause();
  }, { threshold: .15 }).observe(video);
})();

/* ---------- Video corporativo (sin audio) ---------- */
(() => {
  const box = document.getElementById("corp-video");
  if (!box) return;
  const video = box.querySelector("video");
  const play = box.querySelector(".video__play");
  video.muted = true;
  play.addEventListener("click", () => {
    box.classList.add("is-playing");
    video.controls = true;
    video.play().catch(() => { box.classList.remove("is-playing"); video.controls = false; });
  });
  video.addEventListener("ended", () => {
    box.classList.remove("is-playing");
    video.controls = false;
    video.currentTime = 0;
    play.focus();
  });
})();

/* ---------- Formulario de contacto ----------
   Validación en el navegador (ayuda a la persona; NO es seguridad).
   El envío y la protección real están en /api/contacto.mjs */
(() => {
  const form = document.getElementById("contact-form");
  const status = document.getElementById("form-status");
  if (!form) return;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const msgs = {
    nombre: v => v.length < 2 ? "Escribe tu nombre." : "",
    correo: v => !EMAIL.test(v) ? "Escribe un correo válido." : "",
    mensaje: v => v.length < 10 ? "Cuéntanos un poco más (mínimo 10 caracteres)." : "",
    acepto: (_, el) => !el.checked ? "Necesitamos tu autorización para responderte." : ""
  };
  function check(el) {
    const rule = msgs[el.name];
    if (!rule) return true;
    const err = rule(el.value.trim(), el);
    el.setAttribute("aria-invalid", err ? "true" : "false");
    document.getElementById("err-" + el.name).textContent = err;
    return !err;
  }
  form.querySelectorAll("input, textarea").forEach(el => {
    el.addEventListener("blur", () => { if (el.value || el.type === "checkbox") check(el); });
    el.addEventListener("input", () => { if (el.getAttribute("aria-invalid") === "true") check(el); });
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (form.elements.empresa_web.value) { form.reset(); return; }   // bot
    const ok = ["nombre", "correo", "mensaje", "acepto"].map(n => check(form.elements[n])).every(Boolean);
    if (!ok) { status.textContent = ""; form.querySelector('[aria-invalid="true"]').focus(); return; }
    enviar();
  });

  /* Envío: /api/contacto lo valida todo y lo manda a info@keyword.com.ec.
     La verificación anti-bots se carga recién cuando alguien toca el formulario. */
  const boton = form.querySelector('button[type="submit"]');
  const ERR = {
    correo: "Escribe un correo válido.",
    contenido: "Revisa tu mensaje: escríbelo con tus palabras y sin enlaces.",
    limite: "Ya recibimos varios mensajes tuyos. Intenta de nuevo en unos minutos."
  };
  const FALLA = "No pudimos enviar tu mensaje. Escríbenos a info@keyword.com.ec";
  let sello = "", widget = null, prep = null;
  function preparar() {
    if (location.protocol === "file:") return Promise.resolve();
    return prep || (prep = (async () => {
      const r = await fetch("/api/contacto");
      if (!r.ok) throw new Error("config");
      const d = await r.json();
      sello = d.sello;
      await new Promise((ok, no) => {
        const sc = document.createElement("script");
        sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        sc.onload = ok; sc.onerror = no;
        document.head.append(sc);
      });
      const caja = document.createElement("div");
      caja.className = "form__verif";
      boton.before(caja);
      widget = window.turnstile.render(caja, { sitekey: d.clave, appearance: "interaction-only", language: "es" });
    })().catch(e => { prep = null; throw e; }));
  }
  form.addEventListener("focusin", () => preparar().catch(() => {}), { once: true });
  async function token() {
    for (let k = 0; k < 60; k++) {   // hasta 30 segundos, por si pide un clic
      const t = window.turnstile.getResponse(widget);
      if (t) return t;
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error("verificacion");
  }
  async function enviar() {
    if (location.protocol === "file:") { status.textContent = "Formulario de prueba: todo está correcto, pero aún no se envía."; return; }
    if (boton.disabled) return;
    boton.disabled = true;
    status.textContent = "Enviando…";
    try {
      await preparar();
      const v = n => form.elements[n].value.trim();
      const r = await fetch("/api/contacto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: v("nombre"), correo: v("correo"), mensaje: v("mensaje"), empresa_web: v("empresa_web"), acepto: form.elements.acepto.checked, sello, token: await token() })
      });
      if (r.ok) { form.reset(); status.textContent = "Gracias. Recibimos tu mensaje."; }
      else { const d = await r.json().catch(() => ({})); status.textContent = ERR[d.error] || FALLA; }
    } catch (e) { status.textContent = FALLA; }
    if (widget !== null) window.turnstile.reset(widget);   // cada verificación sirve una sola vez
    boton.disabled = false;
  }
})();

/* ---------- Testimonios ---------- */
(() => {
  const qs = [...document.querySelectorAll("#quotes .quote")];
  const dots = document.getElementById("dots");
  if (!dots || !qs.length) return;
  let i = 0, timer;
  qs.forEach((_, k) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", `Testimonio ${k + 1}`);
    b.addEventListener("click", () => { go(k); restart(); });
    dots.appendChild(b);
  });
  function go(k) {
    i = k;
    qs.forEach((q, n) => q.classList.toggle("is-on", n === k));
    [...dots.children].forEach((d, n) => d.setAttribute("aria-current", n === k));
  }
  function restart() { clearInterval(timer); timer = setInterval(() => go((i + 1) % qs.length), 6000); }
  go(0);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) restart();
})();

/* ---------- Hero: tres frentes ----------
   Al pasar el mouse o enfocar con teclado, el panel se expande y muestra
   el detalle. En pantallas táctiles, el primer toque abre el panel y el
   segundo entra al servicio. */
(() => {
  const list = document.getElementById("fronts");
  if (!list) return;
  const fronts = [...list.children];
  const touch = matchMedia("(hover: none)");
  const stacked = matchMedia("(max-width: 900px)");
  const activate = f => fronts.forEach(x => x.classList.toggle("is-active", x === f));
  fronts.forEach(f => {
    const a = f.querySelector("a");
    f.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") activate(f); });
    a.addEventListener("focus", () => activate(f));
    a.addEventListener("click", e => {
      if (touch.matches && !stacked.matches && !f.classList.contains("is-active")) { e.preventDefault(); activate(f); }
    });
  });
})();

/* ---------- Elementos de partículas (asterisco de la marca / anillo) ----------
   Las partículas llegan dispersas, forman la figura y se apartan del cursor.
   Se pausan fuera de pantalla; con "reducir movimiento" se dibujan quietas. */
(() => {
  const canvases = document.querySelectorAll("canvas[data-particles]");
  if (!canvases.length) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const AST = { box: [0, 0, 760.6, 805.3], d: "M739.3,259.1l-56.7-89.9c-1.7-2.7-5.3-3.6-8.1-2l-240.4,140.2,2.8-279.7c0-1.6-.6-3.1-1.7-4.3-1.1-1.1-2.7-1.8-4.3-1.8h-103.9c-1.6,0-3.1.6-4.2,1.8-1.1,1.1-1.8,2.7-1.8,4.3l.6,276.3L81.8,165.7c-1.4-.8-3-1-4.6-.6-1.5.4-2.8,1.4-3.6,2.8l-50.8,88.2c-1.7,2.9-.7,6.5,2.2,8.2l239.7,138.1L23.4,539.2c-1.4.8-2.5,2.2-2.9,3.8-.4,1.6-.1,3.3.7,4.7l56.7,89.9c1.7,2.7,5.3,3.6,8.1,2l237-139.2.6,277.4c0,3.3,2.7,6,6,6h103.9c1.6,0,3.1-.6,4.3-1.8,1.1-1.1,1.8-2.7,1.7-4.3l-1.5-278.3,240.7,141.6c1.4.8,3,1,4.6.6,1.5-.4,2.9-1.4,3.7-2.8l50.8-88.2c.8-1.4,1-3,.6-4.6s-1.4-2.9-2.8-3.6l-241-135.9,242.6-138.9c1.4-.8,2.4-2.2,2.8-3.8s.1-3.3-.7-4.7Z" };
  const LAV = "212,187,255", PINK = "149,0,197";
  let mx = -9999, my = -9999;
  addEventListener("pointermove", e => { mx = e.clientX; my = e.clientY; }, { passive: true });
  document.addEventListener("pointerleave", () => { mx = my = -9999; });

  function sampleAsterisk(n) {
    const S = 800, c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d"), [bx, by, bw, bh] = AST.box, k = S / Math.max(bw, bh);
    g.setTransform(k, 0, 0, k, -bx * k + (S - bw * k) / 2, -by * k + (S - bh * k) / 2);
    g.fill(new Path2D(AST.d));
    const d = g.getImageData(0, 0, S, S).data, out = [];
    let guard = 0;
    while (out.length < n && guard++ < n * 60) {
      const x = Math.random() * S, y = Math.random() * S;
      if (d[((y | 0) * S + (x | 0)) * 4 + 3] > 128) out.push([x / S - .5, y / S - .5]);
    }
    return out;
  }


  canvases.forEach(cv => {
    const ctx = cv.getContext("2d"), kind = cv.dataset.particles;
    let W = 0, P = [], dpr = 1, visible = true, shape = [];
    function setup() {
      dpr = Math.min(2, devicePixelRatio || 1);
      const size = cv.clientWidth;
      if (!size) return;
      W = cv.width = cv.height = Math.round(size * dpr);
      const n = Math.round(Math.min(1100, Math.max(260, size * 2.6)));
      if (P.length !== n) {
        shape = kind === "asterisco" ? sampleAsterisk(n) : [];
        P = Array.from({ length: n }, (_, i) => ({ i, x: Math.random() * W, y: Math.random() * W, a: Math.random(), b: Math.random(), k: .03 + Math.random() * .045 }));
      }
      if (reduce) draw(0);
    }
    function target(p, t) {
      const c = W / 2, s = W * .92;
      if (kind === "ondas") {
        // ondas: punto central + dos anillos que laten suave
        const ang = p.a * Math.PI * 2 + t * .04, puls = Math.sin(t * 1.2 - p.b * 3) * .012;
        let r;
        if (p.b < .16) r = Math.sqrt(p.b / .16) * .1;
        else if (p.b < .5) r = .24 + ((p.b - .16) / .34 - .5) * .05 + puls;
        else r = .4 + ((p.b - .5) / .5 - .5) * .05 + puls;
        return [c + Math.cos(ang) * r * s, c + Math.sin(ang) * r * s];
      }
      if (kind === "anillo") {
        const ang = p.a * Math.PI * 2 + t * .05, r = (.34 + p.b * .12) * s;
        return [c + Math.cos(ang) * r, c + Math.sin(ang) * r];
      }
      const q = shape[p.i], ang = t * .06, co = Math.cos(ang), si = Math.sin(ang);
      return [c + (q[0] * co - q[1] * si) * s, c + (q[0] * si + q[1] * co) * s];
    }
    function draw(t) {
      const r = cv.getBoundingClientRect(), R = 60 * dpr;
      const lx = (mx - r.left) * dpr, ly = (my - r.top) * dpr, sz = 1.6 * dpr;
      ctx.clearRect(0, 0, W, W);
      for (const p of P) {
        const [tx, ty] = target(p, t);
        if (reduce) { p.x = tx; p.y = ty; } else {
          p.x += (tx - p.x) * p.k; p.y += (ty - p.y) * p.k;
          const dx = p.x - lx, dy = p.y - ly, d = Math.hypot(dx, dy);
          if (d < R && d > 0) { const push = (R - d) * .22; p.x += dx / d * push; p.y += dy / d * push; }
        }
        const rgb = cv.dataset.rgb; ctx.fillStyle = rgb ? (p.i % 7 === 0 ? `rgba(${rgb.split(',').map(v => Math.round(+v + (255 - v) * .5)).join(',')},1)` : `rgba(${rgb},${p.i % 3 ? .9 : .55})`) : (p.i % 9 === 0 ? `rgba(${PINK},1)` : `rgba(${LAV},.9)`);
        ctx.fillRect(p.x, p.y, sz, sz);
      }
    }
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(cv);
    addEventListener("resize", setup);
    setup();
    if (!reduce) {
      const loop = ts => { if (visible && !document.hidden) draw(ts / 1000); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  });
})();

/* v15 · órbita de Diferentes: al pasar o hacer clic en un punto se prende y muestra su texto; el asterisco desenfocado toma su color */
(() => {
  const orb = document.querySelector(".ed-orb");
  if (!orb) return;
  const dots = [...orb.querySelectorAll(".ed-orb__dot")], art = orb.querySelector(".ed-orb__art");
  function on(d) {
    dots.forEach(x => {
      const act = x === d;
      x.setAttribute("aria-pressed", act ? "true" : "false");
      document.getElementById(x.getAttribute("aria-controls")).hidden = !act;
    });
    if (art) art.style.setProperty("--oc", `rgb(${d.dataset.rgb})`);
  }
  dots.forEach(d => {
    d.addEventListener("click", () => on(d));
    d.addEventListener("mouseenter", () => on(d));
    d.addEventListener("focus", () => on(d));
  });
})();

/* v16 · Servicios: los diagramas se dibujan al aparecer en pantalla */
(() => {
  const dgs = document.querySelectorAll(".dg:not(.dg--mini):not(.dg--area)");
  if (!dgs.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target); e.target.classList.replace("espera", "traza");
    setTimeout(() => e.target.classList.remove("traza"), 2700);
  }), { threshold: .25 });
  dgs.forEach(d => { d.classList.add("espera"); io.observe(d); });
})();
/* v16 · mientras la portada está en pantalla, el menú no se pone blanco */
(() => {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  const portada = () => document.body.classList.toggle("en-portada", hero.getBoundingClientRect().bottom > 90);
  addEventListener("scroll", portada, { passive: true }); portada();
})();
