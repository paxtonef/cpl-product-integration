// Infrastructure as Code Railway du service cpl-produit (décision de travail K11 du propriétaire,
// 2026-10-28 : TypeScript, périmètre limité). État F2 (état durable, décision B du 2026-10-30), pour
// `cpl-produit-test` / `staging` (mandat du propriétaire du 2026-12-15 ; F1 appliqué ce jour, F2 appliqué après
// les identifiants du registre, docs/GUIDE_RAILWAY.md §11.10). Tout `apply` exige un `plan` relu
// (docs/GUIDE_RAILWAY.md §11.9, docs/RECEPTION_RAILWAY.md R1.0). Aucun `apply` automatique, aucune CI.
//
// Partial nommé : le fichier ne possède que ce qu'il déclare (service.cpl-produit,
// volume.cpl-produit-data) ; le service PostgreSQL, non déclaré, n'est ni possédé ni supprimé par ce
// partial. Retirer ici le service ou le volume les SUPPRIME au prochain `apply` (volume : données et
// sauvegardes natives comprises).
//
// Aucun secret : les valeurs secrètes et celles qui dépendent de Railway sont saisies dans l'interface
// (scellées pour les secrets) et seulement déclarées `preserve()` ici.
//
// Hors fichier : identifiants du registre (jamais ici), valeurs des variables `preserve()`, région du service
// (`europe-west4-drams3a`, posée hors fichier), adresse générée (aucune). Politique de redémarrage et délai du
// pré-déploiement : ne rien saisir. Commande de démarrage : aucune, le champ reste vide (garde K1).
import { defineRailway, image, preserve, project, service, volume } from "railway/iac";

export const partial = "cpl-produit";

// Image privée GHCR, étiquetée par le commit PI construit (R0.2). Aucun identifiant de registre ici.
// Composition de test de `staging` (VIR 59ca8be, RegCheck autorisé pour cpl-produit-test / staging uniquement,
// décision du propriétaire du 2026-12-15, 11:50 ; docs/GUIDE_RAILWAY.md §11.11). Précédente : 69a5127….
const IMAGE_CPL_PRODUIT = "ghcr.io/paxtonef/cpl-produit:484fbf85d6d3789cefd65f2ee588a54932b83d89";

export default defineRailway((ctx) => {
  // Valeurs relevées sur Railway après le premier `apply` (cas 2 du `plan` n° 2), jamais estimées.
  // `region` ne se change plus (destructif) ; `sizeMB` ne se réduit pas.
  const donnees = volume("cpl-produit-data", { region: "europe-west4-drams3a", sizeMB: 5000 });

  const cplProduit = service("cpl-produit", {
    source: image(IMAGE_CPL_PRODUIT),
    replicas: 1,
    volumeMounts: {
      "/data": donnees,
    },
    // Forme d'appel par Railway non vérifiée (K12) : contrôle R1.5 de la réception.
    preDeploy: "/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer",
    healthcheck: "/health",
    env: {
      VIR_PROVIDER_MODE: "real",
      RAILWAY_DEPLOYMENT_DRAINING_SECONDS: "15",
      DATABASE_URL: preserve(),
      PI_PUBLIC_ORIGIN: preserve(),
      VIR_SERVICE_TOKEN: preserve(),
      VIR_DATA_ENCRYPTION_KEY: preserve(),
      PGDR_IDENTITY_HANDOFF_TOKEN: preserve(),
      PI_LOGIN_THROTTLE_SECRET: preserve(),
      // Exploitation : sans effet tant qu'elles n'existent pas ; évitent une suppression proposée.
      PI_CONSERVATION_IDENTIFIANTS_JOURS: preserve(),
      PI_CONSERVATION_DOSSIERS_JOURS: preserve(),
      PI_CONSERVATION_MEDIAS_JOURS: preserve(),
      PI_CONSERVATION_JOURNAUX_JOURS: preserve(),
      PI_CONSERVATION_SAUVEGARDES_JOURS: preserve(),
      SAUVEGARDE_EXTERNE_SCRIPT: preserve(),
      PGDR_V1_MANIFEST: preserve(),
      CPL_MAINTENANCE: preserve(),
      // Fournisseur réel RegCheck, `staging` uniquement (§11.11) : valeurs hors fichier (identifiant d'API secret,
      // Trousseau). `VIR_REGCHECK_TIMEOUT_MS` non déclarée, non créée. Aucune variable `VIR_VINCARIO_*`.
      VIR_REGCHECK_ENABLED: preserve(),
      VIR_REGCHECK_USERNAME: preserve(),
      VIR_REGCHECK_ENDPOINT: preserve(),
    },
  });

  // Nom du projet : `project()` l'exige (type `string`). Repli : cible cadrée D3 ; sous la CLI 5.82.0, le
  // `plan` affiche « Project cpl-produit-test » et aucun renommage (constaté le 2026-12-15).
  return project(ctx.projectName ?? "cpl-produit-test", {
    resources: [cplProduit, donnees],
  });
});
