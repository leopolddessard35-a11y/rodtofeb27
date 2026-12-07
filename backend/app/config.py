"""Runtime configuration (env prefix ROADTOFEB27_)."""
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class AppConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ROADTOFEB27_")

    data_dir: Path = REPO_ROOT / "data"
    tz: str = "Europe/Paris"
    goal_date: date = date(2027, 2, 1)
    height_cm: int = 173
    today: date | None = None  # override for demos/tests
    disable_background: bool = False
    garmin_sync_minutes: int = 60
    import_scan_minutes: int = 5
    inbox_dir: Path = Path.home() / "Library/Mobile Documents/com~apple~CloudDocs/RoadToFeb27"
    downloads_dir: Path = Path.home() / "Downloads"
    auto_update: bool = False  # set by the macOS autostart: pull new versions from GitHub
    server: bool = False  # cloud machine reachable from the Internet: no local exemption, stricter code

    @property
    def db_path(self) -> Path:
        return self.data_dir / "roadtofeb27.sqlite"

    @property
    def garmin_tokens_dir(self) -> Path:
        return self.data_dir / "garmin_tokens"

    @property
    def zone(self) -> ZoneInfo:
        return ZoneInfo(self.tz)


def get_settings() -> AppConfig:
    return AppConfig()


def today() -> date:
    cfg = get_settings()
    return cfg.today or datetime.now(cfg.zone).date()


def now_local() -> datetime:
    """Local wall-clock time (date part follows the `today` override used by demos/tests)."""
    cfg = get_settings()
    n = datetime.now(cfg.zone)
    return n.replace(year=cfg.today.year, month=cfg.today.month, day=cfg.today.day) if cfg.today else n
