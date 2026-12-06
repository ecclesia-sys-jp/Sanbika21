#!/usr/bin/env python3
"""midi/ フォルダの MIDI ファイルを数えて、一覧ファイル midi/index.json を作り直す。

使い方（リポジトリの一番上のフォルダで実行）:
    python3 scripts/make_midi_index.py

GitHub Actions（.github/workflows/pages.yml）が、サイトを公開するたびに自動で実行します。
リポジトリ内の midi/index.json は、パソコンで試すときの控えです（公開時に作り直されます）。
ファイル名の決まり:
    001.mid    … 本編（番号は3桁）
    001_a.mid  … アーメン
    039-1.mid  … 枝番のある曲
"""
import json
import re
from pathlib import Path

MIDI_DIR = Path(__file__).resolve().parent.parent / "midi"
NAME = re.compile(r"^\d{3}(-\d{1,2})?(_a)?\.mid$")


def main() -> None:
    files = sorted(p.name for p in MIDI_DIR.glob("*.mid") if NAME.match(p.name))
    skipped = sorted(p.name for p in MIDI_DIR.glob("*.mid") if not NAME.match(p.name))
    data = {"version": 1, "files": files}
    out = MIDI_DIR / "index.json"
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{out}: {len(files)} 件")
    if skipped:
        print("名前の決まりに合わないため一覧に入れなかったファイル:", ", ".join(skipped))


if __name__ == "__main__":
    main()
