import { parsePrompt } from './src/lib/parser.js';

const prompt = "Tiny red heart with heartbeat effect, white background";
const result = parsePrompt(prompt);
console.log(JSON.stringify(result, null, 2));
