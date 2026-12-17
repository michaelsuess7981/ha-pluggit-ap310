/**
 * Pluggit KWL Card (Integrierte Sensor- & System-Ansicht)
 * Basierend auf pluggit-kwl-card (michaelsuess7981/pluggit-kwl-card)
 * Bildet Temperaturen (T1-T5), WRG-Wirkungsgrad, Lüfterdrehzahlen, Filter,
 * Luftqualität (RH/VOC/CO2) sowie Systemname, Seriennummer und installierte Komponenten ab.
 */

const INTEGRATED_CARD_VERSION = "1.4.1";

const DEFAULT_INTEGRATED_ENTITIES = {
  temp_t1: "",
  temp_t2: "",
  temp_t3: "",
  temp_t4: "",
  temp_t5: "",
  fan_1: "",
  fan_2: "",
  fan_speed: "",
  mode: "",
  bypass: "",
  preheater: "",
  filter_remaining: "",
  alarm: "",
  rh_sensor: "",
  voc_sensor: "",
  co2_sensor: "",
  work_hours: "",
  serial_number: "",
  system_name: "",
  installed_components: ""
};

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

class PluggitKwlCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._rendered = false;
  }

  static getConfigElement() {
    return document.createElement("pluggit-kwl-card-editor");
  }

  static getStubConfig() {
    return {
      title: "Pluggit Avent AP310",
      device_prefix: "",
      show_wrg: true,
      show_fans: true,
      show_air_quality: true,
      show_system_info: true,
      entities: { ...DEFAULT_INTEGRATED_ENTITIES }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Ungültige Konfiguration für Pluggit KWL Card");
    }
    this._config = {
      title: config.title || "Pluggit Avent AP310",
      device_prefix: config.device_prefix || "",
      show_wrg: config.show_wrg !== false,
      show_fans: config.show_fans !== false,
      show_air_quality: config.show_air_quality !== false,
      show_system_info: config.show_system_info !== false,
      entities: {
        ...DEFAULT_INTEGRATED_ENTITIES,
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

  _resolveEntityId(key, patterns) {
    const explicit = this._config.entities?.[key];
    if (explicit && this._hass?.states?.[explicit]) {
      return explicit;
    }
    if (!this._hass) return explicit || null;

    const prefix = (this._config.device_prefix || "").trim().toLowerCase();
    const allSensorIds = Object.keys(this._hass.states).filter((id) => id.startsWith("sensor."));

    const scopedIds = prefix
      ? allSensorIds.filter((id) => id.toLowerCase().includes(prefix))
      : allSensorIds;

    const pool = scopedIds.length > 0 ? scopedIds : allSensorIds;
    for (const pat of patterns) {
      const found = pool.find((id) => id.toLowerCase().includes(pat));
      if (found) return found;
    }
    return explicit || null;
  }

  _getStateObj(key, patterns) {
    const eid = this._resolveEntityId(key, patterns);
    if (!eid || !this._hass) return null;
    return this._hass.states[eid] || null;
  }

  _getNum(key, patterns) {
    const st = this._getStateObj(key, patterns);
    if (!st || st.state === "unknown" || st.state === "unavailable") return null;
    const n = parseFloat(st.state);
    return Number.isFinite(n) ? n : null;
  }

  _getText(key, patterns, fallback = "—") {
    const st = this._getStateObj(key, patterns);
    if (!st || st.state === "unknown" || st.state === "unavailable" || st.state === "") {
      return fallback;
    }
    if (/^\d+$/.test(st.state) && key === "alarm") {
      const code = parseInt(st.state, 10);
      return ALARM_CODES_MAP[code] || `Alarm (${code})`;
    }
    return st.state;
  }

  _getExtraAttrs(key, patterns) {
    const st = this._getStateObj(key, patterns);
    return st?.attributes || {};
  }

  _calcWrg(t1, t2, t3) {
    if (t1 === null || t2 === null || t3 === null) return null;
    const denom = t3 - t1;
    if (Math.abs(denom) < 2.0) return null;
    const eff = ((t2 - t1) / denom) * 100;
    return Math.max(0, Math.min(100, Math.round(eff)));
  }

  _renderSkeleton() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          --bg-card: var(--ha-card-background, var(--card-background-color, #111827));
          --bg-box: var(--secondary-background-color, rgba(255, 255, 255, 0.05));
          --text-main: var(--primary-text-color, #f3f4f6);
          --text-muted: var(--secondary-text-color, #9ca3af);
          --c-t1: #38bdf8;
          --c-t2: #fb923c;
          --c-t3: #f87171;
          --c-t4: #818cf8;
          --c-ok: #22c55e;
          --c-warn: #ef4444;
        }
        ha-card {
          background: var(--bg-card);
          color: var(--text-main);
          padding: 16px;
          border-radius: var(--ha-card-border-radius, 12px);
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 14px;
        }
        .title {
          font-size: 1.15rem;
          font-weight: 700;
        }
        .pills {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          align-items: center;
        }
        .pill {
          background: var(--bg-box);
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.8rem;
          font-weight: 600;
        }
        .pill.alarm-active {
          background: var(--c-warn);
          color: #fff;
        }
        .flow-panel {
          background: var(--bg-box);
          border-radius: 12px;
          padding: 12px;
          margin-bottom: 14px;
        }
        .flow-grid {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          gap: 12px;
          align-items: center;
        }
        .stream-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .stream-item {
          padding: 8px 10px;
          border-radius: 8px;
          background: rgba(0, 0, 0, 0.18);
          border-left: 4px solid var(--c-t1);
        }
        .stream-item.t1 { border-left-color: var(--c-t1); }
        .stream-item.t2 { border-left-color: var(--c-t2); }
        .stream-item.t3 { border-left-color: var(--c-t3); }
        .stream-item.t4 { border-left-color: var(--c-t4); }
        .stream-name {
          font-size: 0.76rem;
          color: var(--text-muted);
        }
        .stream-val {
          font-size: 1.05rem;
          font-weight: 700;
          margin-top: 2px;
        }
        .core-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-width: 110px;
          padding: 12px;
          border-radius: 12px;
          background: rgba(56, 189, 248, 0.12);
          border: 1px solid rgba(56, 189, 248, 0.35);
          text-align: center;
        }
        .core-title {
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--text-muted);
        }
        .core-val {
          font-size: 1.25rem;
          font-weight: 800;
          margin-top: 4px;
        }
        .section-title {
          font-size: 0.8rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--text-muted);
          margin: 14px 0 8px;
        }
        .tiles {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
          gap: 10px;
        }
        .tile {
          background: var(--bg-box);
          border-radius: 10px;
          padding: 10px 12px;
        }
        .tile-label {
          font-size: 0.76rem;
          color: var(--text-muted);
        }
        .tile-value {
          font-size: 1rem;
          font-weight: 700;
          margin-top: 3px;
          word-break: break-word;
        }
        .sys-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 8px;
        }
        .sys-item {
          background: var(--bg-box);
          border-radius: 8px;
          padding: 8px 10px;
        }
        .sys-k {
          font-size: 0.74rem;
          color: var(--text-muted);
        }
        .sys-v {
          font-size: 0.9rem;
          font-weight: 600;
          margin-top: 2px;
          word-break: break-word;
        }
        @media (max-width: 600px) {
          .flow-grid {
            grid-template-columns: 1fr;
          }
        }
      </style>
      <ha-card id="card-root"></ha-card>
    `;
  }

  _update() {
    if (!this._rendered || !this._hass) return;
    const root = this.shadowRoot.getElementById("card-root");
    if (!root) return;

    const cfg = this._config;

    const t1 = this._getNum("temp_t1", ["aussenluft_t1", "outdoor_temperature_t1", "t1_outdoor"]);
    const t2 = this._getNum("temp_t2", ["zuluft_t2", "supply_temperature_t2", "t2_supply"]);
    const t3 = this._getNum("temp_t3", ["abluft_t3", "extract_temperature_t3", "t3_extract"]);
    const t4 = this._getNum("temp_t4", ["fortluft_t4", "exhaust_temperature_t4", "t4_exhaust"]);
    const t5 = this._getNum("temp_t5", ["raumtemperatur_t5", "room_temperature_t5", "t5_room"]);

    const modeStr = this._getText("mode", ["betriebsmodus", "operation_mode", "bl_state"]);
    const speedStr = this._getText("fan_speed", ["aktuelle_lufterstufe", "current_fan_step", "speed_level"]);
    const alarmStr = this._getText("alarm", ["aktiver_alarm", "active_alarm"], "Kein Alarm");
    const bypassStr = this._getText("bypass", ["bypass_status", "bypass_state"]);
    const preheaterNum = this._getNum("preheater", ["vorheizregister", "preheater_duty"]);
    const filterNum = this._getNum("filter_remaining", ["filter_restlaufzeit", "filter_remaining"]);

    const fan1Num = this._getNum("fan_1", ["lufter_1_drehzahl", "fan_1_speed", "fan1_rpm"]);
    const fan2Num = this._getNum("fan_2", ["lufter_2_drehzahl", "fan_2_speed", "fan2_rpm"]);

    const rhNum = this._getNum("rh_sensor", ["luftfeuchtigkeit", "extract_humidity", "rh_sensor"]);
    const vocNum = this._getNum("voc_sensor", ["voc_luftqualitat", "voc_air_quality", "voc_sensor"]);
    const co2Num = this._getNum("co2_sensor", ["co2_gehalt", "co2_level", "co2_sensor"]);

    const workHoursNum = this._getNum("work_hours", ["betriebsstunden", "operating_hours", "work_time"]);
    const serialStr = this._getText("serial_number", ["seriennummer", "serial_number"]);
    const systemNameStr = this._getText("system_name", ["systemname", "system_name"]);
    const compsStr = this._getText("installed_components", ["installierte_komponenten", "installed_components"]);
    const compAttrs = this._getExtraAttrs("installed_components", ["installierte_komponenten", "installed_components"]);

    const wrg = cfg.show_wrg ? this._calcWrg(t1, t2, t3) : null;
    const isAlarm = alarmStr !== "Kein Alarm" && alarmStr !== "—";

    const fmtTemp = (v) => (v === null ? "—" : `${v.toFixed(1)} °C`);
    const fmtNum = (v, unit = "") => (v === null ? "—" : `${v}${unit ? ` ${unit}` : ""}`);

    root.innerHTML = `
      <div class="header">
        <div class="title">${cfg.title}</div>
        <div class="pills">
          <span class="pill">Modus: ${modeStr}</span>
          <span class="pill">Stufe: ${speedStr}</span>
          <span class="pill ${isAlarm ? "alarm-active" : ""}">Alarm: ${alarmStr}</span>
        </div>
      </div>

      <div class="flow-panel">
        <div class="flow-grid">
          <div class="stream-col">
            <div class="stream-item t1">
              <div class="stream-name">Außenluft (T1)</div>
              <div class="stream-val">${fmtTemp(t1)}</div>
            </div>
            <div class="stream-item t4">
              <div class="stream-name">Fortluft (T4)</div>
              <div class="stream-val">${fmtTemp(t4)}</div>
            </div>
          </div>

          <div class="core-box">
            <div class="core-title">${wrg !== null ? "WRG-Grad" : "Bypass"}</div>
            <div class="core-val">${wrg !== null ? `${wrg} %` : bypassStr}</div>
          </div>

          <div class="stream-col">
            <div class="stream-item t3">
              <div class="stream-name">Abluft (T3)</div>
              <div class="stream-val">${fmtTemp(t3)}</div>
            </div>
            <div class="stream-item t2">
              <div class="stream-name">Zuluft (T2)</div>
              <div class="stream-val">${fmtTemp(t2)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="tiles">
        ${t5 !== null ? `<div class="tile"><div class="tile-label">Raumtemperatur (T5)</div><div class="tile-value">${fmtTemp(t5)}</div></div>` : ""}
        <div class="tile"><div class="tile-label">Bypass-Klappe</div><div class="tile-value">${bypassStr}</div></div>
        <div class="tile"><div class="tile-label">Vorheizregister</div><div class="tile-value">${fmtNum(preheaterNum, "%")}</div></div>
        <div class="tile"><div class="tile-label">Filter Restlaufzeit</div><div class="tile-value">${fmtNum(filterNum, "d")}</div></div>
      </div>

      ${cfg.show_fans ? `
        <div class="section-title">Lüfterdrehzahlen</div>
        <div class="tiles">
          <div class="tile"><div class="tile-label">Lüfter 1</div><div class="tile-value">${fmtNum(fan1Num, "rpm")}</div></div>
          <div class="tile"><div class="tile-label">Lüfter 2</div><div class="tile-value">${fmtNum(fan2Num, "rpm")}</div></div>
        </div>
      ` : ""}

      ${cfg.show_air_quality ? `
        <div class="section-title">Luftqualität</div>
        <div class="tiles">
          <div class="tile"><div class="tile-label">Luftfeuchte (RH)</div><div class="tile-value">${fmtNum(rhNum, "%")}</div></div>
          <div class="tile"><div class="tile-label">VOC</div><div class="tile-value">${fmtNum(vocNum, "ppm")}</div></div>
          <div class="tile"><div class="tile-label">CO₂ (HAC1)</div><div class="tile-value">${fmtNum(co2Num, "ppm")}</div></div>
        </div>
      ` : ""}

      ${cfg.show_system_info ? `
        <div class="section-title">System & Installierte Komponenten</div>
        <div class="sys-grid">
          <div class="sys-item"><div class="sys-k">Systemname</div><div class="sys-v">${systemNameStr}</div></div>
          <div class="sys-item"><div class="sys-k">Seriennummer</div><div class="sys-v">${serialStr}</div></div>
          <div class="sys-item"><div class="sys-k">Betriebsstunden</div><div class="sys-v">${fmtNum(workHoursNum, "h")}</div></div>
          <div class="sys-item">
            <div class="sys-k">Installierte Komponenten</div>
            <div class="sys-v">${compsStr}</div>
            ${compAttrs.system_id_mask ? `<div class="sys-k" style="margin-top:4px;">Maske: ${compAttrs.system_id_mask}</div>` : ""}
          </div>
        </div>
      ` : ""}
    `;
  }
}

class PluggitKwlCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = PluggitKwlCard.getStubConfig();
  }

  setConfig(config) {
    this._config = {
      ...PluggitKwlCard.getStubConfig(),
      ...config,
      entities: {
        ...DEFAULT_INTEGRATED_ENTITIES,
        ...(config?.entities || {})
      }
    };
    this._render();
  }

  _emit() {
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: this._config },
      bubbles: true,
      composed: true
    }));
  }

  _render() {
    const fields = [
      ["temp_t1", "Außenluft T1"],
      ["temp_t2", "Zuluft T2"],
      ["temp_t3", "Abluft T3"],
      ["temp_t4", "Fortluft T4"],
      ["temp_t5", "Raumtemperatur T5"],
      ["fan_1", "Lüfter 1 Drehzahl"],
      ["fan_2", "Lüfter 2 Drehzahl"],
      ["fan_speed", "Aktuelle Lüfterstufe"],
      ["mode", "Betriebsmodus"],
      ["bypass", "Bypass Status"],
      ["preheater", "Vorheizregister Leistung"],
      ["filter_remaining", "Filter Restlaufzeit"],
      ["alarm", "Aktiver Alarm"],
      ["rh_sensor", "Luftfeuchtigkeit RH"],
      ["voc_sensor", "VOC Luftqualität"],
      ["co2_sensor", "CO2 Gehalt (HAC1)"],
      ["work_hours", "Betriebsstunden"],
      ["serial_number", "Seriennummer"],
      ["system_name", "Systemname"],
      ["installed_components", "Installierte Komponenten"]
    ];

    this.shadowRoot.innerHTML = `
      <style>
        .wrap { display: flex; flex-direction: column; gap: 10px; padding: 6px 0; font-family: system-ui, sans-serif; }
        .row { display: flex; flex-direction: column; gap: 3px; }
        .chk { display: flex; align-items: center; justify-content: space-between; font-size: 0.85rem; }
        label { font-size: 0.78rem; opacity: 0.8; }
        input[type="text"] { padding: 6px 8px; border-radius: 6px; border: 1px solid var(--divider-color, #555); background: transparent; color: inherit; }
        .sec { font-weight: 700; font-size: 0.88rem; margin-top: 8px; border-bottom: 1px solid var(--divider-color, #444); padding-bottom: 3px; }
      </style>
      <div class="wrap">
        <div class="row"><label>Titel</label><input id="f-title" type="text" value="${this._config.title || ""}" /></div>
        <div class="row"><label>Geräte-Filter / Prefix (optional)</label><input id="f-prefix" type="text" value="${this._config.device_prefix || ""}" /></div>
        <div class="chk"><label>WRG-Wirkungsgrad anzeigen</label><input id="f-wrg" type="checkbox" ${this._config.show_wrg !== false ? "checked" : ""} /></div>
        <div class="chk"><label>Lüfterdrehzahlen anzeigen</label><input id="f-fans" type="checkbox" ${this._config.show_fans !== false ? "checked" : ""} /></div>
        <div class="chk"><label>Luftqualität (RH/VOC/CO2) anzeigen</label><input id="f-aq" type="checkbox" ${this._config.show_air_quality !== false ? "checked" : ""} /></div>
        <div class="chk"><label>System & Installierte Komponenten anzeigen</label><input id="f-sys" type="checkbox" ${this._config.show_system_info !== false ? "checked" : ""} /></div>
        <div class="sec">Optionale Entity-ID Überschreibungen (leer = Auto-Erkennung)</div>
        ${fields.map(([k, lbl]) => `
          <div class="row"><label>${lbl}</label><input data-ek="${k}" type="text" value="${this._config.entities?.[k] || ""}" /></div>
        `).join("")}
      </div>
    `;

    this.shadowRoot.getElementById("f-title").addEventListener("input", (e) => {
      this._config = { ...this._config, title: e.target.value };
      this._emit();
    });
    this.shadowRoot.getElementById("f-prefix").addEventListener("input", (e) => {
      this._config = { ...this._config, device_prefix: e.target.value };
      this._emit();
    });
    for (const [id, prop] of [["f-wrg", "show_wrg"], ["f-fans", "show_fans"], ["f-aq", "show_air_quality"], ["f-sys", "show_system_info"]]) {
      this.shadowRoot.getElementById(id).addEventListener("change", (e) => {
        this._config = { ...this._config, [prop]: e.target.checked };
        this._emit();
      });
    }
    this.shadowRoot.querySelectorAll("input[data-ek]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const key = e.target.getAttribute("data-ek");
        this._config = {
          ...this._config,
          entities: { ...this._config.entities, [key]: e.target.value }
        };
        this._emit();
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
  description: "Sensoren- & System-Widget für Pluggit Avent AP310 (basierend auf pluggit-kwl-card).",
  preview: true
});
