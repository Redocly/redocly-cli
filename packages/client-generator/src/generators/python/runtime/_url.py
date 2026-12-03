# URL assembly for generated Python clients — path-parameter substitution with
# percent-encoding, mirroring the TypeScript runtime's url.ts semantics.
from __future__ import annotations

from typing import Any, Dict, Optional
from urllib.parse import quote

import httpx


def build_url(server_url: str, path: str, path_params: Dict[str, Any]) -> str:
    filled = path
    for name, value in path_params.items():
        filled = filled.replace("{" + name + "}", quote(str(value), safe=""))
    return server_url.rstrip("/") + filled


class _Unexploded(str):
    """A query value that is already percent-encoded: its delimiters must reach the wire as
    they are, and httpx would encode them (`,` as `%2C`)."""


def unexploded(value: Any, style: str) -> Any:
    """An array query value of a parameter with `explode: false`: one key, the encoded
    items joined by the literal delimiter of its OpenAPI `style` (`state=running,paused`).
    httpx would repeat the key for a list, which is what `explode: true` means."""
    if not isinstance(value, list):
        return value
    delimiter = {"spaceDelimited": "%20", "pipeDelimited": "|"}.get(style, ",")
    # httpx writes a bool query value as `true`/`false`, so a joined item does too.
    return _Unexploded(
        delimiter.join(
            quote(str(item).lower() if isinstance(item, bool) else str(item), safe="")
            for item in value
        )
    )


def with_query(url: str, params: Optional[Dict[str, Any]]) -> str:
    """The URL with `params` as its query. httpx encodes the plain values, and an
    unexploded value is appended as it is."""
    if not params:
        return url
    plain = {key: value for key, value in params.items() if not isinstance(value, _Unexploded)}
    parts = [str(httpx.QueryParams(plain))] if plain else []
    parts += [
        f"{quote(key, safe='')}={value}"
        for key, value in params.items()
        if isinstance(value, _Unexploded)
    ]
    return f"{url}?{'&'.join(parts)}"
