# Monte-Verwaltung: Betrieb und Wiederherstellung

Diese Anleitung beschreibt den implementierten Betrieb. Sie ersetzt die frühere Pages-CMS- und GitHub-Pages-Einrichtung. Ein erfolgreicher lokaler Build belegt noch keinen produktiven DNS-Wechsel oder eine abgeschlossene externe Abschaltung.

## Architektur und Kosten

| Bestandteil                   | Aufgabe                                                                                     | Konfiguration                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `monte-website`               | Öffentliche Astro-Seiten und Medien als reine Static Assets, ohne Worker-Script             | `wrangler.site.jsonc`, Ausgabe `dist/`                           |
| `monte-verwaltung`            | Verwaltungsoberfläche und API                                                               | `wrangler.admin.jsonc`, Ausgabe `dist-admin/`, `worker/index.ts` |
| SQLite Durable Object `ADMIN` | Private Zugänge, Passkeys, Sitzungen, Einladungen, Änderungsaufträge und Änderungsprotokoll | Klasse `MonteAdmin`                                              |
| KV `UPLOADS`                  | Temporäre Dateien vor ihrer geprüften Übernahme in Git                                      | Namespace-Bindung in der Verwaltungskonfiguration                |
| GitHub                        | Code, redaktionelle Inhalte, Medien, Historie, Prüfungen und Veröffentlichung               | `.github/workflows/publish.yml`                                  |

Website und Verwaltung werden getrennt veröffentlicht. Die Website ruft das Backend nicht auf. Bei der Verwaltung läuft Worker-Code ausschließlich für `/api/*`; andere Abrufe werden statisch bedient. Die Website bleibt deshalb bei ausgeschöpften Backend-Kontingenten erreichbar.

Nur Cloudflare Free und kostenlose Standard-Linux-Runner des öffentlichen GitHub-Repositories verwenden. Keine kostenpflichtigen Speichererweiterungen, R2-Abonnements oder automatischen Tarifwechsel einrichten. Vor der ersten Einrichtung den tatsächlichen Workers-Tarif prüfen; das Repository stellt den Kontotarif nicht um. Bestehende Domain- und Mailkosten gehören nicht zu dieser Infrastruktur.

`check-static-assets.mjs` prüft die Free-Grenzen von 20.000 Dateien und 25 MiB je Datei sowie die fehlende Worker-Ausführung vor öffentlichen Assets. Verwaltungsuploads sind auf 10 MiB je Datei und 256 MiB temporären Gesamtspeicher begrenzt. Die Hintergrundbereinigung entfernt unzugeordnete Uploads nach einem Tag, abgeschlossene nach einem Tag und fehlgeschlagene nach sieben Tagen. Nach Ablauf benötigter Uploads bleibt der fehlgeschlagene Auftrag erhalten, kann aber nicht erneut gestartet werden. Die gespeicherten Eingaben öffnen, **Eingaben überarbeiten** wählen und die Datei erneut auswählen. Die Wiederholung prüft zusätzlich die tatsächlichen Dateibytes. Bereits in Git übernommene Aufträge benötigen für eine erneute Veröffentlichung keine temporären Uploads mehr. Erschöpfte Kontingente werden als Unterbrechung angezeigt; daraus darf keine automatische kostenpflichtige Erweiterung entstehen.

## Suchmaschinen ausschließen

Die Verwaltung soll nicht in Suchergebnissen erscheinen. `admin/public/_headers` liefert für alle statischen Antworten `X-Robots-Tag: noindex, nofollow`; `admin/index.html` enthält dieselbe Anweisung als Robots-Meta-Tag. `admin/public/robots.txt` erlaubt das Crawling ausdrücklich über ein leeres `Disallow`. Keine globale Crawling-Sperre ergänzen: Sie würde verhindern, dass Google die `noindex`-Anweisung liest, und bereits bekannte URLs könnten weiterhin im Index bleiben. Die Anmeldung schützt weiterhin die privaten Daten und Verwaltungsfunktionen.

Bei bereits indexierten Verwaltungs-URLs nach der Veröffentlichung die produktive `robots.txt`, den HTTP-Header und das Meta-Tag prüfen. In der Search Console über die URL-Prüfung einen Live-Test durchführen und kontrollieren, dass das Crawling erlaubt und `noindex` erkannt wird. Google entfernt die URL nach erneutem Crawling; das kann dauern. Für eine schnellere Ausblendung unter **Entfernen → Neuer Antrag** alle URLs mit dem Präfix `https://verwaltung.montessori-allgaeu.de/` vorübergehend entfernen lassen. Die dauerhafte Maßnahme bleibt `noindex`, da die vorübergehende Entfernung allein nicht dauerhaft wirkt. Siehe [Googles Dokumentation zu `noindex`](https://developers.google.com/search/docs/crawling-indexing/block-indexing).

## Lokale Entwicklung

```sh
npm ci
./dev
```

Der Einstieg startet Astro auf dem ersten freien Port ab 8000. Sind beide Verwaltungskonfigurationen vorhanden, folgen Vite und lokales Wrangler auf den nächsten freien Ports. Die tatsächlichen URLs stehen im Terminal. `./dev --port 8050` verlangt einen festen öffentlichen Port und bricht bei Belegung ab. Ctrl+C beendet nur die von diesem Start gestarteten Prozesse.

Die Verwaltung wird lokal über `http://localhost:<Port>/` geöffnet. `ADMIN_ORIGIN` und `RP_ID=localhost` werden passend überschrieben. Vite leitet `/api` an Wrangler weiter; `--local-upstream` erhält dabei den richtigen Anfrageursprung. `--local` deaktiviert entfernte Ressourcenbindungen; der lokale Zustand liegt unter `.wrangler/state`. Test-Passkeys und produktive Passkeys sind getrennt.

Fehlt `dist-admin/index.html`, baut der Starter die Verwaltungsassets einmal. Danach liefert Vite die Oberfläche mit laufender Aktualisierung aus. Abhängigkeiten werden beim Start nicht erneut installiert. Ohne gültige GitHub-App-Konfiguration können Inhalte nicht geladen oder veröffentlicht werden; es gibt keinen lokalen Authentifizierungs-Bypass. Secrets gehören ausschließlich in die ignorierte lokale `.dev.vars` beziehungsweise in Cloudflare-Secrets, niemals ins öffentliche Repository.

## Brotli-Sicherheitsmaßnahme (CVE-2026-111497)

Die Verwaltung setzt in `wrangler.admin.jsonc` zusätzlich zu `nodejs_compat` den unterstützten [Kompatibilitätsschalter `no_brotli_content_encoding`](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#brotli-content-encoding-support). Er verhindert die automatische Brotli-HTTP-Dekodierung im Worker, auch wenn ein Server trotz fehlender Aushandlung eine Antwort mit `Content-Encoding: br` sendet. gzip und unkomprimierte Antworten bleiben nutzbar. Brotli-Antworten bleiben komprimierte Bytes und können nicht als JSON verarbeitet werden; eine ausschließlich Brotli liefernde Gegenstelle führt deshalb zu einem Fehler statt zur Dekodierung. Die Maßnahme schützt lokale Entwicklung, Tests und nach Übernahme der Einstellung den produktiven Verwaltungs-Worker.

Die erreichbaren HTTP-Abrufe sind GitHubs API, die GitHub-Actions-JWKS über `jose` und die öffentliche `version.json` zur Veröffentlichungsbestätigung. Eingehende Request-Bodies werden von workerd unverändert an den Handler übergeben; JSON und Uploads verwenden keinen eigenen Brotli-Decoder. Es gibt im Verwaltungs-Code keine Aufrufe von `node:zlib` oder `DecompressionStream`. Der Schalter sperrt solche expliziten APIs **nicht**; neue Dekodierungspfade müssen vor ihrer Einführung separat geprüft werden. Die öffentliche Website hat kein Worker-Script und benötigt diese Worker-Einstellung nicht. Cloudflares eigene Edge-Dienste bleiben separat vom Anwendungscode zu bewerten.

`scripts/brotli.test.ts` liest die echte Verwaltungskonfiguration und prüft mit der installierten workerd-Runtime an einem lokalen HTTP-Server, dass eine gewöhnliche Brotli-Antwort vor dem Lesen nicht dekodiert wird, gzip und normales JSON weiter funktionieren und eingehende Brotli-Bodies unverändert bleiben. Es werden keine Exploit-Daten verwendet. Der Test läuft in `npm run test:ci` mit.

Versionsprüfung vom 25. Oktober 2026:

- Lokaler Node-Prozess: **24.22.1**, eingebettetes Brotli **1.2.1**. Node und workerd sind getrennte native Runtimes; ein Node-Update aktualisiert workerd nicht. Für andere Entwicklungs- oder CI-Prozesse gelten die [behobenen Node-Versionen](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) 22.23.4, 24.22.1 beziehungsweise 26.12.1 oder neuere behobene Versionen ihrer unterstützten Linie. Beide Workflows verlangen über `actions/setup-node` die 22er-Linie ab `22.23.4` und setzen `check-latest: true`: Der erste Veröffentlichungsversuch am 25. Oktober verwendete mit der früheren Angabe `22` noch **22.23.3** aus dem Runner-Cache. Die tatsächlich verwendete Version deshalb im Workflow-Log kontrollieren.
- Installiert und gesperrt: Wrangler **4.151.0**, workerd einschließlich macOS-ARM64-Binary **1.20261012.1**. Die neueste geprüfte Wrangler-Version **4.152.0** verwendet workerd **1.20261019.1**; selbst das neueste workerd-Release [1.20261025.1](https://github.com/cloudflare/workerd/blob/v1.20261025.1/build/deps/gen/deps.MODULE.bazel#L25) deklariert noch Brotli **1.2.0.bcr.3**. Die [Bazel-Quelle samt Patches](https://github.com/bazelbuild/bazel-central-registry/blob/main/modules/brotli/1.2.0.bcr.3/source.json) verwendet upstream 1.2.0 ohne den Decoder-Fix. Deshalb erfolgt kein unbegründeter Paketwechsel auf eine weiterhin betroffene Runtime.
- Der [workerd-HTTP-Pfad](https://github.com/cloudflare/workerd/blob/v1.20261012.1/src/workerd/api/system-streams.c%2B%2B#L489-L506) berücksichtigt den Schalter vor der Auswahl des Brotli-Decoders. Ohne ihn ist die automatische HTTP-Dekodierung mit harmlosen Testdaten reproduzierbar; das ist kein Nachweis einer erfolgreichen Ausnutzung.
- Die im Cloudflare-Dashboard gezeigte `compatibility_date` ist kein Runtime-Buildnachweis. Die geprüfte [Cloudflare-WAF-Meldung vom 25. Oktober](https://developers.cloudflare.com/changelog/post/2026-10-25-emergency-waf-release/) belegt ebenfalls keinen Runtime-Fix: Die neuen Regeln stehen standardmäßig auf **Log** und blockieren nicht. Eine gepatchte verwaltete Runtime ist anhand dieser Informationen nicht bestätigt.

Für eine sofortige produktive Übernahme ausschließlich den zusätzlichen Kompatibilitätsschalter am bereits veröffentlichten `monte-verwaltung` setzen und dessen aktive Version sowie die Erreichbarkeit prüfen. Dadurch werden keine anderen lokalen Code- oder Inhaltsänderungen veröffentlicht. Den Schalter im Repository beibehalten, damit die nächste reguläre Veröffentlichung ihn nicht entfernt. Rücknahme erst nach belegtem Decoder-Fix sowohl in allen lokal verwendeten workerd-Binaries als auch in Cloudflares verwalteter Runtime; anschließend die Kompressionstests an die gewünschte neue Funktion anpassen. Bis dahin ist dies eine Mitigation, kein Austausch des betroffenen nativen Decoders. Grundlage ist die [Brotli-Sicherheitsmeldung](https://patchtheplanet.org/brotli).

Produktivnachweis vom 25. Oktober 2026: Im Dashboard wurde ausschließlich dieser Schalter ergänzt. Die neue Version **2799251c** („Updated compatibility flags“) ist **Ready** und erhält **100 %** des Traffics; zuvor war **1111f6cb** aktiv. Nach Neuladen zeigt die Produktionskonfiguration weiterhin `2026-10-15`, beide Flags, dieselben Umgebungsvariablen sowie die vorhandenen Durable-Object- und KV-Bindungen. `/api/health` liefert weiterhin `{"ok":true}`; die Versionsdateien von Website und Verwaltung enthalten unverändert Commit `6be29c2b7cfdd9c393c6f9b9805192a730c181f1`. Dies bestätigt die übernommene Mitigation und die Verfügbarkeit, nicht Cloudflares native Brotli-Version. Lokal bestanden die vollständige `npm run test:ci`-Suite (103 Unit-, 77 Worker-, 3 Dev- und 114 Verwaltungs-Browsertests), `git diff --check` und beide Wrangler-Deployment-Dry-Runs. Die unabhängige Sicherheitsprüfung ergab keine Beanstandungen.

## Einmalige Einrichtung von Cloudflare und GitHub

1. Cloudflare-Free-Konto und Zone für `montessori-allgaeu.de` prüfen. Die tatsächliche Account-ID in beiden Wrangler-Konfigurationen verwenden.
2. Einen KV-Namespace für Uploads anlegen und dessen echte ID als `UPLOADS` hinterlegen. Platzhalter-IDs dürfen nicht produktiv bleiben. Die deklarierte SQLite-Durable-Object-Migration `v1` wird beim ersten Deployment angelegt.
3. Eine GitHub App ausschließlich auf `montessori-allgaeu/montessori-allgaeu.github.io` installieren. Repository-Berechtigungen: **Contents: Read** und **Actions: Read and write**. Keine Webhooks erforderlich.
4. `GITHUB_APP_ID`, `GITHUB_INSTALLATION_ID`, `GITHUB_REPOSITORY` und `GITHUB_REPOSITORY_ID` mit der tatsächlichen Installation abgleichen. `GITHUB_OIDC_SUB` muss der exakten GitHub-Laufidentität für `main` entsprechen: `GET /repos/{owner}/{repo}/actions/oidc/customization/sub` liefert für dieses Repository den `sub_claim_prefix`; daran `:ref:refs/heads/main` anhängen. Das hier aktive unveränderliche Format enthält Eigentümer- und Repository-ID. Keine Kennung allein aus den Namen ableiten. Den privaten App-Schlüssel als Cloudflare-Secret `GITHUB_APP_PRIVATE_KEY` speichern; das Backend erwartet PEM im PKCS#8-Format.
5. Ein Cloudflare-API-Token auf das betroffene Konto und die nötigen Worker-Deployments beschränken. GitHub-Secret: `CLOUDFLARE_API_TOKEN`. GitHub-Variablen: `CLOUDFLARE_ACCOUNT_ID`, `ADMIN_ORIGIN=https://verwaltung.montessori-allgaeu.de`, `PUBLIC_SITE_URL=https://montessori-allgaeu.de`.
6. Beide Anwendungen zuerst ohne produktiven Traffic bauen und bereitstellen. Für einen echten Test der Verwaltung auf einer Testdomain müssen deren `ADMIN_ORIGIN` und `RP_ID` sowie ihre Zustandsbindungen getrennt eingerichtet sein. Ein Produktions-Worker akzeptiert keine Anmeldung auf einer anderen Domain.
7. Nach der unten beschriebenen DNS-Übernahme die Custom Domains an die passenden Worker binden. Für `www` eine dauerhafte Weiterleitung zur Hauptdomain einrichten, die Pfad und Query-Parameter erhält. Diese Weiterleitung gehört zur Zone und benötigt keinen vorgeschalteten Website-Worker.
8. Erst auf der endgültigen Verwaltungsdomain den ersten produktiven Passkey einrichten und die Admin-ID privat für die technische Wiederherstellung festhalten.

Die Worker-Konfiguration allein bestätigt weder Custom-Domain-Bindungen noch Nameserver, den Kontotarif oder die GitHub-Secrets. Diese externen Einstellungen müssen beim Einrichten separat verifiziert werden.

## Automatische Veröffentlichung

### Inhalte bearbeiten

Die Übersicht zeigt häufige Aktionen, **Zuletzt bearbeitet** und die vier nächsten sichtbaren Termine ab dem aktuellen Berliner Datum. Die letzten fünf unterschiedlichen Inhalte werden aus den letzten 50 gespeicherten Aufträgen des Teams ermittelt, einschließlich laufender und fehlgeschlagener Veröffentlichungen. Veröffentlichten Aufträgen bleiben dafür nur ihre Inhaltskennungen zugeordnet; historische Inhaltsfassungen und temporäre Medienvorschauen werden weiterhin nicht ausgeliefert. Ein Klick öffnet den aktuellen Inhalt oder bei Fehlern die gespeicherten Eingaben zur Korrektur.

**Aktualität prüfen** wertet die bereits geladenen Inhalte im Browser aus. Die [Prüfzeiträume](inhalte-pflegen.md#aktualität-prüfen) orientieren sich am Kalendertag in Berlin. Der Browser aktualisiert auch geöffnete Seiten zum Tageswechsel. Ohne JavaScript entsprechen der öffentliche Kalender, die Aufnahmefristen und die Ermäßigung dem Stand beim letzten Build.

Neue Termine bieten unter **Ähnlichen Termin übernehmen** bis zu fünf passende vorhandene Vorlagen an. Bereits eingegebener Titeltext grenzt die Auswahl ein. Die Übernahme kopiert Titel, Kategorie, Zielgruppe, Uhrzeit, Ort und Beschreibung. Das gewählte neue Datum bleibt erhalten. Der Anmeldeschluss der Vorlage wird nicht kopiert. Beim Kopieren eines bestehenden Termins wird das Datum auf heute gesetzt und muss geprüft werden. Vergangene Daten erhalten einen Hinweis. Sortierpfeile in Inhaltslisten erscheinen erst nach **Reihenfolge ändern**; eine Verschiebung speichert weiterhin unmittelbar.

**Verknüpft mit** führt zu den passenden öffentlichen Seiten. Download-Verknüpfungen hängen vom konkreten Dokument ab, Vorstandsrollen zusätzlich von der Zuordnung und Nachmittagsangebote vom aktiven Schuljahr. Bei Kennenlernterminen wird dieselbe Auswahlregel wie auf der Website verwendet. Diese Zuordnung wird in `src/admin/content-usage.ts` gepflegt und bei Änderungen an den öffentlichen Inhaltsverknüpfungen angepasst.

Die Felder eines Eintrags sind sofort bearbeitbar. **Speichern** in der festen Leiste am unteren Bildschirmrand übernimmt alle Änderungen gemeinsam. Optionale, bisher unbenutzte Angaben stehen unter **Weitere Angaben ergänzen**. Bis zum Speichern bleiben Eingaben nur im geöffneten Browser; beim Verlassen geänderter Inhalte erscheint eine Warnung.

Stellenangebote werden direkt im Aufbau der öffentlichen Stellenanzeige bearbeitet. Überschrift, Einleitung, Absätze, Listen und Bewerbungstexte sind anklickbar; die feste Gestaltung bleibt erhalten. Absätze und Listenpunkte lassen sich hinzufügen, verschieben und entfernen. **Einstellungen** enthält Bereich, Team, Beschäftigungsumfang, Start, Beschäftigungsarten für Google und die optionale Bewerbungsfrist. Das Veröffentlichungsdatum wird automatisch gesetzt und bei späteren Änderungen erhalten; beim Verwenden einer Vorlage erhält die neue Stelle das aktuelle Datum. Es ist kein bearbeitbares Feld. Datumsangaben werden im ISO-Format `JJJJ-MM-TT` gespeichert und an Google übergeben.

In der Downloadliste führt **PDF ersetzen** direkt zur Dateiauswahl. Nach der Auswahl öffnet sich der betreffende Eintrag mit der neuen Vorschau. Der bisherige Dateilink bleibt erhalten. Titel und übrige Angaben können bei Bedarf gleichzeitig angepasst werden. **Dateiaustausch zurücknehmen** verwirft die neue Datei vor dem Speichern; andere Änderungen am Eintrag bleiben erhalten. Während des Uploads ist Speichern gesperrt. Ein laufender Veröffentlichungsauftrag sperrt den betroffenen Eintrag bis zum Abschluss.

**Foto ersetzen** akzeptiert JPG, PNG und WebP unabhängig vom bisherigen Fotoformat. Bei einem Formatwechsel erhält die Originaldatei einen neuen Pfad; Speichern übernimmt die neue Bildzuordnung gemeinsam mit dem Eintrag. Die bisherige Datei bleibt für mögliche andere Verwendungen erhalten. Änderungen am bisherigen Foto werden bis zur Veröffentlichung auf Konflikte geprüft. Die öffentliche Website erzeugt aus den Originalen automatisch optimierte WebP-Varianten in passenden Größen.

Vorlagen beginnen ohne PDF oder Personenfoto. Die Inhaltsprüfung in Worker und Veröffentlichung verlangt für jeden Datensatz eine eigene Datei, wenn er ein Medium enthält. Der Astro-Build entfernt unreferenzierte PDFs ausschließlich aus dem Ausgabeverzeichnis. Bei einem Rückruf nach der Veröffentlichung den bisherigen Direktlink auf der Website prüfen. Früher verteilte Kopien und Dateien im öffentlichen Repository sind davon unabhängig.

### Zustandsmodelle der Verwaltung

`App.tsx` koordiniert Sitzung, Navigation und Speichern. `Dashboard.tsx`, `ChangeList.tsx`, `ConflictEditor.tsx`, `Login.tsx` und `YearPlanEditor.tsx` trennen die jeweiligen Ansichten. Während des Speicherns bleiben Schuljahr und Angebote bis zur Rückmeldung gesperrt. Eine Ablehnung gibt die Eingaben wieder zur Bearbeitung frei.

`admin/src/editor-machine.ts` besitzt die Übergänge des Eintragseditors: geschlossen, bearbeitbar (mit laufenden Uploads), wird gespeichert, dauerhaft angenommen sowie Konfliktvergleich. Angenommene Änderungen verwenden den Veröffentlichungsstatus des Auftrags. Nur zum aktuellen Datensatz und zur aktuellen Anfrage passende Antworten dürfen den Editor ändern. Abgelehnte Speicheranfragen behalten ihre Anfragekennung und lokalen Dateien für eine identische Wiederholung.

`admin/src/media.ts` unterscheidet lokale Uploads, an einen unveränderlichen Auftrag gebundene Dateien und erforderliche Neuauswahl bei einer Korrektur. Gebundene Uploadkennungen werden nie für einen neuen Auftrag wiederverwendet. Ein veröffentlichter Stand übernimmt seine Dateiversionen wieder aus Git.

Die Worker-Zustandsmodelle besitzen Dispatch, Laufübernahme, Statusmeldungen und Uploadzuordnung. Persistierte Aufträge und Uploads bleiben an der Speichergrenze mit dem bisherigen Format kompatibel. Statusänderungen müssen erlaubten Übergängen entsprechen; ein bestätigter Git-Commit bleibt auch bei einer Wiederholung erhalten. Die Annahme eines Auftrags und die bestätigte Veröffentlichung bleiben getrennte Zustände.

### Umstellung auf Zielgruppen und Beitragszeiträume

Der Worker liest für die Verwaltung den aktuellen Stand von `main`. Die Vorversion lehnt unbekannte YAML-Felder ab. Deshalb erfolgt die Einführung in zwei getrennten Veröffentlichungen. Dies gilt auch für den Beginn und den Wohnort der Ermäßigung (`subsidyFrom`, `subsidyResidence`) und den nun optionalen Hinweis (`subsidyNote`). Bei einer gemeinsamen Einführung beide vorbereitenden Modelländerungen vor den zugehörigen Inhalten ausliefern.

1. Zuerst die vorbereitende Änderung am Inhaltsmodell und am Publisher mit den bisherigen Inhalten veröffentlichen. Die Versionsdateien beider Anwendungen und das Laden der Verwaltungsübersicht prüfen.
2. Erst danach die neuen Felder in den Termin- und Beitragsdateien gemeinsam mit den zugehörigen Ansichten veröffentlichen. Zwischenzeitliche redaktionelle Änderungen vor der Übernahme abgleichen. Nach dem Deployment beide Versionen, Termine, Kosten und Verwaltung prüfen.

Bei einer fehlgeschlagenen zweiten Veröffentlichung den kompatiblen Worker beibehalten. Den fehlgeschlagenen Lauf nach der Korrektur wiederholen. Vor einem Rückfall auf die alte Worker-Version zuerst die Kompatibilität aller betroffenen Inhaltsdateien wiederherstellen und dabei spätere Bearbeitungen erhalten.

### Prüfung und Auslieferung

Ein normaler Push auf `main` startet **Publish Monte**. Pull Requests erhalten ausschließlich die Qualitätsprüfung ohne Produktions-Secrets. Es gibt keine zusätzliche Cloudflare-Build-Pipeline.

Die [README](../README.md#automatische-veröffentlichung-auf-cloudflare) beschreibt den Prüfpfad und den Bildcache. Bei einem direkten Push des Monte-Inhaberkontos prüft der Build-Job den GitHub-Commitstatus gegen Absender, Zeitfenster, Commit, Umfang und gegebenenfalls Live-Basis. Dieser Nachweis ist eine Bestätigung durch das Inhaberkonto. Wer unter diesem Konto Statusmeldungen schreiben kann, kann die lokale Prüfung bestätigen. Fehlt eine passende Bestätigung, prüft GitHub selbst. Bei Verdacht auf einen falschen Status den Workflow manuell ohne Änderungskennung anstoßen. Dieser Weg prüft unabhängig.

Jede Veröffentlichung baut beide Anwendungen einmal, prüft E-Mail-Ausgaben und Asset-Grenzen und bündelt den Worker. Der Deployment-Job akzeptiert nur die Artefakt-ID aus dem erfolgreichen Build desselben Laufs. Er kontrolliert beide Versionsdateien und vor beiden Deployments den aktuellen Git-Stand sowie gegebenenfalls die Zugehörigkeit des Auftrags. Wrangler übernimmt den fertigen Worker mit `--no-bundle`. Das Cloudflare-Token steht nur bei den beiden Deploy-Aufrufen zur Verfügung. Beide Versionsdateien werden parallel abgerufen und müssen denselben freigegebenen Stand bestätigen.

Die Oberfläche bestätigt „Gespeichert“, sobald der Auftrag dauerhaft im Durable Object liegt. Die Website wird anschließend im Hintergrund geprüft und aktualisiert. Die Dauer hängt vom Prüfpfad und einem verfügbaren Bild-Cache ab; ein kalter Cache berechnet alle Bildvarianten neu. Gespeicherte Aufträge liefern ihre Inhaltsfassung und private Medienvorschauen an angemeldete Redakteur:innen zurück, damit Navigation und Neuladen den Stand erhalten. Nur betroffene Einträge bleiben bis zum Abschluss gesperrt; andere Einträge können weiter bearbeitet werden. Fehler bleiben unter „Änderungen“ mit Wiederholung und gespeicherten Eingaben zugänglich. Liegt ein Prüflauf vor, öffnet der zugehörige Link GitHub Actions. „Auf der Website sichtbar“ setzt weiterhin die geprüfte Live-Version voraus.

Beim Speichern startet die GitHub App denselben Workflow mit unveränderlicher Änderungskennung und einmaligem Versuchsschlüssel. GitHub OIDC bindet den Auftrag an Repository, Workflow, `main`, Lauf und Versuch. Der erste Job prüft und baut den lokalen Kandidaten mit den endgültigen Sitemap-Daten. Er übergibt das Paket ausschließlich als verschlüsseltes JWE. Den zufälligen Paketschlüssel erhält nur der authentifizierte Lauf über den Auftragsabruf. Er erscheint weder im Artefakt noch in den Job-Ausgaben und wird bei Abschluss verworfen. Ein neuer Versuch erhält einen eigenen Schlüssel.

Der separate Job mit Git-Schreibrecht reproduziert den unveränderlichen Auftrag und pusht nur den identischen Commit. Erst danach öffnet der Deployment-Job das Paket für genau diese Version. Bei fehlendem Schlüssel oder einer abweichenden Version bricht er ab. Den Auftrag nach Behebung über die Verwaltung wiederholen. Für den ersten Rollout den neuen Worker per normalem Git-Push bereitstellen, bevor die Verwaltung den neuen Paketweg nutzen kann. Es sind keine zusätzlichen dauerhaften Secrets erforderlich.

Website und Verwaltung können bei einem Teilfehler vorübergehend unterschiedliche Releases haben. Den fehlgeschlagenen Lauf beziehungsweise den angebotenen Änderungsauftrag nach Behebung wiederholen und beide Versionsdateien kontrollieren. Bei Inhaltskonflikten die neue Ausgangsfassung in der Verwaltung laden und die Änderung bewusst erneut anwenden. Keine fremden Änderungen überschreiben und keine bereits gespeicherten Aufträge durch neue Duplikate ersetzen.

## Wrangler-Metadatenfehler nach Dashboard-Änderungen

Wrangler 4.151.0 lädt vor einem Deployment zusätzliche Konfigurationsdaten, wenn Cloudflare `last_deployed_from: dash` meldet. Der auf `monte-website` und `monte-verwaltung` beschränkte Zugang **Monte GitHub Deployment** verwendet **Individual Workers Editor**. Nach der Brotli-Einstellung im Dashboard scheiterte der Verwaltungs-Deploy damit bereits beim Metadatenabgleich. Cloudflare führt einen passenden offenen [Wrangler-Bug für Worker-bezogene Editor-Zugänge](https://github.com/cloudflare/workers-sdk/issues/16390); dort sind insbesondere die zusätzlichen Routen- und Custom-Domain-Lesezugriffe betroffen. Die Sammelfehlermeldung des Monte-CI-Laufs benennt den einzelnen fehlgeschlagenen Abruf nicht.

Am 26. Oktober 2026 wurden mit dem bereits vorhandenen lokalen OAuth-Zugang dieselben sechs Metadatenabrufe lesend geprüft: Bindungen, Routen, Custom Domains, Subdomain, Service-Umgebung und Zeitpläne lieferten jeweils HTTP 200. Für die einmalige manuelle Reparatur wurde die vorhandene Domainzuordnung lokal vollständig abgebildet und mit unverändertem `--strict` veröffentlicht. Die bestehende Domain `verwaltung.montessori-allgaeu.de` bleibt beim Worker `monte-verwaltung`; Custom-Domain-Vorschauen bleiben ausgeschaltet. Die separaten `workers.dev`-Vorschau-URLs bleiben durch `preview_urls: true` erhalten.

Wrangler **4.151.0** hatte zusätzlich einen Fehler im strengen Konfigurationsvergleich: Die vorhandene Durable-Object-Bindung enthielt beim Lesen die optionalen Felder `script_name: undefined` und `environment: undefined`. Gegenüber den ausgelassenen Feldern der lokalen Konfiguration wertete Wrangler dies fälschlich als Löschung; die lesbare Differenz zeigte nur ein leeres Bindungsobjekt. **4.152.0** entfernt solche `undefined`-Eigenschaften vor dem Vergleich und behebt diesen Fehlalarm. Das Projekt verwendet deshalb Wrangler **4.152.0** mit Test-Plugin **1.4.7**, kompatiblen Workers-Typen und workerd **1.20261019.1**. Das ist kein Nachweis eines nativen Brotli-Fixes; `no_brotli_content_encoding` bleibt gesetzt. Die bestehende Datenbankbindung wird weder umbenannt noch migriert.

Die Domainzuordnung gehört weiterhin zur vorhandenen Cloudflare-Konfiguration und wird im normalen CI-Deployment nicht erneut geschrieben. Ein vorübergehender Custom-Domain-Eintrag in `wrangler.admin.jsonc` ließ zwar den Worker-Upload zu, scheiterte mit dem engen CI-Token aber beim anschließenden Domain-Trigger mit Fehler **10084** – auch mit dem korrekten `zone_name: montessori-allgaeu.de`. Eine Zonenangabe allein behebt die fehlenden Domain-Rechte nicht. Laut [Cloudflare-Berechtigungsmodell](https://developers.cloudflare.com/workers/authorization/workers/#routes-and-custom-domains) benötigen Domainänderungen zusätzlich `Workers Routes Write` für die betroffene Zone; Custom Domains unterstützen derzeit keine rollenbezogene Beschränkung auf einzelne Worker. Neue Worker-Versionen dürfen dagegen ohne Änderungen an der bestehenden Domainverbindung mit `Editor` veröffentlicht werden. Deshalb enthält die normale Verwaltungskonfiguration keinen `routes`-Eintrag. Wrangler überspringt dann die Custom-Domain-Schreibzugriffe und erhält die vorhandene Zuordnung; der CI-Token bleibt unverändert auf beide Worker beschränkt.

Ein erfolgreicher Worker-Upload allein genügt nicht als Veröffentlichungsnachweis. Der reguläre GitHub-Lauf muss mit dem engen CI-Zugang vollständig erfolgreich sein und die Versionsdateien beider Anwendungen über ihre öffentlichen Produktionsdomains prüfen. Zusätzlich `/api/health`, die bestehende Domainzuordnung, Bindungen und das Brotli-Flag kontrollieren.

Neue Dashboard-Änderungen können den bekannten Metadaten-Vorabgleich erneut auslösen. Konfigurationsänderungen deshalb über Git und den geprüften Veröffentlichungsweg vornehmen. Bei erneutem Fehler die konkrete Remote-Konfiguration mit dem vorhandenen lokalen OAuth-Zugang lesend abgleichen und eine erforderliche privilegierte Reparatur gesondert prüfen und freigeben; `--strict` nicht zur Umgehung eines Konflikts entfernen. Eine solche Reparatur benötigt eine vorübergehende vollständige lokale Konfiguration einschließlich der bestehenden Domainzuordnung. Diese Domain-Verwaltung nicht in den normalen engen CI-Zugang übernehmen. Keine GitHub-Actions-Umgebung simulieren, um die Schutzprüfungen von `scripts/publish.ts` zu umgehen; für Versionsdateien den vorhandenen Helfer `assertCurrentHead` aus `scripts/publish-core.ts` verwenden. Ein bloßes erneutes Setzen oder Löschen eines Secrets ist kein belegter Reparaturweg. Berechtigungen nur nach konkretem Nachweis und innerhalb der geltenden Freigaberegeln erweitern.

## Zugänge, Einladungen und verlorene Geräte

Admins verwalten Personen unter **Zugänge**. Neue Einladungen gelten einmalig für 14 Tage ab Erstellung; ihre Links werden persönlich weitergegeben. Bereits ausgestellte Links behalten ihr gespeichertes Ablaufdatum. Mehrere Passkeys pro Person sind möglich. Die Rolle Content Manager bearbeitet alle freigegebenen Inhalte außer Spendenempfänger, Bank, IBAN und BIC. Nur Admins verwalten Zugänge und Rollen.

**Passkeys ersetzen** sperrt die bisherigen Passkeys und Sitzungen und erzeugt einen neuen, ebenfalls 14 Tage gültigen Einrichtungslink. Bei deaktivierten Zugängen heißt die Aktion **Einrichtungslink erneuern** und funktioniert auch ohne bereits eingerichteten Passkey. Der bestehende Zugang samt Name und Rolle bleibt erhalten; bisherige Einrichtungslinks werden ungültig. Die Person wird erst nach erfolgreicher Passkey-Einrichtung wieder aktiv. Der letzte aktive Admin kann weder deaktiviert noch herabgestuft werden. Bank- und Zugangsänderungen verlangen eine aktuelle Passkey-Bestätigung. Sitzungen enden nach sieben Tagen Inaktivität oder spätestens nach 30 Tagen.

**Zugang löschen** entfernt nach Bestätigung unbenutzte und bereits verwendete Zugänge samt Passkeys, Sitzungen und Einladungslinks. Nur Admins mit aktueller Passkey-Bestätigung dürfen löschen; der letzte aktive Admin mit Passkey bleibt geschützt. Wer den eigenen Zugang löscht, wird abgemeldet. Frühere Inhaltsänderungen und bestehende Protokolle bleiben erhalten; die Löschung wird mit den bisherigen internen Benutzer-IDs protokolliert. Ein erneuter Zugang erfordert eine neue Einladung.

### Erster Admin oder Verlust sämtlicher Admin-Passkeys

Dieser Weg ist ausschließlich für die technische Betreuung mit authentifiziertem Cloudflare-Zugang bestimmt. Für eine Wiederherstellung wird die bestehende Admin-ID benötigt. Diese ID bei der Einrichtung aus `/api/me` beziehungsweise `/api/access` privat festhalten; sie gehört nicht in dieses öffentliche Dokument.

Die vorhandenen Backend-Hooks verwenden einen zufälligen, einmaligen Link und diese Secrets:

- `BOOTSTRAP_TOKEN_HASH`: SHA-256 des zufälligen Tokens, hexadezimal.
- `BOOTSTRAP_EXPIRES_AT`: ISO-Zeitpunkt höchstens 15 Minuten in der Zukunft; zehn Minuten lassen Zeit für die Einrichtung.
- `BOOTSTRAP_NAME`: Anzeigename für den ersten Admin.
- `RECOVERY_USER_ID`: nur bei Wiederherstellung die bestehende Admin-ID. Ohne diese ID ist Ersteinrichtung nur zulässig, solange noch kein aktiver Zugang besteht.

Eine technische Person kann die kurzfristigen Werte in einem privaten Terminal erzeugen. Das Beispiel schreibt ausschließlich in ein privates temporäres Verzeichnis; es führt keine Änderung an Cloudflare aus:

```sh
node --input-type=module <<'NODE'
import { randomBytes, createHash } from "node:crypto";
import { mkdtempSync, chmodSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const folder = mkdtempSync(join(tmpdir(), "monte-einrichtung-"));
chmodSync(folder, 0o700);
const token = randomBytes(32).toString("base64url");
const values = {
  BOOTSTRAP_TOKEN_HASH: createHash("sha256").update(token).digest("hex"),
  BOOTSTRAP_EXPIRES_AT: new Date(Date.now() + 10 * 60_000).toISOString(),
  BOOTSTRAP_NAME: "Max",
};
// Nur für Wiederherstellung ergänzen:
// values.RECOVERY_USER_ID = "bestehende-admin-id";
const file = join(folder, "secrets.json");
writeFileSync(file, JSON.stringify(values), { mode: 0o600 });
console.log("Temporäre Datei:", file);
console.log("Persönlicher Link: https://verwaltung.montessori-allgaeu.de/#invite=" + token);
NODE
```

Den ausgegebenen Dateipfad anschließend mit `npx wrangler secret bulk <Dateipfad> --config wrangler.admin.jsonc` übernehmen. Den Link nur an die betreffende Person weitergeben; sie bestätigt ihren eigenen Passkey. Bei erfolgreicher Wiederherstellung sperrt das Backend alte Passkeys und Sitzungen und verbraucht den Link. Danach alle vorhandenen temporären Secrets entfernen:

```sh
npx wrangler secret delete BOOTSTRAP_TOKEN_HASH --config wrangler.admin.jsonc
npx wrangler secret delete BOOTSTRAP_EXPIRES_AT --config wrangler.admin.jsonc
npx wrangler secret delete BOOTSTRAP_NAME --config wrangler.admin.jsonc
npx wrangler secret delete RECOVERY_USER_ID --config wrangler.admin.jsonc
```

Die letzte Zeile gilt nur, wenn das Recovery-Secret gesetzt wurde. Auch die private temporäre Datei entfernen. Tokens, Einrichtungslinks und Schlüssel niemals in Git, CI-Protokolle, Screenshots oder öffentliche Issues übernehmen. Ein abgelaufener Einrichtungsversuch erhält ein neues Token; kein permanentes Notfallpasswort einrichten.

## DNS-Wechsel mit erhaltenem Mailbetrieb

1. Die vollständige bisherige DNS-Zone exportieren und zusätzlich die aktuellen Nameserver, TTLs, DNSSEC-/DS-Einstellungen sowie GitHub-Pages-Domain- und HTTPS-Einstellungen sichern. Den automatischen Cloudflare-Scan gegen diesen Bestand prüfen; er ist kein vollständiger Export.
2. Sämtliche A-, AAAA-, CNAME-, MX-, TXT-, SRV-, CAA- und delegierten Einträge übernehmen. SPF, alle DKIM-Selektoren, DMARC, Verifikationen und gegebenenfalls Autodiscover ausdrücklich abgleichen. Mailhostnamen und ihre Zieladressen ausschließlich als DNS-Einträge ohne HTTP-Proxy führen. Domainregistrierung und Postfächer bleiben beim bisherigen Anbieter.
3. Cloudflare zunächst mit den bisherigen Website-Zielen vorbereiten. Wenn DNSSEC aktiv ist, den bisherigen DS-Eintrag passend zum Nameserverwechsel entfernen; keinen veralteten DS-Eintrag auf die neue Zone zeigen lassen.
4. Nameserver beim Registrar auf die dem Konto tatsächlich zugewiesenen Cloudflare-Nameserver umstellen. Alte Zone weiterhin betreiben. Autoritative Antworten sowie mindestens zwei unabhängige Resolver auf Vollständigkeit prüfen.
5. Mailversand und Empfang mit ausdrücklich abgestimmten Testnachrichten prüfen. SPF-, DKIM- und DMARC-Ergebnisse in den empfangenen Nachrichten kontrollieren. Die bloße Existenz des MX-Eintrags ist kein Nachweis funktionierender Zustellung.
6. Nach erfolgreichem Test die Webadressen an die geprüften Cloudflare-Deployments binden. Hauptdomain, `www`, Verwaltungsdomain, HTTPS, Downloads, alte Weiterleitungen und Passkey-Anmeldung kontrollieren.
7. Für `montessori-allgaeu.de` nach erfolgreichem Wechsel DNSSEC bei Cloudflare aktivieren und den neuen DS-Eintrag beim Registrar korrekt hinterlegen. Erneut auf gültige Auflösung ohne `SERVFAIL` prüfen. Für `montessori-allgaeu.com` bleibt DNSSEC auf ausdrücklichen Wunsch ausgeschaltet; dort keinen DS-Eintrag beauftragen.

### Weiterleitungsdomain `.com`

`montessori-allgaeu.com` wird im Cloudflare-Free-Tarif als eigene DNS-Zone verwaltet. Domainregistrierung und Mail bleiben bei Host Europe. Die Single-Redirect-Regel `COM auf DE weiterleiten` verwendet:

- Filter: `http.host in {"montessori-allgaeu.com" "www.montessori-allgaeu.com"}`
- Dynamisches Ziel: `concat("https://montessori-allgaeu.de", http.request.uri.path)`
- Status: `301`, mit aktivierter Option **Preserve query string**.

Beide Webadressen müssen den Cloudflare-Proxy verwenden. Die Regel benötigt keinen zusätzlichen Worker. Universal SSL stellt das kostenlose Zertifikat für die Hauptdomain und `www` nach Aktivierung der Zone bereit; ein gespeicherter Redirect allein bestätigt noch kein funktionierendes HTTPS. HTTP und HTTPS für beide Hosts einschließlich Unterseite und URL-Parametern prüfen, jeweils mit regulärer Zertifikatsvalidierung.

Mail- und FTP-Adressen bleiben ohne HTTP-Proxy. Weil der Proxy die öffentlich aufgelöste Web-IP verändert, ersetzt der SPF-Eintrag den bisherigen Mechanismus `a` durch die bisherige erlaubte IPv4-Adresse: `v=spf1 ip4:80.237.130.178 mx include:spf.server-he.de -all`. MX und DKIM bleiben erhalten. Cloudflare beantwortet `_domainconnect` mit seinem eigenen Anbieter-Endpunkt; dieser Eintrag steuert keine Mailzustellung.

Den gesicherten vollständigen Ausgangsbestand, den Registrarauftrag und die Ergebnisse der DNS-/HTTPS-Prüfungen im privaten Betriebsnachweis festhalten. Bei einem Rückfall auf die bisherigen Nameserver wird auch die bisherige Host-Europe-Weiterleitung wieder maßgeblich; deren HTTPS war vor dem Wechsel nicht erreichbar.

### Rückfall

Bei Webhosting-Problemen den letzten bekannten funktionierenden Cloudflare-Stand wiederherstellen. GitHub Pages ist seit dem 16. Oktober 2026 abgeschaltet und steht nicht mehr als unmittelbar nutzbarer Rückfall bereit. Alte GitHub-IP-Adressen deshalb nicht als funktionierendes Hostingziel wieder einsetzen. Code, Inhalte und Historie bleiben im Repository erhalten; sie ermöglichen einen erneuten geprüften Build und ein Cloudflare-Deployment. Mail-DNS bleibt unverändert.

Bei einem grundlegenden Fehler der DNS-Übernahme die gesicherten bisherigen Nameserver und die dazu passende DNSSEC-/DS-Konfiguration wiederherstellen. Auch ein Rückfall unterliegt DNS-TTLs; er ist keine sofortige weltweite Umschaltung. Die ursprüngliche Zone deshalb nicht vor Ablauf des Übergangs löschen.

## Produktivabnahme und abgeschaltete Altsysteme

Am 16. Oktober 2026 hat Max den produktiven Betrieb akzeptiert und ausdrücklich auf eine zusätzliche Wartefrist sowie einen gesonderten Content-Manager-Praxistest vor der Abschaltung verzichtet. Die unabhängige Prüfung der Abschaltung ergab keine verbleibende technische Abhängigkeit vom alten Hosting oder der alten CMS-App. Restliche DNS-Caches können noch zeitweise alte Ziele enthalten; eine weltweit abgeschlossene Cache-Erneuerung wurde nicht behauptet.

Die externen Schritte wurden anschließend ausgeführt und geprüft:

1. GitHub Pages wurde über **Unpublish site** abgeschaltet und die Custom-Domain-Zuordnung entfernt. Die bisherige `github.io`-Adresse liefert HTTP 404. Der GitHub-Pages-Deployment-Workflow ist entfernt; die verbleibende leere Pages-Einstellungsseite veröffentlicht ohne einen neuen Pages-Workflow nichts.
2. Die App **Pages CMS** wurde vollständig deinstalliert. Ihre Installation hatte ausschließlich Zugriff auf das Monte-Repository. Die separate App **Monte Verwaltung Allgaeu** bleibt installiert und wird weiterhin für die Veröffentlichung benötigt.
3. Die aktiven Workflows sind **Quality checks** und **Publish Monte**. Als Repository-Secret ist nur das weiterhin benötigte `CLOUDFLARE_API_TOKEN` vorhanden; es gab keine alten Hosting-Secrets zu entfernen.
4. Nach der Abschaltung lieferten Website, Verwaltung und ein veröffentlichter PDF-Download HTTP 200 mit gültigem HTTPS. `www` leitete mit Pfad und Parametern auf die Hauptdomain weiter. Beide Cloudflare-Deployments meldeten denselben Commit. Die Abschaltung änderte keine Mail-DNS-Einträge.

Screenshots, Zeitpunkt, DNS-Prüfungen und Versionsnachweise liegen im privaten Betriebsnachweis. Host Europe hat die DNSSEC-Hinterlegung für `.de` am 16. Oktober 2026 um 10:55 Uhr bestätigt. Anschließend wurden der passende DS-Eintrag und die validierte Signaturkette über Cloudflare, Google und Quad9 geprüft; auch Verwaltungsadresse und MX-Eintrag lösen mit gültiger DNSSEC-Validierung auf. Dafür wurde die ausdrücklich freigegebene einmalige Bearbeitungsgebühr von 5 Euro beauftragt. Für `.com` bleibt DNSSEC ausgeschaltet.

## Fehlerdiagnose

| Beobachtung                                 | Prüfen und handeln                                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Website erreichbar, Verwaltung unterbrochen | Workers-/DO-/KV-Free-Limits und Verwaltungsdeployment prüfen; keinen kostenpflichtigen Tarif aktivieren             |
| Anmeldung funktioniert, Inhalte fehlen      | App-ID, Installation, Repository-ID, PKCS#8-Schlüssel und GitHub-App-Berechtigungen prüfen                          |
| Passkey wird nicht angeboten                | Richtige Domain, Gerätespeicher und vorhandenen Passkey prüfen; bei Verlust neuer Einrichtungslink durch Admin      |
| Auftrag bleibt in Prüfung                   | Zugehörigen GitHub-Actions-Lauf prüfen; Status nicht mit einer bestätigten Veröffentlichung verwechseln             |
| Nur ein Deployment erfolgreich              | Fehlgeschlagenes Ziel korrigieren, geprüften Lauf wiederholen und beide `version.json` prüfen                       |
| PDF nach Wiederholung nicht verfügbar       | Uploadstatus prüfen; nach Ablauf der temporären Aufbewahrung erneut hochladen                                       |
| Mailprobleme nach DNS-Wechsel               | Gesicherte MX-/Mailhost-/SPF-/DKIM-/DMARC-Einträge und Proxy-Einstellungen vergleichen; gegebenenfalls DNS-Rückfall |
