"""Select-Entitäten für Lüfterstufe, Betriebsmodus und Wochenprogramm."""
from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import (
    DOMAIN,
    MODE_DEMAND,
    MODE_MANUAL,
    MODE_WEEK_PROGRAM,
    REG_SPEED_LEVEL,
    REG_UNIT_MODE,
    REG_WEEK_PROGRAM,
)
from .coordinator import PluggitCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Richtet die Select-Entitäten ein."""
    coordinator: PluggitCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            PluggitSpeedSelect(coordinator, entry),
            PluggitModeSelect(coordinator, entry),
            PluggitWeekProgramSelect(coordinator, entry),
        ]
    )


class PluggitBaseSelect(CoordinatorEntity[PluggitCoordinator], SelectEntity):
    """Basis-Select für Pluggit."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry, key: str) -> None:
        super().__init__(coordinator)
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, coordinator.data.get("serial_number", entry.entry_id))},
            name="Pluggit Avent AP310",
            manufacturer="Pluggit",
            model="Avent AP310",
            sw_version=coordinator.data.get("fw_version"),
        )


class PluggitSpeedSelect(PluggitBaseSelect):
    """Auswahl der Lüfterstufe 0 bis 4 (wechselt automatisch in Manuellen Modus)."""

    _attr_options = ["0 (Aus/Min)", "1", "2", "3", "4 (Max)"]

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "speed_select")

    @property
    def current_option(self) -> str | None:
        lvl = self.coordinator.data.get("speed_level")
        return self._attr_options[lvl] if lvl in range(5) else None

    async def async_select_option(self, option: str) -> None:
        lvl = self._attr_options.index(option)
        await self.coordinator.async_write_u32(REG_UNIT_MODE, MODE_MANUAL)
        await self.coordinator.async_write_u32(REG_SPEED_LEVEL, lvl)


class PluggitModeSelect(PluggitBaseSelect):
    """Auswahl zwischen den 3 Basis-Betriebsarten."""

    _attr_options = ["Manuell", "Bedarf (Demand)", "Wochenprogramm"]

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "mode_select")

    @property
    def current_option(self) -> str | None:
        state = self.coordinator.data.get("bl_state")
        return {1: "Manuell", 2: "Bedarf (Demand)", 3: "Wochenprogramm"}.get(state)

    async def async_select_option(self, option: str) -> None:
        mapping = {
            "Manuell": MODE_MANUAL,
            "Bedarf (Demand)": MODE_DEMAND,
            "Wochenprogramm": MODE_WEEK_PROGRAM,
        }
        await self.coordinator.async_write_u32(REG_UNIT_MODE, mapping[option])


class PluggitWeekProgramSelect(PluggitBaseSelect):
    """Auswahl des aktiven Wochenprogramms (1–10 vordefiniert, 11 benutzerdefiniert)."""

    _attr_options = [f"Programm {i}" for i in range(1, 12)]

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "week_program_select")

    @property
    def current_option(self) -> str | None:
        prog = self.coordinator.data.get("week_program")
        return f"Programm {prog}" if prog in range(1, 12) else None

    async def async_select_option(self, option: str) -> None:
        prog_num = int(option.replace("Programm ", ""))
        await self.coordinator.async_write_u32(REG_WEEK_PROGRAM, prog_num - 1)
