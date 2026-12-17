"""Initialisierung der Pluggit Avent AP310 Integration."""
import json
from pathlib import Path
import logging
import voluptuous as vol

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_SCAN_INTERVAL
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ServiceValidationError
import homeassistant.helpers.config_validation as cv

from .const import (
    DEFAULT_PORT,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    PLATFORMS,
    MODE_AWAY_END,
    MODE_AWAY_START,
    MODE_BYPASS_END,
    MODE_BYPASS_START,
    MODE_DEMAND,
    MODE_FIREPLACE_END,
    MODE_FIREPLACE_START,
    MODE_MANUAL,
    MODE_NIGHT_END,
    MODE_NIGHT_START,
    MODE_SUMMER_END,
    MODE_SUMMER_START,
    MODE_WEEK_PROGRAM,
    REG_CLEAR_ALARM,
    REG_FILTER_RESET,
    REG_SPEED_LEVEL,
    REG_UNIT_MODE,
    REG_WEEK_PROGRAM,
    WEEK_PROGRAM_11_DAYS,
)
from .coordinator import PluggitCoordinator

_LOGGER = logging.getLogger(__name__)

SERVICE_SET_WEEK_PROGRAM = "set_week_program_day"

SERVICE_SET_FAN_SPEED = "set_fan_speed"
SERVICE_SET_OPERATING_MODE = "set_operating_mode"
SERVICE_CLEAR_ALARM = "clear_alarm"
SERVICE_RESET_FILTER = "reset_filter"

FAN_SPEED_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
        vol.Required("speed"): vol.All(int, vol.Range(min=0, max=4)),
        vol.Optional("auto_manual", default=True): cv.boolean,
    }
)

OPERATING_MODE_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
        vol.Required("mode"): vol.In(
            [
                "manual",
                "demand",
                "week_program",
                "away_on",
                "away_off",
                "summer_on",
                "summer_off",
                "fireplace_on",
                "fireplace_off",
                "night_on",
                "night_off",
                "bypass_on",
                "bypass_off",
            ]
        ),
    }
)

SIMPLE_ACTION_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
    }
)

MODE_COMMAND_MAP = {
    "manual": MODE_MANUAL,
    "demand": MODE_DEMAND,
    "week_program": MODE_WEEK_PROGRAM,
    "away_on": MODE_AWAY_START,
    "away_off": MODE_AWAY_END,
    "summer_on": MODE_SUMMER_START,
    "summer_off": MODE_SUMMER_END,
    "fireplace_on": MODE_FIREPLACE_START,
    "fireplace_off": MODE_FIREPLACE_END,
    "night_on": MODE_NIGHT_START,
    "night_off": MODE_NIGHT_END,
    "bypass_on": MODE_BYPASS_START,
    "bypass_off": MODE_BYPASS_END,
}
CARD_URL_PATH = f"/{DOMAIN}/pluggit-kwl-card.js"

SERVICE_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
        vol.Required("day"): vol.In([*WEEK_PROGRAM_11_DAYS.keys(), "all"]),
        vol.Required("hours"): vol.All(
            [vol.All(int, vol.Range(min=0, max=5))],
            vol.Length(min=24, max=24),
        ),
        vol.Optional("activate_program_11", default=True): cv.boolean,
    }
)


async def _async_register_frontend_card(hass: HomeAssistant, version: str) -> None:
    """Registriert den statischen Pfad und das Frontend-Skript automatisch."""
    card_file = Path(__file__).parent / "www" / "pluggit-kwl-card.js"
    if not card_file.exists():
        return

    try:
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    url_path=CARD_URL_PATH,
                    path=str(card_file),
                    cache_headers=False,
                )
            ]
        )
    except RuntimeError:
        # Bereits registriert (z. B. nach Reload der Integration)
        pass

    versioned_url = f"{CARD_URL_PATH}?v={version}"
    registered_urls = hass.data.setdefault(f"{DOMAIN}_frontend_urls", set())
    if versioned_url in registered_urls:
        return

    # Home Assistant Frontend-Modul direkt injizieren (ohne manuelle Ressourcen-Pflege)
    try:
        from homeassistant.components.frontend import add_extra_js_url

        add_extra_js_url(hass, versioned_url)
        registered_urls.add(versioned_url)
    except Exception as err:
        _LOGGER.debug("Konnte Frontend-JS nicht direkt registrieren: %s", err)


def _resolve_coordinator(hass: HomeAssistant, entry_id: str | None) -> PluggitCoordinator:
    coordinators: dict[str, PluggitCoordinator] = hass.data.get(DOMAIN, {})
    if not coordinators:
        raise ServiceValidationError("Keine Pluggit AP310 Integration konfiguriert.")
    if entry_id:
        target = coordinators.get(entry_id)
        if not target:
            raise ServiceValidationError(f"Unbekannte entry_id: {entry_id}")
        return target
    return next(iter(coordinators.values()))


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Richtet Pluggit AP310 über einen Config Entry ein."""
    host = entry.data[CONF_HOST]
    port = entry.data.get(CONF_PORT, DEFAULT_PORT)
    scan_interval = entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)

    coordinator = PluggitCoordinator(hass, host, port, scan_interval)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator

    # Plattform-Module im Executor vorladen, um blockierende import_module-Aufrufe im Event-Loop zu vermeiden
    def _import_platforms() -> None:
        for platform in PLATFORMS:
            __import__(f"{__name__.rsplit('.', 1)[0]}.{platform.value}", fromlist=["async_setup_entry"])

    await hass.async_add_executor_job(_import_platforms)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    version = str(entry.version)
    manifest_file = Path(__file__).parent / "manifest.json"
    if manifest_file.exists():
        try:
            manifest_data = json.loads(manifest_file.read_text(encoding="utf-8"))
            version = str(manifest_data.get("version", version))
        except Exception:
            pass

    await _async_register_frontend_card(hass, version)

    if not hass.services.has_service(DOMAIN, SERVICE_SET_WEEK_PROGRAM):

        async def handle_set_week_program(call: ServiceCall) -> None:
            entry_id = call.data.get("entry_id")
            coordinators: dict[str, PluggitCoordinator] = hass.data.get(DOMAIN, {})
            if not coordinators:
                raise ServiceValidationError("Keine Pluggit AP310 Integration konfiguriert.")

            if entry_id:
                target_coord = coordinators.get(entry_id)
                if not target_coord:
                    raise ServiceValidationError(f"Unbekannte entry_id: {entry_id}")
            else:
                target_coord = next(iter(coordinators.values()))

            day = call.data["day"]
            hours: list[int] = call.data["hours"]
            activate = call.data["activate_program_11"]

            days_to_write = list(WEEK_PROGRAM_11_DAYS.keys()) if day == "all" else [day]
            for d in days_to_write:
                await target_coord.async_write_week_program_day(d, hours)

            if activate:
                # Wert 10 entspricht Wochenprogramm 11 (0-basiert)
                await target_coord.async_write_u32(REG_WEEK_PROGRAM, 10)


        async def handle_set_fan_speed(call: ServiceCall) -> None:
            target_coord = _resolve_coordinator(hass, call.data.get("entry_id"))
            speed = call.data["speed"]
            if call.data.get("auto_manual", True):
                await target_coord.async_write_u32(REG_UNIT_MODE, MODE_MANUAL)
            await target_coord.async_write_u32(REG_SPEED_LEVEL, speed)

        async def handle_set_operating_mode(call: ServiceCall) -> None:
            target_coord = _resolve_coordinator(hass, call.data.get("entry_id"))
            mode_key = call.data["mode"]
            cmd_val = MODE_COMMAND_MAP[mode_key]
            await target_coord.async_write_u32(REG_UNIT_MODE, cmd_val)

        async def handle_clear_alarm(call: ServiceCall) -> None:
            target_coord = _resolve_coordinator(hass, call.data.get("entry_id"))
            alarm_num = int(target_coord.data.get("active_alarm", 0) or 0)
            if alarm_num > 0:
                await target_coord.async_write_u32(REG_CLEAR_ALARM, alarm_num)

        async def handle_reset_filter(call: ServiceCall) -> None:
            target_coord = _resolve_coordinator(hass, call.data.get("entry_id"))
            await target_coord.async_write_u32(REG_FILTER_RESET, 1)

        hass.services.async_register(
            DOMAIN,
            SERVICE_SET_WEEK_PROGRAM,
            handle_set_week_program,
            schema=SERVICE_SCHEMA,
        )
        hass.services.async_register(
            DOMAIN,
            SERVICE_SET_FAN_SPEED,
            handle_set_fan_speed,
            schema=FAN_SPEED_SCHEMA,
        )
        hass.services.async_register(
            DOMAIN,
            SERVICE_SET_OPERATING_MODE,
            handle_set_operating_mode,
            schema=OPERATING_MODE_SCHEMA,
        )
        hass.services.async_register(
            DOMAIN,
            SERVICE_CLEAR_ALARM,
            handle_clear_alarm,
            schema=SIMPLE_ACTION_SCHEMA,
        )
        hass.services.async_register(
            DOMAIN,
            SERVICE_RESET_FILTER,
            handle_reset_filter,
            schema=SIMPLE_ACTION_SCHEMA,
        )

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Entlädt die Integration sauber."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        coordinator: PluggitCoordinator = hass.data[DOMAIN].pop(entry.entry_id)
        await coordinator.async_close()
        if not hass.data[DOMAIN]:
            for svc in (SERVICE_SET_WEEK_PROGRAM, SERVICE_SET_FAN_SPEED, SERVICE_SET_OPERATING_MODE, SERVICE_CLEAR_ALARM, SERVICE_RESET_FILTER):
                hass.services.async_remove(DOMAIN, svc)
    return unload_ok
