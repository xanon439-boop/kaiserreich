#!/usr/bin/env python3
"""
Build the Complete Kaiserreich 1936 Europe Master Dossier Pack.

Strictly READ-ONLY against uploaded HOI3 zips under `/home/antigravity/upload/`.
Produces:
  - data-pack/kr_1936_europe/kr_1936_regimes_population.json
  - data-pack/kr_1936_europe/kr_1936_oob.json
  - data-pack/kr_1936_europe/kr_1936_officers.json
  - data-pack/kr_1936_europe/portraits/*.webp
  - data-pack/kr_1936_europe/DATA_AUDIT_REPORT.md
  - data-pack/kr_1936_europe/MANIFEST.json
  - release/KR-1936-Europe-Complete-Dossier-v1.zip
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Set

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from kr_dossier.officers_data import (
    EXCLUDED_OTL_HOI3_IDS,
    EXILED_ENTENTE_HOI3_IDS,
    HOI3_KR_REMAP,
    KR_CANON_OFFICERS,
    TRAIT_ZH_MAP,
)
from kr_dossier.oob_data import (
    AIR_WING_PERSONNEL,
    COUNTRY_OOB_SPECS,
    DIVISION_BLUEPRINTS,
    SHIP_MANPOWER,
    UNIT_TYPE_ZH,
    make_regiments,
)
from kr_dossier.regimes_data import (
    CONSCRIPTION_RATES,
    FACTION_ZH,
    IDEOLOGY_ZH,
    REGIME_PROFILES,
    STATE_HOI3_PROVINCE_IDS,
    STATE_POPULATION_1936,
)

UPLOAD_DIR = Path("/home/antigravity/upload")
HOI3_LEADERS_ZIP = UPLOAD_DIR / "HOI3-Art-4-MajorLeaders-Portraits.zip"
HOI3_DATA_ZIP = UPLOAD_DIR / "HOI3-Data-1-Rules-Units-Tech-1936.zip"
HOI3_TOPO_ZIP = UPLOAD_DIR / "HOI3-Mobile-MapEngine-Tiles-Topology.zip"
KR_MAP_JSON = ROOT / "src" / "data" / "map_europe_1936.json"

OUT_DIR = ROOT / "data-pack" / "kr_1936_europe"
PORTRAITS_DIR = OUT_DIR / "portraits"
RELEASE_ZIP = ROOT / "release" / "KR-1936-Europe-Complete-Dossier-v1.zip"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_stats_from_skill_traits(skill: int, traits: List[str]) -> Dict[str, int]:
    att = max(1, min(5, skill))
    dfn = max(1, min(5, skill - 1 if skill >= 4 else skill))
    log = max(1, min(5, skill - 1 if skill >= 4 else skill))
    tset = set(traits)
    if "offensive_doctrine" in tset or "panzer_leader" in tset or "fortress_buster" in tset:
        att = min(5, att + 1)
    if "defensive_doctrine" in tset or "allround_defence_trait" in tset or "school_of_fortification_trait" in tset:
        dfn = min(5, dfn + 1)
    if "logistics_wizard" in tset or "winter_specialist" in tset:
        log = min(5, log + 1)
    return {"attack": att, "defense": dfn, "logistics": log}


def build_officers_and_portraits(
    leaders_zf: zipfile.ZipFile,
) -> tuple[Dict[str, Any], Set[str]]:
    raw_leaders = json.loads(leaders_zf.read("leaders_curated.json"))
    by_id: Dict[int, Dict[str, Any]] = {int(x["id"]): x for x in raw_leaders}

    officers: List[Dict[str, Any]] = []
    copied_portraits: Set[str] = set()

    def extract_portrait(pic_name: str) -> str | None:
        member = f"portraits/{pic_name}"
        try:
            data = leaders_zf.read(member)
        except KeyError:
            return None
        out_path = PORTRAITS_DIR / pic_name
        if not out_path.exists():
            out_path.write_bytes(data)
        copied_portraits.add(pic_name)
        return f"portraits/{pic_name}"

    # 1. Remapped HOI3 Curated Real-Portrait Officers
    for hoi3_id, meta in sorted(HOI3_KR_REMAP.items()):
        src = by_id.get(hoi3_id)
        if not src:
            raise RuntimeError(f"HOI3 leader ID {hoi3_id} not found in leaders_curated.json")
        traits = list(src.get("traits") or [])
        stats = compute_stats_from_skill_traits(int(src["skill"]), traits)
        portrait_rel = extract_portrait(src["picture"]) if src.get("picture") else None
        officers.append(
            {
                "id": f"hoi3_{hoi3_id}",
                "hoi3_leader_id": hoi3_id,
                "country": meta["country"],
                "name_zh": meta["name_zh"],
                "name_en": src["name"].strip(),
                "branch": src["branch"],
                "rank_zh": meta["rank_zh"],
                "skill": int(src["skill"]),
                "max_skill": int(src["max_skill"]),
                "attack": stats["attack"],
                "defense": stats["defense"],
                "logistics": stats["logistics"],
                "traits": traits,
                "traits_zh": [TRAIT_ZH_MAP.get(t, t) for t in traits],
                "portrait": portrait_rel,
                "portrait_source": "hoi3_curated_webp" if portrait_rel else "fallback_emblem",
                "birth_year": meta["birth_year"],
                "pre_1936_service": meta["pre_1936_service"],
                "position_1936": meta["position_1936"],
                "political_leaning_kr": meta["political_leaning_kr"],
                "bio_zh": meta["bio_zh"],
                "provenance": "hoi3_curated_remapped",
                "hoi3_original_country": src["country"],
            }
        )

    # 2. Canonical KR 1936 Supplement Officers (for icons not in HOI3's 488 subset)
    for spec in KR_CANON_OFFICERS:
        traits = list(spec.get("traits") or [])
        stats = compute_stats_from_skill_traits(int(spec["skill"]), traits)
        officers.append(
            {
                "id": spec["id"],
                "hoi3_leader_id": None,
                "country": spec["country"],
                "name_zh": spec["name_zh"],
                "name_en": spec["name_en"],
                "branch": spec["branch"],
                "rank_zh": spec["rank_zh"],
                "skill": int(spec["skill"]),
                "max_skill": int(spec["max_skill"]),
                "attack": stats["attack"],
                "defense": stats["defense"],
                "logistics": stats["logistics"],
                "traits": traits,
                "traits_zh": [TRAIT_ZH_MAP.get(t, t) for t in traits],
                "portrait": None,
                "portrait_source": "kr_canon_no_hoi3_portrait",
                "birth_year": spec["birth_year"],
                "pre_1936_service": spec["pre_1936_service"],
                "position_1936": spec["position_1936"],
                "political_leaning_kr": spec["political_leaning_kr"],
                "bio_zh": spec["bio_zh"],
                "provenance": "kr_canon_supplement",
                "hoi3_original_country": None,
            }
        )

    # Sort deterministically by country, branch priority (land -> sea -> air), then skill desc
    branch_rank = {"land": 0, "sea": 1, "air": 2}
    officers.sort(key=lambda o: (o["country"], branch_rank.get(o["branch"], 9), -o["skill"], o["id"]))

    # 3. Exiled Entente Reference Appendix (with real portraits copied for optional Entente expansion!)
    exiled_ref: List[Dict[str, Any]] = []
    for hoi3_id, ex in sorted(EXILED_ENTENTE_HOI3_IDS.items()):
        src = by_id.get(hoi3_id)
        if not src:
            continue
        portrait_rel = extract_portrait(src["picture"]) if src.get("picture") else None
        traits = list(src.get("traits") or [])
        exiled_ref.append(
            {
                "hoi3_leader_id": hoi3_id,
                "name_zh": ex["name_zh"],
                "name_en": src["name"].strip(),
                "hoi3_original_country": src["country"],
                "kr_exile_country": ex["exile_country"],
                "branch": src["branch"],
                "skill": int(src["skill"]),
                "max_skill": int(src["max_skill"]),
                "traits": traits,
                "traits_zh": [TRAIT_ZH_MAP.get(t, t) for t in traits],
                "portrait": portrait_rel,
                "kr_canon_note": ex["note"],
            }
        )

    # 4. Excluded OTL Audit Log
    excluded_log = [
        {
            "hoi3_leader_id": hid,
            "name_en": by_id[hid]["name"].strip() if hid in by_id else "Unknown",
            "hoi3_original_country": by_id[hid]["country"] if hid in by_id else "Unknown",
            "exclusion_reason": reason,
        }
        for hid, reason in sorted(EXCLUDED_OTL_HOI3_IDS.items())
    ]

    by_country_counts: Dict[str, Dict[str, int]] = {}
    for o in officers:
        c = by_country_counts.setdefault(o["country"], {"total": 0, "land": 0, "sea": 0, "air": 0, "with_portrait": 0})
        c["total"] += 1
        c[o["branch"]] += 1
        if o["portrait"]:
            c["with_portrait"] += 1

    payload = {
        "schemaVersion": 1,
        "scenario": "1936_kaiserreich_europe",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "totalActiveOfficers": len(officers),
            "remappedFromHoi3WithRealPortraits": sum(1 for o in officers if o["portrait"] is not None),
            "krCanonSupplementOfficers": sum(1 for o in officers if o["provenance"] == "kr_canon_supplement"),
            "exiledEntenteReferenceCount": len(exiled_ref),
            "excludedOtlCount": len(excluded_log),
            "totalPortraitsPackaged": len(copied_portraits),
            "byCountry": by_country_counts,
        },
        "traitGlossary": TRAIT_ZH_MAP,
        "officers": officers,
        "exiled_entente_reference": exiled_ref,
        "excluded_otl_log": excluded_log,
    }
    return payload, copied_portraits


def build_oob(
    kr_map: Dict[str, Any],
    valid_hoi3_units: Set[str],
    valid_officer_ids: Dict[str, str],
) -> Dict[str, Any]:
    state_by_id = {s["id"]: s for s in kr_map["states"]}
    oob_by_country: Dict[str, Any] = {}

    total_divisions = 0
    total_brigades = 0
    total_ships = 0
    total_aircraft = 0
    total_land_mp = 0

    for tag in sorted(kr_map["countries"].keys()):
        spec = COUNTRY_OOB_SPECS.get(tag)
        if not spec:
            raise RuntimeError(f"Missing OOB spec for KR country {tag}")

        model_offset = int(spec.get("model_offset", 0))
        div_counter = 0
        c_div_count = 0
        c_brigade_count = 0
        c_land_mp = 0
        c_by_state: Dict[str, int] = {}
        c_by_archetype: Dict[str, int] = {}

        theatres_out: List[Dict[str, Any]] = []
        for t_idx, th in enumerate(spec["theatres"], start=1):
            t_state = state_by_id[th["state_id"]]
            t_cmd = th.get("commander_id")
            if t_cmd and valid_officer_ids.get(t_cmd) != tag:
                raise RuntimeError(f"Invalid theatre commander {t_cmd} for {tag}")

            armies_out: List[Dict[str, Any]] = []
            for a_idx, arm in enumerate(th["armies"], start=1):
                a_state = state_by_id[arm["state_id"]]
                a_cmd = arm.get("commander_id")
                if a_cmd and valid_officer_ids.get(a_cmd) != tag:
                    raise RuntimeError(f"Invalid army commander {a_cmd} for {tag}")

                corps_out: List[Dict[str, Any]] = []
                for c_idx, corp in enumerate(arm["corps"], start=1):
                    c_state = state_by_id[corp["state_id"]]
                    c_cmd = corp.get("commander_id")
                    if c_cmd and valid_officer_ids.get(c_cmd) != tag:
                        raise RuntimeError(f"Invalid corps commander {c_cmd} for {tag}")

                    divs_out: List[Dict[str, Any]] = []
                    for d_zh, d_en, arch, st_id, exp, readiness, is_res, d_cmd in corp["divisions"]:
                        if st_id not in state_by_id:
                            raise RuntimeError(f"Unknown state {st_id} in OOB for {tag}")
                        if d_cmd and valid_officer_ids.get(d_cmd) != tag:
                            raise RuntimeError(f"Invalid division commander {d_cmd} for {tag}")
                        div_counter += 1
                        c_div_count += 1
                        total_divisions += 1

                        regs = make_regiments(d_zh, d_en, arch, model_offset)
                        for r in regs:
                            if r["type"] not in valid_hoi3_units:
                                raise RuntimeError(f"Invalid HOI3 unit type '{r['type']}' in {tag}/{d_zh}")
                        c_brigade_count += len(regs)
                        total_brigades += len(regs)

                        bp_mp = int(DIVISION_BLUEPRINTS[arch]["manpower"])
                        c_land_mp += bp_mp
                        total_land_mp += bp_mp
                        c_by_state[st_id] = c_by_state.get(st_id, 0) + 1
                        c_by_archetype[arch] = c_by_archetype.get(arch, 0) + 1

                        divs_out.append(
                            {
                                "id": f"oob_{tag.lower()}_div_{div_counter:02d}",
                                "name_zh": d_zh,
                                "name_en": d_en,
                                "archetype": arch,
                                "stationedStateId": st_id,
                                "stationedStateName": state_by_id[st_id]["name"],
                                "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[st_id],
                                "manpower": bp_mp,
                                "experience": exp,
                                "readiness": readiness,
                                "isReserve": is_res,
                                "commanderId": d_cmd,
                                "regiments": regs,
                            }
                        )

                    corps_out.append(
                        {
                            "id": f"oob_{tag.lower()}_t{t_idx}_a{a_idx}_c{c_idx}",
                            "name_zh": corp["name_zh"],
                            "name_en": corp["name_en"],
                            "stationedStateId": corp["state_id"],
                            "stationedStateName": c_state["name"],
                            "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[corp["state_id"]],
                            "commanderId": c_cmd,
                            "hqRegiment": {
                                "type": "hq_brigade",
                                "type_zh": UNIT_TYPE_ZH["hq_brigade"],
                                "historical_model": max(0, model_offset),
                            },
                            "divisions": divs_out,
                        }
                    )

                armies_out.append(
                    {
                        "id": f"oob_{tag.lower()}_t{t_idx}_a{a_idx}",
                        "name_zh": arm["name_zh"],
                        "name_en": arm["name_en"],
                        "stationedStateId": arm["state_id"],
                        "stationedStateName": a_state["name"],
                        "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[arm["state_id"]],
                        "commanderId": a_cmd,
                        "hqRegiment": {
                            "type": "hq_brigade",
                            "type_zh": UNIT_TYPE_ZH["hq_brigade"],
                            "historical_model": max(0, model_offset),
                        },
                        "corps": corps_out,
                    }
                )

            theatres_out.append(
                {
                    "id": f"oob_{tag.lower()}_t{t_idx}",
                    "name_zh": th["name_zh"],
                    "name_en": th["name_en"],
                    "stationedStateId": th["state_id"],
                    "stationedStateName": t_state["name"],
                    "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[th["state_id"]],
                    "commanderId": t_cmd,
                    "hqRegiment": {
                        "type": "hq_brigade",
                        "type_zh": UNIT_TYPE_ZH["hq_brigade"],
                        "historical_model": max(0, model_offset),
                    },
                    "armies": armies_out,
                }
            )

        # Navy Fleets
        navy_out: List[Dict[str, Any]] = []
        c_ships = 0
        c_navy_mp = 0
        for f_idx, fl in enumerate(spec.get("navy", []), start=1):
            b_state = state_by_id[fl["base_state"]]
            f_cmd = fl.get("commander_id")
            if f_cmd and valid_officer_ids.get(f_cmd) != tag:
                raise RuntimeError(f"Invalid naval commander {f_cmd} for {tag}")
            ships_out: List[Dict[str, Any]] = []
            for stype, s_zh, s_en, smodel in fl["ships"]:
                if stype not in valid_hoi3_units:
                    raise RuntimeError(f"Invalid HOI3 ship type '{stype}' in {tag}")
                c_ships += 1
                total_ships += 1
                smp = SHIP_MANPOWER[stype]
                c_navy_mp += smp
                ships_out.append(
                    {
                        "type": stype,
                        "type_zh": UNIT_TYPE_ZH[stype],
                        "name_zh": s_zh,
                        "name_en": s_en,
                        "historical_model": smodel,
                        "manpower": smp,
                    }
                )
            navy_out.append(
                {
                    "id": f"oob_{tag.lower()}_fleet_{f_idx}",
                    "name_zh": fl["name_zh"],
                    "name_en": fl["name_en"],
                    "baseStateId": fl["base_state"],
                    "baseStateName": b_state["name"],
                    "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[fl["base_state"]],
                    "commanderId": f_cmd,
                    "ships": ships_out,
                }
            )

        # Air Fleets
        air_out: List[Dict[str, Any]] = []
        c_aircraft = 0
        c_air_mp = 0
        for af_idx, af in enumerate(spec.get("air", []), start=1):
            b_state = state_by_id[af["base_state"]]
            af_cmd = af.get("commander_id")
            if af_cmd and valid_officer_ids.get(af_cmd) != tag:
                raise RuntimeError(f"Invalid air commander {af_cmd} for {tag}")
            wings_out: List[Dict[str, Any]] = []
            for wtype, w_zh, count, wmodel in af["wings"]:
                if wtype not in valid_hoi3_units:
                    raise RuntimeError(f"Invalid HOI3 air unit type '{wtype}' in {tag}")
                c_aircraft += count
                total_aircraft += count
                wmp = max(300, round(AIR_WING_PERSONNEL * (count / 100.0)))
                c_air_mp += wmp
                wings_out.append(
                    {
                        "type": wtype,
                        "type_zh": UNIT_TYPE_ZH[wtype],
                        "name_zh": w_zh,
                        "aircraftCount": count,
                        "historical_model": wmodel,
                        "manpower": wmp,
                    }
                )
            air_out.append(
                {
                    "id": f"oob_{tag.lower()}_air_{af_idx}",
                    "name_zh": af["name_zh"],
                    "name_en": af["name_en"],
                    "baseStateId": af["base_state"],
                    "baseStateName": b_state["name"],
                    "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[af["base_state"]],
                    "commanderId": af_cmd,
                    "wings": wings_out,
                }
            )

        oob_by_country[tag] = {
            "countryTag": tag,
            "countryName_zh": kr_map["countries"][tag]["name"],
            "summary": {
                "divisionCount": c_div_count,
                "brigadeCount": c_brigade_count,
                "landManpower": c_land_mp,
                "shipCount": c_ships,
                "navyManpower": c_navy_mp,
                "aircraftCount": c_aircraft,
                "airManpower": c_air_mp,
                "divisionsByState": c_by_state,
                "divisionsByArchetype": c_by_archetype,
            },
            "land": {"theatres": theatres_out},
            "navy": {"fleets": navy_out},
            "air": {"airFleets": air_out},
        }

    return {
        "schemaVersion": 1,
        "scenario": "1936_kaiserreich_europe",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "unitTypeGlossary": UNIT_TYPE_ZH,
        "summary": {
            "countryCount": len(oob_by_country),
            "totalDivisions": total_divisions,
            "totalBrigades": total_brigades,
            "totalLandManpower": total_land_mp,
            "totalNavalUnits": total_ships,
            "totalAircraft": total_aircraft,
        },
        "countries": oob_by_country,
    }


def build_regimes_population(
    kr_map: Dict[str, Any],
    oob_payload: Dict[str, Any],
    officers_payload: Dict[str, Any],
) -> Dict[str, Any]:
    states_out: List[Dict[str, Any]] = []
    states_by_owner: Dict[str, List[Dict[str, Any]]] = {}

    for st in kr_map["states"]:
        sid = st["id"]
        pop = STATE_POPULATION_1936[sid]
        rec = {
            "id": sid,
            "hoi4StateId": st["hoi4StateId"],
            "hoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[sid],
            "name_zh": st["name"],
            "owner": st["owner"],
            "controller": st["controller"],
            "cores": list(st["cores"]),
            "terrain": st["terrain"],
            "isCoastal": bool(st["isCoastal"]),
            "population": pop,
            "civFactories": int(st["civFactories"]),
            "milFactories": int(st["milFactories"]),
            "infrastructure": int(st["infrastructure"]),
            "fortLevel": int(st.get("fortLevel", 0)),
            "victoryPoints": int(st["victoryPoints"]),
            "neighbors": list(st["neighbors"]),
            "populationProvenance": "kr_1936_historical_calibrated",
        }
        states_out.append(rec)
        states_by_owner.setdefault(st["owner"], []).append(rec)

    officer_counts = officers_payload["summary"]["byCountry"]
    regimes_out: Dict[str, Any] = {}
    europe_theater_pop = 0
    europe_national_pop = 0

    for tag, c in sorted(kr_map["countries"].items()):
        prof = REGIME_PROFILES[tag]
        owned = states_by_owner.get(tag, [])
        theater_pop = sum(s["population"] for s in owned)
        off_map_pop = int(prof.get("offMapNationalPopulation", 0))
        national_pop = theater_pop + off_map_pop

        core_pop = sum(s["population"] for s in owned if tag in s["cores"]) + off_map_pop
        non_core_pop = national_pop - core_pop

        law_id = prof["conscriptionLaw"]
        law_meta = CONSCRIPTION_RATES[law_id]
        factor = float(law_meta["factor"])
        total_recruitable = round(core_pop * factor + non_core_pop * factor * 0.02)

        oob_sum = oob_payload["countries"][tag]["summary"]
        deployed_army = int(oob_sum["landManpower"])
        deployed_navy_air = int(oob_sum["navyManpower"]) + int(oob_sum["airManpower"])
        reserve_mp = max(0, total_recruitable - deployed_army - deployed_navy_air)

        civ_total = sum(s["civFactories"] for s in owned)
        mil_total = sum(s["milFactories"] for s in owned)
        vp_total = sum(s["victoryPoints"] for s in owned)

        europe_theater_pop += theater_pop
        europe_national_pop += national_pop

        faction_id = c.get("faction")
        regimes_out[tag] = {
            "tag": tag,
            "name_zh": c["name"],
            "name_en": prof["name_en"],
            "color": c["color"],
            "playable": bool(c.get("playable", False)),
            "ideology": {
                "id": c["ideology"],
                "name_zh": IDEOLOGY_ZH[c["ideology"]],
            },
            "faction": (
                {"id": faction_id, "name_zh": FACTION_ZH[faction_id]}
                if faction_id
                else None
            ),
            "capitalStateId": c["capitalStateId"],
            "capitalHoi3ProvinceId": STATE_HOI3_PROVINCE_IDS[c["capitalStateId"]],
            "leadership": {
                "headOfState": c["leaderName"],
                "headOfGovernment": prof["headOfGovernment"],
                "chiefOfStaff": prof["chiefOfStaff"],
                "rulingParty": prof["rulingParty"],
            },
            "demographics": {
                "theaterPopulation": theater_pop,
                "offMapNationalPopulation": off_map_pop,
                "nationalTotalPopulation": national_pop,
                "corePopulation": core_pop,
                "nonCorePopulation": non_core_pop,
                "conscriptionLaw": law_id,
                "conscriptionLaw_zh": law_meta["name_zh"],
                "recruitableFactor": factor,
                "totalRecruitablePool": total_recruitable,
                "deployedArmyManpower": deployed_army,
                "deployedNavyAirManpower": deployed_navy_air,
                "reserveManpower": reserve_mp,
                "offMapNote": prof["offMapNote"],
            },
            "economy": {
                "economyLaw": prof["economyLaw"],
                "civFactories": civ_total,
                "milFactories": mil_total,
                "totalFactories": civ_total + mil_total,
                "victoryPoints": vp_total,
                "stability": c["stability"],
                "warSupport": c["warSupport"],
                "startingPoliticalPower": c["startingPoliticalPower"],
            },
            "militaryOverview": {
                "divisions": oob_sum["divisionCount"],
                "brigades": oob_sum["brigadeCount"],
                "navalUnits": oob_sum["shipCount"],
                "aircraft": oob_sum["aircraftCount"],
                "navalPowerScore": c.get("navalPower", 20),
                "officerCount": officer_counts.get(tag, {}).get("total", 0),
                "officerPortraitsMatched": officer_counts.get(tag, {}).get("with_portrait", 0),
            },
            "diplomacy": {
                "rivals": prof["rivals"],
                "puppets": prof["puppets"],
            },
            "krLoreSummary_zh": prof["krLoreSummary_zh"],
            "stateIds": [s["id"] for s in owned],
        }

    return {
        "schemaVersion": 1,
        "scenario": "1936_kaiserreich_europe",
        "startDate": "1936-01-01",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "demographicFormula": "totalRecruitablePool = round(corePopulation * recruitableFactor + nonCorePopulation * recruitableFactor * 0.02); reserveManpower = max(0, totalRecruitablePool - deployedArmyManpower - deployedNavyAirManpower)",
        "summary": {
            "countryCount": len(regimes_out),
            "stateCount": len(states_out),
            "europeTheaterTotalPopulation": europe_theater_pop,
            "nationalTotalPopulationIncludingOffMap": europe_national_pop,
        },
        "regimes": regimes_out,
        "states": states_out,
    }


def write_audit_markdown(
    regimes: Dict[str, Any],
    oob: Dict[str, Any],
    officers: Dict[str, Any],
) -> None:
    lines: List[str] = [
        "# 凯撒世界（Kaiserreich）1936 欧洲完整资料包 — 数据审计与总览",
        "",
        f"- **剧本时间**：1936-01-01（`1936_kaiserreich_europe`）",
        f"- **覆盖范围**：**{regimes['summary']['countryCount']} 个政权** / **{regimes['summary']['stateCount']} 个州**（均绑定真实 HOI3 欧洲省 ID）",
        f"- **欧洲战区总人口**：`{regimes['summary']['europeTheaterTotalPopulation']:,}`（含俄国西伯利亚与奥斯曼黎凡特全国总人口：`{regimes['summary']['nationalTotalPopulationIncludingOffMap']:,}`）",
        f"- **陆海空完整编制**：**{oob['summary']['totalDivisions']} 个独立番号师团**（共 `{oob['summary']['totalBrigades']}` 个 HOI3 合法旅/团，在编陆军 `{oob['summary']['totalLandManpower']:,}` 人）、**{oob['summary']['totalNavalUnits']} 艘/分队舰艇**、**{oob['summary']['totalAircraft']:,} 架现役战机**",
        f"- **完整军官履历库**：**{officers['summary']['totalActiveOfficers']} 名在役军官**（其中 **{officers['summary']['remappedFromHoi3WithRealPortraits']} 名**直接融合已上传 HOI3 488 头像库真图 `.webp` + **{officers['summary']['krCanonSupplementOfficers']} 名** KR 正史补齐名将）；另附 **{officers['summary']['exiledEntenteReferenceCount']} 名**流亡协约国（法属阿尔及尔/加拿大）将领参考附录与 **{officers['summary']['excludedOtlCount']} 名** OTL 纳粹/不符人物剔除审计日志。",
        "",
        "## 一、三大历史空缺处理规则",
        "",
        "1. **逐师序列（`kr_1936_oob.json`）**：按 27 国 KR 1936 政权边界与防务态势，建立完整「战区 → 集团军 → 军 → 师 → 下辖旅/团」树状编制，所有旅/舰/机兵种键严格校验对齐已上传 HOI3 `json/units.json`，并绑定 `stationedStateId`、`hoi3ProvinceId` 与 `commanderId`。",
        "2. **总人口与兵源口径（`kr_1936_regimes_population.json`）**：全部 55 州补齐 1936 KR 版图校准人口，严格区分 `theaterPopulation`（欧洲战区人口）、`nationalTotalPopulation`（含俄/奥斯曼域外本土）、`corePopulation`、`totalRecruitablePool`（总可征兵池）、`deployedArmyManpower`（与 OOB 陆军人数精确相等）及 `reserveManpower`（预备兵源）。",
        "3. **军官履历与头像（`kr_1936_officers.json` + `portraits/*.webp`）**：从已上传的 `HOI3-Art-4-MajorLeaders-Portraits.zip` 按 KR 1936 世界线重划归属（如伦杜利克/林格尔与捷克将领划归奥匈、意大利将领分流至 ITA/SIC/SRI、图哈切夫斯基/朱可夫作为流亡红军顾问划归法兰西公社、戴高乐/蒙哥马利等归入流亡协约国附录、剔除原版党卫军与不符人物），并补写全部 27 国的中文生平、1914–1935 战史履历、1936 职务与干净 UTF-8 特质译名（修复原词库中 `panzer_leader` 等乱码）。",
        "",
        "## 二、27 国总人口、编制与军官统计总表",
        "",
        "| 代码 | 国家 | 阵营 | 欧洲人口 | 全国总人口 | 陆军师/旅 | 舰艇 | 战机 | 军官(真头像) |",
        "| :--- | :--- | :--- | ---: | ---: | :---: | ---: | ---: | :---: |",
    ]

    for tag, r in sorted(
        regimes["regimes"].items(),
        key=lambda kv: -kv[1]["demographics"]["nationalTotalPopulation"],
    ):
        fac = r["faction"]["name_zh"].split(" ")[0] if r["faction"] else "中立"
        d = r["demographics"]
        m = r["militaryOverview"]
        lines.append(
            f"| `{tag}` | {r['name_zh']} | {fac} | {d['theaterPopulation']:,} | {d['nationalTotalPopulation']:,} | {m['divisions']}师 / {m['brigades']}旅 | {m['navalUnits']} | {m['aircraft']} | {m['officerCount']} ({m['officerPortraitsMatched']}) |"
        )

    lines.extend(
        [
            "",
            "## 三、文件清单与结构说明",
            "",
            "- `kr_1936_regimes_population.json`：27 国政权档案（元首/内阁/总长/意识形态/阵营/经济/KR 简史）+ 55 州 1936 校准总人口与精确征兵派生公式。",
            "- `kr_1936_oob.json`：27 国逐师陆军编制树 + 海军主力舰队 + 空军联队（100% 合法 HOI3 `units.json` 兵种键）。",
            "- `kr_1936_officers.json`：27 国全军种军官履历库 + `exiled_entente_reference`（流亡协约国名将参考）+ `excluded_otl_log`（原版不符人物剔除记录）。",
            "- `portraits/*.webp`：所有匹配军官的真实 `.webp` 头像文件（含流亡协约国参考头像）。",
            "- `MANIFEST.json`：全文件 SHA-256 校验与元数据索引。",
            "",
        ]
    )

    (OUT_DIR / "DATA_AUDIT_REPORT.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    if not HOI3_LEADERS_ZIP.is_file() or not HOI3_DATA_ZIP.is_file():
        raise RuntimeError(f"Expected uploaded HOI3 zips under {UPLOAD_DIR}")

    kr_map = json.loads(KR_MAP_JSON.read_text(encoding="utf-8"))
    with zipfile.ZipFile(HOI3_DATA_ZIP, "r") as zdata:
        valid_units = set(json.loads(zdata.read("json/units.json")).keys())

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    PORTRAITS_DIR.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(HOI3_LEADERS_ZIP, "r") as zldr:
        officers_payload, copied_portraits = build_officers_and_portraits(zldr)

    valid_officer_ids = {o["id"]: o["country"] for o in officers_payload["officers"]}
    oob_payload = build_oob(kr_map, valid_units, valid_officer_ids)
    regimes_payload = build_regimes_population(kr_map, oob_payload, officers_payload)

    def dump_json(filename: str, obj: Any) -> Path:
        p = OUT_DIR / filename
        p.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return p

    p_reg = dump_json("kr_1936_regimes_population.json", regimes_payload)
    p_oob = dump_json("kr_1936_oob.json", oob_payload)
    p_off = dump_json("kr_1936_officers.json", officers_payload)
    write_audit_markdown(regimes_payload, oob_payload, officers_payload)
    p_md = OUT_DIR / "DATA_AUDIT_REPORT.md"

    manifest = {
        "schemaVersion": 1,
        "packageName": "KR-1936-Europe-Complete-Dossier-v1",
        "scenario": "1936_kaiserreich_europe",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sources": {
            "krBaseScenario": "src/data/map_europe_1936.json",
            "hoi3UnitsAndOobSchema": HOI3_DATA_ZIP.name,
            "hoi3LeadersAndPortraits": HOI3_LEADERS_ZIP.name,
            "hoi3ProvinceTopology": HOI3_TOPO_ZIP.name,
        },
        "counts": {
            "countries": regimes_payload["summary"]["countryCount"],
            "states": regimes_payload["summary"]["stateCount"],
            "divisions": oob_payload["summary"]["totalDivisions"],
            "brigades": oob_payload["summary"]["totalBrigades"],
            "navalUnits": oob_payload["summary"]["totalNavalUnits"],
            "aircraft": oob_payload["summary"]["totalAircraft"],
            "activeOfficers": officers_payload["summary"]["totalActiveOfficers"],
            "exiledEntenteReferenceOfficers": officers_payload["summary"]["exiledEntenteReferenceCount"],
            "portraitsPackaged": len(copied_portraits),
        },
        "files": {
            p.name: {"bytes": p.stat().st_size, "sha256": sha256_file(p)}
            for p in (p_reg, p_oob, p_off, p_md)
        },
    }
    dump_json("MANIFEST.json", manifest)

    # Package complete downloadable zip
    RELEASE_ZIP.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(RELEASE_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in sorted(OUT_DIR.rglob("*")):
            if file_path.is_file():
                rel = file_path.relative_to(OUT_DIR).as_posix()
                zf.write(file_path, arcname=f"kr_1936_europe/{rel}")

    print(f"[SUCCESS] Generated KR 1936 Europe Complete Dossier at {OUT_DIR}")
    print(
        f"  Countries={manifest['counts']['countries']} | States={manifest['counts']['states']} | "
        f"Divisions={manifest['counts']['divisions']} | Brigades={manifest['counts']['brigades']} | "
        f"Ships={manifest['counts']['navalUnits']} | Aircraft={manifest['counts']['aircraft']} | "
        f"Officers={manifest['counts']['activeOfficers']} (+{manifest['counts']['exiledEntenteReferenceOfficers']} exiled ref) | "
        f"Portraits={manifest['counts']['portraitsPackaged']}"
    )
    print(f"[SUCCESS] Packaged zip: {RELEASE_ZIP} ({RELEASE_ZIP.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
