// Infrastructure as Code Railway de la PRODUCTION : projet `cpl-produit-prod`, environnement `production` (consigne du
// propriétaire du 2026-12-24, ouverture à des testeurs ; docs/GUIDE_RAILWAY.md §13). Fichier distinct de `railway.ts`
// (staging `cpl-produit-test`, inchangé), à désigner explicitement :
//   railway config plan --file .railway/production.ts --environment production --out <plan>
//   railway config apply --plan <plan> --yes          (plan relu ; arrêt sur toute ligne de suppression ou inattendue)
//
// Mêmes règles que `railway.ts` : partial nommé (ne possède que ce qu'il déclare ; en retirer le service ou le volume les
// SUPPRIME) ; aucun secret ici ; PostgreSQL hors fichier (D14).
// Hors fichier : identifiants du registre, valeurs `preserve()`, région du service (`europe-west4-drams3a`),
// adresse fournie par Railway. Commande de démarrage : aucune (garde K1).
import { defineRailway, image, preserve, project, service, volume } from "railway/iac";

export const partial = "cpl-produit";

// Composition V1 (VIR a4c0172 : aucun fournisseur réel autorisé), étiquetée par le commit PI construit
// (0d14106 : 32c0dd1 et la sauvegarde automatique quotidienne, deploy/railway/sauvegarde_planifiee.py).
const IMAGE_CPL_PRODUIT = "ghcr.io/paxtonef/cpl-produit:0d141064b460342d657e52048272311e952f3848";

export default defineRailway(() => {
  // `region` ne se change plus (destructif) ; `sizeMB` ne se réduit pas.
  const donnees = volume("cpl-produit-data", { region: "europe-west4-drams3a", sizeMB: 5000 });

  const cplProduit = service("cpl-produit", {
    source: image(IMAGE_CPL_PRODUIT),
    replicas: 1,
    volumeMounts: {
      "/data": donnees,
    },
    preDeploy: "/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer",
    // K12 : délai du pré-déploiement ; au-delà, le déploiement échoue au lieu de rester en cours.
    deploy: { preDeployTimeoutSeconds: 600 },
    healthcheck: "/health",
    env: {
      // Mode réel sans aucun fournisseur : aucune variable `VIR_REGCHECK_*` ni `VIR_VINCARIO_*`.
      VIR_PROVIDER_MODE: "real",
      VIR_RETENTION_DAYS: "30",
      RAILWAY_DEPLOYMENT_DRAINING_SECONDS: "15",
      // Conservation : décision du propriétaire du 2026-12-24 (22:53), pour la phase testeurs seulement.
      PI_CONSERVATION_IDENTIFIANTS_JOURS: "illimitee",
      PI_CONSERVATION_DOSSIERS_JOURS: "illimitee",
      PI_CONSERVATION_MEDIAS_JOURS: "illimitee",
      PI_CONSERVATION_JOURNAUX_JOURS: "illimitee",
      PI_CONSERVATION_SAUVEGARDES_JOURS: "illimitee",
      // Sauvegarde externe (deploy/railway/sauvegarde_externe.py).
      SAUVEGARDE_EXTERNE_SCRIPT: "/opt/cpl-produit/src/pi/deploy/railway/sauvegarde_externe.py",
      SAUVEGARDE_S3_SEAU: "cpl-prod-sauvegardes-d5c71774",
      SAUVEGARDE_S3_REGION: "fr-par",
      SAUVEGARDE_CERTIFICAT: preserve(), // certificat public
      // Sauvegarde automatique quotidienne à 03:00 UTC (demande du propriétaire du 2026-12-25, 12:26).
      SAUVEGARDE_PLANIFIEE: "quotidienne",
      SCW_ACCESS_KEY: preserve(),
      SCW_SECRET_KEY: preserve(),
      DATABASE_URL: preserve(),
      PI_PUBLIC_ORIGIN: preserve(),
      VIR_SERVICE_TOKEN: preserve(),
      VIR_DATA_ENCRYPTION_KEY: preserve(),
      PGDR_IDENTITY_HANDOFF_TOKEN: preserve(),
      PI_LOGIN_THROTTLE_SECRET: preserve(),
      PGDR_V1_MANIFEST: preserve(),
      CPL_MAINTENANCE: preserve(),
    },
  });

  return project("cpl-produit-prod", {
    resources: [cplProduit, donnees],
  });
});
