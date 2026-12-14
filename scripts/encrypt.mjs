import { readFileSync, writeFileSync } from 'node:fs';
import { encryptLetter, decryptLetter } from '../util/letter.mjs';

const [, , source, destination] = process.argv;
if (!source || !destination) throw new Error('Usage: node scripts/encrypt.mjs LETTER OUTPUT < quiz.json');
const text = readFileSync(source, 'utf8');
const quiz = JSON.parse(readFileSync(0, 'utf8'));
const answers = quiz.map(item => item.answer);
const letter = await encryptLetter(text, quiz.map(item => item.question), answers);
if (await decryptLetter(letter, answers) !== text) throw new Error('Verification failed');
writeFileSync(destination, JSON.stringify(letter, null, 2) + '\n');
