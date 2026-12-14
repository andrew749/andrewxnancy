const utf8 = new TextEncoder();
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));

function encode(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

// Version 1 fixes the KDF parameters. Never accept an iteration count from a file.
async function parameters({ version, questions, salt, iv }, answers) {
    if (version !== 1 || !Array.isArray(questions) || !questions.length ||
        questions.length !== answers.length || !questions.every(q => typeof q === 'string' && q.trim()) ||
        decode(salt).length !== 16 || decode(iv).length !== 12) {
        throw new Error('Invalid letter metadata or answer count');
    }

    // Fixed-width digests keep answer boundaries unambiguous.
    const material = new Uint8Array(32 * answers.length);
    for (const [i, answer] of answers.entries()) {
        const normalized = answer.normalize('NFKC').trim().toLowerCase();
        if (!normalized) throw new Error('Empty answer');
        const hash = await crypto.subtle.digest('SHA-256', utf8.encode(normalized));
        material.set(new Uint8Array(hash), i * 32);
    }
    const base = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', salt: decode(salt), iterations: 600000 },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
    const additionalData = utf8.encode(JSON.stringify([version, questions]));
    return { key, algorithm: { name: 'AES-GCM', iv: decode(iv), additionalData } };
}

export async function encryptLetter(text, questions, answers) {
    const header = {
        version: 1, questions,
        salt: encode(crypto.getRandomValues(new Uint8Array(16))),
        iv: encode(crypto.getRandomValues(new Uint8Array(12)))
    };
    const { key, algorithm } = await parameters(header, answers);
    const encrypted = await crypto.subtle.encrypt(algorithm, key, utf8.encode(text));
    return { ...header, ciphertext: encode(new Uint8Array(encrypted)) };
}

export async function decryptLetter(letter, answers) {
    const { key, algorithm } = await parameters(letter, answers);
    const bytes = await crypto.subtle.decrypt(algorithm, key, decode(letter.ciphertext));
    return new TextDecoder().decode(bytes);
}
