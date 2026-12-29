  const SUPPORTED_POWER_SKILLS = Object.freeze([
    "Instant Growth", "Tree Blitz", "Salt Surge", "Barnyard Rouse",
    "Petal Blessed", "Instant Gratification", "Greenhouse Guru", "Grease Lightning",
  ]);
  const DEFAULT_ENABLED_POWER_SKILLS = new Set(["Instant Growth", "Tree Blitz"]);
  const COOKING_BUILDINGS = { firepit: "Fire Pit", kitchen: "Kitchen", bakery: "Bakery", deli: "Deli", smoothie: "Smoothie Shack", fishmarket: "Fish Market" };
  const SALT_FISH_LEGACY_MAP = {
    "Angel Fish": "Angelfish",
    "Butterfly Fish": "Butterflyfish",
    "Football Fish": "Football fish",
    "Hammerhead Shark": "Hammerhead shark",
    "Napoleonfish": "Napoleanfish",
    "Parrot Fish": "Parrotfish",
    "Seahorse": "Sea Horse",
  };
  const SALT_FISH_NAMES = ["Anchovy", "Angelfish", "Barred Knifejaw", "Blowfish", "Blue Marlin", "Butterflyfish", "Clownfish", "Cobia", "Coelacanth", "Football fish", "Halibut", "Hammerhead shark", "Horse Mackerel", "Mahi Mahi", "Moray Eel", "Muskellunge", "Napoleanfish", "Oarfish", "Olive Flounder", "Parrotfish", "Porgy", "Ray", "Red Snapper", "Rock Blackfish", "Saw Shark", "Sea Bass", "Sea Horse", "Squid", "Sunfish", "Surgeonfish", "Tilapia", "Trout", "Tuna", "Walleye", "Weakfish", "Whale Shark", "White Shark", "Zebra Turkeyfish"];
  const SALT_FISH_ICONS = {
    Angelfish: "angel_fish",
    Butterflyfish: "butterfly_fish",
    Cobia: "copia",
    Napoleanfish: "napoleonfish",
    Parrotfish: "parrot_fish",
    "Sea Horse": "seahorse",
    Weakfish: "weak_fish",
  };
  const FERMENTATION_STATIC_RECIPES = {
    "Pickled Radish": [1, { Radish: 10, Salt: 5 }],
    "Pickled Zucchini": [1, { Zucchini: 75, Salt: 5 }],
    "Pickled Tomato": [1, { Tomato: 15, Salt: 5 }],
    "Pickled Broccoli": [1, { Broccoli: 20, Salt: 5 }],
    "Pickled Onion": [1, { Onion: 10, Salt: 5 }],
    "Pickled Pepper": [1, { Pepper: 30, Salt: 5 }],
    "Pickled Cabbage to Broccoli": [0, { "Pickled Cabbage": 1 }],
    "Sproutroot Surprise": [1, { "Sprout Mix": 5, "Rapid Root": 5, "Refined Salt": 2 }],
    "Turbofruit Mix": [1, { "Rapid Root": 5, "Fruitful Blend": 5, "Refined Salt": 2 }],
    "Greenhouse Glow: Pickled Tomato": [1, { "Pickled Tomato": 1, "Refined Salt": 1 }],
    "Greenhouse Glow: Pickled Zucchini": [1, { "Pickled Zucchini": 1, "Refined Salt": 1 }],
    "Greenhouse Glow: Pickled Broccoli": [1, { "Pickled Broccoli": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Radish": [1, { "Pickled Radish": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Pepper": [1, { "Pickled Pepper": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Onion": [1, { "Pickled Onion": 1, "Refined Salt": 1 }],
    "Salt from Seaweed": [0, { Seaweed: 4 }],
    "Salt from Old Bottle": [0, { "Old Bottle": 8 }],
    "Salt from Crab": [0, { Crab: 4 }],
    "Salt from Bones": [0, { "Camel Bone": 2 }],
  };
  const FERMENTATION_FISH_TIERS = {
    basic: ["Anchovy", "Butterflyfish", "Blowfish", "Clownfish", "Sea Bass", "Sea Horse", "Horse Mackerel", "Halibut", "Squid", "Porgy", "Muskellunge"],
    advanced: ["Red Snapper", "Moray Eel", "Olive Flounder", "Napoleanfish", "Surgeonfish", "Angelfish", "Zebra Turkeyfish", "Ray", "Hammerhead shark", "Barred Knifejaw", "Walleye", "Rock Blackfish", "Tilapia"],
    expert: ["Tuna", "Mahi Mahi", "Blue Marlin", "Oarfish", "Football fish", "Sunfish", "Coelacanth", "Parrotfish", "Whale Shark", "Saw Shark", "White Shark", "Cobia", "Trout", "Weakfish"],
  };
  const FERMENTATION_RECIPES = { ...FERMENTATION_STATIC_RECIPES };
  const FERMENTATION_BAIT_NAMES = [];
  for (const [tier, bait, pickles] of [
    ["basic", "Capsule Bait", ["Pickled Zucchini", "Pickled Tomato"]],
    ["advanced", "Umbrella Bait", ["Pickled Broccoli", "Pickled Pepper"]],
    ["expert", "Crimson Baitfish", ["Pickled Radish", "Pickled Onion"]],
  ]) {
    for (const fish of FERMENTATION_FISH_TIERS[tier]) {
      for (const pickle of pickles) {
        for (const prefix of ["Aged", "Prime Aged"]) {
          const name = `${bait} (${prefix} ${fish}, ${pickle})`;
          FERMENTATION_RECIPES[name] = [1, { [`${prefix} ${fish}`]: 1, [pickle]: 1 }];
          FERMENTATION_BAIT_NAMES.push(name);
        }
      }
    }
  }
  function fermentationIcon(name) {
    const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    if (!name || name === "none") return "";
    if (name === "Pickled Cabbage to Broccoli") return `${raw}/pickled_crops/pickled_broccoli.webp`;
    if (name.startsWith("Pickled ")) return `${raw}/pickled_crops/${name.toLowerCase().replace(/ /g, "_")}.webp`;
    if (name.startsWith("Greenhouse Glow")) return `${raw}/icons/greenhouse_glow.webp`;
    if (name.startsWith("Greenhouse Goodie")) return `${raw}/icons/greenhouse_goodie.webp`;
    if (name === "Sproutroot Surprise") return `${raw}/icons/sproutroot_surprise.webp`;
    if (name === "Turbofruit Mix") return `${raw}/icons/turbofruit_mix.webp`;
    if (name.startsWith("Salt from ")) return `${raw}/resources/salt.webp`;
    if (name.startsWith("Capsule Bait")) return `${raw}/fish/bait/capsule_bait.webp`;
    if (name.startsWith("Umbrella Bait")) return `${raw}/fish/bait/umbrella_bait.webp`;
    if (name.startsWith("Crimson Baitfish")) return `${raw}/fish/bait/crimson_baitfish.webp`;
    return "";
  }
  const COOKING_FOODS = {
    firepit: ["Mashed Potato", "Rhubarb Tart", "Pumpkin Soup", "Reindeer Carrot", "Mushroom Soup", "Popcorn", "Bumpkin Broth", "Cabbers n Mash", "Boiled Eggs", "Kale Stew", "Kale Omelette", "Gumbo", "Rapid Roast", "Fried Tofu", "Rice Bun", "Antipasto", "Pizza Margherita", "Ember-Roasted Truffle Potatoes", "Furikake Sprinkle", "Saltbite", "Crystal Cookie"],
    kitchen: ["Sunflower Crunch", "Mushroom Jacket Potatoes", "Fruit Salad", "Pancakes", "Roast Veggies", "Cauliflower Burger", "Club Sandwich", "Bumpkin Salad", "Bumpkin ganoush", "Goblin's Treat", "Chowder", "Bumpkin Roast", "Goblin Brunch", "Beetroot Blaze", "Steamed Red Rice", "Tofu Scramble", "Fried Calamari", "Fish Burger", "Fish Omelette", "Ocean's Olive", "Seafood Basket", "Fish n Chips", "Sushi Roll", "Caprese Salad", "Spaghetti al Limone", "Creamy Truffle Risotto", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil"],
    bakery: ["Sunflower Cake", "Potato Cake", "Pumpkin Cake", "Carrot Cake", "Cabbage Cake", "Beetroot Cake", "Cauliflower Cake", "Parsnip Cake", "Eggplant Cake", "Cornbread", "Radish Cake", "Wheat Cake", "Apple Pie", "Kale & Mushroom Pie", "Orange Cake", "Honey Cake", "Lemon Cheesecake", "Truffle Cake"],
    deli: ["Cheese", "Blueberry Jam", "Fermented Carrots", "Sauerkraut", "Fancy Fries", "Fermented Fish", "Shroom Syrup", "Blue Cheese", "Honey Cheddar"],
    smoothie: ["Purple Smoothie", "Orange Juice", "Apple Juice", "Power Smoothie", "Bumpkin Detox", "Banana Blast", "Grape Juice", "The Lot", "Carrot Juice", "Quick Juice", "Slow Juice", "Sour Shake"],
    fishmarket: ["Fish Flake", "Fish Stick", "Crab Stick", "Fish Oil"],
  };
  const PET_REQUEST_FOOD_XP = {
    easy: {
      "Mashed Potato": 10, "Rhubarb Tart": 10, "Pumpkin Soup": 10, "Reindeer Carrot": 15,
      "Bumpkin Broth": 20, Popcorn: 30, "Sunflower Crunch": 15, "Roast Veggies": 25,
      "Club Sandwich": 25, "Fruit Salad": 30, Cheese: 10, "Quick Juice": 20,
      "Carrot Juice": 30, "Purple Smoothie": 30,
    },
    medium: {
      "Boiled Eggs": 50, "Cabbers n Mash": 65, "Fried Tofu": 85, "Kale Stew": 85,
      "Cauliflower Burger": 65, "Bumpkin Salad": 70, "Goblin's Treat": 95, Pancakes: 135,
      "Bumpkin ganoush": 135, "Tofu Scramble": 130, "Sunflower Cake": 95, Cornbread: 105,
      "Pumpkin Cake": 105, "Potato Cake": 105, "Apple Pie": 110, "Orange Cake": 115,
      "Carrot Cake": 115, "Fermented Carrots": 65, "Blueberry Jam": 95, Sauerkraut: 95,
      "Fancy Fries": 130, "Orange Juice": 80, "Apple Juice": 95, "Power Smoothie": 115,
      "Bumpkin Detox": 130, "Sour Shake": 130,
    },
    hard: {
      "Kale Omelette": 175, "Rice Bun": 255, Antipasto: 275, "Pizza Margherita": 515,
      "Bumpkin Roast": 250, "Goblin Brunch": 250, "Steamed Red Rice": 275, "Caprese Salad": 385,
      "Spaghetti al Limone": 515, "Cabbage Cake": 150, "Wheat Cake": 165, "Cauliflower Cake": 170,
      "Radish Cake": 175, "Beetroot Cake": 175, "Parsnip Cake": 180, "Eggplant Cake": 185,
      "Honey Cake": 315, "Lemon Cheesecake": 515, "Blue Cheese": 385, "Honey Cheddar": 515,
      "Banana Blast": 175, "Grape Juice": 285, "Slow Juice": 430, "The Lot": 195,
      "Ember-Roasted Truffle Potatoes": 160, "Truffle Cake": 515, "Creamy Truffle Risotto": 515,
    },
  };
  const PET_REQUESTS = {
    easy: Object.keys(PET_REQUEST_FOOD_XP.easy),
    medium: Object.keys(PET_REQUEST_FOOD_XP.medium),
    hard: Object.keys(PET_REQUEST_FOOD_XP.hard),
  };
  const PET_FOOD_XP = {
    ...PET_REQUEST_FOOD_XP.easy,
    ...PET_REQUEST_FOOD_XP.medium,
    ...PET_REQUEST_FOOD_XP.hard,
  };
  const PET_ALL_FOODS = [...new Set([...PET_REQUESTS.easy, ...PET_REQUESTS.medium, ...PET_REQUESTS.hard])];
  const PET_FOOD_ID = food => `pet-food-${food.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  function petFoodTag(food) {
    if (COOKING_FOODS.firepit.includes(food)) return ["FP", "Fire Pit"];
    if (COOKING_FOODS.kitchen.includes(food)) return ["KT", "Kitchen"];
    if (COOKING_FOODS.deli.includes(food)) return ["DL", "Deli"];
    if (COOKING_FOODS.smoothie.includes(food)) return ["SM", "Smoothie Shack"];
    return ["BK", "Bakery"];
  }
  const PET_FOOD_CAKES = new Set(["Sunflower Cake", "Pumpkin Cake", "Potato Cake", "Orange Cake", "Carrot Cake", "Cabbage Cake", "Wheat Cake", "Cauliflower Cake", "Radish Cake", "Beetroot Cake", "Parsnip Cake", "Eggplant Cake", "Honey Cake"]);
  const FOOD_PROCESSED = new Set(["Furikake Sprinkle", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil", ...COOKING_FOODS.fishmarket]);
  const FOOD_WEBP = new Set(["Antipasto", "Blue Cheese", "Cheese", "Ember-Roasted Truffle Potatoes", "Honey Cheddar", "Pizza Margherita", "Rhubarb Tart", "Rice Bun", "Furikake Sprinkle", "Fish Flake", "Fish Stick", "Crab Stick", "Fish Oil", "Fried Calamari", "Fish Burger", "Fish Omelette", "Ocean's Olive", "Seafood Basket", "Sushi Roll", "Caprese Salad", "Creamy Truffle Risotto", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil", "Steamed Red Rice", "Fish n Chips", "Spaghetti al Limone", "Grape Juice", "The Lot", "Carrot Juice", "Quick Juice", "Slow Juice", "Sour Shake", "Lemon Cheesecake", "Truffle Cake"]);
  const FOOD_SPECIAL = {
    Cornbread: "corn_bread",
    "Kale & Mushroom Pie": "mushroom_kale_pie",
    "Pizza Margherita": "pizza_marguerita",
    "Honey Cheddar": "honey_chedder",
    "Goblin's Treat": "goblins_treat",
    "Ocean's Olive": "oceans_olive",
    "Mushroom Jacket Potatoes": "mushroom_jacket_potato",
    Saltbite: "salt_snack",
    "Steamed Red Rice": "red_rice",
    "Fish n Chips": "fish_and_chips",
    "Spaghetti al Limone": "spaghetti_al_limone2",
  };
  function cookingIcon(food) {
    if (!Object.values(COOKING_FOODS).some(items => items.includes(food)) && !PET_ALL_FOODS.includes(food)) return "";
    if (food === "Fish Oil") return "https://sunflower-land.com/game-assets/animals/foods/fish_oil.webp";
    const file = FOOD_SPECIAL[food] || food.toLowerCase().replace(/'/g, "").replace(/[ -]/g, "_");
    const folder = FOOD_PROCESSED.has(food) ? "processedFoods" : PET_FOOD_CAKES.has(food) ? "food/cakes" : "food";
    return `https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/${folder}/${file}.${FOOD_WEBP.has(food) ? "webp" : "png"}`;
  }
  const FLOWER_COMMON_SEEDS = ["Sunpetal Seed", "Bloom Seed", "Lily Seed"];
  const FLOWER_SEASON_SEEDS = { spring: "Lavender Seed", summer: "Gladiolus Seed", autumn: "Clover Seed", winter: "Edelweiss Seed" };
  function seasonalFlowerSeeds(season) {
    return FLOWER_SEASON_SEEDS[season] ? [...FLOWER_COMMON_SEEDS, FLOWER_SEASON_SEEDS[season]] : [];
  }
  const FLOWER_BREEDS = [
    { Sunflower: 50, Beetroot: 10, Cauliflower: 5, Parsnip: 5, Eggplant: 5, Radish: 5, Kale: 5, Blueberry: 3, Apple: 3, Banana: 3 },
    { Rhubarb: 25, Pepper: 15, Onion: 10, Artichoke: 8, Barley: 5 },
  ];
  for (const [index, species] of [[0, ["Pansy", "Cosmos", "Balloon Flower", "Daffodil", "Carnation", "Lotus"]],
    [1, ["Edelweiss", "Gladiolus", "Lavender", "Clover"]]]) {
    for (const name of species) for (const color of ["Red", "Yellow", "Purple", "White", "Blue"])
      FLOWER_BREEDS[index][`${color} ${name}`] = 1;
  }
  for (const name of ["Prism Petal", "Celestial Frostbloom", "Primula Enigma"]) FLOWER_BREEDS[0][name] = 1;
  // SFL World flower recipes, checked 2026-11-19.
  const FLOWER_RECIPES = Object.fromEntries(`
Red Pansy|Sunpetal Seed|Radish,Banana,Red Cosmos,Purple Daffodil,Red Balloon Flower,Red Lotus,Primula Enigma|
Yellow Pansy|Sunpetal Seed|Sunflower,Apple,Red Pansy,Red Daffodil,Yellow Balloon Flower,Yellow Carnation|
Purple Pansy|Sunpetal Seed|Blue Pansy,Purple Balloon Flower,Purple Carnation|Purple Cosmos,Blue Pansy,Purple Pansy
White Pansy|Sunpetal Seed|Yellow Cosmos|Yellow Pansy,Yellow Cosmos,White Pansy
Blue Pansy|Sunpetal Seed|Purple Cosmos,White Pansy,White Cosmos,White Daffodil,Blue Daffodil,White Carnation|Purple Cosmos,Blue Pansy
Red Cosmos|Sunpetal Seed|Yellow Daffodil,Purple Lotus|White Lotus,Yellow Daffodil,Red Cosmos
Yellow Cosmos|Sunpetal Seed|Yellow Pansy,White Balloon Flower,Red Carnation|Yellow Pansy,Yellow Cosmos
Purple Cosmos|Sunpetal Seed|Beetroot,Eggplant,Kale,Blue Cosmos,Blue Balloon Flower,Celestial Frostbloom|
White Cosmos|Sunpetal Seed|Prism Petal,Yellow Lotus|Red Pansy,Yellow Lotus,White Cosmos
Blue Cosmos|Sunpetal Seed|Cauliflower,Parsnip,Blueberry,Purple Pansy,White Lotus,Blue Carnation|
Prism Petal|Sunpetal Seed|Blue Lotus|Purple Cosmos,Blue Pansy,Blue Lotus,Prism Petal
Red Balloon Flower|Bloom Seed|Sunflower,Beetroot,Apple,Banana,Purple Pansy,Red Pansy,Red Daffodil,Yellow Daffodil,Purple Daffodil,Yellow Carnation|
Yellow Balloon Flower|Bloom Seed|Yellow Lotus|Red Pansy,Yellow Lotus,Yellow Balloon Flower
Purple Balloon Flower|Bloom Seed|Blue Carnation|Purple Daffodil,Blue Carnation,Purple Balloon Flower
White Balloon Flower|Bloom Seed|White Cosmos,Blue Daffodil,White Daffodil,White Balloon Flower|Yellow Pansy,Yellow Cosmos,White Daffodil,White Balloon Flower
Blue Balloon Flower|Bloom Seed|Cauliflower,Parsnip,Eggplant,Kale,Blue Pansy,Blue Cosmos,Purple Cosmos,Blue Balloon Flower,Celestial Frostbloom|
Red Daffodil|Bloom Seed|Yellow Pansy,Yellow Balloon Flower,Red Carnation,Primula Enigma|Yellow Pansy,Red Daffodil
Yellow Daffodil|Bloom Seed|Red Cosmos,White Carnation,White Lotus|White Lotus,Yellow Daffodil
Purple Daffodil|Bloom Seed|Radish,Blueberry,Red Balloon Flower,Red Lotus,Blue Lotus|
White Daffodil|Bloom Seed|Yellow Cosmos,Prism Petal|Yellow Pansy,Yellow Cosmos,White Daffodil
Blue Daffodil|Bloom Seed|Purple Balloon Flower,Purple Carnation,Purple Lotus|Purple Carnation,Blue Daffodil
Celestial Frostbloom|Bloom Seed|White Pansy|Yellow Pansy,Yellow Cosmos,White Pansy,Celestial Frostbloom
Red Carnation|Lily Seed|Purple Pansy|Purple Cosmos,Blue Pansy,Purple Pansy,Red Carnation
Yellow Carnation|Lily Seed|Sunflower,Yellow Cosmos,Red Lotus,White Carnation|
Purple Carnation|Lily Seed|Eggplant,Blueberry,Apple,Blue Cosmos,Blue Balloon Flower,Purple Lotus|
White Carnation|Lily Seed|Yellow Pansy,White Cosmos,Prism Petal,Yellow Daffodil,Celestial Frostbloom|Yellow Pansy,White Carnation
Blue Carnation|Lily Seed|Purple Daffodil,White Balloon Flower,Primula Enigma|Purple Daffodil,Blue Carnation
Red Lotus|Lily Seed|Beetroot,Radish,Purple Cosmos,Red Balloon Flower,Yellow Balloon Flower,Purple Carnation,Yellow Carnation,Red Carnation|
Yellow Lotus|Lily Seed|Red Pansy,Red Cosmos,Red Daffodil,Yellow Lotus|Red Pansy,Yellow Lotus
Purple Lotus|Lily Seed|Blue Carnation|Purple Daffodil,Blue Carnation,Purple Lotus
White Lotus|Lily Seed|Cauliflower,Parsnip,Kale,Banana,White Pansy,Blue Daffodil,Blue Lotus,White Lotus|
Blue Lotus|Lily Seed|Blue Pansy,White Daffodil|Purple Cosmos,Blue Pansy,Blue Lotus
Primula Enigma|Lily Seed|Purple Balloon Flower|Purple Daffodil,Blue Carnation,Purple Balloon Flower,Primula Enigma
Red Edelweiss|Edelweiss Seed|Artichoke,Barley,Yellow Edelweiss,Yellow Lavender,Purple Lavender,Red Clover|
Yellow Edelweiss|Edelweiss Seed|Onion,Red Edelweiss,Yellow Gladiolus,Red Lavender,White Lavender|
Purple Edelweiss|Edelweiss Seed|Rhubarb,Pepper,Red Gladiolus,Purple Gladiolus,Blue Gladiolus,Blue Lavender,Blue Clover|
White Edelweiss|Edelweiss Seed|Blue Edelweiss,Yellow Clover|
Blue Edelweiss|Edelweiss Seed|Purple Edelweiss,White Edelweiss,White Gladiolus,Purple Clover,White Clover|
Red Gladiolus|Gladiolus Seed|Yellow Edelweiss|
Yellow Gladiolus|Gladiolus Seed|Pepper,Onion,Barley,Yellow Gladiolus,White Gladiolus,Red Lavender,Yellow Lavender,White Lavender,Yellow Clover|
Purple Gladiolus|Gladiolus Seed|Artichoke,Red Edelweiss,Red Gladiolus,Purple Gladiolus,Red Clover,Purple Clover|
White Gladiolus|Gladiolus Seed|White Edelweiss,Blue Edelweiss,Blue Gladiolus|
Blue Gladiolus|Gladiolus Seed|Rhubarb,Purple Edelweiss,Purple Lavender,Blue Lavender,White Clover,Blue Clover|
Red Lavender|Lavender Seed|Pepper,Artichoke,Red Edelweiss,Purple Edelweiss,Red Lavender,Purple Lavender,Yellow Clover|
Yellow Lavender|Lavender Seed|Red Gladiolus,Yellow Gladiolus,White Gladiolus,Yellow Lavender,Red Clover|
Purple Lavender|Lavender Seed|Blue Lavender,Purple Gladiolus|
White Lavender|Lavender Seed|Rhubarb,Onion,Barley,Yellow Edelweiss,Blue Gladiolus,White Lavender|
Blue Lavender|Lavender Seed|White Edelweiss,Blue Edelweiss,Purple Clover,White Clover,Blue Clover|
Red Clover|Clover Seed|Red Edelweiss,Purple Clover|
Yellow Clover|Clover Seed|Pepper,Onion,Barley,Yellow Edelweiss,Red Gladiolus,Yellow Lavender,White Lavender,Yellow Clover|
Purple Clover|Clover Seed|Red Lavender,Red Clover|
White Clover|Clover Seed|Blue Edelweiss,Yellow Gladiolus,Blue Lavender|
Blue Clover|Clover Seed|Rhubarb,Artichoke,Purple Edelweiss,White Edelweiss,Purple Gladiolus,White Gladiolus,Blue Gladiolus,Purple Lavender,White Clover,Blue Clover|
`.trim().split("\n").map(line => {
    const [name, seed, inputs, chain] = line.split("|");
    return [name, { seed, inputs: inputs ? inputs.split(",") : [], chain: chain ? chain.split(",") : [] }];
  }));
