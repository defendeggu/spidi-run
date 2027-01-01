# Spidi Run 🏃

3D-Jump-'n'-Run im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race),
im gleichen Stil und mit der gleichen Technik: Three.js, TypeScript, Rapier-Physik, Gamepad (PlayStation & Xbox),
Touch, Docker und permanente Rangliste. Gameplay im Geist von *Super Mario 64* mit Elementen aus *Zelda*.

![Hauptmenü](docs/menu.jpg)

## Stand: Version 0.9.0

Zwei Welten sind spielbar: die **Klötzchen-Wiese** (fünf Levels und Boss) und die **Spidi-Stadt** (drei Levels und Boss).

Spielen im Browser ([Docker](#starten)), als [Windows-App](#windows-app) oder als [Android-App](#android-app).

Das Abenteuer beginnt im **Burghof**: Jedes Level hat dort ein Portal, das sich mit genug Sternen öffnet
(Wiese: 0, 1, 2, 3, 4 und 7 für den Boss; Stadt: 5, 6, 7 und 12). Schilder und eine Kletterecke laden zum Üben ein.

![Burghof](docs/burghof.jpg)

| Level | Inhalt |
| --- | --- |
| Alpweg | Ein Weg durch die Hügel, ohne Abgrund: Bach, Teich mit Insel, Lichtung mit Feder |
| Inselsprung | Schwebende Inseln, Brücke, Feder zu den Wolken, bewegliche Plattform, Rampe zum Ziel |
| Bachtobel | Ein Weg bergab, ohne Abgrund: Weggabelung, zwei Brücken, Geheimnis am Bachlauf |
| Brückenweg | Lange Brücke, Holzstufen, Stachler und Schützen, Geheiminsel unter der Brücke |
| Wolkenturm | Spirale aus Baumstümpfen um einen Riesenstumpf, Wolkenpfad zur Wolkeninsel |
| Königshügel | Boss **König Wackler** auf seinem Grashügel |
| **Spidi-Stadt:** Altstadt-Dächer | Über Treppen und Dächer, an Wäscheleinen vorbei, zur Kirche; wer fällt, landet auf der Strasse |
| Grossbaustelle | Rohbau, Container, Stahlträger und schwebende Kranhaken, ohne Abgrund |
| Hafenrundfahrt | Stege, Boote und ein Frachter voller Container bis zum Leuchtturm; daneben ist Wasser |
| Baggergrube | Boss **Bagger**: ausweichen, bis er in die Absperrung kracht |

Jedes Level hat 4 Sterne: Ziel, 100 Münzen, 8 rote Münzen und einen geheimen Stern. Dazu Herzen (3, Abgrund
kostet eines, ohne Herzen zurück zum Checkpoint), Kisten, Federn und Checkpoints. Die Zeitjagd trägt Zeiten in
die Rangliste ein.

| | |
| --- | --- |
| ![Alpweg](docs/alpweg.jpg) | ![Bachtobel](docs/bachtobel.jpg) |
| ![Inselsprung](docs/inselsprung.jpg) | ![König Wackler](docs/koenig-wackler.jpg) |
| ![Altstadt-Dächer](docs/altstadt.jpg) | ![Grossbaustelle](docs/grossbaustelle.jpg) |
| ![Hafenrundfahrt](docs/hafenrundfahrt.jpg) | ![Bagger](docs/bagger.jpg) |

**Figuren** (Hauptmenü → *Figur*): Spidi, die rote Kugel, Murmeltier Murmeli, Alpkuh Lotti,
Roboter Blechbert, Schneemann Flöckli und Cheesy, der Skirennfahrer im Käse-Dress. Alle sind gleich schnell und springen gleich hoch.

![Alle Figuren](docs/figuren.jpg)

**Zu zweit** (Hauptmenü): geteilter Bildschirm, beide im gleichen Level, Münzen und Sterne zählen gemeinsam. Jeder
wählt Figur, Gamepad oder Tastaturhälfte. Wer zurückbleibt, fliegt auf Knopfdruck in einer Blase zum anderen.

![Zu zweit im Inselsprung](docs/splitscreen.jpg)

**Profile** (Hauptmenü → *Wer spielt?*): Jedes Kind hat eigene Sterne, Bestzeiten, Farbe und Figur, auf allen
Geräten im Heimnetz gleich. Gespeichert wird auf dem Server in `data/profiles.json`; ist er nicht erreichbar, geht es
auf dem Gerät weiter und wird später abgeglichen. Es gibt kein Passwort: Wer im Netz ist, kann jedes Profil wählen.

**Hilfemodus** (Pausenmenü im Burghof, Zeitjagd; zu zweit pro Spieler): 6 Herzen, eine Blase rettet aus dem Abgrund, Gegner sind
langsamer, ein Leuchtpfeil zeigt den Weg. Zeiten kommen in eine eigene Rangliste.

**Bewegungen**: Laufen und Rennen (analog), Sprung (kurz = niedrig, halten = hoch), Doppel- und Dreifachsprung
(direkt nach der Landung wieder springen), Stampfer in der Luft, Rolle am Boden, Hechtsprung in der Luft.

**Kampf**: Schlag, Wirbelattacke (Schlag halten und loslassen), Schild (blockt, wirft Schüsse zurück), Draufspringen.

**Gegner**: Wackler (draufspringen oder schlagen), Stachler (nur schlagen), Hüpfer (draufspringen), Schütze
(Schild hoch, der Schuss fliegt zurück). König Wackler: über die Schockwellen springen, wenn er benommen sitzt
auf den Kopf springen und stampfen – dreimal. Bagger: zur Seite, wenn er Anlauf nimmt; steckt er fest, auf sein
Dach springen und stampfen – auch dreimal.

## Starten

```bash
docker compose up -d --build
# → http://localhost:8091   (anderer Port: SPIDI_RUN_PORT=9000 docker compose up -d)
```

**Nur im Heimnetz:** Der Server antwortet nur Geräten mit privater Adresse und IPv6-Geräten im gleichen Netz. Besucher aus dem
Internet bekommen eine Absage (403), auch über einen Reverse-Proxy, der ihre Adresse in `X-Forwarded-For` mitgibt.

**Update aus den Credits** (Linux mit systemd, in allen Spidi-Spielen gleich): Der Container darf sich nicht selbst ersetzen und bekommt
keinen Zugriff auf Docker. Das macht ein kleiner Helfer auf dem Host, einmal einrichten:

```bash
scripts/update-docker.sh install   # legt Port und Passwort in .env ab und richtet einen Dienst des Benutzers ein
docker compose up -d --build       # der Server lernt das Passwort (UPDATE_PASSWORD in .env)
```

Danach fragt **Nach Update suchen** nach dem Passwort. Der Helfer holt das neueste Release von GitHub, baut es
samt Tests in einem eigenen Ordner und startet den Server neu.
Startet die neue Version nicht, läuft die alte weiter. Nach zehn falschen Passwörtern ist der Knopf eine Viertelstunde gesperrt.
Ohne Passwort oder ohne Helfer zeigt er nur, ob es eine neue Version gibt. `scripts/update-docker.sh run` aktualisiert von der
Kommandozeile, `… uninstall` entfernt den Helfer. Das Passwort geht im Heimnetz unverschlüsselt über die Leitung, nimm also keines,
das du auch anderswo brauchst. Der Arbeitsordner selbst bleibt auf seinem Stand; vor einem Build von Hand `git pull`.

**Spidi Hub (freiwillig):** Mit `SPIDI_HUB_URL` und `SPIDI_HUB_KEY` in der `.env` meldet der Server die Sterne an den Spidi Hub und holt Extras für
Spidi aus den anderen Spidi-Spielen. Leer (Standard) läuft das Spiel für sich allein.

Entwicklung (Node 22):

```bash
npm install
npm run dev        # Client http://localhost:5173 (+ Server :8091)
npm test           # Vitest
npm run typecheck
npm run build      # danach: npm start → http://localhost:8091
```

## Windows-App

Spiel und Server laufen in einem eigenen Fenster, ohne Docker und ohne Browser.

1. Bei den [Releases](https://github.com/defendeggu/spidi-run/releases) die Datei `Spidi-Run-Setup-<Version>.exe` herunterladen und starten.
2. Windows SmartScreen meldet beim ersten Mal „Der Computer wurde durch Windows geschützt“, weil der Installer nicht
   kostenpflichtig signiert ist: **Weitere Informationen → Trotzdem ausführen**.
3. Installationsordner wählen. Spidi Run steht danach im Startmenü und auf dem Desktop.

- `F11` schaltet das Vollbild ein und aus. Gamepads funktionieren wie im Browser.
- Rangliste, Profile und Einstellungen liegen unter `%APPDATA%\Spidi Run` und bleiben bei Updates und beim Deinstallieren erhalten.
- Andere Geräte im Heimnetz können `http://<IP-dieses-Rechners>:8091` im Browser öffnen, wenn die Windows-Firewall private
  Netzwerke zulässt. Ist der Port belegt, nimmt die App den nächsten freien.
- Update: im Hauptmenü unter **Credits → Nach Update suchen**. Die App lädt den Installer von GitHub, prüft die Prüfsumme, installiert und
  startet neu. Von selbst sucht sie nichts. Bis 0.9.0 gibt es den Knopf noch nicht: dort die neue Setup-Datei einmal darüber installieren.

## Android-App

Für Handys und Tablets ab Android 7. Das ganze Spiel steckt in der App und läuft ohne Internet.

1. Bei den [Releases](https://github.com/defendeggu/spidi-run/releases) auf dem Gerät die Datei `Spidi-Run-<Version>.apk` herunterladen und öffnen.
2. Android fragt beim ersten Mal, ob der Browser Apps installieren darf: erlauben und die Installation bestätigen.

- Profile, Sterne und Bestzeiten bleiben auf dem Gerät. Die gemeinsame Rangliste und der Abgleich mit anderen Geräten
  brauchen einen Server und fehlen in der App noch.
- Die Zurück-Taste wirkt wie `Esc`: Pause, ein Menü zurück; im Hauptmenü zweimal drücken beendet das Spiel.
- Update: Credits → Nach Update suchen. Die neue APK öffnet sich im Browser und wird darüber installiert (bis 0.9.0 von Hand). Beim Deinstallieren geht der Spielstand verloren.
- Bleibt der Bildschirm leer, ist «Android System WebView» zu alt (ab Version 111): im Play Store aktualisieren.

## Steuerung

| Aktion | PlayStation | Xbox | Tastatur / Maus |
| --- | --- | --- | --- |
| Vorwärts (geradeaus) / rückwärts | linker Stick / Steuerkreuz ↑ ↓ | linker Stick / D-Pad ↑ ↓ | `W` `S` / ↑ ↓ |
| Lenken (zusammen mit vorwärts, im Stand drehen) | linker Stick / Steuerkreuz ← → | linker Stick / D-Pad ← → | `A` `D` / ← → |
| Kamera drehen | rechter Stick | rechter Stick | Maus (ins Bild klicken) oder `J L I K` |
| Springen | ✕ | A | `Leertaste` |
| Stampfen (in der Luft) | L2 / R2 | LT / RT | `Q` / `C` |
| Rolle / Hechtsprung | ○ | B | `Shift` |
| Schlag (halten + loslassen = Wirbel) | □ | X | `F` / linke Maustaste |
| Schild (halten) | △ | Y | `E` |
| Zu zweit: in der Blase zum anderen | L1 | LB | `Tab` |
| Kamera hinter Spidi | R1 | RB | `R` |
| Pause | Start | Start | `Esc` / `P` |

Standard ist die **Arcade-Lenkung** wie in einem Rennspiel: vorwärts läuft immer geradeaus in Blickrichtung,
links/rechts lenkt, die Kamera bleibt hinter Spidi. Unter *Steuerung* lässt sich auf die klassische,
kamerabezogene Lenkung umschalten.

**Zu zweit an einer Tastatur**: links `W A S D` und die Tasten der Tabelle, rechts:

| | Pfeiltasten-Seite | Ziffernblock |
| --- | --- | --- |
| Springen / Stampfen | `Enter` / `-` | `0` / `2` |
| Rolle | `Shift` rechts | `3` |
| Schlag / Schild | `,` / `.` | `1` / `5` |
| Blase / Kamera dahinter | `Rücktaste` / `O` | `Enter` / `4` |

Gamepads: zwei angeschlossen = eines pro Spieler, sonst teilen sich Gamepad und Tastatur auf (im Menü umstellbar).

Allein ist L1 / LB / `Tab` für die Zielerfassung ab Welt 3 reserviert. Stampfen liegt nicht auf `Strg`, weil `Strg`+`W` den
Browser-Tab schliessen würde. Im Menü: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B zurück.
Auf Handy und Tablet erscheinen Touch-Knöpfe (quer halten).

Die Lautstärke lässt sich im Hauptmenü und in der Pause einstellen. Wer den Tab oder die App wechselt, findet das Spiel
pausiert wieder.

## Entwicklerhilfen

- `?debug=1` – Debug-Overlay: FPS, Zustand von Spidi, Herzen, Münzen, Gegner, Boss, **Tuning- und Gegner-Regler
  live**, Kollisionsformen, Freiflug-Kamera (`F1`), „Unverwundbar“, „Zum nächsten Stern“. Alle Portale
  sind offen, in der Levelliste erscheint zusätzlich das Testgelände und die Musterstrasse der Spidi-Stadt. „Als JSON kopieren“ liefert die Werte für `shared/src/player/tuning.ts`.
- `?view=w1-l1` – die Kamera umkreist ein Level; `?view=w1-l1@star:secret` kreist über einem Objekt
  (`@redcoin:3`, `@enemy:0`, `@checkpoint:1` …), `?view=w1-l1@x,y,z` über einem Punkt.
- `npm run assets` – holt die Kenney-Modelle nach `client/public/cc0/` und misst sie aus
  (`-- --from ../spidi-race` kopiert sie aus einem Spidi-Race-Checkout).

## Levels bauen

Levels sind TypeScript-Dateien in `shared/src/levels/` (Format: `shared/src/levelSchema.ts`, Hilfen in `build.ts`).
Bausteine liegen auf einem 1-m-Raster: `['grass', x, y, z, drehung, { w, h, d }]` mit (x, y, z) als Ecke.
Levels mit Weg beschreiben ihr Gelände in `terrain`: Stützpunkte `[x, y, z, Breite]` für Wege, dazu Bäche und
Teiche (`terrain.ts`, Beispiel `w1-l4-alpweg.ts`). `T.at(s, seite)` liefert die Stelle nach `s` Metern Weg.
Häuser der Spidi-Stadt: `{ type: 'building', model: 'building-type-a', at: [x, y, z], rot: 1, variant: 3 }` (Modelle in
`shared/src/city/buildingPlans.ts`, `rot` 0 = Front nach +Z), Passanten: `{ type: 'walker', kind: 'adult', look: 4, path: [...] }`.
Beispiel: `citySample.ts`, im Browser `?view=stadt`.

![Musterstrasse](docs/stadt.jpg)

Nach jeder Änderung `npm test`: Die Tests prüfen das Format, ob jeder Stern und jede rote Münze erreichbar ist,
und ein Bot spielt jedes Level bis zum Ziel (`shared/src/levels/playthrough.test.ts` – Route anpassen, wenn sich
der Weg ändert).

## Release erstellen

Jede Version bekommt ein GitHub-Release mit Windows-Installer und APK. Beides baut `.github/workflows/apps.yml`, installiert
es (Windows, Android-Emulator) und startet ein Level.

1. Version in `package.json`, `client/`, `server/`, `shared/` und `desktop/package.json` samt beiden Lockfiles setzen, Abschnitt im
   `CHANGELOG.md` schreiben, nach `main` mergen.
2. Tag setzen: `git tag v0.9.0 && git push origin v0.9.0`. Der Abschnitt aus dem Changelog wird zum Release-Text.

Die APK ist mit einem festen Schlüssel signiert, der nur als Secret im Repo liegt (`ANDROID_KEYSTORE_BASE64`: PKCS12-Datei
mit Alias `spidi-run`, `ANDROID_KEYSTORE_PASSWORD`). Mit einem anderen Schlüssel lässt sich eine installierte App nicht
aktualisieren. Pull Requests an den Apps bauen nur zur Probe, die APK dann mit einem Wegwerf-Schlüssel.

Windows-App in der Entwicklung: `npm run build -w client`, dann in `desktop/` `npm ci` und `npm start`.

## Aufbau

```
shared/src/   Spiellogik ohne DOM: sim/ (60-Hz-Simulation, Sammeln, Kampf), physics/ (Rapier-Kapselung),
              player/ (Zustandsmaschine, tuning.ts, Eingaben), enemies/ (Gegner, Boss),
              levels/ (Burghof, Klötzchen-Wiese, Spidi-Stadt, Testgelände, Validierung, Erreichbarkeit), levelSchema.ts, blocks.ts, leaderboard.ts, progress.ts (Profile, Freischaltung)
client/src/   camera/ (Verfolgerkamera), input/ (Gamepad, Tastatur/Maus, Touch), render/ (Level, Gelände,
              Himmel, Objekte, Gegner, figures/ = Spielfiguren, skier/ = Skirennfahrer), ui/ (Menüs, Profile, HUD, Debug-Overlay, html.ts), audio/,
              game.ts (Spielschleife), playerView.ts (Figur, Kamera und HUD eines Spielers)
client/public/cc0/   Kenney-Modelle (CC0): Vorlage für die Kollisionsformen der Deko, nicht mehr angezeigt
scripts/      fetch-assets.mjs, footprints.mjs
desktop/      Windows-App (Electron): startet server/src/app.ts und zeigt das Spiel im Fenster
android/      Android-App: WebView mit dem gebauten Spiel, ohne Gradle (build.mjs), smoke.mjs = Probelauf
server/src/   app.ts (HTTP, Statik, CSP, Rangliste, Profile), leaderboard.ts, profiles.ts, jsonFile.ts (sicheres Speichern)
```

Die Simulation ist deterministisch (Rapier-Determinismus-Build, quantisierte Eingaben): gleiche Eingaben
ergeben überall denselben Zustand – Grundlage für Geister-Replays und Ranglisten-Prüfung.

## Lizenz

Code MIT, Grafik prozedural (Skirennfahrer aus Spidi Ski, Häuser und Passanten aus Spidi Race, beide MIT). Masse der Deko: Kenney Nature Kit (CC0, `client/public/cc0/CREDITS.md`). Spidi Run ist ein unabhängiges Fan-Projekt; Super Mario und Zelda sind Marken von Nintendo,
es besteht keine Verbindung zu Nintendo.
