import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Changes are written at most this often (ms). */
const SAVE_DELAY = 2000;

/** A JSON file with permanent data: written a moment after a change, atomically via a temp file. */
export class JsonFile {
  private saveTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private failed = false;

  constructor(
    readonly path: string,
    /** for messages, e.g. „Rangliste“ */
    private label: string,
    private data: () => unknown,
  ) {}

  /** Reads the file (or `fallback` if it does not exist); a broken file is kept as a copy before it gets overwritten. */
  read(fallback?: string): unknown {
    const source = existsSync(this.path) ? this.path : fallback && existsSync(fallback) ? fallback : null;
    if (!source) return null;
    try {
      return JSON.parse(readFileSync(source, 'utf8'));
    } catch (e) {
      console.error(`[${this.label}] ${source} konnte nicht gelesen werden:`, e);
      if (source === this.path) {
        try {
          copyFileSync(this.path, `${this.path}.defekt-${Date.now()}`);
        } catch (e2) {
          console.error(`[${this.label}] Sicherungskopie fehlgeschlagen:`, e2);
        }
      }
      return null;
    }
  }

  changed() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.writing = this.writing.then(() => this.write());
    }, SAVE_DELAY);
  }

  private async write() {
    try {
      await mkdir(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      await writeFile(tmp, JSON.stringify(this.data()));
      await rename(tmp, this.path);
      this.failed = false;
    } catch (e) {
      this.reportFailure(e);
    }
  }

  private reportFailure(e: unknown) {
    if (this.failed) return;
    this.failed = true;
    console.error(`[${this.label}] !!! Daten können NICHT gespeichert werden (${this.path}). Schreibrechte des Ordners prüfen.`, e);
  }

  /** Writes pending changes now (tests, shutdown). */
  async flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.writing = this.writing.then(() => this.write());
    }
    await this.writing;
  }

  /** Synchronous last-chance write when the process is being stopped. */
  flushSync() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.data()));
      renameSync(tmp, this.path);
    } catch (e) {
      this.reportFailure(e);
    }
  }
}
