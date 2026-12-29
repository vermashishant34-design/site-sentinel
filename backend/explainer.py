"""Firstpass — plain-English finding explainer (Claude API).

Turns a scanner finding into a three-part explanation a developer with zero
security background can act on: what it is, why it matters, how to fix it.

Design rule that protects the product's trust:
  * CONFIRMED findings -> stated as real problems.
  * CANDIDATE findings (IDOR, access control — can't be auto-confirmed) ->
    framed as "here's what to check", never "you have this bug".
Explaining a false positive in friendly language makes the product confidently
wrong, so only trustworthy findings get sent here.

Set ANTHROPIC_API_KEY in the environment. Default model is Haiku (cheap); set
FIRSTPASS_MODEL=claude-sonnet-5 for higher-quality explanations.
"""

import json
import os

from anthropic import Anthropic

MODEL = os.getenv("FIRSTPASS_MODEL", "claude-haiku-4-5-20251001")

SYSTEM = """You explain web-security issues to a developer who has never \
studied security — a solo founder or "vibe coder" who ships fast and has no \
security background.

Rules:
- No jargon. If a term is unavoidable (e.g. "XSS"), explain it in plain words.
- Be concrete and specific to THIS finding — never generic boilerplate.
- If the finding is CONFIRMED, state the problem directly.
- If the finding is a CANDIDATE / unconfirmed (IDOR, access control, injection \
guesses), do NOT claim the bug exists. Frame it as "here's what to check and \
how", because these need human judgement.
- The fix must be actionable: what to change, with a short code example in a \
common stack when it helps.
- Never invent details that aren't in the finding.

Respond with ONLY a JSON object (no markdown, no code fences) with keys:
  "title": short human title, e.g. "Anyone can read other users' orders"
  "what": 1-2 plain sentences on what the issue is
  "why": 1 sentence on the concrete real-world impact
  "fix": 1-3 plain sentences on how to fix it
  "code": a short snippet showing the fix, or "" if not applicable
  "confidence_note": if candidate/unconfirmed, one sentence telling them to \
verify it themselves; otherwise ""
"""


def _extract_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


def _is_confirmed(finding: dict) -> bool:
    c = str(finding.get("confidence", "")).lower()
    return c == "confirmed" or finding.get("status") == "confirmed"


def explain_finding(finding: dict, model: str | None = None) -> dict:
    """Explain a single finding. `finding` accepts the scanner's field names
    (vuln_class/type, location/url/where, evidence, confidence/status)."""
    client = Anthropic()  # reads ANTHROPIC_API_KEY
    user = (
        f"Finding type: {finding.get('vuln_class') or finding.get('type')}\n"
        f"Location: {finding.get('location') or finding.get('url') or finding.get('where')}\n"
        f"Evidence: {finding.get('evidence') or finding.get('sqli_evidence') or '(none)'}\n"
        f"Confirmed: {'yes' if _is_confirmed(finding) else 'no — candidate, needs human verification'}\n"
    )
    try:
        resp = client.messages.create(
            model=model or MODEL, max_tokens=700,
            system=SYSTEM,
            messages=[{"role": "user", "content": user}],
        )
        text = "".join(b.text for b in resp.content if b.type == "text")
        data = _extract_json(text)
    except Exception as e:  # noqa: BLE001
        return {"title": finding.get("vuln_class") or finding.get("type")
                or "Finding", "what": "(Plain-English explanation is "
                "temporarily unavailable.)", "why": "", "fix": "", "code": "",
                "confidence_note": "", "error": str(e)}
    data["confirmed"] = _is_confirmed(finding)
    data["location"] = finding.get("location") or finding.get("url") \
        or finding.get("where")
    return data


def collect_findings(summary: dict) -> list[dict]:
    """Pull the trustworthy findings out of a full_recon summary, tagged with
    confidence. Confirmed items first, then candidates framed for checking."""
    ac = summary.get("active_candidates", {}) or {}
    out: list[dict] = []
    # confirmed
    for f in ac.get("confirmed_xss", []) or []:
        out.append({"vuln_class": "Cross-site scripting (confirmed)",
                    "location": f.get("url"), "confidence": "confirmed",
                    "evidence": f"parameter '{f.get('parameter')}'"})
    for d in summary.get("deep_secrets", []) or []:
        if d.get("verified"):
            out.append({"vuln_class": f"Leaked {d.get('detector')} key (live)",
                        "location": d.get("in"), "confidence": "confirmed",
                        "evidence": "a working secret is exposed in your code"})
    for f in summary.get("nuclei", []) or []:
        sev = f.get("severity")
        out.append({"vuln_class": f.get("name"), "location": f.get("matched_at"),
                    "confidence": "confirmed" if sev in ("high", "critical")
                    else "medium", "evidence": f"severity: {sev}"})
    # candidates (framed as check-this)
    for c in ac.get("injection", []) or []:
        if c.get("xss_candidate"):
            out.append({"vuln_class": "Possible cross-site scripting",
                        "location": c.get("url"), "confidence": "candidate",
                        "evidence": f"parameter '{c.get('parameter')}' reflects input"})
        if c.get("sqli_candidate"):
            out.append({"vuln_class": "Possible SQL injection",
                        "location": c.get("url"), "confidence": "candidate",
                        "evidence": c.get("sqli_evidence") or "database error"})
    return out


def explain_report(summary: dict, model: str | None = None,
                   limit: int = 25) -> list[dict]:
    """Explain every trustworthy finding in a scan summary, in priority order."""
    return [explain_finding(f, model) for f in collect_findings(summary)[:limit]]
