#!/usr/bin/env python3
"""
HOI4 Read-Only Asset Transcoder & 1936 Europe State-Level Map Extractor
=======================================================================

Strictly READ-ONLY against the local Hearts of Iron IV installation directory.
Performs selective extraction and conversion:
  1. Converts .dds / .tga assets (flags, UI/unit/focus icons, 1936 leaders) into
     lightweight .webp or .png files under `public/assets/hoi4/`.
  2. Writes `src/data/asset_manifest.json` with availability flags and fallback
     metadata so missing DLC/version paths never crash the frontend.
  3. Parses `map/provinces.bmp`, `map/definition.csv`, `history/states/*.txt`,
     `common/countries/colors.txt`, and optional `history/units/*_1936.txt`.
  4. Merges provinces into mobile-friendly State-level polygons for the
     1936 European Theater (or configurable bounding box), applies Douglas-Peucker
     path simplification, computes state adjacency, and writes
     `src/data/map_europe_1936.json`.

Dependencies: Python 3.9+ and Pillow (`pip install pillow`).
"""

from __future__ import annotations

import argparse
import colorsys
import csv
import json
import math
import os
import platform
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Set, Tuple

try:
    from PIL import Image
except ImportError as exc:
    print(
        "[ERROR] Pillow is required. Install it via: pip install pillow",
        file=sys.stderr,
    )
    raise SystemExit(2) from exc


# ---------------------------------------------------------------------------
# Constants & Selective Extraction Catalog
# ---------------------------------------------------------------------------

CORE_COUNTRIES: Dict[str, Dict[str, Any]] = {
    "GER": {"name": "德意志国", "ideology": "fascism", "leader_hint": "Adolf_Hitler", "leader_name": "阿道夫·希特勒"},
    "SOV": {"name": "苏联", "ideology": "communism", "leader_hint": "Josef_Stalin", "leader_name": "约瑟夫·斯大林"},
    "ENG": {"name": "联合王国", "ideology": "democratic", "leader_hint": "Stanley_Baldwin", "leader_name": "斯坦利·鲍德温"},
    "FRA": {"name": "法兰西共和国", "ideology": "democratic", "leader_hint": "Edouard_Daladier", "leader_name": "爱德华·达拉第"},
    "ITA": {"name": "意大利王国", "ideology": "fascism", "leader_hint": "Benito_Mussolini", "leader_name": "贝尼托·墨索里尼"},
    "POL": {"name": "波兰共和国", "ideology": "neutrality", "leader_hint": "Ignacy_Moscicki", "leader_name": "伊格纳齐·莫希奇茨基"},
    "USA": {"name": "美利坚合众国", "ideology": "democratic", "leader_hint": "Franklin_Delano_Roosevelt", "leader_name": "富兰克林·罗斯福"},
    "JAP": {"name": "日本帝国", "ideology": "fascism", "leader_hint": "Hirohito", "leader_name": "裕仁"},
    "CHI": {"name": "中华民国", "ideology": "neutrality", "leader_hint": "Chiang_Kai_Shek", "leader_name": "蒋中正"},
    "SPR": {"name": "西班牙共和国", "ideology": "democratic", "leader_hint": "Niceto_Alcala_Zamora", "leader_name": "曼努埃尔·阿萨尼亚"},
    "BEL": {"name": "比利时", "ideology": "democratic", "leader_hint": "Hubert_Pierlot", "leader_name": "于贝尔·皮埃洛"},
    "HOL": {"name": "荷兰", "ideology": "democratic", "leader_hint": "Hendrikus_Colijn", "leader_name": "亨德里库斯·科莱因"},
    "CZE": {"name": "捷克斯洛伐克", "ideology": "democratic", "leader_hint": "Edvard_Benes", "leader_name": "爱德华·贝奈斯"},
    "AUS": {"name": "奥地利", "ideology": "neutrality", "leader_hint": "Kurt_Schuschnigg", "leader_name": "库尔特·舒施尼格"},
    "HUN": {"name": "匈牙利王国", "ideology": "neutrality", "leader_hint": "Miklos_Horthy", "leader_name": "米克洛什·霍尔蒂"},
    "ROM": {"name": "罗马尼亚王国", "ideology": "neutrality", "leader_hint": "Carol_II", "leader_name": "卡罗尔二世"},
    "YUG": {"name": "南斯拉夫", "ideology": "neutrality", "leader_hint": "Prince_Paul", "leader_name": "保罗亲王"},
    "BUL": {"name": "保加利亚", "ideology": "neutrality", "leader_hint": "Boris_III", "leader_name": "鲍里斯三世"},
    "GRE": {"name": "希腊", "ideology": "neutrality", "leader_hint": "Ioannis_Metaxas", "leader_name": "扬尼斯·梅塔克萨斯"},
    "TUR": {"name": "土耳其", "ideology": "neutrality", "leader_hint": "Mustafa_Kemal_Ataturk", "leader_name": "穆斯塔法·凯末尔"},
    "SWI": {"name": "瑞士", "ideology": "democratic", "leader_hint": "Swiss_Federal_Council", "leader_name": "瑞士联邦委员会"},
    "DEN": {"name": "丹麦", "ideology": "democratic", "leader_hint": "Thorvald_Stauning", "leader_name": "索瓦尔德·斯陶宁"},
    "NOR": {"name": "挪威", "ideology": "democratic", "leader_hint": "Johan_Nygaardsvold", "leader_name": "约翰·尼高斯沃尔"},
    "SWE": {"name": "瑞典", "ideology": "democratic", "leader_hint": "Per_Albin_Hansson", "leader_name": "佩尔·阿尔宾·汉松"},
    "FIN": {"name": "芬兰", "ideology": "neutrality", "leader_hint": "Pehr_Evind_Svinhufvud", "leader_name": "佩尔·埃温德·斯温胡武德"},
    "POR": {"name": "葡萄牙", "ideology": "neutrality", "leader_hint": "Antonio_de_Oliveira_Salazar", "leader_name": "安东尼奥·萨拉查"},
    "IRE": {"name": "爱尔兰", "ideology": "democratic", "leader_hint": "Eamon_de_Valera", "leader_name": "埃蒙·德瓦莱拉"},
}

DEFAULT_FALLBACK_COLORS: Dict[str, str] = {
    "GER": "#5a6368",
    "SOV": "#9e3b33",
    "ENG": "#b96a68",
    "FRA": "#3c699c",
    "ITA": "#4f7c4a",
    "POL": "#c77d8f",
    "USA": "#4b79a8",
    "JAP": "#c97b63",
    "CHI": "#d4b45e",
    "SPR": "#c99b3c",
    "BEL": "#c2a85b",
    "HOL": "#d17e3c",
    "CZE": "#4d8a9c",
    "AUS": "#b8b1a4",
    "HUN": "#a36842",
    "ROM": "#b89c46",
    "YUG": "#6c629c",
    "BUL": "#5b7d5e",
    "GRE": "#5c92b8",
    "TUR": "#a85258",
    "SWI": "#b84646",
    "DEN": "#a85c5c",
    "NOR": "#7b6c8d",
    "SWE": "#4a73a3",
    "FIN": "#cfd6df",
    "POR": "#3f6e4a",
    "IRE": "#5e8f54",
}

UI_ICON_CANDIDATES: Dict[str, List[str]] = {
    # Unit counters
    "unit_infantry": [
        "gfx/interface/counters/divisions_small/unit_infantry_icon_small.dds",
        "gfx/interface/counters/divisions_large/unit_infantry_icon.dds",
        "gfx/interface/counters/nato_unit_infantry_icon_small.dds",
    ],
    "unit_armor": [
        "gfx/interface/counters/divisions_small/unit_medium_armor_icon_small.dds",
        "gfx/interface/counters/divisions_small/unit_light_armor_icon_small.dds",
        "gfx/interface/counters/divisions_large/unit_medium_armor_icon.dds",
        "gfx/interface/counters/nato_unit_medium_armor_icon_small.dds",
    ],
    "unit_motorized": [
        "gfx/interface/counters/divisions_small/unit_motorized_icon_small.dds",
        "gfx/interface/counters/divisions_large/unit_motorized_icon.dds",
    ],
    "unit_mountain": [
        "gfx/interface/counters/divisions_small/unit_mountaineers_icon_small.dds",
        "gfx/interface/counters/divisions_large/unit_mountaineers_icon.dds",
    ],
    # Top bar icons
    "topbar_political_power": [
        "gfx/interface/pol_power_icon.dds",
        "gfx/interface/topbar/pol_power_icon.dds",
    ],
    "topbar_manpower": [
        "gfx/interface/manpower_icon.dds",
        "gfx/interface/topbar/manpower_icon.dds",
    ],
    "topbar_civ_factory": [
        "gfx/interface/factory_item.dds",
        "gfx/interface/topbar/toolbar/factory_icon.dds",
        "gfx/interface/buildings/building_industrial_complex.dds",
    ],
    "topbar_mil_factory": [
        "gfx/interface/mil_factory_icon.dds",
        "gfx/interface/production_icon.dds",
        "gfx/interface/buildings/building_arms_factory.dds",
    ],
    "topbar_world_tension": [
        "gfx/interface/world_tension_icon_big.dds",
        "gfx/interface/world_tension_icon.dds",
    ],
    "topbar_stability": [
        "gfx/interface/stability_icon.dds",
    ],
    "topbar_war_support": [
        "gfx/interface/war_support_icon.dds",
    ],
    # Combat status icons
    "combat_winning": [
        "gfx/interface/combat_indicator_green.dds",
        "gfx/interface/mapicons/combat_indicator_green.dds",
    ],
    "combat_contested": [
        "gfx/interface/combat_indicator_yellow.dds",
        "gfx/interface/mapicons/combat_indicator_yellow.dds",
    ],
    "combat_losing": [
        "gfx/interface/combat_indicator_red.dds",
        "gfx/interface/mapicons/combat_indicator_red.dds",
    ],
    # Classic National Focus icons (6+)
    "focus_rhineland": [
        "gfx/interface/goals/goal_generic_military_sphere.dds",
        "gfx/interface/goals/focus_ger_return_of_the_kaiser.dds",
    ],
    "focus_industry": [
        "gfx/interface/goals/goal_generic_construct_civ_factory.dds",
        "gfx/interface/goals/goal_generic_production.dds",
    ],
    "focus_army": [
        "gfx/interface/goals/goal_generic_allies_build_infantry.dds",
        "gfx/interface/goals/goal_generic_army_doctrines.dds",
    ],
    "focus_armor": [
        "gfx/interface/goals/goal_generic_army_tanks.dds",
        "gfx/interface/goals/goal_generic_build_tank.dds",
    ],
    "focus_diplomacy": [
        "gfx/interface/goals/goal_generic_major_alliance.dds",
        "gfx/interface/goals/goal_generic_improve_relations.dds",
    ],
    "focus_war": [
        "gfx/interface/goals/goal_generic_major_war.dds",
        "gfx/interface/goals/goal_generic_occupy_states_ongoing_war.dds",
    ],
    "focus_fortress": [
        "gfx/interface/goals/goal_generic_fortify_city.dds",
        "gfx/interface/goals/goal_generic_construct_military.dds",
    ],
}

LEADER_PORTRAIT_CANDIDATES: Dict[str, List[str]] = {
    "GER": [
        "gfx/leaders/GER/Portrait_Germany_Adolf_Hitler.dds",
        "gfx/leaders/GER/portrait_ger_adolf_hitler.dds",
    ],
    "SOV": [
        "gfx/leaders/SOV/Portrait_Soviet_Joseph_Stalin.dds",
        "gfx/leaders/SOV/portrait_sov_joseph_stalin.dds",
    ],
    "ENG": [
        "gfx/leaders/ENG/Portrait_Britain_Stanley_Baldwin.dds",
        "gfx/leaders/ENG/Portrait_Britain_Winston_Churchill.dds",
    ],
    "FRA": [
        "gfx/leaders/FRA/Portrait_France_Edouard_Daladier.dds",
        "gfx/leaders/FRA/Portrait_France_Albert_Lebrun.dds",
    ],
    "ITA": [
        "gfx/leaders/ITA/Portrait_Italy_Benito_Mussolini.dds",
        "gfx/leaders/ITA/portrait_ita_benito_mussolini.dds",
    ],
    "POL": [
        "gfx/leaders/POL/Portrait_Poland_Ignacy_Moscicki.dds",
        "gfx/leaders/POL/portrait_pol_ignacy_moscicki.dds",
    ],
    "USA": [
        "gfx/leaders/USA/Portrait_USA_Franklin_Roosevelt.dds",
        "gfx/leaders/USA/portrait_usa_franklin_roosevelt.dds",
    ],
    "JAP": [
        "gfx/leaders/JAP/Portrait_Japan_Hirohito.dds",
        "gfx/leaders/JAP/portrait_jap_hirohito.dds",
    ],
    "CHI": [
        "gfx/leaders/CHI/Portrait_China_Chiang_Kai_Shek.dds",
        "gfx/leaders/CHI/portrait_chi_chiang_kai_shek.dds",
    ],
    "SPR": [
        "gfx/leaders/SPR/Portrait_Spain_Manuel_Azana.dds",
        "gfx/leaders/SPR/Portrait_Spain_Niceto_Alcala_Zamora.dds",
    ],
}

# Default HOI4 vanilla 5632x2048 bounding box covering Europe & Western USSR
DEFAULT_EUROPE_BBOX = (2500, 170, 3660, 960)
WORLD_WIDTH = 1200.0
WORLD_HEIGHT = 800.0

VALID_TERRAINS = {
    "plains",
    "forest",
    "hills",
    "mountain",
    "urban",
    "marsh",
    "desert",
    "jungle",
}


# ---------------------------------------------------------------------------
# HOI4 Installation Auto-Discovery (Strictly Read-Only)
# ---------------------------------------------------------------------------

def _is_valid_hoi4_dir(path: Path) -> bool:
    return (
        path.is_dir()
        and (path / "map" / "provinces.bmp").is_file()
        and (path / "map" / "definition.csv").is_file()
        and (path / "history" / "states").is_dir()
    )


def _parse_steam_library_folders(vdf_path: Path) -> List[Path]:
    """Parse Steam's libraryfolders.vdf to discover all library root paths."""
    libraries: List[Path] = []
    if not vdf_path.is_file():
        return libraries
    try:
        text = vdf_path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return libraries

    # New VDF format: "path"  "D:\\SteamLibrary"
    for match in re.finditer(r'"path"\s+"([^"]+)"', text):
        raw = match.group(1).replace("\\\\", "\\")
        libraries.append(Path(raw))

    # Legacy VDF format: "1"  "D:\\SteamLibrary"
    for match in re.finditer(r'"\d+"\s+"([A-Za-z]:[^"]+)"', text):
        raw = match.group(1).replace("\\\\", "\\")
        libraries.append(Path(raw))

    return libraries


def _discover_windows_steam_roots() -> List[Path]:
    roots: List[Path] = []
    if platform.system() == "Windows":
        try:
            import winreg  # type: ignore[import-not-found]

            for hive, subkey, value in [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Valve\Steam", "InstallPath"),
                (winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
            ]:
                try:
                    with winreg.OpenKey(hive, subkey) as key:
                        install_path, _ = winreg.QueryValueEx(key, value)
                        if install_path:
                            roots.append(Path(install_path))
                except OSError:
                    continue
        except ImportError:
            pass

        for drive in "CDEFGH":
            roots.extend(
                [
                    Path(f"{drive}:/Program Files (x86)/Steam"),
                    Path(f"{drive}:/Program Files/Steam"),
                    Path(f"{drive}:/Steam"),
                    Path(f"{drive}:/SteamLibrary"),
                ]
            )
    else:
        home = Path.home()
        roots.extend(
            [
                home / ".local/share/Steam",
                home / ".steam/steam",
                home / "Library/Application Support/Steam",
            ]
        )
        # Also probe WSL mounts if running inside WSL
        for drive in "cdefgh":
            mnt = Path(f"/mnt/{drive}")
            if mnt.is_dir():
                roots.extend(
                    [
                        mnt / "Program Files (x86)/Steam",
                        mnt / "Program Files/Steam",
                        mnt / "Steam",
                        mnt / "SteamLibrary",
                    ]
                )
    return roots


def find_hoi4_install_dir(explicit_dir: Optional[str] = None) -> Optional[Path]:
    """Auto-detect local Hearts of Iron IV installation directory."""
    candidates: List[Path] = []

    if explicit_dir:
        candidates.append(Path(explicit_dir).expanduser())

    env_dir = os.environ.get("HOI4_DIR")
    if env_dir:
        candidates.append(Path(env_dir).expanduser())

    steam_roots = _discover_windows_steam_roots()
    all_libraries: List[Path] = []
    seen_libs: Set[str] = set()

    for root in steam_roots:
        for lib in [root, *_parse_steam_library_folders(root / "steamapps" / "libraryfolders.vdf")]:
            norm = str(lib).lower()
            if norm not in seen_libs:
                seen_libs.add(norm)
                all_libraries.append(lib)

    for lib in all_libraries:
        candidates.append(lib / "steamapps" / "common" / "Hearts of Iron IV")

    # Non-Steam / Xbox / Paradox Launcher common folders
    if platform.system() == "Windows":
        for drive in "CDEFGH":
            candidates.extend(
                [
                    Path(f"{drive}:/XboxGames/Hearts of Iron IV/Content"),
                    Path(f"{drive}:/Games/Hearts of Iron IV"),
                    Path(f"{drive}:/Paradox Interactive/Hearts of Iron IV"),
                ]
            )
    else:
        for drive in "cdefgh":
            mnt = Path(f"/mnt/{drive}")
            if mnt.is_dir():
                candidates.extend(
                    [
                        mnt / "XboxGames/Hearts of Iron IV/Content",
                        mnt / "Games/Hearts of Iron IV",
                    ]
                )

    for cand in candidates:
        if _is_valid_hoi4_dir(cand):
            return cand.resolve()

    return None


# ---------------------------------------------------------------------------
# Clausewitz Minimal Parser
# ---------------------------------------------------------------------------

def _strip_comments(text: str) -> str:
    lines: List[str] = []
    for line in text.splitlines():
        idx = line.find("#")
        if idx != -1:
            line = line[:idx]
        lines.append(line)
    return "\n".join(lines)


def _tokenize_clausewitz(text: str) -> List[str]:
    cleaned = _strip_comments(text)
    pattern = re.compile(r'"[^"]*"|\{|\}|=|[^\s\{\}=]+')
    return pattern.findall(cleaned)


def _parse_block(tokens: Sequence[str], pos: int) -> Tuple[Any, int]:
    """Parse a Clausewitz `{ ... }` block into either a list or multi-value dict."""
    items: List[Tuple[Optional[str], Any]] = []
    n = len(tokens)
    while pos < n:
        tok = tokens[pos]
        if tok == "}":
            pos += 1
            break
        if pos + 1 < n and tokens[pos + 1] == "=":
            key = tok.strip('"')
            pos += 2
            if pos >= n:
                break
            val_tok = tokens[pos]
            if val_tok == "{":
                val, pos = _parse_block(tokens, pos + 1)
            elif val_tok.lower() in ("rgb", "hsv") and pos + 1 < n and tokens[pos + 1] == "{":
                color_mode = val_tok.lower()
                inner, pos = _parse_block(tokens, pos + 2)
                val = {"__color_mode": color_mode, "values": inner}
            else:
                val = val_tok.strip('"')
                pos += 1
            items.append((key, val))
        else:
            if tok == "{":
                val, pos = _parse_block(tokens, pos + 1)
                items.append((None, val))
            else:
                items.append((None, tok.strip('"')))
                pos += 1

    # Pure list block (e.g. provinces = { 123 456 789 })
    if all(k is None for k, _ in items):
        return [v for _, v in items], pos

    result: Dict[str, Any] = {}
    for k, v in items:
        key = k if k is not None else "__list"
        if key in result:
            if not isinstance(result[key], list) or (
                isinstance(result[key], list) and key in ("provinces", "victory_points") and not isinstance(v, list)
            ):
                result[key] = [result[key], v]
            elif isinstance(result[key], list):
                result[key].append(v)
        else:
            result[key] = v
    return result, pos


def parse_clausewitz(text: str) -> Dict[str, Any]:
    tokens = _tokenize_clausewitz(text)
    parsed, _ = _parse_block(tokens, 0)
    return parsed if isinstance(parsed, dict) else {}


def _color_value_to_hex(color_entry: Any) -> Optional[str]:
    if not isinstance(color_entry, dict):
        return None
    mode = color_entry.get("__color_mode", "rgb")
    vals = color_entry.get("values")
    if not isinstance(vals, list) or len(vals) < 3:
        return None
    try:
        nums = [float(vals[0]), float(vals[1]), float(vals[2])]
    except (ValueError, TypeError):
        return None

    if mode == "hsv":
        h, s, v = nums
        if h > 1.0:
            h = (h % 360.0) / 360.0
        r_f, g_f, b_f = colorsys.hsv_to_rgb(max(0.0, min(1.0, h)), max(0.0, min(1.0, s)), max(0.0, min(1.0, v)))
        r, g, b = int(round(r_f * 255)), int(round(g_f * 255)), int(round(b_f * 255))
    else:
        # Handle both 0..255 and 0..1 RGB values
        if max(nums) <= 1.0:
            r, g, b = (int(round(c * 255)) for c in nums)
        else:
            r, g, b = (int(round(c)) for c in nums)

    r = max(0, min(255, r))
    g = max(0, min(255, g))
    b = max(0, min(255, b))
    return f"#{r:02x}{g:02x}{b:02x}"


def parse_country_colors(hoi4_dir: Path) -> Dict[str, str]:
    colors = dict(DEFAULT_FALLBACK_COLORS)
    colors_path = hoi4_dir / "common" / "countries" / "colors.txt"
    if not colors_path.is_file():
        return colors

    parsed = parse_clausewitz(colors_path.read_text(encoding="utf-8", errors="ignore"))
    for tag, block in parsed.items():
        if not isinstance(block, dict) or len(tag) != 3:
            continue
        hex_col = _color_value_to_hex(block.get("color")) or _color_value_to_hex(block.get("color_ui"))
        if hex_col:
            colors[tag.upper()] = hex_col
    return colors


# ---------------------------------------------------------------------------
# Image Transcoding (.dds / .tga -> .webp / .png)
# ---------------------------------------------------------------------------

def _resolve_case_insensitive(base_dir: Path, rel_path: str) -> Optional[Path]:
    """Find a relative file path inside base_dir case-insensitively (Linux/macOS safe)."""
    direct = base_dir / rel_path
    if direct.is_file():
        return direct
    current = base_dir
    for part in Path(rel_path).parts:
        if not current.is_dir():
            return None
        target_lower = part.lower()
        matched = None
        try:
            for child in current.iterdir():
                if child.name.lower() == target_lower:
                    matched = child
                    break
        except OSError:
            return None
        if matched is None:
            return None
        current = matched
    return current if current.is_file() else None


def transcode_image(
    src_path: Path,
    dest_path: Path,
    img_format: str = "webp",
    max_size: Optional[Tuple[int, int]] = None,
) -> Tuple[int, int]:
    """Convert .dds/.tga/.png into compressed .webp or .png. Strictly reads src_path."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as img:
        rgba = img.convert("RGBA")
        if max_size is not None:
            rgba.thumbnail(max_size, Image.Resampling.LANCZOS)
        width, height = rgba.size
        if img_format == "webp":
            rgba.save(dest_path, format="WEBP", quality=86, method=4)
        else:
            rgba.save(dest_path, format="PNG", optimize=True)
    return width, height


def extract_visual_assets(
    hoi4_dir: Path,
    public_assets_dir: Path,
    img_format: str = "webp",
    countries_filter: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    """Selectively extract & transcode flags, UI icons, focus icons, and leaders."""
    ext = "webp" if img_format == "webp" else "png"
    target_tags = list(countries_filter) if countries_filter else list(CORE_COUNTRIES.keys())

    manifest: Dict[str, Any] = {
        "schemaVersion": 1,
        "source": "hoi4_local",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "imageFormat": ext,
        "baseUrl": "/assets/hoi4",
        "flags": {},
        "icons": {},
        "leaders": {},
        "missing": [],
        "stats": {"extracted": 0, "missing": 0},
    }

    def record_missing(category: str, key: str, tried: Sequence[str], reason: str = "not_found") -> None:
        manifest["missing"].append(
            {"category": category, "key": key, "tried": list(tried), "reason": reason}
        )
        manifest["stats"]["missing"] += 1

    # 1. Flags
    for tag in target_tags:
        meta = CORE_COUNTRIES.get(tag, {"ideology": "neutrality"})
        ideology = meta.get("ideology", "neutrality")
        candidates = [
            f"gfx/flags/medium/{tag}_{ideology}.tga",
            f"gfx/flags/medium/{tag}.tga",
            f"gfx/flags/medium/{tag}_neutrality.tga",
            f"gfx/flags/{tag}_{ideology}.tga",
            f"gfx/flags/{tag}.tga",
        ]
        found: Optional[Path] = None
        for rel in candidates:
            found = _resolve_case_insensitive(hoi4_dir, rel)
            if found:
                break
        if found:
            out_rel = f"flags/{tag}.{ext}"
            try:
                w, h = transcode_image(found, public_assets_dir / out_rel, img_format, max_size=(96, 64))
                manifest["flags"][tag] = {
                    "url": f"/assets/hoi4/{out_rel}",
                    "width": w,
                    "height": h,
                    "available": True,
                }
                manifest["stats"]["extracted"] += 1
            except Exception as err:
                manifest["flags"][tag] = {"url": None, "available": False}
                record_missing("flag", tag, candidates, f"decode_error: {err}")
        else:
            manifest["flags"][tag] = {"url": None, "available": False}
            record_missing("flag", tag, candidates)

    # 2. UI, unit counter & focus icons
    for icon_key, candidates in UI_ICON_CANDIDATES.items():
        found = None
        for rel in candidates:
            found = _resolve_case_insensitive(hoi4_dir, rel)
            if found:
                break
        if found:
            out_rel = f"icons/{icon_key}.{ext}"
            try:
                w, h = transcode_image(found, public_assets_dir / out_rel, img_format, max_size=(96, 96))
                manifest["icons"][icon_key] = {
                    "url": f"/assets/hoi4/{out_rel}",
                    "width": w,
                    "height": h,
                    "available": True,
                }
                manifest["stats"]["extracted"] += 1
            except Exception as err:
                manifest["icons"][icon_key] = {"url": None, "available": False}
                record_missing("icon", icon_key, candidates, f"decode_error: {err}")
        else:
            manifest["icons"][icon_key] = {"url": None, "available": False}
            record_missing("icon", icon_key, candidates)

    # 3. 1936 Leaders
    for tag, candidates in LEADER_PORTRAIT_CANDIDATES.items():
        found = None
        for rel in candidates:
            found = _resolve_case_insensitive(hoi4_dir, rel)
            if found:
                break
        # Fallback: pick first portrait DDS/TGA in gfx/leaders/<TAG>/ if named differently
        if found is None:
            leader_dir = hoi4_dir / "gfx" / "leaders" / tag
            if leader_dir.is_dir():
                for child in sorted(leader_dir.iterdir()):
                    if child.suffix.lower() in (".dds", ".tga") and "portrait" in child.name.lower():
                        found = child
                        break

        if found:
            out_rel = f"leaders/{tag}.{ext}"
            try:
                w, h = transcode_image(found, public_assets_dir / out_rel, img_format, max_size=(156, 210))
                manifest["leaders"][tag] = {
                    "url": f"/assets/hoi4/{out_rel}",
                    "width": w,
                    "height": h,
                    "available": True,
                }
                manifest["stats"]["extracted"] += 1
            except Exception as err:
                manifest["leaders"][tag] = {"url": None, "available": False}
                record_missing("leader", tag, candidates, f"decode_error: {err}")
        else:
            manifest["leaders"][tag] = {"url": None, "available": False}
            record_missing("leader", tag, candidates)

    return manifest


# ---------------------------------------------------------------------------
# Map & 1936 State Data Extraction + Polygon Merging + Douglas-Peucker
# ---------------------------------------------------------------------------

@dataclass
class ProvinceDef:
    prov_id: int
    rgb: Tuple[int, int, int]
    kind: str
    coastal: bool
    terrain: str
    continent: int


@dataclass
class StateHistory:
    state_id: int
    name: str
    owner: str
    manpower: int = 500_000
    infrastructure: int = 4
    civ_factories: int = 2
    mil_factories: int = 1
    victory_points: int = 1
    provinces: List[int] = field(default_factory=list)
    cores: List[str] = field(default_factory=list)


def parse_definition_csv(hoi4_dir: Path) -> Tuple[Dict[Tuple[int, int, int], ProvinceDef], Dict[int, ProvinceDef]]:
    rgb_map: Dict[Tuple[int, int, int], ProvinceDef] = {}
    id_map: Dict[int, ProvinceDef] = {}
    def_path = hoi4_dir / "map" / "definition.csv"
    with def_path.open("r", encoding="utf-8", errors="ignore", newline="") as fh:
        reader = csv.reader(fh, delimiter=";")
        for row in reader:
            if len(row) < 7:
                continue
            try:
                prov_id = int(row[0])
                r, g, b = int(row[1]), int(row[2]), int(row[3])
            except ValueError:
                continue
            kind = row[4].strip().lower()
            coastal = row[5].strip().lower() == "true"
            terrain = row[6].strip().lower()
            continent = int(row[7]) if len(row) > 7 and row[7].strip().isdigit() else 0
            pdef = ProvinceDef(
                prov_id=prov_id,
                rgb=(r, g, b),
                kind=kind,
                coastal=coastal,
                terrain=terrain if terrain in VALID_TERRAINS else "plains",
                continent=continent,
            )
            rgb_map[(r, g, b)] = pdef
            id_map[prov_id] = pdef
    return rgb_map, id_map


def _as_int(val: Any, default: int = 0) -> int:
    try:
        return int(float(str(val)))
    except (ValueError, TypeError):
        return default


def parse_states(hoi4_dir: Path) -> Dict[int, StateHistory]:
    states: Dict[int, StateHistory] = {}
    states_dir = hoi4_dir / "history" / "states"
    for path in sorted(states_dir.glob("*.txt")):
        parsed = parse_clausewitz(path.read_text(encoding="utf-8", errors="ignore"))
        state_block = parsed.get("state")
        if not isinstance(state_block, dict):
            continue
        state_id = _as_int(state_block.get("id"), -1)
        if state_id <= 0:
            continue

        raw_name = str(state_block.get("name", f"State {state_id}"))
        # Extract readable fallback name from filename e.g. "64-Brandenburg.txt"
        file_label = re.sub(r"^\d+\s*[-_]\s*", "", path.stem).replace("_", " ").strip()
        display_name = file_label if raw_name.startswith("STATE_") and file_label else raw_name

        history = state_block.get("history", {})
        if not isinstance(history, dict):
            history = {}

        owner = str(history.get("owner", "NEU")).upper()
        manpower = _as_int(state_block.get("manpower"), 500_000)

        buildings = history.get("buildings", {})
        if not isinstance(buildings, dict):
            buildings = {}
        infra = max(1, min(10, _as_int(buildings.get("infrastructure"), 4)))
        civ = max(0, _as_int(buildings.get("industrial_complex"), 0))
        mil = max(0, _as_int(buildings.get("arms_factory"), 0))

        # Victory points can be a list [prov, vp] or list of lists
        vp_total = 0
        raw_vps = history.get("victory_points")
        if isinstance(raw_vps, list):
            if raw_vps and isinstance(raw_vps[0], list):
                for pair in raw_vps:
                    if isinstance(pair, list) and len(pair) >= 2:
                        vp_total += _as_int(pair[1], 0)
            elif len(raw_vps) >= 2:
                vp_total += _as_int(raw_vps[1], 0)

        raw_provs = state_block.get("provinces", [])
        if not isinstance(raw_provs, list):
            raw_provs = [raw_provs]
        provinces = [_as_int(p, -1) for p in raw_provs if _as_int(p, -1) > 0]

        raw_cores = history.get("add_core_of", [])
        if isinstance(raw_cores, str):
            cores = [raw_cores.upper()]
        elif isinstance(raw_cores, list):
            cores = [str(c).upper() for c in raw_cores]
        else:
            cores = [owner]

        states[state_id] = StateHistory(
            state_id=state_id,
            name=display_name,
            owner=owner,
            manpower=manpower,
            infrastructure=infra,
            civ_factories=civ,
            mil_factories=mil,
            victory_points=max(1, vp_total),
            provinces=provinces,
            cores=cores or [owner],
        )
    return states


def parse_starting_divisions(hoi4_dir: Path, prov_to_state: Dict[int, int]) -> Dict[int, List[str]]:
    """Parse 1936 OOB files to map state_id -> list of template archetypes."""
    units_dir = hoi4_dir / "history" / "units"
    by_state: Dict[int, List[str]] = defaultdict(list)
    if not units_dir.is_dir():
        return by_state

    for oob_path in sorted(units_dir.glob("*_1936.txt")):
        text = oob_path.read_text(encoding="utf-8", errors="ignore")
        # Lightweight regex for division blocks to avoid slow deep parsing on huge OOBs
        for div_match in re.finditer(r"division\s*=\s*\{([^{}]*)\}", text, flags=re.DOTALL):
            body = div_match.group(1)
            loc_m = re.search(r"location\s*=\s*(\d+)", body)
            if not loc_m:
                continue
            prov_id = int(loc_m.group(1))
            state_id = prov_to_state.get(prov_id)
            if state_id is None:
                continue
            tmpl_m = re.search(r'division_template\s*=\s*"([^"]+)"', body)
            tmpl_raw = tmpl_m.group(1).lower() if tmpl_m else ""
            if any(k in tmpl_raw for k in ("panzer", "tank", "armor", "armour", "blind", "corazz")):
                archetype = "armor"
            elif any(k in tmpl_raw for k in ("motor", "mechan", "caval", "celere", "mobile")):
                archetype = "motorized"
            elif any(k in tmpl_raw for k in ("mount", "gebirg", "alpin", "chasseur")):
                archetype = "mountain"
            else:
                archetype = "infantry"
            by_state[state_id].append(archetype)
    return by_state


def _perp_distance(pt: Tuple[float, float], a: Tuple[float, float], b: Tuple[float, float]) -> float:
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    if dx == 0.0 and dy == 0.0:
        return math.hypot(pt[0] - a[0], pt[1] - a[1])
    return abs(dy * pt[0] - dx * pt[1] + b[0] * a[1] - b[1] * a[0]) / math.hypot(dx, dy)


def douglas_peucker(points: List[Tuple[float, float]], epsilon: float) -> List[Tuple[float, float]]:
    """Iterative Douglas-Peucker polyline simplification."""
    if len(points) <= 3 or epsilon <= 0:
        return points
    keep = [False] * len(points)
    keep[0] = True
    keep[-1] = True
    stack: List[Tuple[int, int]] = [(0, len(points) - 1)]

    while stack:
        start, end = stack.pop()
        max_dist = -1.0
        index = start
        a = points[start]
        b = points[end]
        for i in range(start + 1, end):
            d = _perp_distance(points[i], a, b)
            if d > max_dist:
                max_dist = d
                index = i
        if max_dist > epsilon:
            keep[index] = True
            stack.append((start, index))
            stack.append((index, end))

    return [p for p, k in zip(points, keep) if k]


def simplify_ring(ring: List[Tuple[float, float]], epsilon: float) -> List[Tuple[float, float]]:
    if len(ring) < 4:
        return ring
    # Drop duplicate closing point, simplify two halves to preserve closed loop topology
    pts = ring[:-1] if ring[0] == ring[-1] else ring
    if len(pts) <= 4:
        return pts
    mid = len(pts) // 2
    first = douglas_peucker(pts[: mid + 1], epsilon)
    second = douglas_peucker(pts[mid:] + [pts[0]], epsilon)
    merged = first[:-1] + second[:-1]
    if len(merged) < 3:
        return pts[: max(3, min(len(pts), 6))]
    return merged


def _polygon_signed_area(ring: Sequence[Tuple[float, float]]) -> float:
    area = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def _trace_state_rings(pixels: Set[Tuple[int, int]]) -> List[List[Tuple[float, float]]]:
    """
    Extract exact closed outer boundary polygons from a 2D pixel grid set
    using directed half-edge chaining.
    """
    if not pixels:
        return []

    outgoing: Dict[Tuple[int, int], List[Tuple[int, int]]] = defaultdict(list)

    for x, y in pixels:
        # Top edge (interior below -> left-to-right)
        if (x, y - 1) not in pixels:
            outgoing[(x, y)].append((x + 1, y))
        # Right edge (interior left -> top-to-bottom)
        if (x + 1, y) not in pixels:
            outgoing[(x + 1, y)].append((x + 1, y + 1))
        # Bottom edge (interior above -> right-to-left)
        if (x, y + 1) not in pixels:
            outgoing[(x + 1, y + 1)].append((x, y + 1))
        # Left edge (interior right -> bottom-to-top)
        if (x - 1, y) not in pixels:
            outgoing[(x, y + 1)].append((x, y))

    rings: List[List[Tuple[float, float]]] = []
    while outgoing:
        start = next(iter(outgoing))
        ring_int: List[Tuple[int, int]] = [start]
        curr = start
        prev_dir: Optional[Tuple[int, int]] = None

        while True:
            nxt_list = outgoing.get(curr)
            if not nxt_list:
                break
            if len(nxt_list) == 1 or prev_dir is None:
                nxt = nxt_list.pop(0)
            else:
                # Prefer right-most turn to avoid self-crossing figure-8 vertices
                dx_p, dy_p = prev_dir
                best_idx = 0
                best_score = -999
                for idx, cand in enumerate(nxt_list):
                    dx, dy = cand[0] - curr[0], cand[1] - curr[1]
                    cross = dx_p * dy - dy_p * dx
                    dot = dx_p * dx + dy_p * dy
                    score = (2 if cross > 0 else (1 if dot > 0 else 0))
                    if score > best_score:
                        best_score = score
                        best_idx = idx
                nxt = nxt_list.pop(best_idx)

            if not nxt_list:
                del outgoing[curr]

            prev_dir = (nxt[0] - curr[0], nxt[1] - curr[1])
            curr = nxt
            ring_int.append(curr)
            if curr == start:
                break

        if len(ring_int) >= 4:
            # Remove collinear intermediate vertices before simplification
            compact: List[Tuple[float, float]] = []
            pts = ring_int[:-1]
            m = len(pts)
            for i in range(m):
                p0 = pts[(i - 1) % m]
                p1 = pts[i]
                p2 = pts[(i + 1) % m]
                if (p1[0] - p0[0]) * (p2[1] - p1[1]) != (p1[1] - p0[1]) * (p2[0] - p1[0]):
                    compact.append((float(p1[0]), float(p1[1])))
            if len(compact) >= 3:
                # Keep positive-area outer rings (ignore interior holes for clean mobile polygons)
                if _polygon_signed_area(compact) > 0:
                    rings.append(compact)

    rings.sort(key=lambda r: abs(_polygon_signed_area(r)), reverse=True)
    return rings


def extract_europe_map(
    hoi4_dir: Path,
    bbox: Optional[Tuple[int, int, int, int]] = None,
    stride: Optional[int] = None,
    epsilon: float = 1.6,
    min_state_pixels: int = 8,
) -> Dict[str, Any]:
    """
    Parse real HOI4 provinces.bmp + definition.csv + states + colors.txt,
    merge provinces into State-level simplified polygons, and produce the
    mobile game map JSON structure.
    """
    rgb_map, prov_id_map = parse_definition_csv(hoi4_dir)
    state_histories = parse_states(hoi4_dir)
    country_colors = parse_country_colors(hoi4_dir)

    prov_to_state: Dict[int, int] = {}
    for sid, st in state_histories.items():
        for pid in st.provinces:
            prov_to_state[pid] = sid

    starting_oob = parse_starting_divisions(hoi4_dir, prov_to_state)

    bmp_path = hoi4_dir / "map" / "provinces.bmp"
    with Image.open(bmp_path) as bmp:
        rgb_img = bmp.convert("RGB")
        full_w, full_h = rgb_img.size

        # Auto-select Europe bbox for vanilla 5632x2048 map, or full image for smaller/synthetic maps
        if bbox is None:
            if full_w >= 4000 and full_h >= 1500:
                x0, y0, x1, y1 = DEFAULT_EUROPE_BBOX
            else:
                x0, y0, x1, y1 = (0, 0, full_w, full_h)
        else:
            x0, y0, x1, y1 = bbox

        x0 = max(0, min(full_w - 1, x0))
        y0 = max(0, min(full_h - 1, y0))
        x1 = max(x0 + 1, min(full_w, x1))
        y1 = max(y0 + 1, min(full_h, y1))

        if stride is None:
            stride = 2 if (x1 - x0) >= 600 else 1

        cropped = rgb_img.crop((x0, y0, x1, y1))
        cw, ch = cropped.size
        grid_w = max(1, cw // stride)
        grid_h = max(1, ch // stride)
        if stride > 1:
            cropped = cropped.resize((grid_w, grid_h), Image.Resampling.NEAREST)

        raw_bytes = cropped.tobytes()

    # Build 2D state grid and collect state pixel sets
    state_grid: List[int] = [0] * (grid_w * grid_h)
    state_pixels: Dict[int, Set[Tuple[int, int]]] = defaultdict(set)
    state_terrains: Dict[int, Counter[str]] = defaultdict(Counter)

    for gy in range(grid_h):
        row_offset = gy * grid_w
        byte_row = row_offset * 3
        for gx in range(grid_w):
            bi = byte_row + gx * 3
            rgb = (raw_bytes[bi], raw_bytes[bi + 1], raw_bytes[bi + 2])
            pdef = rgb_map.get(rgb)
            if pdef is None or pdef.kind != "land":
                continue
            sid = prov_to_state.get(pdef.prov_id)
            if sid is None:
                continue
            state_grid[row_offset + gx] = sid
            state_pixels[sid].add((gx, gy))
            state_terrains[sid][pdef.terrain] += 1

    # Filter tiny clipped edge states
    active_states = {sid for sid, pxs in state_pixels.items() if len(pxs) >= min_state_pixels}

    # Compute symmetric state adjacency via shared pixel borders
    border_counts: Dict[Tuple[int, int], int] = defaultdict(int)
    for gy in range(grid_h):
        row_offset = gy * grid_w
        for gx in range(grid_w):
            a = state_grid[row_offset + gx]
            if a not in active_states:
                continue
            if gx + 1 < grid_w:
                b = state_grid[row_offset + gx + 1]
                if b != a and b in active_states:
                    edge = (a, b) if a < b else (b, a)
                    border_counts[edge] += 1
            if gy + 1 < grid_h:
                b = state_grid[row_offset + grid_w + gx]
                if b != a and b in active_states:
                    edge = (a, b) if a < b else (b, a)
                    border_counts[edge] += 1

    adjacency: Dict[int, Set[int]] = defaultdict(set)
    min_shared = 2 if grid_w >= 120 else 1
    for (a, b), count in border_counts.items():
        if count >= min_shared:
            adjacency[a].add(b)
            adjacency[b].add(a)

    # Coordinate normalization to fit WORLD_WIDTH x WORLD_HEIGHT preserving aspect ratio
    pad = 24.0
    scale = min((WORLD_WIDTH - pad * 2) / grid_w, (WORLD_HEIGHT - pad * 2) / grid_h)
    offset_x = (WORLD_WIDTH - grid_w * scale) * 0.5
    offset_y = (WORLD_HEIGHT - grid_h * scale) * 0.5

    def to_world(pt: Tuple[float, float]) -> List[float]:
        return [
            round(offset_x + pt[0] * scale, 1),
            round(offset_y + pt[1] * scale, 1),
        ]

    # Assemble states and countries JSON
    states_out: List[Dict[str, Any]] = []
    present_countries: Set[str] = set()

    for sid in sorted(active_states):
        st = state_histories[sid]
        pxs = state_pixels[sid]
        rings = _trace_state_rings(pxs)
        if not rings:
            continue

        simplified_polys: List[List[List[float]]] = []
        primary_area = abs(_polygon_signed_area(rings[0]))
        for ring in rings:
            area = abs(_polygon_signed_area(ring))
            if area < max(4.0, primary_area * 0.08):
                continue
            world_ring = [(offset_x + p[0] * scale, offset_y + p[1] * scale) for p in ring]
            simp = simplify_ring(world_ring, epsilon)
            if len(simp) >= 3:
                simplified_polys.append([[round(p[0], 1), round(p[1], 1)] for p in simp])

        if not simplified_polys:
            continue

        # Visual center: mean of pixels inside the state (snap to nearest interior pixel)
        avg_x = sum(p[0] for p in pxs) / len(pxs)
        avg_y = sum(p[1] for p in pxs) / len(pxs)
        best_px = min(pxs, key=lambda p: (p[0] - avg_x) ** 2 + (p[1] - avg_y) ** 2)
        center = to_world((best_px[0] + 0.5, best_px[1] + 0.5))

        terrain = state_terrains[sid].most_common(1)[0][0] if state_terrains[sid] else "plains"
        present_countries.add(st.owner)

        # Starting divisions from OOB or sensible factory/VP heuristic if OOB skipped
        oob_units = starting_oob.get(sid, [])
        if len(oob_units) > 6:
            # Aggregate large OOB stacks for mobile readability
            step = max(1, len(oob_units) // 4)
            oob_units = oob_units[::step][:4]

        states_out.append(
            {
                "id": f"state_{sid}",
                "hoi4StateId": sid,
                "name": st.name,
                "owner": st.owner,
                "controller": st.owner,
                "cores": st.cores,
                "terrain": terrain,
                "infrastructure": st.infrastructure,
                "civFactories": st.civ_factories,
                "milFactories": st.mil_factories,
                "manpower": st.manpower,
                "victoryPoints": st.victory_points,
                "isCoastal": any(prov_id_map[p].coastal for p in st.provinces if p in prov_id_map),
                "center": center,
                "polygons": simplified_polys,
                "neighbors": [f"state_{n}" for n in sorted(adjacency.get(sid, set()))],
                "initialDivisions": oob_units,
            }
        )

    # Build country metadata
    countries_out: Dict[str, Dict[str, Any]] = {}
    for tag in sorted(present_countries):
        meta = CORE_COUNTRIES.get(tag, {})
        owned_states = [s for s in states_out if s["owner"] == tag]
        capital_state = max(owned_states, key=lambda s: (s["victoryPoints"], s["civFactories"] + s["milFactories"]))
        total_manpower = sum(s["manpower"] for s in owned_states)
        countries_out[tag] = {
            "tag": tag,
            "name": meta.get("name", tag),
            "color": country_colors.get(tag, "#7c858c"),
            "ideology": meta.get("ideology", "neutrality"),
            "leaderName": meta.get("leader_name", f"{tag} 国家元首"),
            "capitalStateId": capital_state["id"],
            "startingPoliticalPower": 75 if tag in ("GER", "SOV", "ENG", "FRA", "ITA") else 50,
            "startingManpower": max(120_000, int(total_manpower * 0.025)),
            "stability": 0.65,
            "warSupport": 0.55 if meta.get("ideology") == "fascism" else 0.35,
            "playable": tag in ("GER", "SOV", "ENG", "FRA", "ITA", "POL", "SPR"),
        }

    return {
        "schemaVersion": 1,
        "source": "hoi4_local",
        "scenario": "1936_europe",
        "startDate": "1936-01-01T00:00:00Z",
        "worldWidth": WORLD_WIDTH,
        "worldHeight": WORLD_HEIGHT,
        "countries": countries_out,
        "states": states_out,
    }


# ---------------------------------------------------------------------------
# CLI Entry Point
# ---------------------------------------------------------------------------

def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Read-only HOI4 local asset transcoder and 1936 Europe state-map extractor."
    )
    parser.add_argument(
        "--hoi4-dir",
        type=str,
        default=None,
        help="Path to local Hearts of Iron IV install directory (auto-detected if omitted).",
    )
    parser.add_argument(
        "--project-root",
        type=str,
        default=str(Path(__file__).resolve().parent.parent),
        help="Project root directory where public/assets/hoi4 and src/data reside.",
    )
    parser.add_argument(
        "--format",
        choices=("webp", "png"),
        default="webp",
        help="Output image format for transcoded DDS/TGA files (default: webp).",
    )
    parser.add_argument(
        "--bbox",
        type=str,
        default=None,
        help="Optional pixel bounding box x0,y0,x1,y1 inside provinces.bmp (defaults to 1936 Europe).",
    )
    parser.add_argument(
        "--stride",
        type=int,
        default=None,
        help="Optional pixel sampling stride (default: 2 for vanilla map, 1 for small maps).",
    )
    parser.add_argument(
        "--epsilon",
        type=float,
        default=1.6,
        help="Douglas-Peucker simplification tolerance in world units (default: 1.6).",
    )
    parser.add_argument(
        "--skip-map",
        action="store_true",
        help="Only transcode visual assets and skip map polygon extraction.",
    )
    args = parser.parse_args(argv)

    hoi4_dir = find_hoi4_install_dir(args.hoi4_dir)
    if hoi4_dir is None:
        print(
            "[WARN] Could not auto-detect a local Hearts of Iron IV installation.\n"
            "       Pass --hoi4-dir \"<path to Hearts of Iron IV>\" or set HOI4_DIR.\n"
            "       Existing procedural fallback data in src/data/ remains intact.",
            file=sys.stderr,
        )
        return 1

    project_root = Path(args.project_root).resolve()
    public_assets_dir = (project_root / "public" / "assets" / "hoi4").resolve()
    data_dir = (project_root / "src" / "data").resolve()

    # Safety guard: ensure output paths are NEVER inside the HOI4 installation directory
    for out_path in (public_assets_dir, data_dir):
        try:
            out_path.relative_to(hoi4_dir)
            print(
                f"[ERROR] Refusing to write inside HOI4 directory: {out_path}",
                file=sys.stderr,
            )
            return 3
        except ValueError:
            pass

    print(f"[INFO] Found HOI4 installation (read-only): {hoi4_dir}")

    data_dir.mkdir(parents=True, exist_ok=True)
    public_assets_dir.mkdir(parents=True, exist_ok=True)

    # Step 1: Extract & transcode selected visual assets
    manifest = extract_visual_assets(
        hoi4_dir=hoi4_dir,
        public_assets_dir=public_assets_dir,
        img_format=args.format,
    )
    manifest_path = data_dir / "asset_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"[INFO] Assets extracted: {manifest['stats']['extracted']} ok, "
        f"{manifest['stats']['missing']} missing (frontend will use Canvas fallback)."
    )
    if manifest["missing"]:
        for entry in manifest["missing"][:10]:
            print(f"       [SKIP] {entry['category']}:{entry['key']} ({entry['reason']})")
        if len(manifest["missing"]) > 10:
            print(f"       ... and {len(manifest['missing']) - 10} more recorded in asset_manifest.json")

    # Step 2: Extract 1936 Europe State-level simplified map
    if not args.skip_map:
        parsed_bbox = None
        if args.bbox:
            parts = [int(p.strip()) for p in args.bbox.split(",")]
            if len(parts) != 4:
                print("[ERROR] --bbox must be x0,y0,x1,y1", file=sys.stderr)
                return 2
            parsed_bbox = (parts[0], parts[1], parts[2], parts[3])

        map_data = extract_europe_map(
            hoi4_dir=hoi4_dir,
            bbox=parsed_bbox,
            stride=args.stride,
            epsilon=args.epsilon,
        )
        map_path = data_dir / "map_europe_1936.json"
        map_path.write_text(json.dumps(map_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(
            f"[INFO] Extracted {len(map_data['states'])} states across "
            f"{len(map_data['countries'])} countries -> {map_path}"
        )

    print("[DONE] HOI4 extraction complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
