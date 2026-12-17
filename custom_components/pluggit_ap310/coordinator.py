"""Modbus-TCP-Coordinator für Pluggit Avent AP310."""
import asyncio
from datetime import timedelta
import logging
import struct
from typing import Any

from pymodbus.client import AsyncModbusTcpClient

from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import (
    DOMAIN,
    REG_ACTIVE_ALARM,
    REG_BL_STATE,
    REG_BYPASS_STATE,
    REG_BYPASS_TIMEOUT,
    REG_BYPASS_TMAX,
    REG_BYPASS_TMIN,
    REG_FAN1_RPM,
    REG_FAN2_RPM,
    REG_FILTER_DEFAULT,
    REG_FILTER_DIRT,
    REG_FILTER_REMAIN,
    REG_FW_VERSION,
    REG_HAC_CO2,
    REG_HAL_LEFT,
    REG_HAL_RIGHT,
    REG_PREHEATER,
    REG_RH_SENSOR,
    REG_RH_SETPOINT,
    REG_SERIAL_HIGH,
    REG_SERIAL_LOW,
    REG_SPEED_LEVEL,
    REG_SYSTEM_ID,
    HAC1_COMPONENTS,
    REG_HAC1_COMPONENTS,
    REG_SYSTEM_ID_COMPONENTS,
    REG_SYSTEM_NAME,
    SYSTEM_ID_COMPONENTS,
    UNIT_TYPES,
    REG_TEMP_T1,
    REG_TEMP_T2,
    REG_TEMP_T3,
    REG_TEMP_T4,
    REG_TEMP_T5,
    REG_VOC_SENSOR,
    REG_WEEK_PROGRAM,
    REG_WORK_TIME,
    WEEK_PROGRAM_11_DAYS,
)

_LOGGER = logging.getLogger(__name__)


def _decode_string_regs(regs: list[int]) -> str | None:
    """Dekodiert prmSystemName1-8 (40009-40024) exakt nach Pluggit Modbus-Doku (Kap. 4.2.5)."""
    if not regs:
        return None
    chars = bytearray()
    for reg in regs:
        lo = reg & 0xFF
        hi = (reg >> 8) & 0xFF
        if lo == 0:
            break
        chars.append(lo)
        if hi == 0:
            break
        chars.append(hi)
    cleaned = bytes(chars).decode("ascii", errors="ignore").strip()
    printable = "".join(ch for ch in cleaned if ch.isprintable() and ord(ch) >= 32).strip()
    return printable or None


def _decode_uint32(regs: list[int]) -> int:
    """Dekodiert 2x 16-Bit-Register (Low-Word zuerst) zu UINT32."""
    return (regs[1] << 16) | regs[0]


def _decode_float32_cdab(regs: list[int]) -> float:
    """Dekodiert 2x 16-Bit-Register im Pluggit CDAB-Format zu Float32."""
    raw = struct.pack("<HH", regs[0], regs[1])
    return round(struct.unpack("<f", raw)[0], 2)


def _encode_8hours_u32(eight_hours: list[int]) -> int:
    """Kodiert 8 Stundenwerte (0-5) in einen 32-Bit-Wert (früheste Stunde in Bits 28-31)."""
    val = 0
    for idx, step in enumerate(eight_hours):
        shift = 28 - (idx * 4)
        val |= (step & 0x0F) << shift
    return val


def _decode_8hours_u32(val: int) -> list[int]:
    """Dekodiert einen 32-Bit-Wert in 8 Stundenwerte (00-01 bis 07-08)."""
    return [(val >> (28 - idx * 4)) & 0x0F for idx in range(8)]


class PluggitCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Verwaltet die Modbus-Kommunikation mit der Pluggit AP310."""

    def __init__(self, hass: HomeAssistant, host: str, port: int, scan_interval: int) -> None:
        super().__init__(
            hass,
            _LOGGER,
            name=f"{DOMAIN}_{host}",
            update_interval=timedelta(seconds=scan_interval),
        )
        self.host = host
        self.port = port
        self._client = AsyncModbusTcpClient(host=host, port=port, timeout=4)
        self._lock = asyncio.Lock()

    async def async_close(self) -> None:
        """Schließt den Modbus-Socket."""
        self._client.close()

    async def _read_u32(self, address: int) -> int:
        res = await self._client.read_holding_registers(address, count=2)
        if res.isError():
            raise UpdateFailed(f"Lesefehler an Register {address}")
        return _decode_uint32(res.registers)

    async def _read_f32(self, address: int) -> float:
        res = await self._client.read_holding_registers(address, count=2)
        if res.isError():
            raise UpdateFailed(f"Float-Lesefehler an Register {address}")
        return _decode_float32_cdab(res.registers)

    async def async_write_u32(self, address: int, value: int) -> None:
        """Schreibt einen 32-Bit-Wert per FC 0x10 (Write Multiple Registers)."""
        low = value & 0xFFFF
        high = (value >> 16) & 0xFFFF
        async with self._lock:
            if not self._client.connected:
                await self._client.connect()
            res = await self._client.write_registers(address, [low, high])
            if res.isError():
                raise UpdateFailed(f"Schreibfehler an Register {address} (Wert {value})")
        await self.async_request_refresh()

    async def async_write_week_program_day(self, day: str, hours: list[int]) -> None:
        """Schreibt 24 Stundenwerte (3x 32-Bit = 6 Register) für einen Wochentag in Programm 11."""
        start_addr = WEEK_PROGRAM_11_DAYS[day]
        u32_blocks = [
            _encode_8hours_u32(hours[0:8]),
            _encode_8hours_u32(hours[8:16]),
            _encode_8hours_u32(hours[16:24]),
        ]
        regs: list[int] = []
        for val in u32_blocks:
            regs.append(val & 0xFFFF)          # Low-Word
            regs.append((val >> 16) & 0xFFFF)  # High-Word

        async with self._lock:
            if not self._client.connected:
                await self._client.connect()
            res = await self._client.write_registers(start_addr, regs)
            if res.isError():
                raise UpdateFailed(f"Fehler beim Schreiben des Wochenprogramms für {day}")
        await self.async_request_refresh()

    async def _async_update_data(self) -> dict[str, Any]:
        """Liest alle relevanten Register der AP310 aus."""
        async with self._lock:
            try:
                if not self._client.connected:
                    connected = await self._client.connect()
                    if not connected:
                        raise UpdateFailed(f"Keine Verbindung zu {self.host}:{self.port}")

                data: dict[str, Any] = {}

                # Systeminfo & Firmware
                sys_id = await self._read_u32(REG_SYSTEM_ID)
                data["components_mask"] = sys_id & 0xFFFF
                data["unit_type"] = (sys_id >> 24) & 0xFF

                sn_low = await self._read_u32(REG_SERIAL_LOW)
                sn_high = await self._read_u32(REG_SERIAL_HIGH)
                data["serial_number"] = str((sn_high << 32) | sn_low)

                name_res = await self._client.read_holding_registers(REG_SYSTEM_NAME, count=16)
                if not name_res.isError():
                    data["system_name"] = _decode_string_regs(name_res.registers)
                else:
                    data["system_name"] = None

                fw_raw = await self._read_u32(REG_FW_VERSION)
                data["fw_version"] = f"{(fw_raw >> 8) & 0xFF}.{fw_raw & 0xFF}"

                hal_left = await self._read_u32(REG_HAL_LEFT)
                hal_right = await self._read_u32(REG_HAL_RIGHT)
                data["switch_pos"] = "A" if hal_right == 1 else ("B" if hal_left == 1 else "Unbekannt")

                # Temperaturen
                data["t1_outdoor"] = await self._read_f32(REG_TEMP_T1)
                data["t2_supply"] = await self._read_f32(REG_TEMP_T2)
                data["t3_extract"] = await self._read_f32(REG_TEMP_T3)
                data["t4_exhaust"] = await self._read_f32(REG_TEMP_T4)
                t5 = await self._read_f32(REG_TEMP_T5)
                data["t5_room"] = t5 if -50.0 < t5 < 100.0 else None

                # Lüfter & Betriebszustand
                data["fan1_rpm"] = await self._read_f32(REG_FAN1_RPM)
                data["fan2_rpm"] = await self._read_f32(REG_FAN2_RPM)
                data["speed_level"] = await self._read_u32(REG_SPEED_LEVEL)
                data["bl_state"] = await self._read_u32(REG_BL_STATE)
                data["week_program"] = await self._read_u32(REG_WEEK_PROGRAM) + 1

                # Bypass & Vorheizregister
                data["bypass_state"] = await self._read_u32(REG_BYPASS_STATE)
                data["bypass_timeout"] = await self._read_u32(REG_BYPASS_TIMEOUT)
                data["bypass_tmin"] = await self._read_f32(REG_BYPASS_TMIN)
                data["bypass_tmax"] = await self._read_f32(REG_BYPASS_TMAX)
                data["preheater_duty"] = await self._read_u32(REG_PREHEATER)

                # Filter, Alarme & Betriebsstunden
                data["filter_remaining"] = await self._read_u32(REG_FILTER_REMAIN)
                data["filter_default"] = await self._read_u32(REG_FILTER_DEFAULT)
                try:
                    data["filter_dirt"] = await self._read_u32(REG_FILTER_DIRT)
                except Exception:
                    if data["filter_default"] and data["filter_default"] > 0:
                        used = max(0, data["filter_default"] - data["filter_remaining"])
                        data["filter_dirt"] = min(100, round((used / data["filter_default"]) * 100))
                    else:
                        data["filter_dirt"] = None
                data["active_alarm"] = await self._read_u32(REG_ACTIVE_ALARM)
                data["work_time"] = await self._read_u32(REG_WORK_TIME)

                # Optionale Luftqualitätssensoren (RH, VOC, CO2 via HAC1)
                data["rh_sensor"] = await self._read_u32(REG_RH_SENSOR)
                data["rh_setpoint"] = await self._read_u32(REG_RH_SETPOINT)
                data["voc_sensor"] = await self._read_u32(REG_VOC_SENSOR)
                data["co2_sensor"] = await self._read_u32(REG_HAC_CO2)

                # Installierte Komponenten exakt aus prmSystemID (40003), prmSystemIDComponents (40611) & HAC1 (40245) dekodieren
                detected_components: list[str] = []
                comp_mask = data["components_mask"]
                for bit_mask, label in SYSTEM_ID_COMPONENTS.items():
                    if comp_mask & bit_mask:
                        detected_components.append(label)

                try:
                    sys_comp_ext = await self._read_u32(REG_SYSTEM_ID_COMPONENTS)
                    ext_mask = sys_comp_ext & 0xFFFF
                    if ext_mask & 0x0200 and "HAC1-Modul" not in detected_components:
                        detected_components.append("HAC1-Modul")
                except Exception:
                    pass

                hac_mask = 0
                if "HAC1-Modul" in detected_components:
                    try:
                        hac_raw = await self._read_u32(REG_HAC1_COMPONENTS)
                        hac_mask = hac_raw & 0xFF
                        for bit_mask, label in HAC1_COMPONENTS.items():
                            if hac_mask & bit_mask:
                                detected_components.append(label)
                    except Exception:
                        pass

                data["unit_type_name"] = UNIT_TYPES.get(data["unit_type"], f"Unbekannt ({data['unit_type']})")
                data["hac1_components_mask"] = hac_mask
                data["installed_components_list"] = list(dict.fromkeys(detected_components))
                data["installed_components"] = (
                    ", ".join(data["installed_components_list"])[:250]
                    if data["installed_components_list"]
                    else "Keine"
                )

                # Benutzerdefiniertes Wochenprogramm 11 (42 Register = 21x UINT32 in einem Block lesen)
                wp_res = await self._client.read_holding_registers(626, count=42)
                if not wp_res.isError():
                    schedule: dict[str, list[int]] = {}
                    for idx, day_name in enumerate(WEEK_PROGRAM_11_DAYS.keys()):
                        offset = idx * 6
                        b1 = _decode_uint32(wp_res.registers[offset : offset + 2])
                        b2 = _decode_uint32(wp_res.registers[offset + 2 : offset + 4])
                        b3 = _decode_uint32(wp_res.registers[offset + 4 : offset + 6])
                        schedule[day_name] = (
                            _decode_8hours_u32(b1)
                            + _decode_8hours_u32(b2)
                            + _decode_8hours_u32(b3)
                        )
                    data["week_program_11_schedule"] = schedule

                return data

            except UpdateFailed:
                self._client.close()
                raise
            except Exception as err:
                self._client.close()
                raise UpdateFailed(f"Modbus-Fehler: {err}") from err
