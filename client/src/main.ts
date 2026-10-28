import './style.css';
import './renderer';
import { initPhysics } from '@spidi/shared';
import { App } from './ui/app';
import { html, setHtml } from './ui/html';

const ui = document.getElementById('ui')!;
setHtml(ui, html`
  <div class="menu panel loading">
    <h1 class="logo">SPIDI<span>RUN</span></h1>
    <div class="hint">Lade Physik…</div>
  </div>`);

initPhysics()
  .then(() => new App())
  .catch((e) => {
    console.error(e);
    setHtml(ui, html`<div class="menu panel"><h2>Fehler</h2><p class="error">Die Physik (WebAssembly) konnte nicht geladen werden.</p></div>`);
  });
