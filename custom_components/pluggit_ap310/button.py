"""Button-Entitäten für Wartungsaktionen der Pluggit AP310."""
from datetime import datetime, timezone

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, REG_CLEAR_ALARM, REG_DATETIME_SET, REG_FILTER_RESET
from .coordinator import PluggitCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Richtet die Button-Entitäten ein."""
    coordinator: PluggitCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            PluggitFilterResetButton(coordinator, entry),
            PluggitAlarmClearButton(coordinator, entry),
            PluggitTimeSyncButton(coordinator, entry),
        ]
    )


class PluggitBaseButton(CoordinatorEntity[PluggitCoordinator], ButtonEntity):
    """Basis-Button für Pluggit."""

    _attr_has_entity_name = True
    _attr_entity_category = EntityCategory.CONFIG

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


class PluggitFilterResetButton(PluggitBaseButton):
    """Setzt den Filter-Timer zurück (40559 = 1)."""

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "filter_reset")

    async def async_press(self) -> None:
        await self.coordinator.async_write_u32(REG_FILTER_RESET, 1)


class PluggitAlarmClearButton(PluggitBaseButton):
    """Löscht den aktuell anstehenden Alarm (40515 = active_alarm)."""

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "clear_alarm")

    async def async_press(self) -> None:
        alarm_num = self.coordinator.data.get("active_alarm", 0)
        if alarm_num > 0:
            await self.coordinator.async_write_u32(REG_CLEAR_ALARM, alarm_num)


class PluggitTimeSyncButton(PluggitBaseButton):
    """Synchronisiert die Systemzeit der AP310 mit Home Assistant (40111)."""

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator, entry, "sync_time")

    async def async_press(self) -> None:
        unix_now = int(datetime.now(timezone.utc).timestamp())
        await self.coordinator.async_write_u32(REG_DATETIME_SET, unix_now)
