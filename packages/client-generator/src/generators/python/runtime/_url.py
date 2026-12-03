# URL assembly for generated Python clients — path-parameter substitution with
# percent-encoding, mirroring the TypeScript runtime's url.ts semantics.
from __future__ import annotations

from typing import Any, Dict
from urllib.parse import quote


def build_url(server_url: str, path: str, path_params: Dict[str, Any]) -> str:
    filled = path
    for name, value in path_params.items():
        filled = filled.replace("{" + name + "}", quote(str(value), safe=""))
    return server_url.rstrip("/") + filled


def unexploded(value: Any, style: str) -> Any:
    """An array query value of a parameter with `explode: false`: one key, the items
    joined by the delimiter of its OpenAPI `style` (`state=running,paused`). httpx would
    repeat the key for a list, which is what `explode: true` means."""
    if not isinstance(value, list):
        return value
    delimiter = {"spaceDelimited": " ", "pipeDelimited": "|"}.get(style, ",")
    # httpx writes a bool query value as `true`/`false`, so a joined item does too.
    return delimiter.join(
        str(item).lower() if isinstance(item, bool) else str(item) for item in value
    )
