# Licences and credits

Where the code, models, text, fonts and media come from, and their licences. [Back to the README](../README.md)

- **Code:** [MIT](../LICENSE).
- **Models** (`public/models/`), with full terms in [LICENSE-DATA.md](../LICENSE-DATA.md) and provenance in
  [ml/DATASETS.md](../ml/DATASETS.md):
  - breed recognition: trained on the Oxford-IIIT Pet dataset (Parkhi, Vedaldi, Zisserman and Jawahar, "Cats and
    Dogs", CVPR 2012) with DINOv2 weights (Apache 2.0); the model files are shared under CC BY-SA 4.0;
  - skin check: trained on the sanjayS059/Pet_disease dataset (card says MIT; mixed provenance, research and demo use)
    with DINOv2 weights (Apache 2.0);
  - symptom checker: trained on karenwky/pet-health-symptoms-dataset (MIT, text written by a language model).
- **Breed notes** (`data/breeds.ts`): summarised for this app from breed-club and veterinary breed-health references
  (AKC, The Kennel Club, CFA/TICA, UFAW genetic welfare pages). Typical ranges only.
- **Care notes** (`data/vetKnowledge.ts`): written for this app from widely published veterinary owner guidance (AVMA,
  WSAVA, ASPCA, RSPCA). The pet library profiles came with the original version of the app; their source isn't recorded.
- **Fonts:** IBM Plex Sans, IBM Plex Mono and Plus Jakarta Sans, bundled through Fontsource (SIL Open
  Font License).
- **Photos and video** (`public/media/`):

| File | Source | Author | Licence |
|---|---|---|---|
| `welcome.mp4`, `welcome-poster.jpg` | [Puppy Dogs on Grass](https://www.pexels.com/video/puppy-dogs-on-grass-11534028/) (Pexels, 4K original). First 16 seconds, re-encoded to H.264 at 2560×1440 with no audio; the poster is its first frame. | Pexels contributor | [Pexels License](https://www.pexels.com/license/) |
| `collage-parrot.jpg` | [Ara ararauna portrait Rhodes](https://commons.wikimedia.org/wiki/File:Ara_ararauna_portrait_Rhodes.jpg) (Wikimedia Commons), resized to 1280 px | Jebulon | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `collage-dog.jpg`, `collage-cat.jpg`, `collage-rabbit.jpg` | [Pexels](https://www.pexels.com/) photos 1108099, 45201 and 4001296, resized. Also used in onboarding and in the tests | Pexels contributors | [Pexels licence](https://www.pexels.com/license/) |

The screenshots in `docs/screenshots/` are of this app with made-up sample pets.
