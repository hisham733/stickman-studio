"""Explicit backend registry; the pipeline never imports backends directly."""

from __future__ import annotations

from ..models import BackendId
from .base import RenderBackend
from .errors import BackendUnavailableError


class BackendRegistry:
    def __init__(self) -> None:
        self._backends: dict[BackendId, RenderBackend] = {}

    def register(self, backend: RenderBackend) -> None:
        if backend.id in self._backends:
            raise ValueError(f"backend '{backend.id.value}' is already registered")
        self._backends[backend.id] = backend

    def get(self, backend_id: BackendId) -> RenderBackend:
        try:
            return self._backends[backend_id]
        except KeyError as exc:
            raise BackendUnavailableError(
                f"backend '{backend_id.value}' is not registered"
            ) from exc

    def ids(self) -> list[BackendId]:
        return list(self._backends)

    def all(self) -> list[RenderBackend]:
        return list(self._backends.values())
