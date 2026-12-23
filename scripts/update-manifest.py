"""Write latest.json, which installed copies read to find and verify an update."""

import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = "https://github.com/kainpl/inkwell/releases/download"
# Update targets and the signed package that each of them installs.
PACKAGES = {
    "windows-x86_64": "windows-x64-setup.exe",
    "linux-x86_64-appimage": "linux-x64.AppImage",
    "linux-x86_64-deb": "linux-x64.deb",
    "darwin-x86_64": "macos-universal.app.tar.gz",
    "darwin-aarch64": "macos-universal.app.tar.gz",
}


def summary(notes):
    """Return the first paragraph as plain text for the update notice."""
    paragraph = " ".join(notes.strip().split("\n\n")[0].split())
    paragraph = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", paragraph)
    return re.sub(r"[*`]", "", paragraph)


def manifest(version, release, notes):
    platforms = {}
    for target, suffix in PACKAGES.items():
        name = f"Inkwell-{version}-{suffix}"
        signature = release / f"{name}.sig"
        if not (release / name).is_file() or not signature.is_file():
            raise SystemExit(f"Missing package or signature: {name}")
        platforms[target] = {
            "signature": signature.read_text(encoding="utf-8").strip(),
            "url": f"{DOWNLOADS}/v{version}/{name}",
        }
    return {
        "version": version,
        "notes": summary(notes),
        "pub_date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "platforms": platforms,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("release", type=Path)
    args = parser.parse_args()
    notes = ROOT / ".github" / "release-notes" / f"v{args.version}.md"
    result = manifest(args.version, args.release, notes.read_text(encoding="utf-8"))
    (args.release / "latest.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
