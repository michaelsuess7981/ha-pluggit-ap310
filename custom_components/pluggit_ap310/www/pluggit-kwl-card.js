/**
 * Pluggit KWL Card for Home Assistant (HACS / Lovelace Custom Card)
 * v1.2.0 - Nutzt Pluggit 32-Bit Register-Arrays [wert, 0] (Function Code 0x10)
 * sowie Write Slave/Unit 255 (mit automatischem Fallback zwischen slave & unit).
 */

const CARD_VERSION = "1.4.0";

console.info(
  `%c PLUGGIT-KWL-CARD %c v${CARD_VERSION} `,
  "color: #0b0f17; background: #38bdf8; font-weight: 700;",
  "color: #38bdf8; background: #1e293b; font-weight: 700;"
);

const DEFAULT_ENTITIES = {
  fan_out: "sensor.pluggit_avent_ap310_lufter_1_drehzahl",
  fan_in: "sensor.pluggit_avent_ap310_lufter_2_drehzahl",
  temp_t1: "sensor.pluggit_avent_ap310_aussenluft_t1",
  temp_t2: "sensor.pluggit_avent_ap310_zuluft_t2",
  temp_t3: "sensor.pluggit_avent_ap310_abluft_t3",
  temp_t4: "sensor.pluggit_avent_ap310_fortluft_t4",
  set_mode: "sensor.pluggit_avent_ap310_betriebsmodus",
  fan_speed: "sensor.pluggit_avent_ap310_aktuelle_lufterstufe",
  servo_flow: "sensor.pluggit_avent_ap310_installierte_komponenten",
  pluggit_mode: "sensor.pluggit_avent_ap310_betriebsmodus",
  alarm: "sensor.pluggit_avent_ap310_aktiver_alarm",
  filter_remaining: "sensor.pluggit_avent_ap310_filter_restlaufzeit",
  filter_lifetime: "sensor.pluggit_avent_ap310_filter_lebenszeit",
  filter_dirt: "sensor.pluggit_avent_ap310_filter_verschmutzungsgrad",
  filter_reset: "button.pluggit_avent_ap310_filter_timer_zurucksetzen",
  filter_reset_button: "button.pluggit_avent_ap310_filter_timer_zurucksetzen",
  alarm_clear_button: "button.pluggit_avent_ap310_aktiven_alarm_quittieren",
  speed_select: "select.pluggit_avent_ap310_lufterstufe",
  mode_select: "select.pluggit_avent_ap310_basis_betriebsmodus",
  away_switch: "switch.pluggit_avent_ap310_abwesenheits_modus",
  work_hours: "sensor.pluggit_avent_ap310_betriebsstunden"
};

const STATUS_MODES_MAP = {
  0: "Standby",
  1: "Manuell",
  2: "Bedarf (Demand)",
  3: "Wochenprogramm",
  4: "Servo-Flow",
  5: "Abwesend",
  6: "Sommer",
  7: "Kamin",
  8: "Nachtkühlung"
};

// Vollständiges Alarm-Mapping (Code 0-15) aus Pluggit Modbus Doku Kapitel 4.9 (40517 / Reg 516)
const ALARM_CODES_MAP = {
  0: "Kein Alarm",
  1: "Abluftventilator-Alarm",
  2: "Zuluftventilator-Alarm",
  3: "Bypass-Alarm",
  4: "Temperaturfühler-Alarm T1",
  5: "Temperaturfühler-Alarm T2",
  6: "Temperaturfühler-Alarm T3",
  7: "Temperaturfühler-Alarm T4",
  8: "Temperaturfühler-Alarm T5",
  9: "Feuchtesensor-Alarm (RH)",
  10: "Alarm Outdoor 13",
  11: "Alarm Supply 5",
  12: "Feueralarm",
  13: "Kommunikationsalarm",
  14: "Feuerthermostat-Alarm",
  15: "Hochwasser- / Kondensatstand-Alarm"
};

const WRITE_MODE_BITMASKS = {
  1: 4,     // Manuell -> Bit 2 (Wert 4 -> [4, 0])
  2: 2,     // Bedarf -> Bit 1 (Wert 2 -> [2, 0])
  3: 8,     // Wochenprogramm -> Bit 3 (Wert 8 -> [8, 0])
  5: 128,   // Abwesend -> Bit 7 (Wert 128 -> [128, 0])
  6: 2048,  // Sommer -> Bit 11 (Wert 2048 -> [2048, 0])
  7: 64     // Kamin -> Bit 6 (Wert 64 -> [64, 0])
};

class PluggitKwlCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._rendered = false;
    this._toastTimer = null;
  }

  static getConfigElement() {
    return document.createElement("pluggit-kwl-card-editor");
  }

  static getStubConfig() {
    return {
      title: "Pluggit Wohnraumlüftung",
      modbus_hub: "pluggit",
      modbus_slave: 255,
      use_32bit_array: true,
      reg_fan_speed: 324,
      reg_set_mode: 168,
      reg_filter_reset: 558,
      reg_alarm_clear: 515,
      use_bitmask_mode: true,
      auto_manual_on_speed: true,
      show_servo_flow: false,
      show_work_hours: true,
      entities: { ...DEFAULT_ENTITIES }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Ungültige Konfiguration für Pluggit KWL Card");
    }
    this._config = {
      title: config.title || "Pluggit Wohnraumlüftung",
      modbus_hub: config.modbus_hub || "pluggit",
      modbus_slave: config.modbus_slave !== undefined ? Number(config.modbus_slave) : 255,
      use_32bit_array: config.use_32bit_array !== false,
      reg_fan_speed: config.reg_fan_speed !== undefined ? Number(config.reg_fan_speed) : 324,
      reg_set_mode: config.reg_set_mode !== undefined ? Number(config.reg_set_mode) : 168,
      reg_filter_reset: config.reg_filter_reset !== undefined ? Number(config.reg_filter_reset) : 558,
      reg_alarm_clear: config.reg_alarm_clear !== undefined ? Number(config.reg_alarm_clear) : 515,
      use_bitmask_mode: config.use_bitmask_mode !== false,
      auto_manual_on_speed: config.auto_manual_on_speed !== false,
      show_servo_flow: config.show_servo_flow === true,
      show_work_hours: config.show_work_hours !== false,
      entities: {
        ...DEFAULT_ENTITIES,
        ...(config.entities || {})
      }
    };
    if (this._hass) {
      this._update();
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._rendered) {
      this._renderSkeleton();
      this._rendered = true;
    }
    this._update();
  }

  getCardSize() {
    return 7;
  }

  _resolveMoreInfoEntityId(entityKey) {
    if (!this._hass) return null;
    const configured = this._config.entities && this._config.entities[entityKey];
    if (configured && this._hass.states[configured]) {
      return configured;
    }

    const fallbackMap = {
      temp_t1: ["_aussenluft_t1", "_outdoor_air_t1", "_t1"],
      temp_t2: ["_zuluft_t2", "_supply_air_t2", "_t2"],
      temp_t3: ["_abluft_t3", "_extract_air_t3", "_t3"],
      temp_t4: ["_fortluft_t4", "_exhaust_air_t4", "_t4"],
      fan_in: ["_lufter_2_drehzahl", "_fan_2_speed", "_fan_in"],
      fan_out: ["_lufter_1_drehzahl", "_fan_1_speed", "_fan_out"]
    };

    const suffixes = fallbackMap[entityKey] || [];
    const found = this._findEntityBySuffix("sensor", suffixes);
    if (found) return found;

    return configured || null;
  }

  _openMoreInfo(entityKey) {
    if (!this._hass) return;
    const entityId = this._resolveMoreInfoEntityId(entityKey);
    if (!entityId) {
      this._showToast(`Keine Entität für "${entityKey}" konfiguriert`, true);
      return;
    }
    if (!this._hass.states[entityId]) {
      this._showToast(`Entität "${entityId}" nicht in HA gefunden`, true);
      return;
    }

    // Standard Home Assistant Event (wird von Frontend & Custom-Karten ausgewertet)
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true
      })
    );

    // Fallback über window/document falls ShadowRoot-Event abgefangen wird
    const haMain = document.querySelector("home-assistant");
    const target = haMain || window;
    if (target && target !== this) {
      target.dispatchEvent(
        new CustomEvent("hass-more-info", {
          detail: { entityId },
          bubbles: true,
          composed: true
        })
      );
    }
    if (window !== this && window !== target) {
      window.dispatchEvent(
        new CustomEvent("hass-more-info", {
          detail: { entityId },
          bubbles: true,
          composed: true
        })
      );
    }

    // Zusätzlich history/more-info hash/state unterstützen, falls Dialog blockiert wird
    try {
      const haEl = document.querySelector("home-assistant");
      if (haEl && typeof haEl._moreInfoEl === "function") {
        // HA verwaltet den Dialog intern über hass-more-info
      }
    } catch (_) {}
  }

  _showToast(message, isError = false) {
    if (!this._rendered) return;
    const toast = this.shadowRoot.getElementById("kwl-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = isError ? "toast show error" : "toast show";
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      toast.className = "toast";
    }, 4000);
  }

  _resolveModeState(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === "") {
      return { code: null, label: "—" };
    }

    if (typeof rawVal === "number" && !isNaN(rawVal)) {
      const code = Math.round(rawVal);
      return {
        code,
        label: STATUS_MODES_MAP[code] || `Code ${code}`
      };
    }

    const strVal = String(rawVal).trim();
    const numericMatch = strVal.match(/^(-?\d+)$/);
    if (numericMatch) {
      const code = Number(numericMatch[1]);
      return {
        code,
        label: STATUS_MODES_MAP[code] || `Code ${code}`
      };
    }

    const norm = strVal.toLowerCase();
    const aliasToCode = [
      { code: 0, keys: ["standby", "aus", "off", "idle"] },
      { code: 1, keys: ["manuell", "manual"] },
      { code: 2, keys: ["bedarf", "demand"] },
      { code: 3, keys: ["wochenprogramm", "woche", "week program", "week_program", "schedule"] },
      { code: 4, keys: ["servo-flow", "servoflow", "servo flow"] },
      { code: 5, keys: ["abwesend", "abwesenheit", "away"] },
      { code: 6, keys: ["sommer", "summer"] },
      { code: 7, keys: ["kamin", "fireplace"] },
      { code: 8, keys: ["nachtkühlung", "nachtkuehlung", "nachtmodus", "night"] }
    ];

    for (const entry of aliasToCode) {
      if (entry.keys.some((k) => norm === k || norm.includes(k))) {
        const displayLabel = entry.code === 3 && norm === "wochenprogramm"
          ? "Wochenprogramm"
          : (STATUS_MODES_MAP[entry.code] || strVal);
        return { code: entry.code, label: displayLabel };
      }
    }

    return { code: null, label: strVal };
  }

  _formatFilterDirt(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === "") {
      return "Status: --";
    }
    const map = {
      0: "< 33 %",
      1: "< 67 %",
      2: "< 100 %",
      3: "> 100 % (Wechsel fällig)"
    };
    const num = Number(rawVal);
    if (!isNaN(num) && Number.isInteger(num) && map[num]) {
      return `${map[num]} (Code ${num})`;
    }
    const str = String(rawVal).trim();
    if (str.includes("< 33") || str.includes("<33")) return `${str} (Code 0)`;
    if (str.includes("< 67") || str.includes("<67")) return `${str} (Code 1)`;
    if (str.includes("< 100") || str.includes("<100")) return `${str} (Code 2)`;
    if (str.includes("> 100") || str.includes(">100")) return `${str} (Code 3)`;
    return `Status: ${str}`;
  }

  _getVal(key, fallback = null) {
    if (!this._hass || !this._config.entities) return fallback;
    const entityId = this._config.entities[key];
    if (!entityId) return fallback;
    const stateObj = this._hass.states[entityId];
    if (!stateObj || stateObj.state === "unknown" || stateObj.state === "unavailable") {
      return fallback;
    }
    const num = parseFloat(stateObj.state);
    return isNaN(num) ? stateObj.state : num;
  }

  _findEntityBySuffix(domainPrefix, suffixes) {
    if (!this._hass || !this._hass.states) return null;
    const ids = Object.keys(this._hass.states).filter((id) => id.startsWith(`${domainPrefix}.`));
    for (const sfx of suffixes) {
      const match = ids.find((id) => id.includes("pluggit") && id.endsWith(sfx));
      if (match) return match;
    }
    for (const sfx of suffixes) {
      const match = ids.find((id) => id.endsWith(sfx));
      if (match) return match;
    }
    return null;
  }

  _getIntegrationEntity(key, domainPrefix, fallbackSuffixes) {
    const configured = this._config.entities && this._config.entities[key];
    if (configured && this._hass && this._hass.states[configured]) {
      return configured;
    }
    return this._findEntityBySuffix(domainPrefix, fallbackSuffixes);
  }

  _hasPluggitIntegration() {
    return Boolean(
      this._hass &&
      this._hass.services &&
      this._hass.services.pluggit_ap310
    );
  }

  async _callPluggitService(serviceName, data = {}) {
    if (!this._hass || !this._hasPluggitIntegration()) return false;
    try {
      await this._hass.callService("pluggit_ap310", serviceName, data);
      return true;
    } catch (err) {
      console.warn(`Pluggit integration service ${serviceName} failed:`, err);
      return false;
    }
  }

  async _pressButtonOrService(entityKey, fallbackSuffixes, serviceName) {
    const btnEntity = this._getIntegrationEntity(entityKey, "button", fallbackSuffixes);
    if (btnEntity && this._hass) {
      try {
        await this._hass.callService("button", "press", { entity_id: btnEntity });
        return true;
      } catch (err) {
        console.warn(`Button press failed for ${btnEntity}:`, err);
      }
    }
    return this._callPluggitService(serviceName);
  }

  async _writeModbusRegister(address, rawValue) {
    if (!this._hass) return false;
    const hub = this._config.modbus_hub || "pluggit";
    const unitId = Number(this._config.modbus_slave !== undefined ? this._config.modbus_slave : 255);
    const numVal = Number(rawValue);
    const payloadValue = this._config.use_32bit_array ? [numVal, 0] : numVal;

    try {
      await this._hass.callService("modbus", "write_register", {
        hub: hub,
        slave: unitId,
        address: Number(address),
        value: payloadValue
      });
      return true;
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (msg.includes("slave") || msg.includes("unit") || msg.includes("extra keys")) {
        try {
          await this._hass.callService("modbus", "write_register", {
            hub: hub,
            unit: unitId,
            address: Number(address),
            value: payloadValue
          });
          return true;
        } catch (err2) {
          console.error("Pluggit Modbus Write Error (unit fallback):", err2);
          this._showToast(`Modbus Fehler (Reg ${address}): ${err2.message || err2}`, true);
          return false;
        }
      }
      console.error("Pluggit Modbus Write Error:", err);
      this._showToast(`Modbus Fehler (Reg ${address}): ${msg}`, true);
      return false;
    }
  }

  _refreshEntities() {
    if (!this._hass || !this._config.entities) return;
    const toUpdate = [
      this._config.entities.fan_speed,
      this._config.entities.pluggit_mode,
      this._config.entities.set_mode,
      this._config.entities.fan_in,
      this._config.entities.fan_out
    ].filter(Boolean);

    if (toUpdate.length > 0) {
      setTimeout(() => {
        this._hass.callService("homeassistant", "update_entity", {
          entity_id: toUpdate
        }).catch(() => {});
      }, 700);
    }
  }

  async _handleFanSpeedClick(level) {
    const autoManual = this._config.auto_manual_on_speed !== false;
    const speedSelectEntity = this._getIntegrationEntity("speed_select", "select", ["_lufterstufe", "_fan_speed_step", "_speed_select"]);
    const modeSelectEntity = this._getIntegrationEntity("mode_select", "select", ["_basis_betriebsmodus", "_basic_operation_mode", "_mode_select"]);

    let handledViaIntegration = false;
    if (this._hasPluggitIntegration()) {
      handledViaIntegration = await this._callPluggitService("set_fan_speed", {
        speed: Number(level),
        auto_manual: autoManual
      });
    } else if (speedSelectEntity && this._hass) {
      const stateObj = this._hass.states[speedSelectEntity];
      const options = (stateObj && stateObj.attributes && stateObj.attributes.options) || [];
      const matchedOpt = options.find((o) => String(o).startsWith(String(level))) || options[level];
      if (matchedOpt) {
        if (autoManual && modeSelectEntity) {
          await this._hass.callService("select", "select_option", {
            entity_id: modeSelectEntity,
            option: "Manuell"
          }).catch(() => {});
        }
        await this._hass.callService("select", "select_option", {
          entity_id: speedSelectEntity,
          option: matchedOpt
        });
        handledViaIntegration = true;
      }
    }

    if (handledViaIntegration) {
      this._showToast(`Lüfterstufe ${level} über Integration gesetzt`);
      this._refreshEntities();
      return;
    }

    const regSpeed = this._config.reg_fan_speed;
    const regMode = this._config.reg_set_mode;
    if (autoManual) {
      const manualVal = this._config.use_bitmask_mode ? 4 : 1;
      await this._writeModbusRegister(regMode, manualVal);
    }
    const ok = await this._writeModbusRegister(regSpeed, level);
    if (ok) {
      const dispVal = this._config.use_32bit_array ? `[${level}, 0]` : level;
      this._showToast(`Lüfterstufe ${level} gesendet (Reg ${regSpeed}: ${dispVal})`);
      this._refreshEntities();
    }
  }

  async _handleModeClick(uiModeCode) {
    const label = STATUS_MODES_MAP[uiModeCode] || `Code ${uiModeCode}`;
    const modeSelectEntity = this._getIntegrationEntity("mode_select", "select", ["_basis_betriebsmodus", "_basic_operation_mode", "_mode_select"]);
    const awaySwitchEntity = this._getIntegrationEntity("away_switch", "switch", ["_abwesenheits_modus", "_away_mode"]);

    let handledViaIntegration = false;
    if (uiModeCode === 5 && awaySwitchEntity && this._hass) {
      await this._hass.callService("switch", "turn_on", { entity_id: awaySwitchEntity });
      handledViaIntegration = true;
    } else if (this._hasPluggitIntegration()) {
      const svcModeMap = { 1: "manual", 2: "demand", 3: "week_program", 5: "away_on" };
      const svcMode = svcModeMap[uiModeCode];
      if (svcMode) {
        handledViaIntegration = await this._callPluggitService("set_operating_mode", { mode: svcMode });
      }
    }

    if (!handledViaIntegration && modeSelectEntity && this._hass && [1, 2, 3].includes(uiModeCode)) {
      const stateObj = this._hass.states[modeSelectEntity];
      const options = (stateObj && stateObj.attributes && stateObj.attributes.options) || [];
      const optMap = { 1: "Manuell", 2: "Bedarf", 3: "Wochenprogramm" };
      const targetPrefix = optMap[uiModeCode] || label;
      const matchedOpt = options.find((o) => String(o).toLowerCase().includes(targetPrefix.toLowerCase()));
      if (matchedOpt) {
        await this._hass.callService("select", "select_option", {
          entity_id: modeSelectEntity,
          option: matchedOpt
        });
        handledViaIntegration = true;
      }
    }

    if (handledViaIntegration) {
      this._showToast(`Modus "${label}" über Integration gesetzt`);
      this._refreshEntities();
      return;
    }

    const regMode = this._config.reg_set_mode;
    const writeValue = this._config.use_bitmask_mode
      ? (WRITE_MODE_BITMASKS[uiModeCode] !== undefined ? WRITE_MODE_BITMASKS[uiModeCode] : uiModeCode)
      : uiModeCode;

    const ok = await this._writeModbusRegister(regMode, writeValue);
    if (ok) {
      const dispVal = this._config.use_32bit_array ? `[${writeValue}, 0]` : writeValue;
      this._showToast(`Modus "${label}" gesendet (Reg ${regMode}: ${dispVal})`);
      this._refreshEntities();
    }
  }

  async _handleAlarmClear() {
    const alarmVal = this._getVal("alarm");
    const alarmNum = typeof alarmVal === "number" ? Math.round(alarmVal) : 0;

    if (alarmNum <= 0) {
      this._showToast("Kein aktiver Alarm zum Quittieren vorhanden");
      return;
    }

    const alarmText = ALARM_CODES_MAP[alarmNum] || `Alarm #${alarmNum}`;
    const useIntegration = this._hasPluggitIntegration() || Boolean(this._getIntegrationEntity("alarm_clear_button", "button", ["_aktiven_alarm_quittieren", "_clear_active_alarm", "_clear_alarm"]));
    const regClear = this._config.reg_alarm_clear !== undefined ? this._config.reg_alarm_clear : 515;
    const payloadDisp = this._config.use_32bit_array ? `[${alarmNum}, 0]` : alarmNum;
    const promptMsg = useIntegration
      ? `Alarm #${alarmNum} (${alarmText}) über die Pluggit-Integration quittieren?`
      : `Alarm #${alarmNum} (${alarmText}) wirklich quittieren? (Schreibt ${payloadDisp} auf Modbus Register ${regClear})`;

    if (confirm(promptMsg)) {
      if (useIntegration) {
        const okInt = await this._pressButtonOrService(
          "alarm_clear_button",
          ["_aktiven_alarm_quittieren", "_clear_active_alarm", "_clear_alarm"],
          "clear_alarm"
        );
        if (okInt) {
          this._showToast(`Alarm #${alarmNum} über Integration quittiert`);
          this._refreshEntities();
          return;
        }
      }
      const ok = await this._writeModbusRegister(regClear, alarmNum);
      if (ok) {
        this._showToast(`Alarm #${alarmNum} quittiert (Reg ${regClear}: ${payloadDisp})`);
        this._refreshEntities();
      }
    }
  }

  async _handleFilterReset() {
    const useIntegration = this._hasPluggitIntegration() || Boolean(this._getIntegrationEntity("filter_reset_button", "button", ["_filter_timer_zurucksetzen", "_reset_filter_timer", "_filter_reset"]));
    const regReset = this._config.reg_filter_reset;
    const promptMsg = useIntegration
      ? "Filter-Timer über die Pluggit-Integration zurücksetzen?"
      : `Filter-Timer wirklich zurücksetzen? (Schreibt [1, 0] auf Modbus Register ${regReset})`;

    if (confirm(promptMsg)) {
      if (useIntegration) {
        const okInt = await this._pressButtonOrService(
          "filter_reset_button",
          ["_filter_timer_zurucksetzen", "_reset_filter_timer", "_filter_reset"],
          "reset_filter"
        );
        if (okInt) {
          this._showToast("Filter-Reset über Integration ausgeführt");
          this._refreshEntities();
          return;
        }
      }
      const ok = await this._writeModbusRegister(regReset, 1);
      if (ok) {
        this._showToast(`Filter-Reset ausgeführt (Reg ${regReset}: [1, 0])`);
        this._refreshEntities();
      }
    }
  }

  _renderSkeleton() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          --bg-card: #111318;
          --bg-panel: #191d26;
          --bg-panel-hover: #222733;
          --border-subtle: rgba(255, 255, 255, 0.08);
          --text-main: #f1f5f9;
          --text-muted: #94a3b8;
          --t1-color: #38bdf8;
          --t2-color: #fb923c;
          --t3-color: #f87171;
          --t4-color: #818cf8;
        }

        ha-card {
          background: var(--bg-card);
          color: var(--text-main);
          border-radius: 18px;
          border: 1px solid var(--border-subtle);
          padding: 18px;
          font-family: var(--paper-font-body1_-_font-family, system-ui, -apple-system, sans-serif);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
          overflow: hidden;
          position: relative;
        }

        .toast {
          position: absolute;
          bottom: 14px;
          left: 50%;
          transform: translateX(-50%) translateY(20px);
          background: rgba(15, 23, 42, 0.96);
          color: #38bdf8;
          border: 1px solid rgba(56, 189, 248, 0.4);
          padding: 7px 14px;
          border-radius: 10px;
          font-size: 0.78rem;
          font-weight: 600;
          opacity: 0;
          pointer-events: none;
          transition: all 0.25s ease;
          z-index: 20;
          white-space: nowrap;
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
        }

        .toast.show {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }

        .toast.error {
          color: #fca5a5;
          border-color: rgba(239, 68, 68, 0.5);
          background: rgba(69, 10, 10, 0.96);
        }

        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
          gap: 10px;
          flex-wrap: wrap;
        }

        .title {
          font-size: 1.1rem;
          font-weight: 700;
          letter-spacing: -0.01em;
          color: var(--text-main);
        }

        .badges {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .badge {
          font-size: 0.74rem;
          font-weight: 600;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--bg-panel);
          border: 1px solid var(--border-subtle);
          color: var(--text-muted);
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .badge.ok {
          color: #34d399;
          background: rgba(16, 185, 129, 0.12);
          border-color: rgba(16, 185, 129, 0.3);
        }

        .badge.alarm {
          color: #fca5a5;
          background: rgba(239, 68, 68, 0.18);
          border-color: rgba(239, 68, 68, 0.45);
          animation: pulseAlarm 1.5s infinite;
        }

        .badge.mode {
          color: #7dd3fc;
          background: rgba(56, 189, 248, 0.12);
          border-color: rgba(56, 189, 248, 0.25);
        }

        @keyframes pulseAlarm {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.65; }
        }

        .exchanger-box {
          background: radial-gradient(circle at 50% 50%, #1c2230 0%, #13161e 100%);
          border: 1px solid var(--border-subtle);
          border-radius: 14px;
          padding: 10px;
          margin-bottom: 14px;
          position: relative;
        }

        svg.kwl-svg {
          width: 100%;
          height: auto;
          display: block;
          max-height: 245px;
        }

        .flow-line {
          fill: none;
          stroke-width: 7;
          stroke-linecap: round;
          opacity: 0.28;
        }

        .flow-dash {
          fill: none;
          stroke-width: 3;
          stroke-linecap: round;
          stroke-dasharray: 8 14;
          animation: dashMove var(--flow-dur, 2s) linear infinite;
        }

        .flow-paused .flow-dash,
        .flow-paused .particle {
          animation-play-state: paused;
          opacity: 0.15;
        }

        @keyframes dashMove {
          to { stroke-dashoffset: -44; }
        }

        .rotor-spin {
          transform-box: fill-box;
          transform-origin: center;
          animation: spinRotor var(--rotor-dur, 1.5s) linear infinite;
        }

        .rotor-stopped {
          animation-play-state: paused;
        }

        @keyframes spinRotor {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .temp-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 8px;
          margin-bottom: 14px;
        }

        @media (max-width: 520px) {
          .temp-grid { grid-template-columns: repeat(2, 1fr); }
        }

        .temp-card {
          background: var(--bg-panel);
          border: 1px solid var(--border-subtle);
          border-radius: 12px;
          padding: 9px 10px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .temp-label {
          font-size: 0.7rem;
          font-weight: 600;
          color: var(--text-muted);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .temp-val {
          font-size: 1.15rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }

        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          display: inline-block;
        }

        .metrics-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
          margin-bottom: 14px;
        }

        .metric-box {
          background: var(--bg-panel);
          border: 1px solid var(--border-subtle);
          border-radius: 12px;
          padding: 9px 11px;
        }

        .metric-title {
          font-size: 0.69rem;
          color: var(--text-muted);
          margin-bottom: 3px;
        }

        .metric-value {
          font-size: 0.98rem;
          font-weight: 700;
          color: var(--text-main);
          font-variant-numeric: tabular-nums;
        }

        .clickable-entity {
          cursor: pointer;
          transition: transform 0.14s ease, border-color 0.16s ease, background 0.16s ease;
        }

        .clickable-entity:hover {
          background: var(--bg-panel-hover);
          border-color: rgba(56, 189, 248, 0.35);
          transform: translateY(-1px);
        }

        .clickable-entity:active {
          transform: scale(0.98);
        }

        .dirt-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 9px;
          border-radius: 999px;
          font-size: 0.72rem;
          font-weight: 700;
          border: 1px solid transparent;
          line-height: 1.3;
        }

        .dirt-ok {
          color: #34d399;
          background: rgba(16, 185, 129, 0.15);
          border-color: rgba(16, 185, 129, 0.38);
        }

        .dirt-warn {
          color: #fbbf24;
          background: rgba(245, 158, 11, 0.16);
          border-color: rgba(245, 158, 11, 0.42);
        }

        .dirt-alert {
          color: #fca5a5;
          background: rgba(239, 68, 68, 0.2);
          border-color: rgba(239, 68, 68, 0.48);
          animation: pulseAlarm 1.5s infinite;
        }

        .dirt-neutral {
          color: var(--text-muted);
          background: rgba(148, 163, 184, 0.12);
          border-color: rgba(148, 163, 184, 0.25);
        }

        .control-section {
          background: var(--bg-panel);
          border: 1px solid var(--border-subtle);
          border-radius: 12px;
          padding: 11px 12px;
          margin-bottom: 10px;
        }

        .section-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.76rem;
          font-weight: 600;
          color: var(--text-muted);
          margin-bottom: 8px;
        }

        .speed-buttons {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 6px;
        }

        .btn {
          background: #12151d;
          color: var(--text-main);
          border: 1px solid var(--border-subtle);
          border-radius: 9px;
          padding: 8px 4px;
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.16s ease;
          text-align: center;
        }

        .btn:hover {
          background: var(--bg-panel-hover);
          border-color: rgba(255, 255, 255, 0.2);
        }

        .btn:active {
          transform: scale(0.96);
        }

        .btn.active {
          background: linear-gradient(135deg, #0284c7, #38bdf8);
          color: #08101c;
          border-color: #7dd3fc;
          font-weight: 700;
          box-shadow: 0 0 14px rgba(56, 189, 248, 0.35);
        }

        .mode-buttons {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
        }

        @media (max-width: 460px) {
          .mode-buttons { grid-template-columns: repeat(2, 1fr); }
        }

        .btn-mode.active {
          background: linear-gradient(135deg, #ea580c, #fb923c);
          color: #130902;
          border-color: #fdba74;
          box-shadow: 0 0 12px rgba(251, 146, 60, 0.35);
        }

        .filter-bar-wrap {
          width: 100%;
          height: 8px;
          background: #0f1218;
          border-radius: 999px;
          overflow: hidden;
          margin: 6px 0 8px 0;
          border: 1px solid var(--border-subtle);
        }

        .filter-bar-fill {
          height: 100%;
          background: linear-gradient(90deg, #10b981, #34d399);
          border-radius: 999px;
          transition: width 0.4s ease;
        }

        .filter-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.74rem;
          color: var(--text-muted);
          gap: 8px;
          flex-wrap: wrap;
        }

        .btn-alarm-clear {
          background: rgba(239, 68, 68, 0.22);
          color: #fecaca;
          border: 1px solid rgba(248, 113, 113, 0.55);
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 0.72rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
          display: none;
          align-items: center;
          gap: 4px;
        }

        .btn-alarm-clear:hover {
          background: rgba(239, 68, 68, 0.38);
          color: #ffffff;
        }

        .btn-alarm-clear.visible {
          display: inline-flex;
        }

        .btn-reset {
          background: rgba(239, 68, 68, 0.14);
          color: #fca5a5;
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 7px;
          padding: 4px 10px;
          font-size: 0.72rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }

        .btn-reset:hover {
          background: rgba(239, 68, 68, 0.28);
        }
      </style>

      <ha-card>
        <div class="toast" id="kwl-toast"></div>

        <div class="header">
          <span class="title" id="card-title">Pluggit Wohnraumlüftung</span>
          <div class="badges">
            <span class="badge mode" id="badge-mode">Modus: —</span>
            <span class="badge" id="badge-servo" style="display:none;">Servo: —</span>
            <span class="badge ok" id="badge-alarm">OK</span>
            <button class="btn-alarm-clear" id="btn-alarm-clear" title="Aktiven Alarm quittieren (Register 515 / 40515)">Quittieren</button>
          </div>
        </div>

        <div class="exchanger-box" id="exchanger-box">
          <svg class="kwl-svg" viewBox="0 0 560 230" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="grad-fresh" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#38bdf8" />
                <stop offset="50%" stop-color="#38bdf8" />
                <stop offset="100%" stop-color="#fb923c" />
              </linearGradient>
              <linearGradient id="grad-exhaust" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#f87171" />
                <stop offset="50%" stop-color="#f87171" />
                <stop offset="100%" stop-color="#818cf8" />
              </linearGradient>
              <radialGradient id="core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#fb923c" stop-opacity="0.24" />
                <stop offset="65%" stop-color="#38bdf8" stop-opacity="0.10" />
                <stop offset="100%" stop-color="#191d26" stop-opacity="0" />
              </radialGradient>
            </defs>

            <circle cx="280" cy="115" r="95" fill="url(#core-glow)" />

            <path id="path-supply" d="M 35 48 L 195 48 L 365 182 L 525 182" class="flow-line" stroke="url(#grad-fresh)" />
            <path d="M 35 48 L 195 48 L 365 182 L 525 182" class="flow-dash" stroke="url(#grad-fresh)" />

            <path id="path-extract" d="M 525 48 L 365 48 L 195 182 L 35 182" class="flow-line" stroke="url(#grad-exhaust)" />
            <path d="M 525 48 L 365 48 L 195 182 L 35 182" class="flow-dash" stroke="url(#grad-exhaust)" />

            <circle r="4" fill="#38bdf8" class="particle">
              <animateMotion dur="2.6s" repeatCount="indefinite" path="M 35 48 L 195 48 L 365 182 L 525 182" />
            </circle>
            <circle r="4" fill="#fb923c" class="particle">
              <animateMotion dur="2.6s" begin="1.3s" repeatCount="indefinite" path="M 35 48 L 195 48 L 365 182 L 525 182" />
            </circle>

            <circle r="4" fill="#f87171" class="particle">
              <animateMotion dur="2.6s" repeatCount="indefinite" path="M 525 48 L 365 48 L 195 182 L 35 182" />
            </circle>
            <circle r="4" fill="#818cf8" class="particle">
              <animateMotion dur="2.6s" begin="1.3s" repeatCount="indefinite" path="M 525 48 L 365 48 L 195 182 L 35 182" />
            </circle>

            <g transform="translate(280, 115)">
              <polygon points="0,-54 54,0 0,54 -54,0" fill="#181d27" stroke="#475569" stroke-width="2.5" />
              <line x1="-27" y1="-27" x2="27" y2="27" stroke="#38bdf8" stroke-width="1.5" stroke-opacity="0.55" />
              <line x1="-14" y1="-40" x2="40" y2="14" stroke="#fb923c" stroke-width="1.5" stroke-opacity="0.55" />
              <line x1="-40" y1="-14" x2="14" y2="40" stroke="#38bdf8" stroke-width="1.5" stroke-opacity="0.55" />
              <line x1="27" y1="-27" x2="-27" y2="27" stroke="#f87171" stroke-width="1.5" stroke-opacity="0.55" />
              <line x1="14" y1="-40" x2="-40" y2="14" stroke="#818cf8" stroke-width="1.5" stroke-opacity="0.55" />
              <line x1="40" y1="-14" x2="-14" y2="40" stroke="#f87171" stroke-width="1.5" stroke-opacity="0.55" />
              <rect x="-24" y="-11" width="48" height="22" rx="6" fill="#0f131a" stroke="rgba(255,255,255,0.15)" />
              <text id="svg-wrg" x="0" y="4" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">--%</text>
            </g>

            <g transform="translate(432, 182)">
              <circle r="19" fill="#131720" stroke="#fb923c" stroke-width="2" />
              <g id="rotor-in" class="rotor-spin">
                <path d="M0,-14 C5,-6 5,-2 0,0 C-5,-2 -5,-6 0,-14 Z" fill="#fb923c" />
                <path d="M14,0 C6,5 2,5 0,0 C2,-5 6,-5 14,0 Z" fill="#fb923c" />
                <path d="M0,14 C-5,6 -5,2 0,0 C5,2 5,6 0,14 Z" fill="#fb923c" />
                <path d="M-14,0 C-6,-5 -2,-5 0,0 C-2,5 -6,5 -14,0 Z" fill="#fb923c" />
              </g>
              <circle r="3.5" fill="#f8fafc" />
              <text x="0" y="31" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600" id="svg-fan-in">IN: -- rpm</text>
            </g>

            <g transform="translate(128, 182)">
              <circle r="19" fill="#131720" stroke="#818cf8" stroke-width="2" />
              <g id="rotor-out" class="rotor-spin">
                <path d="M0,-14 C5,-6 5,-2 0,0 C-5,-2 -5,-6 0,-14 Z" fill="#818cf8" />
                <path d="M14,0 C6,5 2,5 0,0 C2,-5 6,-5 14,0 Z" fill="#818cf8" />
                <path d="M0,14 C-5,6 -5,2 0,0 C5,2 5,6 0,14 Z" fill="#818cf8" />
                <path d="M-14,0 C-6,-5 -2,-5 0,0 C-2,5 -6,5 -14,0 Z" fill="#818cf8" />
              </g>
              <circle r="3.5" fill="#f8fafc" />
              <text x="0" y="31" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600" id="svg-fan-out">OUT: -- rpm</text>
            </g>

            <g transform="translate(18, 14)">
              <rect width="108" height="26" rx="7" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2" />
              <text id="svg-t1" x="54" y="17" text-anchor="middle" fill="#38bdf8" font-size="11.5" font-weight="700">T1: -- °C</text>
            </g>

            <g transform="translate(434, 14)">
              <rect width="108" height="26" rx="7" fill="#1f1216" stroke="#f87171" stroke-width="1.2" />
              <text id="svg-t3" x="54" y="17" text-anchor="middle" fill="#f87171" font-size="11.5" font-weight="700">T3: -- °C</text>
            </g>

            <g transform="translate(18, 196)">
              <rect width="84" height="24" rx="7" fill="#151629" stroke="#818cf8" stroke-width="1.2" />
              <text id="svg-t4" x="42" y="16" text-anchor="middle" fill="#818cf8" font-size="11" font-weight="700">T4: -- °C</text>
            </g>

            <g transform="translate(458, 196)">
              <rect width="84" height="24" rx="7" fill="#21160d" stroke="#fb923c" stroke-width="1.2" />
              <text id="svg-t2" x="42" y="16" text-anchor="middle" fill="#fb923c" font-size="11" font-weight="700">T2: -- °C</text>
            </g>
          </svg>
        </div>

        <div class="temp-grid">
          <div class="temp-card clickable-entity" data-entity-key="temp_t1" title="Sensorübersicht öffnen">
            <div class="temp-label"><span>Außen (T1)</span><span class="dot" style="background:var(--t1-color)"></span></div>
            <div class="temp-val" style="color:var(--t1-color)" id="val-t1">-- °C</div>
          </div>
          <div class="temp-card clickable-entity" data-entity-key="temp_t2" title="Sensorübersicht öffnen">
            <div class="temp-label"><span>Zuluft (T2)</span><span class="dot" style="background:var(--t2-color)"></span></div>
            <div class="temp-val" style="color:var(--t2-color)" id="val-t2">-- °C</div>
          </div>
          <div class="temp-card clickable-entity" data-entity-key="temp_t3" title="Sensorübersicht öffnen">
            <div class="temp-label"><span>Abluft (T3)</span><span class="dot" style="background:var(--t3-color)"></span></div>
            <div class="temp-val" style="color:var(--t3-color)" id="val-t3">-- °C</div>
          </div>
          <div class="temp-card clickable-entity" data-entity-key="temp_t4" title="Sensorübersicht öffnen">
            <div class="temp-label"><span>Fortluft (T4)</span><span class="dot" style="background:var(--t4-color)"></span></div>
            <div class="temp-val" style="color:var(--t4-color)" id="val-t4">-- °C</div>
          </div>
        </div>

        <div class="metrics-row">
          <div class="metric-box clickable-entity" data-entity-key="fan_in" title="Sensorübersicht öffnen">
            <div class="metric-title">Lüfter 2 (Zuluft IN)</div>
            <div class="metric-value" id="val-fan-in">-- rpm</div>
          </div>
          <div class="metric-box clickable-entity" data-entity-key="fan_out" title="Sensorübersicht öffnen">
            <div class="metric-title">Lüfter 1 (Fortluft OUT)</div>
            <div class="metric-value" id="val-fan-out">-- rpm</div>
          </div>
          <div class="metric-box">
            <div class="metric-title">Wärmerückgewinnung</div>
            <div class="metric-value" id="val-wrg">-- %</div>
          </div>
        </div>

        <div class="control-section">
          <div class="section-header">
            <span id="header-speed-reg">Lüfterstufe (Register 324)</span>
            <span id="label-speed">Stufe: —</span>
          </div>
          <div class="speed-buttons" id="speed-buttons">
            <button class="btn" data-speed="0">Aus</button>
            <button class="btn" data-speed="1">1</button>
            <button class="btn" data-speed="2">2</button>
            <button class="btn" data-speed="3">3</button>
            <button class="btn" data-speed="4">4</button>
          </div>
        </div>

        <div class="control-section">
          <div class="section-header">
            <span id="header-mode-reg">Betriebsmodus (Register 168)</span>
            <span id="label-set-mode">Aktiv: —</span>
          </div>
          <div class="mode-buttons" id="mode-buttons">
            <button class="btn btn-mode" data-mode="1">Manuell</button>
            <button class="btn btn-mode" data-mode="2">Bedarf</button>
            <button class="btn btn-mode" data-mode="3">Woche</button>
            <button class="btn btn-mode" data-mode="5">Abwesend</button>
          </div>
        </div>

        <div class="control-section" style="margin-bottom: 0;">
          <div class="section-header">
            <span>Filterstatus (<span id="val-filter-days">--</span> / <span id="val-filter-life">--</span> Tage)</span>
            <span id="val-filter-dirt">Status: --</span>
          </div>
          <div class="filter-bar-wrap">
            <div class="filter-bar-fill" id="filter-bar-fill" style="width: 0%;"></div>
          </div>
          <div class="filter-footer">
            <span id="val-work-hours">Betriebszeit: -- h</span>
            <button class="btn-reset" id="btn-filter-reset">Filter Reset</button>
          </div>
        </div>
      </ha-card>
    `;

    this.shadowRoot.querySelectorAll("#speed-buttons .btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const level = Number(btn.getAttribute("data-speed"));
        this._handleFanSpeedClick(level);
      });
    });

    this.shadowRoot.querySelectorAll("#mode-buttons .btn-mode").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = Number(btn.getAttribute("data-mode"));
        this._handleModeClick(mode);
      });
    });

    this.shadowRoot.getElementById("btn-alarm-clear").addEventListener("click", () => {
      this._handleAlarmClear();
    });

    this.shadowRoot.getElementById("btn-filter-reset").addEventListener("click", () => {
      this._handleFilterReset();
    });

    this.shadowRoot.querySelectorAll(".clickable-entity[data-entity-key]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = el.getAttribute("data-entity-key");
        if (key) this._openMoreInfo(key);
      });
    });
  }

  _update() {
    if (!this._rendered || !this._hass) return;
    const sr = this.shadowRoot;

    sr.getElementById("card-title").textContent = this._config.title;
    const viaInt = this._hasPluggitIntegration();
    sr.getElementById("header-speed-reg").textContent = viaInt
      ? "Lüfterstufe (Pluggit Integration)"
      : `Lüfterstufe (Register ${this._config.reg_fan_speed})`;
    sr.getElementById("header-mode-reg").textContent = viaInt
      ? "Betriebsmodus (Pluggit Integration)"
      : `Betriebsmodus (Register ${this._config.reg_set_mode})`;
    sr.getElementById("btn-filter-reset").textContent = viaInt
      ? "Filter Reset (Integration)"
      : `Filter Reset (Reg ${this._config.reg_filter_reset})`;

    const t1 = this._getVal("temp_t1");
    const t2 = this._getVal("temp_t2");
    const t3 = this._getVal("temp_t3");
    const t4 = this._getVal("temp_t4");
    const fanOut = this._getVal("fan_out");
    const fanIn = this._getVal("fan_in");
    const speed = this._getVal("fan_speed");
    const pluggitMode = this._getVal("pluggit_mode");
    const setMode = this._getVal("set_mode");
    const servoFlow = this._getVal("servo_flow");
    const alarm = this._getVal("alarm");
    const filterRem = this._getVal("filter_remaining");
    const filterLife = this._getVal("filter_lifetime", 180);
    const filterDirt = this._getVal("filter_dirt");
    const workHours = this._getVal("work_hours");

    const fmtTemp = (v) => (typeof v === "number" ? `${v.toFixed(1)} °C` : "-- °C");
    sr.getElementById("val-t1").textContent = fmtTemp(t1);
    sr.getElementById("val-t2").textContent = fmtTemp(t2);
    sr.getElementById("val-t3").textContent = fmtTemp(t3);
    sr.getElementById("val-t4").textContent = fmtTemp(t4);

    sr.getElementById("svg-t1").textContent = typeof t1 === "number" ? `T1: ${t1.toFixed(1)}°C` : "T1: --°C";
    sr.getElementById("svg-t2").textContent = typeof t2 === "number" ? `T2: ${t2.toFixed(1)}°C` : "T2: --°C";
    sr.getElementById("svg-t3").textContent = typeof t3 === "number" ? `T3: ${t3.toFixed(1)}°C` : "T3: --°C";
    sr.getElementById("svg-t4").textContent = typeof t4 === "number" ? `T4: ${t4.toFixed(1)}°C` : "T4: --°C";

    let wrgText = "-- %";
    if (typeof t1 === "number" && typeof t2 === "number" && typeof t3 === "number" && Math.abs(t3 - t1) > 1.5) {
      const eff = Math.max(0, Math.min(100, Math.round(((t2 - t1) / (t3 - t1)) * 100)));
      wrgText = `${eff} %`;
    }
    sr.getElementById("val-wrg").textContent = wrgText;
    sr.getElementById("svg-wrg").textContent = wrgText.replace(" ", "");

    const fanInNum = typeof fanIn === "number" ? Math.round(fanIn) : null;
    const fanOutNum = typeof fanOut === "number" ? Math.round(fanOut) : null;
    sr.getElementById("val-fan-in").textContent = fanInNum !== null ? `${fanInNum} rpm` : "-- rpm";
    sr.getElementById("val-fan-out").textContent = fanOutNum !== null ? `${fanOutNum} rpm` : "-- rpm";
    sr.getElementById("svg-fan-in").textContent = fanInNum !== null ? `IN: ${fanInNum} rpm` : "IN: -- rpm";
    sr.getElementById("svg-fan-out").textContent = fanOutNum !== null ? `OUT: ${fanOutNum} rpm` : "OUT: -- rpm";

    const exchangerBox = sr.getElementById("exchanger-box");
    const rotorIn = sr.getElementById("rotor-in");
    const rotorOut = sr.getElementById("rotor-out");

    const activeSpeed = typeof speed === "number" ? speed : (fanInNum > 0 || fanOutNum > 0 ? 2 : 0);
    if (activeSpeed === 0 && (!fanInNum || fanInNum === 0)) {
      exchangerBox.classList.add("flow-paused");
      rotorIn.classList.add("rotor-stopped");
      rotorOut.classList.add("rotor-stopped");
    } else {
      exchangerBox.classList.remove("flow-paused");
      rotorIn.classList.remove("rotor-stopped");
      rotorOut.classList.remove("rotor-stopped");
      const flowDur = Math.max(0.7, 3.2 - activeSpeed * 0.55);
      exchangerBox.style.setProperty("--flow-dur", `${flowDur.toFixed(2)}s`);
      const rotorInDur = fanInNum > 0 ? Math.max(0.25, 1600 / fanInNum) : 1.2;
      const rotorOutDur = fanOutNum > 0 ? Math.max(0.25, 1600 / fanOutNum) : 1.2;
      rotorIn.style.setProperty("--rotor-dur", `${rotorInDur.toFixed(2)}s`);
      rotorOut.style.setProperty("--rotor-dur", `${rotorOutDur.toFixed(2)}s`);
    }

    const primaryModeRaw = pluggitMode !== null ? pluggitMode : setMode;
    const secondaryModeRaw = setMode !== null ? setMode : pluggitMode;
    const resolvedPrimary = this._resolveModeState(primaryModeRaw);
    const resolvedSecondary = this._resolveModeState(secondaryModeRaw);
    const modeCode = resolvedPrimary.code !== null ? resolvedPrimary.code : resolvedSecondary.code;
    const modeName = resolvedPrimary.label !== "—" ? resolvedPrimary.label : resolvedSecondary.label;
    sr.getElementById("badge-mode").textContent = `Modus: ${modeName}`;
    sr.getElementById("label-set-mode").textContent = `Aktiv: ${modeName}`;

    const servoBadge = sr.getElementById("badge-servo");
    if (this._config.show_servo_flow && servoFlow !== null) {
      servoBadge.style.display = "inline-flex";
      servoBadge.textContent = `Servo Flow: ${servoFlow}`;
    } else {
      servoBadge.style.display = "none";
    }

    const alarmBadge = sr.getElementById("badge-alarm");
    const clearBtn = sr.getElementById("btn-alarm-clear");
    const alarmNum = typeof alarm === "number" ? Math.round(alarm) : 0;
    if (alarmNum > 0) {
      const alarmText = ALARM_CODES_MAP[alarmNum] || `Unbekannter Alarm`;
      alarmBadge.className = "badge alarm";
      alarmBadge.textContent = `Alarm #${alarmNum}: ${alarmText}`;
      clearBtn.classList.add("visible");
      clearBtn.title = `Alarm #${alarmNum} quittieren (Register ${this._config.reg_alarm_clear})`;
    } else {
      alarmBadge.className = "badge ok";
      alarmBadge.textContent = ALARM_CODES_MAP[0];
      clearBtn.classList.remove("visible");
    }

    sr.getElementById("label-speed").textContent = typeof speed === "number" ? `Stufe: ${speed}` : "Stufe: —";
    sr.querySelectorAll("#speed-buttons .btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.getAttribute("data-speed")) === Number(speed));
    });

    sr.querySelectorAll("#mode-buttons .btn-mode").forEach((btn) => {
      const m = Number(btn.getAttribute("data-mode"));
      btn.classList.toggle("active", modeCode !== null && m === Number(modeCode));
    });

    const remNum = typeof filterRem === "number" ? filterRem : 0;
    const lifeNum = typeof filterLife === "number" && filterLife > 0 ? filterLife : 180;
    const pct = Math.max(0, Math.min(100, Math.round((remNum / lifeNum) * 100)));

    sr.getElementById("val-filter-days").textContent = typeof filterRem === "number" ? filterRem : "--";
    sr.getElementById("val-filter-life").textContent = typeof filterLife === "number" ? filterLife : "--";
    const dirtEl = sr.getElementById("val-filter-dirt");
    dirtEl.textContent = this._formatFilterDirt(filterDirt);
    let dirtClass = "dirt-pill dirt-neutral";
    const dirtNum = Number(filterDirt);
    const dirtStr = String(filterDirt ?? "").toLowerCase();
    if (!isNaN(dirtNum) && Number.isInteger(dirtNum)) {
      if (dirtNum === 0) dirtClass = "dirt-pill dirt-ok";
      else if (dirtNum === 1 || dirtNum === 2) dirtClass = "dirt-pill dirt-warn";
      else if (dirtNum >= 3) dirtClass = "dirt-pill dirt-alert";
    } else if (dirtStr.includes("< 33") || dirtStr.includes("<33") || dirtStr.includes("code 0")) {
      dirtClass = "dirt-pill dirt-ok";
    } else if (dirtStr.includes("< 67") || dirtStr.includes("<67") || dirtStr.includes("< 100") || dirtStr.includes("<100") || dirtStr.includes("code 1") || dirtStr.includes("code 2")) {
      dirtClass = "dirt-pill dirt-warn";
    } else if (dirtStr.includes("> 100") || dirtStr.includes(">100") || dirtStr.includes("fällig") || dirtStr.includes("code 3")) {
      dirtClass = "dirt-pill dirt-alert";
    }
    dirtEl.className = dirtClass;

    const fillEl = sr.getElementById("filter-bar-fill");
    fillEl.style.width = `${pct}%`;
    if (pct < 15) {
      fillEl.style.background = "linear-gradient(90deg, #ef4444, #f87171)";
    } else if (pct < 35) {
      fillEl.style.background = "linear-gradient(90deg, #f59e0b, #fbbf24)";
    } else {
      fillEl.style.background = "linear-gradient(90deg, #10b981, #34d399)";
    }

    const workEl = sr.getElementById("val-work-hours");
    if (this._config.show_work_hours) {
      workEl.style.display = "inline";
      workEl.textContent = typeof workHours === "number" ? `Betriebszeit: ${Math.round(workHours)} h` : "Betriebszeit: -- h";
    } else {
      workEl.style.display = "none";
    }
  }
}

class PluggitKwlCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
  }

  setConfig(config) {
    this._config = {
      title: "Pluggit Wohnraumlüftung",
      modbus_hub: "pluggit",
      modbus_slave: 255,
      use_32bit_array: true,
      reg_fan_speed: 324,
      reg_set_mode: 168,
      reg_filter_reset: 558,
      reg_alarm_clear: 515,
      use_bitmask_mode: true,
      auto_manual_on_speed: true,
      show_servo_flow: false,
      show_work_hours: true,
      ...config,
      entities: {
        ...DEFAULT_ENTITIES,
        ...(config.entities || {})
      }
    };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  _fireConfigChanged() {
    const event = new CustomEvent("config-changed", {
      detail: { config: this._config },
      bubbles: true,
      composed: true
    });
    this.dispatchEvent(event);
  }

  _render() {
    const entityFields = [
      { key: "temp_t1", label: "Außentemperatur T1 (Reg 133)" },
      { key: "temp_t2", label: "Vorlauf/Zuluft T2 (Reg 135)" },
      { key: "temp_t3", label: "Abluft In T3 (Reg 137)" },
      { key: "temp_t4", label: "Fortluft Out T4 (Reg 139)" },
      { key: "fan_out", label: "Drehzahl Lüfter 1 Out (Reg 101)" },
      { key: "fan_in", label: "Drehzahl Lüfter 2 In (Reg 103)" },
      { key: "fan_speed", label: "Lüfterstufe (Reg 324)" },
      { key: "pluggit_mode", label: "Pluggit Mode Status (Reg 472)" },
      { key: "set_mode", label: "Set Status Mode (Reg 168)" },
      { key: "servo_flow", label: "Servo Flow (Reg 424)" },
      { key: "alarm", label: "Aktiver Alarm (Reg 516)" },
      { key: "filter_remaining", label: "Filterwechsel in Tagen (Reg 554)" },
      { key: "filter_lifetime", label: "Filter Lebenszeit (Reg 556)" },
      { key: "filter_dirt", label: "Filter Verschmutzungsgrad (Reg 612)" },
      { key: "filter_reset", label: "Filter Reset (Reg 558)" },
      { key: "work_hours", label: "Arbeitszeit in h (Reg 624)" }
    ];

    this.shadowRoot.innerHTML = `
      <style>
        .editor-wrap {
          display: flex;
          flex-direction: column;
          gap: 11px;
          padding: 8px 0;
          font-family: system-ui, sans-serif;
        }
        .group-title {
          font-weight: 700;
          font-size: 0.9rem;
          margin-top: 6px;
          padding-bottom: 4px;
          border-bottom: 1px solid var(--divider-color, #333);
        }
        .row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .row-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
        }
        .row-inline {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        label {
          font-size: 0.78rem;
          color: var(--secondary-text-color, #aaa);
        }
        input[type="text"], input[type="number"] {
          padding: 7px 10px;
          border-radius: 6px;
          border: 1px solid var(--divider-color, #444);
          background: var(--card-background-color, #1c1f26);
          color: var(--primary-text-color, #fff);
          font-size: 0.84rem;
          width: 100%;
          box-sizing: border-box;
        }
      </style>
      <div class="editor-wrap">
        <div class="group-title">Allgemeine Einstellungen & Modbus</div>
        <div class="row">
          <label>Kartentitel</label>
          <input type="text" id="cfg-title" value="${this._config.title || ""}" />
        </div>
        <div class="row">
          <label>Modbus Hub Name (aus configuration.yaml)</label>
          <input type="text" id="cfg-hub" value="${this._config.modbus_hub || "pluggit"}" />
        </div>
        <div class="row">
          <label>Modbus Write Unit / Slave ID (Standard bei Pluggit: 255)</label>
          <input type="number" id="cfg-slave" value="${this._config.modbus_slave !== undefined ? this._config.modbus_slave : 255}" />
        </div>

        <div class="group-title">Schreib-Register & Protokoll (Pluggit 32-Bit)</div>
        <div class="row-grid">
          <div class="row">
            <label>Reg. Lüfterstufe</label>
            <input type="number" id="cfg-reg-speed" value="${this._config.reg_fan_speed}" />
          </div>
          <div class="row">
            <label>Reg. Modus</label>
            <input type="number" id="cfg-reg-mode" value="${this._config.reg_set_mode}" />
          </div>
          <div class="row">
            <label>Reg. Filter Reset</label>
            <input type="number" id="cfg-reg-reset" value="${this._config.reg_filter_reset}" />
          </div>
        </div>
        <div class="row">
          <label>Reg. Alarm Quittieren (prmSetAlarmNum, Standard: 515 / 40515)</label>
          <input type="number" id="cfg-reg-alarm-clear" value="${this._config.reg_alarm_clear !== undefined ? this._config.reg_alarm_clear : 515}" />
        </div>
        <div class="row-inline">
          <label>Als 32-Bit Array [wert, 0] senden (Function Code 0x10)</label>
          <input type="checkbox" id="cfg-32bit" ${this._config.use_32bit_array !== false ? "checked" : ""} />
        </div>
        <div class="row-inline">
          <label>Pluggit Bitmasken für Modus nutzen ([4,0]=Manuell, [2,0]=Bedarf, [8,0]=Woche, [128,0]=Abw.)</label>
          <input type="checkbox" id="cfg-bitmask" ${this._config.use_bitmask_mode !== false ? "checked" : ""} />
        </div>
        <div class="row-inline">
          <label>Vor Lüfterstufe automatisch in Manuellen Modus ([4, 0]) wechseln</label>
          <input type="checkbox" id="cfg-automan" ${this._config.auto_manual_on_speed !== false ? "checked" : ""} />
        </div>
        <div class="row-inline">
          <label>Servo Flow im Header anzeigen (Reg 424)</label>
          <input type="checkbox" id="cfg-servo" ${this._config.show_servo_flow ? "checked" : ""} />
        </div>
        <div class="row-inline">
          <label>Betriebsstunden anzeigen (Reg 624)</label>
          <input type="checkbox" id="cfg-hours" ${this._config.show_work_hours ? "checked" : ""} />
        </div>

        <div class="group-title">Messpunkte (Entity-IDs individuell anpassen)</div>
        ${entityFields
          .map(
            (f) => `
          <div class="row">
            <label>${f.label}</label>
            <input type="text" data-entity-key="${f.key}" value="${this._config.entities[f.key] || ""}" />
          </div>
        `
          )
          .join("")}
      </div>
    `;

    const bindVal = (id, key, isNum = false) => {
      this.shadowRoot.getElementById(id).addEventListener("input", (e) => {
        this._config = { ...this._config, [key]: isNum ? Number(e.target.value) : e.target.value };
        this._fireConfigChanged();
      });
    };
    const bindChk = (id, key) => {
      this.shadowRoot.getElementById(id).addEventListener("change", (e) => {
        this._config = { ...this._config, [key]: e.target.checked };
        this._fireConfigChanged();
      });
    };

    bindVal("cfg-title", "title");
    bindVal("cfg-hub", "modbus_hub");
    bindVal("cfg-slave", "modbus_slave", true);
    bindVal("cfg-reg-speed", "reg_fan_speed", true);
    bindVal("cfg-reg-mode", "reg_set_mode", true);
    bindVal("cfg-reg-reset", "reg_filter_reset", true);
    bindVal("cfg-reg-alarm-clear", "reg_alarm_clear", true);
    bindChk("cfg-32bit", "use_32bit_array");
    bindChk("cfg-bitmask", "use_bitmask_mode");
    bindChk("cfg-automan", "auto_manual_on_speed");
    bindChk("cfg-servo", "show_servo_flow");
    bindChk("cfg-hours", "show_work_hours");

    this.shadowRoot.querySelectorAll("input[data-entity-key]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const k = e.target.getAttribute("data-entity-key");
        this._config = {
          ...this._config,
          entities: {
            ...this._config.entities,
            [k]: e.target.value
          }
        };
        this._fireConfigChanged();
      });
    });
  }
}

customElements.define("pluggit-kwl-card", PluggitKwlCard);
customElements.define("pluggit-kwl-card-editor", PluggitKwlCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "pluggit-kwl-card",
  name: "Pluggit KWL Card",
  description: "Animiertes Dashboard-Widget für Pluggit Wohnraumlüftungsgeräte (Modbus TCP, Unit 255 & 32-Bit Arrays).",
  preview: true
});
