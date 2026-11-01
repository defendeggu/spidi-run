# Spidi Run 🏃

3D-Jump-'n'-Run im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race),
im gleichen Stil und mit der gleichen Technik: Three.js, TypeScript, Rapier-Physik, Gamepad (PlayStation & Xbox),
Touch, Docker und permanente Rangliste. Gameplay im Geist von *Super Mario 64* mit Elementen aus *Zelda*.

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md).

![Hauptmenü](docs/menu.png)

## Stand: Version 0.4.0 (Meilensteine M2 und M3)

**Welt 1 „Klötzchen-Wiese“** ist spielbar: drei Levels und der Boss.

| Level | Inhalt |
| --- | --- |
| Inselsprung | Schwebende Inseln, Brücke, Feder zu den Wolken, bewegliche Plattform, Rampe zum Ziel |
| Brückenweg | Lange Brücke, Holzstufen, Stachler und Schützen, Geheiminsel unter der Brücke |
| Wolkenturm | Spirale aus Baumstümpfen um einen Riesenstumpf, Wolkenpfad zur Wolkeninsel |
| Königshügel | Boss **König Wackler** auf der Baumstumpf-Arena |

Jedes Level hat 4 Sterne: Ziel, 100 Münzen, 8 rote Münzen und einen geheimen Stern. Dazu Herzen (3, Abgrund
kostet eines, ohne Herzen zurück zum Checkpoint), Kisten, Federn und Checkpoints. Die Zeitjagd trägt Zeiten in
die Rangliste ein.

| | |
| --- | --- |
| ![Inselsprung von oben](docs/inselsprung.png) | ![Wolkenturm von oben](docs/wolkenturm.png) |
| ![König Wackler](docs/koenig-wackler.png) | ![Testgelände von oben](docs/testgelaende.png) |

**Bewegungen**: Laufen und Rennen (analog), Sprung (kurz = niedrig, halten = hoch), Doppel- und Dreifachsprung
(direkt nach der Landung wieder springen), Stampfer in der Luft, Rolle am Boden, Hechtsprung in der Luft.

**Kampf**: Schlag, Wirbelattacke (Schlag halten und loslassen), Schild (blockt, wirft Schüsse zurück), Draufspringen.

**Gegner**: Wackler (draufspringen oder schlagen), Stachler (nur schlagen), Hüpfer (draufspringen), Schütze
(Schild hoch, der Schuss fliegt zurück). König Wackler: über die Schockwellen springen, wenn er benommen sitzt
auf den Kopf springen und stampfen – dreimal.

## Starten

```bash
docker compose up -d --build
# → http://localhost:8091   (anderer Port: SPIDI_RUN_PORT=9000 docker compose up -d)
```

Entwicklung (Node 22):

```bash
npm install
npm run dev        # Client http://localhost:5173 (+ Server :8091)
npm test           # Vitest
npm run typecheck
npm run build      # danach: npm start → http://localhost:8091
```

## Steuerung

| Aktion | PlayStation | Xbox | Tastatur / Maus |
| --- | --- | --- | --- |
| Bewegen | linker Stick / Steuerkreuz | linker Stick / D-Pad | `W A S D` / Pfeiltasten |
| Kamera drehen | rechter Stick | rechter Stick | Maus (ins Bild klicken) oder `J L I K` |
| Springen | ✕ | A | `Leertaste` |
| Stampfen (in der Luft) | L2 / R2 | LT / RT | `Q` / `C` |
| Rolle / Hechtsprung | ○ | B | `Shift` |
| Schlag (halten + loslassen = Wirbel) | □ | X | `F` / linke Maustaste |
| Schild (halten) | △ | Y | `E` |
| Kamera hinter Spidi | R1 | RB | `R` |
| Pause | Start | Start | `Esc` / `P` |

Zielerfassung (L1 / LB / `Tab`) ist belegt und bekommt ihre Funktion in Welt 3. Stampfen liegt nicht auf `Strg`, weil `Strg`+`W` den
Browser-Tab schliessen würde. Im Menü: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B zurück.
Auf Handy und Tablet erscheinen Touch-Knöpfe (quer halten).

## Entwicklerhilfen

- `?debug=1` – Debug-Overlay: FPS, Zustand von Spidi, Herzen, Münzen, Gegner, Boss, **Tuning- und Gegner-Regler
  live**, Kollisionsformen, Freiflug-Kamera (`F1`), „Unverwundbar“, „Zum nächsten Stern“. In der Levelauswahl
  erscheint zusätzlich das Testgelände. „Als JSON kopieren“ liefert die Werte für `shared/src/player/tuning.ts`.
- `?view=w1-l1` – die Kamera umkreist ein Level; `?view=w1-l1@star:secret` kreist über einem Objekt
  (`@redcoin:3`, `@enemy:0`, `@checkpoint:1` …), `?view=w1-l1@x,y,z` über einem Punkt.
- `npm run assets` – holt die Kenney-Modelle nach `client/public/cc0/` und misst sie aus
  (`-- --from ../spidi-race` kopiert sie aus einem Spidi-Race-Checkout).

## Levels bauen

Levels sind TypeScript-Dateien in `shared/src/levels/` (Format: `shared/src/levelSchema.ts`, Hilfen in `build.ts`).
Bausteine liegen auf einem 1-m-Raster: `['grass', x, y, z, drehung, { w, h, d }]` mit (x, y, z) als Ecke.
Nach jeder Änderung `npm test`: Die Tests prüfen das Format, ob jeder Stern und jede rote Münze erreichbar ist,
und ein Bot spielt jedes Level bis zum Ziel (`shared/src/levels/playthrough.test.ts` – Route anpassen, wenn sich
der Weg ändert).

## Aufbau

```
shared/src/   Spiellogik ohne DOM: sim/ (60-Hz-Simulation, Sammeln, Kampf), physics/ (Rapier-Kapselung),
              player/ (Zustandsmaschine, tuning.ts, Eingaben), enemies/ (Gegner, Boss),
              levels/ (Welt 1, Testgelände, Validierung, Erreichbarkeit), levelSchema.ts, blocks.ts, leaderboard.ts
client/src/   camera/ (Verfolgerkamera), input/ (Gamepad, Tastatur/Maus, Touch), render/ (Level, Objekte,
              Gegner, Spidi), ui/ (Menüs, HUD, Debug-Overlay, html.ts), audio/, game.ts (Spielschleife)
client/public/cc0/   Kenney-Modelle (CC0, siehe CREDITS.md)
scripts/      fetch-assets.mjs, footprints.mjs
server/src/   app.ts (HTTP, Statik, CSP, Rangliste), leaderboard.ts
```

Die Simulation ist deterministisch (Rapier-Determinismus-Build, quantisierte Eingaben): gleiche Eingaben
ergeben überall denselben Zustand – Grundlage für Geister-Replays und Ranglisten-Prüfung.

## Lizenz

Code MIT. Modelle: Kenney Nature Kit (CC0, `client/public/cc0/CREDITS.md`). Spidi Run ist ein unabhängiges Fan-Projekt; Super Mario und Zelda sind Marken von Nintendo,
es besteht keine Verbindung zu Nintendo.
