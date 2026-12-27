# Spidi Run – Hinweise für Claude Code

## Projekt
3D-Jump-'n'-Run im Browser (Three.js, TypeScript, Vite, Rapier, Node). Schwesterprojekt von
Spidi Race (github.com/defendeggu/spidi-race) – gleicher Stil, gleiche Struktur. Konzept,
Roadmap und offene Punkte liegen im Obsidian-Vault: `~/Documents/Obsidian Vault/Claude/spidi-run/` (Regeln in
dessen CLAUDE.md). Solche Notizen nie im Repo ablegen.

## Befehle
- npm run dev        # Client :5173 + Server :8091
- npm test           # Vitest
- npm run typecheck
- npm run build
- Apps: desktop/ (Electron, eigenes package.json) und android/ (WebView, ohne Gradle), gebaut von .github/workflows/apps.yml

## Regeln
- Spiellogik gehört nach shared/, ohne DOM- oder Three.js-Import. Feste 60 Hz, deterministisch.
- Physik nur über shared/src/physics/world.ts (Rapier gekapselt, austauschbar).
- Alle Spielgefühl-Werte in shared/src/player/tuning.ts, keine Magic Numbers in der Logik.
- Levels sind Daten in shared/src/levels/. Nach jeder Leveländerung: npm test.
- Weg-Levels: Gelände in `terrain` (shared/src/levels/terrain.ts); Physik und Bild teilen sich die Dreiecke.
- Spielfiguren (client/src/render/figures/) unterscheiden sich nur im Aussehen, nie in Kollision oder Tempo.
- Der Referenz-Hash in shared/src/sim/sim.test.ts ändert sich bei jeder Physik-, Bewegungs- oder
  Testgelände-Änderung: bewusst mit `npx vitest run -u` erneuern (alte Replays werden ungültig).
- UI-Texte auf Deutsch (Schweizer Schreibweise: "ss" statt "ß"). HTML nur über html.ts (Escaping).
- Keine neuen Laufzeit-Abhängigkeiten ohne Rückfrage. Keine Assets aus dem Internet zur Laufzeit.
- Nur CC0-Assets (Kenney, ambientCG). Keine Marken/Figuren von Nintendo oder anderen.
- Vor jedem Commit: typecheck + test grün. CHANGELOG.md pflegen (SemVer).
- Jede Version wird mit Tag `vX.Y.Z` als GitHub-Release mit Windows-Installer und APK veröffentlicht (README, "Release erstellen").
  Die Version steht auch in desktop/package.json. Den Signaturschlüssel nie ins Repo legen.
- Neue Mechanik = Test in shared/ + Eintrag im Debug-Overlay (client/src/ui/debug.ts).
