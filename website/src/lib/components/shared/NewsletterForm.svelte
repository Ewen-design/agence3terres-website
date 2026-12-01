<script>
  import { tick } from "svelte";

  // ───────────────────────────────────────────────────────────────────────────
  //  NewsletterForm — le champ d'inscription à la newsletter, partagé
  //
  //  Sorti de NewsletterBlock (home) le 2026-11-30 pour servir aussi la page
  //  contact. Deux gabarits :
  //  - `taille="normal"` (home) : 40 px, le bouton du header, centré ;
  //  - `taille="grand"` (contact) : la hauteur et le corps du bouton e-mail de
  //    la page contact (60–78 px), aligné à gauche, le grand halo du footer.
  //
  //  Brevo : on ne charge RIEN de chez eux (ni leur script, ni leur feuille de
  //  style, ni leur police) — le site reste sans ressource tierce, voir les
  //  mentions légales. On reprend seulement de leur code d'intégration :
  //  - l'adresse d'envoi du formulaire (BREVO_ACTION) ;
  //  - les noms des champs : EMAIL, `email_address_check` (piège à robots, doit
  //    rester VIDE) et `locale`.
  //  L'envoi se fait comme leur propre script : POST du formulaire tel quel vers
  //  l'adresse + `?isAjax=1`, réponse JSON `{ success, message, errors }`.
  //  Constaté le 2026-11-30 : leur serveur répond `success: true` même à une
  //  adresse mal formée, c'est donc à nous de la vérifier avant l'envoi.
  //  ⚠️ La CSP de `docker/Caddyfile` doit autoriser `https://*.sibforms.com`
  //  dans `connect-src`, sinon l'envoi est bloqué en ligne (et pas en local).
  //  Sans JavaScript, le formulaire part quand même, vers la page de Brevo.
  //
  //  Pas de `use:reveal` sur ce composant ni sur un de ses parents : il pose un
  //  `filter`, ce qui couperait le flou du verre du champ et du bouton.
  // ───────────────────────────────────────────────────────────────────────────

  const BREVO_ACTION =
    "https://879d43f5.sibforms.com/serve/MUIFAJkajBgm_4pwmRxLDdPtrI3akQbvTKsmcVEDgVJFJUoazeIsdVIltJkPeqlop3S2JaA9j5gEqdCd7gkQFeJSfuLIpVCiv1klTcIYSLU7nwt0GjeaZ4PN8EY2o37BiwU5JFjitcTIy1aLg8g2I0kl_ccSFOFktqiM9U1jkBnhYz_nB7NTBiXSqF5Y9hkSG5ayRdxSvofo6AMitg==";

  // Double confirmation activée dans Brevo (l'inscrit reçoit un e-mail pour
  // valider) ? Passer à `true` : le message de fin lui dit d'aller le cliquer.
  // (2026-11-30 : confirmation SIMPLE choisie, l'e-mail annonce l'inscription.)
  const CONFIRMATION_PAR_EMAIL = false;

  /** @type {"normal" | "grand"} */
  export let taille = "normal";
  /** @type {"center" | "left"} */
  export let align = "center";
  export let cta = "S'inscrire";
  export let placeholder = "Votre adresse e-mail";
  export let note = "Uniquement pour la newsletter. Désinscription en un clic.";
  // Préfixe des identifiants (champ, note) : unique par formulaire de la page.
  export let id = "nl";

  const MESSAGES = {
    vide: "Indiquez votre adresse e-mail.",
    invalide: "Cette adresse ne semble pas valide.",
    envoi: "Envoi en cours…",
    // Pas de réponse : coupure, délai dépassé, réseau absent.
    reseau: "Connexion impossible. Vérifiez votre réseau et réessayez.",
    // Brevo a répondu, mais non (adresse refusée, liste bloquée…).
    refus: "Cette adresse n'a pas pu être inscrite. Réessayez plus tard ou écrivez-nous à contact@agence3terres.fr.",
    ok: CONFIRMATION_PAR_EMAIL
      ? "Presque fini : confirmez votre inscription dans l'e-mail que nous venons de vous envoyer."
      : "Merci, c'est noté. À bientôt dans votre boîte mail."
  };

  // Brevo ne vérifie rien lui-même (voir plus haut) : on ne laisse partir
  // qu'une adresse plausible. Partie locale en caractères permis par le HTML
  // (`type="email"`), sans point au bord ni deux points de suite ; domaine en
  // étiquettes ASCII et extension d'au moins deux lettres. Pas de lookbehind :
  // il ferait planter tout le script sur les Safari d'avant 16.4.
  const FORME = /^([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64})@((?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63})$/;
  // Un domaine accentué (jean@orangé.fr) est une vraie adresse : sa forme
  // technique est `xn--…`. Chromium la convertit tout seul dans un champ
  // `type="email"`, Safari et Firefox non — on convertit nous-mêmes pour que
  // les trois se comportent pareil. Seulement si le domaine ne contient rien
  // qu'une adresse web interpréterait (`:` port, `/` chemin…), sinon `URL` les
  // avalerait sans rien dire.
  function normaliser(adresse) {
    const at = adresse.lastIndexOf("@");
    if (at < 1) return adresse;
    const domaine = adresse.slice(at + 1);
    if (/^[\x00-\x7f]*$/.test(domaine) || /[\s:/?#\\@[\]%]/.test(domaine)) return adresse;
    try {
      return adresse.slice(0, at + 1) + new URL(`http://${domaine}`).hostname;
    } catch {
      return adresse;
    }
  }

  function adresseValide(adresse) {
    if (adresse.length > 254) return false;
    const m = FORME.exec(adresse);
    if (!m) return false;
    const local = m[1];
    return !local.startsWith(".") && !local.endsWith(".") && !local.includes("..");
  }

  /** @type {"repos" | "envoi" | "ok" | "erreur"} */
  let etat = "repos";
  let erreur = "";
  let email = "";
  let champ;
  let merci;
  // Gabarit grand (page contact, contenu calé en BAS) : tout changement de
  // hauteur du formulaire fait bouger le titre au-dessus. On retient donc ses
  // hauteurs AU REPOS — formulaire et note — tant qu'il est au repos, et les
  // autres états les gardent : « Envoi en cours… » ou une erreur courte (une
  // ligne au lieu de deux sur téléphone) faisaient descendre le titre de
  // 18 px, et la phrase de remerciement aussi.
  let hForm = 0;
  let hNote = 0;
  let formRepos = 0;
  let noteRepos = 0;
  $: if (etat === "repos" && hForm) formRepos = hForm;
  $: if (etat === "repos" && hNote) noteRepos = hNote;
  // Pour la phrase de remerciement, la hauteur EXACTE (au dixième de pixel)
  // prise à l'envoi : `clientHeight` arrondit, et 0,4 px se voyait au titre.
  let formEnvoi = 0;

  $: champFautif = etat === "erreur" && (erreur === MESSAGES.vide || erreur === MESSAGES.invalide);

  // Le halo du contour du bouton suit le curseur (comme dans le header).
  function handleButtonMove(e) {
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    btn.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  function refuser(message) {
    etat = "erreur";
    erreur = message;
    champ?.focus();
  }

  async function envoyer(event) {
    if (etat === "envoi") return;
    const form = event.currentTarget;
    const adresse = normaliser(email.trim());

    if (!adresse) return refuser(MESSAGES.vide);
    if (!adresseValide(adresse)) return refuser(MESSAGES.invalide);

    formEnvoi = form.getBoundingClientRect().height;
    etat = "envoi";
    erreur = "";
    const donnees = new FormData(form);
    donnees.set("EMAIL", adresse);

    const delai = new AbortController();
    const minuteur = setTimeout(() => delai.abort(), 15000);
    let reponse;
    try {
      reponse = await fetch(`${BREVO_ACTION}?isAjax=1`, {
        method: "POST",
        body: donnees,
        credentials: "omit",
        signal: delai.signal
      });
    } catch {
      clearTimeout(minuteur);
      etat = "erreur";
      erreur = MESSAGES.reseau;
      return;
    }
    clearTimeout(minuteur);

    const json = await reponse.json().catch(() => null);
    if (!reponse.ok || !json?.success) {
      etat = "erreur";
      erreur = MESSAGES.refus;
      return;
    }

    etat = "ok";
    email = "";
    // Le champ qui avait le focus vient de disparaître : on le pose sur la
    // phrase de remerciement, sinon il retombe en haut de la page.
    await tick();
    merci?.focus({ preventScroll: true });
  }

  // Une erreur s'efface dès qu'on retouche l'adresse.
  function corriger() {
    if (etat === "erreur") {
      etat = "repos";
      erreur = "";
    }
  }
</script>

{#if etat === "ok"}
  <p
    class="nl__done"
    class:nl--grand={taille === "grand"}
    class:nl--gauche={align === "left"}
    style={taille === "grand" && (formEnvoi || formRepos) ? `min-height:${formEnvoi || formRepos}px` : undefined}
    tabindex="-1"
    bind:this={merci}
  >{MESSAGES.ok}</p>
{:else}
  <form
    class="nl"
    class:nl--grand={taille === "grand"}
    class:nl--gauche={align === "left"}
    method="POST"
    action={BREVO_ACTION}
    novalidate
    bind:clientHeight={hForm}
    on:submit|preventDefault={envoyer}
  >
    <div class="nl__row">
      <label class="nl__sr" for="{id}-email">Adresse e-mail</label>
      <input
        bind:this={champ}
        bind:value={email}
        on:input={corriger}
        id="{id}-email"
        class="nl__field"
        type="email"
        name="EMAIL"
        autocomplete="email"
        inputmode="email"
        enterkeyhint="send"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        maxlength="254"
        {placeholder}
        required
        aria-invalid={champFautif}
        aria-describedby="{id}-note"
        readonly={etat === "envoi"}
      />
      <button
        class="nl__cta nav-btn"
        type="submit"
        data-cursor="button"
        aria-busy={etat === "envoi"}
        on:mousemove={handleButtonMove}
      >
        <span class="nav-btn-flip" data-text={cta}>
          <span class="nav-btn-text">{cta}</span>
        </span>
      </button>
    </div>

    <!-- Champs attendus par Brevo : le piège à robots, qui doit rester
         vide (un humain ne le voit pas), et la langue des réponses. -->
    <input class="nl__trap" type="text" name="email_address_check" value="" tabindex="-1" autocomplete="off" aria-hidden="true" />
    <input type="hidden" name="locale" value="fr" />

    <p
      class="nl__note"
      class:is-error={etat === "erreur"}
      id="{id}-note"
      aria-live="polite"
      bind:clientHeight={hNote}
      style={taille === "grand" && etat !== "repos" && noteRepos ? `min-height:${noteRepos}px` : undefined}
    >
      {#if etat === "erreur"}
        {erreur}
      {:else if etat === "envoi"}
        {MESSAGES.envoi}
      {:else}
        {note} <a href="/mentions-legales">En savoir plus</a>
      {/if}
    </p>
  </form>
{/if}

<p class="nl__sr" aria-live="polite">{etat === "ok" ? MESSAGES.ok : ""}</p>

<style>
  /* ── Les deux gabarits ───────────────────────────────────────────────────
     normal (home) : le bouton du header. grand (contact) : le bouton e-mail de
     la page contact — mêmes hauteur, corps, marges et halo. */
  .nl,
  .nl__done {
    --nl-h: 40px;
    --nl-fs: 0.9rem;
    --nl-pad: 1rem;
    --nl-pad-btn: 1.5rem;
    --nl-gap: 0.5rem;
    --nl-glow-1: 68px;
    --nl-glow-2: 78px;
  }

  .nl--grand {
    --nl-h: clamp(60px, 6.8vw, 78px);
    --nl-fs: clamp(1.05rem, 1.5vw, 1.28rem);
    --nl-pad: clamp(1.1rem, 1.8vw, 1.6rem);
    --nl-pad-btn: clamp(1.4rem, 2.4vw, 2.2rem);
    --nl-gap: clamp(0.6rem, 1vw, 0.9rem);
    --nl-glow-1: 128px;
    --nl-glow-2: 156px;
  }

  /* ── Le formulaire : un champ et le bouton côte à côte, une ligne dessous ── */
  .nl {
    position: relative;
    width: min(100%, 26rem);
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.85rem;
  }

  .nl--grand {
    width: 100%;
  }

  .nl--gauche {
    align-items: flex-start;
  }

  .nl__row {
    width: 100%;
    display: flex;
    gap: var(--nl-gap);
  }

  /* Le champ : le même verre que le bouton, à la même hauteur et au même
     arrondi. Pas de contour au repos ; un liseré clair au focus. */
  .nl__field {
    flex: 1 1 auto;
    min-width: 0;
    height: var(--nl-h);
    margin: 0;
    padding: 0 var(--nl-pad);
    box-sizing: border-box;
    border: 0;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.11);
    backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    -webkit-backdrop-filter: blur(20px) saturate(160%) brightness(0.82);
    transform: translateZ(0);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    box-shadow: 0 6px 8px rgba(var(--shade-rgb, 0, 0, 0), 0.04);
    font-family: var(--site-font);
    font-weight: var(--site-weight);
    /* 16 px au moins sur téléphone : en dessous, Safari iOS zoome toute la
       page quand on touche le champ. Le corps du bouton seulement à la souris. */
    font-size: max(16px, var(--nl-fs));
    color: #fff;
    caret-color: #fff;
    -webkit-appearance: none;
    appearance: none;
    outline: none;
    transition:
      background 1.2s cubic-bezier(.22, .61, .36, 1),
      box-shadow 0.25s ease;
  }

  .nl__field::placeholder {
    color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.55);
    opacity: 1;
  }

  .nl__field:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  .nl__field:focus {
    background: rgba(255, 255, 255, 0.16);
    box-shadow:
      inset 0 0 0 1px rgba(255, 255, 255, 0.32),
      0 6px 8px rgba(var(--shade-rgb, 0, 0, 0), 0.04);
  }

  .nl__field[aria-invalid="true"] {
    box-shadow:
      inset 0 0 0 1px rgba(255, 155, 143, 0.7),
      0 6px 8px rgba(var(--shade-rgb, 0, 0, 0), 0.04);
  }

  /* Le remplissage automatique du navigateur peint un fond bleu ou jaune par
     défaut : on le repousse indéfiniment pour garder le verre. */
  .nl__field:-webkit-autofill,
  .nl__field:-webkit-autofill:hover,
  .nl__field:-webkit-autofill:focus {
    -webkit-text-fill-color: #fff;
    caret-color: #fff;
    transition: background-color 600000s 0s, color 600000s 0s;
  }

  @media (hover: hover) and (pointer: fine) {
    .nl__field {
      font-size: var(--nl-fs);
    }
  }

  .nl__note {
    margin: 0;
    font-family: var(--site-font);
    font-size: 0.8rem;
    line-height: 1.4;
    text-align: center;
    color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.6);
    text-wrap: balance;
  }

  .nl--gauche .nl__note {
    text-align: left;
  }

  .nl__note a {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.35);
    text-underline-offset: 0.2em;
    transition: color 220ms ease, text-decoration-color 220ms ease;
  }

  .nl__note a:hover {
    color: #f4efe6;
    text-decoration-color: currentColor;
  }

  .nl__note.is-error {
    color: #ff9b8f;
  }

  /* Après l'envoi, le champ et le bouton laissent place à une phrase. */
  .nl__done {
    margin: 0;
    width: 30rem;
    max-width: 100%;
    font-family: var(--site-font);
    font-size: 1rem;
    line-height: 1.45;
    text-align: center;
    color: #f4efe6;
    text-wrap: balance;
    animation: nlDone 0.6s cubic-bezier(.22, .61, .36, 1) backwards;
  }

  /* Contact : la phrase prend la place exacte du formulaire au repos (voir
     `formRepos`), pour que le titre au-dessus (contenu calé en bas) ne bouge
     pas. */
  .nl__done.nl--grand {
    display: flex;
    align-items: center;
    width: 100%;
    font-size: var(--nl-fs);
  }

  .nl__done.nl--gauche {
    text-align: left;
  }

  @keyframes nlDone {
    from {
      opacity: 0;
      translate: 0 8px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .nl__done {
      animation: none;
    }
  }

  .nl__done:focus {
    outline: none;
  }

  /* Le piège à robots de Brevo : dans le code du formulaire (un robot le
     remplit), jamais affiché. `display: none` et pas un simple déplacement hors
     écran : le remplissage automatique de Chrome ne touche pas un champ non
     affiché, alors qu'il pourrait y mettre l'adresse du visiteur (son nom
     contient « email ») — Brevo jetterait alors une vraie inscription. */
  .nl__trap {
    display: none;
  }

  .nl__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  /* ── Le bouton : celui du site, à l'identique ───────────────────────────── */
  .nl__cta {
    flex: none;
    height: var(--nl-h);
    margin: 0;
    padding: 0 var(--nl-pad-btn);
    font-size: var(--nl-fs);
    color: #fff;
    text-decoration: none;
  }

  .nl__cta[aria-busy="true"] {
    cursor: progress;
    opacity: 0.6;
  }

  .nav-btn {
    position: relative;
    font-family: var(--site-font);
    font-weight: var(--site-weight);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    cursor: pointer;
    border: 0;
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
      transform 1.2s cubic-bezier(.22, .61, .36, 1),
      background 1.2s cubic-bezier(.22, .61, .36, 1);
  }

  .nav-btn:hover {
    background: rgba(255, 255, 255, 0.18);
    transform: translateZ(0) translateY(-2px);
  }

  /* Contact : la levée et le voile du bouton e-mail voisin. */
  .nl--grand .nav-btn:hover {
    background: rgba(255, 255, 255, 0.17);
    transform: translateY(-3px);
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
    transition: transform 0.45s cubic-bezier(.22, .61, .36, 1);
  }

  .nav-btn-flip::after {
    content: attr(data-text);
    position: absolute;
    left: 0;
    top: 0;
    line-height: 1.2em;
    transform: translateY(100%);
    transition: transform 0.45s cubic-bezier(.22, .61, .36, 1);
    white-space: nowrap;
    color: inherit;
  }

  .nav-btn:hover .nav-btn-text {
    transform: translateY(-100%);
  }

  .nav-btn:hover .nav-btn-flip::after {
    transform: translateY(0%);
  }

  /* Halo de contour au survol : un liseré d'un pixel, allumé par un dégradé
     radial qui suit le curseur. Le masque `xor` ne garde que le contour, ce qui
     respecte l'arrondi. Rayons du header (normal) ou du footer (grand). */
  .nav-btn::before,
  .nav-btn::after {
    content: "";
    position: absolute;
    inset: -1px;
    border-radius: inherit;
    padding: 1px;
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.25s ease;
  }

  .nav-btn::before {
    background: radial-gradient(
      var(--nl-glow-1) circle at var(--mx, 50%) var(--my, 50%),
      var(--site-glow-strong) 0%,
      var(--site-glow-mid) 22%,
      var(--site-glow-soft) 45%,
      var(--site-glow-fade) 62%,
      transparent 78%
    );
  }

  .nav-btn::after {
    background: radial-gradient(
      var(--nl-glow-2) circle at var(--mx, 50%) var(--my, 50%),
      var(--site-glow-ambient) 0%,
      var(--site-glow-outer) 42%,
      transparent 72%
    );
    filter: blur(2px);
  }

  .nav-btn:hover::before,
  .nav-btn:hover::after {
    opacity: 1;
  }

  .nav-btn:focus-visible {
    outline: 2px solid var(--lead-blue, #5768ff);
    outline-offset: 3px;
  }

  /* Contact sur téléphone : le verre allégé de ses voisins (bouton e-mail,
     réseaux). */
  @media (max-width: 768px) {
    .nl--grand .nl__field,
    .nl--grand .nav-btn {
      backdrop-filter: blur(12px) saturate(130%);
      -webkit-backdrop-filter: blur(12px) saturate(130%);
    }
  }
</style>
