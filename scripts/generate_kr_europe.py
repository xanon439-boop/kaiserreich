#!/usr/bin/env python3
"""
Generate the authentic 1936 Kaiserreich (凯撒世界) European Theater map
(`src/data/map_europe_1936.json`) and procedural fallback
`src/data/asset_manifest.json`.

Geopolitical 1936 Kaiserreich Europe:
  - Reichspakt (帝国公约): German Empire (with Alsace-Lorraine & West Prussia),
    Flanders-Wallonia, Kingdom of Poland, White Ruthenia, Ukrainian State,
    United Baltic Duchy
  - Third Internationale (第三国际): Commune of France, Union of Britain,
    Socialist Republic of Italy
  - Moscow Accord (莫斯科协定): Russian State (Boris Savinkov)
  - Donau-Adriabund (多瑙河邦联): Austro-Hungarian Empire (Karl I)
  - Entente (协约国): Kingdom of Portugal, Two Sicilies / Sardinia
  - Regional Powers: Ottoman Empire, Kingdom of Spain, Kingdom of Romania,
    Kingdom of Serbia, Tsardom of Bulgaria, Kingdom of Greece, Nordic states
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

from PIL import Image, ImageDraw

from extract_hoi4 import (
    UI_ICON_CANDIDATES,
    WORLD_HEIGHT,
    WORLD_WIDTH,
    build_smoothed_watertight_geometry,
)

LON_MIN, LON_MAX = -11.0, 44.0
LAT_MIN, LAT_MAX = 35.2, 62.8

GRID_W = 720
GRID_H = 480


def geo_to_grid(lon: float, lat: float) -> Tuple[float, float]:
    x = (lon - LON_MIN) / (LON_MAX - LON_MIN) * (GRID_W - 1)
    y = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * (GRID_H - 1)
    return x, y


CLEAN_LANDMASSES_GEO: List[List[Tuple[float, float]]] = [
    # 1. Continental Europe + Western Russia
    [
        (-9.4, 38.8), (-9.0, 37.0), (-5.6, 36.0), (-1.8, 36.8), (0.3, 39.2),
        (3.2, 42.4), (5.4, 43.3), (7.5, 43.8), (8.9, 44.4),
        (10.3, 43.7), (12.2, 41.8), (14.2, 40.8), (15.8, 38.0), (16.8, 39.0),
        (18.4, 40.1), (16.0, 41.9), (13.6, 43.8), (12.4, 45.4), (13.8, 45.6),
        (15.5, 44.1), (18.2, 42.5), (19.5, 40.3), (21.2, 38.2), (22.8, 36.5),
        (24.0, 37.9), (23.0, 40.5), (26.2, 40.9), (28.9, 41.2),
        (27.9, 42.8), (28.8, 44.4), (30.6, 46.4), (33.6, 46.1), (33.5, 44.5),
        (36.5, 45.3), (38.8, 47.1), (39.2, 44.7), (41.5, 42.0), (43.8, 42.0),
        (43.8, 62.7), (30.4, 62.7), (29.8, 60.0), (28.0, 59.5),
        (24.6, 59.4), (23.5, 58.6), (24.0, 57.0), (21.0, 56.5), (20.5, 54.8),
        (18.6, 54.4), (15.5, 54.2), (12.0, 54.1), (10.0, 54.4), (10.6, 56.2),
        (10.5, 57.7), (8.2, 56.5), (8.6, 54.0),
        (6.8, 53.4), (4.6, 52.8), (3.3, 51.3), (1.6, 50.9), (-1.8, 49.6),
        (-4.7, 48.4), (-2.2, 47.0), (-1.4, 43.4), (-5.5, 43.6), (-9.2, 43.0),
        (-8.8, 41.2),
    ],
    # 2. Anatolia (Ottoman Empire)
    [
        (26.2, 39.8), (27.1, 37.0), (29.8, 36.2), (35.5, 36.5), (43.8, 37.0),
        (43.8, 41.3), (36.5, 41.7), (31.0, 41.2), (29.1, 41.0),
    ],
    # 3. Great Britain (Union of Britain)
    [
        (-5.5, 50.1), (-1.5, 50.7), (1.4, 51.2), (1.7, 52.7), (0.2, 53.5),
        (-1.4, 55.1), (-2.0, 57.6), (-3.2, 58.6), (-5.5, 58.3), (-5.6, 55.5),
        (-3.2, 53.4), (-5.2, 51.8), (-4.0, 51.2),
    ],
    # 4. Ireland
    [
        (-10.1, 51.6), (-6.3, 52.2), (-6.0, 53.6), (-5.5, 54.8), (-7.8, 55.3),
        (-10.0, 54.0), (-9.8, 52.5),
    ],
    # 5. Scandinavia + Finland
    [
        (5.2, 59.0), (8.0, 58.0), (10.8, 59.5), (12.6, 56.2), (13.2, 55.4),
        (16.0, 56.2), (18.8, 59.4), (17.6, 61.2), (18.5, 62.7), (21.5, 62.7),
        (21.4, 60.4), (24.9, 60.1), (28.5, 60.5), (30.5, 62.7), (4.8, 62.7),
        (5.0, 60.6),
    ],
    # 6. Sicily
    [(12.5, 37.8), (15.5, 38.2), (15.2, 36.7), (13.5, 37.2)],
    # 7. Sardinia
    [(8.3, 41.0), (9.8, 41.1), (9.6, 39.0), (8.4, 39.1)],
    # 8. Corsica
    [(8.6, 42.7), (9.5, 42.9), (9.3, 41.4), (8.7, 41.6)],
]

KR_COUNTRIES_META: Dict[str, Dict[str, Any]] = {
    "GER": {
        "name": "德意志帝国",
        "color": "#556066",
        "ideology": "paternal_autocrat",
        "leaderName": "威廉二世",
        "faction": "reichspakt",
        "navalPower": 115,
        "playable": True,
    },
    "COF": {
        "name": "法兰西公社",
        "color": "#a83333",
        "ideology": "syndicalist",
        "leaderName": "塞巴斯蒂安·富尔",
        "faction": "internationale",
        "navalPower": 75,
        "playable": True,
    },
    "UOB": {
        "name": "不列颠联盟",
        "color": "#bf4a45",
        "ideology": "syndicalist",
        "leaderName": "菲利普·斯诺登",
        "faction": "internationale",
        "navalPower": 125,
        "playable": True,
    },
    "RUS": {
        "name": "俄罗斯国",
        "color": "#3d6b47",
        "ideology": "national_populist",
        "leaderName": "鲍里斯·萨文科夫",
        "faction": "moscow_accord",
        "navalPower": 55,
        "playable": True,
    },
    "AUS": {
        "name": "奥匈帝国",
        "color": "#d4cbc0",
        "ideology": "authoritarian_democrat",
        "leaderName": "卡尔一世",
        "faction": "donau",
        "navalPower": 48,
        "playable": True,
    },
    "SRI": {
        "name": "意大利社共",
        "color": "#c95340",
        "ideology": "syndicalist",
        "leaderName": "帕尔米罗·陶里亚蒂",
        "faction": "internationale",
        "navalPower": 42,
        "playable": True,
    },
    "UKR": {
        "name": "乌克兰国",
        "color": "#c9a642",
        "ideology": "paternal_autocrat",
        "leaderName": "帕夫洛·斯科罗帕茨基",
        "faction": "reichspakt",
        "navalPower": 18,
        "playable": True,
    },
    "POL": {
        "name": "波兰王国",
        "color": "#c47c8e",
        "ideology": "authoritarian_democrat",
        "leaderName": "奥古斯特四世",
        "faction": "reichspakt",
        "navalPower": 8,
        "playable": True,
    },
    "OTT": {
        "name": "奥斯曼帝国",
        "color": "#4d7d63",
        "ideology": "paternal_autocrat",
        "leaderName": "阿卜杜勒迈吉德二世",
        "faction": None,
        "navalPower": 40,
        "playable": True,
    },
    "BEL": {
        "name": "佛兰德-瓦隆",
        "color": "#b39952",
        "ideology": "paternal_autocrat",
        "leaderName": "阿达尔伯特一世",
        "faction": "reichspakt",
        "navalPower": 10,
        "playable": False,
    },
    "WHR": {
        "name": "白鲁塞尼亚",
        "color": "#7b9c87",
        "ideology": "authoritarian_democrat",
        "leaderName": "弗拉基米尔一世",
        "faction": "reichspakt",
        "navalPower": 5,
        "playable": False,
    },
    "BAT": {
        "name": "波罗的海公国",
        "color": "#64768a",
        "ideology": "paternal_autocrat",
        "leaderName": "阿道夫·弗里德里希",
        "faction": "reichspakt",
        "navalPower": 12,
        "playable": False,
    },
    "ITA": {
        "name": "意大利共和国",
        "color": "#4f8254",
        "ideology": "authoritarian_democrat",
        "leaderName": "伊塔洛·巴尔博",
        "faction": None,
        "navalPower": 35,
        "playable": False,
    },
    "SIC": {
        "name": "两西西里王国",
        "color": "#5d8fa6",
        "ideology": "paternal_autocrat",
        "leaderName": "费迪南多三世",
        "faction": "entente",
        "navalPower": 38,
        "playable": False,
    },
    "SPR": {
        "name": "西班牙王国",
        "color": "#c99b3c",
        "ideology": "paternal_autocrat",
        "leaderName": "阿方索十三世",
        "faction": None,
        "navalPower": 36,
        "playable": True,
    },
    "POR": {
        "name": "葡萄牙王国",
        "color": "#3d6e4a",
        "ideology": "paternal_autocrat",
        "leaderName": "杜阿尔特二世",
        "faction": "entente",
        "navalPower": 26,
        "playable": False,
    },
    "HOL": {
        "name": "荷兰王国",
        "color": "#d17e3c",
        "ideology": "social_democrat",
        "leaderName": "威廉明娜女王",
        "faction": None,
        "navalPower": 32,
        "playable": False,
    },
    "SWI": {
        "name": "瑞士联邦",
        "color": "#b54848",
        "ideology": "social_democrat",
        "leaderName": "瑞士联邦委员会",
        "faction": None,
        "navalPower": 0,
        "playable": False,
    },
    "IRE": {
        "name": "爱尔兰共和国",
        "color": "#5b8f54",
        "ideology": "authoritarian_democrat",
        "leaderName": "迈克尔·柯林斯",
        "faction": None,
        "navalPower": 14,
        "playable": False,
    },
    "ROM": {
        "name": "罗马尼亚王国",
        "color": "#b89c46",
        "ideology": "national_populist",
        "leaderName": "科尔内留·科德里亚努",
        "faction": None,
        "navalPower": 16,
        "playable": False,
    },
    "SER": {
        "name": "塞尔维亚王国",
        "color": "#6f649c",
        "ideology": "authoritarian_democrat",
        "leaderName": "彼得二世",
        "faction": None,
        "navalPower": 5,
        "playable": False,
    },
    "BUL": {
        "name": "保加利亚沙皇国",
        "color": "#587d5b",
        "ideology": "paternal_autocrat",
        "leaderName": "鲍里斯三世",
        "faction": None,
        "navalPower": 18,
        "playable": False,
    },
    "GRE": {
        "name": "希腊王国",
        "color": "#5a91b8",
        "ideology": "social_democrat",
        "leaderName": "亚历山大一世",
        "faction": None,
        "navalPower": 24,
        "playable": False,
    },
    "DEN": {
        "name": "丹麦王国",
        "color": "#a85c5c",
        "ideology": "social_democrat",
        "leaderName": "克里斯蒂安十世",
        "faction": None,
        "navalPower": 18,
        "playable": False,
    },
    "NOR": {
        "name": "挪威王国",
        "color": "#7b6c8d",
        "ideology": "social_democrat",
        "leaderName": "哈康七世",
        "faction": None,
        "navalPower": 22,
        "playable": False,
    },
    "SWE": {
        "name": "瑞典王国",
        "color": "#4872a3",
        "ideology": "social_democrat",
        "leaderName": "古斯塔夫五世",
        "faction": None,
        "navalPower": 28,
        "playable": False,
    },
    "FIN": {
        "name": "芬兰王国",
        "color": "#cbd4de",
        "ideology": "paternal_autocrat",
        "leaderName": "弗里德里希·卡尔",
        "faction": "reichspakt",
        "navalPower": 14,
        "playable": False,
    },
}

# 55 Authentic 1936 Kaiserreich Europe States
STATE_SEEDS: List[Dict[str, Any]] = [
    # --- GERMAN EMPIRE (GER) - 9 States (incl. Alsace-Lorraine & West Prussia!) ---
    {"id": "ger_rhineland", "hoi4StateId": 51, "name": "莱茵兰", "owner": "GER", "lon": 7.1, "lat": 50.9, "terrain": "hills", "infra": 8, "civ": 6, "mil": 4, "fort": 2, "manpower": 4400000, "vp": 18, "units": ["infantry", "infantry"], "weight": 0.95},
    {"id": "ger_alsace", "hoi4StateId": 28, "name": "帝国领阿尔萨斯-洛林", "owner": "GER", "lon": 6.2, "lat": 48.7, "terrain": "hills", "infra": 8, "civ": 3, "mil": 3, "fort": 3, "manpower": 2500000, "vp": 15, "units": ["infantry", "infantry", "infantry"], "weight": 0.76},
    {"id": "ger_hanover", "hoi4StateId": 59, "name": "汉诺威", "owner": "GER", "lon": 9.6, "lat": 52.8, "terrain": "plains", "infra": 7, "civ": 4, "mil": 3, "fort": 0, "manpower": 3600000, "vp": 12, "units": ["infantry", "motorized"], "weight": 0.95},
    {"id": "ger_bavaria", "hoi4StateId": 52, "name": "巴伐利亚", "owner": "GER", "lon": 11.2, "lat": 48.8, "terrain": "forest", "infra": 7, "civ": 4, "mil": 3, "fort": 0, "manpower": 3900000, "vp": 15, "units": ["infantry", "mountain"], "weight": 0.95},
    {"id": "ger_brandenburg", "hoi4StateId": 64, "name": "勃兰登堡-柏林", "owner": "GER", "lon": 13.2, "lat": 52.5, "terrain": "urban", "infra": 9, "civ": 7, "mil": 5, "fort": 0, "manpower": 6000000, "vp": 50, "units": ["armor", "infantry", "infantry"], "weight": 0.92},
    {"id": "ger_pomerania", "hoi4StateId": 63, "name": "波美拉尼亚", "owner": "GER", "lon": 15.6, "lat": 53.7, "terrain": "plains", "infra": 7, "civ": 2, "mil": 2, "fort": 0, "manpower": 1900000, "vp": 8, "units": ["infantry"], "weight": 0.92},
    {"id": "ger_west_prussia", "hoi4StateId": 85, "name": "西普鲁士-但泽", "owner": "GER", "lon": 18.0, "lat": 53.6, "terrain": "plains", "infra": 7, "civ": 3, "mil": 2, "fort": 0, "manpower": 2200000, "vp": 12, "units": ["infantry", "armor"], "weight": 0.72},
    {"id": "ger_silesia", "hoi4StateId": 66, "name": "西里西亚", "owner": "GER", "lon": 16.5, "lat": 51.3, "terrain": "forest", "infra": 7, "civ": 4, "mil": 3, "fort": 0, "manpower": 3200000, "vp": 12, "units": ["armor", "infantry"], "weight": 0.92},
    {"id": "ger_east_prussia", "hoi4StateId": 5, "name": "东普鲁士", "owner": "GER", "lon": 20.6, "lat": 54.4, "terrain": "forest", "infra": 7, "civ": 2, "mil": 2, "fort": 1, "manpower": 1900000, "vp": 10, "units": ["infantry", "infantry"], "weight": 0.78},

    # --- COMMUNE OF FRANCE (COF) - 5 States ---
    {"id": "cof_paris", "hoi4StateId": 16, "name": "巴黎公社核心区", "owner": "COF", "lon": 2.3, "lat": 48.9, "terrain": "urban", "infra": 8, "civ": 7, "mil": 6, "fort": 1, "manpower": 5800000, "vp": 50, "units": ["armor", "infantry", "infantry"], "weight": 0.95},
    {"id": "cof_normandy", "hoi4StateId": 15, "name": "诺曼底与布列塔尼", "owner": "COF", "lon": -1.5, "lat": 48.5, "terrain": "plains", "infra": 7, "civ": 3, "mil": 2, "fort": 0, "manpower": 3100000, "vp": 12, "units": ["infantry", "motorized"], "weight": 1.05},
    {"id": "cof_burgundy", "hoi4StateId": 27, "name": "勃艮第与香槟", "owner": "COF", "lon": 4.2, "lat": 46.8, "terrain": "forest", "infra": 7, "civ": 4, "mil": 4, "fort": 2, "manpower": 3000000, "vp": 12, "units": ["infantry", "infantry", "armor"], "weight": 0.95},
    {"id": "cof_aquitaine", "hoi4StateId": 19, "name": "阿基坦", "owner": "COF", "lon": 0.0, "lat": 44.8, "terrain": "plains", "infra": 6, "civ": 3, "mil": 2, "fort": 0, "manpower": 2700000, "vp": 10, "units": ["infantry"], "weight": 1.05},
    {"id": "cof_provence", "hoi4StateId": 21, "name": "马赛与普罗旺斯", "owner": "COF", "lon": 5.6, "lat": 44.2, "terrain": "mountain", "infra": 6, "civ": 3, "mil": 2, "fort": 1, "manpower": 2600000, "vp": 15, "units": ["mountain", "infantry"], "weight": 0.95},

    # --- UNION OF BRITAIN (UOB) & IRELAND (IRE) - 4 States ---
    {"id": "uob_london", "hoi4StateId": 126, "name": "伦敦公社与英格兰南", "owner": "UOB", "lon": -0.5, "lat": 51.4, "terrain": "urban", "infra": 8, "civ": 7, "mil": 6, "fort": 1, "manpower": 6400000, "vp": 50, "units": ["armor", "motorized", "infantry"], "weight": 1.0},
    {"id": "uob_midlands", "hoi4StateId": 130, "name": "曼彻斯特工业带", "owner": "UOB", "lon": -1.7, "lat": 53.8, "terrain": "hills", "infra": 7, "civ": 5, "mil": 4, "fort": 0, "manpower": 4900000, "vp": 20, "units": ["infantry", "infantry"], "weight": 1.0},
    {"id": "uob_scotland", "hoi4StateId": 121, "name": "苏格兰", "owner": "UOB", "lon": -3.8, "lat": 56.8, "terrain": "mountain", "infra": 6, "civ": 2, "mil": 2, "fort": 0, "manpower": 2300000, "vp": 10, "units": ["infantry"], "weight": 1.0},
    {"id": "ire_dublin", "hoi4StateId": 113, "name": "爱尔兰", "owner": "IRE", "lon": -7.8, "lat": 53.3, "terrain": "plains", "infra": 5, "civ": 2, "mil": 1, "fort": 0, "manpower": 1900000, "vp": 12, "units": ["infantry", "infantry"], "weight": 1.1},

    # --- LOW COUNTRIES & SWITZERLAND - 3 States ---
    {"id": "hol_holland", "hoi4StateId": 7, "name": "荷兰", "owner": "HOL", "lon": 5.4, "lat": 52.3, "terrain": "marsh", "infra": 7, "civ": 4, "mil": 2, "fort": 1, "manpower": 2800000, "vp": 15, "units": ["infantry", "infantry"], "weight": 0.72},
    {"id": "bel_flanders", "hoi4StateId": 6, "name": "佛兰德-瓦隆", "owner": "BEL", "lon": 4.4, "lat": 50.6, "terrain": "plains", "infra": 7, "civ": 4, "mil": 2, "fort": 1, "manpower": 3000000, "vp": 15, "units": ["infantry", "infantry"], "weight": 0.72},
    {"id": "swi_alps", "hoi4StateId": 3, "name": "瑞士", "owner": "SWI", "lon": 8.2, "lat": 46.8, "terrain": "mountain", "infra": 7, "civ": 4, "mil": 2, "fort": 3, "manpower": 2100000, "vp": 15, "units": ["mountain", "mountain"], "weight": 0.72},

    # --- IBERIA (SPR / POR) - 4 States ---
    {"id": "spr_madrid", "hoi4StateId": 41, "name": "卡斯蒂利亚", "owner": "SPR", "lon": -3.8, "lat": 40.8, "terrain": "hills", "infra": 5, "civ": 3, "mil": 2, "fort": 0, "manpower": 4100000, "vp": 25, "units": ["infantry", "infantry"], "weight": 1.1},
    {"id": "spr_catalonia", "hoi4StateId": 165, "name": "加泰罗尼亚", "owner": "SPR", "lon": 0.8, "lat": 41.3, "terrain": "hills", "infra": 6, "civ": 3, "mil": 2, "fort": 0, "manpower": 2900000, "vp": 15, "units": ["infantry"], "weight": 1.0},
    {"id": "spr_andalusia", "hoi4StateId": 169, "name": "安达卢西亚", "owner": "SPR", "lon": -4.5, "lat": 37.5, "terrain": "plains", "infra": 5, "civ": 2, "mil": 1, "fort": 0, "manpower": 3200000, "vp": 10, "units": ["infantry"], "weight": 1.05},
    {"id": "por_lisbon", "hoi4StateId": 112, "name": "葡萄牙", "owner": "POR", "lon": -8.2, "lat": 39.6, "terrain": "hills", "infra": 5, "civ": 2, "mil": 2, "fort": 0, "manpower": 2400000, "vp": 15, "units": ["infantry", "infantry"], "weight": 0.85},

    # --- DIVIDED ITALY (SRI / ITA / SIC) - 4 States ---
    {"id": "sri_piedmont", "hoi4StateId": 159, "name": "都灵与皮埃蒙特", "owner": "SRI", "lon": 9.8, "lat": 45.4, "terrain": "mountain", "infra": 7, "civ": 5, "mil": 4, "fort": 1, "manpower": 4800000, "vp": 30, "units": ["infantry", "mountain", "armor"], "weight": 0.88},
    {"id": "ita_lazio", "hoi4StateId": 2, "name": "罗马与中意大利", "owner": "ITA", "lon": 12.2, "lat": 42.8, "terrain": "hills", "infra": 7, "civ": 4, "mil": 3, "fort": 1, "manpower": 4000000, "vp": 30, "units": ["infantry", "motorized"], "weight": 0.92},
    {"id": "sic_naples", "hoi4StateId": 117, "name": "那不勒斯", "owner": "SIC", "lon": 15.6, "lat": 40.3, "terrain": "hills", "infra": 6, "civ": 3, "mil": 2, "fort": 0, "manpower": 3400000, "vp": 20, "units": ["infantry", "infantry"], "weight": 0.95},
    {"id": "sic_sicily", "hoi4StateId": 115, "name": "西西里与撒丁", "owner": "SIC", "lon": 13.0, "lat": 38.2, "terrain": "hills", "infra": 5, "civ": 2, "mil": 2, "fort": 0, "manpower": 2400000, "vp": 12, "units": ["infantry"], "weight": 1.1},

    # --- AUSTRO-HUNGARIAN EMPIRE (AUS) - 5 States ---
    {"id": "aus_vienna", "hoi4StateId": 4, "name": "维也纳与奥地利", "owner": "AUS", "lon": 14.2, "lat": 47.6, "terrain": "mountain", "infra": 7, "civ": 5, "mil": 4, "fort": 1, "manpower": 3800000, "vp": 45, "units": ["infantry", "mountain", "armor"], "weight": 0.78},
    {"id": "aus_bohemia", "hoi4StateId": 9, "name": "波希米亚王国", "owner": "AUS", "lon": 14.7, "lat": 49.9, "terrain": "hills", "infra": 7, "civ": 4, "mil": 4, "fort": 1, "manpower": 3800000, "vp": 25, "units": ["infantry", "infantry"], "weight": 0.76},
    {"id": "aus_slovakia", "hoi4StateId": 70, "name": "上匈牙利", "owner": "AUS", "lon": 19.2, "lat": 48.9, "terrain": "mountain", "infra": 5, "civ": 2, "mil": 1, "fort": 0, "manpower": 2100000, "vp": 8, "units": ["infantry"], "weight": 0.78},
    {"id": "aus_hungary", "hoi4StateId": 43, "name": "匈牙利王国", "owner": "AUS", "lon": 19.3, "lat": 47.1, "terrain": "plains", "infra": 6, "civ": 4, "mil": 3, "fort": 0, "manpower": 4200000, "vp": 25, "units": ["infantry", "motorized"], "weight": 0.85},
    {"id": "aus_illyria", "hoi4StateId": 107, "name": "伊利里亚王国", "owner": "AUS", "lon": 18.2, "lat": 44.5, "terrain": "hills", "infra": 5, "civ": 3, "mil": 2, "fort": 0, "manpower": 3900000, "vp": 15, "units": ["infantry", "mountain"], "weight": 1.0},

    # --- KINGDOM OF POLAND (POL, Reichspakt) - 3 States ---
    {"id": "pol_warsaw", "hoi4StateId": 10, "name": "华沙与马佐夫舍", "owner": "POL", "lon": 20.3, "lat": 52.1, "terrain": "urban", "infra": 6, "civ": 4, "mil": 3, "fort": 0, "manpower": 4800000, "vp": 35, "units": ["infantry", "infantry", "motorized"], "weight": 0.88},
    {"id": "pol_krakow", "hoi4StateId": 88, "name": "克拉科夫与小波兰", "owner": "POL", "lon": 20.6, "lat": 50.3, "terrain": "hills", "infra": 6, "civ": 3, "mil": 2, "fort": 0, "manpower": 3400000, "vp": 15, "units": ["infantry", "infantry"], "weight": 0.85},
    {"id": "pol_east", "hoi4StateId": 96, "name": "布列斯特与波德拉谢", "owner": "POL", "lon": 24.4, "lat": 52.2, "terrain": "marsh", "infra": 5, "civ": 2, "mil": 1, "fort": 0, "manpower": 2800000, "vp": 10, "units": ["infantry"], "weight": 0.95},

    # --- BALKANS & OTTOMAN EMPIRE - 6 States ---
    {"id": "ser_belgrade", "hoi4StateId": 104, "name": "贝尔格莱德与塞尔维亚", "owner": "SER", "lon": 20.8, "lat": 42.3, "terrain": "mountain", "infra": 5, "civ": 2, "mil": 2, "fort": 1, "manpower": 3200000, "vp": 20, "units": ["mountain", "infantry"], "weight": 0.9},
    {"id": "rom_bucharest", "hoi4StateId": 46, "name": "瓦拉几亚与普洛耶什蒂", "owner": "ROM", "lon": 25.5, "lat": 45.2, "terrain": "plains", "infra": 5, "civ": 4, "mil": 3, "fort": 0, "manpower": 4800000, "vp": 25, "units": ["infantry", "infantry"], "weight": 1.0},
    {"id": "rom_moldavia", "hoi4StateId": 84, "name": "摩尔达维亚", "owner": "ROM", "lon": 25.2, "lat": 47.4, "terrain": "hills", "infra": 5, "civ": 2, "mil": 2, "fort": 0, "manpower": 3200000, "vp": 10, "units": ["infantry"], "weight": 0.95},
    {"id": "bul_sofia", "hoi4StateId": 48, "name": "保加利亚帝国", "owner": "BUL", "lon": 25.4, "lat": 42.7, "terrain": "hills", "infra": 6, "civ": 3, "mil": 3, "fort": 1, "manpower": 3200000, "vp": 20, "units": ["infantry", "infantry", "mountain"], "weight": 0.85},
    {"id": "gre_athens", "hoi4StateId": 47, "name": "希腊", "owner": "GRE", "lon": 22.8, "lat": 39.2, "terrain": "mountain", "infra": 5, "civ": 2, "mil": 2, "fort": 0, "manpower": 2700000, "vp": 15, "units": ["mountain", "infantry"], "weight": 1.0},
    {"id": "ott_anatolia", "hoi4StateId": 49, "name": "君士坦丁堡与安纳托利亚", "owner": "OTT", "lon": 33.5, "lat": 39.2, "terrain": "hills", "infra": 5, "civ": 4, "mil": 3, "fort": 1, "manpower": 6400000, "vp": 35, "units": ["infantry", "infantry", "mountain"], "weight": 1.4},

    # --- NORDICS (DEN / NOR / SWE / FIN) - 4 States ---
    {"id": "den_jutland", "hoi4StateId": 37, "name": "丹麦", "owner": "DEN", "lon": 9.6, "lat": 55.8, "terrain": "plains", "infra": 7, "civ": 3, "mil": 1, "fort": 0, "manpower": 1600000, "vp": 12, "units": ["infantry"], "weight": 0.78},
    {"id": "nor_oslo", "hoi4StateId": 110, "name": "挪威", "owner": "NOR", "lon": 8.8, "lat": 60.5, "terrain": "mountain", "infra": 5, "civ": 2, "mil": 1, "fort": 0, "manpower": 1400000, "vp": 12, "units": ["mountain"], "weight": 1.05},
    {"id": "swe_stockholm", "hoi4StateId": 141, "name": "瑞典", "owner": "SWE", "lon": 15.6, "lat": 59.2, "terrain": "forest", "infra": 6, "civ": 4, "mil": 2, "fort": 0, "manpower": 2900000, "vp": 18, "units": ["infantry", "infantry"], "weight": 1.15},
    {"id": "fin_helsinki", "hoi4StateId": 111, "name": "芬兰王国", "owner": "FIN", "lon": 25.5, "lat": 61.5, "terrain": "forest", "infra": 5, "civ": 2, "mil": 2, "fort": 1, "manpower": 1900000, "vp": 15, "units": ["infantry", "mountain"], "weight": 1.05},

    # --- EASTERN REICHSPAKT (BAT / WHR / UKR) - 4 States ---
    {"id": "bat_riga", "hoi4StateId": 11, "name": "里加与波罗的海公国", "owner": "BAT", "lon": 24.8, "lat": 56.8, "terrain": "forest", "infra": 6, "civ": 3, "mil": 2, "fort": 1, "manpower": 3000000, "vp": 18, "units": ["infantry", "infantry"], "weight": 1.0},
    {"id": "whr_minsk", "hoi4StateId": 206, "name": "明斯克与白鲁塞尼亚", "owner": "WHR", "lon": 28.4, "lat": 53.8, "terrain": "marsh", "infra": 5, "civ": 3, "mil": 2, "fort": 1, "manpower": 4400000, "vp": 18, "units": ["infantry", "infantry"], "weight": 1.05},
    {"id": "ukr_kiev", "hoi4StateId": 202, "name": "基辅与右岸乌克兰", "owner": "UKR", "lon": 30.8, "lat": 49.6, "terrain": "plains", "infra": 6, "civ": 5, "mil": 3, "fort": 0, "manpower": 6500000, "vp": 30, "units": ["infantry", "infantry", "motorized"], "weight": 1.15},
    {"id": "ukr_kharkov", "hoi4StateId": 221, "name": "哈尔科夫与顿巴斯", "owner": "UKR", "lon": 36.8, "lat": 49.6, "terrain": "plains", "infra": 6, "civ": 5, "mil": 4, "fort": 0, "manpower": 5800000, "vp": 22, "units": ["infantry", "armor"], "weight": 1.25},

    # --- RUSSIAN STATE (RUS, Boris Savinkov) - 4 Massive Heartland States ---
    {"id": "rus_petrograd", "hoi4StateId": 195, "name": "彼得格勒", "owner": "RUS", "lon": 32.5, "lat": 59.8, "terrain": "urban", "infra": 7, "civ": 6, "mil": 5, "fort": 1, "manpower": 5600000, "vp": 35, "units": ["infantry", "infantry", "armor"], "weight": 1.15},
    {"id": "rus_smolensk", "hoi4StateId": 242, "name": "斯摩棱斯克", "owner": "RUS", "lon": 33.4, "lat": 55.2, "terrain": "forest", "infra": 6, "civ": 4, "mil": 4, "fort": 1, "manpower": 4800000, "vp": 18, "units": ["infantry", "infantry", "motorized"], "weight": 1.05},
    {"id": "rus_moscow", "hoi4StateId": 219, "name": "莫斯科", "owner": "RUS", "lon": 39.2, "lat": 56.8, "terrain": "urban", "infra": 8, "civ": 9, "mil": 7, "fort": 0, "manpower": 9800000, "vp": 50, "units": ["armor", "armor", "infantry", "infantry"], "weight": 1.35},
    {"id": "rus_tsaritsyn", "hoi4StateId": 217, "name": "察里津与顿河", "owner": "RUS", "lon": 41.2, "lat": 46.2, "terrain": "plains", "infra": 6, "civ": 5, "mil": 5, "fort": 0, "manpower": 6400000, "vp": 30, "units": ["infantry", "infantry", "motorized"], "weight": 1.35},
]

# Maritime passages with explicit sea zone identifiers for Naval Supremacy & Amphibious Assaults
SEA_LINKS: List[Dict[str, str]] = [
    {"a": "uob_london", "b": "cof_normandy", "seaZone": "english_channel"},
    {"a": "uob_london", "b": "bel_flanders", "seaZone": "english_channel"},
    {"a": "uob_london", "b": "hol_holland", "seaZone": "north_sea"},
    {"a": "uob_midlands", "b": "ire_dublin", "seaZone": "english_channel"},
    {"a": "den_jutland", "b": "swe_stockholm", "seaZone": "baltic_sea"},
    {"a": "den_jutland", "b": "nor_oslo", "seaZone": "north_sea"},
    {"a": "swe_stockholm", "b": "bat_riga", "seaZone": "baltic_sea"},
    {"a": "sic_naples", "b": "sic_sicily", "seaZone": "mediterranean"},
    {"a": "cof_provence", "b": "sic_sicily", "seaZone": "mediterranean"},
    {"a": "spr_andalusia", "b": "sic_sicily", "seaZone": "mediterranean"},
    {"a": "gre_athens", "b": "ott_anatolia", "seaZone": "mediterranean"},
    {"a": "bul_sofia", "b": "ott_anatolia", "seaZone": "mediterranean"},
]


def generate_kr_europe_map() -> Dict[str, Any]:
    mask_img = Image.new("L", (GRID_W, GRID_H), 0)
    draw = ImageDraw.Draw(mask_img)
    for poly_geo in CLEAN_LANDMASSES_GEO:
        pts = [geo_to_grid(lon, lat) for lon, lat in poly_geo]
        draw.polygon(pts, fill=255)
    mask_bytes = mask_img.tobytes()

    seeds_grid = []
    for idx, st in enumerate(STATE_SEEDS):
        gx, gy = geo_to_grid(st["lon"], st["lat"])
        seeds_grid.append((idx + 1, gx, gy, st.get("weight", 1.0), st["id"]))

    def make_region_bytes(indices: Tuple[int, ...]) -> bytes:
        im = Image.new("L", (GRID_W, GRID_H), 0)
        d = ImageDraw.Draw(im)
        for i in indices:
            d.polygon([geo_to_grid(lo, la) for lo, la in CLEAN_LANDMASSES_GEO[i]], fill=255)
        return im.tobytes()

    gb_bytes = make_region_bytes((2,))
    ire_bytes = make_region_bytes((3,))
    scand_bytes = make_region_bytes((4,))
    ott_bytes = make_region_bytes((1,))
    med_bytes = make_region_bytes((5, 6, 7))

    gb_ids = {"uob_london", "uob_midlands", "uob_scotland"}
    ire_ids = {"ire_dublin"}
    scand_ids = {"nor_oslo", "swe_stockholm", "fin_helsinki"}
    ott_ids = {"ott_anatolia"}
    med_ids = {"sic_sicily"}
    special_ids = gb_ids | ire_ids | scand_ids | ott_ids | med_ids

    gb_seeds = [s for s in seeds_grid if s[4] in gb_ids]
    ire_seeds = [s for s in seeds_grid if s[4] in ire_ids]
    scand_seeds = [s for s in seeds_grid if s[4] in scand_ids]
    ott_seeds = [s for s in seeds_grid if s[4] in ott_ids]
    med_seeds = [s for s in seeds_grid if s[4] in med_ids]
    main_seeds = [s for s in seeds_grid if s[4] not in special_ids]

    state_grid: List[int] = [0] * (GRID_W * GRID_H)
    state_pixels: Dict[int, Set[Tuple[int, int]]] = defaultdict(set)

    for gy in range(GRID_H):
        row_off = gy * GRID_W
        for gx in range(GRID_W):
            idx = row_off + gx
            if mask_bytes[idx] == 0:
                continue

            if gb_bytes[idx]:
                pool = gb_seeds
            elif ire_bytes[idx]:
                pool = ire_seeds
            elif scand_bytes[idx]:
                pool = scand_seeds
            elif ott_bytes[idx]:
                pool = ott_seeds
            elif med_bytes[idx]:
                pool = med_seeds
            else:
                pool = main_seeds

            best_sid = 0
            best_score = 1e18
            for sid, sx, sy, weight, _ in pool:
                dx = gx - sx
                dy = gy - sy
                score = (dx * dx + dy * dy) / (weight * weight)
                if score < best_score:
                    best_score = score
                    best_sid = sid

            state_grid[idx] = best_sid
            state_pixels[best_sid].add((gx, gy))

    border_counts: Dict[Tuple[int, int], int] = defaultdict(int)
    for gy in range(GRID_H):
        row_off = gy * GRID_W
        for gx in range(GRID_W):
            a = state_grid[row_off + gx]
            if a == 0:
                continue
            if gx + 1 < GRID_W:
                b = state_grid[row_off + gx + 1]
                if b != 0 and b != a:
                    edge = (a, b) if a < b else (b, a)
                    border_counts[edge] += 1
            if gy + 1 < GRID_H:
                b = state_grid[row_off + GRID_W + gx]
                if b != 0 and b != a:
                    edge = (a, b) if a < b else (b, a)
                    border_counts[edge] += 1

    adjacency: Dict[str, Set[str]] = defaultdict(set)
    for (a, b), cnt in border_counts.items():
        if cnt >= 2:
            id_a = STATE_SEEDS[a - 1]["id"]
            id_b = STATE_SEEDS[b - 1]["id"]
            adjacency[id_a].add(id_b)
            adjacency[id_b].add(id_a)

    for link in SEA_LINKS:
        adjacency[link["a"]].add(link["b"])
        adjacency[link["b"]].add(link["a"])

    pad = 20.0
    scale = min((WORLD_WIDTH - pad * 2) / GRID_W, (WORLD_HEIGHT - pad * 2) / GRID_H)
    off_x = (WORLD_WIDTH - GRID_W * scale) * 0.5
    off_y = (WORLD_HEIGHT - GRID_H * scale) * 0.5

    active_ids = set(range(1, len(STATE_SEEDS) + 1))
    polygons_by_state, shared_borders = build_smoothed_watertight_geometry(
        state_grid=state_grid,
        grid_w=GRID_W,
        grid_h=GRID_H,
        state_pixels=state_pixels,
        active_states=active_ids,
        offset_x=off_x,
        offset_y=off_y,
        scale=scale,
        epsilon=0.65,
        smooth_iters=4,
    )

    states_out: List[Dict[str, Any]] = []
    present_countries: Set[str] = set()

    for idx, st in enumerate(STATE_SEEDS):
        sid = idx + 1
        pxs = state_pixels.get(sid, set())
        if not pxs:
            raise RuntimeError(f"State {st['id']} got 0 pixels!")
        polys = polygons_by_state.get(sid, [])
        if not polys:
            raise RuntimeError(f"State {st['id']} got 0 polygons!")

        avg_x = sum(p[0] for p in pxs) / len(pxs)
        avg_y = sum(p[1] for p in pxs) / len(pxs)
        best_px = min(pxs, key=lambda p: (p[0] - avg_x) ** 2 + (p[1] - avg_y) ** 2)
        center = [
            round(off_x + (best_px[0] + 0.5) * scale, 1),
            round(off_y + (best_px[1] + 0.5) * scale, 1),
        ]

        is_coastal = any(
            (
                gx + dx < 0
                or gx + dx >= GRID_W
                or gy + dy < 0
                or gy + dy >= GRID_H
                or mask_bytes[(gy + dy) * GRID_W + (gx + dx)] == 0
            )
            for (gx, gy) in pxs
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
        )

        present_countries.add(st["owner"])
        states_out.append(
            {
                "id": st["id"],
                "hoi4StateId": st["hoi4StateId"],
                "name": st["name"],
                "owner": st["owner"],
                "controller": st["owner"],
                "cores": [st["owner"]],
                "terrain": st["terrain"],
                "infrastructure": st["infra"],
                "civFactories": st["civ"],
                "milFactories": st["mil"],
                "fortLevel": st.get("fort", 0),
                "manpower": st["manpower"],
                "victoryPoints": st["vp"],
                "isCoastal": is_coastal,
                "center": center,
                "polygons": polys,
                "neighbors": sorted(adjacency.get(st["id"], set())),
                "initialDivisions": st["units"],
            }
        )

    borders_out: List[Dict[str, Any]] = []
    for (a, b), segments in sorted(shared_borders.items()):
        borders_out.append(
            {
                "a": STATE_SEEDS[a - 1]["id"],
                "b": STATE_SEEDS[b - 1]["id"],
                "segments": segments,
            }
        )

    countries_out: Dict[str, Dict[str, Any]] = {}
    for tag in sorted(present_countries):
        meta = KR_COUNTRIES_META[tag]
        owned = [s for s in states_out if s["owner"] == tag]
        capital = max(owned, key=lambda s: (s["victoryPoints"], s["civFactories"] + s["milFactories"]))
        total_mp = sum(s["manpower"] for s in owned)
        countries_out[tag] = {
            "tag": tag,
            "name": meta["name"],
            "color": meta["color"],
            "ideology": meta["ideology"],
            "leaderName": meta["leaderName"],
            "capitalStateId": capital["id"],
            "startingPoliticalPower": 75 if tag in ("GER", "COF", "UOB", "RUS", "AUS") else 55,
            "startingManpower": max(150_000, int(total_mp * 0.025)),
            "stability": 0.68 if tag in ("GER", "SWI", "SWE") else 0.58,
            "warSupport": 0.68 if tag in ("COF", "RUS", "SRI") else 0.45,
            "playable": meta["playable"],
            "faction": meta["faction"],
            "navalPower": meta["navalPower"],
        }

    return {
        "schemaVersion": 2,
        "source": "procedural_fallback",
        "scenario": "1936_kaiserreich_europe",
        "scenarioTitle": "凯撒世界 · 1936 世界大战的遗产",
        "startDate": "1936-01-01T00:00:00Z",
        "worldWidth": WORLD_WIDTH,
        "worldHeight": WORLD_HEIGHT,
        "straitLinks": [[l["a"], l["b"]] for l in SEA_LINKS],
        "seaLinks": SEA_LINKS,
        "borders": borders_out,
        "countries": countries_out,
        "states": states_out,
    }


def generate_kr_fallback_manifest() -> Dict[str, Any]:
    flags = {tag: {"url": None, "available": False} for tag in KR_COUNTRIES_META}
    icons = {key: {"url": None, "available": False} for key in UI_ICON_CANDIDATES}
    leaders = {
        tag: {"url": None, "available": False}
        for tag, meta in KR_COUNTRIES_META.items()
        if meta["playable"]
    }
    return {
        "schemaVersion": 1,
        "source": "procedural_fallback",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "imageFormat": "webp",
        "baseUrl": "/assets/hoi4",
        "flags": flags,
        "icons": icons,
        "leaders": leaders,
        "missing": [],
        "stats": {
            "extracted": 0,
            "missing": len(flags) + len(icons) + len(leaders),
        },
    }


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    data_dir = project_root / "src" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    map_data = generate_kr_europe_map()
    map_path = data_dir / "map_europe_1936.json"
    map_path.write_text(json.dumps(map_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    manifest = generate_kr_fallback_manifest()
    manifest_path = data_dir / "asset_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    total_verts = sum(len(poly) for st in map_data["states"] for poly in st["polygons"])
    print(
        f"[OK] Generated KR 1936 Europe: {len(map_data['states'])} states, "
        f"{len(map_data['countries'])} countries, {len(map_data['borders'])} shared borders, "
        f"{total_verts} verts -> {map_path}"
    )


if __name__ == "__main__":
    main()
