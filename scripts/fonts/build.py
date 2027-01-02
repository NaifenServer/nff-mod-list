#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "fonttools[woff]==4.69.1",
#   "brotli==1.2.1",
#   "chws-tool==1.4.5",
# ]
# ///
"""
Reproducible font build pipeline for nff-mod-list (SPEC-0011, ADR-0011).

Generates three script-hashed WOFF2 variable fonts under public/fonts/,
auto-generated @font-face CSS (src/styles/fonts.generated.css), JSON manifest
(src/styles/fonts.manifest.json), SIL OFL 1.1 notices, and updates the
Tier-1 preload block in index.html.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import tempfile
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

import chws_tool
from fontTools.subset import Options, Subsetter, parse_unicodes
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "scripts" / "fonts" / "config.json"
CACHE_DIR = ROOT / "temp" / "fonts-cache"
OUT_FONTS_DIR = ROOT / "public" / "fonts"
OUT_CSS_PATH = ROOT / "src" / "styles" / "fonts.generated.css"
OUT_MANIFEST_PATH = ROOT / "src" / "styles" / "fonts.manifest.json"
INDEX_HTML_PATH = ROOT / "index.html"

PRELOAD_START = "<!-- fonts:preload:start -->"
PRELOAD_END = "<!-- fonts:preload:end -->"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def ensure_cached(url: str, cache_file: str, expected_sha256: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / cache_file
    if not path.exists():
        print(f"Downloading {url} -> {path.relative_to(ROOT)}")
        req = urllib.request.Request(url, headers={"User-Agent": "nff-mod-list-fonts-build/1.0"})
        with urllib.request.urlopen(req) as resp:
            path.write_bytes(resp.read())
    actual = sha256_bytes(path.read_bytes())
    if actual != expected_sha256:
        raise RuntimeError(
            f"SHA-256 mismatch for {cache_file}: expected {expected_sha256}, got {actual}"
        )
    return path


def load_han_char_list(path: Path, expected_count: int) -> str:
    raw = path.read_text(encoding="utf-8")
    chars: list[str] = []
    for line in raw.splitlines():
        if line.lstrip().startswith("#"):
            continue
        for ch in line:
            if not ch.isspace():
                chars.append(ch)
    unique = set(chars)
    if len(chars) != expected_count or len(unique) != expected_count:
        raise RuntimeError(
            f"Expected {expected_count} unique characters in {path.relative_to(ROOT)}, "
            f"got total={len(chars)} unique={len(unique)}"
        )
    return "".join(chars)


def opentype_feature_tags(font: TTFont, table: str) -> list[str]:
    if table not in font:
        return []
    return sorted({fr.FeatureTag for fr in font[table].table.FeatureList.FeatureRecord})


def check_rfn_family_name(font: TTFont, forbidden_token: str) -> str:
    name_table = font["name"]
    checked_ids = (1, 4, 6, 16)
    for rec in name_table.names:
        if rec.nameID in checked_ids:
            decoded = rec.toUnicode()
            if forbidden_token.lower() in decoded.lower():
                raise RuntimeError(
                    f"SIL OFL 1.1 RFN violation: nameID {rec.nameID} contains {forbidden_token!r}: {decoded!r}"
                )
    return name_table.getDebugName(16) or name_table.getDebugName(1) or ""


def compact_unicode_range(codepoints: list[int]) -> str:
    if not codepoints:
        return ""
    sorted_cps = sorted(set(codepoints))
    ranges: list[str] = []
    start = prev = sorted_cps[0]
    for cp in sorted_cps[1:]:
        if cp == prev + 1:
            prev = cp
            continue
        ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
        start = prev = cp
    ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
    return ", ".join(ranges)


def fmt_pct(value: float) -> str:
    rounded = round(value, 2)
    text = f"{rounded:.2f}".rstrip("0").rstrip(".")
    return f"{text}%"


def compute_metrics(font: TTFont, size_adjust: float = 1.0) -> dict[str, Any]:
    upm = font["head"].unitsPerEm
    os2 = font["OS/2"]
    hhea = font["hhea"]
    use_typo = bool(os2.fsSelection & 0x80)
    raw_ascent = os2.sTypoAscender if use_typo else hhea.ascent
    raw_descent = abs(os2.sTypoDescender if use_typo else hhea.descent)
    raw_line_gap = os2.sTypoLineGap if use_typo else hhea.lineGap

    # CSS Fonts 5 / CSSWG #8967: divide percentage overrides by size-adjust.
    ascent_pct = (raw_ascent / upm) * 100.0 / size_adjust
    descent_pct = (raw_descent / upm) * 100.0 / size_adjust
    line_gap_pct = (raw_line_gap / upm) * 100.0 / size_adjust
    sx_height = getattr(os2, "sxHeight", None)

    return {
        "unitsPerEm": upm,
        "useTypoMetrics": use_typo,
        "sxHeight": sx_height,
        "sxHeightRatio": round(sx_height / upm, 4) if sx_height else None,
        "sCapHeight": getattr(os2, "sCapHeight", None),
        "sTypoAscender": os2.sTypoAscender,
        "sTypoDescender": os2.sTypoDescender,
        "sTypoLineGap": os2.sTypoLineGap,
        "hheaAscent": hhea.ascent,
        "hheaDescent": hhea.descent,
        "hheaLineGap": hhea.lineGap,
        "sizeAdjust": size_adjust,
        "ascentOverride": fmt_pct(ascent_pct),
        "descentOverride": fmt_pct(descent_pct),
        "lineGapOverride": fmt_pct(line_gap_pct),
    }


def load_source_bytes(src_cfg: dict[str, Any]) -> tuple[bytes, bytes]:
    cached = ensure_cached(src_cfg["url"], src_cfg["cacheFile"], src_cfg["sha256"])
    license_cfg = src_cfg["license"]

    if "archiveFontMember" in src_cfg:
        with zipfile.ZipFile(cached) as zf:
            font_bytes = zf.read(src_cfg["archiveFontMember"])
            license_bytes = zf.read(license_cfg["archiveMember"])
        return font_bytes, license_bytes

    font_bytes = cached.read_bytes()
    license_path = ensure_cached(
        license_cfg["url"], license_cfg["cacheFile"], license_cfg["sha256"]
    )
    return font_bytes, license_path.read_bytes()


def format_css_rule(entry: dict[str, Any]) -> str:
    metrics = entry["metrics"]
    w_min, w_max = entry["weightRange"]
    lines = [
        "@font-face {",
        f'  font-family: "{entry["family"]}";',
        f'  src: url("{entry["url"]}") format("woff2");',
        f"  font-weight: {w_min} {w_max};",
        "  font-style: normal;",
        f'  font-display: {entry["display"]};',
    ]
    if metrics["sizeAdjust"] != 1.0:
        lines.append(f'  size-adjust: {fmt_pct(metrics["sizeAdjust"] * 100.0)};')
    lines.extend(
        [
            f'  ascent-override: {metrics["ascentOverride"]};',
            f'  descent-override: {metrics["descentOverride"]};',
            f'  line-gap-override: {metrics["lineGapOverride"]};',
            "  unicode-range:",
            f'    {entry["unicodeRange"]};',
            "}",
        ]
    )
    return "\n".join(lines)


def update_index_html_preloads(preload_urls: list[str]) -> None:
    content = INDEX_HTML_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        rf"([ \t]*){re.escape(PRELOAD_START)}.*?{re.escape(PRELOAD_END)}",
        re.DOTALL,
    )
    match = pattern.search(content)
    if not match:
        raise RuntimeError(f"Missing {PRELOAD_START} / {PRELOAD_END} markers in index.html")
    indent = match.group(1)
    block_lines = [f"{indent}{PRELOAD_START}"]
    for url in preload_urls:
        block_lines.append(
            f'{indent}<link rel="preload" href="{url}" as="font" type="font/woff2" crossorigin>'
        )
    block_lines.append(f"{indent}{PRELOAD_END}")
    updated = content[: match.start()] + "\n".join(block_lines) + content[match.end() :]
    INDEX_HTML_PATH.write_text(updated, encoding="utf-8")


def main() -> None:
    config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    w_min, w_max = config["weightRange"]
    char_list_cfg = config["charList"]
    l1_chars = load_han_char_list(ROOT / char_list_cfg["path"], char_list_cfg["expectedUniqueHan"])

    OUT_FONTS_DIR.mkdir(parents=True, exist_ok=True)
    OUT_CSS_PATH.parent.mkdir(parents=True, exist_ok=True)

    source_ttfs: dict[str, bytes] = {}
    source_meta: dict[str, dict[str, Any]] = {}
    licenses: list[dict[str, str]] = []

    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        for src_id, src_cfg in config["sources"].items():
            raw_bytes, license_bytes = load_source_bytes(src_cfg)
            license_out = OUT_FONTS_DIR / src_cfg["license"]["outputFile"]
            license_out.write_bytes(license_bytes)
            licenses.append(
                {
                    "source": src_id,
                    "file": f"public/fonts/{src_cfg['license']['outputFile']}",
                    "sha256": sha256_bytes(license_bytes),
                }
            )

            font_path = tmp_dir / f"{src_id}-raw.ttf"
            font_path.write_bytes(raw_bytes)
            raw_font = TTFont(font_path)
            raw_gpos = opentype_feature_tags(raw_font, "GPOS")
            chws_injected = False

            if src_cfg.get("injectChws") and "chws" not in raw_gpos:
                chws_path = tmp_dir / f"{src_id}-chws.ttf"
                chws_tool.add_chws(font_path, chws_path)
                font_path = chws_path
                chws_injected = True
                print(f"[{src_id}] Injected GPOS chws/vchw via chws_tool")

            final_bytes = font_path.read_bytes()
            final_font = TTFont(io.BytesIO(final_bytes))
            source_ttfs[src_id] = final_bytes
            source_meta[src_id] = {
                "chwsInjected": chws_injected,
                "rawGpos": raw_gpos,
                "finalGpos": opentype_feature_tags(final_font, "GPOS"),
                "sourceGsub": opentype_feature_tags(final_font, "GSUB"),
                "metrics": compute_metrics(final_font, size_adjust=1.0),
            }

        ref_source_id = config["metricsReferenceSource"]
        shared_metrics = source_meta[ref_source_id]["metrics"]

        # Purge stale hashed .woff2 files before emitting new ones.
        for stale in OUT_FONTS_DIR.glob("*.woff2"):
            stale.unlink()

        manifest_fonts: list[dict[str, Any]] = []
        css_blocks = [
            "/* Auto-generated by scripts/fonts/build.py — do not edit manually. */",
        ]

        for out_cfg in config["outputs"]:
            out_id = out_cfg["id"]
            src_id = out_cfg["source"]
            font = TTFont(io.BytesIO(source_ttfs[src_id]))

            # Subset first, then clamp wght, then explicitly set flavor="woff2".
            # (Setting Options.flavor alone does not compress on font.save().)
            opts = Options()
            opts.hinting = True
            opts.layout_features = list(opts.layout_features) + list(
                out_cfg["extraLayoutFeatures"]
            )
            subsetter = Subsetter(options=opts)
            unicodes = parse_unicodes(out_cfg["unicodes"])
            text = l1_chars if out_cfg.get("useCharList") else ""
            subsetter.populate(unicodes=unicodes, text=text)
            subsetter.subset(font)

            font = instancer.instantiateVariableFont(font, {"wght": (w_min, w_max)})
            font.flavor = "woff2"

            out_buf = io.BytesIO()
            font.save(out_buf)
            woff2_bytes = out_buf.getvalue()

            if woff2_bytes[:4] != b"wOF2":
                raise RuntimeError(f"{out_id} did not produce a valid WOFF2 binary")
            if len(woff2_bytes) > out_cfg["budgetBytes"]:
                raise RuntimeError(
                    f"{out_id} exceeds byte budget: {len(woff2_bytes)} > {out_cfg['budgetBytes']}"
                )

            check_font = TTFont(io.BytesIO(woff2_bytes))
            cmap = check_font.getBestCmap() or {}
            if out_cfg.get("forbidAscii"):
                ascii_cps = [cp for cp in cmap if cp <= 0x7F]
                if ascii_cps:
                    raise RuntimeError(f"{out_id} must exclude ASCII, found: {ascii_cps[:10]}")

            internal_family_name = (
                check_rfn_family_name(check_font, "Source")
                if src_id == "noto-sans-sc"
                else (check_font["name"].getDebugName(16) or check_font["name"].getDebugName(1) or "")
            )

            digest = sha256_bytes(woff2_bytes)
            hash8 = digest[:8]
            filename = f"{out_id}.{hash8}.woff2"
            url = f"/fonts/{filename}"
            (OUT_FONTS_DIR / filename).write_bytes(woff2_bytes)

            unicode_range = compact_unicode_range(list(cmap.keys()))
            native_metrics = compute_metrics(check_font, size_adjust=1.0)
            applied_metrics = {
                "ascentOverride": shared_metrics["ascentOverride"],
                "descentOverride": shared_metrics["descentOverride"],
                "lineGapOverride": shared_metrics["lineGapOverride"],
                "sizeAdjust": 1.0,
                "nativeSxHeightRatio": native_metrics["sxHeightRatio"],
            }

            entry: dict[str, Any] = {
                "id": out_id,
                "family": out_cfg["family"],
                "internalFamilyName": internal_family_name,
                "source": src_id,
                "file": filename,
                "url": url,
                "sha256": digest,
                "hash8": hash8,
                "bytes": len(woff2_bytes),
                "budgetBytes": out_cfg["budgetBytes"],
                "preload": bool(out_cfg["preload"]),
                "weightRange": [w_min, w_max],
                "display": "swap",
                "glyphCount": len(check_font.getGlyphOrder()),
                "unicodeRange": unicode_range,
                "features": {
                    "gsub": opentype_feature_tags(check_font, "GSUB"),
                    "gpos": opentype_feature_tags(check_font, "GPOS"),
                },
                "metrics": applied_metrics,
                "nativeMetrics": native_metrics,
            }
            manifest_fonts.append(entry)
            css_blocks.append(format_css_rule(entry))
            print(
                f"[{out_id}] {filename} — {len(woff2_bytes):,} bytes "
                f"({len(woff2_bytes) / 1024:.1f} KiB / budget {out_cfg['budgetBytes'] / 1024:.1f} KiB), "
                f"glyphs={entry['glyphCount']}"
            )

    OUT_CSS_PATH.write_text("\n\n".join(css_blocks) + "\n", encoding="utf-8")

    manifest = {
        "schemaVersion": 1,
        "weightRange": [w_min, w_max],
        "metricsReferenceSource": config["metricsReferenceSource"],
        "sources": source_meta,
        "fonts": manifest_fonts,
        "licenses": licenses,
    }
    OUT_MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    preload_urls = [entry["url"] for entry in manifest_fonts if entry["preload"]]
    update_index_html_preloads(preload_urls)
    print(f"Updated {OUT_CSS_PATH.relative_to(ROOT)}, {OUT_MANIFEST_PATH.relative_to(ROOT)}, and index.html")


if __name__ == "__main__":
    main()
