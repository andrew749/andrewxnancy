import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptLetter, decryptLetter } from '../util/letter.mjs';

const questions = ['Which fruit?', 'Which color?'];
const answers = ['pear', 'blue'];
const text = 'Hello ❤️\nSecond line';
const letter = await encryptLetter(text, questions, answers);

test('JSON round trip handles Unicode, case and whitespace', async () => {
    assert.equal(await decryptLetter(JSON.parse(JSON.stringify(letter)), [' Pear ', 'ＢＬＵＥ']), text);
    assert.deepEqual(Object.keys(letter).sort(), ['ciphertext', 'iv', 'questions', 'salt', 'version']);
    const fresh = await encryptLetter(text, questions, answers);
    for (const field of ['salt', 'iv', 'ciphertext']) assert.notEqual(letter[field], fresh[field]);
});

test('requires every answer in order and preserves answer boundaries', async () => {
    for (const attempt of [['pear'], ['pear', '  '], ['pear', 'red'], ['blue', 'pear'], ['pea', 'rblue']]) {
        await assert.rejects(decryptLetter(letter, attempt));
    }
});

test('rejects unsupported formats, modified questions and damaged ciphertext', async () => {
    const bytes = Buffer.from(letter.ciphertext, 'base64');
    bytes[0] ^= 1;
    for (const change of [{ version: 2 }, { questions: ['Other?', questions[1]] },
        { ciphertext: bytes.toString('base64') }]) {
        await assert.rejects(decryptLetter({ ...letter, ...change }, answers));
    }
});
