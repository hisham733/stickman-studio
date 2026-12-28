"""Opt-in Stage 6 final render gate and production orchestration."""

from .concurrency import (
    DEFAULT_CONCURRENCY_HISTORY_PATH,
    DEFAULT_CONCURRENCY_PROFILE,
    VALID_CONCURRENCY_PROFILES,
    select_concurrency,
)
from .errors import ConcurrencyError, GraphicsBackendError, ProductionError, ThermalError
from .final_mux_cache import FinalMuxCache
from .graphics import GraphicsSettings, probe_graphics
from .models import (
    PRODUCTION_SCHEMA_VERSION,
    CapabilityReport,
    GateIssue,
    GateReport,
    GateResult,
    ProductionPlan,
    ProductionReport,
    ProductionRequest,
    RenderSettings,
    VideoReuseIdentity,
)
from .service import (
    gate_production,
    plan_production,
    production_status,
    resume_production,
    run_production,
)
from .thermal import (
    ThermalSettings,
    ThermalWatcher,
    preflight_thermal,
    summarize_thermal_report,
)
from .video_cache import VideoCache
from .video_contract import VideoOutputContract, build_video_output_contract

__all__ = [
    "PRODUCTION_SCHEMA_VERSION",
    "CapabilityReport",
    "ConcurrencyError",
    "DEFAULT_CONCURRENCY_HISTORY_PATH",
    "DEFAULT_CONCURRENCY_PROFILE",
    "FinalMuxCache",
    "GraphicsBackendError",
    "GraphicsSettings",
    "GateIssue",
    "GateReport",
    "GateResult",
    "ProductionError",
    "ProductionPlan",
    "ProductionReport",
    "ProductionRequest",
    "ThermalError",
    "ThermalSettings",
    "ThermalWatcher",
    "RenderSettings",
    "VALID_CONCURRENCY_PROFILES",
    "VideoCache",
    "VideoOutputContract",
    "VideoReuseIdentity",
    "build_video_output_contract",
    "gate_production",
    "plan_production",
    "preflight_thermal",
    "probe_graphics",
    "production_status",
    "resume_production",
    "select_concurrency",
    "run_production",
    "summarize_thermal_report",
]
