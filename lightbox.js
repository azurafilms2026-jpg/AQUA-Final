/* ==========================================================================
   Lightbox reutilizable (sin dependencias). Se monta una sola vez en <body>.

   Uso:   Lightbox.open(items, index, openerEl)
          items = [{ src, alt, title, desc, thumb }]   (thumb = <img> de la miniatura,
                  de donde crece/a donde vuelve la animación FLIP)
          Lightbox.close({ immediate: true })           (cierra sin animar)
          Lightbox.isOpen()

   Velocidad de la animación: constantes de abajo (milisegundos / curva).
   Solo se animan `transform` y `opacity`. Con prefers-reduced-motion: fade simple.
   ========================================================================== */
(() => {
    "use strict";

    // --- Ajustes de animación ------------------------------------------------
    const OPEN_MS = 420;                        // la imagen crece desde la miniatura
    const CLOSE_MS = 340;                       // vuelve a la miniatura
    const NAV_MS = 300;                         // cambio ‹ ›
    const BACKDROP_MS = 300;                    // fade del fondo
    const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
    const SWIPE_CLOSE_PX = 90;                  // deslizar hacia abajo (móvil)
    const SWIPE_NAV_PX = 60;                    // deslizar de lado (móvil)

    const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let root, backdrop, stage, img, titleEl, descEl, countEl, closeBtn, prevBtn, nextBtn;
    let items = [], index = 0, opener = null, open = false, busy = false, token = 0;
    let lockState = null;

    function build() {
        if (root) return;
        root = document.createElement("div");
        root.className = "lb";
        root.hidden = true;
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.innerHTML =
            '<div class="lb-backdrop"></div>' +
            '<figure class="lb-stage">' +
                '<img class="lb-img" draggable="false" alt="">' +
                '<figcaption class="lb-caption"><h3 class="lb-title"></h3><p class="lb-desc"></p></figcaption>' +
            '</figure>' +
            '<button type="button" class="lb-btn lb-close" aria-label="Cerrar">✕</button>' +
            '<button type="button" class="lb-btn lb-nav lb-prev" aria-label="Anterior">‹</button>' +
            '<button type="button" class="lb-btn lb-nav lb-next" aria-label="Siguiente">›</button>' +
            '<span class="lb-count" aria-live="polite"></span>';
        document.body.appendChild(root);

        backdrop = root.querySelector(".lb-backdrop");
        stage = root.querySelector(".lb-stage");
        img = root.querySelector(".lb-img");
        titleEl = root.querySelector(".lb-title");
        descEl = root.querySelector(".lb-desc");
        countEl = root.querySelector(".lb-count");
        closeBtn = root.querySelector(".lb-close");
        prevBtn = root.querySelector(".lb-prev");
        nextBtn = root.querySelector(".lb-next");

        closeBtn.addEventListener("click", () => close());
        prevBtn.addEventListener("click", () => go(-1));
        nextBtn.addEventListener("click", () => go(1));
        // clic en el fondo (cualquier cosa que no sea imagen, texto o botones)
        root.addEventListener("click", (e) => {
            if (e.target.closest(".lb-img, .lb-caption, .lb-btn")) return;
            close();
        });
        document.addEventListener("keydown", onKey);
        bindSwipe();
    }

    /* ---------- scroll lock sin salto ---------- */
    function lockScroll() {
        const de = document.documentElement;
        const sbw = window.innerWidth - de.clientWidth;
        const header = document.querySelector(".site-header");
        lockState = { overflow: de.style.overflow, pad: document.body.style.paddingRight, hpad: header ? header.style.paddingRight : "" };
        de.style.overflow = "hidden";
        if (sbw > 0) {
            document.body.style.paddingRight = sbw + "px";
            if (header) header.style.paddingRight = sbw + "px";
        }
        if (window.lenis && typeof window.lenis.stop === "function") window.lenis.stop();
    }
    function unlockScroll() {
        if (!lockState) return;
        const header = document.querySelector(".site-header");
        document.documentElement.style.overflow = lockState.overflow;
        document.body.style.paddingRight = lockState.pad;
        if (header) header.style.paddingRight = lockState.hpad;
        lockState = null;
        if (window.lenis && typeof window.lenis.start === "function") window.lenis.start();
    }

    /* ---------- contenido ---------- */
    function preload(i) {
        const it = items[(i + items.length) % items.length];
        if (it) { const im = new Image(); im.src = it.src; }
    }
    function fill(i) {
        const it = items[i];
        img.src = it.src;
        img.alt = it.alt || it.title || "";
        titleEl.textContent = it.title || "";
        descEl.textContent = it.desc || "";
        descEl.hidden = !it.desc;
        root.setAttribute("aria-label", it.title || "Imagen ampliada");
        const multi = items.length > 1;
        prevBtn.hidden = nextBtn.hidden = countEl.hidden = !multi;
        countEl.textContent = (i + 1) + " / " + items.length;
        if (multi) { preload(i + 1); preload(i - 1); }
    }
    function decoded() {
        return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    }

    // transform FLIP: de la miniatura (First) al estado final (Last)
    function flipFrom(thumb) {
        const f = thumb.getBoundingClientRect();
        const l = img.getBoundingClientRect();
        const s = f.width / l.width;
        const dx = f.left + f.width / 2 - (l.left + l.width / 2);
        const dy = f.top + f.height / 2 - (l.top + l.height / 2);
        return "translate(" + dx + "px," + dy + "px) scale(" + s + ")";
    }

    async function openAt(list, i, from) {
        build();
        if (open) return;
        items = list; index = i; opener = from || null; open = true;
        const my = ++token;
        lockScroll();
        root.hidden = false;
        fill(index);
        root.classList.add("is-open");
        await decoded();
        if (my !== token) return;

        const thumb = items[index].thumb;
        const reduce = reduceMotion();
        backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 200 : BACKDROP_MS, easing: "ease-out", fill: "backwards" });
        stage.querySelector(".lb-caption").animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 200 : OPEN_MS, delay: reduce ? 0 : OPEN_MS * 0.4, easing: "ease-out", fill: "backwards" });
        root.querySelectorAll(".lb-btn, .lb-count").forEach((b) => b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 200 : BACKDROP_MS, delay: reduce ? 0 : 120, fill: "backwards" }));

        if (thumb && !reduce) {
            const a = img.animate([{ transform: flipFrom(thumb), opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: OPEN_MS, easing: EASE, fill: "backwards" });
            thumb.style.visibility = "hidden";
            busy = true;
            a.finished.catch(() => {}).then(() => { busy = false; });
        } else {
            img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "backwards" });
        }
        closeBtn.focus({ preventScroll: true });
    }

    function close(opts) {
        if (!open) return Promise.resolve();
        open = false;
        const my = ++token;
        const immediate = opts && opts.immediate;
        const thumb = items[index] && items[index].thumb;
        const reduce = reduceMotion();
        const finish = () => {
            if (my !== token) return;
            root.hidden = true;
            root.classList.remove("is-open");
            root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
            items.forEach((it) => { if (it.thumb) it.thumb.style.visibility = ""; });
            unlockScroll();
            busy = false;
            if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
            opener = null;
        };
        if (immediate) { finish(); return Promise.resolve(); }

        const dur = reduce ? 200 : CLOSE_MS;
        const fade = (el, ms) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-in", fill: "forwards" });
        const anims = [fade(backdrop, reduce ? 200 : BACKDROP_MS)];
        root.querySelectorAll(".lb-btn, .lb-count, .lb-caption").forEach((el) => anims.push(fade(el, Math.min(dur, 220))));
        if (thumb && !reduce) {
            // la imagen vuelve a la miniatura (que sigue oculta hasta el final: sin duplicados ni saltos)
            const cur = getComputedStyle(img).transform;
            anims.push(img.animate([{ transform: cur === "none" ? "none" : cur }, { transform: flipFrom(thumb) }], { duration: dur, easing: EASE, fill: "forwards" }));
        } else {
            anims.push(fade(img, dur));
        }
        busy = true;
        return Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(finish);
    }

    async function go(dir) {
        if (!open || items.length < 2 || busy) return;
        busy = true;
        const my = token;
        const reduce = reduceMotion();
        const out = reduce ? 0 : -dir * 28;
        const dur = reduce ? 160 : NAV_MS;
        const first = items[index].thumb;
        await Promise.all([
            img.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(" + out + "px)" }], { duration: dur * 0.45, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}),
            stage.querySelector(".lb-caption").animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.45, fill: "forwards" }).finished.catch(() => {}),
        ]);
        if (my !== token || !open) { busy = false; return; }
        if (first) first.style.visibility = "";
        index = (index + dir + items.length) % items.length;
        fill(index);
        await decoded();
        if (my !== token || !open) { busy = false; return; }
        if (items[index].thumb) items[index].thumb.style.visibility = "hidden";
        img.getAnimations().forEach((a) => a.cancel());
        stage.querySelector(".lb-caption").getAnimations().forEach((a) => a.cancel());
        stage.querySelector(".lb-caption").animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.6, easing: "ease-out" });
        await img.animate([{ opacity: 0, transform: "translateX(" + (-out) + "px)" }, { opacity: 1, transform: "none" }], { duration: dur * 0.7, easing: EASE }).finished.catch(() => {});
        busy = false;
    }

    /* ---------- teclado + focus trap ---------- */
    function onKey(e) {
        if (!open) return;
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
        else if (e.key === "Tab") {
            const f = Array.from(root.querySelectorAll("button")).filter((b) => !b.hidden && b.offsetParent !== null);
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1];
            if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
            else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    }

    /* ---------- swipe (móvil): abajo = cerrar, lados = navegar ---------- */
    function bindSwipe() {
        let sx = 0, sy = 0, dragging = false, mode = null;
        root.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "mouse" || e.target.closest(".lb-btn")) return;
            dragging = true; mode = null; sx = e.clientX; sy = e.clientY;
        });
        root.addEventListener("pointermove", (e) => {
            if (!dragging) return;
            const dx = e.clientX - sx, dy = e.clientY - sy;
            if (!mode && Math.hypot(dx, dy) > 10) mode = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
            if (mode === "y" && dy > 0) {
                stage.style.transform = "translateY(" + dy + "px)";
                stage.style.opacity = String(Math.max(0.3, 1 - dy / 400));
            }
        });
        const end = (e) => {
            if (!dragging) return;
            dragging = false;
            const dx = e.clientX - sx, dy = e.clientY - sy;
            stage.style.transform = ""; stage.style.opacity = "";
            if (mode === "y" && dy > SWIPE_CLOSE_PX) close();
            else if (mode === "x" && Math.abs(dx) > SWIPE_NAV_PX) go(dx < 0 ? 1 : -1);
        };
        root.addEventListener("pointerup", end);
        root.addEventListener("pointercancel", end);
    }

    window.Lightbox = {
        open: openAt,
        close,
        isOpen: () => open,
    };
})();
