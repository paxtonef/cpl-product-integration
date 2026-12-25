#!/usr/bin/env -S python3 -I
"""Sauvegarde automatique quotidienne dans le conteneur du service (docs/GUIDE_RAILWAY.md §13.7).

Lancé par deploy/railway/demarrer.sh, sous cpl-produit, détaché du montage (setsid), seulement si
SAUVEGARDE_PLANIFIEE=quotidienne et hors maintenance. Chaque jour, à l'heure SAUVEGARDE_PLANIFIEE_HEURE (UTC,
« HH:MM », défaut 03:00), il exécute exactement « taches.sh sauvegarde » : contrôle K8, copie sur le volume,
vérification d'intégrité, envoi externe chiffré et relu par SAUVEGARDE_EXTERNE_SCRIPT, le tout sous le verrou des
tâches ($CPL_DONNEES/verrous/taches.lock).

Règles :
- une exécution par jour au plus. L'état du jour est écrit sur le volume AVANT le lancement : un redémarrage le même
  jour ne relance pas une sauvegarde réussie ou en échec. Une exécution interrompue (le service a redémarré pendant
  la sauvegarde) est reprise une fois, pas davantage ;
- un redémarrage ne fait pas sauter la sauvegarde du jour : si l'heure est passée et que le jour n'a pas eu
  d'exécution, elle part DELAI_DEMARRAGE secondes après le démarrage ;
- jamais en parallèle d'une autre tâche : si le verrou des tâches est tenu (code 4 de taches.sh : autre sauvegarde,
  restauration, purge), rien n'est fait et un nouvel essai a lieu REPORT secondes plus tard ; en maintenance
  (CPL_MAINTENANCE=1) ou après une restauration inachevée (MONTAGE_DIR/RESTAURATION_A_PURGER), rien ne part ;
- un échec n'arrête ni ne touche le montage : processus séparé, priorité basse (nice, ionice si présent), aucune
  action sur PI, VIR ni PGDR ; aucune suppression, ni locale ni distante.

Trace, dans MONTAGE_DIR, sans secret, sans VIN ni plaque :
- sauvegarde_planifiee.log : une ligne par exécution (début, fin, résultat, nom de la sauvegarde, taille, espace
  libre du volume), aussi écrite sur la sortie standard (journaux Railway) ;
- sauvegarde_planifiee.etat : jour, statut (en_cours, reussie, echec, interrompue, reportee), essais, début, fin,
  code, sauvegarde ;
- sauvegarde_planifiee.derniere_sortie : sortie de la dernière exécution, valeurs des secrets du service masquées.

Codes : 0 ; 2 configuration refusée ; 4 un autre planificateur tourne déjà (--une-fois seulement).
--une-fois [--maintenant AAAA-MM-JJTHH:MM:SSZ] [--pendant-le-delai] : une seule décision, délai de démarrage
écoulé (ou non, avec --pendant-le-delai) ; essais et diagnostic, l'heure imposée ne sert qu'aux essais.
"""
from __future__ import annotations

import datetime as dt
import fcntl
import os
import re
import shutil
import signal
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path

NOM = re.compile(r"pi-sauvegarde-\d{8}T\d{6}Z")
HEURE = re.compile(r"([01]\d|2[0-3]):([0-5]\d)")
DELAI_DEMARRAGE = 300      # s entre le démarrage du conteneur et une sauvegarde de rattrapage
INTERVALLE = 60            # s entre deux décisions
REPORT = 300               # s avant un nouvel essai quand le verrou des tâches est tenu
DUREE_MAX = 3 * 3600       # s ; au-delà, l'exécution est arrêtée et comptée en échec
ESSAIS_MAX = 2             # une exécution interrompue est reprise une fois
FINIS = ("reussie", "echec", "interrompue")
SECRETS = ("VIR_SERVICE_TOKEN", "VIR_DATA_ENCRYPTION_KEY", "PGDR_IDENTITY_HANDOFF_TOKEN", "PI_LOGIN_THROTTLE_SECRET",
           "PI_LOGIN_THROTTLE_SECRET_PREVIOUS", "SCW_ACCESS_KEY", "SCW_SECRET_KEY", "DATABASE_URL",
           "POSTGRES_PASSWORD", "PGPASSWORD", "SAUVEGARDE_CERTIFICAT")


def horodatage(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Planificateur:
    def __init__(self, heure: tuple[int, int], horloge=lambda: dt.datetime.now(dt.timezone.utc)):
        self.heure = heure
        self.horloge = horloge
        self.donnees = Path(os.environ.get("CPL_DONNEES", "/data"))
        self.montage = Path(os.environ["MONTAGE_DIR"])
        self.etat = self.montage / "sauvegarde_planifiee.etat"
        self.journal = self.montage / "sauvegarde_planifiee.log"
        self.sortie = self.montage / "sauvegarde_planifiee.derniere_sortie"
        self.taches = Path(os.environ["PREFIX"]) / "src" / "pi" / "deploy" / "railway" / "taches.sh"

    # --- état et trace -------------------------------------------------------------------------------------
    def lire_etat(self) -> dict[str, str]:
        try:
            lignes = self.etat.read_text(encoding="utf-8").splitlines()
        except FileNotFoundError:
            return {}
        return dict(l.split("=", 1) for l in lignes if "=" in l)

    def _ecrire(self, chemin: Path, texte: str) -> None:
        provisoire = chemin.with_name(chemin.name + ".provisoire")
        fd = os.open(provisoire, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(texte)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(provisoire, chemin)

    def ecrire_etat(self, etat: dict[str, str]) -> None:
        self._ecrire(self.etat, "".join(f"{k}={v}\n" for k, v in etat.items()))

    def journaliser(self, debut: str, fin: str, resultat: str, nom: str = "", taille: int | None = None) -> None:
        try:
            libre = f"{shutil.disk_usage(self.donnees).free // 1_000_000} Mo"
        except OSError:
            libre = "inconnu"
        ligne = (f"sauvegarde planifiée | début {debut or 'inconnu'} | fin {fin or 'inconnue'} | résultat {resultat}"
                 f" | sauvegarde {nom or 'aucune'} | taille {'inconnue' if taille is None else f'{taille} o'}"
                 f" | volume libre {libre}")
        fd = os.open(self.journal, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        with os.fdopen(fd, "a", encoding="utf-8") as fh:
            fh.write(ligne + "\n")
        print(ligne, flush=True)

    @staticmethod
    def masquer(texte: str) -> str:
        valeurs = [os.environ.get(n, "") for n in SECRETS]
        try:
            valeurs.append(urllib.parse.urlsplit(os.environ.get("DATABASE_URL", "")).password or "")
        except ValueError:
            pass
        for v in sorted({v for v in valeurs if len(v) >= 4}, key=len, reverse=True):
            texte = texte.replace(v, "*****")
        return texte

    # --- décision -------------------------------------------------------------------------------------------
    def echeance(self, maintenant: dt.datetime) -> dt.datetime:
        return maintenant.replace(hour=self.heure[0], minute=self.heure[1], second=0, microsecond=0)

    def decider(self, maintenant: dt.datetime, demarrage_passe: bool) -> str:
        """Une décision : « attente », « faite », « reportee » ou le statut de l'exécution lancée."""
        jour = maintenant.date().isoformat()
        if maintenant < self.echeance(maintenant):
            return "attente"
        etat = self.lire_etat()
        essais = 0
        meme_jour = etat.get("jour") == jour
        statut = etat.get("statut", "") if meme_jour else ""
        if statut in FINIS:
            return "faite"
        if statut == "reportee":
            try:
                if maintenant < dt.datetime.fromisoformat(etat.get("essai_apres", "").replace("Z", "+00:00")):
                    return "attente"
            except ValueError:
                pass
        if not demarrage_passe:
            return "attente"
        if meme_jour:
            essais = int(etat.get("essais", "0")) if etat.get("essais", "0").isdigit() else ESSAIS_MAX
        if statut == "en_cours":
            # Le verrou du planificateur exclut un second planificateur : l'exécution notée a été interrompue.
            if essais >= ESSAIS_MAX:
                self.ecrire_etat({**etat, "statut": "interrompue"})
                self.journaliser(etat.get("debut", ""), "", "INTERROMPUE (aucune nouvelle reprise aujourd'hui)",
                                 etat.get("sauvegarde", ""))
                return "faite"
            self.journaliser(etat.get("debut", ""), "", "INTERROMPUE (reprise)", etat.get("sauvegarde", ""))
        if os.environ.get("CPL_MAINTENANCE") == "1":
            return self.reporter(maintenant, jour, essais, etat, "maintenance")
        if (self.montage / "RESTAURATION_A_PURGER").exists():
            return self.reporter(maintenant, jour, essais, etat, "restauration inachevée")
        return self.executer(maintenant, jour, essais + 1)

    def reporter(self, maintenant: dt.datetime, jour: str, essais: int, etat: dict[str, str], raison: str) -> str:
        deja = etat.get("jour") == jour and etat.get("statut") == "reportee" and etat.get("raison") == raison
        self.ecrire_etat({"jour": jour, "statut": "reportee", "raison": raison, "essais": str(essais),
                          "essai_apres": horodatage(maintenant + dt.timedelta(seconds=REPORT))})
        if not deja:   # une ligne au premier report d'un motif, pas à chaque nouvel essai
            self.journaliser(horodatage(maintenant), horodatage(maintenant), f"REPORTÉE ({raison})")
        return "reportee"

    def executer(self, maintenant: dt.datetime, jour: str, essais: int) -> str:
        debut = horodatage(maintenant)
        self.ecrire_etat({"jour": jour, "statut": "en_cours", "essais": str(essais), "debut": debut})
        commande = ["nice", "-n", "10"]
        if shutil.which("ionice"):
            commande += ["ionice", "-c", "3"]
        commande += ["bash", str(self.taches), "sauvegarde"]
        try:
            proc = subprocess.Popen(commande, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                    stderr=subprocess.STDOUT, start_new_session=True)
            try:
                sortie, _ = proc.communicate(timeout=DUREE_MAX)
                code = proc.returncode
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGTERM)
                sortie, _ = proc.communicate()
                code = -1
        except OSError as e:
            sortie, code = f"lancement impossible : {type(e).__name__}".encode(), -2
        texte = self.masquer(sortie.decode("utf-8", "replace"))
        self._ecrire(self.sortie, texte)
        fin = horodatage(self.horloge())
        if code == 4:   # verrou des tâches tenu : rien n'a été fait
            self.ecrire_etat({"jour": jour, "statut": "reportee", "raison": "autre tâche en cours",
                              "essais": str(essais - 1),
                              "essai_apres": horodatage(maintenant + dt.timedelta(seconds=REPORT))})
            self.journaliser(debut, fin, "REPORTÉE (autre tâche en cours : verrou des tâches tenu)")
            return "reportee"
        noms = NOM.findall(texte)
        nom = noms[-1] if noms else ""
        taille = None
        if nom:
            dossier = Path(os.environ.get("SAUVEGARDES_DIR", self.donnees / "sauvegardes")) / nom
            try:
                taille = sum(f.stat().st_size for f in dossier.iterdir() if f.is_file())
            except OSError:
                taille = None
        reussie = code == 0 and "Transfert externe terminé : " in texte and bool(nom)
        statut = "reussie" if reussie else "echec"
        self.ecrire_etat({"jour": jour, "statut": statut, "essais": str(essais), "debut": debut, "fin": fin,
                          "code": str(code), "sauvegarde": nom})
        if reussie:
            resultat = "RÉUSSIE (copie externe chiffrée et vérifiée)"
        elif code == -1:
            resultat = f"ÉCHEC (durée maximale de {DUREE_MAX // 3600} h dépassée)"
        else:
            resultat = f"ÉCHEC (code {code}) : voir {self.sortie.name}"
        self.journaliser(debut, fin, resultat, nom, taille)
        return statut


def verrouiller(donnees: Path):
    fh = open(donnees / "verrous" / "sauvegarde_planifiee.lock", "a")
    try:
        fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        fh.close()
        return None
    return fh


def main(argv: list[str]) -> int:
    os.umask(0o077)
    if os.environ.get("SAUVEGARDE_PLANIFIEE") != "quotidienne":
        print("Sauvegarde planifiée refusée : SAUVEGARDE_PLANIFIEE=quotidienne attendue.", file=sys.stderr)
        return 2
    m = HEURE.fullmatch(os.environ.get("SAUVEGARDE_PLANIFIEE_HEURE", "03:00"))
    if not m:
        print("Sauvegarde planifiée refusée : SAUVEGARDE_PLANIFIEE_HEURE doit être « HH:MM » (UTC).", file=sys.stderr)
        return 2
    for nom in ("MONTAGE_DIR", "PREFIX"):
        if not os.environ.get(nom):
            print(f"Sauvegarde planifiée refusée : {nom} absente.", file=sys.stderr)
            return 2
    une_fois = "--une-fois" in argv
    horloge = lambda: dt.datetime.now(dt.timezone.utc)
    if une_fois and "--maintenant" in argv:
        impose = dt.datetime.fromisoformat(argv[argv.index("--maintenant") + 1].replace("Z", "+00:00"))
        horloge = lambda: impose
    p = Planificateur((int(m.group(1)), int(m.group(2))), horloge)
    verrou = verrouiller(p.donnees)
    if verrou is None:
        if une_fois:
            print("Un autre planificateur de sauvegarde tourne déjà : rien n'est fait.", file=sys.stderr)
            return 4
        print("Sauvegarde planifiée : un autre planificateur tourne encore ; attente.", flush=True)
        while verrou is None:
            time.sleep(INTERVALLE)
            verrou = verrouiller(p.donnees)
    if une_fois:
        print(f"Décision : {p.decider(p.horloge(), '--pendant-le-delai' not in argv)}", flush=True)
        return 0
    print(f"Sauvegarde planifiée : active, chaque jour à {m.group(0)} UTC (taches.sh sauvegarde) ; "
          f"rattrapage {DELAI_DEMARRAGE // 60} min après le démarrage si l'heure du jour est passée.", flush=True)
    debut = time.monotonic()
    while True:
        try:
            p.decider(p.horloge(), time.monotonic() - debut >= DELAI_DEMARRAGE)
        except Exception as e:  # le planificateur ne s'arrête pas sur une erreur : nouvel essai à la décision suivante
            print(f"Sauvegarde planifiée : erreur interne ({type(e).__name__}) ; nouvel essai dans {INTERVALLE} s.",
                  file=sys.stderr, flush=True)
        time.sleep(INTERVALLE)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
