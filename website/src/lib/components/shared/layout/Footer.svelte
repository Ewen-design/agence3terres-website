<script>
  import { onMount } from "svelte";
  import { browser } from "$app/environment";
  import { page } from "$app/stores";
  import { reveal } from "$lib/actions/reveal.js";
  import { variantePour } from "$lib/images/responsive.js";
  import SiteGradient from "$lib/components/shared/SiteGradient.svelte";
  import {
    registerRead,
    unregisterRead,
    forceScrollEngineUpdate
  } from "$lib/scrollEngine.js";

  let footerEl;
  let resizeObserver;
  let curReveal = 0;
  let tgtReveal = 0;
  let rafId = null;

  const lerp = (a, b, t) => a + (b - a) * t;

  function applyReveal(val) {
    footerEl?.style.setProperty("--footer-reveal", val.toFixed(4));
  }

  function revealLoop() {
    curReveal = lerp(curReveal, tgtReveal, 0.1);
    applyReveal(curReveal);
    if (Math.abs(curReveal - tgtReveal) > 0.001) {
      rafId = requestAnimationFrame(revealLoop);
    } else {
      curReveal = tgtReveal;
      applyReveal(tgtReveal);
      rafId = null;
    }
  }

  // Les deux entrées `prisme-*` sont des rendus 3D du prisme de la marque, vus
  // de très près (voir public/images/prisme-<plan>-<fond>.webp). Chaque plan
  // existe en trois fonds — `noir`, `nuit`, `aube` — et changer de fond ne
  // demande que de changer le suffixe ici.
  const footerImages = {
    "/": "/images/prisme-traverse-noir.webp",
    "/services": "/images/montre-justx.webp",
    "/travail": "/images/travail-mockups-1920.webp",
    "/apropos": "/images/prisme-eclat-bas-aube.webp",
    "/projet3": "/images/moovy-salon.webp",
    "/projet8": "/images/lybra-affichage.webp",
  };

  /*  ── Les pieds de page à DÉGRADÉ ────────────────────────────────────────
   *  Portés de la librairie de dégradés (voir `shared/SiteGradient.svelte`) et
   *  repeints à la palette du site. Là où une route en a un, il REMPLACE la
   *  photographie de fond : le prisme reste pour toutes les autres. Chaque
   *  pôle a le sien, pour qu'on ne lise pas trois fois le même bas de page. */
  const footerGradients = {
    "/": "aura-spectre",
    // Le même que la home : « Halo bleu » n'allait pas ici. Il reste porté dans
    // `SiteGradient` et prêt à servir ailleurs, il n'est simplement plus posé.
    "/apropos": "aura-spectre",
    "/mentions-legales": "aura-spectre",
    "/services/design": "arete",
    "/services/digital": "ellipses",
    "/services/studio": "dunes"
  };

  $: pathname = $page.url.pathname.replace(/\/+$/, "") || "/";
  // Page suivante = hauteur de document différente : la course du fondu change.
  $: if (browser && pathname) scheduleMeasure();
  $: footerGradient = footerGradients[pathname] ?? null;
  $: footerImage = footerImages[pathname] ?? footerImages["/"];

  /*  La photo de fond n'est posée qu'à l'approche du pied de page (2026-10-20).
   *  Un `background-image` en style part au téléchargement dès le rendu, quelle
   *  que soit sa place dans la page : sur /travail, /services, Moovy ou Lybra,
   *  100 à 200 Ko filaient AVANT les images du premier écran. Elle est posée
   *  quand le défilement arrive à ~2,5 écrans du début du fondu, assez tôt pour
   *  être là avant d'être visible (le fondu part de 0,12 d'opacité). Remise à
   *  zéro à chaque page : la suivante a sa propre image et sa propre course. */
  let fondPret = false;
  $: if (pathname) fondPret = false;

  /*  ── La photo à la bonne taille, décodée d'avance (2026-11-20) ────────────
   *  En fond CSS, elle n'avait pas de variantes : /services décodait 4 000 ×
   *  2 666 px (43 Mo). Et Safari ne la décodait qu'au réveil du pied de page,
   *  en plein défilement — 45 à 75 ms d'arrêt mesurés (rien sans la photo).
   *  Elle prend maintenant la variante à la largeur de l'écran, et elle est
   *  décodée dès qu'elle part (`fondPret`), deux écrans et demi avant. */
  let fondUrl = "";
  let fondDecode = null;
  $: fondUrl = browser
    ? variantePour(footerImage, Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2) * 1.03))
    : footerImage;
  $: if (browser && fondPret && fondUrl && fondDecode?.dataset.url !== fondUrl) {
    const img = new Image();
    img.dataset.url = fondUrl;
    img.decoding = "async";
    img.src = fondUrl;
    img.decode?.().catch(() => {});
    fondDecode = img;
  }

  /*  ── En sommeil loin du bas de page (2026-11-18) ──────────────────────────
   *  Le pied de page est `fixed`, posé en permanence SOUS la page. Même à
   *  opacité nulle, Firefox le composait à chaque image — filtres de la photo,
   *  verre flouté du bouton : mesuré sur /travail, 83 ms par image au lieu de
   *  17 ; sur /apropos, 54 images de plus de 50 ms au lieu de 6. Il passe donc
   *  en `visibility: hidden` tant que le bas de la page est à plus d'un
   *  demi-écran, et se réveille avant que la page commence à le découvrir. */
  let endormi = true;
  $: footerThemeClass =
    pathname === "/services" ? "theme-services" :
    ["/travail", "/projet1", "/projet3", "/projet4", "/projet6", "/projet8"].includes(pathname) ? "theme-projets" :
    pathname === "/apropos" ? "theme-apropos" :
    pathname === "/contact" ? "theme-contact" :
    "theme-home";

  // Instagram et TikTok, comme sur la page contact (mêmes adresses, mêmes
  // logos passés en blanc par le filtre de `.social-icon`).
  const socialLinks = [
    { href: "https://www.instagram.com/agence_3terres/", label: "Instagram", icon: "/images/instagram.png", className: "social-icon--instagram" },
    { href: "https://www.tiktok.com/@agence.3.terres", label: "TikTok", icon: "/images/tiktok.svg", className: "social-icon--tiktok" }
  ];

  function handleButtonMove(event) {
    const btn = event.currentTarget;
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    btn.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }

  /*  ── Pourquoi la mesure est séparée de la lecture ─────────────────────────
   *  Cette fonction écrivait `--footer-reserve` puis lisait `scrollHeight` dans
   *  la foulée, à CHAQUE événement de défilement. Or la variable écrite change
   *  la marge basse de `.page-wrapper`, donc la hauteur du document : la lecture
   *  qui suit forçait un recalcul de mise en page synchrone, sur une valeur que
   *  l'écriture venait de salir, soixante fois par seconde. C'est cher partout
   *  et ruineux sur Firefox — c'est l'autre moitié du défilement qui tremble.
   *
   *  Les hauteurs sont donc mesurées À PART, seulement quand quelque chose a pu
   *  les changer, et la lecture de défilement ne fait plus que de l'arithmétique
   *  sur des valeurs déjà connues. */
  let besoinMesure = true;
  let hFooter = 0;
  let debutReveal = 0;
  let courseReveal = 1;
  let hFenetre = 800;

  function measure() {
    if (!browser || !footerEl) return;
    const h = footerEl.offsetHeight;
    const vh = window.innerHeight;
    const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);

    // L'écriture ne part que si la valeur a vraiment changé : sinon elle salit
    // la mise en page pour rien, et la mesure suivante la refait calculer.
    if (h !== hFooter) {
      hFooter = h;
      document.documentElement.style.setProperty("--footer-reserve", `${h}px`);
    }

    hFenetre = vh;
    debutReveal = Math.max(docH - vh - h * 1.05, 0);
    courseReveal = Math.max(h * 0.82, 1);
  }

  function scheduleMeasure() {
    besoinMesure = true;
    forceScrollEngineUpdate();
  }

  function handleRead(y) {
    if (!footerEl) return;

    if (besoinMesure) {
      besoinMesure = false;
      measure();
    }

    if (!fondPret && y > debutReveal - hFenetre * 2.5) fondPret = true;
    const loin = y < debutReveal - hFenetre * 0.5;
    if (loin !== endormi) endormi = loin;

    const cible = Math.min(Math.max((y - debutReveal) / courseReveal, 0), 1);
    if (cible === tgtReveal) return;

    tgtReveal = cible;
    if (!rafId) rafId = requestAnimationFrame(revealLoop);
  }

  onMount(() => {
    if (!browser || !footerEl) return;

    // Le pied de page change de hauteur (texte qui se replie, barre d'adresse
    // mobile) : seul CET élément est observé, jamais la racine du document.
    resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(footerEl);

    /*  La lecture passe par le moteur de scroll du site, comme tout le reste :
     *  une seule boucle d'images, une phase de lecture avant les écritures, et
     *  la position du défilement lue au début de l'image plutôt que reprise
     *  d'un écouteur qui, sur Firefox, arrive quand ça l'arrange. */
    registerRead(handleRead, { priority: 4 });
    forceScrollEngineUpdate();

    window.addEventListener("resize", scheduleMeasure, { passive: true });
    window.addEventListener("orientationchange", scheduleMeasure, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      unregisterRead(handleRead);
      resizeObserver?.disconnect();
      document.documentElement.style.removeProperty("--footer-reserve");
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("orientationchange", scheduleMeasure);
    };
  });
</script>

<footer
  class={`footer section-full ${footerThemeClass}`}
  class:is-endormi={endormi}
  bind:this={footerEl}
>
  {#if footerGradient}
    <div class="footer-bg footer-bg--grad">
      <SiteGradient nom={footerGradient} />
    </div>
  {:else}
    <div class="footer-bg" style={fondPret ? `background-image: url('${fondUrl}')` : undefined}></div>
  {/if}
  <div class="footer-overlay" class:is-grad={Boolean(footerGradient)}></div>

  <div class="footer-content">
    <div class="footer-shell">
      <div class="hero-block">
        <div class="hero-copy">
          <h2 use:reveal>Parlons <span class="footer-h2-muted">de votre projet.</span></h2>
          <div class="footer-actions">
            <a
              href="/contact"
              class="contact-button nav-btn"
              data-sveltekit-preload-data="hover"
              on:mousemove={handleButtonMove}
            >
              <span class="nav-btn-flip" data-text="Nous contacter">
                <span class="nav-btn-text">Nous contacter</span>
              </span>
            </a>
            <!-- Groupés : sur un écran étroit, les deux passent à la ligne
                 ENSEMBLE, jamais Instagram d'un côté et TikTok de l'autre. -->
            <div class="footer-socials">
              {#each socialLinks as social}
                <a
                  class="social nav-btn"
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  data-cursor="button"
                  on:mousemove={handleButtonMove}
                >
                  <img src={social.icon} alt="" class={`social-icon ${social.className}`} draggable="false" />
                </a>
              {/each}
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <p class="legal">2026 Agence 3 Terres</p>
        <a
          class="legal legal-link legal-right"
          href="/mentions-legales"
          data-sveltekit-preload-data="hover"
        >
          Mentions légales
        </a>
      </div>
    </div>
  </div>
</footer>

<style>
  .footer {
    --footer-reveal: 0;
    position: fixed;
    inset: auto 0 0 0;
    bottom: 0;
    overflow: hidden;
    background: var(--bg-deep, #070707);
    isolation: isolate;
    z-index: 0;
    opacity: var(--footer-reveal);
    /*  L'opacité varie à chaque image pendant l'apparition du pied de page.
     *  Sans promotion, le navigateur REPEINT tout ce qu'il contient à chaque
     *  fois — et depuis qu'il contient un dégradé (plusieurs rampes plus un
     *  grain fondu), ça coûtait douze millisecondes par image sur Firefox.
     *  Promu, l'opacité passe au compositeur, sans repeindre.
     *  ⚠️ Ce `will-change` ne change rien au verre des boutons : `.footer`
     *  était DÉJÀ leur racine de fond (il porte `opacity` et `isolation`). */
    will-change: opacity;
  }

  .footer.is-endormi {
    visibility: hidden;
  }

  .footer-bg,
  .footer-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /*  La page Projets a pour fond les maquettes du hero (2026-10-08), une image
   *  très claire : à l'assombrissement commun, la moitié grise du titre
   *  (« de votre projet. ») tombait sous 3:1. Un cran plus sombre ici seulement
   *  — `theme-projets` ne vise que /travail, les pages projet ont leur propre
   *  pied de page. */
  .footer.theme-projets .footer-bg {
    --fond-voile: 0.58;
  }

  /*  Le dégradé n'est pas une photographie : il n'a ni à être assombri ni à
   *  être dessaturé, et il porte son propre grain. Il garde seulement le fondu
   *  d'apparition du pied de page. */
  /*  Le dégradé ne fait PAS varier sa propre opacité : le fondu est déjà porté
   *  par `.footer`, et deux opacités animées l'une dans l'autre font repeindre
   *  la couche intérieure à chaque image. */
  .footer-bg--grad {
    filter: none;
    transform: none;
    opacity: 1;
    will-change: auto;
  }

  .footer-bg--grad::after {
    display: none;
  }

  /*  ── L'assombrissement de la photo : un VOILE, plus un filtre (2026-11-18) ──
   *  C'était `filter: brightness(0.56) contrast(1.02) saturate(0.92)` sur une
   *  image plein écran qui apparaît en fondu : Firefox recalculait le filtre à
   *  chaque image — mesuré sur /travail, 50 ms par image au lieu de 17 dès que
   *  le pied de page était à l'écran. `brightness(b)` est EXACTEMENT un voile
   *  noir d'opacité 1 − b posé par-dessus ; le +2 % de contraste et le −8 % de
   *  saturation, imperceptibles sur une photo assombrie de moitié, sont
   *  abandonnés. Réglage : `--fond-voile` (= 1 − l'ancienne luminosité). */
  .footer-bg {
    --fond-voile: 0.44;
    background-size: cover;
    background-repeat: no-repeat;
    background-position: center center;
    opacity: calc(0.12 + (0.88 * var(--footer-reveal)));
    will-change: opacity;
    transform: scale(1.03);
  }

  .footer-bg::after {
    content: "";
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, var(--fond-voile));
    pointer-events: none;
  }

  .footer-overlay {
    background: linear-gradient(
      to bottom,
      rgba(2, 4, 6, 0.9) 0%,
      rgba(4, 6, 9, 0.46) 34%,
      rgba(4, 6, 9, 0.22) 58%,
      rgba(2, 4, 6, 0.9) 100%
    );
    opacity: calc(0.2 + (0.8 * var(--footer-reveal)));
    will-change: opacity;
  }

  /* Sur un dégradé, le voile ne sert qu'à tenir le texte : deux fois moins
     appuyé que sur une photographie, sinon il éteint la couleur. */
  .footer-overlay.is-grad {
    background: linear-gradient(
      to bottom,
      rgba(2, 4, 6, 0.58) 0%,
      rgba(4, 6, 9, 0.16) 36%,
      rgba(4, 6, 9, 0.1) 58%,
      rgba(2, 4, 6, 0.62) 100%
    );
  }

  .footer-content {
    position: relative;
    z-index: 2;
    min-height: 100svh;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: clamp(1.2rem, 2vw, 2rem);
  }

  .footer-shell {
    display: flex;
    flex-direction: column;
    gap: clamp(2rem, 5vw, 4rem);
    padding-bottom: max(clamp(1rem, 2vw, 1.8rem), var(--safe-bottom-offset));
    /* Pas de will-change/opacity/transform ici : ils feraient de .footer-shell
       un "backdrop root" qui exclut .footer-bg → le backdrop-filter du bouton
       n'aurait rien à flouter. Le fondu du footer est porté par .footer opacity. */
  }

  .hero-block {
    min-height: min(74svh, 860px);
    display: flex;
    align-items: end;
    gap: clamp(1.4rem, 4vw, 4rem);
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: clamp(1.5rem, 3vw, 2.8rem);
    max-width: min(44rem, 78vw);
    padding-bottom: clamp(1rem, 2.4vw, 2.2rem);
    width: 100%;
  }

  .hero-copy h2 {
    margin: 0;
    max-width: 10ch;
    font-family: var(--site-font);
    font-weight: var(--site-weight-display);
    font-size: clamp(2.2rem, 5.5vw, 4.8rem);
    line-height: 0.96;
    letter-spacing: -0.04em;
    color: #fff;
    text-wrap: balance;
  }

  .footer-h2-muted {
    color: rgba(255, 255, 255, 0.42);
  }

  .nav-btn {
    font-family: var(--site-font);
    font-weight: var(--site-weight);
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    color: inherit;
    cursor: pointer;
    background: rgba(255, 255, 255, 0.11);
    backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    -webkit-backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    will-change: transform, opacity;
    transform: translateZ(0);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    border-radius: 10px;
    box-shadow: 0 6px 8px rgba(var(--shade-rgb, 0, 0, 0), 0.04);
    transition:
      color 220ms ease,
      transform 1.2s cubic-bezier(.22,.61,.36,1),
      box-shadow 1.2s cubic-bezier(.22,.61,.36,1),
      background 1.2s cubic-bezier(.22,.61,.36,1);
  }

  .nav-btn-flip {
    position: relative;
    display: block;
    overflow: hidden;
    height: 1.2em;
    line-height: 1.2em;
  }

  .nav-btn-text {
    display: block;
    transform: translateY(0%);
    transition:
      transform 0.45s cubic-bezier(.22,.61,.36,1),
      opacity 0.28s ease;
  }

  .nav-btn-flip::after {
    content: attr(data-text);
    position: absolute;
    left: 0;
    top: 0;
    line-height: 1.2em;
    transform: translateY(100%);
    transition:
      transform 0.45s cubic-bezier(.22,.61,.36,1),
      opacity 0.28s ease;
    white-space: nowrap;
    color: inherit;
  }

  .nav-btn:hover .nav-btn-text {
    transform: translateY(-100%);
  }

  .nav-btn:hover .nav-btn-flip::after {
    transform: translateY(0%);
  }

  .nav-btn::before,
  .nav-btn::after {
    content: "";
    position: absolute;
    inset: -1px;
    border-radius: inherit;
    padding: 1px;
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
    opacity: 0;
  }

  .nav-btn::before {
    background: radial-gradient(
      128px circle at var(--mx, 50%) var(--my, 50%),
      var(--footer-glow-strong, var(--site-glow-strong)) 0%,
      var(--footer-glow-mid, var(--site-glow-mid)) 26%,
      var(--footer-glow-soft, var(--site-glow-soft)) 52%,
      var(--footer-glow-fade, var(--site-glow-fade)) 70%,
      transparent 86%
    );
    transition: opacity 0.25s ease;
  }

  .nav-btn::after {
    background: radial-gradient(
      156px circle at var(--mx, 50%) var(--my, 50%),
      var(--footer-glow-ambient, var(--site-glow-ambient)) 0%,
      var(--footer-glow-outer, var(--site-glow-outer)) 48%,
      transparent 82%
    );
    filter: blur(3px);
    transition: opacity 0.25s ease;
  }

  .nav-btn:hover::before,
  .nav-btn:hover::after {
    opacity: 1;
  }

  /* Le bouton et les réseaux sur une rangée, comme sur la page contact. */
  .footer-actions {
    display: flex;
    align-items: stretch;
    gap: clamp(0.6rem, 1vw, 0.9rem);
    margin-top: clamp(0.35rem, 1vw, 0.8rem);
  }

  .contact-button {
    min-width: clamp(180px, 20vw, 260px);
    min-height: clamp(60px, 6.8vw, 78px);
    padding: 0 2rem;
    border: 0 solid rgba(255, 255, 255, 0.15);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.11);
    color: #fff;
    text-decoration: none;
    font-size: clamp(1.08rem, 1.5vw, 1.26rem);
    font-weight: var(--site-weight);
  }

  .contact-button:hover {
    transform: translateY(-3px);
    background: rgba(255, 255, 255, 0.17);
  }

  .footer-socials {
    display: flex;
    gap: inherit;
  }

  /* Les carrés Instagram / TikTok : le verre et le halo de `.nav-btn`, à la
     taille des boutons réseaux de la page contact. */
  .social {
    flex: none;
    width: clamp(60px, 6.8vw, 78px);
    min-height: clamp(60px, 6.8vw, 78px);
    padding: 0;
  }

  .social:hover {
    transform: translateY(-3px);
    background: rgba(255, 255, 255, 0.17);
  }

  .social-icon {
    display: block;
    object-fit: contain;
    filter: brightness(0) invert(1);
    pointer-events: none;
  }

  .social-icon--instagram {
    width: clamp(1.6rem, 2.1vw, 2rem);
    height: clamp(1.6rem, 2.1vw, 2rem);
  }

  /* Le glyphe TikTok remplit tout son cadre : un peu plus petit pour peser
     pareil à l'œil. */
  .social-icon--tiktok {
    width: clamp(1.3rem, 1.7vw, 1.6rem);
    height: clamp(1.3rem, 1.7vw, 1.6rem);
  }

  .theme-home,
  .theme-apropos,
  .theme-services,
  .theme-projets,
  .theme-contact {
    --footer-glow-strong: var(--site-glow-strong);
    --footer-glow-mid: var(--site-glow-mid);
    --footer-glow-soft: var(--site-glow-soft);
    --footer-glow-fade: var(--site-glow-fade);
    --footer-glow-ambient: var(--site-glow-ambient);
    --footer-glow-outer: var(--site-glow-outer);
  }

  .footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-top: 1.1rem;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
  }

  .legal {
    margin: 0;
    font-family: var(--site-font);
    font-weight: var(--site-weight);
    font-size: 0.76rem;
    color: rgba(255, 255, 255, 0.44);
    line-height: 1.4;
  }

  .legal-right {
    text-align: right;
  }

  .legal-link {
    transition: color 220ms ease, opacity 220ms ease;
  }

  .legal-link:hover {
    color: rgba(255, 255, 255, 0.78);
  }

  .footer-bg {
    transform: scale(1);
  }

  .footer-shell {
    opacity: 1;
    transform: none;
  }

  @media (max-width: 768px) {
    .nav-btn,
    .contact-button {
      backdrop-filter: blur(12px) saturate(130%);
      -webkit-backdrop-filter: blur(12px) saturate(130%);
    }

    .footer {
      inset: auto 0 auto 0;
      top: 30svh;
      bottom: auto;
      height: 70svh;
      min-height: 70svh;
    }

    .footer-bg {
      --fond-voile: 0.48;
    }

    .footer-content {
      height: 70svh;
      min-height: 70svh;
      padding-bottom: max(clamp(2.1rem, 6.8vw, 2.7rem), env(safe-area-inset-bottom, 0px));
    }

    .hero-block {
      min-height: calc(70svh - clamp(5.5rem, 10vw, 7rem));
      align-items: end;
    }

    .hero-copy {
      max-width: 100%;
      gap: clamp(1.8rem, 5vw, 2.5rem);
    }

    .hero-copy h2 {
      max-width: 9ch;
      font-size: clamp(1.9rem, 9.5vw, 3.2rem);
    }

    /* Le bouton garde au moins la largeur de son libellé : sur un écran
       étroit (≈ 340 px et moins), ce sont les deux carrés qui passent à la
       ligne, jamais « Nous contacter » qui se coupe (vu à 320 px : « Nous
       cor »). */
    .footer-actions {
      width: min(100%, 420px);
      margin-top: 0;
      flex-wrap: wrap;
    }

    .contact-button {
      flex: 1 0 auto;
      min-width: max-content;
      width: auto;
      min-height: 64px;
      padding: 0 1.25rem;
      margin-left: 0;
    }

    .social {
      width: 64px;
      min-height: 64px;
    }

    .footer-bar {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: nowrap;
    }

    .legal {
      font-size: 0.72rem;
      max-width: none;
      white-space: nowrap;
    }

    .legal-right {
      text-align: right;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .footer-bg,
    .footer-overlay,
    .footer-shell,
    .contact-button,
    .nav-btn,
    .nav-btn-text,
    .nav-btn-flip::after {
      transition: none;
    }

    .footer-bg,
    .footer-overlay,
    .footer-shell {
      opacity: 1;
      transform: none;
    }

    .nav-btn:hover .nav-btn-text {
      transform: translateY(0%);
    }

    .nav-btn:hover .nav-btn-flip::after,
    .nav-btn::before,
    .nav-btn::after {
      opacity: 0;
      transform: translateY(100%);
    }
  }
</style>
