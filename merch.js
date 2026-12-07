/* ==========================================================================
   Merchandising — selector de pestañas (Uniformes | Piezas promocionales) y
   apertura del Lightbox desde las miniaturas. Reemplaza al antiguo bloque de
   script.js (una sola fuente de verdad: el DOM + este archivo).

   Para agregar un producto o foto: en productora.html copia un
   <div class="merch-card"> dentro del panel (data-merch-group) que corresponda.
   Para otra categoría: duplica un botón .merch-tab (con aria-controls) y su panel
   .merch-grid role="tabpanel". Nada aquí necesita cambios.
   ========================================================================== */
(() => {
    "use strict";

    const tabs = Array.from(document.querySelectorAll(".merch-tab"));
    const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
    if (!tabs.length || panels.some((p) => !p)) return;

    const OUT_MS = 90;      // el panel actual se desvanece
    const IN_MS = 260;      // el nuevo entra (fade + translateY)
    const IN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
    const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Estado vacío: un panel sin productos muestra "Próximamente" en vez de quedar en blanco.
    panels.forEach((panel, i) => {
        if (!panel.querySelector(".merch-card")) {
            const p = document.createElement("p");
            p.className = "merch-empty";
            p.textContent = "Próximamente";
            panel.appendChild(p);
            console.warn("[merch] La categoría '" + tabs[i].textContent.trim() + "' no tiene productos.");
        }
    });

    let current = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
    let seq = 0;

    function paintTabs(i) {
        tabs.forEach((t, k) => {
            const on = k === i;
            t.classList.toggle("is-active", on);
            t.setAttribute("aria-selected", on ? "true" : "false");
            t.tabIndex = on ? 0 : -1;
        });
    }

    function select(i, { focus = false, animate = true } = {}) {
        if (focus) tabs[i].focus();
        if (i === current && !panels[i].hidden) return;
        if (window.Lightbox && window.Lightbox.isOpen()) window.Lightbox.close({ immediate: true });

        const from = current;
        current = i;
        paintTabs(i);
        const my = ++seq;
        panels.forEach((p) => p.getAnimations().forEach((a) => a.cancel()));

        const swap = () => {
            panels.forEach((p, k) => { p.hidden = k !== i; });
            if (animate && !reduce()) {
                panels[i].animate(
                    [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }],
                    { duration: IN_MS, easing: IN_EASE }
                );
            }
        };

        if (animate && !reduce() && !panels[from].hidden && from !== i) {
            // los demás paneles ya están ocultos; el actual hace fade-out y luego entra el nuevo
            panels.forEach((p, k) => { if (k !== from) p.hidden = true; });
            panels[from].animate(
                [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px)" }],
                { duration: OUT_MS, easing: "ease-in", fill: "forwards" }
            ).finished.then(() => { if (my === seq) swap(); }).catch(() => { if (my === seq) swap(); });
        } else {
            swap();
        }
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener("click", () => select(i));
        tab.addEventListener("keydown", (e) => {
            let n = null;
            if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
            else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
            else if (e.key === "Home") n = 0;
            else if (e.key === "End") n = tabs.length - 1;
            if (n === null) return;
            e.preventDefault();
            select(n, { focus: true });
        });
    });

    // Estado inicial coherente: Uniformes (el primero) activo y su contenido visible.
    paintTabs(current);
    panels.forEach((p, k) => { p.hidden = k !== current; });

    // Sin selección nativa (tinte azul) al hacer doble clic en una miniatura o en el lightbox.
    const noSelect = (el) => el && el.closest && el.closest(".merch-card-media, .lb");
    document.addEventListener("mousedown", (e) => { if (e.detail > 1 && noSelect(e.target)) e.preventDefault(); });
    document.addEventListener("selectstart", (e) => { if (noSelect(e.target.nodeType === 1 ? e.target : e.target.parentElement)) e.preventDefault(); });
    document.addEventListener("dblclick", (e) => { if (noSelect(e.target)) { const s = window.getSelection(); if (s) s.removeAllRanges(); } });

    // Lightbox: las miniaturas del panel ACTIVO forman la galería.
    panels.forEach((panel) => {
        panel.addEventListener("click", (e) => {
            const btn = e.target.closest(".merch-card-media");
            if (!btn || !panel.contains(btn) || !window.Lightbox) return;
            const buttons = Array.from(panel.querySelectorAll(".merch-card-media"));
            const items = buttons.map((b) => {
                const im = b.querySelector("img");
                const card = b.closest(".merch-card");
                const h = card && card.querySelector("h3");
                const d = card && card.querySelector("p");
                return {
                    src: (im.dataset.full || im.currentSrc || im.src),
                    alt: im.alt,
                    title: h ? h.textContent.trim() : "",
                    desc: d ? d.textContent.trim() : "",
                    thumb: im,
                };
            });
            window.Lightbox.open(items, buttons.indexOf(btn), btn);
        });
    });
})();
