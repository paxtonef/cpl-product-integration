#!/usr/bin/env -S python3 -I
"""Transfert externe d'une sauvegarde (SAUVEGARDE_EXTERNE_SCRIPT, docs/GUIDE_RAILWAY.md §11.5 et §12).

Appelé par deploy/railway/taches.sh sauvegarde, sous cpl-produit, après deploy/verifier_sauvegarde.sh :
  sauvegarde_externe.py /data/sauvegardes/pi-sauvegarde-<AAAAMMJJTHHMMSSZ>

Chaque fichier du dossier est chiffré ICI, avant tout envoi, pour une clé publique (OpenSSL CMS, AES-256-GCM,
destinataire EC) : ce conteneur ne détient pas la clé privée et ne peut pas relire ce qu'il envoie. Copie vers le
stockage objet Scaleway (API S3, HTTPS), sous sauvegardes/<nom du dossier>/<fichier>.cms. Puis relecture
complète de chaque objet : taille et SHA-256 distants comparés à ceux du fichier chiffré envoyé. L'objet
EMPREINTES.sha256 (empreintes des fichiers chiffrés) est écrit et relu en dernier : sans lui, la copie distante
est incomplète. Aucune suppression distante, jamais ; le dossier local n'est pas modifié.

Variables : SCW_ACCESS_KEY, SCW_SECRET_KEY (scellées) ; SAUVEGARDE_S3_SEAU, SAUVEGARDE_S3_REGION ;
SAUVEGARDE_CERTIFICAT (certificat public du destinataire, PEM encodé en base64 sur une ligne).
Aucune valeur secrète n'est affichée ni passée en argument. Bibliothèque standard et openssl (déjà dans l'image).
Codes : 0 copie distante complète et vérifiée ; 1 échec (chiffrement, envoi ou vérification) ; 2 usage ou
configuration.
"""
import base64
import binascii
import datetime
import hashlib
import hmac
import http.client
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ATTENDUS = {"MANIFESTE", "SHA256SUMS", "postgresql.dump", "vir.db", "medias.tar", "COMPOSITION.installee"}
NOM_DOSSIER = re.compile(r"pi-sauvegarde-\d{8}T\d{6}Z")
PREFIXE = "sauvegardes"
RECAPITULATIF = "EMPREINTES.sha256"
ESSAIS = 3
PAUSE = 2.0
BLOC = 1 << 20


class Echec(Exception):
    """Échec de la copie externe : code 1."""


class Configuration(Exception):
    """Usage ou configuration refusés : code 2."""


def connecter(hote):
    return http.client.HTTPSConnection(hote, timeout=120)


def empreinte(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as fh:
        for bloc in iter(lambda: fh.read(BLOC), b""):
            h.update(bloc)
    return h.hexdigest()


class Seau:
    """Écriture et lecture d'objets d'un seau (signature AWS v4, style virtuel). Aucune opération de suppression."""

    def __init__(self, acces, secret, seau, region):
        self._acces, self._secret, self.region = acces, secret, region
        self.hote = f"{seau}.s3.{region}.scw.cloud"

    def _entetes(self, methode, chemin, corps_sha):
        date = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        portee = f"{date[:8]}/{self.region}/s3/aws4_request"
        signes = {"host": self.hote, "x-amz-content-sha256": corps_sha, "x-amz-date": date}
        noms = ";".join(sorted(signes))
        canonique = "\n".join([methode, chemin, "", *(f"{k}:{signes[k]}" for k in sorted(signes)), "", noms, corps_sha])
        a_signer = "\n".join(["AWS4-HMAC-SHA256", date, portee, hashlib.sha256(canonique.encode()).hexdigest()])
        cle = f"AWS4{self._secret}".encode()
        for part in (date[:8], self.region, "s3", "aws4_request"):
            cle = hmac.new(cle, part.encode(), hashlib.sha256).digest()
        signature = hmac.new(cle, a_signer.encode(), hashlib.sha256).hexdigest()
        return {"Host": self.hote, "x-amz-content-sha256": corps_sha, "x-amz-date": date,
                "Authorization": f"AWS4-HMAC-SHA256 Credential={self._acces}/{portee}, "
                                 f"SignedHeaders={noms}, Signature={signature}"}

    def _refus(self, operation, reponse):
        code = re.search(rb"<Code>([A-Za-z0-9]{1,60})</Code>", reponse.read(65536))   # le reste n'est jamais affiché
        return Echec(f"{operation} : HTTP {reponse.status}{' ' + code.group(1).decode() if code else ''}")

    def _essayer(self, operation, fonction):
        for essai in range(1, ESSAIS + 1):
            try:
                return fonction()
            except (OSError, http.client.HTTPException) as e:
                if essai == ESSAIS:
                    raise Echec(f"{operation} : interrompu ({type(e).__name__}), {ESSAIS} essais") from None
                time.sleep(PAUSE * essai)

    def envoyer(self, cle, fichier, sha):
        chemin = f"/{cle}"

        def une_fois():
            conn = connecter(self.hote)
            try:
                with open(fichier, "rb") as fh:
                    entetes = self._entetes("PUT", chemin, sha)
                    entetes["Content-Length"] = str(os.path.getsize(fichier))
                    conn.request("PUT", chemin, body=fh, headers=entetes)
                    reponse = conn.getresponse()
                    if reponse.status != 200:
                        raise self._refus(f"envoi de {cle}", reponse)
                    reponse.read()
            finally:
                conn.close()

        self._essayer(f"envoi de {cle}", une_fois)

    def relire(self, cle):
        """(taille, sha256) de l'objet distant, relu en entier."""
        chemin = f"/{cle}"

        def une_fois():
            conn = connecter(self.hote)
            try:
                conn.request("GET", chemin, headers=self._entetes("GET", chemin, hashlib.sha256(b"").hexdigest()))
                reponse = conn.getresponse()
                if reponse.status != 200:
                    raise self._refus(f"relecture de {cle}", reponse)
                h, taille = hashlib.sha256(), 0
                for bloc in iter(lambda: reponse.read(BLOC), b""):
                    h.update(bloc)
                    taille += len(bloc)
                return taille, h.hexdigest()
            finally:
                conn.close()

        return self._essayer(f"relecture de {cle}", une_fois)


def openssl(*args):
    """openssl sans aucune variable du service (donc aucun secret) dans son environnement."""
    try:
        return subprocess.run(["openssl", *args], capture_output=True,
                              env={"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "LC_ALL": "C"}).returncode == 0
    except OSError:
        raise Configuration("openssl introuvable") from None


def configuration():
    noms = ("SCW_ACCESS_KEY", "SCW_SECRET_KEY", "SAUVEGARDE_S3_SEAU", "SAUVEGARDE_S3_REGION", "SAUVEGARDE_CERTIFICAT")
    absents = [n for n in noms if not os.environ.get(n)]
    if absents:
        raise Configuration("Variable manquante : " + ", ".join(absents))
    acces, secret, seau, region, certificat = (os.environ[n] for n in noms)
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", seau) or not re.fullmatch(r"[a-z]{2}-[a-z]{3}", region):
        raise Configuration("SAUVEGARDE_S3_SEAU ou SAUVEGARDE_S3_REGION de forme inattendue")
    try:
        pem = base64.b64decode(certificat, validate=True)
    except (binascii.Error, ValueError):
        raise Configuration("SAUVEGARDE_CERTIFICAT : base64 attendu") from None
    if b"PRIVATE KEY" in pem:
        raise Configuration("SAUVEGARDE_CERTIFICAT contient une clé PRIVÉE : elle ne doit jamais être ici")
    return Seau(acces, secret, seau, region), pem


def fichiers_du_dossier(argument):
    dossier = Path(argument)
    if not NOM_DOSSIER.fullmatch(dossier.name) or not dossier.is_dir() or dossier.is_symlink():
        raise Configuration("dossier pi-sauvegarde-<AAAAMMJJTHHMMSSZ> attendu")
    presents = {p.name for p in dossier.iterdir() if p.is_file() and not p.is_symlink()}
    if presents != ATTENDUS or len(list(dossier.iterdir())) != len(ATTENDUS):
        raise Configuration("contenu du dossier inattendu : exactement " + ", ".join(sorted(ATTENDUS)))
    return dossier, sorted(ATTENDUS)


def deposer(seau, cle, fichier):
    taille, sha = os.path.getsize(fichier), empreinte(fichier)
    seau.envoyer(cle, fichier, sha)
    d_taille, d_sha = seau.relire(cle)
    if d_taille != taille:
        raise Echec(f"{cle} : taille distante {d_taille}, {taille} attendue")
    if d_sha != sha:
        raise Echec(f"{cle} : empreinte distante différente de l'empreinte locale")
    return taille, sha


def transferer(argument):
    dossier, noms = fichiers_du_dossier(argument)
    seau, pem = configuration()
    with tempfile.TemporaryDirectory(prefix="sauvegarde-externe-") as tmp:
        certificat = Path(tmp) / "destinataire.pem"
        certificat.write_bytes(pem)
        if not openssl("x509", "-in", str(certificat), "-noout"):
            raise Configuration("SAUVEGARDE_CERTIFICAT : certificat illisible")
        lignes = []
        for nom in noms:
            chiffre = Path(tmp) / f"{nom}.cms"
            if not openssl("cms", "-encrypt", "-binary", "-stream", "-aes-256-gcm", "-outform", "DER",
                           "-in", str(dossier / nom), "-out", str(chiffre),
                           "-recip", str(certificat), "-keyopt", "ecdh_kdf_md:sha256"):
                raise Echec(f"chiffrement de {nom} refusé par openssl : rien n'est envoyé pour ce fichier")
            taille, sha = deposer(seau, f"{PREFIXE}/{dossier.name}/{nom}.cms", chiffre)
            chiffre.unlink()
            lignes.append(f"{sha}  {nom}.cms")
            print(f"OK      {nom}.cms : {taille} octets, taille et SHA-256 distants conformes", flush=True)
        recapitulatif = Path(tmp) / RECAPITULATIF
        recapitulatif.write_text("\n".join(lignes) + "\n")
        deposer(seau, f"{PREFIXE}/{dossier.name}/{RECAPITULATIF}", recapitulatif)
    print(f"Copie externe chiffrée et vérifiée : s3://{seau.hote.split('.')[0]}/{PREFIXE}/{dossier.name}/ "
          f"({len(lignes)} fichiers)", flush=True)


def main(argv):
    os.umask(0o077)
    try:
        if len(argv) != 1:
            raise Configuration("usage : sauvegarde_externe.py <dossier pi-sauvegarde-…>")
        transferer(argv[0])
    except Configuration as e:
        print(f"Copie externe refusée : {e}. Rien n'est envoyé.", file=sys.stderr)
        return 2
    except Echec as e:
        print(f"Copie externe NON vérifiée : {e}. Ne pas la tenir pour une sauvegarde.", file=sys.stderr)
        return 1
    except OSError as e:
        print(f"Copie externe NON vérifiée : erreur locale {type(e).__name__}.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
