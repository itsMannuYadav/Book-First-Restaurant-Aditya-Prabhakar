import { CATALOG_DISHES } from "@/data/dish-catalog";

/** Common dishes as Indian restaurants write them in Hindi. Names must match dish-catalog.ts, which supplies the veg mark. */
const SECTIONS: Array<{ id: string; hi: string; en: string; dishes: Record<string, string> }> = [
  {
    id: "soup", hi: "सूप", en: "Soups",
    dishes: {
      "Tomato Soup": "टमाटर सूप", "Sweet Corn Soup": "स्वीट कॉर्न सूप", "Manchow Soup": "मनचाउ सूप", "Hot & Sour Soup": "हॉट एंड सॉर सूप",
      "Lemon Coriander Soup": "लेमन कोरिएंडर सूप", "Chicken Sweet Corn Soup": "चिकन स्वीट कॉर्न सूप", "Chicken Manchow Soup": "चिकन मनचाउ सूप",
    },
  },
  {
    id: "starter", hi: "स्टार्टर और तंदूर", en: "Starters and tandoor",
    dishes: {
      "Paneer Tikka": "पनीर टिक्का", "Malai Paneer Tikka": "मलाई पनीर टिक्का", "Paneer Chilli": "पनीर चिल्ली", "Chilli Potato": "चिल्ली पोटैटो",
      "Honey Chilli Potato": "हनी चिल्ली पोटैटो", "Crispy Corn": "क्रिस्पी कॉर्न", "Veg Manchurian": "वेज मंचूरियन", "Gobi Manchurian": "गोभी मंचूरियन",
      "Hara Bhara Kebab": "हरा भरा कबाब", "Tandoori Soya Chaap": "तंदूरी सोया चाप", "Tandoori Mushroom": "तंदूरी मशरूम", "French Fries": "फ्रेंच फ्राइज़",
      "Chicken Tikka": "चिकन टिक्का", "Chicken Malai Tikka": "चिकन मलाई टिक्का", "Tandoori Chicken": "तंदूरी चिकन", "Afghani Chicken": "अफ़ग़ानी चिकन",
      "Chicken Seekh Kebab": "चिकन सीख कबाब", "Mutton Seekh Kebab": "मटन सीख कबाब", "Chicken Chilli": "चिकन चिल्ली", "Chicken 65": "चिकन 65",
      "Chicken Lollipop": "चिकन लॉलीपॉप", "Fish Tikka": "फिश टिक्का", "Fish Fry": "फिश फ्राई", "Amritsari Fish": "अमृतसरी फिश",
    },
  },
  {
    id: "chaat", hi: "चाट और नाश्ता", en: "Chaat and snacks",
    dishes: {
      "Samosa": "समोसा", "Kachori": "कचौड़ी", "Pani Puri": "पानी पूरी", "Dahi Puri": "दही पूरी", "Bhel Puri": "भेल पूरी", "Sev Puri": "सेव पूरी",
      "Papdi Chaat": "पापड़ी चाट", "Aloo Tikki Chaat": "आलू टिक्की चाट", "Samosa Chaat": "समोसा चाट", "Dahi Bhalla": "दही भल्ला", "Raj Kachori": "राज कचौड़ी",
      "Pav Bhaji": "पाव भाजी", "Vada Pav": "वड़ा पाव", "Misal Pav": "मिसल पाव", "Dabeli": "दाबेली", "Dhokla": "ढोकला", "Veg Pakora": "वेज पकौड़ा",
      "Paneer Pakora": "पनीर पकौड़ा", "Bread Pakora": "ब्रेड पकौड़ा", "Maggi": "मैगी", "Poha": "पोहा", "Puri Sabzi": "पूरी सब्ज़ी", "Chole Bhature": "छोले भटूरे",
      "Chole Kulche": "छोले कुलचे", "Aloo Paratha": "आलू पराठा", "Gobi Paratha": "गोभी पराठा", "Paneer Paratha": "पनीर पराठा", "Bread Butter": "ब्रेड बटर",
      "Bun Maska": "बन मस्का", "Bread Omelette": "ब्रेड ऑमलेट", "Masala Omelette": "मसाला ऑमलेट",
    },
  },
  {
    id: "sabzi", hi: "सब्ज़ी (वेज मेन कोर्स)", en: "Veg main course",
    dishes: {
      "Paneer Butter Masala": "पनीर बटर मसाला", "Shahi Paneer": "शाही पनीर", "Kadai Paneer": "कड़ाही पनीर", "Palak Paneer": "पालक पनीर",
      "Matar Paneer": "मटर पनीर", "Paneer Tikka Masala": "पनीर टिक्का मसाला", "Paneer Bhurji": "पनीर भुर्जी", "Malai Kofta": "मलाई कोफ़्ता", "Mix Veg": "मिक्स वेज",
      "Veg Kolhapuri": "वेज कोल्हापुरी", "Aloo Gobi": "आलू गोभी", "Jeera Aloo": "जीरा आलू", "Dum Aloo": "दम आलू", "Chole": "छोले", "Rajma": "राजमा",
      "Bhindi Masala": "भिंडी मसाला", "Baingan Bharta": "बैंगन भरता", "Mushroom Masala": "मशरूम मसाला", "Sarson Ka Saag": "सरसों का साग", "Kadhi Pakora": "कढ़ी पकौड़ा",
    },
  },
  {
    id: "dal", hi: "दाल", en: "Dal",
    dishes: { "Dal Makhani": "दाल मखनी", "Dal Tadka": "दाल तड़का", "Dal Fry": "दाल फ्राई", "Dal Tadka (Dhaba Style)": "ढाबा दाल तड़का" },
  },
  {
    id: "nonveg", hi: "नॉन-वेज मेन कोर्स", en: "Non-veg main course",
    dishes: {
      "Butter Chicken": "बटर चिकन", "Kadai Chicken": "कड़ाही चिकन", "Chicken Curry": "चिकन करी", "Chicken Tikka Masala": "चिकन टिक्का मसाला",
      "Chicken Changezi": "चिकन चंगेज़ी", "Mutton Curry": "मटन करी", "Mutton Rogan Josh": "मटन रोगन जोश", "Keema Matar": "कीमा मटर", "Fish Curry": "फिश करी",
      "Prawn Masala": "प्रॉन मसाला", "Egg Curry": "अंडा करी",
    },
  },
  {
    id: "roti", hi: "रोटी, नान और पराठा", en: "Breads",
    dishes: {
      "Tawa Roti": "तवा रोटी", "Tandoori Roti": "तंदूरी रोटी", "Butter Roti": "बटर रोटी", "Missi Roti": "मिस्सी रोटी", "Rumali Roti": "रूमाली रोटी",
      "Plain Naan": "सादा नान", "Butter Naan": "बटर नान", "Garlic Naan": "गार्लिक नान", "Laccha Paratha": "लच्छा पराठा", "Amritsari Kulcha": "अमृतसरी कुलचा",
    },
  },
  {
    id: "chawal", hi: "चावल और बिरयानी", en: "Rice and biryani",
    dishes: {
      "Steamed Rice": "सादा चावल", "Jeera Rice": "जीरा राइस", "Veg Pulao": "वेज पुलाव", "Curd Rice": "दही चावल", "Lemon Rice": "लेमन राइस",
      "Rajma Chawal": "राजमा चावल", "Chole Chawal": "छोले चावल", "Veg Biryani": "वेज बिरयानी", "Paneer Biryani": "पनीर बिरयानी", "Egg Biryani": "अंडा बिरयानी",
      "Chicken Biryani": "चिकन बिरयानी", "Hyderabadi Chicken Biryani": "हैदराबादी चिकन बिरयानी", "Mutton Biryani": "मटन बिरयानी",
    },
  },
  {
    id: "thali", hi: "थाली", en: "Thali",
    dishes: { "Veg Thali": "वेज थाली", "Special Veg Thali": "स्पेशल वेज थाली", "Gujarati Thali": "गुजराती थाली", "Non-Veg Thali": "नॉन-वेज थाली" },
  },
  {
    id: "south", hi: "साउथ इंडियन", en: "South Indian",
    dishes: {
      "Plain Dosa": "सादा डोसा", "Masala Dosa": "मसाला डोसा", "Mysore Masala Dosa": "मैसूर मसाला डोसा", "Rava Dosa": "रवा डोसा", "Paneer Dosa": "पनीर डोसा",
      "Onion Uttapam": "प्याज़ उत्तपम", "Idli Sambar": "इडली सांभर", "Medu Vada": "मेदू वड़ा", "Upma": "उपमा",
    },
  },
  {
    id: "chinese", hi: "चाइनीज़, मोमोज़ और रोल", en: "Chinese, momos and rolls",
    dishes: {
      "Veg Chowmein": "वेज चाउमीन", "Veg Hakka Noodles": "वेज हक्का नूडल्स", "Chicken Hakka Noodles": "चिकन हक्का नूडल्स", "Veg Fried Rice": "वेज फ्राइड राइस",
      "Egg Fried Rice": "एग फ्राइड राइस", "Chicken Fried Rice": "चिकन फ्राइड राइस", "Spring Rolls": "स्प्रिंग रोल", "Veg Steamed Momos": "वेज स्टीम मोमोज़",
      "Fried Momos": "फ्राइड मोमोज़", "Tandoori Momos": "तंदूरी मोमोज़", "Chicken Steamed Momos": "चिकन स्टीम मोमोज़", "Paneer Kathi Roll": "पनीर काठी रोल",
      "Egg Roll": "अंडा रोल", "Chicken Kathi Roll": "चिकन काठी रोल",
    },
  },
  {
    id: "fastfood", hi: "बर्गर, पिज़्ज़ा और सैंडविच", en: "Burgers, pizza and sandwiches",
    dishes: {
      "Veg Burger": "वेज बर्गर", "Aloo Tikki Burger": "आलू टिक्की बर्गर", "Paneer Burger": "पनीर बर्गर", "Chicken Burger": "चिकन बर्गर",
      "Margherita Pizza": "मार्गेरिटा पिज़्ज़ा", "Farmhouse Pizza": "फार्महाउस पिज़्ज़ा", "Paneer Tikka Pizza": "पनीर टिक्का पिज़्ज़ा", "Veg Sandwich": "वेज सैंडविच",
      "Veg Grilled Sandwich": "वेज ग्रिल्ड सैंडविच", "White Sauce Pasta": "व्हाइट सॉस पास्ता", "Red Sauce Pasta": "रेड सॉस पास्ता",
    },
  },
  {
    id: "raita", hi: "सलाद, रायता और पापड़", en: "Salad, raita and papad",
    dishes: { "Green Salad": "हरा सलाद", "Boondi Raita": "बूंदी रायता", "Mix Veg Raita": "मिक्स वेज रायता", "Plain Curd": "सादा दही", "Masala Papad": "मसाला पापड़" },
  },
  {
    id: "drinks", hi: "चाय, लस्सी और ठंडा", en: "Hot and cold drinks",
    dishes: {
      "Masala Chai": "मसाला चाय", "Adrak Chai": "अदरक चाय", "Elaichi Chai": "इलायची चाय", "Kulhad Chai": "कुल्हड़ चाय", "Lemon Tea": "लेमन टी", "Hot Coffee": "कॉफ़ी",
      "Filter Coffee": "फ़िल्टर कॉफ़ी", "Haldi Doodh": "हल्दी दूध", "Sweet Lassi": "मीठी लस्सी", "Salted Lassi": "नमकीन लस्सी", "Mango Lassi": "मैंगो लस्सी", "Chaas": "छाछ",
      "Cold Coffee": "कोल्ड कॉफ़ी", "Mango Shake": "मैंगो शेक", "Banana Shake": "बनाना शेक", "Nimbu Pani": "नींबू पानी", "Fresh Lime Soda": "फ्रेश लाइम सोडा",
      "Jaljeera": "जलजीरा", "Fresh Juice": "ताज़ा जूस", "Soft Drink": "कोल्ड ड्रिंक", "Mineral Water": "पानी की बोतल",
    },
  },
  {
    id: "meetha", hi: "मीठा", en: "Desserts",
    dishes: {
      "Gulab Jamun": "गुलाब जामुन", "Rasgulla": "रसगुल्ला", "Rasmalai": "रसमलाई", "Gajar Halwa": "गाजर का हलवा", "Moong Dal Halwa": "मूंग दाल हलवा", "Jalebi": "जलेबी",
      "Kheer": "खीर", "Phirni": "फिरनी", "Shahi Tukda": "शाही टुकड़ा", "Kulfi": "कुल्फ़ी", "Ice Cream": "आइसक्रीम",
    },
  },
];

export type HindiDish = { en: string; hi: string; nonVeg: boolean };
export type HindiSection = { id: string; hi: string; en: string; dishes: HindiDish[] };

const byName = new Map(CATALOG_DISHES.map((dish) => [dish.name, dish]));

export const HINDI_SECTIONS: HindiSection[] = SECTIONS.map((section) => ({
  ...section,
  dishes: Object.entries(section.dishes).map(([en, hi]) => {
    const dish = byName.get(en);
    if (!dish) throw new Error(`${en} is not in dish-catalog.ts`);
    return { en, hi, nonVeg: dish.tags.includes("non-veg") };
  }),
}));

export const HINDI_DISH_COUNT = HINDI_SECTIONS.reduce((sum, section) => sum + section.dishes.length, 0);
