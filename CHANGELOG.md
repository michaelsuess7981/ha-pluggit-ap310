# Changelog

Alle nennenswerten Änderungen an der **Pluggit Avent AP310** Home Assistant Integration werden in dieser Datei dokumentiert.

Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), und dieses Projekt folgt [Semantic Versioning](https://semver.org/lang/de/).

## [1.1.0] - 2026-12-16

### Hinzugefügt
- Vollständige Mehrsprachigkeit (Deutsch & Englisch) für den Konfigurationsfluss sowie alle Entitätsnamen über `strings.json` und `translations/`.
- Automatisierte GitHub Actions Workflows (`hassfest` und `HACS Validation`) zur Qualitätsprüfung für den offiziellen Marketplace.
- Ausführliche Konfigurations- und Registerdokumentation in der `README.md`.
- MIT-Lizenz (`LICENSE`) ergänzt.

### Geändert
- `manifest.json` um `issue_tracker` ergänzt und gemäß Home Assistant `hassfest`-Spezifikation alphabetisch sortiert.

## [1.0.0] - 2026-12-15

### Hinzugefügt
- Erstveröffentlichung der nativen Home Assistant Integration für **Pluggit Avent AP310** (UVC Controller via Modbus TCP/IP).
- UI-basierter Config Flow zur Einrichtung ohne manuelle YAML-Konfiguration.
- Zentraler `DataUpdateCoordinator` mit Unterstützung für 32-Bit-Register (Low/High-Word-Order), `CDAB`-Float-Dekodierung und Schreibbefehle via Modbus Function Code `0x10`.
- **Sensoren:** Temperaturen (T1–T5), Lüfterdrehzahlen (Fan 1 & 2), Lüfterstufe, Betriebsmodus, Bypass-Status, Vorheizregister-Leistung, Filter-Restlaufzeit, aktive Alarme, optionale Luftqualitätssensoren (RH, VOC, HAC1 CO2) sowie Diagnosewerte (Betriebsstunden, Switch A/B, Bypass-Grenzwerte).
- **Auswahlfelder (Select):** Lüfterstufe (0–4), Basis-Betriebsmodus (Manuell, Bedarf, Wochenprogramm) und aktives Wochenprogramm (1–11).
- **Schalter (Switch):** Manueller Bypass, Kamin-Modus, Abwesenheits-Modus, Sommer-Modus und Nachtmodus.
- **Wartungs-Buttons:** Filter-Timer zurücksetzen, aktiven Alarm quittieren und Systemzeit per Unix-Timestamp synchronisieren.
