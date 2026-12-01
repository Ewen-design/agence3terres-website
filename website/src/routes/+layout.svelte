<script>
  import { onMount, tick } from "svelte";
  import { page } from "$app/stores";
  import { afterNavigate, beforeNavigate, onNavigate } from "$app/navigation";
  import "../app.css";

  import Header from "$lib/components/shared/layout/Header.svelte";
  import Footer from "$lib/components/shared/layout/Footer.svelte";
  import ProjectNextFooter from "$lib/components/shared/layout/ProjectNextFooter.svelte";
  import { estPageProjet, projetSuivant } from "$lib/data/projets.js";
  import CustomCursor from "$lib/components/shared/layout/CustomCursor.svelte";
  import SiteIntroLoader from "$lib/components/shared/layout/SiteIntroLoader.svelte";
  // Diagnostic temporaire (header décalé sur iPhone) : inactif sans `?debug-fixes`.
  import FixedDebug from "$lib/components/shared/layout/FixedDebug.svelte";

  import {
    initScrollEngine,
    destroyScrollEngine,
    updateScrollEngineViewport,
    forceScrollEngineUpdate
  } from "$lib/scrollEngine.js";

  import { installDesktopWheelDamping } from "$lib/desktopWheelDamping.js";
  import { installBlurButtonPress } from "$lib/blurButtonPress.js";
  import { installFixedResync } from "$lib/fixedResync.js";
  import { installerDefileur } from "$lib/defileur.js";
  import {
    installerDefilementLisse,
    synchroniserDefilementLisse,
    transitionDeDefilement
  } from "$lib/defilementLisse.js";
  import {
    activatePendingSilentNavigation,
    clearSilentNavigation,
    isSilentNavigationActive
  } from "$lib/routeTransitionState.js";
  import {
    clearGlobalScrollLocks,
    clearUnexpectedGlobalScrollLocks
  } from "$lib/scrollLocks.js";

  let isMobile = false;
  let isTouchDevice = false;
  let prefersReducedMotion = false;
  let onLoad, onResize, onRouteSettled, onPageShow, onVisibilityChange;
  let syncRaf1, syncRaf2, syncTimeout;
  let cancelTransitionAnimation;
  let scrollLockObserver;
  let removeTouchFlipListener;
  let removeBlurButtonPress;
  let removeFixedResync;
  let projectTheme = null;
  let removeProjectThemeListener;
  let pipDockVisible = false;
  // Le logo du coin apparaît AVEC le header (et non sous le préchargement).
  let prismReady = false;

  let transitionLayer;
  let pageWrapper;

  let wheelDamping = null;

  const ENABLE_DESKTOP_WHEEL_DAMPING = false;
  const DESKTOP_WHEEL_FACTOR = 0.86;
  const DESKTOP_WHEEL_LERP = 0.14;
  const DESKTOP_WHEEL_SNAP = 0.18;
  const DESKTOP_WHEEL_MIN_WIDTH = 1100;
  const SITE_URL = "https://agence3terres.fr";
  const SHARE_IMAGE_PATH = "/images/apercu.webp";
  const PAGE_META = {
    "/": {
      title: "Agence 3 Terres | Née pour créer",
      description:
        "Agence 3 Terres crée des sites web, identités visuelles et expériences digitales exigeantes pour des marques qui veulent gagner en présence.",
      imageAlt: "Création digitale par Agence 3 Terres"
    },
    "/services": {
      title: "Services | Agence 3 Terres",
      description:
        "Sites web, identité visuelle, direction artistique et expérience digitale: Agence 3 Terres structure des présences de marque nettes et premium.",
      imageAlt: "Services digitaux et direction artistique Agence 3 Terres"
    },
    // Les trois pôles (2026-11-20) : sans entrée ici, ils prenaient le titre
    // et la description de la home — trois copies de l'accueil pour Google.
    "/services/digital": {
      title: "3 Terres Digital | Agence 3 Terres",
      description:
        "Sites web, applications et développement sur mesure : le pôle digital d'Agence 3 Terres conçoit des expériences nettes et performantes.",
      imageAlt: "3 Terres Digital, le pôle web d'Agence 3 Terres"
    },
    "/services/design": {
      title: "3 Terres Design | Agence 3 Terres",
      description:
        "Logo, charte graphique, typographie et stratégie de marque : le pôle design d'Agence 3 Terres construit des identités qui durent.",
      imageAlt: "3 Terres Design, le pôle identité d'Agence 3 Terres"
    },
    "/services/studio": {
      title: "3 Terres Studio | Agence 3 Terres",
      description:
        "Photo, vidéo, réseaux sociaux et événements : le pôle studio d'Agence 3 Terres donne une image à votre marque.",
      imageAlt: "3 Terres Studio, le pôle image d'Agence 3 Terres"
    },
    "/travail": {
      title: "Travail et projets | Agence 3 Terres",
      description:
        "Découvrez les projets d'Agence 3 Terres: sites web, interfaces, identités et directions artistiques conçus avec précision.",
      imageAlt: "Projets et réalisations Agence 3 Terres"
    },
    "/apropos": {
      title: "À propos | Agence 3 Terres",
      description:
        "Agence 3 Terres accompagne les marques avec une approche stratégique, sensible et précise du design digital.",
      imageAlt: "Approche et vision Agence 3 Terres"
    },
    "/contact": {
      title: "Contact | Agence 3 Terres",
      description:
        "Échangeons sur votre projet digital, votre identité visuelle ou votre prochaine expérience de marque avec Agence 3 Terres.",
      imageAlt: "Contact Agence 3 Terres"
    },
    "/mentions-legales": {
      title: "Mentions légales | Agence 3 Terres",
      description: "Mentions légales et informations juridiques du site Agence 3 Terres.",
      imageAlt: "Agence 3 Terres"
    },
    "/projet1": {
      title: "Serein Design | Projet Agence 3 Terres",
      description:
        "Logo, charte graphique et site web de Serein Design, la marque de Carousel, un objet de bureau : découvrez le projet par Agence 3 Terres.",
      imageAlt: "Projet Serein Design par Agence 3 Terres"
    },
    "/projet3": {
      title: "Moovy | Projet Agence 3 Terres",
      description:
        "Plateforme web, UX et UI: découvrez le projet Moovy conçu par Agence 3 Terres.",
      imageAlt: "Projet Moovy par Agence 3 Terres"
    },
    "/projet4": {
      title: "Ludosphères | Projet Agence 3 Terres",
      description:
        "Site d'artiste, galerie en 3D, logo et charte graphique : découvrez le projet Ludosphères par Agence 3 Terres.",
      imageAlt: "Projet Ludosphères par Agence 3 Terres"
    },
    "/projet6": {
      title: "Mission X | Projet Agence 3 Terres",
      description:
        "Jeu de stratégie, game design et direction artistique: découvrez le projet Mission X par Agence 3 Terres.",
      imageAlt: "Projet Mission X par Agence 3 Terres"
    },
    "/projet9": {
      title: "Centre Harmonia | Projet Agence 3 Terres",
      description:
        "Refonte du site et charte graphique du Centre Harmonia, médecine esthétique et capillaire : découvrez le projet par Agence 3 Terres.",
      imageAlt: "Projet Centre Harmonia par Agence 3 Terres"
    },
    "/projet8": {
      title: "Lybra | Projet Agence 3 Terres",
      description:
        "Logo et charte graphique : découvrez la modernisation du colibri de Lybra par Agence 3 Terres.",
      imageAlt: "Projet Lybra par Agence 3 Terres"
    }
  };

  function checkMobile() {
    isTouchDevice = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
    prefersReducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    isMobile = window.innerWidth <= 900 || isTouchDevice;
  }

  function isRealDesktop() {
    if (typeof window === "undefined") return false;

    const hasFinePointer = window.matchMedia("(pointer: fine)").matches;
    const hasHover = window.matchMedia("(hover: hover)").matches;
    const wideEnough = window.innerWidth >= DESKTOP_WHEEL_MIN_WIDTH;
    const ua = window.navigator.userAgent || "";
    const vendor = window.navigator.vendor || "";
    const isSafariDesktop =
      /Safari/i.test(ua) &&
      !/Chrome|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua) &&
      /Apple/i.test(vendor);

    return hasFinePointer && hasHover && wideEnough && !isSafariDesktop;
  }

  function syncWheelDamping() {
    const shouldEnable =
      ENABLE_DESKTOP_WHEEL_DAMPING &&
      isRealDesktop();

    if (shouldEnable) {
      if (!wheelDamping) {
        wheelDamping = installDesktopWheelDamping({
          factor: DESKTOP_WHEEL_FACTOR,
          lerp: DESKTOP_WHEEL_LERP,
          snapThreshold: DESKTOP_WHEEL_SNAP
        });
      }
    } else {
      wheelDamping?.destroy?.();
      wheelDamping = null;
    }
  }

  function installTouchFlipAnimation() {
    if (typeof window === "undefined") return () => {};

    const coarsePointerQuery = window.matchMedia("(hover: none) and (pointer: coarse)");
    const timers = new WeakMap();
    const interactiveSelector = [
      ".nav-btn",
      ".services-btn",
      ".premium-contact-cta__button",
      ".hero-cta"
    ].join(", ");

    const triggerFlip = (event) => {
      if (!coarsePointerQuery.matches) return;

      const target = event.target instanceof Element ? event.target.closest(interactiveSelector) : null;
      if (!target) return;

      if (target.classList.contains("touch-flip-active")) return;

      target.classList.add("touch-flip-active");
      const duration = target.classList.contains("header-nav-btn") ? 760 : 520;

      const timer = window.setTimeout(() => {
        target.classList.remove("touch-flip-active");
        timers.delete(target);
      }, duration);

      timers.set(target, timer);
    };

    window.addEventListener("pointerdown", triggerFlip, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", triggerFlip);
    };
  }

  function runSync() {
    updateScrollEngineViewport();
    forceScrollEngineUpdate();
  }

  async function syncScrollState() {
    await tick();
    cancelAnimationFrame(syncRaf1);
    cancelAnimationFrame(syncRaf2);
    clearTimeout(syncTimeout);

    syncRaf1 = requestAnimationFrame(() => {
      runSync();
      syncRaf2 = requestAnimationFrame(() => {
        runSync();
      });
    });

    syncTimeout = setTimeout(() => {
      runSync();
    }, 120);
  }

  $: pathname = $page.url.pathname.replace(/\/+$/, "") || "/";
  /*  ── Le pied de page des pages projet ────────────────────────────────────
   *  Une page projet ne finit pas sur « parlons de votre projet » mais sur le
   *  projet SUIVANT, atteint au défilement (`ProjectNextFooter`). Le pied de
   *  page ordinaire y est donc remplacé, pas seulement masqué. */
  $: isProjectPage = estPageProjet(pathname) && ($page.status ?? 200) < 400;
  $: nextProject = isProjectPage ? projetSuivant(pathname.replace(/^\//, "")) : null;
  $: hideFooter = pathname === "/contact"
    || isProjectPage
    || ($page.status ?? 200) >= 400;   // no footer on the error / 404 page
  $: isProjectLightTheme = projectTheme === "light";
  $: currentMeta = PAGE_META[pathname] ?? PAGE_META["/"];
  $: canonicalUrl = `${SITE_URL}${pathname === "/" ? "" : `${pathname}/`}`;
  $: shareImageUrl = `${SITE_URL}${SHARE_IMAGE_PATH}`;
  $: seoTitle = currentMeta.title;
  $: seoDescription = currentMeta.description ?? PAGE_META["/"].description;
  $: seoImageAlt = currentMeta.imageAlt ?? PAGE_META["/"].imageAlt;

  function getTransitionProfile() {
    if (prefersReducedMotion) {
      return {
        enterDuration: 0,
        exitDuration: 0
      };
    }

    return {
      enterDuration: isMobile ? 260 : 300,
      exitDuration: isMobile ? 460 : 520
    };
  }

  function resetTransitionStyles() {
    cancelTransitionAnimation?.();
    if (!pageWrapper) return;
    pageWrapper.style.transition = "none";
    pageWrapper.style.opacity = "1";
    // IMPORTANT: reset to `none` (not blur(0)) so no filter containing-block
    // lingers — that would break sticky/fixed inside the page.
    pageWrapper.style.filter = "none";
    pageWrapper.style.willChange = "";
  }

  function settleGlobalScrollLocks() {
    clearGlobalScrollLocks();
    wheelDamping?.stop?.();
  }

  function enforceGlobalScrollLockIntegrity() {
    if (clearUnexpectedGlobalScrollLocks()) {
      wheelDamping?.stop?.();
      forceScrollEngineUpdate();
    }
  }

  // Focus-pull page transition: the content itself blurs + fades (over the
  // black background), then the next page blurs + fades back in. A soft,
  // progressive blur fade — and the only thing animated is the page content.
  // amount: 0 = sharp & visible, 1 = blurred & hidden.
  function fadeTransitionLayer(amount, duration) {
    cancelTransitionAnimation?.();
    if (!pageWrapper) return Promise.resolve(false);

    const opacity = (1 - amount).toFixed(3);
    // Blurring the full viewport is costly on phones — keep it very light there
    // (the opacity fade carries the transition); full focus-pull on desktop.
    const blur = amount * (isMobile ? 3 : 12);
    const setTarget = () => {
      pageWrapper.style.opacity = opacity;
      // Always a blur() value (incl. blur(0px)) so it can interpolate; the final
      // `filter: none` reset is applied by resetTransitionStyles after settle.
      pageWrapper.style.filter = `blur(${blur.toFixed(2)}px)`;
    };

    if (duration <= 0) {
      pageWrapper.style.transition = "none";
      setTarget();
      return Promise.resolve(true);
    }

    const ease = "cubic-bezier(0.33, 0, 0.2, 1)";
    pageWrapper.style.transition = `opacity ${duration}ms ${ease}, filter ${duration}ms ${ease}`;
    void pageWrapper.offsetWidth;   // commit the current state so it animates
    setTarget();

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (cancelTransitionAnimation === cancel) cancelTransitionAnimation = null;
        resolve(true);
      }, duration + 30);
      const cancel = () => { clearTimeout(timer); resolve(false); };
      cancelTransitionAnimation = cancel;
    });
  }

  onNavigate(async () => {
    if (!pageWrapper) return;

    if (activatePendingSilentNavigation()) {
      resetTransitionStyles();
      return;
    }

    const profile = getTransitionProfile();

    if (profile.enterDuration === 0) {
      resetTransitionStyles();
      return;
    }

    pageWrapper.style.willChange = "opacity, filter";

    await fadeTransitionLayer(1, profile.enterDuration);
  });

  /*  ── La nouvelle page arrive EN HAUT, et y reste ─────────────────────────
   *  SvelteKit remet le défilement à zéro après avoir monté la page. Firefox
   *  (constaté le 2026-11-18, clic de la home vers /travail depuis y = 6 600)
   *  le renvoie une à deux images plus tard vers l'ancienne position, bornée
   *  par la nouvelle page : on arrivait au milieu de /travail. Aucun script du
   *  site n'en est la cause (tous les appels de défilement tracés) ; ni
   *  l'ancrage du défilement ni l'arrêt d'inertie du menu ne changent rien.
   *  On tient donc la position quelques images — sans jamais lutter contre le
   *  lecteur : son premier geste rend la main. Pas au retour arrière (le
   *  navigateur y restaure la position voulue) ni vers une ancre. */
  let releaseTopHold = null;
  function holdTop() {
    releaseTopHold?.();
    let frames = 0;
    let raf = 0;
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    const release = () => {
      cancelAnimationFrame(raf);
      for (const type of events) window.removeEventListener(type, release);
      if (releaseTopHold === release) releaseTopHold = null;
    };
    const step = () => {
      if ((window.scrollY || window.pageYOffset || 0) > 0.5) window.scrollTo(0, 0);
      if (++frames < 20) raf = requestAnimationFrame(step);
      else release();
    };
    for (const type of events) window.addEventListener(type, release, { passive: true });
    releaseTopHold = release;
    raf = requestAnimationFrame(step);
  }

  // Pendant un changement de page, le défilement lissé (grand écran) est en
  // pause : pas de glissade qui continue sous la transition ni qui reprend la
  // nouvelle page là où l'ancienne s'arrêtait. Relancé une image après
  // l'arrivée, recalé sur la position réelle (voir `$lib/defilementLisse.js`).
  beforeNavigate((nav) => {
    if (!nav.willUnload) transitionDeDefilement(true);
  });

  afterNavigate((nav) => {
    requestAnimationFrame(() => transitionDeDefilement(false));
    if (nav.from && nav.type !== "popstate" && !nav.to?.url.hash) holdTop();
    settleGlobalScrollLocks();
    syncScrollState();
    // Nouvelle page, document d'une autre hauteur, défilement remis à zéro :
    // Safari iOS recale ses éléments fixes (voir `$lib/fixedResync.js`).
    setTimeout(() => window.dispatchEvent(new Event("app:fixed-resync")), 450);

    if (!pageWrapper) {
      return;
    }

    if (isSilentNavigationActive()) {
      clearSilentNavigation();
      resetTransitionStyles();
      return;
    }

    const profile = getTransitionProfile();

    if (profile.exitDuration === 0) {
      resetTransitionStyles();
      return;
    }

    pageWrapper.style.willChange = "opacity, filter";
    fadeTransitionLayer(1, 0);   // start hidden + blurred (covers the swap)

    requestAnimationFrame(() => {
      settleGlobalScrollLocks();
      fadeTransitionLayer(0, profile.exitDuration).then((completed) => {
        if (!completed) return;
        settleGlobalScrollLocks();
        resetTransitionStyles();
      });
    });

    setTimeout(() => settleGlobalScrollLocks(), 80);
    setTimeout(() => settleGlobalScrollLocks(), 220);
  });

  onMount(() => {
    let destroyed = false;
    let cleanupResizeObserver;

    const handleProjectThemeChange = (event) => {
      projectTheme = event.detail?.theme ?? null;
    };
    const handlePipDockVisible = (event) => {
      pipDockVisible = Boolean(event.detail?.visible);
    };

    const handleHeaderIntro = () => {
      prismReady = true;
    };

    window.addEventListener("project-theme-change", handleProjectThemeChange);
    window.addEventListener("pip-dock-visible", handlePipDockVisible);
    window.addEventListener("header:intro-visible", handleHeaderIntro);
    if (document.querySelector(".nav-wrapper.intro-visible")) prismReady = true;
    removeProjectThemeListener = () => {
      window.removeEventListener("project-theme-change", handleProjectThemeChange);
      window.removeEventListener("pip-dock-visible", handlePipDockVisible);
      window.removeEventListener("header:intro-visible", handleHeaderIntro);
    };

    const init = async () => {
      await import("gsap");
      if (destroyed) return;

      checkMobile();
      // Déjà fait par hooks.client.js quand la page est prérendue ; ici pour
      // la coquille 200.html (page inconnue), montée sans HTML préalable.
      installerDefileur();
      initScrollEngine();
      updateScrollEngineViewport();
      removeTouchFlipListener = installTouchFlipAnimation();
      removeBlurButtonPress = installBlurButtonPress();
      removeFixedResync = installFixedResync();

      // Le défilement lissé sur grand écran (Lenis) — voir le module. Il
      // remplace l'ancien amortisseur de molette, resté éteint.
      installerDefilementLisse();

      syncWheelDamping();

      onLoad = () => syncScrollState();
      onResize = () => {
        checkMobile();
        wheelDamping?.destroy?.();
        wheelDamping = null;
        syncWheelDamping();
        syncScrollState();
      };
      onRouteSettled = () => {
        settleGlobalScrollLocks();
        enforceGlobalScrollLockIntegrity();
        syncScrollState();
      };
      onPageShow = (event) => {
        // iOS/Safari can restore a backgrounded page from the bfcache with its
        // <link> stylesheets dropped → the "unstyled" state the user sees on
        // resume (white background, images at full natural size). A page
        // restored in that state never repaints correctly on its own, so force
        // one clean reload. `persisted` is true ONLY for bfcache restores, so
        // normal loads and in-app navigations are never reloaded. A reload is a
        // fresh load (persisted === false), so this can't loop.
        if (event?.persisted) {
          window.location.reload();
          return;
        }
        settleGlobalScrollLocks();
        enforceGlobalScrollLockIntegrity();
        syncScrollState();
      };
      onVisibilityChange = () => {
        if (document.visibilityState !== "visible") return;
        settleGlobalScrollLocks();
        enforceGlobalScrollLockIntegrity();
        syncScrollState();
      };

      window.addEventListener("load", onLoad);
      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("app:route-settled", onRouteSettled);
      window.addEventListener("pageshow", onPageShow);
      document.addEventListener("visibilitychange", onVisibilityChange);

      scrollLockObserver = new MutationObserver(() => {
        enforceGlobalScrollLockIntegrity();
        // Un verrou posé ou levé (menu, intro, témoignage) : Lenis suit.
        synchroniserDefilementLisse();
      });

      scrollLockObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style"]
      });

      scrollLockObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "style"],
        childList: true,
        subtree: false
      });

      if (document.fonts?.ready) {
        document.fonts.ready.then(() => syncScrollState());
      }

      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => syncScrollState());
        const root = document.querySelector(".page-wrapper");
        if (root) ro.observe(root);
        cleanupResizeObserver = () => ro.disconnect();
      }

      resetTransitionStyles();
      settleGlobalScrollLocks();
      enforceGlobalScrollLockIntegrity();
      await syncScrollState();
    };

    init();

    return () => {
      destroyed = true;

      cancelAnimationFrame(syncRaf1);
      cancelAnimationFrame(syncRaf2);
      cancelTransitionAnimation?.();
      clearTimeout(syncTimeout);

      if (onLoad) window.removeEventListener("load", onLoad);
      if (onResize) window.removeEventListener("resize", onResize);
      if (onRouteSettled) window.removeEventListener("app:route-settled", onRouteSettled);
      if (onPageShow) window.removeEventListener("pageshow", onPageShow);
      if (onVisibilityChange) document.removeEventListener("visibilitychange", onVisibilityChange);
      removeTouchFlipListener?.();
      removeBlurButtonPress?.();
      removeFixedResync?.();
      removeProjectThemeListener?.();
      projectTheme = null;

      wheelDamping?.destroy?.();
      wheelDamping = null;
      scrollLockObserver?.disconnect?.();
      scrollLockObserver = null;

      cleanupResizeObserver?.();
      destroyScrollEngine();
      window.lenis = null;
    };
  });
</script>

<svelte:head>
  <title>{seoTitle}</title>
  <meta name="description" content={seoDescription} />
  <meta name="robots" content="index, follow" />

  <link rel="canonical" href={canonicalUrl} />
  <link rel="sitemap" type="application/xml" href="/sitemap.xml" />

  <meta property="og:title" content={seoTitle} />
  <meta property="og:description" content={seoDescription} />
  <meta property="og:image" content={shareImageUrl} />
  <meta property="og:image:secure_url" content={shareImageUrl} />
  <meta property="og:image:type" content="image/webp" />
  <meta property="og:image:width" content="4180" />
  <meta property="og:image:height" content="2410" />
  <meta property="og:image:alt" content={seoImageAlt} />
  <meta property="og:url" content={canonicalUrl} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Agence 3 Terres" />
  <meta property="og:locale" content="fr_FR" />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={seoTitle} />
  <meta name="twitter:description" content={seoDescription} />
  <meta name="twitter:image" content={shareImageUrl} />
  <meta name="twitter:image:alt" content={seoImageAlt} />
</svelte:head>

<main
  class:contact-page={pathname === "/contact"}
  class:project-light-theme={isProjectLightTheme}
  class:legal-route={pathname === "/mentions-legales"}
  class:pip-dock-active={pipDockVisible}
>
  {#if !isMobile}
    <CustomCursor />
  {/if}

  <a
    class="site-prism-mark {pathname === '/' ? 'is-home' : ''} {prismReady ? 'is-ready' : ''}"
    href="/"
    aria-label="Accueil — Agence 3 Terres"
    aria-disabled={pathname === "/"}
    on:click={(e) => { if (pathname === "/") e.preventDefault(); }}
  >
    <span class="site-prism-glass" aria-hidden="true"></span>
  </a>

  <div class="ios-top-mask" aria-hidden="true"></div>
  <!-- Plus de cache noir en BAS depuis le 2026-11-19 (voir le style de
       `.ios-top-mask`) : sa hauteur suivait la zone sûre du bas, que Safari
       fait varier d'une trentaine de pixels à chaque repli de sa barre — un
       bloc noir qui s'ajoutait en bas de l'écran en défilant vite. -->

  <Header />
  <SiteIntroLoader />
  <FixedDebug />

  <!-- `.page-stage` : tout ce qui est LA PAGE — son contenu et son pied de
       page. C'est ce bloc qui recule en carte quand le menu s'ouvre
       (FullscreenMenu, « menu sous la page ») : le menu est posé dessous.
       Au repos il n'a ni transform ni contexte d'empilement. -->
  <!-- `.defileur` : sur écran tactile, LE bloc qui défile (le document, lui,
       ne bouge plus — voir app.css et `$lib/defileur.js`). Sur bureau, ses
       deux enveloppes sont transparentes (`display: contents`). -->
  <div class="defileur">
    <div class="defileur-contenu">
      <div class="page-stage">
        <div class="page-wrapper" bind:this={pageWrapper}>
          <slot />
        </div>

        {#if isProjectPage}
          <ProjectNextFooter project={nextProject} />
        {:else if !hideFooter}
          <Footer />
        {/if}
      </div>
    </div>
  </div>

  <div class="route-transition-layer" bind:this={transitionLayer} aria-hidden="true"></div>

</main>

<style>
  main {
    position: relative;
    isolation: isolate;
    width: 100%;
    overflow-x: clip;
    background: var(--bg-deep, #000);
  }

  /*  Pendant que la page est une CARTE (menu ouvert, transition de page —
   *  FullscreenMenu pose `carte-page`), elle est décalée d'une demi-hauteur
   *  d'écran vers le bas, et un transform agrandit la zone à défiler : la page
   *  comptait ~420 px de plus (2026-11-19, Safari bureau, menu → Contact,
   *  molette pendant le retour de la carte — on descendait dans un « bas qui
   *  n'existe pas », puis la page remontait d'elle-même). Découpée à sa vraie
   *  hauteur : ce qui dépasse est sous le bas de la page, donc jamais à
   *  l'écran. Hors défilement interne (là, c'est le bloc `.defileur` qui
   *  défile, et le cas n'a pas été signalé). */
  :global(html.carte-page:not(.defilement-interne)) main {
    overflow-y: clip;
  }

  .ios-top-mask {
    display: none;
  }

  /* `flow-root` garde la marge basse de `.page-wrapper` (la réserve du pied
     de page) À L'INTÉRIEUR du bloc : quand la page recule en carte, cette
     zone reste peinte du fond de page au lieu de laisser voir le menu. */
  .page-stage {
    display: flow-root;
    background: var(--bg-deep, #000);
  }

  .page-wrapper {
    position: relative;
    width: 100%;
    background: var(--bg-deep, #000);
    z-index: 2;
    margin-bottom: var(--footer-reserve, 0px);
  }


  /* Frosted-blur page transition. Resting state = invisible (blur 0, clear);
     the JS animates the blur radius + tint for a clean, ghost-free blur. */
  .route-transition-layer {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 300000;
    opacity: 1;
    visibility: hidden;
    overflow: hidden;
    background: rgba(5, 11, 20, 0);
    -webkit-backdrop-filter: blur(0px);
    backdrop-filter: blur(0px);
  }

  /*  ── Le logo du coin, pièce du header (2026-10-08) ────────────────────────
   *  Il faisait 49 px de haut contre 40 pour le bouton MENU, et sa taille
   *  suivait la largeur de la fenêtre (vw) : décalé du bouton d'en face, il
   *  avait l'air détaché du header. Il prend maintenant le gabarit des boutons
   *  du header (40 px de haut, même haut, même arrondi) et les proportions du
   *  logo mobile, en rem : il suit le bouton MENU à n'importe quel zoom.
   *  Au-dessus du préchargement (comme le header), il apparaît AVEC le header
   *  (`header:intro-visible`) au lieu d'attendre caché dessous. */
  .site-prism-mark {
    --logo-cut-size: 1.45rem;
    --logo-button-width: calc(var(--logo-cut-size) + 2rem);
    position: fixed;
    top: 1rem;
    left: 1rem;
    z-index: 600000;
    pointer-events: none;
    cursor: pointer;
    display: block;
    width: var(--logo-button-width);
    height: 40px;
    opacity: 0;
    padding: 0;
    border-radius: 10px;
    overflow: hidden;
    /* Fond blur plein (plus de « trou » découpé) : le prisme est posé par-dessus
       en aplat via .site-prism-glass. */
    background: rgba(255, 255, 255, 0.11);
    backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    -webkit-backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    color: #fff;
    transform: translateZ(0);
    transition:
      opacity 0.9s ease,
      transform .3s cubic-bezier(.22,.61,.36,1),
      background 1.2s cubic-bezier(.22,.61,.36,1);
    -webkit-tap-highlight-color: transparent;
  }

  /* Même arrivée que le header (`headerIntroReveal`). `backwards` : une fois
     arrivé, le survol garde la main sur le transform. */
  .site-prism-mark.is-ready {
    opacity: 1;
    pointer-events: auto;
    animation: prismIntroReveal 680ms cubic-bezier(.22,1,.36,1) backwards;
  }

  @keyframes prismIntroReveal {
    from {
      opacity: 0;
      transform: translate3d(0, -8px, 0);
    }
    to {
      opacity: 1;
      transform: translateZ(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .site-prism-mark.is-ready {
      animation: none;
    }
  }

  .site-prism-mark:hover { transform: scale(1.06); }
  .site-prism-mark:focus-visible { outline: 2px solid rgba(var(--ink-muted-rgb, 245, 241, 232), .9); outline-offset: 3px; }

  /* Sur la home, le logo ne navigue pas (on y est déjà). */
  .site-prism-mark.is-home { cursor: default; }
  .site-prism-mark.is-home:hover { transform: none; }

  /* Prisme en aplat (blanc par défaut via currentColor), centré dans le fond
     blur : l'image sert de masque → seule la forme du prisme est peinte. */
  .site-prism-glass {
    position: absolute;
    inset: 50% auto auto 50%;
    display: block;
    width: var(--logo-cut-size);
    height: var(--logo-cut-size);
    transform: translate3d(-50%, -50%, 0);
    background: currentColor;
    pointer-events: none;
    -webkit-mask: url("/images/logo_prisme.png") center / contain no-repeat;
    mask: url("/images/logo_prisme.png") center / contain no-repeat;
  }

  .site-prism-mark:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  /* Pages à thème clair → prisme en noir pour rester lisible sur le fond blur.
     (Plus aucune route n'est claire depuis le 2026-09-01 ; la règle reste pour
     le jour où un thème clair reviendra.) */
  main.project-light-theme .site-prism-mark {
    color: var(--bg-deep, #000);
  }

  @media (hover: none) and (pointer: coarse) {
    /* Solid black cap over the top safe-area (status bar / dynamic island).
       On the widened-notch iPhones the browser exposes this strip over the
       page when the toolbar collapses, and full-bleed animations don't paint
       into it → a visible gap. This bar always fills it. (Historique : une
       marge de 8 px, comme l'ancien cache du bas, retiré depuis.)
       z-index sits ABOVE page content but BELOW the header (600000) so the
       mobile menu control stays visible and tappable over the bar. */
    /* 2026-10-20 : le cache part de 120 px AU-DESSUS de l'écran et s'arrête
       pile au bas de la zone sûre. Dans Safari (zone sûre à 0 en portrait) il
       est donc entièrement hors champ ; avant, ses 8 px de marge formaient une
       ligne noire sur la page, qui se détachait du haut dès que Safari
       décalait ses éléments fixes de quelques pixels (voir
       `$lib/fixedResync.js`). Décalé, il ne fait plus que prolonger le noir
       de la barre d'état. */
    /* 2026-11-19 : deux captures du client (iPhone, Safari) — une BANDE noire
       de 88 px sous la barre d'état, header descendu d'autant, puis un liseré
       noir d'un pixel au même endroit. C'était ce cache : Safari avait décalé
       ses éléments fixes (le bug WebKit de `$lib/fixedResync.js`), et sa
       marge de 120 px, hors champ au repos, descendait dans l'écran. Dans
       Safari la zone sûre vaut 0 : il n'y a RIEN à cacher. Sa taille est donc
       maintenant proportionnelle à la zone sûre — nulle dans Safari, où plus
       aucun décalage ne peut le faire voir ; ailleurs (zone sûre de 47 px), la
       même marge qu'avant, ~3 fois la zone au-dessus de l'écran. */
    .ios-top-mask {
      position: fixed;
      left: 0;
      right: 0;
      top: calc(env(safe-area-inset-top, 0px) * -3);
      display: block;
      height: calc(env(safe-area-inset-top, 0px) * 4);
      background: var(--bg-deep, #000);
      pointer-events: none;
      z-index: 500000;
    }

    /* Le cache du BAS a été retiré le 2026-11-19 (second retour client : « en
       défilant vite, un flash noir dans le bas de l'écran, comme un bloc qui
       s'ajoute »). Mesuré sur les captures de son iPhone : un aplat de 64 px
       en bas de chaque page, sous la barre d'adresse — zone sûre du bas
       (~58 px dans Safari, barre compacte) + 6 px. Or Safari fait varier
       cette zone d'une trentaine de pixels à chaque repli ou dépli de sa
       barre : le cache grandissait et rétrécissait d'un coup en plein
       défilement. Il ne couvrait plus rien d'utile : `html` et `body` sont
       déjà du même noir (`app.css`), un trou sous la barre a la même couleur.
       Sans lui, la page passe sous la barre d'adresse flottante, comme partout
       ailleurs dans Safari. */
  }

  @media (max-width: 900px) {
    .site-prism-mark {
      display: none;
    }

  }

  /* Le repère du coin est masqué sur tout appareil tactile, pas seulement sous
     900 px : les iPhone « Max/Plus » et les grands Android dépassent 900 px en
     paysage. */
  @media (hover: none) and (pointer: coarse) {
    .site-prism-mark {
      display: none;
    }

  }

  /* Phone in landscape (short viewport). The iOS safe-area caps are horizontal
     bars sized for PORTRAIT — in landscape the notch/home-indicator move to the
     SIDES, so `safe-area-inset-top/bottom` collapse and these bars become a
     stray black strip across the top/bottom of the screen (the "cache/masque"
     the user sees at the bottom on Safari). Landscape has no top/bottom unsafe
     strip to cover, so drop both masks entirely here. */
  @media (pointer: coarse) and (orientation: landscape) and (max-height: 600px) {
    .ios-top-mask {
      display: none !important;
    }
  }
</style>
