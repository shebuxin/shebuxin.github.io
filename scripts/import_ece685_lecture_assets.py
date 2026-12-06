#!/usr/bin/env python3
"""Copy released student PDFs without changes and render their pages for the web.

Usage: python scripts/import_ece685_lecture_assets.py /path/to/ECE685_Course_Package_v2
Requires Poppler, Pillow and pypdf. Never imports narration or instructor files.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image
from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--lecture", action="append", help="Import only these live lecture IDs, preserving other frozen assets.")
    args = parser.parse_args()
    manifest = json.loads((ROOT / "_data/ece685.json").read_text())
    metadata_path = ROOT / "_data/ece685_slides.json"
    result = json.loads(metadata_path.read_text()) if args.lecture else {}
    allowed = {row['id'] for row in manifest['lectures'] if row['status'] == 'live'}
    if args.lecture and set(args.lecture) - allowed:
        parser.error('Only live lectures can be imported')
    for lecture in manifest["lectures"]:
        if lecture["status"] != "live":
            continue
        if args.lecture and lecture['id'] not in args.lecture:
            continue
        source_root = args.package / "01_lectures"
        folder = ROOT / "assets/slides/ece685" / lecture["id"].lower()
        folder.mkdir(parents=True, exist_ok=True)
        destination = folder / lecture["source_file"]
        if lecture.get("slide_sources"):
            writer = PdfWriter()
            for item in lecture["slide_sources"]:
                reader = PdfReader(source_root / item["directory"] / item["file"])
                for number in item["pages"]:
                    writer.add_page(reader.pages[number - 1])
            writer.add_metadata({"/Title": lecture["title"]["en"]})
            writer.write(destination)
        else:
            shutil.copyfile(source_root / lecture["source_directory"] / lecture["source_file"], destination)
        digest = hashlib.sha256(destination.read_bytes()).hexdigest()
        reader = PdfReader(destination)
        pages = []
        with tempfile.TemporaryDirectory(prefix="ece685-slides-") as temp:
            subprocess.run(["pdftoppm", "-png", "-scale-to", str(args.width), str(destination), str(Path(temp) / "page")], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            rendered = sorted(Path(temp).glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
            if len(rendered) != len(reader.pages):
                raise ValueError(f"Page-count mismatch for {lecture['id']}")
            for index, path in enumerate(rendered):
                name = f"page-{index+1:03d}.webp"
                with Image.open(path) as image:
                    image.convert("RGB").save(folder / name, "WEBP", quality=88, method=4)
                    width, height = image.size
                pages.append({"src": f"/assets/slides/ece685/{lecture['id'].lower()}/{name}",
                              "text": reader.pages[index].extract_text() or ""})
        text_path = folder / "pages.json"
        text_path.write_text(json.dumps(pages, ensure_ascii=False) + "\n")
        expected_pages = {Path(page["src"]).name for page in pages}
        for old_page in folder.glob("page-[0-9][0-9][0-9].webp"):
            if old_page.name not in expected_pages:
                old_page.unlink()
        result[lecture["id"]] = {"pdf": "/" + str(destination.relative_to(ROOT)),
                                  "sha256": digest, "page_count": len(pages),
                                  "width": width, "height": height,
                                  "first_page": pages[0]["src"],
                                  "pages_json": "/" + str(text_path.relative_to(ROOT)),
                                  "source": f"01_lectures/{lecture['source_directory']}/{lecture['source_file']}"}
        if lecture.get("slide_sources"):
            result[lecture["id"]]["source"] = lecture["slide_sources"]
        print(f"{lecture['id']}: {len(pages)} pages copied and rendered", flush=True)
    metadata_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
