/* ==========================================================================
   Azura Films — Sección "Nuestro equipo": lista continua anclada (pin).
   Una sola lista con TODAS las filas montadas; la fila activa va abierta
   al centro del área visible y las vecinas quedan compactas (nombre
   atenuado + franja central de foto) arriba y abajo.

   MOVIMIENTO CONTINUO (sin fases ni tweens separados): el scroll se
   convierte en UN valor `p` (0 … N-1, "qué persona está en foco"), suavizado
   con inercia (PROGRESS_LERP). En cada fotograma se calcula el grado de
   apertura de cada fila a partir de su distancia d = |p - i|:

       o_i = 1                                  si d <= HOLD   (meseta de lectura)
       o_i = 0                                  si d >= REACH
       o_i = 1 - smoothstep((d-HOLD)/(REACH-HOLD))   en medio

   y TODO se deriva de o_i: altura de fila, clip-path/escala/x de la foto,
   color del nombre, opacity/translateY de cargo y descripción. La lista se
   traslada (y) para que el punto de foco —interpolado entre los centros de
   la fila k y la k+1— quede en el centro del área visible.

   Para agregar/quitar/cambiar un integrante: edita los <article class="azura-team-row">
   de #azuraTeamRows en productora.html.
   Medidas: --nav-h, --head-h (y --avail-h = 100svh - nav - head, en CSS) se
   miden aquí; el CSS dimensiona la foto por ALTURA (--photo-h) y este
   archivo lee el resultado renderizado.
   ========================================================================== */
(() => {
    "use strict";

    // --- Constantes ajustables -------------------------------------------
    // Una fila queda 100% abierta mientras |p - i| <= HOLD (meseta de lectura:
    // 2×HOLD = 44% del tramo de cada persona).
    const HOLD = 0.22;
    // A partir de |p - i| >= REACH la fila está totalmente compacta. La
    // transición ocupa ~(REACH-HOLD) ≈ 73% del recorrido entre personas y se
    // solapa (una cierra mientras la siguiente abre).
    const REACH = 0.95;
    // Scroll dedicado a pasar de una persona a la siguiente, en svh.
    const SCROLL_PER_PERSON_VH = 180;
    // Alto de una fila compacta, en px (nombre + franja de foto).
    const ROW_COMPACT_H = 80;
    // Inercia: fracción del camino al objetivo que `p` recorre por fotograma
    // (a 60 fps; se compensa por dt). Menor = más suave/lento.
    const PROGRESS_LERP = 0.12;
    // Cada fila solo se ve cuando está (o empieza a estar) abierta: su opacity
    // (autoAlpha + translateY 24→0) sube de 0 a 1 mientras su apertura `o` va de
    // NEIGHBOR_FADE_START a NEIGHBOR_FADE_END. En la meseta de una persona las
    // demás filas están ocultas; aparecen solo al hacer scroll.
    const NEIGHBOR_FADE_START = 0.02;
    const NEIGHBOR_FADE_END = 0.4;

    // Alto máximo de la foto activa, en px (tope en pantallas muy altas).
    const PHOTO_MAX_H = 760;
    // Ancho máximo del bloque de texto, pegado a la foto.
    const TEXT_MAX_WIDTH = "36vw";

    // Otros ajustes
    const LEAD_VH = 20;                 // scroll "de entrada/salida" con la primera/última abierta
    const ROW_PAD = 12;                 // aire arriba/abajo de la foto dentro de la fila (px)
    const PHOTO_RADIUS = "16px";        // mismo `round` en clip-path y border-radius, siempre
    const PHOTO_SCALE_CLOSED = 1.06;
    const PHOTO_SLIDE_PX = 0;           // entrada lateral de la foto (0 = entra derecha, sin deslizarse de lado)
    const TEXT_SLIDE_PX = 14;
    const NEIGHBOR_SLIDE_PX = 24;
    const NAME_SCALE_OPEN = 1.04;
    // El nombre solo se ve en la fila activa: alpha 0 → 1 mientras o va de NAME_FADE_FROM a 1
    // (las filas compactas muestran solo la franja de foto).
    const NAME_FADE_FROM = 0.2;
    const ENABLE_SNAP = true;
    const MOBILE_MAX = 768;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const pinwrap = document.getElementById("azuraTeamPinwrap");
    const head = pinwrap && pinwrap.querySelector(".azura-team-head");
    const viewport = document.querySelector(".azura-team-viewport");
    const rowsEl = document.getElementById("azuraTeamRows");
    const nav = document.getElementById("nav");
    if (!pinwrap || !head || !viewport || !rowsEl || !rowsEl.querySelector(".azura-team-row")) return;

    // Constantes -> variables CSS (el CSS hace la cuenta de --photo-h).
    pinwrap.style.setProperty("--row-compact-h", ROW_COMPACT_H + "px");
    pinwrap.style.setProperty("--photo-max-h", PHOTO_MAX_H + "px");
    pinwrap.style.setProperty("--row-pad", ROW_PAD + "px");
    pinwrap.style.setProperty("--team-radius", PHOTO_RADIUS);
    pinwrap.style.setProperty("--team-text-max", TEXT_MAX_WIDTH);

    // Las filas (foto, nombre, cargo, descripción) viven en productora.html, dentro de #azuraTeamRows.
    const rows = Array.from(rowsEl.querySelectorAll(".azura-team-row"));
    const N = rows.length;

    // Distancia de scroll real del pin: (N-1) pasos + entrada/salida.
    const SCROLL_VH = (N - 1) * SCROLL_PER_PERSON_VH + 2 * LEAD_VH;
    function sizePinwrap() {
        const navH = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
        pinwrap.style.height = "calc(" + SCROLL_VH + "svh + 100svh - " + navH + "px)";
    }
    sizePinwrap();

    const gsapReady = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
    if (prefersReducedMotion || !gsapReady) {
        pinwrap.style.height = "";   // el CSS (reduced-motion) lo deja auto
        return;
    }

    gsap.registerPlugin(ScrollTrigger);
    pinwrap.classList.add("is-anim");

    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const openness = (d) => (d <= HOLD ? 1 : d >= REACH ? 0 : 1 - smooth((d - HOLD) / (REACH - HOLD)));

    let st = null;
    let navH = 0;
    let layout = null;       // medidas de esta construcción
    let targetP = 0;
    let currentP = 0;
    let tickerOn = false;

    function measure() {
        navH = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
        pinwrap.style.setProperty("--nav-h", navH + "px");
        pinwrap.style.setProperty("--head-h", Math.ceil(head.getBoundingClientRect().height) + "px");
        sizePinwrap();
    }

    // progreso de scroll (0-1) -> p (0 … N-1)
    function pFromProgress(progress) {
        return clamp((progress * SCROLL_VH - LEAD_VH) / SCROLL_PER_PERSON_VH, 0, N - 1);
    }

    /* Un solo punto de verdad: dado p, calcula y escribe TODO. */
    function render(p) {
        const L = layout;
        const h = new Array(N);
        const o = new Array(N);
        for (let i = 0; i < N; i++) {
            o[i] = openness(Math.abs(p - i));
            h[i] = lerp(ROW_COMPACT_H, L.activeH, o[i]);
        }
        // arriba y centro de cada fila dentro de la lista
        const top = new Array(N);
        let acc = 0;
        for (let i = 0; i < N; i++) { top[i] = acc; acc += h[i]; }
        const center = (i) => top[i] + h[i] / 2;

        // foco: entre el centro de k y el de k+1, quieto mientras k está en meseta
        const k = clamp(Math.floor(p), 0, N - 1);
        let focus = center(k);
        if (k < N - 1) {
            const g = smooth((p - k - HOLD) / (1 - 2 * HOLD));
            focus = lerp(center(k), center(k + 1), g);
        }
        rowsEl.style.transform = "translate(0," + Math.round(L.viewportH / 2 - focus) + "px)";

        for (let i = 0; i < N; i++) {
            const P = L.parts[i];
            const oi = o[i];

            const show = smooth((oi - NEIGHBOR_FADE_START) / (NEIGHBOR_FADE_END - NEIGHBOR_FADE_START));
            P.row.style.height = h[i].toFixed(2) + "px";
            P.row.style.opacity = show.toFixed(3);
            P.row.style.visibility = show <= 0.001 ? "hidden" : "visible";
            P.row.style.transform = show >= 0.999 ? "" : "translate(0," + Math.round(NEIGHBOR_SLIDE_PX * (1 - show)) + "px)";

            // foto: recorte SIMÉTRICO (franja central), escala y entrada lateral
            const visH = lerp(L.stripH, L.photoH, oi);
            const Y = (50 * (1 - visH / L.photoH)).toFixed(3) + "%";
            P.media.style.clipPath = "inset(" + Y + " 0% " + Y + " 0% round " + PHOTO_RADIUS + ")";
            // transform 2D y "none" en reposo: la foto se vuelve a pintar nítida (sin capa escalada ni will-change)
            P.media.style.transform = oi >= 0.999 ? "none" : "translate(" + (P.from * (1 - oi)).toFixed(1) + "px,0) scale(" + lerp(PHOTO_SCALE_CLOSED, 1, oi).toFixed(4) + ")";

            // texto: x fijo; solo cambia en vertical
            const settle = 1 - smooth((oi - 0.1) / 0.5);
            P.copy.style.transform = "translate(0," + Math.round(P.shift * settle) + "px)";
            P.name.style.color = "rgba(246, 230, 218, " + smooth((oi - NAME_FADE_FROM) / (1 - NAME_FADE_FROM)).toFixed(3) + ")";
            P.name.style.transform = "scale(" + lerp(1, NAME_SCALE_OPEN, oi).toFixed(4) + ")";
            const t = smooth((oi - 0.55) / 0.45);
            const ty = "translate(0," + Math.round(TEXT_SLIDE_PX * (1 - oi)) + "px)";
            P.role.style.opacity = t.toFixed(3);
            P.role.style.transform = ty;
            P.desc.style.opacity = t.toFixed(3);
            P.desc.style.transform = ty;
        }
    }

    function tick() {
        const diff = targetP - currentP;
        if (Math.abs(diff) < 0.0004) {
            currentP = targetP;
            render(currentP);
            gsap.ticker.remove(tick);
            tickerOn = false;
            return;
        }
        // lerp independiente de la tasa de fotogramas (PROGRESS_LERP es por fotograma a 60 fps)
        const k = 1 - Math.pow(1 - PROGRESS_LERP, gsap.ticker.deltaRatio(60));
        currentP += diff * k;
        render(currentP);
    }
    function setTarget(p, jump) {
        targetP = p;
        if (jump) { currentP = p; render(p); return; }
        if (!tickerOn) { tickerOn = true; gsap.ticker.add(tick); }
    }

    function build() {
        if (st) { st.kill(); st = null; }
        measure();

        const isMobile = window.innerWidth <= MOBILE_MAX;
        const viewportH = viewport.getBoundingClientRect().height;   // = --avail-h
        const slot0 = rows[0].querySelector(".azura-team-media-slot");
        const photoH = Math.max(Math.round(slot0.getBoundingClientRect().height), ROW_COMPACT_H);
        const stripH = ROW_COMPACT_H - 2 * ROW_PAD;

        const parts = rows.map((row) => {
            const copy = row.querySelector(".azura-team-copy");
            const name = row.querySelector(".azura-team-name");
            const desc = row.querySelector(".azura-team-desc");
            // medir el texto sin transformaciones (offsetHeight no las incluye)
            copy.style.maxHeight = "";
            desc.classList.remove("is-clamped");
            // Último recurso: si el texto es más alto que la foto, 3 líneas.
            if (!isMobile && copy.offsetHeight > photoH) desc.classList.add("is-clamped");
            if (!isMobile && copy.offsetHeight > photoH) copy.style.maxHeight = photoH + "px";
            const metaH = copy.offsetHeight - name.offsetHeight;
            // Cuánto baja el bloque en estado compacto para que el nombre quede centrado
            // en la fila: desktop (bloque centrado) la mitad del resto; móvil (bloque
            // anclado abajo) hasta el centro de la fila compacta.
            const shift = isMobile
                ? Math.max(0, copy.offsetHeight + ROW_PAD - name.offsetHeight / 2 - ROW_COMPACT_H / 2)
                : metaH / 2;
            const reverse = row.classList.contains("azura-team-row--reverse");
            return {
                row, copy, name, desc,
                media: row.querySelector(".azura-team-media"),
                role: row.querySelector(".azura-team-role"),
                shift,
                // foto a la izquierda => entra desde la izquierda (x negativo)
                from: isMobile ? 0 : (reverse ? PHOTO_SLIDE_PX : -PHOTO_SLIDE_PX),
            };
        });

        layout = { viewportH, photoH, stripH, activeH: photoH + 2 * ROW_PAD, parts };

        st = ScrollTrigger.create({
            trigger: pinwrap,
            // el panel sticky vive en top: --nav-h
            start: () => "top top+=" + navH,
            end: "bottom bottom",
            invalidateOnRefresh: true,
            onUpdate: (self) => setTarget(pFromProgress(self.progress), false),
            onRefresh: (self) => setTarget(pFromProgress(self.progress), true),
            // Snap solo cuando el scroll se detiene (nunca en medio del gesto), hacia
            // el centro de la meseta de cada persona.
            snap: ENABLE_SNAP ? {
                snapTo: rows.map((_, i) => (LEAD_VH + i * SCROLL_PER_PERSON_VH) / SCROLL_VH),
                delay: 0.15,
                duration: { min: 0.5, max: 1.1 },
                ease: "power2.inOut",
            } : undefined,
        });
        setTarget(pFromProgress(st.progress), true);
    }

    function rebuild() {
        build();
        ScrollTrigger.refresh();
    }

    build();

    window.addEventListener("load", rebuild);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild);

    let resizeTimer = null;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(rebuild, 150);
    });
})();
