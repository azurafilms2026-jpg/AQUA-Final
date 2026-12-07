(() => {
    "use strict";

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // El fondo en video del escenario no se puede pausar ni ralentizar por
    // CSS. Si el usuario prefiere menos movimiento, se queda quieto
    // en su primer cuadro; si no, reproduce las olas un poco más lento de lo normal.
    const escenarioBgVideo = document.querySelector(".escenario-bg-video");
    if (escenarioBgVideo) {
        if (prefersReducedMotion) {
            escenarioBgVideo.pause();
            escenarioBgVideo.removeAttribute("autoplay");
        } else {
            // Algunos navegadores ignoran playbackRate si se fija antes de
            // que el video tenga metadata, o lo resetean al empezar a
            // reproducir — se fija en los tres momentos para que no falle.
            const ralentizar = () => { escenarioBgVideo.playbackRate = 0.6; };
            ralentizar();
            escenarioBgVideo.addEventListener("loadedmetadata", ralentizar);
            escenarioBgVideo.addEventListener("play", ralentizar);
        }
    }

    /* ---------------------------------------------------------------------
       Smooth scroll for every [data-target]. A target inside the pinned
       escenario (data-lamina-index) is routed through irALamina; every
       other target uses the native scrollIntoView.
    --------------------------------------------------------------------- */
    document.querySelectorAll("[data-target]").forEach((el) => {
        el.addEventListener("click", () => {
            const targetSelector = el.getAttribute("data-target");
            if (targetSelector === "#top") {
                window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
                return;
            }
            const target = document.querySelector(targetSelector);
            if (target && target.dataset.laminaIndex !== undefined) {
                irALamina(Number(target.dataset.laminaIndex));
            } else if (target) {
                target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
            }
            closeMobileNav();
        });
    });

    /* ---------------------------------------------------------------------
       Nav: shadow on scroll
    --------------------------------------------------------------------- */
    const nav = document.getElementById("nav");
    const onScroll = () => {
        nav.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    /* ---------------------------------------------------------------------
       Mobile nav toggle
    --------------------------------------------------------------------- */
    const navToggle = document.getElementById("navToggle");
    const navLinks = document.getElementById("navLinks");
    const navScrim = document.getElementById("navScrim");

    function openMobileNav() {
        navLinks.classList.add("is-open");
        navScrim.hidden = false;
        navToggle.setAttribute("aria-expanded", "true");
        navToggle.setAttribute("aria-label", "Cerrar menú");
    }
    function closeMobileNav() {
        navLinks.classList.remove("is-open");
        navScrim.hidden = true;
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.setAttribute("aria-label", "Abrir menú");
    }
    navToggle.addEventListener("click", () => {
        const isOpen = navLinks.classList.contains("is-open");
        isOpen ? closeMobileNav() : openMobileNav();
    });
    navScrim.addEventListener("click", closeMobileNav);
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeMobileNav();
    });

    /* ---------------------------------------------------------------------
       Active nav link on scroll
    --------------------------------------------------------------------- */
    const navButtons = Array.from(navLinks.querySelectorAll("button"));
    const sectionMap = new Map();
    navButtons.forEach((btn) => {
        const section = document.querySelector(btn.getAttribute("data-target"));
        if (section) sectionMap.set(section, btn);
    });

    if ("IntersectionObserver" in window && sectionMap.size) {
        const navObserver = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    const btn = sectionMap.get(entry.target);
                    if (!btn) return;
                    if (entry.isIntersecting) {
                        navButtons.forEach((b) => b.classList.remove("is-active"));
                        btn.classList.add("is-active");
                    }
                });
            },
            { rootMargin: "-45% 0px -45% 0px" }
        );
        sectionMap.forEach((_, section) => navObserver.observe(section));
    }

    /* ---------------------------------------------------------------------
       Scroll reveal animations
    --------------------------------------------------------------------- */
    const revealEls = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && !prefersReducedMotion) {
        const revealObserver = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    entry.target.classList.toggle("is-visible", entry.isIntersecting);
                });
            },
            { threshold: 0.15 }
        );
        revealEls.forEach((el) => revealObserver.observe(el));
    } else {
        revealEls.forEach((el) => el.classList.add("is-visible"));
    }

    /* ---------------------------------------------------------------------
       Escenario inmersivo — panel fijo con 2 láminas verticales
       (header + "¿Qué es Aqua?"). Estado y funciones viven a nivel
       superior (no dentro de un if), así que irALamina es una declaración
       normal, sin necesitar un placeholder reasignado más tarde: si
       #escenario no existe en el DOM, la función simplemente no hace nada.
    --------------------------------------------------------------------- */
    const escenario = document.getElementById("escenario");
    const escenarioPanel = document.getElementById("escenarioPanel");
    const laminas = escenario ? Array.from(escenario.querySelectorAll(".lamina")) : [];

    let laminaActiva = 0;

    function pintarLaminas() {
        laminas.forEach((lamina, i) => {
            lamina.classList.remove("es-anterior", "es-activa", "es-siguiente");
            const activa = i === laminaActiva;
            if (i < laminaActiva) lamina.classList.add("es-anterior");
            else if (activa) lamina.classList.add("es-activa");
            else lamina.classList.add("es-siguiente");
            lamina.setAttribute("aria-hidden", activa ? "false" : "true");
            lamina.querySelectorAll("button, a[href]").forEach((el) => {
                el.tabIndex = activa ? 0 : -1;
            });
        });
    }

    // El scroll vertical es la única fuente de verdad para el eje vertical:
    // esta función solo le pide al navegador que scrollee — el listener de
    // scroll de más abajo es quien realmente actualiza laminaActiva y pinta.
    function irALamina(i) {
        if (!escenario || !laminas.length) return;
        const destino = Math.max(0, Math.min(laminas.length - 1, i));
        const inicioEscenario = escenario.offsetTop;
        const recorrido = Math.max(escenario.offsetHeight - window.innerHeight, 1);
        const top = inicioEscenario + (destino / (laminas.length - 1)) * recorrido;
        window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    }

    function actualizarEscenario() {
        if (!escenario || !laminas.length) return;
        const inicioEscenario = escenario.offsetTop;
        const recorrido = Math.max(escenario.offsetHeight - window.innerHeight, 1);
        let avance = (window.scrollY - inicioEscenario) / recorrido;
        avance = Math.max(0, Math.min(1, avance));
        const nuevoIndice = Math.round(avance * (laminas.length - 1));
        if (nuevoIndice !== laminaActiva) {
            laminaActiva = nuevoIndice;
            pintarLaminas();
        }
    }

    if (escenario && escenarioPanel && laminas.length) {
        let escenarioFrame = null;
        const solicitarActualizacionEscenario = () => {
            if (escenarioFrame) return;
            escenarioFrame = requestAnimationFrame(() => {
                escenarioFrame = null;
                actualizarEscenario();
            });
        };
        window.addEventListener("scroll", solicitarActualizacionEscenario, { passive: true });
        window.addEventListener("resize", solicitarActualizacionEscenario);

        pintarLaminas();
    }

    /* ---------------------------------------------------------------------
       Countdown timer
    --------------------------------------------------------------------- */
    const countdown = document.getElementById("countdown");
    if (countdown) {
        const targetDate = new Date(countdown.dataset.targetDate).getTime();
        const fields = {
            days: countdown.querySelector('[data-cd="days"]'),
            hours: countdown.querySelector('[data-cd="hours"]'),
            mins: countdown.querySelector('[data-cd="mins"]'),
            secs: countdown.querySelector('[data-cd="secs"]'),
        };
        const pad = (n) => String(n).padStart(2, "0");
        let timer;

        const tick = () => {
            const diff = targetDate - Date.now();
            if (diff <= 0) {
                fields.days.textContent = "00";
                fields.hours.textContent = "00";
                fields.mins.textContent = "00";
                fields.secs.textContent = "00";
                clearInterval(timer);
                return;
            }
            const days = Math.floor(diff / 86400000);
            const hours = Math.floor((diff % 86400000) / 3600000);
            const mins = Math.floor((diff % 3600000) / 60000);
            const secs = Math.floor((diff % 60000) / 1000);
            fields.days.textContent = pad(days);
            fields.hours.textContent = pad(hours);
            fields.mins.textContent = pad(mins);
            fields.secs.textContent = pad(secs);
        };
        tick();
        timer = setInterval(tick, 1000);
    }

    /* ---------------------------------------------------------------------
       Galería — las fotos viven en index.html (#galleryMarquee); aquí solo se
       leen sus datos (src, alt y data-title / data-desc / data-fact) para la
       vista ampliada.
    --------------------------------------------------------------------- */
    const galleryMarquee = document.getElementById("galleryMarquee");
    const galleryLightbox = document.getElementById("galleryLightbox");

    const photos = [];
    if (galleryMarquee) {
        galleryMarquee.querySelectorAll(".marquee-card-btn:not([aria-hidden])").forEach((btn) => {
            const img = btn.querySelector("img");
            photos[Number(btn.dataset.index)] = {
                src: img.getAttribute("src"),
                alt: img.alt,
                title: btn.dataset.title,
                desc: btn.dataset.desc,
                fact: btn.dataset.fact,
            };
        });
    }

    /* Galería — marquesina horizontal de 3 filas, desplazamiento continuo
       con bucle sin salto (cada fila duplica su contenido y anima
       translateX de 0 a -50%). Comparte el lightbox (openPhotoLightbox)
       y la fuente de fotos (photos) entre las tres filas. */
    if (galleryMarquee && galleryLightbox && photos.length) {
        const galleryItemsByIndex = new Array(photos.length).fill(null);

        function buildCard(entry) {
            const { p, index } = entry;

            const card = document.createElement("div");
            card.className = "marquee-card";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "marquee-card-btn";

            const img = document.createElement("img");
            img.src = p.src;
            img.loading = "lazy";
            img.decoding = "async";
            btn.appendChild(img);

            btn.dataset.index = String(index);
            btn.tabIndex = -1;
            btn.setAttribute("aria-hidden", "true");
            img.alt = "";

            card.appendChild(btn);
            return card;
        }

        const rowEls = Array.from(galleryMarquee.querySelectorAll(".marquee-row"));
        const containerWidth = galleryMarquee.clientWidth || window.innerWidth;

        rowEls.forEach((rowEl) => {
            const track = rowEl.querySelector(".marquee-track");
            if (!track) return;

            const entries = Array.from(track.querySelectorAll(".marquee-card-btn")).map((btn) => {
                const index = Number(btn.dataset.index);
                galleryItemsByIndex[index] = btn;
                return { p: photos[index], index };
            });
            if (!entries.length) return;

            if (prefersReducedMotion) {
                rowEl.classList.add("is-static");
                return;
            }

            // Repite el conjunto (copias decorativas) hasta que el contenido
            // mida al menos el doble del contenedor, y luego duplica TODO una
            // vez más (también decorativo) para el bucle sin salto: la
            // animación mueve exactamente la mitad del ancho total del carril.
            const setWidth = track.scrollWidth || 1;
            const repeats = Math.max(1, Math.min(6, Math.ceil((containerWidth * 2) / setWidth)));
            for (let r = 1; r < repeats; r++) {
                entries.forEach((entry) => track.appendChild(buildCard(entry)));
            }

            const loopFrag = document.createDocumentFragment();
            Array.from(track.children).forEach((child) => {
                const clone = child.cloneNode(true);
                clone.setAttribute("aria-hidden", "true");
                const cloneBtn = clone.querySelector(".marquee-card-btn");
                if (cloneBtn) {
                    cloneBtn.tabIndex = -1;
                    cloneBtn.setAttribute("aria-hidden", "true");
                    cloneBtn.removeAttribute("aria-label");
                }
                loopFrag.appendChild(clone);
            });
            track.appendChild(loopFrag);
        });

        // El bucle de animación solo corre mientras la galería está en
        // pantalla (sin listeners de scroll).
        if (!prefersReducedMotion && "IntersectionObserver" in window) {
            new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    galleryMarquee.classList.toggle("is-offscreen", !entry.isIntersecting);
                });
            }, { threshold: 0 }).observe(galleryMarquee);
        }

        const marqueeToggle = document.getElementById("marqueeToggle");
        if (marqueeToggle) {
            if (prefersReducedMotion) {
                marqueeToggle.hidden = true;
            } else {
                marqueeToggle.addEventListener("click", () => {
                    const paused = galleryMarquee.classList.toggle("is-paused");
                    marqueeToggle.setAttribute("aria-pressed", paused ? "true" : "false");
                    marqueeToggle.textContent = paused ? "Reanudar" : "Pausar";
                });
            }
        }

        // Un solo listener delegado para abrir la vista ampliada (clic o
        // Enter, que un <button> ya convierte en "click"); las copias del bucle
        // también abren la misma foto (comparten data-index).
        galleryMarquee.addEventListener("click", (e) => {
            const btn = e.target.closest(".marquee-card-btn");
            if (btn && btn.dataset.index !== undefined) {
                const idx = Number(btn.dataset.index);
                // el foco vuelve a la tarjeta real (accesible) de esa foto, no a una copia decorativa
                openPhotoLightbox(idx, galleryItemsByIndex[idx] || btn, photos.map((_, i) => i), galleryItemsByIndex);
            }
        });

        const galleryLightboxImg = document.getElementById("galleryLightboxImg");
        const galleryLightboxTitle = document.getElementById("galleryLightboxTitle");
        const galleryLightboxDesc = document.getElementById("galleryLightboxDesc");
        const galleryLightboxFact = document.getElementById("galleryLightboxFact");
        let galleryLightboxIndex = -1;
        let galleryLightboxTrigger = null;
        let galleryLightboxIndexList = [];
        let galleryLightboxSourceItems = null;
        let galleryTouchStartX = 0;

        function renderGalleryLightbox(index) {
            const p = photos[index];
            if (!p) return;
            galleryLightboxImg.src = p.src;
            galleryLightboxImg.alt = p.alt;
            galleryLightboxTitle.textContent = p.title;
            galleryLightboxDesc.textContent = p.desc;
            galleryLightboxFact.textContent = p.fact;
        }

        // indexList define por qué fotos navegan las flechas prev/next
        // (todas las fotos, en el orden real de photos[]).
        function openPhotoLightbox(index, triggerEl, indexList, sourceItems) {
            galleryLightboxIndex = index;
            galleryLightboxTrigger = triggerEl || null;
            galleryLightboxIndexList = indexList && indexList.length ? indexList : [index];
            galleryLightboxSourceItems = sourceItems || null;
            renderGalleryLightbox(index);
            galleryLightbox.hidden = false;
            document.body.style.overflow = "hidden";
            requestAnimationFrame(() => galleryLightbox.classList.add("is-open"));
            galleryLightbox.querySelector(".gallery-lightbox-close").focus();
        }

        function closeGalleryLightbox() {
            if (galleryLightbox.hidden) return;
            galleryLightbox.classList.remove("is-open");
            document.body.style.overflow = "";
            window.setTimeout(() => { galleryLightbox.hidden = true; }, prefersReducedMotion ? 0 : 300);
            if (galleryLightboxTrigger) galleryLightboxTrigger.focus();
        }

        function stepGalleryLightbox(dir) {
            const indices = galleryLightboxIndexList;
            if (!indices.length) return;
            const pos = indices.indexOf(galleryLightboxIndex);
            const nextPos = (pos === -1 ? 0 : pos + dir + indices.length) % indices.length;
            galleryLightboxIndex = indices[nextPos];
            if (galleryLightboxSourceItems) {
                galleryLightboxTrigger = galleryLightboxSourceItems[galleryLightboxIndex] || galleryLightboxTrigger;
            }
            renderGalleryLightbox(galleryLightboxIndex);
        }

        galleryLightbox.querySelectorAll("[data-mb-close]").forEach((el) =>
            el.addEventListener("click", closeGalleryLightbox)
        );
        galleryLightbox.querySelector(".gallery-lightbox-prev").addEventListener("click", () => stepGalleryLightbox(-1));
        galleryLightbox.querySelector(".gallery-lightbox-next").addEventListener("click", () => stepGalleryLightbox(1));

        document.addEventListener("keydown", (e) => {
            if (galleryLightbox.hidden) return;
            if (e.key === "Escape") {
                e.preventDefault();
                closeGalleryLightbox();
                return;
            }
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                stepGalleryLightbox(-1);
                return;
            }
            if (e.key === "ArrowRight") {
                e.preventDefault();
                stepGalleryLightbox(1);
                return;
            }
            if (e.key === "Tab") {
                const focusable = Array.from(
                    galleryLightbox.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')
                );
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });

        galleryLightbox.addEventListener("touchstart", (e) => {
            galleryTouchStartX = e.changedTouches[0].clientX;
        }, { passive: true });
        galleryLightbox.addEventListener("touchend", (e) => {
            const dx = e.changedTouches[0].clientX - galleryTouchStartX;
            if (Math.abs(dx) > 50) stepGalleryLightbox(dx > 0 ? -1 : 1);
        }, { passive: true });
    }

    /* ---------------------------------------------------------------------
       Soundtrack playlist
    --------------------------------------------------------------------- */
    const tracks = document.querySelectorAll(".track");
    const disco = document.getElementById("disco");
    const discoWrap = document.querySelector(".disco-wrap");
    const discoWaves = discoWrap ? Array.from(discoWrap.querySelectorAll(".disco-wave")) : [];

    function setTrackLabel(t, playing) {
        const name = t.querySelector(".track-name").textContent;
        t.setAttribute("aria-label", `${playing ? "Pausar" : "Reproducir"} ${name}`);
    }

    // Al encender, cada anillo arranca ya mismo (con su propio retraso en
    // cascada). Al apagar, NO se le quita la animación de inmediato: se
    // marca para detenerse y solo se quita en su propio "animationiteration"
    // (el borde entre una vuelta y la siguiente), así cada ola siempre
    // termina su expansión en curso en vez de cortarse de golpe.
    function setWaving(wave, on) {
        if (on) {
            delete wave.dataset.stopping;
            wave.classList.add("is-waving");
        } else {
            wave.dataset.stopping = "1";
        }
    }
    discoWaves.forEach((wave) => {
        wave.addEventListener("animationiteration", () => {
            if (wave.dataset.stopping === "1") {
                wave.classList.remove("is-waving");
                delete wave.dataset.stopping;
            }
        });
    });

    const audioPlayer = new Audio();
    audioPlayer.preload = "none";

    function setPlayingVisuals(on) {
        if (disco) disco.classList.toggle("is-spinning", on);
        if (discoWrap) discoWrap.classList.toggle("is-playing", on);
        discoWaves.forEach((w) => setWaving(w, on));
    }

    function resetTracks() {
        tracks.forEach((t) => {
            t.classList.remove("is-active");
            t.setAttribute("aria-pressed", "false");
            setTrackLabel(t, false);
        });
    }

    function stopPlayback() {
        resetTracks();
        setPlayingVisuals(false);
    }

    audioPlayer.addEventListener("ended", stopPlayback);
    audioPlayer.addEventListener("error", stopPlayback);

    tracks.forEach((track) => {
        track.setAttribute("aria-pressed", "false");
        setTrackLabel(track, false);
        track.addEventListener("click", () => {
            const alreadyActive = track.classList.contains("is-active");
            resetTracks();
            if (!alreadyActive) {
                track.classList.add("is-active");
                track.setAttribute("aria-pressed", "true");
                setTrackLabel(track, true);
                audioPlayer.src = track.dataset.src;
                audioPlayer.play().catch(stopPlayback);
                setPlayingVisuals(true);
            } else {
                audioPlayer.pause();
                setPlayingVisuals(false);
            }
        });
    });

    /* ---------------------------------------------------------------------
       Quiénes somos (productora.html) — franja fija arriba (palabras que
       se iluminan con el scroll) y, debajo, la sección con la imagen y
       Misión/Visión que sube y la cubre como una cortina. El cubierto en
       sí es puro CSS (sticky + flujo normal); JS solo calcula el progreso
       de la franja (mismo patrón que el escenario del héroe) y dispara
       las dos revelaciones de una sola vez (imagen y Misión/Visión).
    --------------------------------------------------------------------- */
    const azuraAboutText = document.getElementById("azuraAboutText");
    const azuraAboutStripWrap = document.getElementById("azuraAboutStripWrap");

    if (azuraAboutText && azuraAboutStripWrap) {
        const sourceEl = document.querySelector(".azura-sr-only");
        const sourceText = sourceEl ? sourceEl.textContent.trim() : "";
        const words = sourceText.split(/\s+/).filter(Boolean);
        const frag = document.createDocumentFragment();
        words.forEach((w, i) => {
            const span = document.createElement("span");
            span.className = "azura-word";
            span.textContent = w;
            frag.appendChild(span);
            if (i < words.length - 1) frag.appendChild(document.createTextNode(" "));
        });
        azuraAboutText.appendChild(frag);
        const wordEls = Array.from(azuraAboutText.querySelectorAll(".azura-word"));

        if (!prefersReducedMotion && wordEls.length) {
            // Cada palabra enciende dentro de una ventana CORTA y fija de
            // progreso (no una fracción decreciente del total, que diluía
            // la cascada en un degradado parejo): la palabra i empieza a
            // encender en i * STEP y llega a opacidad plena STEP_WINDOW
            // más tarde, dentro de la sub-ventana [CASCADE_START,
            // CASCADE_RANGE_END] del progreso TOTAL del wrap — este mismo
            // wrap también hace de escenario para el logo y el título
            // (ver productora-intro.js). El texto solo empieza a
            // encenderse DESPUÉS de que el logo grande ya desapareció del
            // todo (crossfade terminado), no mientras todavía es visible.
            // Pasado CASCADE_RANGE_END queda un margen de scroll donde la
            // frase ya se ve completa y quieta antes de que aparezca
            // "Desplaza para descubrir".
            const STEP_WINDOW = 0.15;
            const CASCADE_END = 0.75;
            const CASCADE_START = 0.6;
            const CASCADE_RANGE_END = 0.93;
            const span = CASCADE_RANGE_END - CASCADE_START;
            const maxOffset = Math.max(CASCADE_END - STEP_WINDOW, 0.0001);
            const STEP = wordEls.length > 1 ? maxOffset / (wordEls.length - 1) : 0;

            // Mismo cálculo de avance que usa el escenario del héroe para su
            // panel fijo: posición del contenedor respecto al scroll.
            function stripProgress() {
                const inicio = azuraAboutStripWrap.offsetTop;
                const recorrido = Math.max(azuraAboutStripWrap.offsetHeight - window.innerHeight, 1);
                return Math.max(0, Math.min(1, (window.scrollY - inicio) / recorrido));
            }

            function renderWords() {
                const raw = stripProgress();
                const p = Math.max(0, Math.min(1, (raw - CASCADE_START) / span));
                wordEls.forEach((el, i) => {
                    const offset = i * STEP;
                    const local = Math.max(0, Math.min(1, (p - offset) / STEP_WINDOW));
                    el.style.opacity = local.toFixed(3);
                });
            }

            // Sin requestAnimationFrame de por medio: un solo guard de "ya
            // hay un frame pedido" puede quedar atascado para siempre si
            // ESE frame en particular nunca llega a disparar (visto en
            // pruebas automatizadas; no es imposible que le pase a un
            // usuario real en una pestaña en segundo plano), bloqueando
            // todas las actualizaciones futuras aunque sigan llegando
            // eventos de scroll. renderWords() es barata (27 palabras,
            // solo asigna opacity), así que no hace falta throttling: se
            // llama directo en cada scroll.
            window.addEventListener("scroll", renderWords, { passive: true });
            window.addEventListener("resize", renderWords);
            renderWords();
        } else {
            wordEls.forEach((el) => { el.style.opacity = "1"; });
        }
    }

    const azuraAboutMedia = document.getElementById("azuraAboutMedia");
    if (azuraAboutMedia) {
        if ("IntersectionObserver" in window && !prefersReducedMotion) {
            new IntersectionObserver((entries, obs) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    azuraAboutMedia.classList.add("is-revealed");
                    obs.unobserve(entry.target);
                });
            }, { threshold: 0.15 }).observe(azuraAboutMedia);
        } else {
            azuraAboutMedia.classList.add("is-revealed");
        }
    }

    const azuraAboutBlocks = Array.from(document.querySelectorAll(".azura-about-block"));
    if (azuraAboutBlocks.length) {
        if ("IntersectionObserver" in window && !prefersReducedMotion) {
            const blockObserver = new IntersectionObserver((entries, obs) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const idx = azuraAboutBlocks.indexOf(entry.target);
                    entry.target.style.transitionDelay = `${Math.max(idx, 0) * 120}ms`;
                    entry.target.classList.add("is-visible");
                    obs.unobserve(entry.target);
                });
            }, { threshold: 0.15 });
            azuraAboutBlocks.forEach((block) => blockObserver.observe(block));
        } else {
            azuraAboutBlocks.forEach((block) => block.classList.add("is-visible"));
        }
    }

    /* Merchandising (selector + lightbox): ahora en merch.js / lightbox.js */

    /* ---------------------------------------------------------------------
       Estrategia transmedia — tarjetas con detalle superpuesto (.universo-aqua .ua-card)
       Un clic en la tarjeta despliega un panel centrado DENTRO de la misma tarjeta
       (.ua-detalle, position:absolute cubriendo la tarjeta; no afecta el tamaño
       de la tarjeta ni empuja las demás). Clic en el fondo oscurecido o en
       .ua-detalle-close cierra; clic dentro de .ua-detalle-inner no hace nada
       (deja leer/seleccionar el texto).
    --------------------------------------------------------------------- */
    const uaCards = Array.from(document.querySelectorAll(".universo-aqua .ua-card"));
    if (uaCards.length) {
        const setUaCardOpen = (card, open) => {
            card.classList.toggle("is-open", open);
        };

        uaCards.forEach((card) => {
            card.addEventListener("click", (e) => {
                if (e.target.closest(".ua-detalle-close")) {
                    setUaCardOpen(card, false);
                    return;
                }
                if (e.target.closest(".ua-detalle-inner")) {
                    return;
                }
                if (e.target.closest(".ua-detalle")) {
                    setUaCardOpen(card, false);
                    return;
                }
                const willOpen = !card.classList.contains("is-open");
                uaCards.forEach((c) => { if (c !== card) setUaCardOpen(c, false); });
                setUaCardOpen(card, willOpen);
            });
        });

        document.addEventListener("keydown", (e) => {
            if (e.key !== "Escape") return;
            const openCard = uaCards.find((c) => c.classList.contains("is-open"));
            if (!openCard) return;
            setUaCardOpen(openCard, false);
        });
    }
})();
