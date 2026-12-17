# Pluggit Avent AP310 – Home Assistant Integration

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-41BDF5.svg?style=for-the-badge)](https://github.com/hacs/integration)
[![GitHub Release](https://img.shields.io/github/v/release/michaelsuess7981/ha-pluggit-ap310?style=for-the-badge&color=green)](https://github.com/michaelsuess7981/ha-pluggit-ap310/releases)
[![License](https://img.shields.io/github/license/michaelsuess7981/ha-pluggit-ap310?style=for-the-badge)](LICENSE)
[![Validate Integration](https://img.shields.io/github/actions/workflow/status/michaelsuess7981/ha-pluggit-ap310/validate.yml?style=for-the-badge&label=Validation)](https://github.com/michaelsuess7981/ha-pluggit-ap310/actions/workflows/validate.yml)

Native, lokale Home Assistant Integration für **Pluggit Avent AP310** Wohnraumlüftungsgeräte (UVC Controller) über **Modbus TCP/IP** – inklusive interaktiver Entitäten (`select`, `switch`, `button`), eigener Services sowie integriertem Lovelace-Widget (`pluggit-kwl-card`).

---

## Funktionsumfang

* **100 % Lokal & ohne Cloud:** Direkte Kommunikation über Port `502` im lokalen Netzwerk.
* **UI-Einrichtung (Config Flow):** Einfache Konfiguration über die Home Assistant Benutzeroberfläche inkl. automatischem Verbindungstest.
* **Interaktive Entitäten & Services:** Steuerung über `select`-, `switch`- und `button`-Entitäten sowie über die Services `pluggit_ap310.set_fan_speed`, `pluggit_ap310.set_operating_mode`, `pluggit_ap310.clear_alarm`, `pluggit_ap310.reset_filter` und `pluggit_ap310.set_week_program_day`.
* **Integrationsgestütztes Lovelace-Widget (`pluggit-kwl-card`):** Nutzt vorrangig die `pluggit_ap310`-Integration und deren Entitäten/Services (inkl. automatischem Modbus-Fallback).
* **Mehrsprachig:** Vollständige Unterstützung für **Deutsch** und **Englisch**.
* **Individuelles Wochenprogramm 11:** Freie Programmierung aller 24 Stunden pro Wochentag (Stufen `0`–`4` und `5` = Bedarf/Auto) direkt per Home Assistant Dienst.
* **Alle Hardware-Register abgedeckt:** Temperaturen, Lüfterdrehzahlen, Betriebsarten, Wochenprogramme, Sondermodi (Bypass, Kamin, Sommer, Nacht, Abwesend), Filterverwaltung, Alarm-Management und optionale Zusatzsensoren (Feuchte, VOC, CO₂).

---

## Voraussetzungen & Netzwerk-Hinweise

1. **Ethernet-Verbindung:** Die Pluggit AP310 muss per LAN-Kabel im selben Netzwerk wie Home Assistant erreichbar sein.
2. **Feste IP-Adresse:** Weise der Lüftungsanlage im Router (DHCP-Reservierung) oder über das Pluggit PC-Configuration-Tool eine feste IP-Adresse zu.
3. **Socket-Limit beachten:** Der UVC-Controller der AP310 erlaubt maximal **3 gleichzeitige Modbus-TCP-Verbindungen** auf Port `502` und trennt inaktive Sockets nach 60 Sekunden. Stelle sicher, dass nicht parallel das Pluggit PC-Tool, die Smartphone-App und weitere Smart-Home-Systeme alle 3 Sockets blockieren.

---

## Installation

### Option 1: Über HACS / Marketplace (Empfohlen)

1. Öffne in Home Assistant **HACS** (bzw. **Einstellungen → Marketplace**).
2. Klicke oben rechts auf das **Drei-Punkte-Menü (`⋮`)** und wähle **Benutzerdefinierte Repositories**.
3. Füge die URL dieses GitHub-Repositories ein (`https://github.com/michaelsuess7981/ha-pluggit-ap310`) und wähle als Kategorie **Integration**.
4. Suche nach **Pluggit Avent AP310** und klicke auf **Herunterladen**.
5. Starte Home Assistant neu.

### Option 2: Manuelle Installation

1. Lade das [aktuelle Release](https://github.com/michaelsuess7981/ha-pluggit-ap310/releases) herunter und entpacke das Archiv.
2. Kopiere den Ordner `custom_components/pluggit_ap310` in das Verzeichnis `/config/custom_components/` deiner Home Assistant Installation.
3. Starte Home Assistant neu.

---

## Konfiguration

1. Gehe in Home Assistant zu **Einstellungen → Geräte & Dienste**.
2. Klicke unten rechts auf **+ Integration hinzufügen**.
3. Suche nach **Pluggit Avent AP310**.
4. Gib folgende Parameter im Einrichtungsdialog ein:

| Parameter | Standardwert | Beschreibung |
| :--- | :--- | :--- |
| **IP-Adresse** | *(Pflichtfeld)* | Lokale IPv4-Adresse deiner Pluggit AP310 (z. B. `192.168.1.108`). |
| **Port** | `502` | Modbus TCP Port des UVC-Controllers. |
| **Abfrageintervall** | `15` | Intervall in Sekunden, in dem alle Register ausgelesen werden (Bereich: `5` bis `300` Sekunden). |

5. Nach Klick auf **Absenden** prüft die Integration die Verbindung und legt das Gerät **Pluggit Avent AP310** inklusive Seriennummer, Firmware-Version und allen Entitäten an.

---

## Services & Automatisierungen

### Lüfterstufe setzen (`pluggit_ap310.set_fan_speed`)

```yaml
action: pluggit_ap310.set_fan_speed
data:
  speed: 2
  auto_manual: true
```

### Betriebsmodus setzen (`pluggit_ap310.set_operating_mode`)

```yaml
action: pluggit_ap310.set_operating_mode
data:
  mode: demand # manual, demand, week_program, away_on/off, summer_on/off, fireplace_on/off, night_on/off, bypass_on/off
```

### Alarm quittieren & Filter-Timer zurücksetzen

```yaml
action: pluggit_ap310.clear_alarm
```

```yaml
action: pluggit_ap310.reset_filter
```

### Individuelles Wochenprogramm 11 programmieren (`pluggit_ap310.set_week_program_day`)

Die Pluggit AP310 bietet 10 feste Wochenprogramme (`Programm 1`–`10`) sowie das frei konfigurierbare **`Programm 11`**. Über den Dienst **`pluggit_ap310.set_week_program_day`** kannst du einzelne Tage oder die komplette Woche per Automation oder über **Entwicklerwerkzeuge → Aktionen (Dienste)** festlegen.

#### Zulässige Stundenwerte (24 Werte für 00:00 bis 23:59 Uhr)

* `0`: Lüfterstufe 0 (Aus/Min)
* `1`: Lüfterstufe 1
* `2`: Lüfterstufe 2
* `3`: Lüfterstufe 3
* `4`: Lüfterstufe 4 (Max)
* `5`: Bedarf / Auto (Demand-Steuerung über RH/VOC/CO₂)

#### Beispiel: Aktion in Home Assistant aufrufen

```yaml
action: pluggit_ap310.set_week_program_day
data:
  day: monday # monday, tuesday, wednesday, thursday, friday, saturday, sunday oder all
  activate_program_11: true
  # 24 Werte: 00-01 Uhr bis 23-24 Uhr
  hours: [1, 1, 1, 1, 1, 1, 2, 2, 5, 5, 5, 5, 5, 5, 5, 5, 3, 3, 3, 2, 2, 1, 1, 1]
```

Der aktuelle Zeitplan aller 7 Tage wird automatisch aus den Registern `40627`–`40668` ausgelesen und im Diagnose-Sensor **Wochenprogramm 11 (Zeitplan)** unter den Entitätsattributen angezeigt.

---

## Bereitgestellte Entitäten

### Sensoren

| Entität | Einheit | Register (PLC) | Beschreibung |
| :--- | :--- | :--- | :--- |
| **Außenluft T1** | `°C` | `40133` | Angesaugte Außenluft vor Wärmetauscher |
| **Zuluft T2** | `°C` | `40135` | Gefilterte, erwärmte Zuluft in die Wohnräume |
| **Abluft T3** | `°C` | `40137` | Abgesaugte Raumluft vor Wärmetauscher |
| **Fortluft T4** | `°C` | `40139` | Ausgeblasene Luft nach Wärmetauscher |
| **Raumtemperatur T5** | `°C` | `40141` | Temperaturfühler der Funkfernbedienung *(falls vorhanden)* |
| **Lüfter 1 Drehzahl** | `rpm` | `40101` | Drehzahl Lüfter 1 (Abluft bei Switch A, Zuluft bei Switch B) |
| **Lüfter 2 Drehzahl** | `rpm` | `40103` | Drehzahl Lüfter 2 (Zuluft bei Switch A, Abluft bei Switch B) |
| **Aktuelle Lüfterstufe** | `0–4` | `40325` | Aktive Lüfterstufe (`0` = Aus/Min bis `4` = Intensiv) |
| **Betriebsmodus** | Text | `40473` | Aktueller Zustand (`Standby`, `Manuell`, `Bedarf`, `Wochenprogramm`, `Abtauen`, etc.) |
| **Bypass Status** | Text | `40199` | Zustand der Wärmerückgewinnungs-Bypassklappe (`Geschlossen`, `Öffnet`, `Geöffnet`, `Schließt`) |
| **Vorheizregister Leistung** | `%` | `40161` | Aktuelle Auslastung des internen Vorheizregisters |
| **Filter Restlaufzeit** | `Tage` | `40555` | Verbleibende Tage bis zum nächsten Filterwechsel |
| **Filter Verschmutzungsgrad** | Status | `40613` | Laufzeit-/Verschmutzungsstatus (`0` = `< 33 %`, `1` = `< 67 %`, `2` = `< 100 %`, `3` = `> 100 % (Filterwechsel fällig)`) |
| **Aktiver Alarm** | Text | `40517` | Klartextmeldung bei Systemstörungen (z. B. `Kein Alarm`, `Abluftlüfter Alarm`) |
| **Luftfeuchtigkeit Abluft** | `%` | `40197` | Interner Feuchtesensor *(nur aktiv, falls verbaut)* |
| **VOC Luftqualität** | `ppm` | `40431` | Interner VOC-Sensor *(nur aktiv, falls verbaut)* |
| **CO2 Gehalt (HAC1)** | `ppm` | `40575` | Externer CO₂-Sensor über HAC1-Modul *(nur aktiv, falls verbaut)* |
| **Betriebsstunden** *(Diagnose)* | `h` | `40625` | Gesamtlaufzeit der Anlage seit Inbetriebnahme |
| **Geräteausführung** *(Diagnose)* | `A / B` | `40085/87` | Hardware-Schalterstellung für Links-/Rechts-Ausführung |
| **Bypass Min./Max. Temp** *(Diagnose)* | `°C` | `40445/47` | Temperatur-Schwellenwerte für die automatische Bypass-Steuerung |
| **Wochenprogramm 11 (Zeitplan)** *(Diagnose)* | Status | `40627–40668` | Dekodierter 24h-Zeitplan für Montag–Sonntag in den Entitätsattributen |

### Steuerung (Select & Switch)

* **Lüfterstufe (`select`):** Direkte Wahl der Stufe `0` bis `4` (schaltet die Anlage automatisch in den manuellen Modus).
* **Basis-Betriebsmodus (`select`):** Umschalten zwischen `Manuell`, `Bedarf (Demand)` und `Wochenprogramm`.
* **Wochenprogramm (`select`):** Auswahl zwischen den 10 vordefinierten Programmen (`Programm 1` bis `Programm 10`) sowie dem benutzerdefinierten `Programm 11`.
* **Manueller Bypass (`switch`):** Öffnet oder schließt den Bypass manuell für die hinterlegte Timeout-Dauer (`40169`: `0x0080` / `0x8080`).
* **Kamin-Modus (`switch`):** Aktiviert zeitbegrenzten Überdruckbetrieb zum sicheren Anfeuern eines Kamins (`0x0040` / `0x8040`).
* **Abwesenheits-Modus (`switch`):** Schaltet in den Energiesparbetrieb mit minimaler Luftmenge (`0x0010` / `0x8010`).
* **Sommer-Modus (`switch`):** Betreibt ausschließlich den Abluftventilator zur nächtlichen Abkühlung (`0x0800` / `0x8800`).
* **Nachtmodus (`switch`):** Aktiviert oder deaktiviert die Nachtabsenkung (`0x0020` / `0x8020`).

### Wartungs-Buttons (Konfiguration)

* **Filter-Timer zurücksetzen:** Setzt den Filterzähler nach einem Filterwechsel auf den Standardwert zurück (`40559 = 1`).
* **Aktiven Alarm quittieren:** Bestätigt den aktuell anstehenden Alarmcode im Controller (`40515`).
* **Uhrzeit synchronisieren:** Überträgt die aktuelle Home Assistant Systemzeit als Unix-Timestamp an die Lüftungsanlage (`40111`).

---

## Fehlerbehebung

* **Integration meldet „Verbindung fehlgeschlagen“:**
  * Prüfe, ob Port `502` erreichbar ist und keine Firewall den Zugriff blockiert.
  * Schließe die Pluggit-App oder das PC-Tool und warte 60 Sekunden, damit freie Modbus-Sockets wieder freigegeben werden.
* **Optionale Sensoren (T5, RH, VOC, CO₂) zeigen `Unbekannt`:**
  * Wenn diese Sensoren hardwareseitig nicht in deiner AP310 verbaut sind, liefert das Gerät laut Spezifikation den Wert `0` (bzw. ungültige Temperaturwerte), den die Integration automatisch als `None` (`Unbekannt`) filtert. Du kannst nicht benötigte Entitäten in Home Assistant einfach deaktivieren.

---

## Lovelace-Widget (`pluggit-kwl-card`)

Das Widget (`pluggit-kwl-card.js`) wird bei aktiver Integration automatisch unter `/pluggit_ap310/pluggit-kwl-card.js` registriert und steht zusätzlich unter `www/pluggit-kwl-card/pluggit-kwl-card.js` bereit. Es nutzt vorrangig die Entitäten und Services der `pluggit_ap310`-Integration für Lüfterstufe, Betriebsmodus, Filter-Reset und Alarm-Quittierung (mit automatischem Modbus-Fallback).

```yaml
type: custom:pluggit-kwl-card
title: Pluggit Wohnraumlüftung
```

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
