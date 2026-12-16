"""UI-Konfigurationsfluss für Pluggit Avent AP310."""
import voluptuous as vol
from pymodbus.client import AsyncModbusTcpClient

from homeassistant import config_entries
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_SCAN_INTERVAL

from .const import DEFAULT_PORT, DEFAULT_SCAN_INTERVAL, DOMAIN, REG_BL_STATE


class PluggitConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Config Flow für Pluggit AP310."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Erster Konfigurationsschritt in der UI."""
        errors = {}

        if user_input is not None:
            host = user_input[CONF_HOST]
            port = user_input[CONF_PORT]

            await self.async_set_unique_id(f"pluggit_{host}_{port}")
            self._abort_if_unique_id_configured()

            client = AsyncModbusTcpClient(host=host, port=port, timeout=3)
            try:
                connected = await client.connect()
                if connected:
                    res = await client.read_holding_registers(REG_BL_STATE, count=2)
                    if not res.isError():
                        return self.async_create_entry(
                            title=f"Pluggit AP310 ({host})",
                            data=user_input,
                        )
                errors["base"] = "cannot_connect"
            except Exception:
                errors["base"] = "cannot_connect"
            finally:
                client.close()

        schema = vol.Schema(
            {
                vol.Required(CONF_HOST): str,
                vol.Optional(CONF_PORT, default=DEFAULT_PORT): int,
                vol.Optional(CONF_SCAN_INTERVAL, default=DEFAULT_SCAN_INTERVAL): vol.All(
                    int, vol.Range(min=5, max=300)
                ),
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)
