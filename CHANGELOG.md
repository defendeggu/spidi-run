# Changelog

Alle wichtigen Änderungen an Spidi Run. Versionen nach [SemVer](https://semver.org/lang/de/).

## [Unreleased]

## [0.12.0] – 2027-01-01 · Rennfahrerhelm

### Neu
- **Rennfahrerhelm für Spidi** aus Spidi Race, blau mit Zielflaggen-Streifen: für zehn Parkfelder in der Übungsstadt. Anziehen unter *Figur*, nur mit Docker und verbundenem Spidi Hub.

### Behoben
- Auf langsamen Geräten fehlte Spidi im Hauptmenü der Körper, zu sehen waren nur die Füsse.

### Intern
- Android-Probelauf: Nach dem ersten Bild macht die App zwischen zwei Bildern eine Pause. Das Abbild kommt neu ohne Google-Dienste, und ein abgebrochener Download wird wiederholt. Ohne Grafikkarte war der Emulator sonst so ausgelastet, dass Android die App für abgestürzt hielt.

## [0.11.0] – 2027-01-01 · Verbindung zum Spidi Hub

### Neu
- **Verbindung zum Spidi Hub**, freiwillig und nur mit Docker (`SPIDI_HUB_URL` und `SPIDI_HUB_KEY`): Der Server meldet Sterne, geschaffte Levels und besiegte Bosse. Ohne Hub ändert sich nichts.
- **Extras für Spidi** aus Spidi Islands: ein **Inselmuster** in Türkis und Sand für 15 Sterne und ein **Strohhut** für zwei geschaffte Inselwelten. Anziehen unter *Figur*. Sie ändern nur das Aussehen.
- **Spidi-Badges** über alle Spiele stehen im Profil, der Lieblings-Badge neben dem Namen.

## [0.10.0] – 2027-01-01 · Spidi ist die rote Kugel

### Neu
- **Update-Knopf in den Credits**, wie in allen Spidi-Spielen: Er sucht bei GitHub nach der neuesten Version, aber nur auf Knopfdruck. Windows lädt den Installer, prüft die Prüfsumme, installiert und startet neu. Android bietet die neue APK an. Mit Docker aktualisiert er den Server, geschützt mit einem Passwort, einmal einrichten mit `scripts/update-docker.sh install`.

### Geändert
- **Spidi ist jetzt in allen Spidi-Spielen die rote Kugel.** Sie heisst hier nicht mehr «Kugel», sondern «Spidi», und ist die Standardfigur.
- Der Skirennfahrer im Käse-Dress heisst neu **Cheesy** und bleibt wählbar. Profile, die ihn gewählt haben, behalten ihn.
- App-Symbol für Windows und Android mit der roten Kugel.
- **Der Server antwortet nur noch im Heimnetz**, denn er kennt die Namen der Profile. Besucher aus dem Internet bekommen eine Absage. Der Docker-Port ist nur noch über IPv4 offen.

### Intern
- Die Personen der Stadt kommen neu als Kopie aus dem Spidi Kit (`client/src/kit/`), der Sammlung der gemeinsamen Modelle aller Spidi-Spiele. Am Aussehen ändert sich nichts. `npm run kit:check` prüft die Kopien, auch in der CI.

## [0.9.0] – 2026-12-27 · Spidi-Stadt, Windows- und Android-App

### Neu
- **Spidi-Stadt**, die zweite Welt mit drei Levels zu je 4 Sternen und einem Boss:
  - **Altstadt-Dächer**: über Treppen und Dächer, an Wäscheleinen vorbei, zur Kirche. Wer fällt, landet auf der Strasse und klettert wieder hoch.
  - **Grossbaustelle**: Rohbau, Container, Stahlträger und schwebende Kranhaken, ebenfalls ohne Abgrund.
  - **Hafenrundfahrt**: Stege, Boote und ein Frachter bis zum Leuchtturm. Hier kann man ins Wasser fallen.
  - **Baggergrube** mit dem Boss **Bagger**: Er nimmt Anlauf und kracht in die Absperrung. Dann auf sein Dach springen und stampfen, dreimal.
- Vier neue Portale im Burghof (ab 5, 6, 7 und 12 Sternen). Zeitjagd und Levelliste haben einen Umschalter für die Welt.
- **Windows-App**: Installer mit Spiel und Server in einem eigenen Fenster.
- **Android-App** (APK, ab Android 7): das ganze Spiel ohne Internet. Profile und Bestzeiten bleiben auf dem Gerät, die gemeinsame Rangliste fehlt dort noch.
- Jede Version erscheint ab jetzt als GitHub-Release mit beiden Dateien.
- Für Levelbauer: Bausteine Asphalt, Pflaster, Beton, Stahlträger, Container und Schiffsrumpf, Plattformen als Kranhaken oder Boot, Laternen, Wäscheleinen, Hütchen, Leuchtturm, Wasser und unsichtbare Levelgrenzen.
- Debug-Overlay: Name des Bosses, Regler für den Bagger.

### Behoben
- Einstöckige Geschäftshäuser hatten Fenster über dem Dach.

## [0.8.0] – 2026-12-26 · Lautstärke, dynamische Auflösung, Bausteine für die Stadt

### Neu
- **Lautstärke** im Hauptmenü und in der Pause: Aus, Leise, Normal, Laut. Die Wahl bleibt gespeichert.
- Wechselt man den Tab oder die App, pausiert das Spiel von selbst.
- **Dynamische Auflösung** (aus Spidi Ski): Fällt die Bildrate unter das Ziel (60, bei Grafik *Niedrig* 30 Bilder pro Sekunde), sinkt die Auflösung in Schritten auf bis zu 60 % und steigt wieder, sobald Luft da ist. Menüs und Anzeigen bleiben scharf. Debug-Overlay: aktuelle Auflösung.
- **Bausteine für die Spidi-Stadt** (aus Spidi Race): 21 Einfamilienhäuser, 11 Geschäftshäuser, Altstadt- und Backsteinhäuser, Kirche, Hochhäuser und Spital, dazu Passanten, Kinder, Hunde, Kinderwagen, Polizei, Feuerwehr und Ärzte.
  - Neue Objekte im Level-Format: `building` (Modell, Drehung, Farbe) und `walker` (Weg, Aussehen). Die Validierung meldet unbekannte und überlappende Häuser und Wege durch Wände.
  - Kollision aus denselben Plänen wie die Modelle: Flachdächer, Schrägdächer, Balkone, Vordächer und Markisen tragen Spidi. Passanten sind Kulisse und weichen aus.
  - **Musterstrasse** zum Ausprobieren: mit `?debug=1` in der Levelliste oder mit `?view=stadt`. Die Welt selbst folgt später.
  - Debug-Overlay: Anzahl Gebäude und Passanten.

### Behoben
- Splitscreen: Fällt ein Gamepad kurz aus, behält das andere seinen Platz. Vorher rückte es nach und steuerte die falsche Figur. Das ausgefallene kommt an seinen Platz zurück, ein Ersatz-Gamepad übernimmt den freien (`client/src/input/padSlots.ts`, aus Spidi Ski). Neu verteilt wird im Hauptmenü und unter *Zu zweit*.
- Server: Abgebrochene Downloads liessen Dateien offen. Nach genügend Abbrüchen konnte das den Server zum Absturz bringen.
- Server: Fehlende Dateien unter `/assets/` geben jetzt 404 statt der Startseite. Ein alter Tab lud nach einem Update sonst HTML statt JavaScript.

### Geändert
- Entwicklungswerkzeuge aktualisiert: concurrently 10, vitest 5.1, tsx, fflate, `@types/node`.

## [0.7.1] – 2026-12-26 · Abhängigkeiten

### Sicherheit
- Vite 8.3.5 → 8.4.6: schliesst eine kritische Lücke im Entwicklungsserver ([GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)). Betroffen war nur `npm run dev`, nicht der Docker-Container.

### Geändert
- Three.js 0.170 → 0.188 (wie Spidi Race). `PCFSoftShadowMap` gibt es nicht mehr, die Schatten nutzen jetzt `PCFShadowMap`.
- Dependabot schlägt wöchentlich Updates für npm, GitHub Actions und das Docker-Image vor. TypeScript, `@types/node` und Node wechseln die Hauptversion weiterhin nur von Hand.

## [0.7.0] – 2026-12-26 · Profile und Burghof

### Neu
- **Profile** (Hauptmenü → *Wer spielt?*): Jedes Kind hat Name, Farbe, eigene Sterne und Bestzeiten; Figur und Hilfemodus merkt sich das Profil. Anlegen, ändern, löschen. Zu zweit sammelt ihr zusammen in ein Profil.
- Profile liegen auf dem Server (`data/profiles.json`) und sind auf allen Geräten im Heimnetz gleich. Ohne Verbindung geht alles auf dem Gerät weiter und wird später abgeglichen; zwei Spielstände werden zusammengeführt, Sterne gehen dabei nie verloren.
- Bisherige Sterne eines Geräts übernimmt das erste neue Profil, das dort angelegt wird.
- **Burghof**: Das Abenteuer beginnt in einem begehbaren Burghof mit Brunnen, Marktständen, Kletterecke und Schildern zum Üben. Passieren kann dort nichts.
- **Portale** zu jedem Level: Sie zeigen Name und Sterne, orange = neu, blau = geschafft, Gitter = noch geschlossen. Der Leuchtpfeil im Hilfemodus zeigt auf das nächste offene Portal.
- **Freischaltung** nach Sternen: 0, 1, 2, 3, 4 für die Levels, 7 für König Wackler. Schon gespielte Levels bleiben offen, die Zeitjagd hat immer alle Levels offen.
- Sternzähler im Burghof; das Ergebnis meldet neu geöffnete Portale. Pausenmenü: *Zum Burghof*, im Burghof *Levelliste* und *Hilfemodus*.
- Der Skirennfahrer trägt die Farbe des Profils.
- Server: `/api/profiles` (GET, PUT, DELETE) mit Prüfung und Begrenzung der Anfragen; Level-Art `hub`, Objekt `portal`, runder Baustein `tower`; Debug-Overlay: Portale. `?view=hub` zeigt den Burghof.

### Geändert
- „Abenteuer“ führt in den Burghof statt in die Levelauswahl; den Hilfemodus schaltet dort das Pausenmenü um.
- Ranglisten- und Profildatei werden über den gleichen, ausfallsicheren Speicher geschrieben (`server/src/jsonFile.ts`).

### Unverändert
- Bewegung und Levels sind gleich geblieben (Referenz-Hash gleich).

## [0.6.0] – 2026-12-26 · Hilfemodus und Splitscreen

### Neu
- **Zu zweit** (Hauptmenü): Abenteuer oder Zeitjagd auf geteiltem Bildschirm. Beide spielen im gleichen Level, Münzen, Sterne und Checkpoints zählen gemeinsam, Herzen hat jeder selbst.
- Pro Spieler wählbar: Figur, Eingabegerät (Gamepad 1/2, linke oder rechte Tastaturhälfte) und Hilfemodus.
- **Blase zum anderen** (L1 / LB / `Tab`, rechts an der Tastatur `Rücktaste`): Wer zurückbleibt, fliegt zum sicheren Boden beim Partner. Bei grossem Abstand erscheint ein Hinweis.
- Zweite Tastaturbelegung mit Pfeiltasten oder Ziffernblock, siehe *Steuerung*.
- **Hilfemodus** pro Spieler: 6 Herzen, eine Blase rettet ohne Herzverlust aus dem Abgrund, Gegner und Boss sind auf 60 % verlangsamt, ein Leuchtpfeil zeigt den Weg zum Ziel oder Boss.
- Rangliste: Zeiten im Hilfemodus gehen in die Wertung „Hilfemodus“ des Levels (nicht für Bosse), Zeiten zu zweit erscheinen mit Modus „Splitscreen“. Im Hilfemodus gibt es keine Medaille und keine persönliche Bestzeit, Sterne zählen normal.
- Wegsuche `RouteMap` (`shared/src/levels/route.ts`) auf den Flächen des Erreichbarkeitstests, bevorzugt einfache Wege.
- Werte `assistMaxHealth`, `assistEnemyPace`, `bubble…` in `tuning.ts`; Debug-Overlay: Hilfemodus pro Spieler, Blase, Pfeilziel, Zustand von Spieler 2.
- Tests für Hilfemodus, Blase, Koop, Wegsuche und Geräte. Ein Bot, der nur dem Pfeil folgt und bei Hindernissen springt, beendet den Alpweg.

### Geändert
- `game.ts` aufgeteilt: Figur, Kamera, HUD und Töne eines Spielers liegen in `playerView.ts`.

### Unverändert
- Allein ohne Hilfemodus verhält sich die Simulation wie bisher (Referenz-Hash gleich).

## [0.5.0] – 2026-12-26 · Wege, Figuren und neue Grafik

### Neu
- **Levels mit Weg**, ohne Abgrund: „Alpweg“ (`w1-l4`, erstes Level) mit Bach, Teich und Lichtung und „Bachtobel“ (`w1-l5`) mit Weggabelung, Brücken und Bachlauf. Böschungen und eine unsichtbare Wand halten die Figur auf dem Weg.
- Gelände im Level-Format: `terrain` mit Wegen, Bächen und Teichen (`shared/src/levels/terrain.ts`), Physik als Dreiecksnetz, Hilfen `trailCoins`, `crossing`, `fallenLog`.
- **Sechs Spielfiguren** zur Wahl (Hauptmenü → *Figur*): Spidi als Skirennfahrer im Käse-Dress aus Spidi Ski (Standard), Murmeli, Lotti, Blechbert, Flöckli und die bisherige Kugel. Unterschiede nur im Aussehen, Kollision und Bewegung sind gleich.
- **Arcade-Lenkung** (Standard) wie in einem Rennspiel: vorwärts läuft immer geradeaus in Blickrichtung, links/rechts lenkt (allein: Drehen im Stand), zurück läuft rückwärts mit halbem Tempo. Gilt für Tastatur, Gamepad und Touch; Rolle und Hechtsprung gehen in Blickrichtung. Die Kamera bleibt hinter Spidi (rechter Stick / Maus schauen kurz umher).
- Umschalten unter *Steuerung*: „Lenkung: Arcade“ oder „zur Kamera“ (bisheriges Verhalten).
- Simulation: Eingabe-Flag `BTN.steer` mit `makeSteerInput(lenken, gas)`; Werte `steerRate`, `steerAir`, `steerRoll`, `steerDive`, `reverseFactor` in `tuning.ts`, im Debug-Overlay einstellbar, dort auch Lenkart und Blickrichtung.
- Diagonale am runden Stick zählt bei Arcade-Lenkung als volles Gas plus volles Lenken.
- Tests: geradeaus, Drehen im Stand, Kreis mit vollem Tempo, rückwärts, Rolle in Blickrichtung, Verfolgerkamera.

### Geändert
- **Grafik neu**: Oberflächen mit Relief (Gras, Erde, Fels, Kies, Mauerwerk, Holz, Rinde), Inseln mit überhängendem Gras und Felsunterseite, Bäume und Pflanzen mit Blättern, die sich im Wind bewegen, Wasser, Himmel mit Wolken, Bergen und Nebelmeer, Spiegelungen und neue Tonwerte.
- Münzen, Sterne, Kisten, Federn, Fahnen, Schilder, Gegner und König Wackler neu modelliert; die Boss-Arena ist jetzt ein runder Grashügel.
- Bäume, Felsen und Pilze entstehen im Browser statt aus den Kenney-Dateien; die Kollisionsformen sind gleich geblieben.
- Reihenfolge in Welt 1: Alpweg, Inselsprung, Bachtobel, Brückenweg, Wolkenturm, Königshügel.

### Behoben
- Menüs, die höher als das Fenster sind, werden oben nicht mehr abgeschnitten.

### Unverändert
- Kamerabezogene Eingaben ergeben denselben Zustand wie bisher (Referenz-Hash gleich).

## [0.4.0] – 2026-11-01 · M3 Gegner, Kampf, Boss

### Neu
- Gegner als deterministische Zustandsmaschinen (`shared/src/enemies/`): **Wackler** (patrouilliert, verfolgt Spidi auf seinem Weg), **Stachler** (Stacheln oben: nur Schlag), **Hüpfer** (springt Spidi an, Schlag betäubt nur), **Schütze** (dreht sich zu Spidi, schiesst).
- Kampf: **Schlag** (□ / X / `F`), **Wirbelattacke** (Schlag halten und loslassen), **Schild** (△ / Y / `E` halten: blockt und wirft Schüsse von vorn zurück), Draufspringen mit Abprallen (gehalten = höher), Stampfen besiegt Gegner.
- Treffer: Rückstoss, −1 Herz, 1,5 s Unverwundbarkeit mit Blinken.
- Boss **König Wackler** in 3 Phasen: läuft auf Spidi zu, springt und schlägt eine Schockwelle (überspringen!), sitzt danach benommen da – Stampfen auf den Kopf trifft. Phase 2 ruft zwei Wackler, Phase 3 springt doppelt. Nach dem Sieg erscheint der Bossstern.
- Boss-Level „Königshügel“ (`w1-boss`), Rangliste `boss:w1-boss` mit Mindestzeit aus Weg + kürzestem Kampf.
- Alle Gegner- und Bosswerte in `tuning.ts` (`EnemyTuning`), im Debug-Overlay unter „Gegner“ einstellbar.
- Debug-Overlay: Herzen, Kampfzustand, Münzen, Sterne, Gegner, Bosszustand; „Unverwundbar“, „Herzen voll“, „Zum Checkpoint“, „Zum nächsten Stern“.
- Prozedurale Gegner- und Bossfiguren, Schwert und Schild an Spidi, Synth-Sounds für Kampf und Boss, Kamerawackeln bei der Schockwelle.
- Tests: Gegnerverhalten, Draufspringen/Schlag/Wirbel, Schild reflektiert, Boss in 3 Phasen besiegbar, Schockwelle.

## [0.3.0] – 2026-11-01 · M2 Level-Format und erste Welt

### Neu
- Level-Format nach Konzept Kap. 8 (`shared/src/levelSchema.ts`): Raster-Bausteine `[Art, x, y, z, Drehung, Grösse]` plus Entitäten (Münzen, rote Münzen, Sterne, Herzen, Checkpoints, Federn, Kisten, bewegliche Plattformen, Schilder, Deko, Gegner, Boss). Das Testgelände ist ins neue Format überführt.
- Baustein-Katalog `shared/src/blocks.ts` (Gras, Erde, Stein, Holz, Wolke, Rampen, Baumstümpfe) und Deko aus dem **Kenney Nature Kit**; `scripts/fetch-assets.mjs` + `scripts/footprints.mjs` (`npm run assets`) erzeugen `client/public/cc0/` und `shared/src/blockFootprints.ts`.
- Level-Builder mit `InstancedMesh` pro Baustein-Look, prozedurale Wiesen-Texturen, Himmel pro Welt.
- Sammeln: Münzen (10 heilen ½ Herz, 100 geben einen Stern), 8 rote Münzen (lassen einen Stern erscheinen), Spidi-Sterne, Herzen; Checkpoints; Federn; Kisten (Stampfen oder Schlag); 3 Herzen, Abgrund kostet ein Herz, ohne Herzen zurück zum Checkpoint.
- **Welt 1 „Klötzchen-Wiese“**: „Inselsprung“, „Brückenweg“, „Wolkenturm“ – je 4 Sterne (Ziel, 100 Münzen, 8 rote Münzen, geheim).
- HUD (Herzen, Münzen, rote Münzen, Sterne, Zeit, Meldungen), Levelauswahl für Abenteuer und Zeitjagd, Ergebnis mit Medaille und Ranglisten-Eintrag (`level:<id>` und `level:<id>:any`), Fortschritt lokal im Browser.
- Rangliste mit den echten Levels; `minTimeMs` kommt aus dem Erreichbarkeitstest.
- `?view=<level>` umkreist das ganze Level, `?view=<level>@star:secret` (bzw. `@<typ>:<nr>`) ein Objekt.
- Tests: Validierung (Katalog, Überlappung, Spawn, Münzen, Sterne), Erreichbarkeit aller Sterne/roten Münzen/Checkpoints, **Replay-Bot**, der jedes Level in der echten Simulation bis zum Ziel spielt, Spielmechanik (Sammeln, Herzen, Checkpoint, Feder, Kiste).

### Behoben
- Auf beweglichen Plattformen blieb Spidi an der Kante hängen und konnte nicht darauf laufen (Rapier-Kinematik). Plattformen sind jetzt körperlose, direkt verschobene Collider.

### Geändert
- Referenz-Hash der Simulation erneuert (Zustand enthält jetzt Herzen, Sammelobjekte und Gegner).

## [0.2.0] – 2026-10-28 · M1 Bewegung und Kamera im Graulevel

### Neu
- Physik mit Rapier (deterministischer Build), gekapselt in `shared/src/physics/world.ts`; Kinematic Character Controller mit Stufen (0,35 m), max. Steigung 45°, Snap-to-Ground.
- Bewegungs-Zustandsmaschine (`shared/src/player/player.ts`): Laufen/Rennen (analog), Sprung mit variabler Höhe, Doppel- und Dreifachsprung, Coyote Time, Sprungpuffer, Stampfer, Rolle, Hechtsprung. Alle Werte in `tuning.ts` (Startwerte aus Konzept 3.3).
- Simulation mit fester Rate 60 Hz (`shared/src/sim/sim.ts`), Eingaben quantisiert (8 Bit), Zustands-Hash für Determinismus.
- Bewegliche Plattformen nehmen Spidi mit; Fall in den Abgrund bringt Spidi zum letzten sicheren Boden zurück.
- Testgelände: Treppen (0,3 m gehen, 0,6 m springen), Lücken 2–5 m, Rampen 20°/40°/55°, Mauer, hohe Wände, Fahr- und Liftplattform, Hinweisschilder.
- Verfolgerkamera mit Feder-Dämpfung, Auto-Follow, „Kamera hinter Spidi“ (R1/R), Kollision mit Wänden; Maus (Pointer Lock), rechter Stick, Tasten J L I K.
- Spidi als prozedurale Figur mit Lauf-Animation, Squash & Stretch, Salto beim Dreifachsprung; Blob-Schatten; Echtzeitschatten bei Grafik Hoch.
- Debug-Overlay (`?debug=1`): FPS, Zustand, Tuning-Regler live, Kollisionsformen, Freiflug-Kamera (F1).
- Level-Abflug `?view=test` und `?view=test@x,y,z`.
- Touch-Steuerung: virtueller Stick, Kamera wischen, Knöpfe Sprung/Schlag/Rolle/Item/Stampfen.
- Synth-Sounds für Sprung, Landung, Stampfen, Rolle, Respawn, Menü.
- Tests: Bewegung (Höhen, Tempo, Coyote, Puffer, Treppen, Rampen, Tunneln bei 25 m/s, Plattform, Respawn), Determinismus inkl. Referenz-Hash, Kamera.

## [0.1.0] – 2026-10-28 · M0 Gerüst

### Neu
- Monorepo `shared/ client/ server/` wie Spidi Race (TypeScript strict, Vite, Vitest, Node 22).
- Übernommen aus Spidi Race: `html.ts` (escapende Templates), Gamepad-Erkennung (Standard, DualShock 3 roh, Logitech Chillstream, Xbox roh), Renderer mit Grafikstufen, Menü-Stil, Server (`app.ts` mit Statik, ETag/gzip, CSP, Health, Rate-Limit), Rangliste mit Plausibilitätsprüfung, Docker (zweistufig, read-only, User `node`, 512 MB), CI.
- Gamepad-Belegung für Spidi Run (✕ Sprung, □ Angriff, ○ Rolle, △ Item, L2/R2 Stampfen, L1 Zielerfassung, R1 Kamera).
- Hauptmenü „Abenteuer“, „Zeitjagd“, „Rangliste“, „Steuerung“, „Credits“, Grafik Auto/Hoch/Niedrig; Navigation mit Gamepad (Steuerkreuz, ✕/A, ○/B) und Pfeiltasten.
- Steuerung-Einstellungen: Kamera-Tempo, toter Bereich des Sticks, Kamera-Y invertierbar.
- Rangliste nach Konzept 6.3 (`level:<id>`, `:any`, `:assist`, `boss:`, `world:`), Abweisung unter `minTimeMs`.
- CSP mit `wasm-unsafe-eval` für Rapier, Port 8091.
