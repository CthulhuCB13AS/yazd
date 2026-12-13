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
platform.claude.com (Claude Console) → Settings → API keys (platform.claude.com/settings/keys) → „Create key“, Linked account: du selbst. Key sofort kopieren. Unter „Billing“ ein kleines Guthaben aufladen.
Die Kosten liegen typischerweise im Cent-Bereich pro Scan-Seite (aktuelle Preise: anthropic.com/pricing).
Die Websuche für die Rechtschreibprüfung ist standardmäßig erlaubt. Prüfen lässt sich das in der Konsole unter Einstellungen → Funktionen („Websuche zulassen“).

### 5. App einrichten
- **Laptop:** App öffnen → *Einstellungen* → Benutzer und Repo sind meist schon ausgefüllt → Token und API-Key eintragen → *Speichern*. Mit „Verbindung testen“ und „Key testen“ prüfen.
- **Handy:** App öffnen → Teilen-Menü → **„Zum Home-Bildschirm“**. Zum Lernen musst du nichts eintragen.
  Optional: Token eintragen und „Lernfortschritt synchronisieren“ anhaken, wenn du auf mehreren Geräten lernst.
  Optional: Claude-API-Key eintragen, damit Antworten auch inhaltlich geprüft werden (sonst nur wörtlich mit Tippfehler-Toleranz).

## Benutzung

**Import (Laptop)**
1. *Import* → Kurs/Lektion eintragen → Scans **in die Fläche ziehen** (Drag and Drop) oder über „Dateien auswählen“ hinzufügen.
   Du kannst beliebig oft nachlegen: einzelne Fotos, mehrere PDFs, mehrseitige PDFs. Alles landet in einer Liste; einzelne Dateien lassen sich wieder entfernen, doppelte werden ignoriert.
   Später weitere Seiten zum selben Kurs? Einfach denselben Kursnamen wählen (wird vorgeschlagen).
2. „Scans auslesen“. Ist „automatisch prüfen und ergänzen“ angehakt, korrigiert Claude danach direkt die Rechtschreibung und ergänzt die vokalisierte Form und die Umschrift.
3. Liste durchsehen und Felder bei Bedarf korrigieren. Markierungen: **unsicher** = schwer lesbar oder ergänzt, **korrigiert** = Schreibung geändert (die alte Form steht daneben), **doppelt** = gibt es schon (abgewählt). Ein Klick auf das Vorschaubild zeigt den Scan.
4. „… zu GitHub speichern“. Nach ca. 1 Minute ist alles auf dem Handy da (dort ggf. „Vokabeln neu laden“).

Bereits ausgelesene, noch nicht gespeicherte Vokabeln bleiben auch nach einem Neuladen der Seite erhalten.

**Prüfen und ergänzen für vorhandene Karten**
- *Vokabeln* → Kurs oder Suche filtern → „Angezeigte prüfen und ergänzen“. Du bekommst eine Vorher/Nachher-Liste und übernimmst nur, was du willst.
- Einzelne Karte: antippen → „Prüfen und ergänzen“ → „Speichern“.
- Die Umschrift-Regeln (z. B. â, x, š, Ezâfe) lassen sich unter *Einstellungen* anpassen.

**Lernen (Handy)**
- Kurs wählen: **„Zufällig aus allen Kursen“**, „Alle Kurse“ oder ein einzelner Kurs. Bei Kursen kannst du zwischen Wiederholungsplan und zufälliger Reihenfolge wählen.
- Richtung (Persisch → Deutsch, Deutsch → Persisch oder beide) und Karten pro Runde einstellen.
- Antwort eintippen und mit **Enter** oder **Prüfen** abschicken. Mit Enter geht es auch zur nächsten Karte.
  - Persisch → Deutsch: deutsche Bedeutung eintippen. Artikel, Groß-/Kleinschreibung, ä/ae und kleine Tippfehler werden ignoriert. Bei mehreren Bedeutungen („Haus, Zuhause“) reicht eine.
  - Deutsch → Persisch: in persischer Schrift **oder** Umschrift („ketab“, „ketâb“, „khane“, „xâne“ – alles richtig).
  - Passt die Antwort nicht wörtlich, prüft Claude sie inhaltlich, z. B. „ich gehe“ statt „gehen“ oder ein Synonym. Dafür muss der API-Key auch auf dem Handy eingetragen sein. Ohne Key wird nur wörtlich verglichen (mit Tippfehler-Toleranz).
  - Wird eine richtige Antwort trotzdem als falsch gewertet, kannst du sie mit „Doch richtig“ korrigieren.
- **Sprechen:** Statt zu tippen kannst du die Antwort einsprechen (Spracherkennung des Browsers). Deutsch funktioniert in Chrome und Safari zuverlässig. Persisch hängt vom Gerät ab, siehe unten.
- Falsch beantwortete Karten kommen in derselben Runde bis zu zweimal wieder. Am Ende siehst du eine Liste zum Wiederholen.
- Wiederholungsplan nach dem Karteikasten-Prinzip: Richtig beantwortete Karten kommen nach 1, 2, 4, 8, 16 … Tagen wieder.

**Spracheingabe – was geht wo**
- **Android (Chrome):** Der Knopf „Sprechen“ funktioniert für Deutsch. Für Persisch muss die Google-Spracherkennung Persisch unterstützen; falls nicht, kommt eine Meldung.
- **iPhone (Safari):** Der Knopf nutzt die Diktierfunktion von iOS. Deutsch geht. Persisch nur, wenn iOS Diktat für Persisch anbietet. Als App vom Home-Bildschirm kann die Spracherkennung eingeschränkt sein; dann im normalen Safari öffnen.
- Alternativ geht immer das **Mikrofon der Handy-Tastatur**: ins Antwortfeld tippen, auf der Tastatur das Mikrofon antippen und sprechen.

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
