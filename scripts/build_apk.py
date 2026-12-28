#!/usr/bin/env python3
"""
Build a standalone, signed, installable Android APK for Kaiserreich 1936 Europe.

Pipeline (zero Gradle network downloads required):
  1. Generate multi-density launcher PNG icons with Pillow.
  2. Run `npm run build` to produce the fresh Vite production `dist/` bundle.
  3. Compile Android resources via `aapt2 compile` + `aapt2 link` against android.jar.
  4. Compile `MainActivity.java` via `javac --release 8` and convert bytecode with `d8`.
  5. Package `classes.dex` and `assets/www/*` (all files from `dist/`) into the APK.
  6. Align with `zipalign -p -f 4` and sign (v1 + v2 + v3) with `apksigner`.
  7. Verify APK signature (`apksigner verify`) and manifest (`aapt2 dump badging`).
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ANDROID_DIR = ROOT / "android"
DIST_DIR = ROOT / "dist"
BUILD_DIR = ROOT / ".android-build"
RELEASE_DIR = ROOT / "release"
DEFAULT_APK_NAME = "Kaiserreich-1936-Europe-v1.0.0.apk"


def find_sdk_tools() -> tuple[Path, Path]:
    sdk_root = Path(os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or "/opt/android-sdk")
    if not sdk_root.is_dir():
        raise RuntimeError(f"Android SDK not found at {sdk_root}")

    build_tools_root = sdk_root / "build-tools"
    versions = sorted([p for p in build_tools_root.iterdir() if p.is_dir()], reverse=True)
    if not versions:
        raise RuntimeError(f"No Android build-tools found under {build_tools_root}")
    build_tools = versions[0]

    platforms_root = sdk_root / "platforms"
    for candidate in ("android-35", "android-36", "android-34"):
        jar = platforms_root / candidate / "android.jar"
        if jar.is_file():
            return build_tools, jar

    jars = sorted(platforms_root.glob("android-*/android.jar"), reverse=True)
    if not jars:
        raise RuntimeError(f"No android.jar found under {platforms_root}")
    return build_tools, jars[0]


def generate_launcher_icons(res_dir: Path) -> None:
    """Render crisp Kaiserreich brass compass / Iron Cross launcher icons across mipmap densities."""
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    base_size = 512
    img = Image.new("RGBA", (base_size, base_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dark gunmetal rounded background
    pad = 16
    draw.rounded_rectangle(
        (pad, pad, base_size - pad, base_size - pad),
        radius=96,
        fill=(17, 22, 28, 255),
        outline=(201, 165, 86, 255),
        width=14,
    )

    cx, cy = base_size // 2, base_size // 2
    # Outer brass compass diamond
    outer = [
        (cx, 74),
        (cx + 46, cy - 46),
        (base_size - 74, cy),
        (cx + 46, cy + 46),
        (cx, base_size - 74),
        (cx - 46, cy + 46),
        (74, cy),
        (cx - 46, cy - 46),
    ]
    draw.polygon(outer, fill=(32, 42, 54, 255), outline=(218, 182, 98, 255))

    # Inner imperial crimson/gold star emblem
    inner = [
        (cx, 134),
        (cx + 28, cy - 28),
        (base_size - 134, cy),
        (cx + 28, cy + 28),
        (cx, base_size - 134),
        (cx - 28, cy + 28),
        (134, cy),
        (cx - 28, cy - 28),
    ]
    draw.polygon(inner, fill=(168, 46, 46, 255), outline=(242, 211, 126, 255))

    # Center brass medallion
    r = 46
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(213, 177, 92, 255), outline=(24, 30, 38, 255), width=8)
    r2 = 20
    draw.ellipse((cx - r2, cy - r2, cx + r2, cy + r2), fill=(17, 22, 28, 255))

    for folder, px in densities.items():
        out_dir = res_dir / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        resized = img.resize((px, px), Image.Resampling.LANCZOS)
        resized.save(out_dir / "ic_launcher.png", format="PNG")


def run(cmd: list[str], cwd: Path = ROOT) -> None:
    print(f"[RUN] {' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=str(cwd))
    if res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def ensure_keystore(keystore_path: Path) -> None:
    if keystore_path.is_file():
        return
    keystore_path.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            "keytool",
            "-genkeypair",
            "-v",
            "-keystore",
            str(keystore_path),
            "-storetype",
            "PKCS12",
            "-alias",
            "kaiserreich",
            "-keyalg",
            "RSA",
            "-keysize",
            "2048",
            "-validity",
            "10000",
            "-storepass",
            "kaiserreich1936",
            "-keypass",
            "kaiserreich1936",
            "-dname",
            "CN=Kaiserreich 1936, OU=Mobile Strategy, O=Kaiserreich Project, L=Berlin, C=DE",
        ]
    )


def build_apk(skip_web_build: bool, output_name: str) -> Path:
    build_tools, android_jar = find_sdk_tools()
    aapt2 = build_tools / "aapt2"
    d8 = build_tools / "d8"
    zipalign = build_tools / "zipalign"
    apksigner = build_tools / "apksigner"

    print(f"[INFO] Using build-tools: {build_tools}")
    print(f"[INFO] Using platform jar: {android_jar}")

    if not skip_web_build:
        run(["npm", "run", "build"], cwd=ROOT)

    if not (DIST_DIR / "index.html").is_file():
        raise RuntimeError(f"Vite dist/index.html not found at {DIST_DIR}")

    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    BUILD_DIR.mkdir(parents=True)

    # Stage resources + icons into build dir
    res_stage = BUILD_DIR / "res"
    shutil.copytree(ANDROID_DIR / "res", res_stage)
    generate_launcher_icons(res_stage)

    # 1. Compile Android resources with aapt2
    compiled_zip = BUILD_DIR / "compiled_res.zip"
    run([str(aapt2), "compile", "--dir", str(res_stage), "-o", str(compiled_zip)])

    # 2. Link base APK and generate R.java
    gen_dir = BUILD_DIR / "gen"
    gen_dir.mkdir()
    base_apk = BUILD_DIR / "base.apk"
    run(
        [
            str(aapt2),
            "link",
            "-o",
            str(base_apk),
            "-I",
            str(android_jar),
            "--manifest",
            str(ANDROID_DIR / "AndroidManifest.xml"),
            "--java",
            str(gen_dir),
            "--min-sdk-version",
            "26",
            "--target-sdk-version",
            "35",
            str(compiled_zip),
        ]
    )

    # 3. Compile Java sources -> class files (Java 8 bytecode for universal Android compatibility)
    classes_dir = BUILD_DIR / "classes"
    classes_dir.mkdir()
    java_files = [
        str(p)
        for p in list((ANDROID_DIR / "src").rglob("*.java")) + list(gen_dir.rglob("*.java"))
    ]
    run(
        [
            "javac",
            "--release",
            "8",
            "-encoding",
            "UTF-8",
            "-classpath",
            str(android_jar),
            "-d",
            str(classes_dir),
            *java_files,
        ]
    )

    # 4. Convert .class files -> classes.dex via d8
    dex_dir = BUILD_DIR / "dex"
    dex_dir.mkdir()
    class_files = [str(p) for p in classes_dir.rglob("*.class")]
    run(
        [
            str(d8),
            "--min-api",
            "26",
            "--lib",
            str(android_jar),
            "--output",
            str(dex_dir),
            *class_files,
        ]
    )
    classes_dex = dex_dir / "classes.dex"
    if not classes_dex.is_file():
        raise RuntimeError("d8 failed to produce classes.dex")

    # 5. Bundle classes.dex + dist/* into APK under assets/www/
    unsigned_apk = BUILD_DIR / "unsigned.apk"
    shutil.copy2(base_apk, unsigned_apk)
    bundled_count = 0
    with zipfile.ZipFile(unsigned_apk, "a", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.write(classes_dex, arcname="classes.dex", compress_type=zipfile.ZIP_STORED)
        for file_path in sorted(DIST_DIR.rglob("*")):
            if not file_path.is_file():
                continue
            rel = file_path.relative_to(DIST_DIR).as_posix()
            zf.write(file_path, arcname=f"assets/www/{rel}")
            bundled_count += 1
    print(f"[INFO] Bundled uncompressed classes.dex + {bundled_count} web assets into APK")

    # 6. Zipalign & sign APK (v1 + v2 + v3)
    aligned_apk = BUILD_DIR / "aligned.apk"
    run([str(zipalign), "-p", "-f", "4", str(unsigned_apk), str(aligned_apk)])

    keystore_path = ROOT / ".android-keystore" / "kaiserreich-release.p12"
    ensure_keystore(keystore_path)

    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    final_apk = RELEASE_DIR / output_name
    run(
        [
            str(apksigner),
            "sign",
            "--ks",
            str(keystore_path),
            "--ks-type",
            "PKCS12",
            "--ks-key-alias",
            "kaiserreich",
            "--ks-pass",
            "pass:kaiserreich1936",
            "--key-pass",
            "pass:kaiserreich1936",
            "--v1-signing-enabled",
            "true",
            "--v2-signing-enabled",
            "true",
            "--v3-signing-enabled",
            "true",
            "--out",
            str(final_apk),
            str(aligned_apk),
        ]
    )

    # 7. Verify signed APK alignment, signature & manifest badging
    run([str(zipalign), "-c", "-v", "4", str(final_apk)])
    run([str(apksigner), "verify", "--verbose", "--print-certs", str(final_apk)])
    run([str(aapt2), "dump", "badging", str(final_apk)])

    size_kb = final_apk.stat().st_size / 1024
    print(f"\n[SUCCESS] Built signed Android APK: {final_apk} ({size_kb:.1f} KB)")
    return final_apk


def main() -> int:
    parser = argparse.ArgumentParser(description="Build signed Android APK for Kaiserreich 1936 Europe")
    parser.add_argument("--skip-web-build", action="store_true", help="Reuse existing dist/ directory")
    parser.add_argument("--output", default=DEFAULT_APK_NAME, help="Output APK filename inside release/")
    args = parser.parse_args()

    build_apk(skip_web_build=args.skip_web_build, output_name=args.output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
