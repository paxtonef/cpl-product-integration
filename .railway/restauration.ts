// Cible isolée et TEMPORAIRE de l'essai de restauration R7 : projet `cpl-produit-prod`, environnement `restauration`
// (consigne du propriétaire du 2026-12-24, §3 F.2). Appliqué par le seul script du propriétaire
// (~/consignes/railway_prod_restauration.sh), en deux plans épinglés : RESTAURATION_PHASE=amorcage (services et volumes, sans
// image), puis RESTAURATION_PHASE=service (images) une fois les secrets saisis. JAMAIS sur `production`.
// Aucune adresse publique, aucun proxy TCP. Ni contrôle de santé ni pré-déploiement : la cible démarre en maintenance, sans
// service à l'écoute ; les migrations viennent de la restauration. Aucun identifiant du stockage externe.
import { defineRailway, image, preserve, project, service, volume } from "railway/iac";

export const partial = "restauration";

const REGION = "europe-west4-drams3a";
const IMAGE_CPL_PRODUIT = "ghcr.io/paxtonef/cpl-produit:32c0dd1c0fbe90595c922e80d120a7becbd62eed";
const IMAGE_POSTGRES =
  "ghcr.io/railwayapp-templates/postgres-ssl@sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e";

export default defineRailway(() => {
  const phase = process.env.RESTAURATION_PHASE;
  if (phase !== "amorcage" && phase !== "service") {
    throw new Error("RESTAURATION_PHASE : « amorcage » ou « service » attendu");
  }
  const avecImage = phase === "service";

  const donneesPg = volume("restauration-pg-data", { region: REGION, sizeMB: 5000 });
  const donnees = volume("restauration-cpl-data", { region: REGION, sizeMB: 5000 });

  const postgres = service("PostgresRestauration", {
    ...(avecImage ? { source: image(IMAGE_POSTGRES) } : {}),
    regions: { [REGION]: 1 },
    volumeMounts: { "/var/lib/postgresql/data": donneesPg },
    env: {
      POSTGRES_USER: "cpl_produit",
      POSTGRES_DB: "cpl_produit",
      PGDATA: "/var/lib/postgresql/data/pgdata",
      POSTGRES_PASSWORD: preserve(),
    },
  });

  const cpl = service("cpl-restauration", {
    ...(avecImage ? { source: image(IMAGE_CPL_PRODUIT) } : {}),
    regions: { [REGION]: 1 },
    volumeMounts: { "/data": donnees },
    env: {
      CPL_MAINTENANCE: "1",
      VIR_PROVIDER_MODE: "real",
      VIR_RETENTION_DAYS: "30",
      RAILWAY_DEPLOYMENT_DRAINING_SECONDS: "15",
      PI_PUBLIC_ORIGIN: "https://restauration.invalid",
      PI_CONSERVATION_IDENTIFIANTS_JOURS: "illimitee",
      PI_CONSERVATION_DOSSIERS_JOURS: "illimitee",
      PI_CONSERVATION_MEDIAS_JOURS: "illimitee",
      PI_CONSERVATION_JOURNAUX_JOURS: "illimitee",
      PI_CONSERVATION_SAUVEGARDES_JOURS: "illimitee",
      SAUVEGARDE_EXTERNE_SCRIPT: "/opt/cpl-produit/src/pi/deploy/railway/sauvegarde_externe.py",
      DATABASE_URL: preserve(),
      VIR_SERVICE_TOKEN: preserve(),
      VIR_DATA_ENCRYPTION_KEY: preserve(),
      PGDR_IDENTITY_HANDOFF_TOKEN: preserve(),
      PI_LOGIN_THROTTLE_SECRET: preserve(),
    },
  });

  return project("cpl-produit-prod", { resources: [postgres, cpl, donneesPg, donnees] });
});
