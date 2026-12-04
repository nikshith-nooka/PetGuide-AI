"""Step 1 - data collection. Downloads the three public datasets into ml/data/raw/.

    python ml/download_data.py

Sources (all public, no account or API key needed):
  breeds    timm/oxford-iiit-pet                  7,349 photos, 37 cat/dog breeds   CC BY-SA 4.0
  skin      sanjayS059/Pet_disease                387 photos, 4 skin classes        MIT
  symptoms  karenwky/pet-health-symptoms-dataset  2,000 sentences, 5 conditions     MIT (LLM-generated)
"""
from pathlib import Path

from huggingface_hub import snapshot_download

RAW = Path(__file__).parent / "data" / "raw"
SOURCES = {  # name: (repo, pinned commit) - pinned so a re-download gives the bytes in ml/data_manifest.json
    "breeds": ("timm/oxford-iiit-pet", "089695c834a7deb60505b7cc506672db1c31a6aa"),
    "skin": ("sanjayS059/Pet_disease", "69ccaf4da17a886d563c5a7263f65dcb742ce371"),
    "symptoms": ("karenwky/pet-health-symptoms-dataset", "601b30ed6a62606ca94b4f89fe981346d7a7ed01"),
}

if __name__ == "__main__":
    for name, (repo, rev) in SOURCES.items():
        path = snapshot_download(repo, repo_type="dataset", revision=rev, local_dir=RAW / name)
        files = [p for p in Path(path).rglob("*") if p.is_file() and ".cache" not in p.parts]
        print(f"{name:9s} {repo:40s} {len(files):4d} files  {sum(p.stat().st_size for p in files) / 1e6:7.1f} MB")
