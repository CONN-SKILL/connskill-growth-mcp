# CONNSKILL Growth Services MCP

Stand: 28.11.2026. Version 0.3.4 auf npm veröffentlicht (Markus mit 2FA-Bestätigung im Browser), npm latest 0.3.4, heruntergeladenes Archiv bytegleich zum vorbereiteten (SHA-256 `681872a4…18d6`, shasum `d6a8d4fe`). Sicherheitsupdate: x402 core, fetch und evm 2.30.0, transitives `hono` per audit fix, Audit 0 Befunde. Spiegel an den npm-Inhalt angeglichen (alle 14 Paketdateien gleich), dabei die drei Solana-Skripte und der neuere `payment-client.mjs` nachgezogen, die im Spiegel seit 0.3.3 fehlten. Smoke-Test im Spiegel bestanden. GitHub `25271ec`. MCP Registry: `io.github.CONN-SKILL/connskill-growth-mcp` 0.3.4, `isLatest: true`, veröffentlicht 28.11.2026 11:19:45 UTC (Anmeldung per GitHub-Gerätecode durch Markus).

Vorheriger Stand 27.10.2026: Version 0.3.3 auf GitHub (`023c4d1`) und npm veröffentlicht; npm latest 0.3.3, heruntergeladenes Archiv bytegleich zum lokal gepackten (shasum `34bf49ef`). Das veröffentlichte Paket liefert 78 Tools mit klaren Namen und ohne doppeltes „(free)“. MCP Registry latest 0.3.3 seit 14:03 (Login per GitHub-Gerätecode durch Markus). Glama zeigte um 12:52 und 14:05 noch die README von 0.3.2. Kein realer Zahlungstest in diesem Distributionsrelease.

Vorheriger Stand 16.10.2026: Version 0.3.2 auf GitHub, npm und MCP Registry, npm-Archiv bytegleich zu 114a04f.

Historischer Veröffentlichungsstand 18.09.2026: Version 0.3.0 ist auf GitHub, npm und in der offiziellen MCP Registry veröffentlicht und öffentlich geprüft. Status `e2e_verified` für Veröffentlichung, Paketintegrität und kostenlose MCP-Discovery; bezahlte Lieferung wurde bei dieser Abnahme nicht getestet.

## Auf einen Blick

MCP-Adapter und portabler Agenten-Skill für die Angebote von [agent.connskill.com](https://agent.connskill.com). Kostenlose Kataloge und Angebote brauchen keine Wallet. Bezahlte Anfragen sind getrennte, ausdrücklich autorisierte Käufe.

## Offen

- Glama: Übernahme von 0.3.3 (Auto-Release) nachprüfen.
- Externe Listings auf Ergebnisangebote ausrichten und deren tatsächliche Veröffentlichung prüfen.

## Regeln und Ablage

- [README.md](README.md): Nutzeranleitung und tatsächliche Veröffentlichungsgrenzen.
- [skills/connskill-growth/SKILL.md](skills/connskill-growth/SKILL.md): Aufträge und Kaufgrenzen.
- `index.mjs` und `skills/connskill-growth/scripts/`: MCP-Adapter und Zahlungsclient.
- `server.json`, `package.json`: getrennte Registry- und npm-Metadaten.
- Interne Entwicklung und Betriebsbelege liegen im CONNSKILL-STACK, Bereich automaton. Dieses Repository enthält nur öffentliche Distributionsdateien.

## Entscheidungen und Verlauf

18.09.2026: Der Local Market Check ist auf der Service-Website veröffentlicht. Die Distributionsunterlagen werden um dessen Ergebnis, freie Quote und genau einen Paketauftrag ergänzt. Ein Listing oder Download beweist keinen Verkauf. Keine Testzahlung im Rahmen dieser Dokumentationsarbeit.

18.09.2026: npm latest und MCP Registry latest jeweils 0.3.0 öffentlich bestätigt. Heruntergeladenes npm-Archiv bytegleich zum vorbereiteten Paket; kostenlose Probe erkennt 78 Tools inklusive Local Market Check und Quote. Ohne Wallet kein Kaufdispatch.

16.10.2026: npm-Archiv vollständig bytegleich zum geprüften Quellstand `6d0e33b`; npm/GitHub/MCP Registry jeweils 0.3.1. Glama-Build `01a1432e-71fe-73a4-a8c4-7ec1927c88b3` erfolgreich, Release 0.3.1 veröffentlicht. Build verwendet `npm ci`, Node 22 und den geprüften Commit; Inspektion ohne Wallet mit Zahlungscap null. Öffentlicher Hinweis „cannot be deployed“ entfernt. Automatische Kompatibilitätsprüfung wird im bestehenden CONNSKILL-Tageslauf geführt; keine automatischen Paketveröffentlichungen.

16.10.2026, Keyword-Vertrieb: README, Skill, Paket-, Registry- und Plugintexte auf Keyword Metrics und modellierte KI-Nachfrage ausgerichtet. Optionale X402_DISCOVERY_SOURCE wird als selbst gemeldete Kanalangabe in der MCP-Clientkennung übertragen. Keine Änderung an signierter URL, Kaufkörper oder Zahlungsgrenzen. Synthetischer Test bestätigt Kennung vor und nach der Signatur; kostenlose Liveprobe und Wallet-Sperre bestanden.

16.10.2026, Kaufstart: README erklärt jetzt den Übergang von kostenlosem Angebot zum einzeln freigegebenen Kauf: sichere lokale Wallet-Konfiguration, Base-USDC, Aufrufgrenze und erforderlicher MCP-Neustart. Gepinntes Beispiel bleibt auf 0.3.2 und startet mit gesperrten Zahlungen. Nur Dokumentation, keine Paketveröffentlichung oder neue Zahlung. Glama-Releasezuordnung weiterhin Gegenstand von Supportticket 146125547.

27.10.2026, Release 0.3.3: Elf generische Tool-Namen ersetzt (z. B. `board_jobs`, `analytics_site`, `service_status`, `agent_exchange`), doppeltes „(free)“ in 25 Beschreibungen entfernt. Push `3cbb73b..023c4d1`, npm publish mit 2FA-Bestätigung durch Markus. Belege: npm dist-tags latest 0.3.3, dist.shasum `34bf49efc6f635c303a6adaddf53e7dbb54d2f21` gleich lokalem Archiv, `cmp` bytegleich, Kontrollprobe 0.3.2 weicht ab; frisch installiertes Paket listet 78 Tools ohne Wallet, 0 doppelte „(free)“. MCP Registry am selben Tag nachgezogen: `mcp-publisher publish` 13:03:12 UTC, `isLatest` 0.3.3 mit npm-Paket 0.3.3, 0.3.2 nicht mehr latest, Kontrollprobe Version 9.9.9 gibt 404. Glama um 14:05 noch auf 0.3.2 (0 Treffer für 0.3.3, 8 für 0.3.2).
