# Persisch-Karten

Handschriftliche Vokabelnotizen (PDF/JPG/PNG) → Karteikarten. Läuft komplett im Browser über GitHub Pages:

- **Am Laptop:** Scans hochladen. Claude liest die Handschrift, prüft die Rechtschreibung und ergänzt Vokalisierung und Umschrift. Du siehst alles durch und speicherst ins Repo (`data/vocab.json`).
- **Am Handy:** Seite öffnen, zum Home-Bildschirm hinzufügen, lernen. Funktioniert auch offline.

## Einrichtung (einmalig, ca. 10 Minuten)

### 1. Repository anlegen
1. Auf github.com ein neues Repository anlegen, z. B. `persisch-karten`, **Public**.
   (GitHub Pages für private Repos braucht GitHub Pro. Die Vokabeln sind dann öffentlich sichtbar, Token und API-Key aber nie.)
2. Alle Dateien aus diesem Ordner hochladen („Add file → Upload files“), inkl. `data/vocab.json` und `.nojekyll`.

### 2. GitHub Pages einschalten
Repo → **Settings → Pages** → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)` → Save.
Nach 1–2 Minuten läuft die App unter `https://DEIN-NAME.github.io/persisch-karten/`.

### 3. GitHub-Token erstellen (damit die App speichern darf)
github.com → Profilbild → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
- Repository access: **Only select repositories** → `persisch-karten`
- Permissions → Repository permissions → **Contents: Read and write**
- Ablaufdatum nach Wunsch, z. B. 1 Jahr

### 4. Claude-API-Key erstellen (zum Auslesen und Prüfen)
console.anthropic.com → API Keys → Create Key. Unter „Billing“ ein kleines Guthaben aufladen.
Die Kosten liegen typischerweise im Cent-Bereich pro Scan-Seite (aktuelle Preise: anthropic.com/pricing).
Optional für die Websuche bei der Rechtschreibprüfung: in der Konsole unter Settings → Privacy/Tools die Websuche erlauben.

### 5. App einrichten
- **Laptop:** App öffnen → *Einstellungen* → Benutzer und Repo sind meist schon ausgefüllt → Token und API-Key eintragen → *Speichern*. Mit „Verbindung testen“ und „Key testen“ prüfen.
- **Handy:** App öffnen → Teilen-Menü → **„Zum Home-Bildschirm“**. Hier brauchst du nichts einzutragen.
  Optional: Token eintragen und „Lernfortschritt synchronisieren“ anhaken, wenn du auf mehreren Geräten lernst.

## Benutzung

**Import (Laptop)**
1. *Import* → Kurs/Lektion eintragen → Scans auswählen (mehrere Dateien, mehrseitige PDFs gehen).
2. „Scans auslesen“. Ist „automatisch prüfen und ergänzen“ angehakt, korrigiert Claude danach direkt die Rechtschreibung und ergänzt die vokalisierte Form und die Umschrift.
3. Liste durchsehen und Felder bei Bedarf korrigieren. Markierungen: **unsicher** = schwer lesbar oder ergänzt, **korrigiert** = Schreibung geändert (die alte Form steht daneben), **doppelt** = gibt es schon (abgewählt). Ein Klick auf das Vorschaubild zeigt den Scan.
4. „… zu GitHub speichern“. Nach ca. 1 Minute ist alles auf dem Handy da (dort ggf. „Vokabeln neu laden“).

Bereits ausgelesene, noch nicht gespeicherte Vokabeln bleiben auch nach einem Neuladen der Seite erhalten.

**Prüfen und ergänzen für vorhandene Karten**
- *Vokabeln* → Kurs oder Suche filtern → „Angezeigte prüfen und ergänzen“. Du bekommst eine Vorher/Nachher-Liste und übernimmst nur, was du willst.
- Einzelne Karte: antippen → „Prüfen und ergänzen“ → „Speichern“.
- Die Umschrift-Regeln (z. B. â, x, š, Ezâfe) lassen sich unter *Einstellungen* anpassen.

**Lernen (Handy)**
- Kurs und Richtung wählen (Persisch → Deutsch, Deutsch → Persisch oder beide).
- Karte antippen zum Aufdecken, dann **Nochmal / Gewusst / Leicht**. Am Laptop gehen auch die Tasten Leertaste, 1, 2 und 3.
- Wiederholungsplan nach dem Karteikasten-Prinzip: Gewusste Karten kommen nach 1, 2, 4, 8, 16 … Tagen wieder, „Nochmal“ holt die Karte in derselben Sitzung zurück.
- „Neue Karten pro Tag“ in den Einstellungen (Standard 20).

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html`, `app.js`, `style.css` | die App |
| `data/vocab.json` | deine Vokabeln, eine Karte pro Zeile |
| `data/progress.json` | Lernfortschritt (nur bei aktivierter Synchronisierung) |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline-Fähigkeit und Home-Bildschirm |

Kartenformat: `{"id", "fa", "faVocal", "translit", "de", "notes", "course", "source", "added"}`.
Die Datei kann auch direkt auf GitHub bearbeitet werden.

## Datenschutz
- Token und API-Key liegen nur im lokalen Speicher des jeweiligen Browsers. Sie werden nie ins Repo geschrieben.
- Scans gehen zur Auswertung an die Claude-API von Anthropic und werden nicht im Repo gespeichert.
