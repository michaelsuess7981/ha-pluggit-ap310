"""Konstanten und Register-Map für Pluggit Avent AP310."""
from homeassistant.const import Platform

DOMAIN = "pluggit_ap310"
DEFAULT_PORT = 502
DEFAULT_SCAN_INTERVAL = 15

PLATFORMS = [
    Platform.SENSOR,
    Platform.SELECT,
    Platform.SWITCH,
    Platform.BUTTON,
]

# --- Register-Adressen (0-basiert, 32-Bit / 2 Register pro Parameter) ---
REG_SYSTEM_ID = 2           # 40003 prmSystemID (UINT32)
REG_SERIAL_LOW = 4          # 40005 prmSystemSerialNumLow (UINT32)
REG_SERIAL_HIGH = 6         # 40007 prmSystemSerialNumHigh (UINT32)
REG_FW_VERSION = 24         # 40025 prmFWVersion (UINT32)
REG_SYSTEM_NAME = 8         # 40009 prmSystemName (STRING / 16 regs)
REG_HAL_LEFT = 84           # 40085 prmHALLeft (1 = Switch B)
REG_HAL_RIGHT = 86          # 40087 prmHALRight (1 = Switch A)
REG_FAN1_RPM = 100          # 40101 prmHALTaho1 (FLOAT32 CDAB)
REG_FAN2_RPM = 102          # 40103 prmHALTaho2 (FLOAT32 CDAB)
REG_DATETIME = 108          # 40109 prmDateTime (UINT32 Unix)
REG_DATETIME_SET = 110      # 40111 prmDateTimeSet (UINT32 Write)
REG_TEMP_T1 = 132           # 40133 prmRamIdxT1 Außenluft (FLOAT32)
REG_TEMP_T2 = 134           # 40135 prmRamIdxT2 Zuluft (FLOAT32)
REG_TEMP_T3 = 136           # 40137 prmRamIdxT3 Abluft (FLOAT32)
REG_TEMP_T4 = 138           # 40139 prmRamIdxT4 Fortluft (FLOAT32)
REG_TEMP_T5 = 140           # 40141 prmRamIdxT5 Raumtemperatur FB (FLOAT32)
REG_PREHEATER = 160         # 40161 prmPreheaterDutyCycle (UINT32 %)
REG_UNIT_MODE = 168         # 40169 prmRamIdxUnitMode (UINT32 Write Bitmask)
REG_RH_SENSOR = 196         # 40197 prmRamIdxRh3Corrected (UINT32 %)
REG_BYPASS_STATE = 198      # 40199 prmRamIdxBypassActualState (UINT32)
REG_BYPASS_TIMEOUT = 264    # 40265 prmRamIdxBypassManualTimeout (UINT32 min)
REG_SPEED_LEVEL = 324       # 40325 prmRomIdxSpeedLevel (UINT32 0-4)
REG_RH_SETPOINT = 340       # 40341 prmRomIdxRhSetPoint (UINT32 %)
REG_VOC_SENSOR = 430        # 40431 prmVOC (UINT32 ppm)
REG_BYPASS_TMIN = 444       # 40445 prmBypassTmin (FLOAT32)
REG_BYPASS_TMAX = 446       # 40447 prmBypassTmax (FLOAT32)
REG_WEEK_PROGRAM = 466      # 40467 prmNumOfWeekProgram (UINT32 0-10 -> Prog 1-11)
REG_BL_STATE = 472          # 40473 prmCurrentBLState (UINT32 Read)
REG_CLEAR_ALARM = 514       # 40515 prmSetAlarmNum (UINT32 Write)
REG_ACTIVE_ALARM = 516      # 40517 prmLastActiveAlarm (UINT32 Read)
REG_FILTER_REMAIN = 554     # 40555 prmFilterRemainingTime (UINT32 Tage)
REG_FILTER_DEFAULT = 556    # 40557 prmFilterDefaultTime (UINT32 Tage)
REG_FILTER_RESET = 558      # 40559 prmFilterReset (UINT32 Write 1)
REG_FILTER_DIRT = 612       # 40613 prmFilterDirt (UINT32 Statuscode 0..3: <33%, <67%, <100%, >100% fällig)
REG_HAC_CO2 = 574           # 40575 prmHACCO2Val (UINT32 ppm)
REG_WORK_TIME = 624         # 40625 prmWorkTime (UINT32 Stunden)

# --- Wochenprogramm 11 Startregister pro Wochentag (je 3x 32-Bit = 6 Register) ---
WEEK_PROGRAM_11_DAYS = {
    "monday": 626,      # 40627 - 40632 (PrmWeekMon1..3)
    "tuesday": 632,     # 40633 - 40638 (PrmWeekTue1..3)
    "wednesday": 638,   # 40639 - 40644 (PrmWeekWed1..3)
    "thursday": 644,    # 40645 - 40650 (PrmWeekThu1..3)
    "friday": 650,      # 40651 - 40656 (PrmWeekFri1..3)
    "saturday": 656,    # 40657 - 40662 (PrmWeekSat1..3)
    "sunday": 662,      # 40663 - 40668 (PrmWeekSun1..3)
}

# --- Status-Mappings ---
BL_STATES = {
    0: "Standby",
    1: "Manuell",
    2: "Bedarf (Demand)",
    3: "Wochenprogramm",
    4: "Servoflow",
    5: "Abwesend",
    6: "Sommer",
    7: "DI Override",
    8: "Hygrostat Override",
    9: "Kamin-Modus",
    10: "Installateur",
    11: "Fail Safe 1",
    12: "Fail Safe 2",
    13: "Fail Off",
    14: "Defrost Off",
    15: "Abtauen (Defrost)",
    16: "Nachtmodus",
}

BYPASS_STATES = {
    0: "Geschlossen",
    1: "In Bewegung",
    32: "Schließt",
    64: "Öffnet",
    255: "Geöffnet",
}


FILTER_DIRT_STATES: dict[int, str] = {
    0: "< 33 %",
    1: "< 67 %",
    2: "< 100 %",
    3: "> 100 % (Filterwechsel fällig)",
}

ALARMS = {
    0: "Kein Alarm",
    1: "Abluftlüfter Alarm",
    2: "Zuluftlüfter Alarm",
    3: "Bypass Alarm",
    4: "Sensor T1 Alarm",
    5: "Sensor T2 Alarm",
    6: "Sensor T3 Alarm",
    7: "Sensor T4 Alarm",
    8: "Sensor T5 Alarm",
    9: "Feuchtesensor (RH) Alarm",
    10: "Outdoor13 Alarm",
    11: "Supply5 Alarm",
    12: "Feueralarm",
    13: "Kommunikations-Alarm",
    14: "Feuerthermostat Alarm",
    15: "Kondensat-Hochstand Alarm",
}

# --- Schreib-Bitmasken für Register 40169 (prmRamIdxUnitMode) ---
MODE_DEMAND = 0x0002            # 2
MODE_MANUAL = 0x0004            # 4
MODE_WEEK_PROGRAM = 0x0008      # 8
MODE_AWAY_START = 0x0010        # 16
MODE_AWAY_END = 0x8010          # 32784
MODE_NIGHT_START = 0x0020       # 32
MODE_NIGHT_END = 0x8020         # 32800
MODE_FIREPLACE_START = 0x0040   # 64
MODE_FIREPLACE_END = 0x8040     # 32832
MODE_BYPASS_START = 0x0080      # 128
MODE_BYPASS_END = 0x8080        # 32896
MODE_SUMMER_START = 0x0800      # 2048
MODE_SUMMER_END = 0x8800        # 34816

# --- Offizielle Register & Bitmasken laut Pluggit UVC Controller Modbus TCP/IP Doku ---
REG_SYSTEM_ID_COMPONENTS = 610  # 40611 prmSystemIDComponents (UINT32 Read)
REG_HAC1_COMPONENTS = 244       # 40245 prmRamIdxHac1Components (UINT32 Read)

UNIT_TYPES = {
    1: "WG200",
    2: "WG300",
    3: "WG500",
    6: "HCC 2",
    7: "HCC 2ALU",
}

SYSTEM_ID_COMPONENTS = {
    0x0001: "FP1 (Bedienteil)",
    0x0002: "Wochenprogramm",
    0x0004: "Bypass",
    0x0008: "LR-Schalter",
    0x0010: "Internes Vorheizregister",
    0x0020: "Servo-Flow",
    0x0040: "Feuchtesensor (RH)",
    0x0080: "VOC-Sensor",
    0x0100: "Ext. Override",
    0x0200: "HAC1-Modul",
    0x0400: "HRC2-Modul",
    0x0800: "PC-Tool",
    0x1000: "Apps",
    0x2000: "ZigBee",
    0x4000: "DI1 Override",
    0x8000: "DI2 Override",
}

HAC1_COMPONENTS = {
    0x0001: "HAC1 CO2-Sensor",
    0x0004: "HAC1 Vorheizregister",
    0x0008: "HAC1 Vorkühler",
    0x0010: "HAC1 Nachheizregister",
    0x0020: "HAC1 Nachkühler",
    0x0040: "HAC1 Hygrostat",
}
