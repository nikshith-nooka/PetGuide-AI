// Curated, general pet-care notes for the offline retrieval assistant (lib/retrieval.ts).
// Written for this app from widely published veterinary guidance (AVMA, WSAVA, ASPCA, RSPCA owner leaflets).
// General information only - not a diagnosis. `keywords` adds synonyms people actually type.

export interface KnowledgeDoc {
  topic: string;
  keywords: string;
  text: string;
}

export const VET_KNOWLEDGE: KnowledgeDoc[] = [
  {
    topic: 'Emergency warning signs',
    keywords: 'emergency urgent er when to go to vet immediately danger serious',
    text: 'Go to a vet or emergency clinic immediately for: difficulty breathing, blue/pale gums, collapse, a seizure, suspected poisoning, a swollen tight belly with unproductive retching (bloat), heavy bleeding, being hit by a car, straining to urinate without producing urine (especially male cats), vomiting blood, heatstroke, or severe pain. Call ahead so the team can prepare.',
  },
  {
    topic: 'Toxic foods for dogs',
    keywords: 'bad safe ok okay poison poisonous dangerous chocolate xylitol grapes raisins onion garlic macadamia can dogs eat',
    text: 'Foods that are toxic to dogs include chocolate and cocoa (theobromine), xylitol (sugar-free gum, sweets, some peanut butters), grapes and raisins (kidney damage), onions, garlic, leeks and chives, macadamia nuts, alcohol, raw yeast dough, and caffeine. Cooked bones can splinter. If your dog has eaten any of these, contact a vet or a pet poison helpline straight away - do not wait for symptoms and do not make your dog vomit unless a vet tells you to.',
  },
  {
    topic: 'Toxic foods and plants for cats',
    keywords: 'bad safe ok okay poison poisonous lily lilies cat toxic plants onion garlic paracetamol essential oils can cats eat',
    text: 'Lilies (Lilium and Hemerocallis species) are extremely dangerous to cats: licking pollen or drinking vase water can cause kidney failure. Onions, garlic, chocolate, grapes, alcohol and xylitol are also toxic. Never give cats paracetamol (acetaminophen) or dog flea treatments containing permethrin. Many essential oils are harmful to cats. Any suspected exposure is an emergency.',
  },
  {
    topic: 'Feeding an adult dog',
    keywords: 'diet food how much feed dog kibble meals per day portion',
    text: 'Most adult dogs do well on two measured meals a day of a complete and balanced commercial diet. Use the feeding guide on the bag as a starting point, then adjust to body condition: you should be able to feel the ribs easily under a thin layer of fat and see a waist from above. Treats should be under 10% of daily calories. The Nutrition Planner in this app calculates a calorie target from weight and life stage.',
  },
  {
    topic: 'Feeding puppies',
    keywords: 'puppy food growth feeding schedule how often feed puppy large breed',
    text: 'Puppies need a diet labelled for growth (or "all life stages"). Feed 3-4 small meals a day until about 4-6 months, then 2-3. Large and giant breed puppies should eat a large-breed puppy food with controlled calcium and energy to reduce the risk of developmental joint problems; avoid letting them get chubby. Switch to adult food around 12 months for most breeds (later for giant breeds).',
  },
  {
    topic: 'Feeding cats',
    keywords: 'cat diet food kitten wet dry how much feed cat meals taurine',
    text: 'Cats are obligate carnivores and need a complete cat food (dog food lacks taurine). Many cats do best on several small meals a day; wet food helps water intake. Kittens need growth food and 3-4 meals a day. Avoid free-feeding calorie-dense dry food to indoor cats prone to weight gain. A cat that stops eating for more than 24-48 hours needs a vet - cats can develop fatty liver disease quickly.',
  },
  {
    topic: 'Changing food',
    keywords: 'switch transition new food change diet upset stomach',
    text: 'Change foods gradually over 7-10 days: start with about 25% new food mixed with 75% old, then 50/50, then 75/25, then all new. Sudden changes often cause vomiting or diarrhoea. If your pet has a sensitive stomach, go even slower.',
  },
  {
    topic: 'Overweight pets and weight loss',
    keywords: 'obese obesity fat overweight diet lose weight body condition',
    text: 'Over half of pet dogs and cats are overweight, which shortens life and worsens arthritis and diabetes. Weigh your pet, measure every meal with a scale or cup, count treats, and aim for a slow loss of about 1-2% of body weight per week. Cats must never be crash-dieted. Ask your vet to set a target weight; the Nutrition Planner can estimate calories for weight loss.',
  },
  {
    topic: 'Water and hydration',
    keywords: 'water drink drinking thirsty how much water dehydration',
    text: 'Fresh water should always be available. As a rough guide, dogs and cats drink about 50 ml per kg of body weight per day, more in hot weather, after exercise, or on a dry diet. Water fountains and wet food help cats drink more. A sudden large increase in thirst or urination can be a sign of kidney disease, diabetes or hormonal disease and is worth a vet check.',
  },
  {
    topic: 'Vaccinations for dogs',
    keywords: 'vaccine vaccination shots booster parvo distemper rabies puppy jabs',
    text: 'Core dog vaccines protect against distemper, canine adenovirus (hepatitis), parvovirus and, where required, rabies. Puppies usually get a series of injections from 6-8 weeks to 16 weeks, a booster around one year, then boosters every 1-3 years depending on the vaccine. Non-core vaccines (leptospirosis, kennel cough, Lyme) depend on where you live and your dog\'s lifestyle - ask your vet.',
  },
  {
    topic: 'Vaccinations for cats',
    keywords: 'cat vaccine vaccination shots booster kitten feline leukemia rabies',
    text: 'Core cat vaccines protect against feline panleukopenia, herpesvirus and calicivirus (cat flu), and rabies where required. Kittens start at 6-8 weeks with boosters every 3-4 weeks until 16 weeks. Feline leukaemia (FeLV) vaccination is recommended for kittens and for cats that go outdoors.',
  },
  {
    topic: 'Fleas and ticks',
    keywords: 'flea fleas tick ticks prevention itching flea treatment spot on collar',
    text: 'Use a vet-recommended flea and tick preventive all year in most climates. Treat every pet in the home and wash bedding hot, because most of the flea population lives in the environment as eggs and larvae. Never use dog products on cats - permethrin is toxic to them. Remove ticks with a tick hook by twisting gently; do not burn or squeeze them.',
  },
  {
    topic: 'Worms and deworming',
    keywords: 'worms deworm deworming roundworm tapeworm rice grains scooting stool',
    text: 'Puppies and kittens are commonly born with or acquire roundworms and need deworming every 2 weeks early on, then monthly until 6 months. Adults are typically dewormed every 3 months or based on regular stool tests, depending on lifestyle and local risk. Tapeworm segments look like rice grains near the bottom and come from fleas, so treat fleas too.',
  },
  {
    topic: 'Heartworm',
    keywords: 'heartworm mosquito prevention test',
    text: 'Heartworm is spread by mosquitoes and is common in warm regions. Prevention (monthly tablets, topicals or an injection) is far safer and cheaper than treatment. Dogs should be tested before starting prevention and usually yearly. Cats can be infected too and there is no approved treatment for cats, so prevention matters where heartworm is present.',
  },
  {
    topic: 'Dental care',
    keywords: 'teeth tooth brushing dental bad breath tartar gums',
    text: 'Daily tooth brushing with a pet toothpaste (never human toothpaste - it may contain xylitol or fluoride) is the most effective home dental care. Start slowly, letting your pet lick the paste, then brush the outer surfaces of the back teeth. Dental chews with a VOHC seal help. Bad breath, red gums, drooling or dropping food suggest dental disease and need a vet check.',
  },
  {
    topic: 'Nail trimming',
    keywords: 'nails claws trim clip cut quick how often nail',
    text: 'Trim nails every 3-6 weeks, or when you hear clicking on hard floors. Cut small slivers at a time and stop before the pink quick (in dark nails, stop when you see a dark dot in the centre of the cut surface). If you nick the quick, press styptic powder or cornflour on it. Reward generously. Cats need only the sharp tip removed.',
  },
  {
    topic: 'Bathing',
    keywords: 'bath bathe wash shampoo how often bath smell',
    text: 'Most dogs need a bath only every 1-3 months, or when dirty. Use a pet shampoo (human shampoo has the wrong pH), lukewarm water, rinse thoroughly and dry well, especially skin folds and ears. Over-bathing can dry the skin. Most cats groom themselves and rarely need baths unless elderly, overweight or very dirty.',
  },
  {
    topic: 'Brushing and shedding',
    keywords: 'brush brushing shedding coat mats matting fur hair undercoat',
    text: 'Brushing removes loose hair, spreads skin oils and prevents mats. Short coats need a weekly rubber-brush session; double coats (huskies, shepherds, Samoyeds) need an undercoat rake or slicker several times a week and daily during seasonal shedding; long and silky coats need daily combing to the skin. Never shave double-coated breeds - the coat insulates against heat as well as cold.',
  },
  {
    topic: 'Ear cleaning',
    keywords: 'ears ear clean cleaning wax infection smell floppy ears',
    text: 'Check ears weekly. Clean only when dirty, using a vet ear cleaner: fill the canal, massage the base for 20-30 seconds, let your pet shake, then wipe the outer ear with cotton wool. Never push cotton buds into the canal. Redness, odour, dark discharge, head shaking or pain mean a possible infection that needs a vet to examine the ear first.',
  },
  {
    topic: 'Exercise needs',
    keywords: 'exercise walk walks how much exercise energy play bored',
    text: 'Exercise needs vary by breed and age: many working and sporting breeds need 1-2 hours of activity a day, while toy and brachycephalic (flat-faced) breeds need shorter, gentler walks, avoiding heat. Mental exercise such as sniffing walks, food puzzles and training counts too. Indoor cats benefit from two or three short play sessions daily with wand toys.',
  },
  {
    topic: 'House training a puppy',
    keywords: 'potty toilet house training housebreaking accidents pee indoors',
    text: 'Take your puppy outside after waking, after meals, after play and every 1-2 hours. Go to the same spot, wait calmly, and reward within 2 seconds of finishing. Supervise indoors or use a crate or pen when you can\'t watch. Clean accidents with an enzymatic cleaner and never punish - it teaches the puppy to hide when toileting.',
  },
  {
    topic: 'Crate training',
    keywords: 'crate kennel training whining den',
    text: 'Make the crate a pleasant den: leave the door open with a soft bed and treats inside, feed meals in it, and build up time with the door closed gradually while you are nearby. Never use it as punishment. Adult dogs should not be crated for more than a few hours at a time during the day.',
  },
  {
    topic: 'Leash pulling and basic training',
    keywords: 'pulling leash lead walk training sit stay recall come obedience',
    text: 'Use reward-based training: mark the behaviour you want and reward it immediately. For leash pulling, stop when the leash goes tight and reward when your dog is by your side. Practise recall in low-distraction places first with high-value treats. Keep sessions short (5 minutes) and frequent. Punishment-based tools increase fear and aggression.',
  },
  {
    topic: 'Separation anxiety',
    keywords: 'separation anxiety barking alone howling destructive when left home alone',
    text: 'Signs include howling, destruction near doors, or toileting only when left alone. Build tolerance with very short absences that your dog can handle calmly, then lengthen them slowly. Give a food toy when you leave, exercise beforehand, and keep departures low-key. Severe cases improve much faster with a vet or certified behaviourist, sometimes with medication.',
  },
  {
    topic: 'Litter box problems',
    keywords: 'litter box tray peeing outside urinating house soiling cat toilet',
    text: 'Provide one litter box per cat plus one, in quiet places, scooped daily, with unscented clumping litter. Cats that start urinating outside the box may have cystitis, urinary crystals or stress, so see a vet first. A male cat straining in the box and producing little or no urine is an emergency - a urethral blockage can be fatal within a day or two.',
  },
  {
    topic: 'Scratching furniture',
    keywords: 'cat scratching furniture sofa scratching post claws declaw',
    text: 'Scratching is normal cat behaviour. Offer sturdy, tall scratching posts and horizontal scratchers near the furniture they target and near sleeping spots, reward use, and make the furniture less appealing temporarily with double-sided tape. Regular nail trims help. Declawing is an amputation and is banned or discouraged in many countries.',
  },
  {
    topic: 'Spaying and neutering',
    keywords: 'spay neuter castrate desex fix sterilise when age',
    text: 'Neutering prevents unwanted litters and reduces some cancers and infections (such as pyometra in females). Cats are commonly neutered around 4-6 months. For dogs the best age depends on breed and size - some large breeds may benefit from waiting until growth plates close - so discuss timing with your vet. Neutered pets need fewer calories, so adjust portions afterwards.',
  },
  {
    topic: 'Senior pet care',
    keywords: 'old senior elderly aging arthritis stiff older pet checkups',
    text: 'Dogs are generally senior from about 7 years (earlier for giant breeds) and cats from about 10. Twice-yearly check-ups with blood and urine tests catch kidney disease, thyroid disease, diabetes and dental problems early. Watch for stiffness, weight changes, drinking more, confusion or night waking. Ramps, non-slip rugs and soft beds help arthritic pets.',
  },
  {
    topic: 'Hot weather and heatstroke',
    keywords: 'heat hot summer heatstroke overheating panting car',
    text: 'Never leave a pet in a parked car, even with windows open. Walk dogs in the cool early morning or evening, test pavement with the back of your hand, and provide shade and water. Flat-faced breeds overheat quickly. Heatstroke signs are heavy panting, drooling, weakness, vomiting and collapse: move to shade, cool with tepid (not ice-cold) water and go to a vet immediately.',
  },
  {
    topic: 'Cold weather',
    keywords: 'cold winter snow freezing coat antifreeze salt paws',
    text: 'Short-coated, small, young and old pets feel the cold and may need a coat. Wipe paws after walks to remove de-icing salt, and keep antifreeze (ethylene glycol) well away - it tastes sweet and a small amount is fatal. Cats sometimes shelter in warm car engines, so knock on the bonnet before starting the car.',
  },
  {
    topic: 'Vomiting and diarrhoea at home',
    keywords: 'vomit vomiting diarrhea diarrhoea upset stomach sick throwing up loose stool',
    text: 'A single episode in an otherwise bright adult pet can often be monitored: offer water, give a short food break, then small bland meals. See a vet if it repeats, lasts over 24 hours, contains blood, your pet is lethargic or in pain, cannot keep water down, or is a puppy, kitten, senior or has other illnesses. Unproductive retching with a swollen belly is an emergency.',
  },
  {
    topic: 'Coughing and sneezing',
    keywords: 'cough coughing sneeze sneezing kennel cough cat flu runny nose',
    text: 'Kennel cough in dogs causes a honking cough after contact with other dogs and often settles in 1-3 weeks, but see a vet if your dog is lethargic, stops eating or breathes fast. Cats with cat flu sneeze and have runny eyes and nose; keep them eating by warming food. Any breathing difficulty, or coughing in an older dog (possible heart disease), needs a vet.',
  },
  {
    topic: 'Microchips and ID',
    keywords: 'microchip chip id tag collar lost registration',
    text: 'A microchip gives permanent identification, but it only works if the registration database has your current phone number and address - check it whenever you move. Use a collar ID tag as well (breakaway collars for cats). If your pet goes missing, use the Lost & Found tool in this app to make a poster.',
  },
  {
    topic: 'Pet first-aid kit',
    keywords: 'first aid kit bandage wound cut minor injury',
    text: 'A basic kit includes gauze, non-stick dressings, a self-adhesive bandage, saline for flushing wounds, blunt scissors, a tick remover, tweezers, a digital thermometer, a towel or blanket, a spare leash and your vet and emergency clinic numbers. For bleeding, apply firm pressure with a clean pad for several minutes. Don\'t use human medicines unless a vet tells you to.',
  },
  {
    topic: 'Choosing and visiting a vet',
    keywords: 'vet clinic choose find veterinarian checkup appointment annual',
    text: 'Healthy adult pets should see a vet at least once a year for a check-up, vaccines and parasite advice; seniors twice a year. Know where your nearest 24-hour emergency clinic is before you need it. Bring notes on symptoms, food, medications and any photos or videos of the problem.',
  },
  {
    topic: 'Introducing a new pet',
    keywords: 'introduce new pet cat dog meet introduction multi pet household',
    text: 'Introduce pets gradually. Keep a new cat in its own room for several days and swap bedding so the animals learn each other\'s scent before seeing each other through a gate. Introduce dogs on neutral ground on loose leashes. Provide separate food, water, beds and litter boxes, and supervise until they are relaxed together.',
  },
  {
    topic: 'Travelling with pets',
    keywords: 'travel car trip carrier motion sickness holiday flight',
    text: 'Use a secured crate, carrier or crash-tested harness in the car. Take breaks every 2-3 hours for water and toileting. For motion sickness, feed a light meal a few hours before and ask your vet about anti-nausea medication. Check vaccination, microchip and paperwork rules early when travelling abroad.',
  },
  {
    topic: 'Rabbit care basics',
    keywords: 'rabbit bunny hay diet rabbits gut stasis',
    text: 'About 80% of a rabbit\'s diet should be unlimited grass hay, plus fresh leafy greens and a small amount of pellets; fruit and carrots are treats only. Rabbits need space to run, companionship of another rabbit, and vaccination where myxomatosis and RHD occur. A rabbit that stops eating or producing droppings for even 12 hours needs a vet urgently (gut stasis).',
  },
  {
    topic: 'Pet bird care basics',
    keywords: 'bird parrot budgie cockatiel cage seed diet birds',
    text: 'Seed-only diets are deficient; most pet birds should eat a formulated pellet with fresh vegetables. Provide a large cage, daily time out of it, perches of different widths, and toys for foraging. Fumes from non-stick (PTFE) pans, aerosols and smoke can kill birds quickly. Birds hide illness, so fluffed feathers, sitting on the cage floor or tail bobbing need a vet promptly.',
  },
  {
    topic: 'Small mammals: guinea pigs and hamsters',
    keywords: 'guinea pig hamster gerbil rat mouse small pet vitamin c',
    text: 'Guinea pigs need unlimited hay, fresh vegetables and daily vitamin C (they cannot make their own), and should live in pairs. Hamsters are solitary and nocturnal and need a large enclosure with deep bedding and a wheel of the right size. All small mammals have continuously growing teeth and need things to chew.',
  },
  {
    topic: 'Fish tank basics',
    keywords: 'fish aquarium tank water change cycle goldfish betta',
    text: 'Cycle a new tank for several weeks before adding fish so beneficial bacteria can process ammonia. Change 10-25% of the water weekly with dechlorinated water at the same temperature, and test ammonia, nitrite and nitrate. Don\'t overfeed - uneaten food fouls the water. Bettas need a heated tank of at least 20 litres; goldfish need much more space than a bowl.',
  },
  {
    topic: 'Reptile care basics',
    keywords: 'reptile lizard gecko bearded dragon snake turtle uvb heat lamp',
    text: 'Reptiles need a temperature gradient with a basking spot and a cooler side, measured with thermometers. Many species (bearded dragons, tortoises, turtles) need UVB lighting replaced on schedule to prevent metabolic bone disease. Research your species\' exact diet and humidity needs; wash hands after handling because reptiles can carry Salmonella.',
  },
  {
    topic: 'Itchy skin and allergies',
    keywords: 'itch itchy scratching licking paws allergy allergies rash hot spot skin',
    text: 'Constant scratching, paw licking, ear infections and red skin are often caused by fleas, environmental allergies (pollen, dust mites) or food allergies. Rule out fleas first. Food allergies are diagnosed with a strict 8-week elimination diet supervised by a vet. Hot spots and open or smelly skin need a vet visit for proper treatment.',
  },
];
