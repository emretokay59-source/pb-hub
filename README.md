# Orbit

Eigenständige Web-Version von Orbit (früher „Private Banking Hub“) für GitHub Pages.

- `index.html` – die App (Heute, Beratungsfolien, Nachrichten, Handbuch, Lernakademie, Assistent; Berater-/Kundensicht). Handbuch, Lernen und Assistent übergeben ihre Aufträge an Claude.
- `data/briefings.json` – die letzten 30 Briefings (Array, neuestes zuerst)
- `data/kurse.json` – Kursreihen je Instrument (Objekt doc_id → Dokument)

Die Daten werden von den geplanten Aufgaben aus der Artifact-Datenbank erzeugt und aktualisiert.

## Ausbildungsbereich

- `akademie/`: eigene Seite für Host und Azubis, ohne Anmeldung und ohne Datenbank
- Aufgaben stecken im Link an den Azubi (`#a=`), Ergebnisse im Link zurück (`#e=`). Alles hinter `#` wird nicht an den Server übertragen.
- Der Stand des Hosts und der Azubis liegt jeweils nur in ihrem Browser. Für den Host gibt es eine Sicherung als Datei.
- `npm test` startet die Tests.
