"""Advisory cross-process cache access locks used by maintenance and caches.

Lock files live beside the cache root (``.<name>.cache-access.lock``) so
read-only inventory commands do not modify cache directories. Readers/writers
take shared (LOCK_SH) access; maintenance takes exclusive (LOCK_EX) access.
"""

from __future__ import annotations

import fcntl
import stat
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


def access_lock_path(root: Path) -> Path:
    resolved = Path(root).expanduser()
    return resolved.parent / f".{resolved.name}.cache-access.lock"


@contextmanager
def cache_access_lock(root: Path, *, shared: bool = True) -> Iterator[None]:
    path = access_lock_path(root)
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        info = path.lstat()
    except FileNotFoundError:
        info = None
    except OSError:
        info = None
    if info is not None and (stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode)):
        raise OSError(f"cache access lock path is not a regular file: {path}")
    handle = path.open("a+", encoding="utf-8")
    try:
        fcntl.flock(handle.fileno(), fcntl.LOCK_SH if shared else fcntl.LOCK_EX)
        yield
    finally:
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        finally:
            handle.close()


@contextmanager
def cache_access_lock_if_present(root: Path, *, shared: bool = True) -> Iterator[None]:
    """Take a shared/exclusive lease only when the cache root already exists."""
    if not Path(root).expanduser().is_dir():
        yield
        return
    with cache_access_lock(root, shared=shared):
        yield


def probe_access_lock(root: Path) -> str:
    """Read-only probe: absent, free, active, or unverifiable."""
    path = access_lock_path(root)
    try:
        info = path.lstat()
    except FileNotFoundError:
        return "absent"
    except OSError:
        return "unverifiable"
    if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
        return "unverifiable"
    try:
        handle = path.open("r", encoding="utf-8")
    except OSError:
        return "unverifiable"
    try:
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return "active"
        except OSError:
            return "unverifiable"
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        except OSError:
            pass
        return "free"
    finally:
        handle.close()
