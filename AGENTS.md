# AGENTS.md

## Arbeitsweise und strategische Grundlage

- Nur die für die Änderung relevanten Dateien und Dokumente lesen. Bestehende Muster dort prüfen, wo neue Struktur, neues Verhalten oder neue Gestaltung eingeführt wird.
- Vor Änderungen an Positionierung, Informationsarchitektur, zentralen Botschaften, Designrichtung oder Nutzerführung [`docs/positionierung-und-website-strategie.md`](docs/positionierung-und-website-strategie.md) vollständig lesen.
- Bei begrenzten Änderungen innerhalb einer bestehenden Seite genügt die Prüfung der relevanten Strategieabschnitte und der Leitplanken in dieser Datei.
- Vor visuellen Systemänderungen zusätzlich [`docs/corporate-design-web.md`](docs/corporate-design-web.md) vollständig lesen. Bei Änderungen mit bestehenden Komponenten genügt die Prüfung der betroffenen Tokens und Komponenten.

Dieses Dokument ist die verbindliche Zusammenfassung der bestätigten Zielgruppen, Fit-Kriterien, pädagogischen Aussagen, Arbeitgeberpositionierung, Designrichtung und offenen Entscheidungen. Bei Widersprüchen nicht stillschweigend neu interpretieren, sondern die Abweichung sichtbar machen und klären.

## Unverrückbare Leitplanken

- Das Kind und seine eigenständige Entwicklung stehen im Mittelpunkt.
- Kindergarten und Schule bilden einen gemeinsamen Weg bis zur 10. Klasse.
- Die Gemeinschaftsprinzipien gehören unter **Gemeinschaft**, nicht unter **Montessori**.
- Prinzipien sind Entscheidungsprinzipien für Menschen mit Verantwortung, keine allgemeinen Markenwerte.
- Die Website optimiert auf passende Familien und Pädagog:innen, nicht auf maximale Anfragezahl.
- Montessori wird als Freiheit innerhalb klarer, liebevoller Grenzen erklärt.
- Hohe pädagogische Qualität und Anspruch dürfen sichtbar sein; keine Luxus- oder Statuspositionierung.
- Keine abwertenden oder pauschal ausschließenden Aussagen über Kinder, Behinderung, Lerntempo oder Unterstützungsbedarf.
- Quereinstieg nicht prominent bewerben.
- Keine Allgäu-Tourismusästhetik.
- Authentische Monte-Bilder haben Vorrang vor generischen Stock- oder KI-Bildern.

## Content und Fakten

- Zeitbezogene Angaben vor Veröffentlichung prüfen: Kosten, Stunden, Termine, Stellen, Rollen, Fotofreigaben, Kontakt- und Rechtstexte.
- Unsichere Angaben klar markieren; keine Lücken durch plausible Annahmen füllen.
- Prinzipienänderungen nicht nur in Website-Texten vornehmen. Zuerst den aktuellen beschlossenen Stand und die gewünschte Versionierung klären.

Wichtige Content-Pfade:

- `admin/`: Monte-Verwaltung
- `src/admin/content-model.ts`, `src/admin/content-fields.ts`: Redaktionsfelder, Defaults und erlaubte Inhaltspfade
- `src/admin/content-schemas.ts`: gemeinsame Inhaltsvalidierung für Verwaltung, Backend und Website
- `src/content.config.ts`: Validierung redaktioneller Inhalte
- `src/data/seo.ts`: gemeinsame SEO-Helfer und Register der zentral gepflegten Seiten
- `src/data/seo-pages/*.ts`: seitenspezifische SEO-Vorgaben, Leitbilder und Social-Card-Inhalte
- `src/content/settings/*.yml`: Kontaktdaten, Öffnungszeiten und Kosten
- `src/content/donations/page.yml`: Spendenseite und aktuelle Förderschwerpunkte
- `src/content/jobs/`: Stellenangebote
- `src/content/team/`: Team und Rollen
- `src/content/events/`: Termine
- `src/content/downloads/`: Download-Metadaten
- `src/assets/images/team/`: Teamfotos
- `public/downloads/`: veröffentlichte Dokumente
- `src/data/site.ts`: Navigation und Prinzipien
- `src/data/legacy.ts`: alte Weiterleitungen

Leitbilder wichtiger SEO-Seiten werden in der jeweils passenden Datei unter `src/data/seo-pages/`
gepflegt und in `src/data/seo.ts` typisiert zusammengeführt. Ein Bildwechsel erfolgt dort über den
statischen Bildimport und `imageSourceFile`; Seitenansicht, strukturierte Daten, Social Card und
seitenspezifisches Sitemap-Änderungsdatum bleiben dadurch gekoppelt. Der aus Bild, Bildausschnitt,
Kartentext sowie den Inhalten von Renderer, Asset-Konfiguration, Logo, eingebetteten Schriften und
Lockfile berechnete Social-Card-Dateiname ändert sich automatisch und verhindert veraltete
Vorschaubilder in Social-Media-Caches. Eine manuelle Template-Version ist nicht erforderlich.
Leitbilder deshalb nicht zusätzlich direkt in der betroffenen Seite importieren. Die SEO-Felder der
redaktionell gepflegten Spendenseite bleiben in `src/content/donations/page.yml`; ihr
Social-Card-Leitbild kommt weiterhin aus `src/data/seo-pages/spenden.ts`.

## Design

- Designrichtung 1 fortführen: warm, ruhig, redaktionell, hochwertig und montessorisch.
- Bestehende Tokens und Komponenten verwenden, bevor neue Muster eingeführt werden.
- Unica One für emotionale Headlines und ausgewählte Display-Elemente, Krub für UI und Fließtext.
- Die bestätigte Stage-Palette verwenden: Papier `#f5f1ec` und `#fbfaf7`, Waldgrün `#1d2b1e`, Terrakotta `#b85b2d`/`#98431c` und Ocker `#d7a24b`. Keine pastelligen Abschnittstönungen oder mehrfarbigen Akzentlinien einführen.
- Keine unnötigen Rundungen, App-Karten, lauten Animationen oder dekorativen Effekte.
- Responsive Verhalten und echte Inhalte gemeinsam prüfen; Desktop-Screenshots allein reichen nicht.

## Technik und Veröffentlichung

- Astro mit statischem Output; öffentliche Website und Monte-Verwaltung sind getrennte Cloudflare Workers mit Static Assets. Die öffentliche Website benötigt kein Worker-Script.
- Pages CMS ist durch die eigene Monte-Verwaltung ersetzt. Redaktionelle Inhalte und Medien bleiben in Git; Zugänge, Passkeys, Sitzungen und Änderungsaufträge liegen privat in SQLite Durable Objects. Keine Zugangsdaten ins öffentliche Repository schreiben.
- Keine Entwürfe: Speichern startet Prüfung und Veröffentlichung. Einträge werden angelegt, bearbeitet oder gelöscht; einen Sichtbarkeitsstatus gibt es nicht. Admins verwalten Zugänge und Bankdaten; Content Manager bearbeiten übrige Inhalte.
- Ausschließlich Free-Tarife: statische Auslieferung ohne vorgeschaltete Worker-Ausführung, Verwaltungs-API nur unter `/api/*`, kostenlose GitHub-Standard-Runner. Keine automatischen Tarifwechsel oder kostenpflichtigen Erweiterungen.
- Canonical Domain: `https://montessori-allgaeu.de`.
- Pushes auf `main` lösen `.github/workflows/publish.yml` aus: nach Änderungstyp ausgewählte Prüfungen, Builds und Cloudflare-Deployment. Speichern in der Verwaltung verwendet denselben geprüften Veröffentlichungsweg.
- GitHub Pages und die ausschließlich für dieses Repository installierte Pages-CMS-App sind seit dem 16. Oktober 2026 extern abgeschaltet. Max hat den produktiven Betrieb akzeptiert und auf die zusätzliche Wartefrist sowie einen gesonderten Content-Manager-Praxistest verzichtet. GitHub-Repository, Actions und die App „Monte Verwaltung Allgaeu“ bleiben für Cloudflare-Veröffentlichungen erforderlich. Rückfall und Abschaltnachweise stehen in `docs/verwaltung-betrieb.md`.
- Einrichtung, Wiederherstellung und DNS-Rückfall stehen in `docs/verwaltung-betrieb.md`.
- In der Codex-Sandbox können `git push`-Kommandos wegen DNS/Netzwerk-Auflösung scheitern; falls wiederholt „Could not resolve hostname github.com“ erscheint, im externen/ausgenommenen Kontext erneut ausführen (Retry).
- `git commit` bleibt lokal und ist von dieser Sandbox-Network-Schwäche unabhängig.

## Formatierung und Prüfungsreihenfolge

- Prettier ist die verbindliche Formatierungsquelle.
- Nach dem letzten zusammenhängenden Bearbeitungsblock und vor dem ersten Testlauf alle im aktuellen Task bearbeiteten, von Prettier unterstützten Dateien genau einmal gezielt formatieren:

```sh
npx prettier --write --ignore-unknown <datei1> <datei2> ...
```

- Prettier nicht nach jedem einzelnen Edit ausführen. Weitere Formatierungsläufe sind nur nötig, wenn nach dem letzten Lauf erneut Dateien geändert wurden.
- Nur explizit im aktuellen Task bearbeitete Dateien formatieren. In einem nicht sauberen Working Tree niemals `npm run format` oder `prettier --write .` ausführen, da dies fremde Änderungen verändern kann.
- Erst nach der Formatierung die für den Änderungstyp vorgesehenen Prüfungen ausführen.
- `format:check` bleibt Bestandteil von `npm run test:ci` und dient als abschließende, nicht verändernde Kontrolle.

## Verifikation nach Änderungstyp

- Reine Text- oder Contentänderungen: `git diff --check`; keine Tests. Die betroffene Seite nur dann im Browser prüfen, wenn Umfang oder Zeilenlänge das Layout sichtbar beeinflussen können.
- Bei Code-, Konfigurations- oder Strukturänderungen während der Arbeit gezielt testen. Nach der Formatierung eigene Dateien stagen und vor dem Commit `npm run test:changed`, `git diff --check` und `git diff --cached --check` ausführen. Für geteilte Module, Konfiguration, Veröffentlichung, Verwaltung, unbekannte Änderungen oder unsichere Basis ist die vollständige Suite Pflicht (`npm run test:ci`). Für reine Website-Änderungen an Astro-Seiten, Komponenten, Layouts oder `src/styles/global.css` genügt der Pfad `website`. Dieser und `content` behalten Formatierung, Linting, Typprüfungen, Unit-Tests, beide Builds, Asset-Grenzen und E-Mail-Prüfung bei.
- Vor einem ausdrücklich beauftragten Push den gesamten ausgehenden Stand nach dem Fetch prüfen. Auf sauberem `main` zuerst `npm run test:push` ausführen. Es prüft ab `origin/main` und verwendet einen passenden lokalen Nachweis über denselben Git-Baum höchstens eine Stunde lang. Danach `npm run push:checked` für den autorisierten Push und den zugehörigen GitHub-Prüfstatus verwenden. Bei fehlender Statusbestätigung den Push nicht wiederholen. GitHub prüft bei fehlendem Nachweis selbst. Remote-Commit und Veröffentlichung weiterhin bestätigen, während des erwarteten Abschlusses den Status in kurzen Abständen von etwa zehn Sekunden abrufen. Unverwandte Änderungen nicht stagen. Einzelheiten in der [README](README.md#lokale-prüfung-und-autorisierter-push).
- UI-Änderungen: Zusätzlich den betroffenen Kernpfad auf Desktop und Mobil im Browser prüfen, wenn sich Layout, Navigation, responsives Verhalten, Interaktion oder visuelle Hierarchie ändern. Die Prüfung auf die tatsächlich betroffenen Pfade begrenzen.
- Nicht ausgeführte oder fehlgeschlagene Prüfungen mit Grund und konkreten manuellen Prüfschritten dokumentieren.

## Dokumentation aktuell halten

- [`README.md`](README.md) im selben Change aktualisieren, wenn sich Betrieb, Entwicklung oder Veröffentlichung ändern.
- [`docs/positionierung-und-website-strategie.md`](docs/positionierung-und-website-strategie.md) im selben Change aktualisieren, wenn sich bestätigte Positionierung oder strategische Entscheidungen ändern.
- Weitere betroffene Dokumentation im selben Change aktualisieren, wenn sich Architektur, Content-Ownership oder Nutzerabläufe wesentlich ändern.
- Lokale Implementierungsdetails und reine Contentänderungen benötigen keine zusätzliche Dokumentation.
