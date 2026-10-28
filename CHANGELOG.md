# Changelog

Alle wichtigen Änderungen an Spidi Run. Versionen nach [SemVer](https://semver.org/lang/de/).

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
