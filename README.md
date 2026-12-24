# Farsi

Handschriftliche Vokabelnotizen (PDF/JPG/PNG) → Karteikarten. Läuft im Browser über GitHub Pages.

- **Laptop:** Scans einlesen. Claude liest die Handschrift, prüft die Rechtschreibung und ergänzt Vokalisierung und Umschrift. Du siehst alles durch und speicherst. Die Vokabeln liegen in deinem Repo in `data/vocab.json`.
- **Handy:** Seite öffnen, zum Home-Bildschirm hinzufügen, lernen. Funktioniert auch offline. Der Bereich *Import* erscheint nur am Desktop.

## Einrichtung (einmalig)

1. **Repository:** Auf github.com ein **öffentliches** Repository anlegen (Name egal, z. B. `farsi`). Alle Dateien aus der ZIP hochladen („Add file → Upload files“), auch `.nojekyll`.
2. **GitHub Pages:** Repo → Settings → Pages → „Deploy from a branch“, Branch `main`, Ordner `/ (root)`. Nach 1–2 Minuten läuft die App unter `https://DEIN-NAME.github.io/REPO-NAME/`.
3. **GitHub-Token:** github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   Repository access: **Only select repositories** → dein Repo. Permissions → Repositories → **Contents: Read and write**.
4. **Claude-API-Key:** platform.claude.com → Einstellungen → API-Schlüssel → „Schlüssel erstellen“ → „Woanders“. Etwas Guthaben aufladen.
5. **App am Laptop:** *Einstellungen* → Token und API-Key eintragen (wird automatisch gespeichert) → „Verbindung testen“ und „Key testen“.
6. **Handy:** App öffnen → Teilen → „Zum Home-Bildschirm“. Optional den API-Key eintragen, dann werden Antworten auch inhaltlich bewertet.

## Neue Version des Tools einspielen

Deine Vokabeln bleiben dabei erhalten:
- Die ZIP enthält **keinen** Ordner `data`. Beim Hochladen werden nur die App-Dateien ersetzt, `data/vocab.json` bleibt unangetastet.
- Den Ordner `data` im Repo nie löschen.
- Zusätzliche Absicherung: Jedes Gerät hält eine Kopie der Vokabeln. Fehlt die Datei auf GitHub einmal, bietet die App am Laptop an, sie wiederherzustellen.
- Unter *Einstellungen → Daten* kannst du jederzeit eine Sicherung herunterladen.

## Benutzung

**Import (Laptop)**
1. Kurs oder Lektion eintragen, Scans in die Fläche ziehen oder auswählen. Beliebig viele Dateien und Seiten, auch nachträglich.
2. „Scans auslesen“. Danach prüft und ergänzt Claude automatisch (abschaltbar).
3. Liste durchsehen, bei Bedarf korrigieren, speichern. Markierungen:
   - **unsicher:** schwer lesbar oder von Claude ergänzt
   - **korrigiert:** Schreibung geändert, die alte Form steht daneben
   - **nachgeschlagen:** im Web geprüft, mit Link zur Quelle
   - **schon vorhanden / mehrfach im Import:** Mehrfacheintrag, automatisch abgewählt

**Mehrfacheinträge** werden überall erkannt: gleiche persische Schreibung (auch mit/ohne Vokalzeichen, ك/ک, ي/ی) oder gleiche Umschrift mit gleicher Bedeutung.
- Beim Import werden sie abgewählt.
- Beim manuellen Anlegen fragt die App nach.
- In *Vokabeln* gibt es den Filter „Mehrfacheinträge“ zum Aufräumen.
- Beim Lernen wird jedes Wort nur einmal abgefragt.

**Mehrere Karten auf einmal bearbeiten**
- *Import:* Vor dem Speichern lässt sich für alle ausgewählten Einträge ein Kurs zuweisen („Kurs für ausgewählte“).
- *Vokabeln:* „Auswählen“ → Karten anhaken (oder oben alle angezeigten auf einmal) → Kurs zuweisen, prüfen und ergänzen oder löschen. Tipp: erst nach Kurs „Ohne Kurs“ filtern, dann alle auswählen.

**Prüfen und ergänzen** gibt es auch für gespeicherte Karten (*Vokabeln*) und für einzelne Karten im Bearbeiten-Dialog.
Websuche (*Einstellungen → Claude*):
- **Nur bei unsicheren Einträgen** (Standard)
- **Bei allen** Einträgen
- **Aus**

**Lernen**
- Ganz oben umschalten: **Vokabeln** (deine Karten) oder **Verben** (mitgelieferte Liste, siehe unten).
- Darunter mit dem Schieberegler wählen: **Persisch → Deutsch** oder **Deutsch → Persisch**. Das wirkt auch mitten in einer Runde.
- Kurs („Zufällig aus allen Kursen“ oder ein Kurs), Reihenfolge und Anzahl wählen.
- Antwort eintippen, mit Enter prüfen, Enter → nächste Karte. Ein leeres Feld wird nicht gewertet; die Lösung gibt es mit „Weiß ich nicht“.
  - Artikel, Groß-/Kleinschreibung, ä/ae und kleine Tippfehler zählen nicht.
  - Persisch darf in Schrift oder Umschrift eingegeben werden.
  - Passt die Antwort nicht wörtlich, bewertet Claude sie inhaltlich (mit API-Key).
  - „Doch richtig“ korrigiert eine Fehlbewertung.
- Aufhören jederzeit mit „Runde beenden“ oder einem Klick auf „Farsi“ oben links. Bereits beantwortete Karten sind gespeichert.
- Falsche Karten kommen in der Runde bis zu zweimal wieder. Richtige steigen im Wiederholungsplan auf (1, 2, 4, 8 … Tage).

## Verben

Die App bringt 144 Verben mit: 86 einfache Verben (alle gängigen, inklusive der unregelmäßigen Gegenwartsstämme) und 58 häufige zusammengesetzte Verben (mit kardan, šodan, dâdan, zadan, gereftan, dâštan, raftan, âmadan …). Die Liste steht in `verbs.js`, getrennt von deinen Vokabeln.

**Übungen**
- **Konjugieren:** z. B. „رفتن · raftan · gehen – Präsens · wir“ → „mi-ravim“ oder „می‌رویم“. Gelegentlich wird die verneinte Form gefragt. Bei einem Fehler zeigt die Lösung die ganze Zeitform.
- **Gegenwartsstamm:** z. B. „رفتن – Gegenwartsstamm?“ → „rav“ oder „رو“.
- **Bedeutung:** Infinitiv ↔ Deutsch, wie bei den Vokabeln (mit Richtungsschalter).

**Zeiten:** Präsens, Vergangenheit, Verlaufsform der Vergangenheit, Perfekt, Subjunktiv, Imperativ, Futur – einzeln oder gemischt.

**Bewertung:** Verbformen werden genau verglichen (miravam ≠ miravim). Gleichwertig sind Schrift/Umschrift, mit/ohne Halbabstand oder Bindestrich, â/a, kh/x, be-/bo- (bokonam = bekonam) und bei kardan/šodan-Verbindungen mit oder ohne be- (kâr konam = kâr bekonam).

**Hinweise**
- Die Formen sind Schriftsprache (miravam), nicht Umgangssprache (miram).
- Die Formen werden nach Regeln aus den beiden Stämmen gebildet; Sonderfälle (budan, dâštan, Stämme mit Vokal am Anfang wie âmadan → biyâyam) sind berücksichtigt. Fällt dir eine falsche Form auf, sag Bescheid.
- Neue Karten pro Tag gelten getrennt für Vokabeln und Verben.

## Kosten
- **GitHub:** kostenlos.
- **Verben lernen:** kostenlos, alles läuft auf dem Gerät.
- **Claude:**
  - Auslesen und Prüfen: etwa 4–5 Cent pro Scan-Seite.
  - Bewerten einer Antwort: unter 0,01 Cent.
  - Den Verbrauch siehst du in der Claude Console.

## Datenschutz
- Token und API-Key bleiben im Browser des jeweiligen Geräts und werden nie ins Repo geschrieben.
- Scans gehen zur Auswertung an die Claude-API und werden nicht gespeichert.
- Die Vokabeln im öffentlichen Repo sind für alle sichtbar.
