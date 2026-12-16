"""Initialisierung der Pluggit Avent AP310 Integration."""
import voluptuous as vol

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
    REG_WEEK_PROGRAM,
    WEEK_PROGRAM_11_DAYS,
)
from .coordinator import PluggitCoordinator

SERVICE_SET_WEEK_PROGRAM = "set_week_program_day"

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


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Richtet Pluggit AP310 über einen Config Entry ein."""
    host = entry.data[CONF_HOST]
    port = entry.data.get(CONF_PORT, DEFAULT_PORT)
    scan_interval = entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)

    coordinator = PluggitCoordinator(hass, host, port, scan_interval)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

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

        hass.services.async_register(
            DOMAIN,
            SERVICE_SET_WEEK_PROGRAM,
            handle_set_week_program,
            schema=SERVICE_SCHEMA,
        )

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Entlädt die Integration sauber."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        coordinator: PluggitCoordinator = hass.data[DOMAIN].pop(entry.entry_id)
        await coordinator.async_close()
        if not hass.data[DOMAIN]:
            hass.services.async_remove(DOMAIN, SERVICE_SET_WEEK_PROGRAM)
    return unload_ok
