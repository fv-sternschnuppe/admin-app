/*
 * Einstieg der App (in index.html als Modul eingebunden).
 */
import { h, render } from 'preact';
import { App } from './app.jsx';
import { anmeldungStarten, vereinLaden } from './core.js';

const ziel = document.getElementById('app');
if (ziel) render(h(App, null), ziel);
anmeldungStarten();
vereinLaden();
