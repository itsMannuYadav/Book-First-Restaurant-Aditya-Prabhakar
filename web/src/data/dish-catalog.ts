/**
 * Built-in catalogue of sections and dishes found on most Indian restaurant
 * and café menus. Owners pick from it instead of typing everything: correct
 * spellings, a short description, the veg mark and the usual portions come
 * filled in. Prices are only examples shown as placeholders — the owner
 * always sets their own.
 *
 * Regions only change the order suggestions appear in (a restaurant in
 * Chennai sees dosa before chole bhature); every dish is always available.
 */

export type Region = "north" | "south" | "west" | "east";

export interface CatalogCategory {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** Other names owners use for the same section. */
  aliases: string[];
}

export interface CatalogDish {
  id: string;
  name: string;
  categoryId: string;
  /** Diet tags as the app stores them ("veg", "non-veg", "vegan"). */
  tags: string[];
  description: string;
  /** Usual portion names, e.g. ["Half", "Full"]. Empty = single price. */
  portions: string[];
  /** Other spellings and names people type ("chilly potato", "paneer tikka masala"). */
  aliases: string[];
  /** Where it is most common. Empty = everywhere. */
  regions: Region[];
  /** A typical price in rupees, shown only as an example. */
  examplePrice: number;
}

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  { id: "soups", name: "Soups", icon: "🥣", description: "Warm bowls to start the meal.", aliases: ["soup"] },
  { id: "starters", name: "Starters", icon: "🥗", description: "Small plates and bites to share.", aliases: ["appetizers", "appetisers", "snacks", "small plates", "veg starters", "non veg starters"] },
  { id: "tandoor", name: "Tandoor", icon: "🔥", description: "Smoky kebabs and tikkas from the clay oven.", aliases: ["tandoori", "kebabs", "kababs", "from the tandoor"] },
  { id: "chaat", name: "Chaat & Street Food", icon: "🥙", description: "Tangy, spicy street-side favourites.", aliases: ["chaat", "street food", "chat"] },
  { id: "snacks", name: "Snacks", icon: "🥟", description: "Quick bites for any time of day.", aliases: ["fast food", "evening snacks", "nashta"] },
  { id: "main-veg", name: "Main Course (Veg)", icon: "🍛", description: "Rich curries and sabzis.", aliases: ["veg main course", "veg mains", "sabzi", "curries", "main course"] },
  { id: "main-nonveg", name: "Main Course (Non-Veg)", icon: "🍗", description: "Chicken, mutton and fish curries.", aliases: ["non veg main course", "non-veg mains", "chicken", "mutton"] },
  { id: "dal", name: "Dal", icon: "🫘", description: "Comforting lentils, slow cooked.", aliases: ["dals", "daal", "lentils"] },
  { id: "breads", name: "Breads", icon: "🫓", description: "Fresh rotis, naans and parathas.", aliases: ["roti", "rotis", "indian breads", "naan"] },
  { id: "rice", name: "Rice & Biryani", icon: "🍚", description: "Biryanis, pulao and rice bowls.", aliases: ["rice", "biryani", "biryanis", "pulao"] },
  { id: "thali", name: "Thali & Combos", icon: "🍽️", description: "A full meal on one plate.", aliases: ["thali", "combos", "meals", "combo"] },
  { id: "south-indian", name: "South Indian", icon: "🥞", description: "Dosas, idlis and more, with sambar and chutney.", aliases: ["south indian", "dosa", "idli"] },
  { id: "chinese", name: "Chinese", icon: "🥡", description: "Indo-Chinese favourites, wok tossed.", aliases: ["indo chinese", "indo-chinese", "chinese starters", "oriental"] },
  { id: "momos", name: "Momos", icon: "🥟", description: "Steamed, fried and tandoori dumplings.", aliases: ["momo", "dumplings"] },
  { id: "rolls", name: "Rolls & Wraps", icon: "🌯", description: "Kathi rolls and wraps to go.", aliases: ["rolls", "wraps", "kathi rolls", "frankie"] },
  { id: "burgers", name: "Burgers", icon: "🍔", description: "Stacked, saucy and filling.", aliases: ["burger"] },
  { id: "pizza", name: "Pizza", icon: "🍕", description: "Hand-stretched and loaded.", aliases: ["pizzas"] },
  { id: "sandwiches", name: "Sandwiches", icon: "🥪", description: "Grilled, toasted and club.", aliases: ["sandwich", "toast"] },
  { id: "pasta", name: "Pasta", icon: "🍝", description: "Red, white and pink sauce pastas.", aliases: ["pastas"] },
  { id: "breakfast", name: "Breakfast", icon: "🍳", description: "Morning plates, served till noon.", aliases: ["morning", "nashta"] },
  { id: "salads", name: "Salads & Raita", icon: "🥒", description: "Fresh sides to go with your meal.", aliases: ["salad", "raita", "sides", "accompaniments"] },
  { id: "hot-drinks", name: "Hot Beverages", icon: "☕", description: "Chai, coffee and more.", aliases: ["tea", "coffee", "chai", "hot drinks"] },
  { id: "cold-drinks", name: "Cold Beverages", icon: "🥤", description: "Lassi, shakes and coolers.", aliases: ["drinks", "beverages", "shakes", "mocktails", "cold drinks", "juices"] },
  { id: "desserts", name: "Desserts", icon: "🍨", description: "Something sweet to finish.", aliases: ["sweets", "dessert", "mithai", "sweet"] },
];

type Row = [
  name: string,
  diet: "v" | "vg" | "n",
  description: string,
  extra?: { p?: string; a?: string; r?: string; $?: number },
];

const DIET: Record<Row[1], string[]> = {
  v: ["veg"],
  vg: ["veg", "vegan"],
  n: ["non-veg"],
};

const HF = "Half/Full";
const PORTION = "Regular/Large";

/** Compact source rows: p = portions, a = aliases, r = regions (n s w e), $ = example price. */
const ROWS: Record<string, Row[]> = {
  soups: [
    ["Tomato Soup", "v", "Classic cream of tomato with croutons.", { a: "tamatar soup, tomato shorba", $: 140 }],
    ["Sweet Corn Soup", "v", "Creamy sweet corn with spring onion.", { p: "Cup/Bowl", a: "corn soup", $: 150 }],
    ["Chicken Sweet Corn Soup", "n", "Sweet corn soup with shredded chicken.", { a: "chicken corn soup", $: 180 }],
    ["Manchow Soup", "v", "Spicy Indo-Chinese soup with crispy noodles.", { a: "manchow, manchurian soup", $: 150 }],
    ["Chicken Manchow Soup", "n", "Spicy manchow soup with chicken and fried noodles.", { $: 180 }],
    ["Hot & Sour Soup", "v", "Tangy, peppery broth with vegetables.", { a: "hot and sour soup, hot n sour", $: 150 }],
    ["Lemon Coriander Soup", "vg", "Light, zesty broth with fresh coriander.", { a: "lemon coriender soup", $: 150 }],
    ["Cream of Mushroom Soup", "v", "Velvety mushroom soup.", { a: "mushroom soup", $: 170 }],
    ["Mutton Paya Soup", "n", "Slow-cooked trotter broth with spices.", { a: "paya, paya soup", r: "n", $: 220 }],
  ],
  starters: [
    ["Paneer Chilli", "v", "Crispy paneer tossed with peppers in chilli sauce.", { p: "Dry/Gravy", a: "chilli paneer, chilly paneer, paneer chilly", $: 240 }],
    ["Chilli Potato", "vg", "Crispy potato fingers tossed in sweet-spicy sauce.", { a: "chilly potato, chili potato, chilli potatoes", $: 180 }],
    ["Honey Chilli Potato", "vg", "Crispy potatoes in honey chilli glaze with sesame.", { a: "honey chilly potato, honey chili potato", $: 200 }],
    ["Crispy Corn", "vg", "Golden fried corn with spices and herbs.", { a: "crispy corn kernels", $: 200 }],
    ["Veg Manchurian", "vg", "Vegetable dumplings in Manchurian sauce.", { p: "Dry/Gravy", a: "manchurian, gobi manchurian, veg manchurain", $: 190 }],
    ["Gobi Manchurian", "vg", "Crispy cauliflower in tangy Manchurian sauce.", { p: "Dry/Gravy", a: "gobi manchuri, cauliflower manchurian", r: "s", $: 180 }],
    ["Chicken Chilli", "n", "Crispy chicken with peppers in chilli sauce.", { p: "Dry/Gravy", a: "chilli chicken, chilly chicken", $: 280 }],
    ["Chicken 65", "n", "Spicy, deep-fried chicken with curry leaves.", { a: "chicken sixty five", r: "s", $: 280 }],
    ["Chicken Lollipop", "n", "Frenched wings, fried crisp, with schezwan dip.", { a: "lollipop, chicken lolipop", $: 300 }],
    ["Fish Fry", "n", "Spice-marinated fish, pan or deep fried.", { a: "fish fry", r: "s e", $: 320 }],
    ["Amritsari Fish", "n", "Batter-fried fish with ajwain, Amritsar style.", { a: "amritsari fish fry", r: "n", $: 340 }],
    ["Hara Bhara Kebab", "v", "Spinach and pea patties, pan fried.", { a: "hara bhara kabab", $: 200 }],
    ["French Fries", "vg", "Crispy salted fries.", { p: PORTION, a: "fries, finger chips", $: 120 }],
    ["Peri Peri Fries", "vg", "Fries tossed in peri peri spice.", { a: "piri piri fries", $: 150 }],
    ["Cheese Balls", "v", "Crumb-fried cheese and corn balls.", { a: "cheese corn balls", $: 200 }],
  ],
  tandoor: [
    ["Paneer Tikka", "v", "Chargrilled paneer cubes in spiced yoghurt.", { a: "panner tikka, paneer tika", $: 260 }],
    ["Malai Paneer Tikka", "v", "Creamy, mild paneer tikka.", { a: "malai tikka paneer", $: 280 }],
    ["Tandoori Chicken", "n", "Classic clay-oven chicken on the bone.", { p: HF, a: "tandoori murgh, tandori chicken", $: 380 }],
    ["Chicken Tikka", "n", "Boneless chicken chunks, chargrilled.", { a: "chicken tika", $: 320 }],
    ["Chicken Malai Tikka", "n", "Creamy, mild boneless chicken tikka.", { a: "malai tikka, murgh malai", $: 340 }],
    ["Chicken Seekh Kebab", "n", "Minced chicken skewers with herbs.", { a: "chicken seekh kabab, sheekh kebab", $: 320 }],
    ["Mutton Seekh Kebab", "n", "Minced mutton skewers, smoky and juicy.", { a: "mutton seekh kabab", $: 380 }],
    ["Tandoori Mushroom", "v", "Spiced mushrooms from the tandoor.", { a: "mushroom tikka", $: 240 }],
    ["Afghani Chicken", "n", "Mild, creamy chicken with cashew marinade.", { p: HF, a: "afghani murgh", r: "n", $: 380 }],
    ["Tandoori Soya Chaap", "v", "Soya chaap in tandoori masala.", { a: "soya chap, chaap, malai chaap", r: "n", $: 220 }],
    ["Fish Tikka", "n", "Chargrilled fish in spiced marinade.", { $: 380 }],
  ],
  chaat: [
    ["Pani Puri", "vg", "Crisp puris with spicy, tangy water.", { a: "golgappe, golgappa, puchka, phuchka, gol gappe", $: 60 }],
    ["Dahi Puri", "v", "Puris filled with yoghurt, chutneys and sev.", { a: "dahi batata puri", r: "w", $: 80 }],
    ["Sev Puri", "v", "Flat puris topped with potato, chutneys and sev.", { a: "sev poori", r: "w", $: 70 }],
    ["Bhel Puri", "vg", "Puffed rice tossed with chutneys and onion.", { a: "bhel, bhelpuri", r: "w", $: 70 }],
    ["Papdi Chaat", "v", "Crisp papdi with yoghurt and chutneys.", { a: "papri chaat", r: "n", $: 90 }],
    ["Aloo Tikki Chaat", "v", "Potato patties with chole and chutneys.", { a: "tikki chaat, aloo tikki", r: "n", $: 100 }],
    ["Samosa Chaat", "v", "Samosa with chole, yoghurt and chutneys.", { r: "n", $: 100 }],
    ["Dahi Bhalla", "v", "Soft lentil dumplings in sweet yoghurt.", { a: "dahi vada, dahi bhalle", $: 100 }],
    ["Raj Kachori", "v", "Big crisp kachori loaded with chaat fillings.", { r: "n", $: 120 }],
  ],
  snacks: [
    ["Samosa", "vg", "Crisp pastry with spiced potato filling.", { p: "1 pc/2 pcs", a: "samosa, samose, somosa", $: 25 }],
    ["Vada Pav", "vg", "Spiced potato fritter in a pav with chutneys.", { a: "wada pav, vadapav", r: "w", $: 30 }],
    ["Pav Bhaji", "v", "Buttery mashed vegetable curry with toasted pav.", { a: "pao bhaji, pav bhaaji", r: "w", $: 140 }],
    ["Misal Pav", "vg", "Spicy sprout curry with farsan and pav.", { a: "missal pav, misal", r: "w", $: 110 }],
    ["Kachori", "vg", "Flaky fried pastry with spiced dal filling.", { a: "khasta kachori", r: "n", $: 30 }],
    ["Veg Pakora", "vg", "Mixed vegetable fritters.", { a: "pakoda, pakode, bhajiya, bhaji", $: 100 }],
    ["Paneer Pakora", "v", "Paneer fritters in gram flour batter.", { a: "paneer pakoda", $: 160 }],
    ["Dabeli", "v", "Sweet-spicy potato filling in pav with peanuts.", { a: "kutchi dabeli", r: "w", $: 40 }],
    ["Dhokla", "v", "Soft steamed gram flour cakes.", { a: "khaman, khaman dhokla", r: "w", $: 80 }],
    ["Bread Pakora", "v", "Stuffed bread fritters.", { a: "bread pakoda", r: "n", $: 40 }],
    ["Maggi", "v", "Masala instant noodles.", { a: "maggie, maggi noodles, masala maggi", $: 70 }],
    ["Cheese Maggi", "v", "Masala noodles topped with cheese.", { $: 90 }],
    ["Nachos", "v", "Corn chips with salsa and cheese sauce.", { $: 180 }],
  ],
  "main-veg": [
    ["Paneer Butter Masala", "v", "Paneer in a rich tomato-butter gravy.", { p: HF, a: "paneer makhani, panner butter masala, butter paneer", $: 280 }],
    ["Shahi Paneer", "v", "Paneer in a creamy, mildly sweet gravy.", { p: HF, a: "sahi paneer", r: "n", $: 280 }],
    ["Kadai Paneer", "v", "Paneer with peppers in kadai masala.", { p: HF, a: "kadhai paneer, karahi paneer", $: 280 }],
    ["Palak Paneer", "v", "Paneer in a smooth spinach gravy.", { p: HF, a: "saag paneer, spinach paneer", $: 270 }],
    ["Matar Paneer", "v", "Paneer and green peas in tomato gravy.", { p: HF, a: "mutter paneer, mattar paneer", $: 250 }],
    ["Paneer Tikka Masala", "v", "Chargrilled paneer in spiced masala.", { p: HF, a: "paneer tikka gravy", $: 300 }],
    ["Paneer Bhurji", "v", "Scrambled paneer with onion and tomato.", { $: 260 }],
    ["Malai Kofta", "v", "Paneer-potato dumplings in creamy gravy.", { p: HF, a: "malai kofte", $: 290 }],
    ["Mix Veg", "vg", "Seasonal vegetables in onion-tomato masala.", { p: HF, a: "mixed vegetable, mix vegetable", $: 220 }],
    ["Veg Kolhapuri", "vg", "Fiery mixed vegetables, Kolhapur style.", { r: "w", $: 240 }],
    ["Aloo Gobi", "vg", "Potato and cauliflower, dry masala.", { a: "aloo gobhi", $: 200 }],
    ["Jeera Aloo", "vg", "Potatoes tempered with cumin.", { a: "zeera aloo", $: 160 }],
    ["Dum Aloo", "v", "Baby potatoes in rich gravy.", { a: "kashmiri dum aloo", $: 220 }],
    ["Chole", "vg", "Chickpeas in a spiced Punjabi gravy.", { p: HF, a: "chana masala, chhole, choley, pindi chole", r: "n", $: 200 }],
    ["Rajma", "vg", "Red kidney beans in thick gravy.", { p: HF, a: "rajma masala", r: "n", $: 200 }],
    ["Bhindi Masala", "vg", "Okra tossed with onion and spices.", { a: "bhindi fry, okra masala", $: 200 }],
    ["Baingan Bharta", "vg", "Smoky mashed aubergine.", { a: "baingan ka bharta, bharta", r: "n", $: 200 }],
    ["Mushroom Masala", "v", "Mushrooms in onion-tomato masala.", { p: HF, a: "mushroom do pyaza", $: 240 }],
    ["Sarson Ka Saag", "v", "Mustard greens, slow cooked with butter.", { a: "sarson da saag", r: "n", $: 240 }],
    ["Kadhi Pakora", "v", "Gram flour fritters in yoghurt curry.", { a: "kadhi, kadi pakoda", r: "n w", $: 200 }],
  ],
  "main-nonveg": [
    ["Butter Chicken", "n", "Tender chicken in creamy makhani sauce.", { p: HF, a: "murgh makhani, chicken makhani", $: 360 }],
    ["Kadai Chicken", "n", "Chicken with peppers in kadai masala.", { p: HF, a: "kadhai chicken, karahi chicken", $: 340 }],
    ["Chicken Curry", "n", "Home-style chicken curry.", { p: HF, a: "chicken gravy, desi chicken", $: 300 }],
    ["Chicken Tikka Masala", "n", "Chargrilled chicken tikka in spiced gravy.", { p: HF, $: 360 }],
    ["Chicken Changezi", "n", "Rich, creamy Old Delhi chicken curry.", { p: HF, a: "changezi chicken", r: "n", $: 380 }],
    ["Chicken Chettinad", "n", "Peppery chicken curry with roasted spices.", { p: HF, a: "chettinad chicken", r: "s", $: 340 }],
    ["Mutton Rogan Josh", "n", "Kashmiri mutton curry, deep red and aromatic.", { p: HF, a: "rogan josh", $: 440 }],
    ["Mutton Curry", "n", "Slow-cooked mutton in rich gravy.", { p: HF, a: "mutton gravy, gosht curry", $: 420 }],
    ["Keema Matar", "n", "Minced mutton with green peas.", { a: "kheema matar, keema", $: 380 }],
    ["Fish Curry", "n", "Fish simmered in a tangy, spiced curry.", { a: "machli curry, macher jhol, fish gravy", r: "s e w", $: 360 }],
    ["Prawn Masala", "n", "Prawns in a thick, spicy masala.", { a: "prawns masala, jhinga masala", r: "s w", $: 420 }],
    ["Egg Curry", "n", "Boiled eggs in onion-tomato gravy.", { a: "anda curry", $: 200 }],
    ["Chicken Kosha", "n", "Bengali-style slow-roasted chicken.", { a: "kosha murgi", r: "e", $: 340 }],
    ["Kosha Mangsho", "n", "Bengali slow-cooked mutton.", { a: "mutton kosha", r: "e", $: 440 }],
  ],
  dal: [
    ["Dal Makhani", "v", "Black lentils slow cooked with butter and cream.", { p: HF, a: "daal makhani, dal makhni, maa ki dal", $: 240 }],
    ["Dal Tadka", "vg", "Yellow lentils with a garlic-cumin tempering.", { p: HF, a: "daal tadka, dal fry, tadka dal", $: 180 }],
    ["Dal Fry", "vg", "Yellow lentils tempered with onion and tomato.", { p: HF, a: "daal fry", $: 170 }],
    ["Dal Tadka (Dhaba Style)", "vg", "Smoky double-tempered dal.", { a: "dhaba dal", $: 200 }],
  ],
  breads: [
    ["Tandoori Roti", "vg", "Whole wheat roti from the tandoor.", { a: "tandoori rotti, roti", $: 25 }],
    ["Butter Roti", "v", "Tandoori roti brushed with butter.", { a: "butter rotti", $: 30 }],
    ["Plain Naan", "v", "Soft leavened bread from the tandoor.", { a: "nan, naan", $: 45 }],
    ["Butter Naan", "v", "Naan brushed with butter.", { a: "butter nan", $: 55 }],
    ["Garlic Naan", "v", "Naan with garlic and coriander.", { a: "garlic nan", $: 70 }],
    ["Laccha Paratha", "v", "Flaky layered paratha.", { a: "lachha paratha, lachha parantha", $: 60 }],
    ["Missi Roti", "v", "Gram flour roti with spices.", { r: "n", $: 45 }],
    ["Amritsari Kulcha", "v", "Stuffed kulcha with butter, Amritsar style.", { a: "kulcha, aloo kulcha, stuffed kulcha", r: "n", $: 90 }],
    ["Tawa Roti", "vg", "Thin whole wheat roti from the tawa.", { a: "chapati, phulka, chapatti", $: 15 }],
    ["Rumali Roti", "v", "Paper-thin handkerchief bread.", { a: "roomali roti", $: 40 }],
    ["Malabar Parotta", "v", "Flaky layered Kerala parotta.", { a: "kerala parotta, parotta, porotta", r: "s", $: 40 }],
  ],
  rice: [
    ["Steamed Rice", "vg", "Plain basmati rice.", { a: "plain rice, white rice", $: 120 }],
    ["Jeera Rice", "vg", "Basmati rice tempered with cumin.", { a: "zeera rice", $: 150 }],
    ["Veg Pulao", "vg", "Fragrant rice cooked with vegetables.", { a: "veg pulav, vegetable pulao", $: 180 }],
    ["Veg Biryani", "v", "Layered rice with vegetables and spices.", { p: HF, a: "vegetable biryani, veg biriyani", $: 220 }],
    ["Paneer Biryani", "v", "Dum biryani with paneer.", { p: HF, $: 260 }],
    ["Chicken Biryani", "n", "Dum-cooked rice with spiced chicken.", { p: HF, a: "chicken biriyani, murgh biryani, chicken biriani", $: 280 }],
    ["Hyderabadi Chicken Biryani", "n", "Hyderabadi dum biryani with saffron.", { p: HF, a: "hyderabadi biryani", r: "s", $: 320 }],
    ["Mutton Biryani", "n", "Dum-cooked rice with tender mutton.", { p: HF, a: "mutton biriyani, gosht biryani", $: 360 }],
    ["Egg Biryani", "n", "Biryani with masala eggs.", { p: HF, a: "anda biryani", $: 220 }],
    ["Kolkata Chicken Biryani", "n", "Light, fragrant biryani with potato and egg.", { p: HF, a: "calcutta biryani", r: "e", $: 300 }],
    ["Curd Rice", "v", "Rice with yoghurt and tempering.", { a: "dahi chawal, thayir sadam", r: "s", $: 140 }],
    ["Lemon Rice", "vg", "Tangy rice with peanuts and curry leaves.", { a: "chitranna", r: "s", $: 140 }],
  ],
  thali: [
    ["Veg Thali", "v", "Dal, two sabzis, rice, roti, salad and a sweet.", { a: "vegetarian thali, veg meal", $: 220 }],
    ["Special Veg Thali", "v", "Paneer, dal, two sabzis, rice, breads, raita and a sweet.", { a: "deluxe thali", $: 320 }],
    ["Non-Veg Thali", "n", "Chicken curry, dal, rice, roti, salad and a sweet.", { a: "chicken thali", $: 320 }],
    ["Gujarati Thali", "v", "Unlimited Gujarati meal with farsan and sweet.", { r: "w", $: 350 }],
    ["South Indian Meals", "v", "Rice, sambar, rasam, poriyal, curd and papad.", { a: "meals, south indian thali, banana leaf meals", r: "s", $: 180 }],
    ["Rajma Chawal", "vg", "Rajma with steamed rice.", { r: "n", $: 160 }],
    ["Chole Chawal", "vg", "Chole with steamed rice.", { a: "chole rice", r: "n", $: 160 }],
    ["Chole Bhature", "v", "Spiced chole with fluffy fried bhature.", { a: "chole bhature, chhole bhature, chole bature", r: "n", $: 160 }],
  ],
  "south-indian": [
    ["Plain Dosa", "vg", "Crisp rice-lentil crepe with sambar and chutney.", { a: "sada dosa, dosai", r: "s", $: 90 }],
    ["Masala Dosa", "vg", "Crisp dosa with spiced potato filling.", { a: "masala dosai, masal dosa", r: "s", $: 120 }],
    ["Mysore Masala Dosa", "vg", "Dosa with red chutney and potato filling.", { a: "mysore dosa", r: "s", $: 140 }],
    ["Onion Uttapam", "vg", "Thick rice pancake topped with onion.", { a: "uthappam, uttapa, onion uthappam", r: "s", $: 120 }],
    ["Rava Dosa", "vg", "Lacy semolina dosa.", { a: "rava dosai", r: "s", $: 130 }],
    ["Paneer Dosa", "v", "Dosa with spiced paneer filling.", { $: 160 }],
    ["Idli Sambar", "vg", "Steamed rice cakes with sambar and chutney.", { p: "2 pcs/4 pcs", a: "idly, idli", r: "s", $: 70 }],
    ["Medu Vada", "vg", "Crisp lentil doughnuts with sambar.", { p: "2 pcs/4 pcs", a: "vada sambar, medhu vada, uddina vada", r: "s", $: 80 }],
    ["Upma", "vg", "Savoury semolina with vegetables.", { a: "uppittu, rava upma", r: "s", $: 70 }],
    ["Pongal", "v", "Rice and lentils with pepper and ghee.", { a: "ven pongal", r: "s", $: 90 }],
  ],
  chinese: [
    ["Veg Hakka Noodles", "vg", "Wok-tossed noodles with vegetables.", { p: HF, a: "hakka noodles, veg noodles, chowmein", $: 180 }],
    ["Chicken Hakka Noodles", "n", "Wok-tossed noodles with chicken.", { p: HF, a: "chicken noodles, chicken chowmein", $: 220 }],
    ["Schezwan Noodles", "vg", "Spicy noodles in Schezwan sauce.", { p: HF, a: "szechuan noodles, schezuan noodles", $: 200 }],
    ["Veg Chowmein", "vg", "Street-style chowmein with vegetables.", { p: HF, a: "chow mein, chaumin", r: "n e", $: 120 }],
    ["Veg Fried Rice", "vg", "Wok-fried rice with vegetables.", { p: HF, a: "fried rice", $: 180 }],
    ["Chicken Fried Rice", "n", "Wok-fried rice with chicken and egg.", { p: HF, $: 220 }],
    ["Schezwan Fried Rice", "vg", "Spicy fried rice in Schezwan sauce.", { p: HF, a: "szechuan fried rice", $: 200 }],
    ["Egg Fried Rice", "n", "Fried rice with scrambled egg.", { p: HF, $: 180 }],
    ["Spring Rolls", "vg", "Crispy rolls with vegetable filling.", { a: "veg spring roll, spring roll", $: 180 }],
    ["Chilli Garlic Noodles", "vg", "Noodles with chilli and burnt garlic.", { a: "chilly garlic noodles", $: 200 }],
    ["Manchurian Fried Rice Combo", "vg", "Veg Manchurian gravy with fried rice.", { a: "manchurian rice", $: 240 }],
  ],
  momos: [
    ["Veg Steamed Momos", "vg", "Steamed dumplings with vegetable filling.", { p: "6 pcs/10 pcs", a: "veg momo, momos", $: 100 }],
    ["Chicken Steamed Momos", "n", "Steamed dumplings with chicken filling.", { p: "6 pcs/10 pcs", a: "chicken momo", $: 130 }],
    ["Paneer Momos", "v", "Steamed dumplings with paneer filling.", { p: "6 pcs/10 pcs", $: 130 }],
    ["Fried Momos", "vg", "Crisp fried vegetable momos.", { p: "6 pcs/10 pcs", a: "fry momos", $: 120 }],
    ["Tandoori Momos", "v", "Momos in tandoori masala, chargrilled.", { p: "6 pcs/10 pcs", a: "tandoori momo", $: 160 }],
    ["Kurkure Momos", "v", "Extra crunchy coated momos.", { p: "6 pcs/10 pcs", a: "crispy momos", $: 160 }],
  ],
  rolls: [
    ["Paneer Kathi Roll", "v", "Paneer tikka wrapped in paratha.", { a: "paneer roll, paneer frankie", $: 150 }],
    ["Chicken Kathi Roll", "n", "Chicken tikka wrapped in paratha.", { a: "chicken roll, chicken frankie", $: 170 }],
    ["Egg Roll", "n", "Paratha with egg, onion and sauces.", { a: "anda roll", r: "e", $: 90 }],
    ["Veg Frankie", "v", "Spiced potato wrap, Mumbai style.", { a: "veg roll, frankie", r: "w", $: 100 }],
    ["Chicken Shawarma", "n", "Grilled chicken in pita with garlic sauce.", { a: "shawarma, shwarma, chicken shawarma roll", $: 150 }],
  ],
  burgers: [
    ["Veg Burger", "v", "Crispy vegetable patty with lettuce and mayo.", { a: "veggie burger", $: 120 }],
    ["Aloo Tikki Burger", "v", "Spiced potato patty burger.", { a: "aloo tikki burger", $: 100 }],
    ["Paneer Burger", "v", "Crispy paneer patty burger.", { $: 160 }],
    ["Cheese Burger", "v", "Veg patty with a slice of cheese.", { a: "cheeseburger", $: 150 }],
    ["Chicken Burger", "n", "Crispy chicken patty burger.", { a: "crispy chicken burger", $: 170 }],
  ],
  pizza: [
    ["Margherita Pizza", "v", "Tomato sauce, mozzarella and basil.", { p: "Small/Medium/Large", a: "margarita pizza, margherita", $: 220 }],
    ["Farmhouse Pizza", "v", "Onion, capsicum, tomato and mushroom.", { p: "Small/Medium/Large", a: "farm house pizza", $: 280 }],
    ["Paneer Tikka Pizza", "v", "Paneer tikka, onion and capsicum.", { p: "Small/Medium/Large", $: 320 }],
    ["Veggie Supreme Pizza", "v", "Loaded with vegetables and cheese.", { p: "Small/Medium/Large", a: "veg supreme", $: 320 }],
    ["Chicken Tikka Pizza", "n", "Chicken tikka with onion and capsicum.", { p: "Small/Medium/Large", $: 360 }],
  ],
  sandwiches: [
    ["Veg Sandwich", "v", "Fresh vegetables with green chutney.", { a: "vegetable sandwich", $: 80 }],
    ["Veg Grilled Sandwich", "v", "Grilled sandwich with vegetables and cheese.", { a: "grill sandwich", $: 120 }],
    ["Bombay Masala Sandwich", "v", "Spiced potato and veggies, Mumbai style.", { a: "bombay sandwich, masala toast", r: "w", $: 110 }],
    ["Club Sandwich", "v", "Triple-decker with veggies, cheese and fries.", { $: 180 }],
    ["Chicken Sandwich", "n", "Grilled chicken with mayo.", { a: "chicken grilled sandwich", $: 160 }],
    ["Paneer Sandwich", "v", "Grilled sandwich with spiced paneer.", { $: 140 }],
  ],
  pasta: [
    ["White Sauce Pasta", "v", "Penne in creamy cheese sauce.", { a: "alfredo pasta, white pasta", $: 220 }],
    ["Red Sauce Pasta", "v", "Penne in tangy tomato sauce.", { a: "arrabbiata, arrabiata, red pasta", $: 210 }],
    ["Pink Sauce Pasta", "v", "Penne in creamy tomato sauce.", { a: "pink pasta, mix sauce pasta", $: 230 }],
    ["Chicken Pasta", "n", "Pasta with chicken in your choice of sauce.", { $: 260 }],
  ],
  breakfast: [
    ["Poha", "vg", "Flattened rice with peanuts and curry leaves.", { a: "pohe, kanda poha", r: "w", $: 60 }],
    ["Aloo Paratha", "v", "Stuffed potato paratha with curd and pickle.", { a: "aloo parantha, aloo prantha", r: "n", $: 90 }],
    ["Paneer Paratha", "v", "Stuffed paneer paratha with curd.", { a: "paneer parantha", r: "n", $: 120 }],
    ["Gobi Paratha", "v", "Stuffed cauliflower paratha.", { a: "gobhi paratha", r: "n", $: 100 }],
    ["Chole Kulche", "v", "Chole with soft kulcha.", { a: "chole kulche, chhole kulche", r: "n", $: 120 }],
    ["Puri Sabzi", "vg", "Fried puris with potato curry.", { a: "poori bhaji, puri bhaji, poori masala", $: 100 }],
    ["Masala Omelette", "n", "Two-egg omelette with onion and chilli.", { a: "omelet, omlet, anda omelette", $: 80 }],
    ["Bread Omelette", "n", "Omelette with toasted bread.", { a: "bread omlet", $: 90 }],
    ["Bread Butter", "v", "Toasted bread with butter.", { a: "bread butter toast, butter toast", $: 50 }],
    ["Bun Maska", "v", "Soft bun with butter.", { a: "maska bun", r: "w", $: 50 }],
  ],
  salads: [
    ["Green Salad", "vg", "Cucumber, onion, tomato and carrot.", { a: "salad, fresh salad", $: 80 }],
    ["Boondi Raita", "v", "Yoghurt with crisp boondi.", { a: "raita", $: 80 }],
    ["Mix Veg Raita", "v", "Yoghurt with cucumber, onion and tomato.", { a: "veg raita, mixed raita", $: 90 }],
    ["Plain Curd", "v", "Fresh set curd.", { a: "dahi, curd", $: 60 }],
    ["Masala Papad", "v", "Roasted papad with onion and tomato.", { a: "papad", $: 50 }],
  ],
  "hot-drinks": [
    ["Masala Chai", "v", "House-spiced milk tea.", { p: "Cup/Kulhad", a: "masala tea, chai", $: 30 }],
    ["Adrak Chai", "v", "Milk tea with fresh ginger.", { a: "ginger tea, adrak wali chai", $: 30 }],
    ["Elaichi Chai", "v", "Milk tea with cardamom.", { a: "cardamom tea, ilaichi chai", $: 30 }],
    ["Cutting Chai", "v", "Half glass of strong, sweet tea.", { a: "cutting tea", r: "w", $: 20 }],
    ["Kulhad Chai", "v", "Chai served in a clay cup.", { a: "kullad chai, kulhad tea", r: "n", $: 40 }],
    ["Plain Chai", "v", "Simple milk tea.", { a: "normal chai, regular tea, tea, chai", $: 20 }],
    ["Lemon Tea", "vg", "Black tea with lemon.", { a: "nimbu chai", $: 30 }],
    ["Green Tea", "vg", "Light, refreshing green tea.", { $: 50 }],
    ["Filter Coffee", "v", "South Indian decoction coffee with milk.", { a: "filter kaapi, madras coffee", r: "s", $: 40 }],
    ["Hot Coffee", "v", "Frothy milk coffee.", { a: "coffee, nescafe", $: 50 }],
    ["Cappuccino", "v", "Espresso with steamed milk foam.", { p: PORTION, a: "capuccino, cappucino", $: 140 }],
    ["Café Latte", "v", "Espresso with lots of steamed milk.", { p: PORTION, a: "latte, cafe latte", $: 150 }],
    ["Americano", "vg", "Espresso with hot water.", { $: 120 }],
    ["Hot Chocolate", "v", "Rich cocoa with steamed milk.", { $: 150 }],
    ["Haldi Doodh", "v", "Turmeric milk.", { a: "turmeric latte, haldi milk", $: 60 }],
  ],
  "cold-drinks": [
    ["Sweet Lassi", "v", "Chilled sweet yoghurt drink.", { a: "lassi, meethi lassi", r: "n", $: 80 }],
    ["Salted Lassi", "v", "Chilled salted yoghurt drink.", { a: "namkeen lassi, salt lassi", r: "n", $: 70 }],
    ["Mango Lassi", "v", "Yoghurt shaken with mango.", { $: 110 }],
    ["Chaas", "v", "Spiced buttermilk.", { a: "buttermilk, chhachh, mattha, majjige", $: 50 }],
    ["Cold Coffee", "v", "Chilled blended coffee.", { p: PORTION, a: "cold coffe, iced coffee", $: 130 }],
    ["Chocolate Shake", "v", "Thick chocolate milkshake.", { a: "chocolate milkshake", $: 150 }],
    ["Oreo Shake", "v", "Milkshake blended with Oreo.", { a: "oreo milkshake", $: 160 }],
    ["Mango Shake", "v", "Fresh mango milkshake.", { a: "mango milkshake", $: 140 }],
    ["Banana Shake", "v", "Banana milkshake.", { $: 110 }],
    ["Fresh Lime Soda", "vg", "Sweet or salted lime soda.", { a: "lime soda, nimbu soda, fresh lime", $: 80 }],
    ["Nimbu Pani", "vg", "Fresh lemonade.", { a: "shikanji, shikanjvi, lemonade, lemon water", $: 50 }],
    ["Masala Coke", "vg", "Cola with chaat masala and lime.", { $: 80 }],
    ["Virgin Mojito", "vg", "Mint, lime and soda.", { a: "mojito, mint mojito", $: 150 }],
    ["Blue Lagoon", "vg", "Blue curaçao mocktail with lime and soda.", { a: "blue lagoon mocktail", $: 160 }],
    ["Iced Tea", "vg", "Chilled lemon iced tea.", { a: "ice tea, lemon iced tea", $: 120 }],
    ["Jaljeera", "vg", "Tangy cumin-mint cooler.", { a: "jal jeera", r: "n", $: 50 }],
    ["Fresh Juice", "vg", "Seasonal fresh fruit juice.", { a: "juice, orange juice, mosambi juice, watermelon juice", $: 100 }],
    ["Mineral Water", "vg", "Packaged drinking water.", { a: "water bottle, water", $: 20 }],
    ["Soft Drink", "vg", "Chilled aerated drink.", { a: "cold drink, coke, pepsi, sprite, thums up", $: 40 }],
  ],
  desserts: [
    ["Gulab Jamun", "v", "Warm milk dumplings in sugar syrup.", { p: "2 pcs/4 pcs", a: "gulab jamoon, gulabjamun", $: 60 }],
    ["Rasmalai", "v", "Soft cottage cheese discs in saffron milk.", { p: "2 pcs/4 pcs", a: "ras malai", $: 90 }],
    ["Rasgulla", "v", "Spongy cottage cheese balls in syrup.", { p: "2 pcs/4 pcs", a: "rasagola, rosogolla, rasgolla", r: "e", $: 50 }],
    ["Gajar Halwa", "v", "Slow-cooked carrot pudding.", { a: "gajar ka halwa, carrot halwa", r: "n", $: 120 }],
    ["Moong Dal Halwa", "v", "Rich lentil halwa with ghee.", { a: "moong halwa", r: "n w", $: 140 }],
    ["Kheer", "v", "Rice pudding with cardamom.", { a: "rice kheer, payasam, payesh", $: 90 }],
    ["Phirni", "v", "Ground rice pudding set in clay pots.", { a: "firni", r: "n", $: 100 }],
    ["Kulfi", "v", "Dense Indian ice cream.", { a: "malai kulfi, matka kulfi", $: 80 }],
    ["Ice Cream", "v", "Vanilla, chocolate or strawberry.", { p: "1 scoop/2 scoops", a: "icecream", $: 80 }],
    ["Brownie with Ice Cream", "v", "Warm chocolate brownie with vanilla ice cream.", { a: "sizzling brownie, brownie", $: 180 }],
    ["Jalebi", "v", "Crisp, syrupy spirals.", { a: "jilebi, jalebi rabri", $: 60 }],
    ["Mishti Doi", "v", "Sweet set yoghurt.", { a: "mishti dahi", r: "e", $: 60 }],
    ["Shahi Tukda", "v", "Fried bread in sweetened rabri.", { a: "shahi tukra", $: 140 }],
  ],
};

const REGION_CODE: Record<string, Region> = { n: "north", s: "south", w: "west", e: "east" };

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const CATALOG_DISHES: CatalogDish[] = Object.entries(ROWS).flatMap(
  ([categoryId, rows]) =>
    rows.map(([name, diet, description, extra = {}]) => ({
      id: slug(name),
      name,
      categoryId,
      tags: DIET[diet],
      description,
      portions: extra.p ? extra.p.split("/") : [],
      aliases: extra.a ? extra.a.split(",").map((a) => a.trim()).filter(Boolean) : [],
      regions: extra.r ? extra.r.split(" ").map((r) => REGION_CODE[r]).filter(Boolean) : [],
      examplePrice: extra.$ ?? 0,
    })),
);
