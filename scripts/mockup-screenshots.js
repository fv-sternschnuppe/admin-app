/*
 * Screenshots eines Mockups erzeugen: jede <section class="screen" id="…"> hell und dunkel
 * (Druckvorlagen mit Klasse .a4 nur hell), Faktor 1,5.
 * Aufruf: node scripts/mockup-screenshots.js docs/mockups/g2-app-rahmen.html
 * Ergebnis: docs/mockups/<präfix>-<id>-hell.png / -dunkel.png
 */
import { chromium } from '@playwright/test';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const datei = process.argv[2];
if (!datei) {
  console.error('Aufruf: node scripts/mockup-screenshots.js <mockup.html>');
  process.exit(2);
}
const pfad = resolve(datei);
const praefix = basename(pfad, '.html').split('-')[0];
const browser = await chromium.launch();
for (const [name, schema] of /** @type {const} */ ([['hell', 'light'], ['dunkel', 'dark']])) {
  const seite = await browser.newPage({ colorScheme: schema, deviceScaleFactor: 1.5, viewport: { width: 1400, height: 900 } });
  await seite.goto(pathToFileURL(pfad).href);
  await seite.evaluate(t => { document.documentElement.dataset.theme = t; }, name);
  for (const screen of await seite.locator('section.screen').all()) {
    const id = await screen.getAttribute('id');
    if (name === 'dunkel' && (await screen.getAttribute('class'))?.includes('a4')) continue;
    const ziel = resolve(dirname(pfad), `${praefix}-${id}-${name}.png`);
    await screen.screenshot({ path: ziel });
    console.log(ziel);
  }
  await seite.close();
}
await browser.close();
