"""Versioned prompt registry loaded from YAML instead of hardcoded Python strings."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

_TEMPLATES_PATH = Path(__file__).resolve().parent / "templates.yaml"


@dataclass(frozen=True)
class PromptTemplate:
    prompt_id: str
    version: str
    system_prompt: str

    @property
    def ref(self) -> str:
        return f"{self.prompt_id}@{self.version}"


@lru_cache
def _load_all_prompts() -> dict[str, PromptTemplate]:
    raw: dict[str, Any] = yaml.safe_load(_TEMPLATES_PATH.read_text(encoding="utf-8")) or {}
    loaded: dict[str, PromptTemplate] = {}
    for prompt_id, spec in raw.items():
        loaded[prompt_id] = PromptTemplate(
            prompt_id=prompt_id,
            version=str(spec["version"]),
            system_prompt=str(spec["system_prompt"]).strip(),
        )
    return loaded


def get_prompt(prompt_id: str) -> PromptTemplate:
    templates = _load_all_prompts()
    if prompt_id not in templates:
        raise KeyError(f"Unknown prompt_id: {prompt_id}")
    return templates[prompt_id]


def list_prompt_versions() -> dict[str, str]:
    return {pid: tmpl.version for pid, tmpl in sorted(_load_all_prompts().items())}
