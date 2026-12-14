import React, { useEffect, useRef, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { checkProgress, decryptLetter } from "../../util/letter.mjs";
import styles from "../styles.module.css";

interface Letter {
    version: number;
    questions: string[];
    checks: string[];
    salt: string;
    iv: string;
    ciphertext: string;
}

export default function Article({ articleName }: { articleName: string }) {
    const [letter, setLetter] = useState<Letter>();
    const [text, setText] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [accepted, setAccepted] = useState<string[]>([]);
    const input = useRef<HTMLInputElement>(null);
    const index = accepted.length;

    useEffect(() => {
        if (!busy) input.current?.focus();
    }, [letter, index, busy]);

    useEffect(() => {
        if (!window.crypto?.subtle) {
            setError("Open this page over HTTPS to unlock the letter.");
            return;
        }
        const controller = new AbortController();
        fetch(`/letters/${articleName}`, { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw new Error();
                return response.json();
            })
            .then(data => {
                if (data.version !== 2 || !Array.isArray(data.questions) || !data.questions.length ||
                    !Array.isArray(data.checks) || data.checks.length !== data.questions.length - 1 ||
                    !data.questions.every(q => typeof q === "string")) throw new Error();
                setLetter(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setError("Unable to load the letter. Please reload the page.");
            });
        return () => controller.abort();
    }, [articleName]);

    async function unlock(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!letter || busy) return;
        const answer = input.current?.value.trim();
        if (!answer) {
            setError("Enter an answer first.");
            return;
        }
        const answers = [...accepted, answer];
        setBusy(true);
        setError("");
        try {
            if (answers.length === letter.questions.length) {
                setText(await decryptLetter(letter, answers));
                setAccepted([]);
            } else if (await checkProgress(letter, answers)) {
                setAccepted(answers);
            } else {
                setError("That’s not quite right. Try again.");
            }
        } catch (err) {
            setError(err.name === "OperationError"
                ? "That didn't unlock the letter. Try this answer again."
                : "Couldn't check your answer. Please reload the page.");
        } finally {
            setBusy(false);
        }
    }

    if (text !== undefined) return <pre className={styles.letterContainer}>{text}</pre>;
    if (!letter) return error ? <Alert variant="danger">{error}</Alert> : <p>Loading…</p>;
    const last = index === letter.questions.length - 1;
    return (
        <Form onSubmit={unlock} autoComplete="off" method="post">
            <p role="status">{index > 0 && `${index} correct · `}Question {index + 1} of {letter.questions.length}</p>
            {accepted.map((_, i) => (
                <p key={i} className="text-success">✓ {letter.questions[i]}</p>
            ))}
            <Form.Group key={index} className="mb-3" controlId={`answer-${index}`}>
                <Form.Label>{letter.questions[index]}</Form.Label>
                <Form.Control ref={input} required disabled={busy} spellCheck={false}
                    isInvalid={!!error} onChange={() => setError("")} />
            </Form.Group>
            {error && <Alert variant="danger">{error}</Alert>}
            <Button type="submit" disabled={busy}>
                {busy ? "Checking…" : last ? "Unlock letter" : "Check answer"}
            </Button>
        </Form>
    );
}
