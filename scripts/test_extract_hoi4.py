#!/usr/bin/env python3
"""End-to-end automated tests for scripts/extract_hoi4.py using real TGA/DDS/BMP fixtures."""

from __future__ import annotations

import json
import os
import struct
import tempfile
import unittest
from pathlib import Path
from PIL import Image

import extract_hoi4 as extractor


def write_uncompressed_rgba_dds(path: Path, width: int, height: int, rgba: tuple[int, int, int, int]) -> None:
    """Write a valid uncompressed 32-bit RGBA .dds file readable by Pillow."""
    path.parent.mkdir(parents=True, exist_ok=True)
    # DDS magic + 124-byte DDS_HEADER
    dw_flags = 0x1 | 0x2 | 0x4 | 0x1000 | 0x8  # CAPS|HEIGHT|WIDTH|PIXELFORMAT|PITCH
    pitch = width * 4
    # DDS_PIXELFORMAT (32 bytes): size=32, flags=DDPF_RGB|DDPF_ALPHAPIXELS (0x41)
    pf = struct.pack(
        "<IIIIIIII",
        32,
        0x41,
        0,
        32,
        0x00FF0000,
        0x0000FF00,
        0x000000FF,
        0xFF000000,
    )
    header = struct.pack(
        "<7I44s",
        124,
        dw_flags,
        height,
        width,
        pitch,
        0,
        0,
        b"\x00" * 44,
    ) + pf + struct.pack("<5I", 0x1000, 0, 0, 0, 0)

    r, g, b, a = rgba
    pixel = bytes([b, g, r, a])  # BGRA order matching masks
    data = b"DDS " + header + pixel * (width * height)
    path.write_bytes(data)


def build_mock_hoi4(root: Path) -> None:
    """Create a realistic miniature HOI4 directory with real TGA, DDS, BMP, CSV & Clausewitz files."""
    # 1. Flags (.tga)
    flags_dir = root / "gfx" / "flags" / "medium"
    flags_dir.mkdir(parents=True, exist_ok=True)
    Image.new("RGBA", (82, 52), (180, 30, 30, 255)).save(flags_dir / "GER_fascism.tga", format="TGA")
    Image.new("RGBA", (82, 52), (40, 75, 160, 255)).save(flags_dir / "FRA_democratic.tga", format="TGA")
    Image.new("RGBA", (82, 52), (170, 25, 25, 255)).save(flags_dir / "SOV_communism.tga", format="TGA")

    # 2. UI icons & leaders (.dds)
    write_uncompressed_rgba_dds(
        root / "gfx" / "interface" / "counters" / "divisions_small" / "unit_infantry_icon_small.dds",
        32,
        24,
        (220, 220, 200, 255),
    )
    write_uncompressed_rgba_dds(
        root / "gfx" / "interface" / "pol_power_icon.dds",
        28,
        28,
        (210, 175, 70, 255),
    )
    write_uncompressed_rgba_dds(
        root / "gfx" / "interface" / "goals" / "goal_generic_military_sphere.dds",
        64,
        64,
        (160, 120, 60, 255),
    )
    write_uncompressed_rgba_dds(
        root / "gfx" / "leaders" / "GER" / "Portrait_Germany_Adolf_Hitler.dds",
        156,
        210,
        (120, 110, 100, 255),
    )

    # 3. Country colors (RGB + HSV)
    colors_path = root / "common" / "countries" / "colors.txt"
    colors_path.parent.mkdir(parents=True, exist_ok=True)
    colors_path.write_text(
        """
GER = {
    color = rgb { 90 100 105 }
}
FRA = {
    color = hsv { 0.60 0.60 0.70 }
}
POL = {
    color = rgb { 205 120 140 }
}
""",
        encoding="utf-8",
    )

    # 4. definition.csv (4 land provinces across 3 states + 1 sea province)
    map_dir = root / "map"
    map_dir.mkdir(parents=True, exist_ok=True)
    (map_dir / "definition.csv").write_text(
        "\n".join(
            [
                "0;0;0;0;land;false;unknown;0",
                "1;10;20;30;sea;false;ocean;0",
                "2;100;50;50;land;true;plains;1",
                "3;120;50;50;land;false;forest;1",
                "4;50;100;180;land;true;plains;1",
                "5;200;100;120;land;false;hills;1",
            ]
        )
        + "\n",
        encoding="utf-8",
    )

    # 5. provinces.bmp (60x40):
    #    Ocean everywhere (10,20,30)
    #    FRA state 16 (prov 4): x=4..20, y=8..30
    #    GER state 64 (prov 2 + prov 3 merged!): x=20..38, y=6..32
    #    POL state 10 (prov 5): x=38..54, y=8..30
    bmp = Image.new("RGB", (60, 40), (10, 20, 30))
    px = bmp.load()
    assert px is not None
    for y in range(8, 30):
        for x in range(4, 20):
            px[x, y] = (50, 100, 180)  # prov 4 (FRA)
    for y in range(6, 32):
        for x in range(20, 29):
            px[x, y] = (100, 50, 50)  # prov 2 (GER)
        for x in range(29, 38):
            px[x, y] = (120, 50, 50)  # prov 3 (GER)
    for y in range(8, 30):
        for x in range(38, 54):
            px[x, y] = (200, 100, 120)  # prov 5 (POL)
    bmp.save(map_dir / "provinces.bmp", format="BMP")

    # 6. localisation + history/states/*.txt
    loc_dir = root / "localisation" / "simp_chinese"
    loc_dir.mkdir(parents=True, exist_ok=True)
    (loc_dir / "state_names_l_simp_chinese.yml").write_text(
        'l_simp_chinese:\n STATE_16:0 "法兰西岛"\n STATE_64:0 "勃兰登堡"\n',
        encoding="utf-8-sig",
    )

    states_dir = root / "history" / "states"
    states_dir.mkdir(parents=True, exist_ok=True)
    (states_dir / "16-Ile de France.txt").write_text(
        """
state = {
    id = 16
    name = "STATE_16"
    manpower = 4200000
    history = {
        owner = FRA
        victory_points = { 4 30 }
        buildings = {
            infrastructure = 7
            industrial_complex = 5
            arms_factory = 3
            4 = {
                bunker = 8
            }
        }
        add_core_of = FRA
    }
    provinces = { 4 }
}
""",
        encoding="utf-8",
    )
    (states_dir / "64-Brandenburg.txt").write_text(
        """
state = {
    id = 64
    name = "STATE_64"
    manpower = 6500000
    history = {
        owner = GER
        victory_points = { 2 50 }
        buildings = {
            infrastructure = 8
            industrial_complex = 6
            arms_factory = 5
        }
        add_core_of = GER
    }
    provinces = { 2 3 }
}
""",
        encoding="utf-8",
    )
    (states_dir / "10-Warszawa.txt").write_text(
        """
state = {
    id = 10
    name = "STATE_10"
    manpower = 3100000
    history = {
        owner = POL
        victory_points = { 5 25 }
        buildings = {
            infrastructure = 5
            industrial_complex = 3
            arms_factory = 2
        }
        add_core_of = POL
    }
    provinces = { 5 }
}
""",
        encoding="utf-8",
    )

    # 7. history/units/GER_1936.txt
    units_dir = root / "history" / "units"
    units_dir.mkdir(parents=True, exist_ok=True)
    (units_dir / "GER_1936.txt").write_text(
        """
units = {
    division = {
        name = "1. Panzer-Division"
        location = 2
        division_template = "Panzer-Division"
    }
    division = {
        name = "1. Infanterie-Division"
        location = 3
        division_template = "Infanterie-Division"
    }
}
""",
        encoding="utf-8",
    )


class TestExtractHoi4(unittest.TestCase):
    def test_end_to_end_extraction_and_read_only_safety(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            hoi4_dir = tmp_path / "mock_hoi4"
            project_dir = tmp_path / "mock_project"
            build_mock_hoi4(hoi4_dir)

            # Snapshot source directory before running
            before_files = {
                str(p.relative_to(hoi4_dir)): p.stat().st_mtime_ns
                for p in sorted(hoi4_dir.rglob("*"))
                if p.is_file()
            }

            rc = extractor.main(
                [
                    "--hoi4-dir",
                    str(hoi4_dir),
                    "--project-root",
                    str(project_dir),
                    "--format",
                    "webp",
                    "--epsilon",
                    "1.2",
                ]
            )
            self.assertEqual(rc, 0)

            # Assert source HOI4 directory was strictly untouched (read-only)
            after_files = {
                str(p.relative_to(hoi4_dir)): p.stat().st_mtime_ns
                for p in sorted(hoi4_dir.rglob("*"))
                if p.is_file()
            }
            self.assertEqual(before_files, after_files)

            # Verify asset manifest & transcoded webp outputs
            manifest_path = project_dir / "src" / "data" / "asset_manifest.json"
            self.assertTrue(manifest_path.is_file())
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["source"], "hoi4_local")
            self.assertTrue(manifest["flags"]["GER"]["available"])
            self.assertTrue(manifest["icons"]["unit_infantry"]["available"])
            self.assertTrue(manifest["icons"]["topbar_political_power"]["available"])
            self.assertTrue(manifest["icons"]["focus_rhineland"]["available"])
            self.assertTrue(manifest["leaders"]["GER"]["available"])
            self.assertFalse(manifest["flags"]["USA"]["available"])
            self.assertGreater(len(manifest["missing"]), 0)

            ger_flag = project_dir / "public" / "assets" / "hoi4" / "flags" / "GER.webp"
            self.assertTrue(ger_flag.is_file())
            with Image.open(ger_flag) as im:
                self.assertEqual(im.format, "WEBP")

            # Verify state-merged map, localisation, bunker forts & shared borders
            map_path = project_dir / "src" / "data" / "map_europe_1936.json"
            self.assertTrue(map_path.is_file())
            map_data = json.loads(map_path.read_text(encoding="utf-8"))
            self.assertEqual(len(map_data["states"]), 3)
            self.assertEqual(set(map_data["countries"].keys()), {"FRA", "GER", "POL"})
            self.assertEqual(map_data["countries"]["GER"]["color"], "#5a6469")
            self.assertTrue(map_data["countries"]["FRA"]["color"].startswith("#"))

            by_id = {s["id"]: s for s in map_data["states"]}
            self.assertEqual(by_id["state_16"]["name"], "法兰西岛")
            self.assertEqual(by_id["state_64"]["name"], "勃兰登堡")
            self.assertEqual(by_id["state_10"]["name"], "Warszawa")
            self.assertEqual(by_id["state_16"]["fortLevel"], 4)
            self.assertEqual(len(by_id["state_64"]["polygons"]), 1)
            self.assertEqual(sorted(by_id["state_64"]["neighbors"]), ["state_10", "state_16"])
            self.assertEqual(by_id["state_16"]["neighbors"], ["state_64"])
            self.assertEqual(by_id["state_10"]["neighbors"], ["state_64"])
            self.assertEqual(sorted(by_id["state_64"]["initialDivisions"]), ["armor", "infantry"])
            # Shared border segments extracted for FRA-GER and GER-POL
            border_pairs = {(b["a"], b["b"]) for b in map_data["borders"]}
            self.assertIn(("state_16", "state_64"), border_pairs)
            self.assertIn(("state_10", "state_64"), border_pairs)

    def test_refuses_to_write_inside_hoi4_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            hoi4_dir = Path(tmp) / "mock_hoi4"
            build_mock_hoi4(hoi4_dir)
            rc = extractor.main(
                [
                    "--hoi4-dir",
                    str(hoi4_dir),
                    "--project-root",
                    str(hoi4_dir / "nested_out"),
                ]
            )
            self.assertEqual(rc, 3)


if __name__ == "__main__":
    unittest.main()
