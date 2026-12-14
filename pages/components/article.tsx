import React, { useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { decryptLetter } from "../../util/letter.mjs";
import styles from "../styles.module.css";

interface Letter {
    version: number;
    questions: string[];
    salt: string;
    iv: string;
    ciphertext: string;
}

export default function Article({ articleName }: { articleName: string }) {
    const [letter, setLetter] = useState<Letter>();
    const [text, setText] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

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
                if (data.version !== 1 || !Array.isArray(data.questions) || !data.questions.length ||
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
        const form = new FormData(event.currentTarget);
        const answers = letter.questions.map((_, i) => String(form.get(String(i)) ?? ""));
        setBusy(true);
        setError("");
        try {
            setText(await decryptLetter(letter, answers));
        } catch {
            setError("Couldn't unlock the letter. Check your answers and try again.");
        } finally {
            setBusy(false);
        }
    }

    if (text !== undefined) return <pre className={styles.letterContainer}>{text}</pre>;
    if (!letter) return error ? <Alert variant="danger">{error}</Alert> : <p>Loading…</p>;
    return (
        <Form onSubmit={unlock} autoComplete="off" method="post">
            <p>Answer all the questions to unlock your letter.</p>
            {letter.questions.map((question, i) => (
                <Form.Group key={i} className="mb-3" controlId={`answer-${i}`}>
                    <Form.Label>{question}</Form.Label>
                    <Form.Control name={String(i)} required disabled={busy} spellCheck={false} />
                </Form.Group>
            ))}
            {error && <Alert variant="danger">{error}</Alert>}
            <Button type="submit" disabled={busy}>{busy ? "Checking…" : "Unlock letter"}</Button>
        </Form>
    );
}
