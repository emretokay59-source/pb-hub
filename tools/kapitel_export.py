"""Erzeugt die Handbuch-Dateien der App aus dem Datenbank-Export der Collection "kapitel".

Aufruf:  python3 tools/kapitel_export.py <export-datei>
Die Export-Datei enthält je Zeile ein JSON-Objekt {"id", "data", "version", "updatedAt"}
(ArtifactData "list", collection "kapitel", als Datei).

Schreibt:
  data/kapitel/index.json   Übersicht: id -> {status, version, stand, entwurfDatum, pruefdatum, fragen}
  data/kapitel/<id>.json    je Kapitel: {id, inhalt, entwurf, version, pruefdatum, entwurfDatum, historie, fragen}
Ungültige Übungsfragen werden verworfen; Dateien gelöschter Kapitel werden entfernt.
"""
import json, pathlib, re, sys

ziel = pathlib.Path(__file__).resolve().parents[1] / "data" / "kapitel"
ID = re.compile(r"^(?:I|II|III|IV|V|VI|VII|VIII|IX|X)-\d{1,2}$")

def gueltig(q):
    return (isinstance(q, dict) and isinstance(q.get("frage"), str) and q["frage"].strip()
            and isinstance(q.get("optionen"), list) and 2 <= len(q["optionen"]) <= 6
            and all(isinstance(o, str) and o.strip() for o in q["optionen"])
            and isinstance(q.get("richtig"), int) and 0 <= q["richtig"] < len(q["optionen"]))

def main(pfad):
    docs = {}
    for zeile in open(pfad, encoding="utf-8"):
        zeile = zeile.strip()
        if not zeile:
            continue
        o = json.loads(zeile)
        d, i = o.get("data") or {}, str(o.get("id") or (o.get("data") or {}).get("id") or "")
        if not ID.match(i) or not (d.get("inhalt") or d.get("entwurf")):
            continue
        fragen = {}
        for stufe, liste in (d.get("fragen") or {}).items():
            ok = [{"frage": q["frage"], "optionen": q["optionen"], "richtig": q["richtig"], "erklaerung": str(q.get("erklaerung") or "")}
                  for q in (liste or []) if gueltig(q)]
            if str(stufe) in "1234" and ok:
                fragen[str(stufe)] = ok
        docs[i] = ({k: d.get(k) for k in ("inhalt", "entwurf", "version", "pruefdatum", "entwurfDatum", "historie") if d.get(k)}
                   | {"id": i, "fragen": fragen or None, "_stand": o.get("updatedAt") or d.get("entwurfDatum") or ""})

    ziel.mkdir(parents=True, exist_ok=True)
    index = {}
    for i, d in sorted(docs.items()):
        stand = d.pop("_stand")
        (ziel / f"{i}.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        index[i] = {"status": "freigegeben" if d.get("inhalt") else "entwurf", "version": d.get("version") or 0,
                    "stand": stand, "entwurfDatum": d.get("entwurfDatum"), "pruefdatum": d.get("pruefdatum"),
                    "fragen": {s: len(l) for s, l in d["fragen"].items()} if d.get("fragen") else None}
    for f in ziel.glob("*.json"):
        if f.name != "index.json" and f.stem not in docs:
            f.unlink()
    (ziel / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(index)} Kapitel exportiert, davon {sum(1 for x in index.values() if x['fragen'])} mit Übungsfragen")

if __name__ == "__main__":
    main(sys.argv[1])
