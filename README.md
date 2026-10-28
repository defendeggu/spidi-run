# Spidi Run 🏃

3D-Jump-'n'-Run im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race),
im gleichen Stil und mit der gleichen Technik: Three.js, TypeScript, Rapier-Physik, Gamepad (PlayStation & Xbox),
Touch, Docker und permanente Rangliste. Gameplay im Geist von *Super Mario 64* mit Elementen aus *Zelda*.

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md).

![Hauptmenü](docs/menu.png)

## Stand: Version 0.2.0 (Meilenstein M1)

Spidi läuft, springt und stampft durch das **Testgelände**, ein graues Level zum Ausprobieren des Spielgefühls:
Treppen, Lücken, Rampen, Wände und bewegliche Plattformen. Welten, Sammelobjekte und Gegner folgen ab M2.

| | |
| --- | --- |
| ![Testgelände von oben](docs/testgelaende.png) | ![Debug-Overlay mit Kollisionsformen](docs/debug-overlay.png) |

**Bewegungen**: Laufen und Rennen (analog), Sprung (kurz = niedrig, halten = hoch), Doppel- und Dreifachsprung
(direkt nach der Landung wieder springen), Stampfer in der Luft, Rolle am Boden, Hechtsprung in der Luft.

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
| Kamera hinter Spidi | R1 | RB | `R` |
| Pause | Start | Start | `Esc` / `P` |

Angriff (□ / X / `F`), Gegenstand (△ / Y / `E`) und Zielerfassung (L1 / LB / `Tab`) sind belegt und
bekommen ihre Funktion in späteren Meilensteinen. Stampfen liegt nicht auf `Strg`, weil `Strg`+`W` den
Browser-Tab schliessen würde. Im Menü: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B zurück.
Auf Handy und Tablet erscheinen Touch-Knöpfe (quer halten).

## Entwicklerhilfen

- `?debug=1` – Debug-Overlay: FPS, Zustand von Spidi, **Tuning-Regler live**, Kollisionsformen, Freiflug-Kamera (`F1`).
  „Als JSON kopieren“ liefert die Werte für `shared/src/player/tuning.ts`.
- `?view=test` – Kameraflug über das Testgelände; `?view=test@x,y,z` kreist über einem Punkt.

## Aufbau

```
shared/src/   Spiellogik ohne DOM: sim/ (60-Hz-Simulation), physics/ (Rapier-Kapselung),
              player/ (Zustandsmaschine, tuning.ts, Eingaben), levels/ (Testgelände), leaderboard.ts
client/src/   camera/ (Verfolgerkamera), input/ (Gamepad, Tastatur/Maus, Touch), render/ (Level, Spidi),
              ui/ (Menüs, Debug-Overlay, html.ts), audio/, game.ts (Spielschleife)
server/src/   app.ts (HTTP, Statik, CSP, Rangliste), leaderboard.ts
```

Die Simulation ist deterministisch (Rapier-Determinismus-Build, quantisierte Eingaben): gleiche Eingaben
ergeben überall denselben Zustand – Grundlage für Geister-Replays und Ranglisten-Prüfung.

## Lizenz

Code MIT. Spidi Run ist ein unabhängiges Fan-Projekt; Super Mario und Zelda sind Marken von Nintendo,
es besteht keine Verbindung zu Nintendo.
