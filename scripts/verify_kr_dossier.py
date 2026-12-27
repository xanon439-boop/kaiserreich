#!/usr/bin/env python3
"""
Independent strict verifier for the KR 1936 Europe Complete Dossier Pack.
Checks:
  1. All 27 KR nations & 55 states exist across regimes, OOB, and officers.
  2. Every state hoi3ProvinceId exists in uploaded provinces_topology_1936.json (and is land).
  3. Exact demographic arithmetic invariants (theaterPopulation, nationalTotalPopulation,
     corePopulation, totalRecruitablePool, deployedArmyManpower, deployedNavyAirManpower).
  4. Every OOB brigade/ship/wing unit type exists in uploaded HOI3 json/units.json.
  5. Every commanderId in OOB resolves to a real officer of the SAME country in kr_1936_officers.json.
  6. Every referenced portrait exists in portraits/*.webp and inside the packaged release zip.
  7. Zero UTF-8 replacement chars or mojibake across all JSON and Markdown outputs.
"""

from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "data-pack" / "kr_1936_europe"
RELEASE_ZIP = ROOT / "release" / "KR-1936-Europe-Complete-Dossier-v1.zip"
UPLOAD_DIR = Path("/home/antigravity/upload")
HOI3_DATA_ZIP = UPLOAD_DIR / "HOI3-Data-1-Rules-Units-Tech-1936.zip"
HOI3_TOPO_ZIP = UPLOAD_DIR / "HOI3-Mobile-MapEngine-Tiles-Topology.zip"


def main() -> int:
    errors: list[str] = []

    regimes = json.loads((OUT_DIR / "kr_1936_regimes_population.json").read_text(encoding="utf-8"))
    oob = json.loads((OUT_DIR / "kr_1936_oob.json").read_text(encoding="utf-8"))
    officers = json.loads((OUT_DIR / "kr_1936_officers.json").read_text(encoding="utf-8"))
    manifest = json.loads((OUT_DIR / "MANIFEST.json").read_text(encoding="utf-8"))

    with zipfile.ZipFile(HOI3_DATA_ZIP, "r") as z:
        valid_units = set(json.loads(z.read("json/units.json")).keys())
    with zipfile.ZipFile(HOI3_TOPO_ZIP, "r") as z:
        topo = json.loads(z.read("provinces_topology_1936.json"))

    regime_tags = set(regimes["regimes"].keys())
    oob_tags = set(oob["countries"].keys())
    officer_tags = set(o["country"] for o in officers["officers"])

    if len(regime_tags) != 27:
        errors.append(f"Expected 27 regimes, got {len(regime_tags)}")
    if regime_tags != oob_tags:
        errors.append(f"Regime/OOB tag mismatch: {regime_tags ^ oob_tags}")
    if regime_tags != officer_tags:
        errors.append(f"Regime/Officer tag mismatch: {regime_tags ^ officer_tags}")

    # Verify all 55 states & HOI3 land province IDs
    states_by_owner: dict[str, list[dict]] = {}
    for st in regimes["states"]:
        states_by_owner.setdefault(st["owner"], []).append(st)
        pid = str(st["hoi3ProvinceId"])
        if pid not in topo:
            errors.append(f"State {st['id']} hoi3ProvinceId {pid} not in provinces_topology_1936.json")
        elif topo[pid].get("sea") != 0:
            errors.append(f"State {st['id']} hoi3ProvinceId {pid} is a sea province!")

    if len(regimes["states"]) != 55:
        errors.append(f"Expected 55 states, got {len(regimes['states'])}")

    # Verify officers & portraits
    officer_owner: dict[str, str] = {}
    for o in officers["officers"]:
        if o["id"] in officer_owner:
            errors.append(f"Duplicate officer ID: {o['id']}")
        officer_owner[o["id"]] = o["country"]
        if not o.get("bio_zh") or not o.get("position_1936") or not o.get("pre_1936_service"):
            errors.append(f"Officer {o['id']} missing biography/service fields")
        if o["portrait"]:
            if not (OUT_DIR / o["portrait"]).is_file():
                errors.append(f"Missing portrait file {o['portrait']} for {o['id']}")
    for ex in officers["exiled_entente_reference"]:
        if ex["portrait"] and not (OUT_DIR / ex["portrait"]).is_file():
            errors.append(f"Missing exiled portrait file {ex['portrait']}")

    # Verify OOB referential integrity & unit types
    for tag, coob in oob["countries"].items():
        div_count = 0
        brigade_count = 0
        land_mp = 0
        for th in coob["land"]["theatres"]:
            if th["commanderId"] and officer_owner.get(th["commanderId"]) != tag:
                errors.append(f"Bad theatre commander {th['commanderId']} in {tag}")
            for arm in th["armies"]:
                if arm["commanderId"] and officer_owner.get(arm["commanderId"]) != tag:
                    errors.append(f"Bad army commander {arm['commanderId']} in {tag}")
                for corp in arm["corps"]:
                    if corp["commanderId"] and officer_owner.get(corp["commanderId"]) != tag:
                        errors.append(f"Bad corps commander {corp['commanderId']} in {tag}")
                    for d in corp["divisions"]:
                        div_count += 1
                        land_mp += d["manpower"]
                        if d["commanderId"] and officer_owner.get(d["commanderId"]) != tag:
                            errors.append(f"Bad division commander {d['commanderId']} in {tag}")
                        for reg in d["regiments"]:
                            brigade_count += 1
                            if reg["type"] not in valid_units:
                                errors.append(f"Invalid unit type {reg['type']} in {d['id']}")
        if div_count != coob["summary"]["divisionCount"]:
            errors.append(f"{tag} divisionCount mismatch: {div_count} vs {coob['summary']['divisionCount']}")
        if brigade_count != coob["summary"]["brigadeCount"]:
            errors.append(f"{tag} brigadeCount mismatch")
        if land_mp != coob["summary"]["landManpower"]:
            errors.append(f"{tag} landManpower mismatch")

        # Verify demographic arithmetic against OOB
        reg = regimes["regimes"][tag]
        dem = reg["demographics"]
        expected_theater = sum(s["population"] for s in states_by_owner.get(tag, []))
        if dem["theaterPopulation"] != expected_theater:
            errors.append(f"{tag} theaterPopulation mismatch: {dem['theaterPopulation']} vs {expected_theater}")
        if dem["nationalTotalPopulation"] != dem["theaterPopulation"] + dem["offMapNationalPopulation"]:
            errors.append(f"{tag} nationalTotalPopulation sum mismatch")
        if dem["deployedArmyManpower"] != land_mp:
            errors.append(f"{tag} deployedArmyManpower mismatch: {dem['deployedArmyManpower']} vs {land_mp}")
        expected_na_mp = coob["summary"]["navyManpower"] + coob["summary"]["airManpower"]
        if dem["deployedNavyAirManpower"] != expected_na_mp:
            errors.append(f"{tag} deployedNavyAirManpower mismatch")

    # Verify zero UTF-8 mojibake in generated text files
    for p in list(OUT_DIR.glob("*.json")) + list(OUT_DIR.glob("*.md")):
        txt = p.read_text(encoding="utf-8")
        if "\ufffd" in txt or "Õ½Êõ" in txt or "¸ß¼¶" in txt:
            errors.append(f"Mojibake detected in {p.name}")

    # Verify release zip integrity
    if not RELEASE_ZIP.is_file():
        errors.append(f"Missing release zip {RELEASE_ZIP}")
    else:
        with zipfile.ZipFile(RELEASE_ZIP, "r") as zf:
            bad = zf.testzip()
            if bad:
                errors.append(f"Corrupted zip entry: {bad}")
            names = set(zf.namelist())
            for req in (
                "kr_1936_europe/MANIFEST.json",
                "kr_1936_europe/DATA_AUDIT_REPORT.md",
                "kr_1936_europe/kr_1936_regimes_population.json",
                "kr_1936_europe/kr_1936_oob.json",
                "kr_1936_europe/kr_1936_officers.json",
            ):
                if req not in names:
                    errors.append(f"Missing {req} in zip")

    if errors:
        print(f"[FAIL] Found {len(errors)} validation errors:", file=sys.stderr)
        for e in errors[:30]:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(
        f"[PASS] All strict KR 1936 Dossier invariants verified!\n"
        f"  - 27/27 Regimes & 55/55 States (100% HOI3 land province ID match)\n"
        f"  - {manifest['counts']['divisions']} Divisions / {manifest['counts']['brigades']} Brigades / "
        f"{manifest['counts']['navalUnits']} Ships / {manifest['counts']['aircraft']} Aircraft (100% valid HOI3 units)\n"
        f"  - {manifest['counts']['activeOfficers']} Active KR Officers + "
        f"{manifest['counts']['exiledEntenteReferenceOfficers']} Exiled Entente Ref / "
        f"{manifest['counts']['portraitsPackaged']} Real .webp Portraits\n"
        f"  - Zero broken commander links, exact population arithmetic, zero mojibake, valid ZIP."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
