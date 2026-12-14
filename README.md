# Andrew ❤️ Nancy

The static site unlocks a letter locally over HTTPS or localhost. All prompts are visible together. The form checks the complete set of answers in the browser.

## Prepare a letter

Use Node 22. Keep the UTF-8 letter and quiz files under the ignored private/ directory, outside public/. The quiz is an ordered JSON array like this example with fictional answers.

```json
[
  {"question": "Which fruit?", "answer": "Pear"},
  {"question": "Which color?", "answer": "Blue"}
]
```

```sh
node scripts/encrypt.mjs private/letter.txt public/letters/christmas_2022 < private/quiz.json
npm ci
npm test
npm run dev
```

The command verifies the round trip before replacing the public file. Commit only the encrypted output for a letter. Keep a private backup of the originals.

## Format and limits

Version 1 normalizes each answer with NFKC, trims whitespace, lowercases it and hashes its UTF-8 bytes with SHA-256. The ordered 32-byte hashes are concatenated and fed to PBKDF2-HMAC-SHA-256 with 600,000 iterations and a fresh 16-byte salt. AES-256-GCM uses a fresh 12-byte IV and authenticates the version and questions as additional data. The JSON stores the questions, version, salt, IV and ciphertext including its tag. Neither the answers nor their hashes are stored.

Anyone with the file can try guesses offline. Use a strong private passphrase as one answer for sensitive new letters. Removing previously committed material does not erase Git history.
