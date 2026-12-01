<script>
  import { onMount, onDestroy } from "svelte";
  import { browser } from "$app/environment";
  import { heroFrame } from "$lib/actions/heroFrame.js";
  import { reveal } from "$lib/actions/reveal.js";
  import {
    registerParallax,
    unregisterParallax,
    registerWrite,
    unregisterWrite,
    forceScrollEngineUpdate
  } from "$lib/scrollEngine.js";

  let heroSection;
  let heroStage;
  let afterTextEl;
  let afterImageEl;
  let heroMediaImgEl;
  let heroDarkLayerEl;

  let introStarted = false;
  let introVisible = true;
  let heroMediaVisible = false;
  let titleVisible = false;

  let fallbackTimeout;
  let mediaIntroTimeout;
  let titleIntroTimeout;
  let resizeObserver;
  let resizeTimer;

  let vh = 1;
  let isMobile = false;
  let heroTop = 0;
  let heroHeight = 1;
  let afterTextTop = 0;
  let afterImageTop = 0;

  let pendingFrame = null;
  let dirty = false;

  let applied = {
    imageScale: -1,
    imageBrightness: -1,
    imageOpacity: -1,
    imageDark: -1,
    textOpacity: -1,
    textY: -9999,
    textEdge: -9999,
    smallImageScale: -1,
    smallImageY: -9999,
    smallImageOpacity: -1,
    smallImageBlur: -1
  };

  // Deux lignes, la seconde en `.dim` — le gabarit de la page services
  // (voir le `finalText` passé à `PolesHero` dans routes/services/+page.svelte).
  // Plus de note en dessous : le titre porte seul, et il est assez long pour ça.
  const finalText =
    "Ce que nous avons construit.<br /><span class='dim'>Du premier trait à la mise en ligne.</span>";
  const finalSub = "";
  const activeAfterImage = "/images/apple_justx.webp";

  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const q = (v, step) => Math.round(v / step) * step;

  function getScrollY() {
    return window.scrollY || window.pageYOffset || 0;
  }

  function getAbsoluteTop(el) {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return rect.top + getScrollY();
  }

  function measureLayout() {
    vh = window.innerHeight || 1;
    isMobile = (window.innerWidth || 0) <= 640;
    heroTop = getAbsoluteTop(heroSection);
    heroHeight = Math.max(heroSection?.offsetHeight || 1, 1);
    afterTextTop = getAbsoluteTop(afterTextEl);
    afterImageTop = getAbsoluteTop(afterImageEl);
  }

  function getLocalRevealFromAbsolute(scrollY, absTop, startMul = 0.9, endMul = 0.2) {
    const topInViewport = absTop - scrollY;
    const start = vh * startMul;
    const end = vh * endMul;
    return clamp((start - topInViewport) / Math.max(start - end, 1), 0, 1);
  }

  function computeFrame(y) {
    if (!afterTextEl) return;

    const heroScrollable = Math.max(heroHeight - vh, 1);
    const imageFadeProgress = clamp((y - heroTop) / heroScrollable, 0, 1);
    const globalFade = imageFadeProgress * imageFadeProgress * (3 - 2 * imageFadeProgress);

    const localTextReveal = getLocalRevealFromAbsolute(y, afterTextTop, 0.92, 0.16);
    const localImageReveal = getLocalRevealFromAbsolute(y, afterImageTop, 0.98, 0.12);

    pendingFrame = {
      // L'image ne bouge plus au défilement (2026-09-01) : elle ne se réduit
      // plus, ne s'assombrit plus et ne s'efface plus. SEUL LE CADRE s'anime.
      // Les valeurs restent dans la trame pour que le reste du calcul (les
      // arrivées de texte, plus bas) continue de tourner à l'identique.
      imageScale: 1,
      imageBrightness: 1,
      imageOpacity: 1,
      imageDark: 0.08,
      textOpacity: q(lerp(0.14, 1, localTextReveal), 0.001),
      textY: q(lerp(18, 0, localTextReveal), 0.1),
      textEdge: q(lerp(0, 118, localTextReveal), 0.1),
      smallImageScale: q(lerp(0.885, 1.02, localImageReveal), 0.001),
      smallImageY: q(lerp(22, 0, localImageReveal), 0.1),
      smallImageOpacity: q(lerp(0, 1, localImageReveal), 0.001),
      smallImageBlur: q(lerp(12, 0, localImageReveal), 0.01)
    };

    dirty = true;
  }

  function applyFrame() {
    if (!dirty || !pendingFrame) return;

    const f = pendingFrame;

    if (heroMediaImgEl) {
      if (
        f.imageScale !== applied.imageScale ||
        f.imageBrightness !== applied.imageBrightness ||
        f.imageOpacity !== applied.imageOpacity
      ) {
        heroMediaImgEl.style.transform = `scale(${f.imageScale})`;
        // Luminosité 1 (la seule valeur depuis que l'image est figée) : AUCUN
        // filtre. `brightness(1)` ne change rien à l'écran mais fait passer
        // l'image par le chemin des filtres, recalculé à chaque image par
        // Firefox (2026-11-18, comme dans le hero des pages projet).
        heroMediaImgEl.style.filter = f.imageBrightness === 1 ? "none" : `brightness(${f.imageBrightness})`;
        heroMediaImgEl.style.opacity = `${f.imageOpacity}`;
        applied.imageScale = f.imageScale;
        applied.imageBrightness = f.imageBrightness;
        applied.imageOpacity = f.imageOpacity;
      }
    }

    if (heroDarkLayerEl && f.imageDark !== applied.imageDark) {
      heroDarkLayerEl.style.opacity = `${f.imageDark}`;
      applied.imageDark = f.imageDark;
    }

    // The small after-image now arrives via the shared `use:reveal` action
    // (blur → sharp fade), like every other image on the site.

    dirty = false;
  }

  function handleParallax(y, ctx) {
    computeFrame(ctx?.motionY ?? y);
  }

  function handleWrite() {
    applyFrame();
  }

  function startIntro(withDelay = true) {
    if (introStarted) return;
    introStarted = true;

    if (typeof window !== "undefined") {
      window.__homeHeroIntroPlayed = true;
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        introVisible = true;
        clearTimeout(mediaIntroTimeout);
        mediaIntroTimeout = setTimeout(() => {
          heroMediaVisible = true;
          clearTimeout(titleIntroTimeout);
          titleIntroTimeout = setTimeout(() => {
            titleVisible = true;
          }, 360);
        }, withDelay ? 120 : 0);
      });
    });
  }

  function shouldDelayIntroForSession() {
    if (typeof window === "undefined") return false;
    return !window.__homeHeroIntroPlayed;
  }

  function scheduleResizeUpdate() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      measureLayout();
      forceScrollEngineUpdate();
    }, 70);
  }

  onMount(() => {
    if (!browser) return;

    let destroyed = false;
    const shouldDelayIntro = shouldDelayIntroForSession();

    const handlePreloaderReveal = () => {
      clearTimeout(fallbackTimeout);
      startIntro(false);
    };

    const handleWindowLoad = () => {
      measureLayout();
      forceScrollEngineUpdate();
    };

    const handlePageShow = () => {
      measureLayout();
      forceScrollEngineUpdate();
    };

    const boot = async () => {
      measureLayout();

      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {}
      }

      if (destroyed) return;

      requestAnimationFrame(() => {
        measureLayout();
        requestAnimationFrame(() => {
          measureLayout();
          forceScrollEngineUpdate();
        });
      });
    };

    boot();

    registerParallax(handleParallax, { priority: 2 });
    registerWrite(handleWrite, { priority: 2 });

    window.addEventListener("resize", scheduleResizeUpdate, { passive: true });
    window.addEventListener("orientationchange", scheduleResizeUpdate, { passive: true });
    window.addEventListener("load", handleWindowLoad);
    window.addEventListener("pageshow", handlePageShow);
    if (shouldDelayIntro) {
      window.addEventListener("preloader:content-reveal", handlePreloaderReveal);
      window.addEventListener("preloader:done", handlePreloaderReveal);
    }

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        scheduleResizeUpdate();
      });

      if (heroSection) resizeObserver.observe(heroSection);
      if (heroStage) resizeObserver.observe(heroStage);
      if (afterTextEl) resizeObserver.observe(afterTextEl);
      if (afterImageEl) resizeObserver.observe(afterImageEl);
    }

    if (shouldDelayIntro) {
      fallbackTimeout = setTimeout(() => {
        startIntro(true);
      }, document.getElementById("site-intro-loader") ? 8000 : 1800);
    } else {
      startIntro(false);
    }

    return () => {
      destroyed = true;
      unregisterParallax(handleParallax);
      unregisterWrite(handleWrite);
      window.removeEventListener("resize", scheduleResizeUpdate);
      window.removeEventListener("orientationchange", scheduleResizeUpdate);
      window.removeEventListener("load", handleWindowLoad);
      window.removeEventListener("pageshow", handlePageShow);
      if (shouldDelayIntro) {
        window.removeEventListener("preloader:content-reveal", handlePreloaderReveal);
        window.removeEventListener("preloader:done", handlePreloaderReveal);
      }
      clearTimeout(fallbackTimeout);
      clearTimeout(mediaIntroTimeout);
      clearTimeout(titleIntroTimeout);
      clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
    };
  });
</script>

<section class="hero-join-clean" bind:this={heroSection} use:heroFrame>
  <section class="hero-stage">
    <div class="hero-media-sticky" aria-hidden="true">
      <div class="hero-media" class:media-visible={heroMediaVisible} bind:this={heroStage}>
        <!-- Les maquettes de projets (2026-10-08). Trois largeurs pour le bureau
             (le navigateur prend celle qui suffit à l'écran) et un recadrage
             PORTRAIT pour le téléphone, où un plan paysage en `cover` ne
             garderait qu'une bande du milieu. Même point de bascule que les
             règles mobiles de ce hero (640 px). -->
        <picture>
          <source media="(max-width: 640px)" srcset="/images/travail-mockups-mobile.webp" />
          <img
            bind:this={heroMediaImgEl}
            src="/images/travail-mockups-1920.webp"
            srcset="/images/travail-mockups-1280.webp 1280w, /images/travail-mockups-1920.webp 1920w, /images/travail-mockups-2560.webp 2560w"
            sizes="100vw"
            alt=""
            fetchpriority="high"
            decoding="async"
          />
        </picture>
        <div class="hero-dark-layer" bind:this={heroDarkLayerEl}></div>
      </div>
    </div>

    <div class="hero-stage-content">
      <div class="hero-scroll-cue" class:intro-visible={introVisible} class:title-visible={titleVisible} aria-hidden="true">
        <span class="hero-scroll-label">Projets</span>
        <span class="hero-scroll-arrow">↓</span>
      </div>
    </div>
  </section>

  <section class="after-section">
    <div class="after-grid">
      <div class="after-text" bind:this={afterTextEl}>
        <h2 use:reveal>{@html finalText}</h2>
        {#if finalSub}
          <p class="after-sub" use:reveal={{ delay: 120 }}>{finalSub}</p>
        {/if}
      </div>
    </div>
  </section>

  <div class="hero-scroll-cue-mobile" class:title-visible={titleVisible} aria-hidden="true">
    <span class="hero-scroll-label">Projets</span>
    <span class="hero-scroll-arrow">↓</span>
  </div>
</section>

<style>
  .hero-join-clean {
    /* `--hero-t` : 0 en haut de page (plein écran), 1 une fois la marge et
       l'arrondi installés. Basculé par l'action `heroFrame`. */
    --hero-t: 0;
    --hero-inset: var(--site-inset);
    --hero-radius: 22px;
    --hero-cut: calc(var(--hero-inset) * var(--hero-t));

    position: relative;
    width: 100%;
    background: var(--bg-deep, #000);
    color: #f4efe6;
    overflow: clip;
  }

  .hero-stage {
    position: relative;
    height: 100svh;
    z-index: 0;
  }

  /* Le cadre. Il occupe TOUT l'écran ; c'est le découpage qui le referme, et
     une `transition` qui l'anime. Aucune mise en page n'est refaite : l'image
     garde sa taille et sa place, seul le contour bouge. */
  .hero-media-sticky {
    position: absolute;
    inset: 0;
    overflow: hidden;
    clip-path: inset(var(--hero-cut) round calc(var(--hero-radius) * var(--hero-t)));
    transition: clip-path 820ms cubic-bezier(0.22, 1, 0.36, 1);
    z-index: 0;
    pointer-events: none;
    isolation: isolate;
  }

  .hero-media {
    position: absolute;
    inset: 0;
    height: 100%;
    background: var(--bg-deep, #000);
    opacity: 0;
    transform: translateZ(0) scale(1.07);
    transition:
      opacity 760ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 1800ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, transform;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .hero-media.media-visible {
    opacity: 1;
    transform: translateZ(0) scale(1);
  }

  .hero-media::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 22svh;
    height: 22svh;
    background: linear-gradient(
      to top,
      rgba(var(--shade-rgb, 0, 0, 0), 0.88) 0%,
      rgba(var(--shade-rgb, 0, 0, 0), 0.58) 34%,
      rgba(var(--shade-rgb, 0, 0, 0), 0.2) 68%,
      rgba(var(--shade-rgb, 0, 0, 0), 0) 100%
    );
    pointer-events: none;
    z-index: 1;
  }

  .hero-media img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    /* opacity / transform / brightness sont pilotés image par image par le
       moteur de scroll (voir applyFrame). Aucune transition CSS ici volontairement :
       une transition traînerait derrière le scroll et, pendant le dézoom d'arrivée
       du parent .hero-media, produirait un « zoom→dézoom » composite instable.
       Le dézoom d'arrivée est géré uniquement par le parent (one-shot) ; l'image
       se contente de suivre le scroll de façon nette. */
    opacity: 1;
    transform: scale(1.05);
    filter: none;
    will-change: transform, opacity;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .hero-dark-layer {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(
        to top,
        rgba(var(--shade-rgb, 0, 0, 0), 1) 0%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.96) 16%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.78) 34%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.42) 52%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.12) 66%,
        rgba(var(--shade-rgb, 0, 0, 0), 0) 78%
      ),
      radial-gradient(
        circle at 50% 50%,
        rgba(var(--shade-rgb, 0, 0, 0), 0) 0%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.03) 44%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.12) 72%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.34) 100%
      );
    pointer-events: none;
    opacity: 0.08;
    will-change: opacity;
  }

  /* Le titre et la flèche vivent HORS du cadre — dedans, le découpage les
     rognerait — et sont posés à la place qu'ils occupent cadre fermé : le cadre
     s'ouvre et se referme autour d'eux, ils ne bougent pas. */
  .hero-stage-content {
    position: absolute;
    inset: var(--hero-inset);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
  }

  .hero-scroll-cue {
    position: absolute;
    left: clamp(1rem, 2vw, 1.8rem);
    bottom: max(clamp(1rem, 2.2vw, 1.6rem), var(--safe-bottom-offset));
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-end;
    gap: 0.45rem;
    color: #fff;
    z-index: 4;
    opacity: 1;
    transform: none;
  }

  .hero-scroll-cue-mobile {
    display: none;
  }

  .hero-scroll-label {
    font-family: var(--site-font);
    font-size: clamp(7rem, 9vw, 20rem);
    font-weight: var(--site-weight-display);
    line-height: 1;
    letter-spacing: var(--site-display-letter-spacing);
    text-align: left;
    /* line-height:1 + background-clip:text rognait les descendantes (le « j » de Projets,
       2026-11-30 ; même correctif que PolesHero) : le dégradé n'est peint que
       dans la boîte, qui s'arrêtait sous la ligne de base. On l'étend vers le
       bas ; la marge négative annule le décalage de mise en page. */
    padding-bottom: 0.22em;
    margin-bottom: -0.22em;
    /* Dégradé de transparence sur le titre (sens inversé : bas → haut). */
    background: linear-gradient(
      to top,
      #ffffff 0%,
      #ffffff 40%,
      rgba(255, 255, 255, 0.28) 100%
    );
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    -webkit-text-fill-color: transparent;
    opacity: 0;
    filter: blur(14px);
    transform: translate3d(0, 14px, 0);
    transition:
      opacity 720ms cubic-bezier(0.22, 1, 0.36, 1),
      filter 900ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 720ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .title-visible .hero-scroll-label {
    opacity: 1;
    filter: blur(0);
    transform: translate3d(0, 0, 0);
  }

  /* Balayage de la charte, par-dessus le flou ci-dessus (voir heroTitleSweep
     dans app.css) : le titre traverse le violet profond puis l'indigo avant de
     laisser réapparaître son dégradé. */
  .title-visible .hero-scroll-label {
    animation: heroTitleSweep 900ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  }

  .hero-scroll-arrow {
    display: block;
    font-family: var(--site-font);
    font-size: clamp(1.1rem, 1.1vw, 1.2rem);
    line-height: 1;
    font-weight: var(--site-weight);
    color: #fff;
  }

  .after-section {
    position: relative;
    z-index: 3;
    background: transparent;
    padding: 12svh 0 18svh;
  }

  .after-grid {
    width: min(1400px, 92%);
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(1.4rem, 4vw, 4.5rem);
    align-items: start;
  }

  .after-text {
    will-change: transform, opacity;
    width: 100%;
    min-width: 0;
    opacity: 1;
    transform: none;
  }

  /* Même style que les textes des pages projet (ProjectBrief). */
  .after-text h2 {
    margin: 0 auto;
    width: 45rem;
    max-width: 100%;
    font-family: var(--site-font);
    /* Échelle et rythme repris de la référence : 36 px au repos, 28 px sous
       991 px, 22 px sous 767 px, en medium et resserré. */
    font-weight: 500;
    font-size: clamp(1.375rem, 2.9vw, 2.25rem);
    line-height: 1.2;
    letter-spacing: -0.01em;
    text-align: center;
    /* Première phrase en encre pleine, la suite à 50 % — dans le MÊME titre et
       à la même taille. */
    color: #f4efe6;
    text-wrap: balance;
  }

  .after-text h2 :global(.dim) {
    color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.5);
  }

  /* La note sous le titre : moitié de sa taille, à 50 % elle aussi. */
  .after-sub {
    margin: 1rem auto 0;
    width: 45rem;
    max-width: 100%;
    font-family: var(--site-font);
    font-weight: 500;
    font-size: clamp(1rem, 1.45vw, 1.125rem);
    line-height: 1.25;
    letter-spacing: -0.01em;
    text-align: center;
    color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.5);
    text-wrap: pretty;
  }

  .after-image {
    position: relative;
    justify-self: end;
    width: min(100%, 460px);
    aspect-ratio: 1.45 / 1;
    overflow: hidden;
    background: var(--bg-raised, #0b0b0b);
    margin-top: clamp(4rem, 6vw, 7rem);
  }

  .after-image img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .after-image-asset {
    opacity: 1;
  }

  @media (max-width: 900px) {
    .hero-join-clean {
      --hero-inset: 1rem;
      --hero-radius: 18px;
    }

    .after-grid {
      width: min(100%, 760px);
      grid-template-columns: 1fr;
      gap: 0.8rem;
      padding-inline: var(--project-side-padding, 0.8rem);
      box-sizing: border-box;
    }
  }

  @media (max-width: 640px) {
    .hero-media::after {
      display: none;
    }

    .hero-media img,
    .hero-dark-layer {
      inset: 0 0 -12svh 0;
      height: calc(100% + 12svh);
    }

    .hero-dark-layer {
      background: none;
      opacity: 0 !important;
    }

    .hero-scroll-cue {
      display: none;
    }

    .hero-scroll-cue-mobile {
      position: absolute;
      left: calc(1rem + var(--hero-inset));
      top: calc(100svh - var(--hero-inset) - max(7.5rem, calc(var(--safe-bottom-offset) + 6.5rem)));
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-end;
      gap: 0.42rem;
      color: #fff;
      z-index: 20;
      pointer-events: none;
    }

    .hero-scroll-label {
      font-size: 3.7rem;
      letter-spacing: var(--site-display-letter-spacing);
    }

    .hero-scroll-arrow {
      font-size: 1.05rem;
    }

    /* Le titre CENTRÉ dans l'espace vide, entre le bas du hero et la grille des
       projets (2026-11-20, retour client) : avant, 40 px au-dessus et 186 en
       dessous. Même marge des deux côtés, portée par la section seule. */
    .after-section {
      padding: clamp(5rem, 14svh, 8rem) 0;
      background: var(--bg-deep, #000);
    }

    .after-section::before {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      top: -68rem;
      height: 68rem;
      background: linear-gradient(
        to bottom,
        rgba(var(--shade-rgb, 0, 0, 0), 0) 0%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.01) 16%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.03) 32%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.08) 48%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.18) 64%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.38) 78%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.68) 90%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.92) 97%,
        rgba(var(--shade-rgb, 0, 0, 0), 1) 100%
      );
      pointer-events: none;
      z-index: 0;
    }

    .after-grid {
      width: min(100%, 520px);
      grid-template-columns: 1fr;
      gap: 1rem;
      padding-inline: var(--project-side-padding, 0.8rem);
      box-sizing: border-box;
      /* PLUS de remontée négative (elle valait -9.5rem jusqu'au 2026-09-03).
         Le hero fait une hauteur d'écran et porte SON titre tout en bas, à
         `inset: var(--hero-inset)` : n'importe quelle valeur négative fait
         atterrir ce paragraphe dessus, et les deux textes se superposaient —
         « Projets » sur « Stratégie, esthétique, exécution. », « Digital » sur
         « Sites web et applications ». Sur desktop le décalage ne se voyait pas
         parce que le titre du hero y est bien plus haut dans le cadre. L'espace
         au-dessus est donné par le `margin-top` du `h2`, qui suffit. */
      margin-top: 0;
      position: relative;
      z-index: 1;
    }

    .after-text {
      width: 100%;
      justify-self: start;
    }

    .after-text h2 {
      margin-top: 0;
    }

    .after-image {
      width: min(78%, 340px);
      justify-self: end;
      aspect-ratio: 1.6 / 1;
      margin-top: 3.5rem;
    }

    .after-text {
      transition: none !important;
      animation: none !important;
      filter: none !important;
      opacity: 1 !important;
      transform: none !important;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-media img,
    .hero-scroll-cue,
    .hero-scroll-label,
    .after-text,
    .after-image {
      transition: none !important;
      animation: none !important;
      filter: none !important;
      opacity: 1 !important;
      -webkit-mask-image: none !important;
      mask-image: none !important;
      transform: none !important;
    }

    .hero-dark-layer {
      opacity: 0.22 !important;
    }
  }

  @media (pointer: coarse) and (orientation: landscape) and (max-height: 600px) {
    .hero-scroll-label { font-size: clamp(2.4rem, 6vw, 3.6rem); }
  }
</style>
