"""Switch-Entitäten für Pluggit Sondermodi (Bitmasken auf Register 40169)."""
from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import (
    DOMAIN,
    MODE_AWAY_END,
    MODE_AWAY_START,
    MODE_BYPASS_END,
    MODE_BYPASS_START,
    MODE_FIREPLACE_END,
    MODE_FIREPLACE_START,
    MODE_NIGHT_END,
    MODE_NIGHT_START,
    MODE_SUMMER_END,
    MODE_SUMMER_START,
    REG_UNIT_MODE,
)
from .coordinator import PluggitCoordinator

SWITCH_DEFINITIONS = [
    # (key, start_cmd, end_cmd, active_check)
    ("manual_bypass", MODE_BYPASS_START, MODE_BYPASS_END, lambda d: d.get("bypass_state") in (64, 255)),
    ("fireplace_mode", MODE_FIREPLACE_START, MODE_FIREPLACE_END, lambda d: d.get("bl_state") == 9),
    ("away_mode", MODE_AWAY_START, MODE_AWAY_END, lambda d: d.get("bl_state") == 5),
    ("summer_mode", MODE_SUMMER_START, MODE_SUMMER_END, lambda d: d.get("bl_state") == 6),
    ("night_mode", MODE_NIGHT_START, MODE_NIGHT_END, lambda d: d.get("bl_state") == 16),
]


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Richtet die Switch-Entitäten ein."""
    coordinator: PluggitCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [PluggitModeSwitch(coordinator, entry, *definition) for definition in SWITCH_DEFINITIONS]
    )


class PluggitModeSwitch(CoordinatorEntity[PluggitCoordinator], SwitchEntity):
    """Schalter für einen Pluggit-Sondermodus."""

    _attr_has_entity_name = True

    def __init__(
        self,
        coordinator: PluggitCoordinator,
        entry: ConfigEntry,
        key: str,
        start_cmd: int,
        end_cmd: int,
        active_check,
    ) -> None:
        super().__init__(coordinator)
        self._start_cmd = start_cmd
        self._end_cmd = end_cmd
        self._active_check = active_check
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, coordinator.data.get("serial_number", entry.entry_id))},
            name="Pluggit Avent AP310",
            manufacturer="Pluggit",
            model="Avent AP310",
            sw_version=coordinator.data.get("fw_version"),
        )

    @property
    def is_on(self) -> bool:
        return bool(self._active_check(self.coordinator.data))

    async def async_turn_on(self, **kwargs) -> None:
        await self.coordinator.async_write_u32(REG_UNIT_MODE, self._start_cmd)

    async def async_turn_off(self, **kwargs) -> None:
        await self.coordinator.async_write_u32(REG_UNIT_MODE, self._end_cmd)
