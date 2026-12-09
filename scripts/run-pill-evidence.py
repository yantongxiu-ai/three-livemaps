"""Run a fixed nearest-reference baseline on ePillID v1.0 photos."""

import csv
import hashlib
import io
import json
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image

PREFIX = "ePillID_data/"
IMAGE_PREFIX = PREFIX + "classification_data/"


def sha256_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def available_classes(archive):
    grouped = defaultdict(lambda: {"references": set(), "queries": set()})
    images = set(archive.namelist())
    with archive.open(PREFIX + "all_labels.csv") as stream:
        for row in csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")):
            image_path = IMAGE_PREFIX + row["image_path"]
            if row["is_front"] == "True" and image_path in images:
                key = "references" if row["is_ref"] == "True" else "queries"
                grouped[row["pilltype_id"]][key].add(image_path)
    return [item for item in sorted(grouped.items())
            if item[1]["references"] and len(item[1]["queries"]) >= 4]


def read_features(archive, member):
    content = archive.read(member)
    with Image.open(io.BytesIO(content)) as image:
        thumbnail = image.convert("RGB").resize((24, 24), Image.Resampling.LANCZOS)
        return hashlib.sha256(content).hexdigest(), {
            "rgb": np.asarray(thumbnail, dtype=np.float64) / 255,
            "gray": np.asarray(thumbnail.convert("L"), dtype=np.float64) / 255,
        }


def run(archive_path):
    with ZipFile(archive_path) as archive:
        classes = available_classes(archive)[:8]
        assert len(classes) == 8, "The archive must contain eight eligible classes."
        labels = {source_id: f"P{index + 1:02}" for index, (source_id, _) in enumerate(classes)}
        references = []
        reference_hashes = set()
        for source_id, records in classes[:6]:
            member = sorted(records["references"])[0]
            sha, features = read_features(archive, member)
            reference_hashes.add(sha)
            references.append((dict(label=labels[source_id], sourceId=source_id, member=member, sha256=sha), features))
        samples = []
        query_hashes = set()
        for index, (source_id, records) in enumerate(classes):
            for member in sorted(records["queries"])[:4 if index < 6 else 2]:
                sha, features = read_features(archive, member)
                if sha in reference_hashes or sha in query_hashes:
                    raise ValueError(f"Duplicate reference or query file: {member}")
                query_hashes.add(sha)
                predictions = {}
                for mode, feature in features.items():
                    ranking = sorted(
                        (float(np.mean((feature - ref_features[mode]) ** 2)), ref["label"])
                        for ref, ref_features in references
                    )
                    predictions[mode] = [dict(label=label, distance=round(distance, 8))
                                         for distance, label in ranking[:3]]
                samples.append(dict(label=labels[source_id], sourceId=source_id, inGallery=index < 6,
                                    member=member, sha256=sha, predictions=predictions))
    return dict(archiveSha256=sha256_file(archive_path),
                references=[ref for ref, _ in references], samples=samples)


if __name__ == "__main__":
    print(json.dumps(run(Path(sys.argv[1])), ensure_ascii=False, indent=2))
