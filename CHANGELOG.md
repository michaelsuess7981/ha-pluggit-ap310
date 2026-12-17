# Changelog

Alle nennenswerten Änderungen an der **Pluggit Avent AP310** Home Assistant Integration werden in dieser Datei dokumentiert.

Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), und dieses Projekt folgt [Semantic Versioning](https://semver.org/lang/de/).

## [1.4.16] - 2026-12-17

### Geändert
- **Modbus-Felder aus Karteneditor & Konfiguration entfernt (`pluggit-kwl-card.js`):** Alle Modbus-Optionen (`modbus_hub`, `modbus_slave`, `use_32bit_array`, `use_bitmask_mode`) und Schreib-/Diagnose-Registerfelder (`reg_fan_speed`, `reg_set_mode`, `reg_filter_reset`, `reg_alarm_clear`, `(Reg ...)`-Labels) wurden aus dem Visuellen Editor sowie den Standard-/Konfigurationswerten entfernt.

## [1.4.15] - 2026-12-17

### Geändert
- **Modbus-Fallback aus Widget entfernt (`pluggit-kwl-card.js`):** Schreibaktionen für Lüfterstufe, Betriebsmodus, Alarm-Quittierung und Filter-Reset laufen ausschließlich über die `pluggit_ap310`-Services und -Entitäten (`select`, `switch`, `button`) ohne `modbus.write_register`-Fallback.

## [1.4.14] - 2026-12-17

### Behoben
- **Click-Handler für Sensor- und Lüfter-Kacheln (`pluggit-kwl-card.js`):** Die `click`-Listener für `.clickable-entity` waren fälschlicherweise im Callback von `btn-filter-reset` verschachtelt und werden nun direkt beim Initialisieren der Karte registriert.

## [1.4.13] - 2026-12-17

### Behoben
- **More-Info-Dialog für Sensor-Kacheln (`pluggit-kwl-card.js`):** Automatische Entitätserkennung über `hass.states` mit Fallback auf Pluggit-Entitätsnamen sowie Dispatch von `hass-more-info` auf `this` und `home-assistant`/`window`, damit die Sensorübersicht zuverlässig öffnet.

## [1.4.12] - 2026-12-17

### Geändert
- **Verschmutzungsgrad farbig hervorgehoben (`pluggit-kwl-card.js`):** Der Status des Verschmutzungsgrads (`< 33 %`, `< 67 %` / `< 100 %`, `> 100 %`) wird analog zur Alarmanzeige farbig hinterlegt (grün / gelb / pulsierend rot).
- **Klickbare Sensor-Kacheln (`T1`–`T4` & `Lüfter 1`/`2`):** Klick auf die Temperaturkarten (`T1`–`T4`) sowie die Lüfterkacheln (`Lüfter 2 IN` / `Lüfter 1 OUT`) öffnet nun per Standardaktion (`hass-more-info`) die jeweilige Sensorübersicht.

## [1.4.11] - 2026-12-17

### Behoben
- **Fehlende Konstante `FILTER_DIRT_STATES` in `const.py`:** `FILTER_DIRT_STATES` (`0`–`3`) wird in `const.py` bereitgestellt, sodass `sensor.py` sauber importiert werden kann (`ImportError: cannot import name 'FILTER_DIRT_STATES'`).

## [1.4.10] - 2026-12-17

### Behoben
- **Falscher Modulpfad beim Vorladen der Plattformen (`__init__.py`):** `__name__` (`custom_components.pluggit_ap310`) wird jetzt direkt mit `.{platform.value}` kombiniert (`custom_components.pluggit_ap310.sensor` usw.), wodurch `ModuleNotFoundError: No module named 'custom_components.sensor'` behoben ist.

## [1.4.9] - 2026-12-17

### Behoben
- **Blocking `import_module` beim Setup verhindert:** Plattform-Module (`sensor`, `select`, `switch`, `button`) werden vor `async_forward_entry_setups` im Executor vorgeladen, um Blockierungen im Home-Assistant-Event-Loop zu vermeiden.
- **Veraltete Konstante ersetzt:** `CONCENTRATION_PARTS_PER_MILLION` in `sensor.py` durch `UnitOfRatio.PARTS_PER_MILLION` ersetzt (Deprecation-Warnung ab HA Core 2027.8 behoben).

## [1.4.8] - 2026-12-17

### Geändert
- **Filterstatus / Verschmutzungsgrad (`40613`):** Statuscodes `0` (`< 33 %`), `1` (`< 67 %`), `2` (`< 100 %`) und `3` (`> 100 % (Filterwechsel fällig)`) werden im Sensor `filter_dirt` sowie im Lovelace-Widget (`pluggit-kwl-card.js`) als Klartext-Status ausgewertet und angezeigt.

## [1.4.7] - 2026-12-17

### Behoben
- **Betriebsmodus-Anzeige & Markierung im Widget:** Zeichenketten wie `"Wochenprogramm"` oder `"Bedarf (Demand)"` vom Status-Sensor werden jetzt sauber auf den jeweiligen Modus-Code abgebildet, sodass Badge, Statuszeile und Modus-Buttons korrekt dargestellt und markiert werden.

## [1.4.6] - 2026-12-17

### Hinzugefügt
- **Integrations-Services für Steuerung & Wartung:** Neue Services `pluggit_ap310.set_fan_speed`, `pluggit_ap310.set_operating_mode`, `pluggit_ap310.clear_alarm` und `pluggit_ap310.reset_filter` inklusive Übersetzungen in `de.json` und `en.json`.
- **Interaktive Plattform-Entitäten (`select`, `switch`, `button`):** Wiederherstellung und Aktualisierung der Entitäten für Lüfterstufe, Basis-Betriebsmodus, Wochenprogramm, Sondermodi sowie Filter-Reset, Alarm-Quittierung und Zeitsynchronisation (inkl. Firmware-Version in `DeviceInfo`).

### Geändert
- **Widget auf Integrationsnutzung umgestellt:** `pluggit-kwl-card.js` verwendet nun vorrangig die `pluggit_ap310`-Services und -Entitäten (`select`, `switch`, `button`) für Lüfterstufe, Betriebsmodus, Filter-Reset und Alarm-Quittierung und fällt bei Bedarf automatisch auf `modbus.write_register` zurück.
- Einrückung von `_resolve_coordinator` und den Service-Handlern in `__init__.py` korrigiert, sodass die `hassfest`-Syntaxprüfung (`config_schema`) sauber durchläuft.

## [1.4.0] - 2026-12-17

### Hinzugefügt
- **Lovelace-Widget (`pluggit-kwl-card`):** Eigenständige Custom Card (`www/pluggit-kwl-card/pluggit-kwl-card.js`) auf Basis von `michaelsuess7981/pluggit-kwl-card` zur übersichtlichen Darstellung der integrierten Sensoren (Temperaturen, Lüfter, Luftqualität sowie System- und Komponentendiagnose).

## [1.3.0] - 2026-12-17

### Hinzugefügt
- **Diagnose-Sensoren für Seriennummer, Systemname und installierte Komponenten:** Neue Entitäten `Seriennummer` (`40005`/`40007`), `Systemname` (`40009`+) sowie `Installierte Komponenten` (inklusive `components_list` und `system_id_mask` in den Attributen).

## [1.2.0] - 2026-12-16

### Hinzugefügt
- **Individuelle Programmierung von Wochenprogramm 11:** Neuer Home Assistant Service `pluggit_ap310.set_week_program_day` zum Programmieren einzelner Wochentage (`monday`–`sunday`) oder der kompletten Woche (`all`) im 24-Stunden-Raster (Stufen `0`–`4` sowie `5` für Bedarf/Auto) gemäß Kapitel 4.10 der Pluggit Modbus-Spezifikation.
- **Zeitplan-Sensor:** Neuer Diagnose-Sensor `Wochenprogramm 11 (Zeitplan)`, der die aktuellen Stundenwerte für alle 7 Wochentage aus den Registern `40627`–`40668` dekodiert und als Attribute anzeigt.
- `services.yaml` mit UI-Feldern und Übersetzungen für Automationen und Entwicklerwerkzeuge.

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
- Sensoren, Auswahlfelder (Select), Sondermodus-Schalter (Switch) und Wartungs-Buttons.
