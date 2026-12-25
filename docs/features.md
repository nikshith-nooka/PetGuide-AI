# Features and screens

Every feature and screen in PetGuide, with the rules behind the care plan and the alerts. [Back to the README](../README.md)

![PetGuide AI: your pet's care in one place, kept on your device](banner.svg)

## Features

| Feature | What you get |
|---|---|
| Profile and records | Medicines with dose times, vaccinations, vet visits, meals and a weight chart that gently flags a fast change |
| Care plan | Flea and worm prevention, teeth, coat, nails, exercise and check-ups, each with the reason and the care note it comes from; add any item to your reminders in one tap |
| Reminders and notifications | Overdue, today and coming up, with snooze |
| Symptom checker | Describe what you notice in your own words. Emergency warning signs are checked first, then home care, a vet visit soon or a vet now. "Not vomiting" is understood; when in doubt it errs towards the vet. English only, and it says so when it can't read a description |
| Photo checks | Your dog's or cat's breed from a photo, or a skin problem, on your device |
| Vet assistant and care guides | Everyday questions answered from built-in care notes, with the note shown |
| Help with PetGuide | Questions about the app itself (Settings), answered from its own help text, offline, with a *Report a problem* link |
| Breed explorer | 58 dog and cat breeds to filter, compare and match to yours |
| Lost-pet poster | Made from your pet's profile, with only the contact details you choose; print, save or share it |
| Nutrition, grooming, vet finder | Daily portions, step-by-step grooming and links to vets near you |
| No accounts | Several pets per browser, all kept on the device; *Your data* shows what's stored and deletes it all. Light and dark themes, and it installs like an app |

## Screenshots

All screenshots show the clearly labelled sample pet "Biscuit (sample)" (*Load a sample pet* on the pet profile), whose details are made up.

| Desktop | Phone |
|---|---|
| ![Care plan with reasons and quoted care notes](screenshots/desktop-light-care-plan.webp) | ![Home screen on a phone](screenshots/phone-light-dashboard.webp) |
| ![Symptom checker with an emergency result telling the owner to go to a vet now](screenshots/desktop-light-symptom-checker.webp) | ![Symptom checker on a phone, with an emergency result](screenshots/phone-light-symptom-checker.webp) |
| ![Pet profile with the weight chart](screenshots/desktop-light-pet-profile.webp) | ![Reminders on a phone](screenshots/phone-light-reminders.webp) |
| ![Breed explorer with breeds like the sample beagle](screenshots/desktop-light-breeds.webp) | ![Your data on a phone](screenshots/phone-light-your-data.webp) |
| ![Health records](screenshots/desktop-light-health-log.webp) | ![Home screen on a phone, dark theme](screenshots/phone-dark-dashboard.webp) |
| ![Home screen, dark theme](screenshots/desktop-dark-dashboard.webp) | ![Care plan on a phone, dark theme](screenshots/phone-dark-care-plan.webp) |
| ![Vet assistant answering which foods are toxic, dark theme](screenshots/desktop-dark-vet-assistant.webp) | ![Notifications, dark theme](screenshots/desktop-dark-notifications.webp) |

## Screens

| Screen | Path | What happens |
|---|---|---|
| Welcome | `/` | The intro video the first time, then straight into the app (there are no accounts) |
| Add a pet | `/add-pet` | Short onboarding: name and species, then breed (typed, or found from a photo), age, weight, care needs. Every step after the name can be skipped and edited later |
| Home | `/dashboard` | The pet's ID tag, my pets, quick actions, today's care, the top of the care plan, recent updates, what's coming up and recent activity |
| Care plan | `/care-plan` | Routines for this pet, each with the reason and the care note or breed note it comes from. Add one to reminders or set it aside; see what PetGuide knows about the pet and reset it |
| Pet profile | `/pet-profile` | Details, photo, activity level and care needs, weight log with a chart and a gentle flag on fast change, breed facts, care history, backup and remove |
| Health records | `/health-log` | Medications (with dose times), vaccinations, vet visits and meals |
| Reminders | `/reminders` | One-off or repeating reminders, plus everything currently due |
| Vets and appointments | `/vet-finder` | Upcoming vet appointments you enter, saved clinics, emergency steps and map-search links (the one part that needs internet) |
| Symptom checker | `/symptom-checker` | Describe symptoms in your own words; PetGuide matches them against hundreds of example descriptions and checks for emergency warning signs to give an urgency level. Saying a sign is absent ("not vomiting") is understood, but when in doubt it still escalates. The pet's age is taken into account |
| Skin scanner | `/skin-scanner` | Photo check for common skin conditions with top-3 confidence; low-confidence results are labelled unsure |
| Vet assistant | `/vet-assistant` | Searches a built-in set of care notes (diet, grooming, toxic foods, training), understands everyday words and ranks notes for the pet's species |
| Nutrition | `/nutrition-planner` | Daily calories (RER x life-stage factor) and portions, prefilled from the profile |
| Grooming | `/grooming-guides` | Step-by-step guides for the pet's coat type |
| Lost and found | `/lost-and-found` | Poster built from the profile (photo, name, breed, markings, last seen). You pick which contact details go on it; print it, save it as an image or share it. Nothing is sent anywhere |
| Breed explorer | `/breeds` | 58 dog and cat breeds: search and filter by species, size, coat, energy and care needs, details with the sentence each fact comes from, compare up to 3, and breeds like yours. What the notes don't say shows as missing |
| Care guides | `/care-guides` | The care notes by topic (nutrition, grooming, dental, parasites, vaccinations, behaviour, senior care, first aid) and species, each linked to related care-plan items and the vet assistant |
| Pet library | `/pet-library` | Care profiles for 66 species and breeds |
| Notifications | `/notifications` | Everything for all your pets, grouped into overdue, today and coming up, with mark done and snooze; then what changed recently |
| Settings | `/settings` | Light / dark / device theme, notification permission, offline downloads and storage |
| Your data | `/your-data` | How many pets and records are kept in this browser; download a backup, restore one, or delete everything |
| Data and models | `/data-and-model` | Test accuracy of each model and the labels you've corrected, exportable for retraining |

The app never diagnoses. Every health screen says it is general information, and the symptom checker and skin scanner list the signs that mean "go to a vet now".

## No accounts, and onboarding

- There is no sign-in and no password. Everything is kept in one database in this browser (`petguide`), with as many pets as you like. **The data is not encrypted**: anyone using this browser, or able to open its storage, can read it. See [docs/security.md](security.md).
- Until December 2026 PetGuide had local accounts. A browser that still has them gets every account's pets moved into the one database on its next visit, then the account databases and their password hashes are deleted (`foldOldAccounts` in `lib/db.ts`, tested in `scripts/check.ts`). If a move fails, nothing is deleted.
- *Your data* (`/your-data`) lists what's stored and has backup, restore and *Delete all my data*.
- What you enter in onboarding is used: life stage and activity set the nutrition defaults, care needs and breed pick the care recommendations, age adds a warning sign in the symptom checker for very young and old pets (`lib/personalize.ts`, tested in `scripts/check.ts`).

## Care plan

`lib/carePlan.ts` builds each pet's plan from its species, breed, age, weights, care needs, records and reminders: vaccination gaps and overdue boosters, flea, tick and worm prevention, tooth brushing, coat care for the breed's coat type, nail trims, exercise, check-ups (twice a year for seniors) and weigh-ins.

- **Every item says why** ("Because Luna is a 14-year-old Persian cat…") **and where the advice comes from**: a sentence quoted word for word from the built-in care notes (`data/vetKnowledge.ts`), or the breed notes in `data/breeds.ts`. A test builds the plan for every breed and life stage and fails if any citation no longer matches its note.
- **Add reminder** creates a real reminder; **Not for us** hides the item. A matching reminder you already have marks an item as in place.
- **It learns from you.** An overdue reminder in an area moves that area up; three or more completed reminders move it down. *What PetGuide knows about <pet>* lists what the plan was built from, what you added and what you hid, with a reset.
- The answers are stored per pet in the `carePrefs` table, so they are in backups and removed by *Delete all my data* and when the pet is removed.
- There is no healthy-weight band on the weight chart: the breed notes in the repository don't include weight ranges, and PetGuide doesn't invent them.

## Alerts

Alert rules are pure functions in `lib/alerts.ts`, tested with fixed dates. They run when the app opens and every minute while it is open:

- a medication dose or reminder is due (overdue after an hour)
- a vaccination is due within 14 days or overdue
- weight changed by more than 10% within 30 days, or by more than 2% a week over at least two weeks (faster than the slow loss the care notes recommend)
- no weight logged for 30 days
- the same symptom category came up 3 or more times in 7 days
- an Emergency result in the last 24 hours shows a red banner with the saved vet's phone number

Repeating reminders can be daily, weekly, monthly, every 3 months (adult deworming) or yearly.

Alerts appear in the bell, as a toast, on the dashboard's Today card, in the notifications centre (overdue, today, coming up; snooze for an hour or until 9:00, labelled "Today 9:00" when it's after midnight and before 9, except emergencies) and, if you allow it, as a browser notification when the tab is in the background. **Notifications only fire while PetGuide is open in a tab.** There is no server, so nothing can wake the app when it's closed.
