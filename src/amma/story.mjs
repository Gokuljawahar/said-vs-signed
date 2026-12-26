// One whole story for comparing two ways of telling: phrase by phrase, and one picture at a time.
export const STORY = {
  id: "moon-cap", lang: "ta",
  credit: "The Moon and the Cap. Text: Rohini Nilekani. Illustration: Angie & Upesh. Tamil translation: S. Jayaraman. Pratham Books, StoryWeaver. CC BY 4.0.",
  source: "https://storyweaver.org.in/stories/608-nillavum-toppiyum",
  pages: [
    "நாங்கள் எல்லோரும் தசரா விழாவுக்கு சென்றோம்.",
    "அப்பா சிண்டுவுக்கு அலங்காரமான கண்ணாடி வாங்கிக் கொடுத்தார். அம்மா எனக்கு நீல நிறத் தொப்பி வாங்கிக் கொடுத்தார். சின்ன பாப்பாவுக்கு இனிப்பு மிட்டாய் கிடைத்தது.",
    "வீடு திரும்பும்பொழுது, பலமாக காற்று வீசியதில் என் தொப்பி பறந்துபோனது.",
    "ஒரு பழைய அரசமரத்தின் கிளையில் போய் என் தொப்பி மாட்டிக்கொண்டது.",
    "நான் மிகவும் அழுதேன். என் இரவு உணவைக்கூட நான் சாப்பிடவில்லை.",
    "இரவு வானில் நிலவு தவழ்ந்துவந்தது. அது அரசமரத்தில் இருந்த என் தொப்பியைப் பார்த்தது.",
    "அது என் தொப்பியை அணிந்து பார்த்தது. சந்தோஷமாகச் சிரித்தது. நானும் சிரித்தேன்.",
    "அடுத்த நாள் பள்ளியிலிருந்து வந்ததும், என் அம்மா பளபளக்கும் புதிய சிவப்புத் தொப்பி ஒன்றைக் கொடுத்தார். “நிலா அனுப்பியது” என்றும் சொன்னார்.",
    "அன்றிரவு நானும் நிலவும் புன்னகை செய்தோம். நாங்கள் மகிழ்ச்சியாக இருந்தோம். அவரவர் தொப்பியை அணிந்துகொண்டு",
    "சூரியனுக்கும் ஒரு தொப்பி வேண்டுமென்று நீங்கள் நினைக்கிறீர்களா?",
    "நான் இன்று எந்தத் தொப்பி அணிந்துள்ளேன் என்று உங்களால் ஊகிக்கமுடிகிறதா?"
  ],
};
const SENTENCE_END = /[.!?\u0964][\u2019\u201d"')]*$/u;
/** One part for each picture page. A page of more than three sentences becomes several parts with the same picture. No word changes. */
export function partsOf(pages) {
  return pages.flatMap((text, i) => {
    const sentences = [[]];
    for (const w of text.trim().split(/\s+/)) { sentences.at(-1).push(w); if (SENTENCE_END.test(w)) sentences.push([]); }
    const full = sentences.filter((s) => s.length).map((s) => s.join(" ")), n = Math.ceil(full.length / 3), out = [];
    for (let k = 0, at = 0; k < n; k++) { const size = Math.ceil((full.length - at) / (n - k)); out.push({ picture: i + 1, text: full.slice(at, at + size).join(" ") }); at += size; }
    return out;
  });
}
