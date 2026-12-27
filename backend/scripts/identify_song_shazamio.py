"""
Doer OS - Open-Source Local Audio Fingerprinting Helper (shazamio)
Zero API keys required. Reads a temp audio file path from argv[1] and prints
one JSON object to stdout for backend/src/routes/mediaRoutes.js.
"""

import asyncio
import json
import sys
from pathlib import Path


async def main() -> int:
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "provider": "shazamio", "message": "Missing audio file path."}))
        return 1

    audio_path = Path(sys.argv[1])
    if not audio_path.is_file() or audio_path.stat().st_size < 128:
        print(json.dumps({"ok": False, "provider": "shazamio", "message": "Audio clip is empty or too short."}))
        return 1

    try:
        from shazamio import Shazam
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "provider": "shazamio",
            "message": f"shazamio is not installed in Python: {exc}",
        }))
        return 1

    try:
        shazam = Shazam()
        raw = await shazam.recognize(str(audio_path))
        track = raw.get("track") if isinstance(raw, dict) else None
        if not track or not track.get("title"):
            print(json.dumps({
                "ok": False,
                "provider": "shazamio",
                "message": "No song match heard. Hold closer to the speaker for 6 seconds and try again.",
            }))
            return 0

        album = ""
        release_date = ""
        for section in track.get("sections") or []:
            if isinstance(section, dict) and section.get("type") == "SONG":
                for meta in section.get("metadata") or []:
                    if not isinstance(meta, dict):
                        continue
                    title_key = str(meta.get("title") or "").lower()
                    if title_key == "album" and not album:
                        album = str(meta.get("text") or "")
                    elif title_key == "released" and not release_date:
                        release_date = str(meta.get("text") or "")

        images = track.get("images") or {}
        cover_url = str(
            images.get("coverarthq")
            or images.get("coverart")
            or images.get("background")
            or ""
        )

        print(json.dumps({
            "ok": True,
            "provider": "shazamio",
            "match": {
                "title": str(track.get("title") or ""),
                "artist": str(track.get("subtitle") or ""),
                "album": album,
                "releaseDate": release_date,
                "coverUrl": cover_url,
                "shazamUrl": str(track.get("url") or ""),
            },
        }))
        return 0
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "provider": "shazamio",
            "message": f"Audio fingerprint lookup failed: {exc}",
        }))
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
