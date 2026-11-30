from __future__ import annotations

import io
import re
from typing import Any

from PIL import Image
from pypdf import PdfReader

REFERENCE_KNOWLEDGE = {
    "hemoglobin": ("13.5 - 17.5", "g/dL", "oxygen-carrying protein in red blood cells"),
    "wbc": ("4.0 - 11.0", "10^9/L", "white blood cell count involved in immune response"),
    "platelets": ("150 - 450", "10^9/L", "blood cells that support normal clotting"),
    "fasting glucose": ("70 - 99", "mg/dL", "blood sugar level measured after fasting"),
    "glucose": ("70 - 140", "mg/dL", "blood sugar level"),
    "hba1c": ("4.0 - 5.6", "%", "average blood glucose over the past 2-3 months"),
    "total cholesterol": ("0 - 200", "mg/dL", "overall cholesterol level in blood"),
    "cholesterol": ("0 - 200", "mg/dL", "overall cholesterol level in blood"),
    "ldl": ("0 - 100", "mg/dL", "low-density lipoprotein cholesterol"),
    "hdl": ("40 - 100", "mg/dL", "high-density lipoprotein cholesterol"),
    "tsh": ("0.4 - 4.0", "mIU/L", "thyroid-stimulating hormone regulating thyroid function"),
    "creatinine": ("0.6 - 1.3", "mg/dL", "kidney filtration marker"),
    "spo2": ("95 - 100", "%", "blood oxygen saturation"),
}


def extract_text_from_upload(filename: str, content_bytes: bytes) -> tuple[str, str]:
    """Extract text from PDF, TXT/CSV, or inspect image metadata cleanly."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(content_bytes))
            pages = [page.extract_text() or "" for page in reader.pages]
            text = "\n".join(pages).strip()
            if text:
                return text, "application/pdf"
            return (
                "Scanned PDF detected with no embedded selectable text. "
                "Please paste or edit the extracted lab lines below for analysis.",
                "application/pdf",
            )
        except Exception:
            return "Could not parse PDF bytes cleanly. Please paste lab values as text.", "application/pdf"

    if lower.endswith((".png", ".jpg", ".jpeg", ".webp")):
        try:
            img = Image.open(io.BytesIO(content_bytes))
            info = f"Uploaded report image ({img.format}, {img.width}x{img.height}px)."
            return (
                f"{info} Local lightweight OCR engine is not bundled; please confirm or paste the lab values shown on the image for structured extraction.",
                f"image/{(img.format or 'png').lower()}",
            )
        except Exception:
            return "Uploaded image file could not be decoded.", "image/unknown"

    try:
        return content_bytes.decode("utf-8", errors="replace").strip(), "text/plain"
    except Exception:
        return "", "application/octet-stream"


def _parse_range(range_str: str) -> tuple[float | None, float | None]:
    cleaned = range_str.replace("–", "-").strip()
    less_match = re.match(r"<\s*(\d+(?:\.\d+)?)", cleaned)
    if less_match:
        return 0.0, float(less_match.group(1))
    greater_match = re.match(r">\s*(\d+(?:\.\d+)?)", cleaned)
    if greater_match:
        return float(greater_match.group(1)), None
    span_match = re.match(r"(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", cleaned)
    if span_match:
        return float(span_match.group(1)), float(span_match.group(2))
    return None, None


def analyze_report_text(raw_text: str) -> tuple[list[dict[str, Any]], str]:
    """Extract lab test names, numeric values, units, and reference ranges with plain-language safety caveats."""
    metrics: list[dict[str, Any]] = []
    seen_tests: set[str] = set()

    pattern = re.compile(
        r"([A-Za-z][A-Za-z0-9\s\-/]{1,35}?)\s*[:=\-]\s*(\d+(?:\.\d+)?)\s*([A-Za-z%/^0-9\.]*)"
        r"(?:\s*\((?:Ref(?:erence)?[:\s]*)?([<>]?\s*\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?)\))?",
        re.IGNORECASE,
    )

    for line in raw_text.splitlines():
        for match in pattern.finditer(line):
            test_name = re.sub(r"\s+", " ", match.group(1)).strip()
            key = test_name.lower()
            if key in {"ref", "reference", "date", "age", "id"} or len(key) < 2:
                continue
            if key in seen_tests:
                continue

            value = float(match.group(2))
            unit = (match.group(3) or "").strip()
            supplied_ref = (match.group(4) or "").strip()

            kb_entry = None
            for kb_key, val in REFERENCE_KNOWLEDGE.items():
                if kb_key in key or key in kb_key:
                    kb_entry = val
                    break

            ref_range = supplied_ref or (kb_entry[0] if kb_entry else "Not supplied")
            if not unit and kb_entry:
                unit = kb_entry[1]

            status = "Reference Unknown"
            low, high = _parse_range(ref_range) if ref_range != "Not supplied" else (None, None)
            if low is not None and value < low:
                status = "Low"
            elif high is not None and value > high:
                status = "High"
            elif low is not None or high is not None:
                status = "Normal"

            plain_meaning = kb_entry[2] if kb_entry else "laboratory measurement"
            metrics.append(
                {
                    "test": test_name,
                    "value": value,
                    "unit": unit,
                    "reference_range": ref_range,
                    "status": status,
                    "plain_meaning": plain_meaning,
                }
            )
            seen_tests.add(key)

    if not metrics:
        explanation = (
            "Informational Summary (Not a Medical Diagnosis): No structured numeric test lines (e.g., 'Hemoglobin: 14.2 g/dL (Ref: 13.5 - 17.5)') "
            "were automatically detected. Please review the extracted text and share the original lab sheet with a qualified clinician."
        )
        return [], explanation

    flagged = [m for m in metrics if m["status"] in {"High", "Low"}]
    normal = [m for m in metrics if m["status"] == "Normal"]

    parts = [
        "Informational Report Explanation (Not a Medical Diagnosis — Consult a qualified clinician for clinical interpretation):"
    ]
    if normal:
        normal_names = ", ".join(f"{m['test']} ({m['value']} {m['unit']})" for m in normal)
        parts.append(f"• Within supplied reference ranges: {normal_names}.")
    if flagged:
        for m in flagged:
            parts.append(
                f"• Outside supplied reference range ({m['status']}): {m['test']} is {m['value']} {m['unit']} "
                f"(reference: {m['reference_range']}), which measures {m['plain_meaning']}."
            )
    else:
        parts.append("• None of the extracted numeric measurements fell outside the supplied reference ranges.")

    parts.append(
        "Note: Lab reference ranges vary by laboratory method, age, and clinical context. Uncertainty remains whenever full medical history is unavailable."
    )
    return metrics, "\n".join(parts)
