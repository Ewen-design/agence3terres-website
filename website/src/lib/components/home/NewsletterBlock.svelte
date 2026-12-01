<script>
  import { reveal } from "$lib/actions/reveal.js";
  import NewsletterForm from "$lib/components/shared/NewsletterForm.svelte";

  // ───────────────────────────────────────────────────────────────────────────
  //  NewsletterBlock — l'inscription à la newsletter, en bas de la home
  //
  //  C'était le bloc « Dites-nous tout. On s'occupe du reste. » (ContactBlock),
  //  devenu newsletter le 2026-11-30. Même cadre, même photo, même voile, même
  //  phrase au gabarit d'accroche ; seul le bouton a laissé place au champ
  //  d'inscription — `NewsletterForm`, partagé avec la page contact depuis le
  //  même jour (toute la logique Brevo y est).
  // ───────────────────────────────────────────────────────────────────────────

  // La photo du volet « Une ambition » de la page à propos.
  export let image = "/images/pexels-jack-atkinson-1289771108-24356055.webp";
  export let alt = "Silhouette au sommet, au-dessus des nuages, à l'aube";
  // « tout 3 Terres » : l'agence aujourd'hui, le groupe et ses agences demain.
  export let lead = "Gardons le fil. <span class='dim'>Actualités, projets, nouveautés&nbsp;: tout 3&nbsp;Terres dans votre boîte mail.</span>";
</script>

<section class="cblock" aria-label="Inscription à la newsletter">
  <div class="cblock__frame">
    <img class="cblock__img" src={image} {alt} loading="lazy" decoding="async" draggable="false" />
    <div class="cblock__veil" aria-hidden="true"></div>

    <div class="cblock__body">
      <p class="cblock__lead" use:reveal>{@html lead}</p>

      <!-- Pas de `use:reveal` sur le formulaire : il pose un `filter` sur son
           élément, ce qui couperait le flou du verre du champ et du bouton. -->
      <NewsletterForm />
    </div>
  </div>
</section>

<style>
  .cblock {
    box-sizing: border-box;
    width: 100%;
    background: var(--bg-deep, #000);
    padding: clamp(3rem, 7svh, 6rem) var(--site-inset) clamp(4rem, 9svh, 8rem);
    overflow-x: clip;
  }

  .cblock__frame {
    position: relative;
    /* `svh` et jamais `vh` : sur iOS, `vh` se mesure sur l'écran SANS la barre
       d'outils, et le cadre serait plus haut que prévu tant qu'elle est là. */
    height: 80svh;
    border-radius: 22px;
    overflow: hidden;
    background: var(--bg-raised, #080808);
    isolation: isolate;
  }

  .cblock__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    display: block;
    z-index: 0;
  }

  /* Voile : la phrase se pose au milieu de l'image, il lui faut un socle. Des
     paliers rapprochés, pour qu'aucune arête ne se voie. */
  .cblock__veil {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background:
      radial-gradient(75% 70% at 50% 50%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.62) 0%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.52) 26%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.38) 48%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.22) 68%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.1) 84%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.04) 100%),
      linear-gradient(to top,
        rgba(var(--shade-rgb, 0, 0, 0), 0.34) 0%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.18) 18%,
        rgba(var(--shade-rgb, 0, 0, 0), 0.06) 36%,
        rgba(var(--shade-rgb, 0, 0, 0), 0) 54%);
  }

  .cblock__body {
    position: relative;
    z-index: 2;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(1.6rem, 3vw, 2.6rem);
    padding: clamp(1.4rem, 3vw, 3rem);
  }

  /* Même gabarit que les autres phrases d'accroche du site. */
  .cblock__lead {
    margin: 0;
    width: 45rem;
    max-width: 100%;
    font-family: var(--site-font);
    font-weight: 500;
    font-size: clamp(1.375rem, 2.9vw, 2.25rem);
    line-height: 1.2;
    letter-spacing: -0.01em;
    text-align: center;
    color: #f4efe6;
    text-wrap: balance;
  }

  .cblock__lead :global(.dim) {
    color: rgba(var(--ink-muted-rgb, 245, 241, 232), 0.5);
  }

  @media (max-width: 900px) {
    .cblock {
      padding: clamp(2.4rem, 6svh, 4rem) 1rem clamp(3rem, 8svh, 6rem);
    }

    .cblock__frame {
      border-radius: 18px;
    }

    .cblock__lead {
      width: 100%;
    }
  }
</style>
