// The two books used in the Stage 1 test. Each book's licence was checked in the Pratham Books source collection.
const CC = "https://creativecommons.org/licenses/by/4.0/";
export const BOOKS = {
  ml: {
    code: "ml-IN", name: "Malayalam", script: /\p{Script=Malayalam}/u, voice: "anagha_ml_companion", title: "അമ്മുവിന്റെ നായക്കുട്ടി",
    // Pages 1 and 2 of the book, on one sheet, so the test has enough phrases
    text: ["അമ്മുവിന് ഒരു നായക്കുട്ടി ഉണ്ടായിരുന്നില്ല. പക്ഷെ അവൾ സ്കൂളിൽ എല്ലാവരോടും പറഞ്ഞു അവൾക്കൊരു നായക്കുട്ടി ഉണ്ടെന്ന്.",
      "\"എൻറ്റെ നായക്കുട്ടിയുടെ പേര് ശങ്കർ എന്നാണ്,\" എന്ന് അവൾ വേണുവിനോട്‌ പറഞ്ഞു.", "\"ശങ്കർ പഴം കഴിക്കും,\" എന്ന് അവൾ അബ്ദുള്ളിനോട് പറഞ്ഞു.",
      "\"ശങ്കറിന് കറുപ്പ് നിറമാണ്,\" എന്ന് അവൾ കുമാരിയോട് പറഞ്ഞു.", "\"ശങ്കർ എൻറ്റെ ഒപ്പം പന്ത് കളിക്കും,\" എന്ന് അവൾ ഉണ്ണിയോട് പറഞ്ഞു."],
    credit: "Ammu's Puppy. Text: Sowmya Rajendran. Illustration: Soumya Menon. Malayalam translation: Sreedevi Gopakumar. Pratham Books, StoryWeaver. CC BY 4.0. Two pages combined on one sheet for testing.",
    source: "https://storyweaver.org.in/stories/1773-ammuvinte-naayakkutti", licence: CC,
  },
  ta: {
    code: "ta-IN", name: "Tamil", script: /\p{Script=Tamil}/u, voice: "meenakshi_ta_narration", title: "தூங்குமூஞ்சி பீமா!",
    text: ["பீமாவிற்கு தூங்குவது என்றால் மிகவும் பிடிக்கும். சீக்கிரம் எழுந்திருக்கவே முடியாது.", "சலவைத் தொழிலாளி ராமு அடிக்கடி பீமாவை கோபித்துக் கொள்வார்.",
      "ஒரு நாள் பசு கெளரி கேட்டது: 'ஏன் பீமா, வருத்தமாக இருக்கிறாய்?'",
      "பீமா சொல்லியது: 'என்னால் காலையில் சீக்கிரமாக எழுந்திருக்க முடிவதேயில்லை. ராமு தினமும் என்னைப் பார்த்து சத்தம் போடுகிறார். தினமும் காலையில் என்னை நீ எழுப்புகிறாயா, ப்ளீஸ்?'",
      "'நிச்சயம் எழுப்புகிறேன்' என்றது கெளரி. அடுத்த நாள் விடியற்காலை கெளரி 'ம்மா..!' என்று சத்தமாக குரல் எழுப்பியது. ஆனால் பீமா எழுந்திருக்கவில்லை."],
    credit: "Sleepyhead Bheema. Text: Kiran Kasturia. Illustration: Shweta Mohapatra. Tamil translation: Ranjani Narayanan. Pratham Books, StoryWeaver. CC BY 4.0. Two pages combined on one sheet for testing.",
    source: "https://storyweaver.org.in/stories/2106-thoongumoonji-bheema", licence: CC,
  },
};
export const sheet = (id) => { const b = BOOKS[id]; return `<!DOCTYPE html><html lang="${id}"><meta charset="utf-8"><title>Page to photograph</title><style>
body{margin:0;background:#222}main{box-sizing:border-box;width:900px;margin:0 auto;background:#fff;padding:36px 60px 24px;font:27px/1.6 "Nirmala UI","Noto Sans ${b.name}",sans-serif;color:#111}
img{width:100%;max-height:330px;object-fit:contain}p{margin:0 0 12px}small{display:block;font:12px/1.4 sans-serif;color:#555;margin-top:18px}@media print{body{background:#fff}}</style>
<main><img src="/sheet/${id}.jpg" alt="">${b.text.map((t) => `<p>${t}</p>`).join("")}<small lang="en">${b.credit}</small></main></html>`; };
