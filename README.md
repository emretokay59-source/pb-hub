# Orbit · Private Banking

Eigenständige Web-Version von Orbit (früher „Private Banking Hub“) für GitHub Pages.

- `index.html` – die App (Heute, Beratungsfolien, Nachrichten, Handbuch, Lernakademie, Assistent; Berater-/Kundensicht). Handbuch, Lernen und Assistent übergeben ihre Aufträge an Claude.
- `data/briefings.json` – die letzten 30 Briefings (Array, neuestes zuerst)
- `data/kurse.json` – Kursreihen je Instrument (Objekt doc_id → Dokument)

Die Daten werden von den geplanten Aufgaben aus der Artifact-Datenbank erzeugt und aktualisiert.
