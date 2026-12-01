/**
 * Les e-mails de la newsletter, fabriqués par L'ATELIER D'E-MAILS de Libreria
 * (client « 3 Terres ») : mêmes blocs, même moteur de rendu que les templates
 * de l'agence — couverture au prisme, très grand titre deux tons, galet blanc,
 * cartes à icônes, pied « Née pour créer. ».
 *
 *   node brevo/generer.mjs      → réécrit les deux fichiers HTML à côté
 *
 * Libreria doit être à côté du site : ../../Librairie depuis ce dossier.
 * Les textes se changent ICI, puis on relance.
 *
 * - confirmation-inscription.html : l'e-mail envoyé à l'inscription (Brevo,
 *   « e-mail de confirmation » simple, SANS double confirmation) : il annonce
 *   que c'est fait, rien à cliquer pour valider ; désinscription en bas.
 * - bienvenue.html : la même charte avec les derniers projets (facultatif).
 * Aucune personnalisation (prénom…) : Brevo ne connaît que l'adresse.
 *
 * Retouches du 2026-11-30 (Ewen), faites APRÈS le rendu, sans toucher au
 * moteur de Libreria (son rendu est figé par `figer-email.mjs`) :
 * - tout centré (titre, texte, bouton, étiquette, cartes, mention) ;
 * - de l'air sous une étiquette seule : le moteur ne met d'espace sous la
 *   pastille que si un titre la suit (le template « lettre » est aussi collé) ;
 * - la couverture ENTIÈRE et calée à droite : à la hauteur exacte de la photo
 *   (plus de recadrage au cran le plus proche), `background-position: right`
 *   — si une messagerie la recadre quand même, elle rogne le noir à gauche,
 *   jamais la main.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ici = dirname(fileURLToPath(import.meta.url));
const LIB = resolve(ici, '../../Librairie/src/lib');
const E = await import(`${LIB}/email.js`);
const I = await import(`${LIB}/emailClients/index.js`);
const T = await import(`${LIB}/emailClients/troisTerres.js`);

const SITE = T.IDENTITE_3T.site;
const TIKTOK = 'https://www.tiktok.com/@agence.3.terres';
const ic = (nom, teinte) => T.ICONES_3T.adresse(nom, teinte);
const GALET = { couleurBouton: '#FFFFFF', encreBouton: '#050709', rayonBouton: 'galet' };
const LARGEUR = 600;

// La typographie française : espace insécable avant « : ; ? ! » et dans
// « 3 Terres » — sans elle, un « : » pouvait ouvrir une ligne.
const fr = (s) => (typeof s === 'string' ? s.replace(/ ([:;?!])/g, ' $1').replace(/3 Terres/g, '3 Terres') : s);
const CHAMPS = ['surtitre', 'titre', 'titre2', 'texte', 'note', 'libelle', 'alt'];
const typo = (o) => {
  const n = { ...o };
  for (const k of CHAMPS) if (k in n) n[k] = fr(n[k]);
  if (Array.isArray(n.elements)) n.elements = n.elements.map(typo);
  return n;
};

/** Un document 3 Terres vierge (habillage Nuit), prêt à recevoir ses blocs. */
function document(objet, preheader) {
  const base = I.changerClient(E.nouveauCourriel(), 'troisTerres');
  const d = I.ouvrirModeleClient('annonce', base);
  return { ...d, objet: fr(objet), preheader: fr(preheader), blocs: [] };
}
const fabrique = (d) => (type, extra = {}) => E.validerBlocEmail(typo({ ...I.nouveauBloc(type, d), ...extra }));

// Les mêmes briques que `blocsTemplate3T` (troisTerres.js), CENTRÉES.
const couverture = (B, url, alt) => B('studioentete', { url, src: '', alt, texte: '', valeur: '40', hauteur: T.hauteurCouverture(url), fond: '#050709', contour: false });
const grand = (B, a, b, texte, libelle, lien) => B('manifeste', { surtitre: '', titre: a, titre2: b, texte, libelle, lien, taille: 'grand', align: 'center', ...GALET });
const enonce = (B, a, b) => B('manifeste', { surtitre: '', titre: a, titre2: b, texte: '', libelle: '', taille: 'moyen', align: 'center' });
const cartes = (B, liste, entete = {}) => B('cartesicones', {
  surtitre: '', titre: '', titre2: '', align: 'center', ...entete,
  elements: liste.map(([titre, texte, icone = '', extra = {}]) => ({ titre, texte, icone, note: '', libelle: '', lien: '', url: '', src: '', ...extra }))
});
const mention = (B, texte) => B('mention', { texte, align: 'center' });
// Le pied garde la désinscription du bloc ({{unsubscribe}}, « Se désabonner »).
const pied = (B, extra = {}) => B('piedstudio', {
  src: '', url: T.IMAGES_3T.prisme, titre2: 'Née pour créer.',
  texte: `${T.IDENTITE_3T.nom} · ${T.IDENTITE_3T.email}`,
  note: '', align: 'center',
  elements: [{ titre: 'agence3terres.fr', lien: SITE }, { titre: 'Instagram', lien: T.IDENTITE_3T.instagram }, { titre: 'TikTok', lien: TIKTOK }],
  ...extra
});

/* ── Les retouches du rendu ─────────────────────────────────────────────── */

/** Un espace vertical, comme ceux du moteur (une rangée de tableau : Outlook ne connaît pas `margin`). */
const espace = (h) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="${h}" style="height:${h}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;

/** De l'air sous une étiquette (pastille) suivie directement de ses cartes. */
const airSousEtiquette = (html) =>
  html.replace(/(<table role="presentation"[^>]*border-collapse:separate;"><tr><td style="[^"]*border-radius:999px;padding:6px 14px;[^"]*">[^<]*<\/td><\/tr><\/table>)(?=<table)/g, `$1${espace(26)}`);

/** La couverture à la hauteur EXACTE de sa photo, calée à droite. */
function couvertureEntiere(html, [w, h]) {
  const hauteur = Math.round((LARGEUR * h) / w);
  const ratio = ((h / w) * 100).toFixed(2);
  const out = html.replace(/<td class="couverture"[\s\S]*?<\/v:rect><!\[endif\]-->/, (rangee) =>
    rangee
      .replace(/height="\d+"/g, `height="${hauteur}"`)
      .replace(/height:\d+px/g, `height:${hauteur}px`)
      .replace('background-position:center', 'background-position:right center')
  );
  // Téléphone : le moteur baisse toute couverture à 230 px (et la recadre) ;
  // on suit plutôt la largeur de l'écran, aux proportions de la photo. Placé
  // en fin de <head>, après sa règle, pour passer devant. Une messagerie qui
  // ignore `vw` garde les 230 px, recadrés à droite.
  // Et le badge du prisme, plus petit et plus près du coin : sur une photo
  // de 375 px, celui du bureau (60 px, à 20 px du bord) mordait sur le
  // téléphone de la couverture.
  return out.replace('</head>', `<style>
  @media only screen and (max-width:${LARGEUR}px){
    .couverture{height:${ratio}vw!important;}
    table.couverture > tbody > tr > td, table.couverture > tr > td{padding:12px!important;}
    table.couverture img{width:28px!important;}
    table.couverture table td{padding:8px!important;}
  }
</style>
</head>`);
}

/* ── 1. L'inscription confirmée ─────────────────────────────────────────── */
function confirmation() {
  const d = document('Votre inscription est confirmée', 'Actualités, projets, nouveautés : tout 3 Terres, directement dans votre boîte mail.');
  const B = fabrique(d);
  d.blocs = [
    // La photo du bloc newsletter du site : la personne retrouve ce qu'elle vient de voir.
    couverture(B, T.IMAGES_3T.neePourCreerNuit, 'Née pour créer'),
    grand(B, 'Gardons le fil.', 'Votre inscription est confirmée.',
      'Merci de nous suivre. Les actualités, les projets et les nouveautés de 3 Terres arriveront directement dans votre boîte mail.',
      'Découvrir nos réalisations', `${SITE}/travail`),
    cartes(B, [
      ['Actualités.', 'La vie du studio, ce qui change, ce qui arrive.', ic('etincelle', 'aurore')],
      ['Projets.', 'Nos nouvelles réalisations, en images.', ic('palette', 'indigo')],
      ['Nouveautés.', 'Nos nouveaux services, avant tout le monde.', ic('eclair', 'ciel')]
    ], { surtitre: 'Ce que vous recevrez' }),
    mention(B, 'Vous n’êtes pas à l’origine de cette inscription ? Désinscrivez-vous en un clic, tout en bas de cet e-mail.'),
    pied(B)
  ];
  return { d, photo: [1200, 587] };
}

/* ── 2. La bienvenue (facultative) ──────────────────────────────────────── */
function bienvenue() {
  const d = document('Bienvenue dans le fil', 'Votre inscription est confirmée. Voici nos dernières réalisations.');
  const B = fabrique(d);
  const P = (n) => `${SITE}/projet${n}`;
  const voir = (lien) => ({ libelle: 'Voir le projet', lien });
  d.blocs = [
    couverture(B, T.IMAGES_3T.agenceApercu, 'Agence 3 Terres'),
    grand(B, 'Bienvenue dans le fil.', 'Votre inscription est confirmée.',
      'Merci de nous suivre. Nos actualités, nos projets et nos nouveautés, seulement quand nous avons quelque chose à montrer.',
      'Découvrir nos réalisations', `${SITE}/travail`),
    cartes(B, [
      ['Moovy.', 'Le film idéal, en quelques clics.', ic('etincelle', 'aurore'), { url: T.CARTES_3T.moovyOrdi, note: 'Plateforme web', ...voir(P(3)) }],
      ['Lybra.', 'Une identité qui se reconnaît partout.', ic('palette', 'indigo'), voir(P(8))],
      ['Harmonia.', 'Un site qui respire, comme la marque.', ic('ordinateur', 'ciel'), voir(P(9))],
      ['Ludosphères.', 'Un magazine, une marque, un univers.', ic('plume', 'creme'), { url: T.CARTES_3T.ludoMain, note: 'Identité et application', ...voir(P(4)) }]
    ], { surtitre: 'Nos dernières réalisations' }),
    enonce(B, 'Nous sommes 3 Terres,', 'l’agence dans l’ombre des projets qui durent.'),
    pied(B)
  ];
  return { d, photo: [1200, 692] };
}

for (const [fichier, { d, photo }] of [['confirmation-inscription.html', confirmation()], ['bienvenue.html', bienvenue()]]) {
  const html = couvertureEntiere(airSousEtiquette(I.genererHtml(d)), photo);
  // Le contrôleur de l'atelier ne reconnaît comme pied que `pied`/`piedclub`,
  // pas le `piedstudio` des templates 3 Terres (le template officiel « lettre »
  // reçoit la même alerte) : on l'écarte et on vérifie nous-mêmes le lien.
  const problemes = E.controlerCourriel(d).filter((x) => x.gravite !== 'info' && !/Aucun pied de page/.test(x.quoi));
  writeFileSync(resolve(ici, fichier), html);
  console.log(`${fichier} : ${(html.length / 1024).toFixed(1)} Ko, désinscription ${html.includes('{{unsubscribe}}') ? 'oui' : 'NON'}${problemes.length ? ` — à vérifier : ${problemes.map((p) => p.quoi).join(' ; ')}` : ''}`);
}
