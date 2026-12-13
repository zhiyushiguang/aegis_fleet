"""Verify Godot 4.8 PCK payloads, embedded Windows pack, music and source hashes."""
from __future__ import annotations

import hashlib
import json
import struct
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "verification" / "seabed-music-20261212" / "export-manifest.json"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pack(path: Path) -> dict:
    data = path.read_bytes()
    start = 0
    if data[:4] != b"GDPC":
        length, magic = struct.unpack_from("<QI", data, len(data) - 12)
        assert magic == 0x43504447, f"Missing embedded PCK footer in {path}"
        start = len(data) - 12 - length
    magic, version, major, minor, patch, flags, base, directory = struct.unpack_from("<6IQQ", data, start)
    assert magic == 0x43504447 and version == 4 and major == 4 and minor == 8
    assert not flags & 1, "Encrypted directory cannot be verified by this test"
    assert flags & 2, "Expected relative-offset v4 PCK"
    cursor = start + directory
    count = struct.unpack_from("<I", data, cursor)[0]
    cursor += 4
    entries = {}
    for _ in range(count):
        name_length = struct.unpack_from("<I", data, cursor)[0]
        cursor += 4
        name = data[cursor:cursor + name_length].decode("utf-8").rstrip("\0")
        cursor += name_length
        offset, size = struct.unpack_from("<QQ", data, cursor)
        cursor += 16
        digest = data[cursor:cursor + 16].hex()
        entry_flags = struct.unpack_from("<I", data, cursor + 16)[0]
        cursor += 20
        payload = data[start + base + offset:start + base + offset + size]
        assert len(payload) == size
        assert hashlib.md5(payload).hexdigest() == digest, f"PCK digest mismatch: {name}"
        entries[name] = {"bytes": size, "md5": digest, "flags": entry_flags}
    music = [name for name in entries if name.startswith(".godot/imported/deep-echo.wav-") and name.endswith(".sample")]
    assert len(music) == 1, f"Expected exactly one music payload, got {music}"
    assert entries[music[0]]["bytes"] > 8_000_000, "Expected full stereo PCM score"
    assert "assets/music/deep-echo.wav.import" in entries
    assert all(not name.startswith("evidence/") and not name.startswith("tests/") for name in entries)
    for source in ("audio", "world", "main", "hud", "mission"):
        assert f"scripts/{source}.gdc" in entries
    return {"path": str(path.relative_to(ROOT)), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "pck_start": start, "pack_version": version, "engine": f"{major}.{minor}.{patch}",
            "count": count, "music_payload": music[0], "entries": entries}


def main() -> None:
    web = pack(ROOT / "web" / "game.pck")
    windows = pack(ROOT / "desktop" / "深海回声.exe")
    for name, entry in web["entries"].items():
        if name in windows["entries"]:
            assert entry["md5"] == windows["entries"][name]["md5"], f"Different Web/Windows payload: {name}"
    assert web["music_payload"] == windows["music_payload"]
    wav = ROOT / "game" / "assets" / "music" / "deep-echo.wav"
    with wave.open(str(wav), "rb") as stream:
        music = {"path": str(wav.relative_to(ROOT)), "channels": stream.getnchannels(),
                 "sample_rate": stream.getframerate(), "sample_width": stream.getsampwidth(),
                 "frames": stream.getnframes(), "duration": stream.getnframes() / stream.getframerate(),
                 "sha256": sha256(wav)}
    assert music["channels"] == 2 and music["sample_width"] == 2 and music["sample_rate"] == 24000
    sources = [ROOT / "game" / "scripts" / f"{name}.gd" for name in ("world", "audio", "main", "hud", "mission")]
    sources += [ROOT / "game" / name for name in ("project.godot", "main.tscn", "export_presets.cfg")]
    artifacts = [ROOT / "web" / name for name in ("game.html", "game.js", "game.wasm", "game.audio.worklet.js", "game.audio.position.worklet.js")]
    result = {"result": "PASS", "music": music, "web": web, "windows": windows,
              "source_sha256": {str(path.relative_to(ROOT)): sha256(path) for path in sources},
              "artifact_sha256": {str(path.relative_to(ROOT)): sha256(path) for path in artifacts}}
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"PASS Web PCK: all {web['count']} entries match embedded hashes")
    print(f"PASS Windows embedded PCK: all {windows['count']} entries match embedded hashes")
    print(f"PASS both include {web['music_payload']} ({web['entries'][web['music_payload']]['bytes']} bytes)")
    print("PASS all common compiled scripts/resources match across Web and Windows")
    print("PASS old evidence and test fixtures excluded from both releases")
    print(f"PASS source WAV: {music['duration']:.6f}s stereo 16-bit PCM at {music['sample_rate']}Hz")
    print(f"PASS manifest written to {OUTPUT}")


if __name__ == "__main__":
    main()
