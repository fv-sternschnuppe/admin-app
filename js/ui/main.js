/*
 * Einstieg der App (in index.html als Modul eingebunden).
 */
import { h, render } from 'preact';
import { Texte } from '../texte.js';
import { App } from './app.jsx';

document.title = Texte.titel;
const ziel = document.getElementById('app');
if (ziel) render(h(App, null), ziel);
