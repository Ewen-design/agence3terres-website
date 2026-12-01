// Retour d'appui des boutons « verre dépoli » (backdrop-filter: blur) du site.
//
// Pendant l'appui, le verre s'assombrit légèrement ; au relâcher, il revient en
// douceur. Rien d'autre : ni couleur, ni mouvement, le texte ne change pas.
// Remplace (2026-12-01) un voile blanc en `difference` qui balayait le bouton au
// clic et inversait le texte — jugé trop voyant.
//
// Le voile sombre est posé SOUS le contenu : z-index -1 dans le contexte
// d'empilement que le backdrop-filter crée sur le bouton. Il recouvre le flou et
// le fond, pas le texte ni les liserés (::before/::after, positionnés).
//
// Mêmes boutons que l'ancien effet, trouvés par un seul écouteur global : tout
// bouton ou lien dont le backdrop-filter floute, sauf le logo et ceux marqués
// `data-no-wipe` (les commandes du dock, de la vidéo du témoignage…).

// Opacité du voile au plus fort : le verre perd environ un cinquième de sa
// lumière. Assez pour sentir l'appui, pas assez pour qu'on le remarque.
const OMBRE = "rgba(0, 0, 0, 0.22)";
const ENTREE_MS = 140;
const SORTIE_MS = 480;
// Un clic très bref reste visible au moins ce temps-là avant de s'effacer.
const TENUE_MIN_MS = 160;
// Tactile : un doigt posé sur un bouton commence souvent un défilement, que le
// navigateur annonce par pointercancel dans les premières dizaines de ms. On
// attend un peu avant d'assombrir : rien ne clignote sous le doigt qui défile.
// Un tap plus court que ce délai s'assombrit quand même, au relâcher.
const DELAI_TACTILE_MS = 70;

const EXCLUDE = ".site-prism-mark, .mobile-logo, [data-no-wipe]";

export function installBlurButtonPress() {
  if (typeof window === "undefined") return () => {};

  /** pointerId → { btn, enfonce, t0, minuterie } */
  const appuis = new Map();

  function hasBlurBackdrop(el) {
    const cs = getComputedStyle(el);
    const bf = cs.backdropFilter || cs.webkitBackdropFilter || "";
    return bf.indexOf("blur") !== -1;
  }

  function voileDe(btn) {
    const existant = btn.__pressVeil;
    if (existant && existant.isConnected) return existant;

    // Le voile a besoin d'un parent positionné.
    if (getComputedStyle(btn).position === "static") {
      btn.style.position = "relative";
    }
    const v = document.createElement("span");
    v.setAttribute("aria-hidden", "true");
    const s = v.style;
    s.position = "absolute";
    s.inset = "0";
    s.borderRadius = "inherit";
    s.background = OMBRE;
    s.pointerEvents = "none";
    s.zIndex = "-1";
    s.opacity = "0";
    btn.appendChild(v);
    btn.__pressVeil = v;
    return v;
  }

  // Anime le voile de son opacité actuelle vers `cible` (une animation à la
  // fois : la nouvelle repart d'où l'ancienne en était).
  function animer(v, cible, duree, easing, fin) {
    const depart = getComputedStyle(v).opacity;
    v.__anim?.cancel();
    const anim = v.animate([{ opacity: depart }, { opacity: cible }], {
      duration: duree,
      easing,
      fill: "forwards"
    });
    v.__anim = anim;
    if (fin) anim.onfinish = () => v.__anim === anim && fin();
  }

  function enfoncer(appui) {
    if (appui.enfonce) return;
    appui.enfonce = true;
    appui.t0 = performance.now();
    animer(voileDe(appui.btn), 1, ENTREE_MS, "cubic-bezier(0.2, 0, 0, 1)");
  }

  function relacher(appui) {
    const reste = Math.max(0, TENUE_MIN_MS - (performance.now() - appui.t0));
    setTimeout(() => {
      const v = appui.btn.__pressVeil;
      if (!v) return;
      // Un nouvel appui a repris le bouton entre-temps : il gardera le voile.
      for (const autre of appuis.values()) if (autre.btn === appui.btn) return;
      animer(v, 0, SORTIE_MS, "cubic-bezier(0.4, 0, 0.2, 1)", () => {
        v.remove();
        if (appui.btn.__pressVeil === v) appui.btn.__pressVeil = null;
      });
    }, reste);
  }

  function onPointerDown(event) {
    // Appui principal uniquement (souris gauche / tactile / stylet).
    if (event.button != null && event.button !== 0) return;
    const cible = event.target;
    if (!(cible instanceof Element)) return;

    const btn = cible.closest('button, a, [role="button"]');
    if (!btn || btn.matches(EXCLUDE)) return;
    if (!hasBlurBackdrop(btn)) return;

    terminer(event.pointerId, false);
    const appui = { btn, enfonce: false, t0: 0, minuterie: 0 };
    appuis.set(event.pointerId, appui);
    if (event.pointerType === "touch") {
      appui.minuterie = setTimeout(() => enfoncer(appui), DELAI_TACTILE_MS);
    } else {
      enfoncer(appui);
    }
  }

  // relâché : l'appui a abouti (il s'assombrit au moins brièvement) ;
  // sinon il est annulé (défilement) et ne s'assombrit pas s'il n'a pas commencé.
  function terminer(pointerId, relache) {
    const appui = appuis.get(pointerId);
    if (!appui) return;
    appuis.delete(pointerId);
    clearTimeout(appui.minuterie);
    if (relache) enfoncer(appui);
    if (appui.enfonce) relacher(appui);
  }

  const onUp = (event) => terminer(event.pointerId, true);
  const onCancel = (event) => terminer(event.pointerId, false);
  // Les fins d'appui sans pointerup : Safari commence un glisser-déposer quand
  // on appuie sur un lien et qu'on bouge — plus aucun événement pointeur jusqu'au
  // lâcher, et le voile restait sombre (vu sous WebKit). Idem fenêtre quittée
  // pendant l'appui.
  const toutRelacher = () => {
    for (const id of [...appuis.keys()]) terminer(id, false);
  };
  const onVisibilite = () => document.hidden && toutRelacher();
  // Bouton relâché hors de la fenêtre sans que le pointerup nous parvienne
  // (Firefox piloté) : au premier mouvement sans bouton enfoncé, on relâche.
  const onMove = (event) => {
    if (appuis.size && event.pointerType === "mouse" && event.buttons === 0) {
      terminer(event.pointerId, false);
    }
  };

  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onCancel, { passive: true });
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("dragstart", toutRelacher, { capture: true, passive: true });
  window.addEventListener("blur", toutRelacher);
  document.addEventListener("visibilitychange", onVisibilite);

  return () => {
    window.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("dragstart", toutRelacher, { capture: true });
    window.removeEventListener("blur", toutRelacher);
    document.removeEventListener("visibilitychange", onVisibilite);
    toutRelacher();
  };
}
