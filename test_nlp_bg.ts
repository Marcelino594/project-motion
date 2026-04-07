import nlp from 'compromise';

const prompt = "Tiny red heart with heartbeat effect, white background";
const doc = nlp(prompt.toLowerCase());
const bgMatch = doc.match('#Color? (background|bg|canvas|backdrop)');
console.log('Match:', bgMatch.text());
const colorMatch = bgMatch.match('#Color');
console.log('Color:', colorMatch.text());
