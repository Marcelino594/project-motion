import nlp from 'compromise';

const text = "Tiny red heart with heartbeat effect";
const doc = nlp(text.toLowerCase());
const nouns = doc.nouns().out('array');
console.log('Nouns:', nouns);
