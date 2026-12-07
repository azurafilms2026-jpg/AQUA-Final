/* ==========================================================================
   Azura Films — Secuencia de apertura (logo grande -> logo del navbar,
   título "Quiénes somos") dentro del MISMO panel sticky que ya usa el
   texto de la sección (azuraAboutStripWrap/azuraAboutStrip). Un solo
   wrap, un solo timeline con scrub, fases solapadas — nada de un wrap
   separado para el logo que deje un tramo de scroll sin contenido antes
   de llegar al siguiente panel. La cascada de palabras del texto sigue
   viviendo en script.js (vanilla, ya funciona); aquí solo se reajusta
   su ventana de progreso para que caiga dentro de este mismo timeline.
   ========================================================================== */
(() => {
    "use strict";

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const wrap = document.getElementById("azuraAboutStripWrap");
    const introLogo = document.getElementById("azuraIntroLogo");
    const navLogo = document.querySelector(".brand img");
    const navLinks = document.getElementById("navLinks");
    const tag = document.getElementById("azuraSomosTag");
    const hint = document.getElementById("azuraAboutHint");
    const copy = document.getElementById("azuraAboutCopy");
    const scrollCue = document.getElementById("azuraScrollCue");

    if (!wrap || !introLogo || !navLogo) return;

    const gsapReady = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";

    if (prefersReducedMotion || !gsapReady) {
        // Preferencia del usuario, o el CDN de GSAP no cargó: estado final
        // directo, nada se queda oculto a medias.
        introLogo.style.display = "none";
        if (scrollCue) scrollCue.style.display = "none";
        navLogo.style.opacity = "1";
        return;
    }

    gsap.registerPlugin(ScrollTrigger);

    /* -----------------------------------------------------------------
       Título "Quiénes somos" — máscara por palabra para su entrada
       (se arma en JS, igual que el resto de los efectos de palabra del
       sitio, para no tocar a mano el markup de la sección existente).
    ----------------------------------------------------------------- */
    let maskWords = [];
    if (tag) {
        const originalText = tag.textContent.trim();
        const words = originalText.split(/\s+/).filter(Boolean);
        tag.setAttribute("aria-label", originalText);
        tag.textContent = "";
        const frag = document.createDocumentFragment();
        words.forEach((w, i) => {
            const mask = document.createElement("span");
            mask.className = "azura-intro-mask";
            mask.setAttribute("aria-hidden", "true");
            const inner = document.createElement("span");
            inner.className = "azura-intro-mask-word";
            inner.textContent = w;
            mask.appendChild(inner);
            frag.appendChild(mask);
            if (i < words.length - 1) frag.appendChild(document.createTextNode(" "));
        });
        tag.appendChild(frag);
        maskWords = Array.from(tag.querySelectorAll(".azura-intro-mask-word"));
    }

    /* -----------------------------------------------------------------
       FLIP manual: centro a centro + razón de escala entre el logo
       grande y el logo real del navbar (que nunca cambia de tamaño:
       solo se le anima la opacidad).
    ----------------------------------------------------------------- */
    function computeFlip() {
        const startRect = introLogo.getBoundingClientRect();
        const endRect = navLogo.getBoundingClientRect();
        const startCenterX = startRect.left + startRect.width / 2;
        const startCenterY = startRect.top + startRect.height / 2;
        const endCenterX = endRect.left + endRect.width / 2;
        const endCenterY = endRect.top + endRect.height / 2;
        return {
            x: endCenterX - startCenterX,
            y: endCenterY - startCenterY,
            scale: endRect.width / startRect.width,
        };
    }

    let tl = null;

    // Posiciones (fracción 0-1 del progreso total del wrap). El viaje del
    // logo ocupa 0 -> logoEnd (~90vh de un recorrido real de ~200vh). El
    // crossfade vive DESPUÉS de que el FLIP termina su recorrido: el logo
    // del navbar nunca aparece mientras el grande todavía se sigue
    // moviendo/escalando hacia una posición distinta — nunca hay dos
    // logos en sitios diferentes a la vez. Tras el crossfade hay una
    // pausa corta (copyRevealStart) antes de destapar "Quiénes somos", y
    // el recorrido de la etiqueta y del texto palabra por palabra
    // (ver CASCADE_* en script.js) ahora es más largo — mismo contenido,
    // repartido en más scroll real — para que la animación letra por
    // letra se note y se pueda seguir con calma, no de un salto.
    const PHASE = {
        logoStart: 0,
        logoEnd: 0.45,
        crossfadeStart: 0.44,
        crossfadeEnd: 0.45,
        copyRevealStart: 0.48,
        copyRevealDuration: 0.02,
        tagStart: 0.52,
        tagWordDuration: 0.15,
        tagStagger: 0.1,
        hintStart: 0.95,
        hintEnd: 1,
    };

    function buildTimeline() {
        if (tl) {
            if (tl.scrollTrigger) tl.scrollTrigger.kill();
            tl.kill();
        }

        const flip = computeFlip();

        tl = gsap.timeline({
            scrollTrigger: {
                trigger: wrap,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.6,
            },
        });

        // Logo: se encoge y se traslada hasta el sitio exacto del logo
        // real del navbar. Único tween de transform para todo el viaje,
        // ease:"none" (el suavizado ya lo da el scrub de arriba).
        tl.to(introLogo, {
            x: flip.x,
            y: flip.y,
            scale: flip.scale,
            ease: "none",
            duration: PHASE.logoEnd - PHASE.logoStart,
        }, PHASE.logoStart);

        if (scrollCue) {
            tl.to(scrollCue, { autoAlpha: 0, duration: 0.08, ease: "none" }, 0);
        }

        // Intercambio: el FLIP ya terminó (crossfadeStart >= logoEnd), el
        // logo grande está exactamente encima del logo real del navbar,
        // así que el cruce de opacidades (muy corto, casi instantáneo)
        // no se nota como salto.
        tl.to(introLogo, { opacity: 0, duration: PHASE.crossfadeEnd - PHASE.crossfadeStart }, PHASE.crossfadeStart);
        tl.to(navLogo, { opacity: 1, duration: PHASE.crossfadeEnd - PHASE.crossfadeStart }, PHASE.crossfadeStart);

        // El bloque "Quiénes somos" completo (etiqueta + texto + hint)
        // se destapa de una vez con autoAlpha: antes de este punto no
        // existe ni para el layout de interacción (pointer-events)
        // ni visualmente — ni rastro del fondo de la píldora.
        if (copy) {
            tl.to(copy, { autoAlpha: 1, duration: PHASE.copyRevealDuration }, PHASE.copyRevealStart);
        }

        // Título "Quiénes somos": su máscara por palabra entra ya con el
        // bloque visible, mientras el logo todavía se está encogiendo.
        if (maskWords.length) {
            tl.fromTo(maskWords, {
                yPercent: 110,
                rotate: 8,
                skewY: 4,
            }, {
                yPercent: 0,
                rotate: 0,
                skewY: 0,
                duration: PHASE.tagWordDuration,
                stagger: PHASE.tagStagger,
                ease: "power4.out",
            }, PHASE.tagStart);
        }

        // "Desplaza para descubrir": solo al final, cuando ya está todo
        // en pantalla (logo en el navbar, título y texto revelados).
        if (hint) {
            tl.to(hint, { autoAlpha: 1, duration: PHASE.hintEnd - PHASE.hintStart }, PHASE.hintStart);
        }
    }

    // Estados iniciales ocultos: antes de armar el timeline, para que su
    // primer render ya parta de "oculto" en vez de animar desde el valor
    // por defecto de la hoja de estilos.
    gsap.set(navLogo, { opacity: 0 });
    if (copy) gsap.set(copy, { autoAlpha: 0 });
    if (hint) gsap.set(hint, { autoAlpha: 0 });

    // El timeline con scrub se arma de una vez, sin esperar a que termine
    // la entrada del logo (fase 1, más abajo). Esperar a su onComplete
    // dependía de requestAnimationFrame, que en algunos entornos (pestaña
    // en segundo plano durante la carga, dispositivos lentos) puede
    // tardar o no llegar a disparar nunca — y sin eso, el scroll entero
    // se quedaba sin reaccionar. El pequeño desfase de medir el rect del
    // logo grande un instante antes de que termine su propio fade/subida
    // (unos 18px en Y) es imperceptible frente al recorrido real del FLIP.
    buildTimeline();

    gsap.set(introLogo, { opacity: 0, y: 18 });
    gsap.to(introLogo, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        ease: "power2.out",
    });

    if (navLinks) {
        gsap.set(navLinks, { opacity: 0 });
        gsap.to(navLinks, { opacity: 1, duration: 0.7, delay: 0.15, ease: "power2.out" });
    }

    // Tras cargar fuentes e imágenes el logo real del navbar puede haber
    // cambiado de posición/tamaño por un reflow — se vuelve a medir el
    // FLIP desde cero, no solo se refresca el ScrollTrigger. Pero
    // reconstruir el timeline (mata el anterior y crea uno nuevo) puede
    // interrumpir la entrada del logo grande si "load" dispara mientras
    // esa animación de 0.8s todavía está corriendo — el logo se quedaba
    // congelado a medio desvanecer. Se espera a que la entrada termine
    // con margen antes de reconstruir.
    window.addEventListener("load", () => {
        setTimeout(() => {
            buildTimeline();
            ScrollTrigger.refresh();
        }, 900);
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(buildTimeline, 150);
    });
})();
