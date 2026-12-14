const utf8 = new TextEncoder();
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));

function encode(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

const kdf = salt => ({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 });

async function answerKey(answers) {
    // Fixed-width digests keep answer boundaries unambiguous.
    const material = new Uint8Array(32 * answers.length);
    for (const [i, answer] of answers.entries()) {
        const normalized = answer.normalize('NFKC').trim().toLowerCase();
        if (!normalized) throw new Error('Empty answer');
        const hash = await crypto.subtle.digest('SHA-256', utf8.encode(normalized));
        material.set(new Uint8Array(hash), i * 32);
    }
    return crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey', 'deriveBits']);
}

// Check the entire prefix. A separate salt domain keeps checks distinct from the AES key.
async function prefixCheck(salt, answers) {
    const base = await answerKey(answers);
    const checkSalt = utf8.encode(`quiz-check-v2/${salt}/${answers.length}`);
    const bits = await crypto.subtle.deriveBits(kdf(checkSalt), base, 256);
    return encode(new Uint8Array(bits));
}

export async function checkProgress(letter, answers) {
    if (!answers.length || answers.length >= letter.questions.length) {
        throw new Error('Use decryption for the final answer');
    }
    return await prefixCheck(letter.salt, answers) === letter.checks[answers.length - 1];
}

// Version 2 fixes the KDF parameters. Never accept an iteration count from a file.
async function parameters({ version, questions, checks, salt, iv }, answers) {
    if (version !== 2 || !Array.isArray(questions) || !questions.length ||
        questions.length !== answers.length || !questions.every(q => typeof q === 'string' && q.trim()) ||
        !Array.isArray(checks) || checks.length !== questions.length - 1 ||
        decode(salt).length !== 16 || decode(iv).length !== 12) {
        throw new Error('Invalid letter metadata or answer count');
    }

    const base = await answerKey(answers);
    const key = await crypto.subtle.deriveKey(
        kdf(decode(salt)), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
    const additionalData = utf8.encode(JSON.stringify([version, questions, checks]));
    return { key, algorithm: { name: 'AES-GCM', iv: decode(iv), additionalData } };
}

export async function encryptLetter(text, questions, answers) {
    const header = {
        version: 2, questions, checks: [],
        salt: encode(crypto.getRandomValues(new Uint8Array(16))),
        iv: encode(crypto.getRandomValues(new Uint8Array(12)))
    };
    for (let i = 1; i < answers.length; i++) {
        header.checks.push(await prefixCheck(header.salt, answers.slice(0, i)));
    }
    const { key, algorithm } = await parameters(header, answers);
    const encrypted = await crypto.subtle.encrypt(algorithm, key, utf8.encode(text));
    return { ...header, ciphertext: encode(new Uint8Array(encrypted)) };
}

export async function decryptLetter(letter, answers) {
    const { key, algorithm } = await parameters(letter, answers);
    const bytes = await crypto.subtle.decrypt(algorithm, key, decode(letter.ciphertext));
    return new TextDecoder().decode(bytes);
}
