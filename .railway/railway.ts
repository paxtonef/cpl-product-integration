// Infrastructure as Code Railway du service cpl-produit (décision de travail K11 du propriétaire,
// 2026-10-28 : TypeScript, périmètre limité). PRÉPARÉ, JAMAIS ÉVALUÉ PAR RAILWAY : aucun `railway config
// plan` ni `apply` n'a été exécuté. Tout `apply` exige un `plan` relu, la revue et une autorisation
// distincte du propriétaire (docs/GUIDE_RAILWAY.md §11.9, docs/RECEPTION_RAILWAY.md R1.0). Aucun `apply`
// automatique, aucune CI.
//
// Partial nommé : le fichier ne possède que ce qu'il déclare (service.cpl-produit,
// volume.cpl-produit-data) ; le service PostgreSQL, non déclaré, n'est ni possédé ni supprimé par ce
// partial. Retirer ici le service ou le volume les SUPPRIME au prochain `apply` (volume : données et
// sauvegardes natives comprises).
//
// Aucun secret : les valeurs secrètes et celles qui dépendent de Railway sont saisies dans l'interface
// (scellées pour les secrets) et seulement déclarées `preserve()` ici.
//
// Restent dans l'interface : source (image privée, identifiants du registre), délai du pré-déploiement,
// politique de redémarrage, adresse générée, taille et région du volume, toute commande de démarrage
// (aucune : le champ doit rester vide, garde K1).
import { defineRailway, preserve, project, service, volume } from "railway/iac";

export const partial = "cpl-produit";

export default defineRailway((ctx) => {
  const donnees = volume("cpl-produit-data");

  const cplProduit = service("cpl-produit", {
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
    },
  });

  // Nom du projet : `project()` l'exige (type `string`) ; sous la CLI, `ctx.projectName` donne le projet lié
  // (référence). Le repli, utilisé seulement hors CLI, est la cible cadrée D3 (projet neuf `cpl-produit-test`,
  // décision du propriétaire du 2026-10-28) au lieu de `cpl-produit` : un nom différent du projet lié ne doit
  // pas faire proposer de renommage par un `plan` (effet d'un nom différent non documenté : NON VÉRIFIÉ).
  return project(ctx.projectName ?? "cpl-produit-test", {
    resources: [cplProduit, donnees],
  });
});
