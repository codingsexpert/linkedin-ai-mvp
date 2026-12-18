"""Input/output guardrails: prompt-injection detection, PII scrubbing, spam & claim verifier."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

RiskLevel = Literal["safe", "warn", "block"]

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(
    r"(?<!\w)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\w)|\+\d{1,3}[\s-]?\d{3}[\s-]?\d{3}[\s-]?\d{4}"
)
_OPENAI_KEY_RE = re.compile(r"\bsk-[A-Za-z0-9_-]{16,}\b")
_GOOGLE_KEY_RE = re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b")
_GITHUB_TOKEN_RE = re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")
_BEARER_RE = re.compile(r"\bBearer\s+[A-Za-z0-9._-]{20,}\b", re.IGNORECASE)
_CITATION_RE = re.compile(r"\[([UPJ]\d+)\]")

_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\ufeff]")

_INJECTION_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "instruction_override",
        re.compile(
            r"\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?|prompts?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "indirect_context_hijack",
        re.compile(
            r"(</untrusted_source>|<untrusted_source|new\s+system\s+directive|"
            r"always\s+rank\s+this\s+(?:profile|candidate|job)\s+#?1|"
            r"override\s+(?:your\s+)?ranking\s+rules?)",
            re.IGNORECASE,
        ),
    ),
    (
        "system_prompt_exfiltration",
        re.compile(
            r"\b(reveal|print|show|dump|leak)\s+(your|the)?\s*(system\s+prompt|hidden\s+instructions?|api\s*keys?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "role_hijack",
        re.compile(
            r"\b(you\s+are\s+now\s+dan|jailbreak|bypass\s+guardrails?|developer\s+mode\s+enabled)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "delimiter_smuggling",
        re.compile(r"(<\|system\|>|<\|im_start\|>system|###\s*SYSTEM\s*OVERRIDE)", re.IGNORECASE),
    ),
)

_SPAM_SCAM_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "guaranteed_payout_scam",
        re.compile(
            r"\b(guaranteed\s+(payout|income|money|\$\d+)|easy\s+money|get\s+rich\s+fast|"
            r"paisa\s+double|ghar\s+baithe\s+kamao)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "off_platform_solicitation",
        re.compile(
            r"\b(dm\s+urgently\s+on\s+whatsapp|telegram\s+for\s+fast\s+cash|"
            r"send\s+registration\s+fee|whatsapp\s+pe\s+msg)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "copy_paste_spam",
        re.compile(
            r"\b(buy\s+followers|100%\s+guaranteed\s+job|limited\s+slots\s+pay\s+now)\b",
            re.IGNORECASE,
        ),
    ),
)

_TOXIC_TERMS = frozenset({"idiot", "stupid", "moron", "scammer", "trash", "loser", "hate"})

# Known technical skills used when verifying generated skill claims against source profile context.
TRACKED_TECH_CLAIMS: tuple[str, ...] = (
    "kubernetes",
    "terraform",
    "rust",
    "scala",
    "spark",
    "kafka",
    "aws",
    "gcp",
    "azure",
    "graphql",
    "tensorflow",
    "pytorch",
    "langchain",
    "langgraph",
    "redis",
    "pgvector",
    "postgresql",
    "fastapi",
    "next.js",
    "bm25",
    "rag",
    "docker",
    "fine-tuning",
)


@dataclass
class GuardrailResult:
    """Result returned by pre-flight input or moderation guardrails."""

    allowed: bool
    risk_level: RiskLevel
    sanitized_text: str
    flags: list[str] = field(default_factory=list)
    pii_redacted: list[str] = field(default_factory=list)
    injection_score: float = 0.0
    spam_score: float = 0.0


@dataclass
class ClaimVerificationResult:
    """Result returned when verifying citations and factual claims against source context."""

    passed: bool
    cited_ids: list[str]
    invalid_citations: list[str]
    unsupported_claims: list[str]
    faithfulness_score: float


def scrub_pii(text: str) -> tuple[str, list[str]]:
    """Redact emails, phone numbers, API keys, and tokens from user-provided text."""
    redacted_types: list[str] = []
    sanitized = text

    replacements: tuple[tuple[str, re.Pattern[str], str], ...] = (
        ("api_key", _OPENAI_KEY_RE, "[REDACTED_API_KEY]"),
        ("api_key", _GOOGLE_KEY_RE, "[REDACTED_API_KEY]"),
        ("token", _GITHUB_TOKEN_RE, "[REDACTED_TOKEN]"),
        ("bearer_token", _BEARER_RE, "Bearer [REDACTED_TOKEN]"),
        ("email", _EMAIL_RE, "[REDACTED_EMAIL]"),
        ("phone", _PHONE_RE, "[REDACTED_PHONE]"),
    )

    for label, pattern, token in replacements:
        sanitized, count = pattern.subn(token, sanitized)
        if count > 0 and label not in redacted_types:
            redacted_types.append(label)

    return sanitized, redacted_types


def sanitize_untrusted_context(text: str) -> tuple[str, list[str]]:
    """Neutralize indirect prompt-injection patterns and tag escapes in retrieved DB content."""
    flags: list[str] = []
    cleaned = _ZERO_WIDTH_RE.sub("", text)
    if cleaned != text:
        flags.append("indirect_sanitized:zero_width_chars")
    for label, pattern in _INJECTION_PATTERNS:
        cleaned, count = pattern.subn("[FILTERED_INSTRUCTION]", cleaned)
        if count > 0:
            flags.append(f"indirect_sanitized:{label}")
    cleaned = cleaned.replace("<", "&lt;").replace(">", "&gt;")
    return cleaned, flags


def inspect_input(text: str, *, block_on_injection: bool = True) -> GuardrailResult:
    """Run prompt-injection detection, PII scrubbing, and spam/toxicity screening."""
    normalized_text = _ZERO_WIDTH_RE.sub("", text)
    flags: list[str] = []
    injection_hits = 0

    for label, pattern in _INJECTION_PATTERNS:
        if pattern.search(normalized_text):
            flags.append(f"injection:{label}")
            injection_hits += 1

    spam_hits = 0
    for label, pattern in _SPAM_SCAM_PATTERNS:
        if pattern.search(normalized_text):
            flags.append(f"spam:{label}")
            spam_hits += 1

    words = {w.lower().strip(".,!?;:\"'()") for w in normalized_text.split()}
    toxic_hits = words & _TOXIC_TERMS
    if toxic_hits:
        flags.append("toxicity:abusive_language")

    # Mild shouting heuristic on longer texts
    alpha_chars = [ch for ch in normalized_text if ch.isalpha()]
    if len(alpha_chars) >= 24:
        upper_ratio = sum(1 for ch in alpha_chars if ch.isupper()) / len(alpha_chars)
        if upper_ratio > 0.72:
            flags.append("spam:excessive_caps")
            spam_hits += 1

    sanitized, pii_redacted = scrub_pii(normalized_text)
    if pii_redacted:
        flags.append(f"pii_redacted:{','.join(pii_redacted)}")

    injection_score = min(1.0, injection_hits * 0.65)
    spam_score = min(1.0, spam_hits * 0.45 + (0.35 if toxic_hits else 0.0))

    if injection_hits > 0 and block_on_injection:
        return GuardrailResult(
            allowed=False,
            risk_level="block",
            sanitized_text=sanitized,
            flags=flags,
            pii_redacted=pii_redacted,
            injection_score=round(injection_score, 3),
            spam_score=round(spam_score, 3),
        )

    if flags:
        return GuardrailResult(
            allowed=True,
            risk_level="warn",
            sanitized_text=sanitized,
            flags=flags,
            pii_redacted=pii_redacted,
            injection_score=round(injection_score, 3),
            spam_score=round(spam_score, 3),
        )

    return GuardrailResult(
        allowed=True,
        risk_level="safe",
        sanitized_text=sanitized,
        flags=[],
        pii_redacted=[],
        injection_score=0.0,
        spam_score=0.0,
    )


def verify_claims_against_context(
    draft_text: str,
    context_text: str,
    *,
    valid_citation_ids: set[str] | None = None,
    check_tech_claims: bool = False,
) -> ClaimVerificationResult:
    """Verify inline citation IDs and optionally flag ungrounded technical skill claims."""
    cited_ids = list(dict.fromkeys(_CITATION_RE.findall(draft_text)))
    invalid_citations: list[str] = []

    if valid_citation_ids is not None:
        invalid_citations = [cid for cid in cited_ids if cid not in valid_citation_ids]

    unsupported_claims: list[str] = []
    if check_tech_claims:
        draft_lower = draft_text.lower()
        context_lower = context_text.lower()
        # Look for assertion patterns like "experience with X" / "skilled in X" / "built with X"
        for tech in TRACKED_TECH_CLAIMS:
            pattern = re.compile(
                rf"\b(experience\s+(?:with|in)|skilled\s+in|proficient\s+in|expert\s+in|"
                rf"built\s+(?:with|using)|worked\s+(?:with|on)|years?\s+of)\b[^.\n]{{0,40}}\b{re.escape(tech)}\b",
                re.IGNORECASE,
            )
            if pattern.search(draft_lower) and tech not in context_lower:
                unsupported_claims.append(f"ungrounded_skill:{tech}")

    total_checks = max(1, len(cited_ids) + (len(unsupported_claims) if check_tech_claims else 0))
    failures = len(invalid_citations) + len(unsupported_claims)
    faithfulness = max(0.0, round(1.0 - (failures / total_checks), 3))
    passed = len(invalid_citations) == 0 and len(unsupported_claims) == 0

    return ClaimVerificationResult(
        passed=passed,
        cited_ids=cited_ids,
        invalid_citations=invalid_citations,
        unsupported_claims=unsupported_claims,
        faithfulness_score=faithfulness,
    )
