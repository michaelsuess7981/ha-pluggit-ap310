"""Sensoren für Pluggit Avent AP310."""
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    CONCENTRATION_PARTS_PER_MILLION,
    EntityCategory,
    PERCENTAGE,
    REVOLUTIONS_PER_MINUTE,
    UnitOfTemperature,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import ALARMS, BL_STATES, BYPASS_STATES, DOMAIN, FILTER_DIRT_STATES
from .coordinator import PluggitCoordinator

SENSOR_DEFINITIONS = [
    # (key, unit, device_class, state_class, category, value_map)
    ("t1_outdoor", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, SensorStateClass.MEASUREMENT, None, None),
    ("t2_supply", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, SensorStateClass.MEASUREMENT, None, None),
    ("t3_extract", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, SensorStateClass.MEASUREMENT, None, None),
    ("t4_exhaust", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, SensorStateClass.MEASUREMENT, None, None),
    ("t5_room", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, SensorStateClass.MEASUREMENT, None, None),
    ("fan1_rpm", REVOLUTIONS_PER_MINUTE, None, SensorStateClass.MEASUREMENT, None, None),
    ("fan2_rpm", REVOLUTIONS_PER_MINUTE, None, SensorStateClass.MEASUREMENT, None, None),
    ("speed_level", None, None, SensorStateClass.MEASUREMENT, None, None),
    ("bl_state", None, None, None, None, BL_STATES),
    ("bypass_state", None, None, None, None, BYPASS_STATES),
    ("preheater_duty", PERCENTAGE, None, SensorStateClass.MEASUREMENT, None, None),
    ("filter_remaining", UnitOfTime.DAYS, SensorDeviceClass.DURATION, None, None, None),
    ("filter_lifetime", UnitOfTime.DAYS, SensorDeviceClass.DURATION, None, EntityCategory.DIAGNOSTIC, None),
    ("filter_dirt", None, None, None, None, FILTER_DIRT_STATES),
    ("active_alarm", None, None, None, None, ALARMS),
    ("rh_sensor", PERCENTAGE, SensorDeviceClass.HUMIDITY, SensorStateClass.MEASUREMENT, None, None),
    ("voc_sensor", CONCENTRATION_PARTS_PER_MILLION, SensorDeviceClass.VOLATILE_ORGANIC_COMPOUNDS_PARTS, SensorStateClass.MEASUREMENT, None, None),
    ("co2_sensor", CONCENTRATION_PARTS_PER_MILLION, SensorDeviceClass.CO2, SensorStateClass.MEASUREMENT, None, None),
    ("work_time", UnitOfTime.HOURS, SensorDeviceClass.DURATION, SensorStateClass.TOTAL_INCREASING, EntityCategory.DIAGNOSTIC, None),
    ("switch_pos", None, None, None, EntityCategory.DIAGNOSTIC, None),
    ("bypass_tmin", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, None, EntityCategory.DIAGNOSTIC, None),
    ("bypass_tmax", UnitOfTemperature.CELSIUS, SensorDeviceClass.TEMPERATURE, None, EntityCategory.DIAGNOSTIC, None),
    ("serial_number", None, None, None, EntityCategory.DIAGNOSTIC, None),
    ("system_name", None, None, None, EntityCategory.DIAGNOSTIC, None),
    ("installed_components", None, None, None, EntityCategory.DIAGNOSTIC, None),
]


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Richtet die Pluggit Sensoren ein."""
    coordinator: PluggitCoordinator = hass.data[DOMAIN][entry.entry_id]
    entities: list[SensorEntity] = [
        PluggitSensor(coordinator, entry, *definition)
        for definition in SENSOR_DEFINITIONS
    ]
    entities.append(PluggitWeekProgram11Sensor(coordinator, entry))
    async_add_entities(entities)


class PluggitSensor(CoordinatorEntity[PluggitCoordinator], SensorEntity):
    """Repräsentiert einen Pluggit Sensor."""

    _attr_has_entity_name = True

    def __init__(
        self,
        coordinator: PluggitCoordinator,
        entry: ConfigEntry,
        key: str,
        unit: str | None,
        device_class: SensorDeviceClass | None,
        state_class: SensorStateClass | None,
        category: EntityCategory | None,
        value_map: dict[int, str] | None,
    ) -> None:
        super().__init__(coordinator)
        self._key = key
        self._value_map = value_map
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_native_unit_of_measurement = unit
        self._attr_device_class = device_class
        self._attr_state_class = state_class
        self._attr_entity_category = category
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, coordinator.data.get("serial_number", entry.entry_id))},
            name="Pluggit Avent AP310",
            manufacturer="Pluggit",
            model="Avent AP310",
            sw_version=coordinator.data.get("fw_version"),
        )

    @property
    def native_value(self):
        data_key = "filter_default" if self._key == "filter_lifetime" else self._key
        val = self.coordinator.data.get(data_key)
        if val is None:
            return None
        if self._key in ("rh_sensor", "voc_sensor", "co2_sensor") and val == 0:
            return None
        if self._value_map is not None:
            return self._value_map.get(val, f"Unbekannt ({val})")
        return val


    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        if self._key == "installed_components":
            return {
                "components_list": self.coordinator.data.get("installed_components_list", []),
                "system_id_mask": f"0x{self.coordinator.data.get('components_mask', 0):04X}",
                "unit_type_code": self.coordinator.data.get("unit_type"),
                "unit_type_name": self.coordinator.data.get("unit_type_name"),
                "hac1_components_mask": f"0x{self.coordinator.data.get('hac1_components_mask', 0):02X}",
            }
        return None


class PluggitWeekProgram11Sensor(CoordinatorEntity[PluggitCoordinator], SensorEntity):
    """Diagnose-Sensor mit dem ausgelesenen 24h-Zeitplan für Wochenprogramm 11."""

    _attr_has_entity_name = True
    _attr_translation_key = "week_program_11_schedule"
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, coordinator: PluggitCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_week_program_11_schedule"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, coordinator.data.get("serial_number", entry.entry_id))},
            name="Pluggit Avent AP310",
            manufacturer="Pluggit",
            model="Avent AP310",
        )

    @property
    def native_value(self) -> str:
        active_prog = self.coordinator.data.get("week_program")
        return "Aktiv" if active_prog == 11 else "Bereit"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        schedule = self.coordinator.data.get("week_program_11_schedule", {})
        return {
            **schedule,
            "legend": "0=Min/Aus, 1=Stufe 1, 2=Stufe 2, 3=Stufe 3, 4=Stufe 4, 5=Bedarf/Auto",
        }
