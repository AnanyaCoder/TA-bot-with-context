"""
Typed configuration loader — reads config.yaml once and exposes a
singleton `cfg` object used throughout the application.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

load_dotenv()

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
_CONFIG_PATH = _PROJECT_ROOT / "config.yaml"


@dataclass
class ChatConfig:
    model: str = "deepinfra/google/gemma-4-31B-it"
    api_base: str | None = None
    api_key_env: str | None = "DEEPINFRA_API_KEY"
    temperature: float = 0.7
    max_tokens: int = 9086
    stream: bool = True
    extra_params: dict[str, Any] = field(default_factory=dict)

    @property
    def api_key(self) -> str | None:
        if self.api_key_env:
            return os.getenv(self.api_key_env)
        return None

    def litellm_kwargs(self) -> dict[str, Any]:
        kwargs: dict[str, Any] = {}
        if self.api_base:
            kwargs["api_base"] = self.api_base
        if self.api_key:
            kwargs["api_key"] = self.api_key
        kwargs.update(self.extra_params)
        return kwargs


@dataclass
class FeaturesConfig:
    voice_input: bool = True
    voice_output: bool = False
    dev_login: bool = False


@dataclass
class AuthConfig:
    method: str = "email_password"
    admin_emails: list[str] = field(default_factory=list)


@dataclass
class StorageConfig:
    experiment_version: str = "context_v1"
    store_dir: str = "./data/store"
    audio_dir: str = "./data/audio"

    def _versioned_path(self, base: str) -> str:
        p = Path(base)
        parts = list(p.parts)
        new_parts = [
            f"{part}_{self.experiment_version}" if part == "data" else part
            for part in parts
        ]
        return str(Path(*new_parts))

    @property
    def versioned_store_dir(self) -> str:
        return self._versioned_path(self.store_dir)

    @property
    def versioned_audio_dir(self) -> str:
        return self._versioned_path(self.audio_dir)


@dataclass
class UIConfig:
    app_title: str = "TA-bot with Context"
    max_messages_per_session: int = 50
    show_token_counter: bool = True
    show_latency: bool = True
    voice_languages: list[str] = field(default_factory=lambda: [
        "English", "Hindi", "Telugu", "Tamil", "Kannada"
    ])


@dataclass
class AppConfig:
    chat: ChatConfig = field(default_factory=ChatConfig)
    system_prompt_path: str = "prompts/lesson_plan_system_prompt.md"
    features: FeaturesConfig = field(default_factory=FeaturesConfig)
    auth: AuthConfig = field(default_factory=AuthConfig)
    storage: StorageConfig = field(default_factory=StorageConfig)
    ui: UIConfig = field(default_factory=UIConfig)

    @property
    def project_root(self) -> Path:
        return _PROJECT_ROOT

    def system_prompt_template(self) -> str:
        path = _PROJECT_ROOT / self.system_prompt_path
        if path.exists():
            return path.read_text(encoding="utf-8")
        return "You are a helpful teaching assistant."


def _build_config(raw: dict[str, Any]) -> AppConfig:
    return AppConfig(
        chat=ChatConfig(**raw.get("chat", {})),
        system_prompt_path=raw.get("system_prompt_path", "prompts/lesson_plan_system_prompt.md"),
        features=FeaturesConfig(**raw.get("features", {})),
        auth=AuthConfig(**raw.get("auth", {})),
        storage=StorageConfig(**raw.get("storage", {})),
        ui=UIConfig(**raw.get("ui", {})),
    )


def load_config(path: Path | None = None) -> AppConfig:
    path = path or _CONFIG_PATH
    if path.exists():
        with open(path, encoding="utf-8") as f:
            raw = yaml.safe_load(f) or {}
    else:
        raw = {}
    return _build_config(raw)


cfg = load_config()
