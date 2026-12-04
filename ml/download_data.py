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
SOURCES = {
    "breeds": "timm/oxford-iiit-pet",
    "skin": "sanjayS059/Pet_disease",
    "symptoms": "karenwky/pet-health-symptoms-dataset",
}

if __name__ == "__main__":
    for name, repo in SOURCES.items():
        path = snapshot_download(repo, repo_type="dataset", local_dir=RAW / name)
        files = [p for p in Path(path).rglob("*") if p.is_file() and ".cache" not in p.parts]
        print(f"{name:9s} {repo:40s} {len(files):4d} files  {sum(p.stat().st_size for p in files) / 1e6:7.1f} MB")
