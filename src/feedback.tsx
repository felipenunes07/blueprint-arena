import { MessageSquare } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { api, messageOf } from "./api.ts";
import { MAX_FEEDBACK } from "./shared/limits.ts";

/** A button that opens a short form. What was typed stays if the box is closed or sending fails. */
export function Feedback() {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");
  const [error, setError] = useState("");

  function open() {
    if (state === "sent") setState("writing");
    setError("");
    box.current!.showModal();
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      await api("POST", "/feedback", { message, page: location.pathname });
      setMessage("");
      setState("sent");
    } catch (e) { setError(messageOf(e)); setState("writing"); }
  }
  return (
    <>
      <button className="btn ghost" onClick={open}><MessageSquare size={14} /> Feedback</button>
      <dialog ref={box} className="feedback" aria-labelledby={`${id}-title`} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
        {state === "sent" ? (
          <div className="feedback-body" role="status"><h2 id={`${id}-title`}>Thank you</h2><p>Your message was sent.</p><div className="feedback-actions"><button className="btn solid small" autoFocus onClick={() => box.current!.close()}>Close</button></div></div>
        ) : (
          <form className="feedback-body" onSubmit={send}>
            <h2 id={`${id}-title`}>Send feedback</h2>
            <label htmlFor={`${id}-text`}>What's wrong, missing or good?</label>
            <textarea id={`${id}-text`} required autoFocus rows={6} maxLength={MAX_FEEDBACK} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby={`${id}-note`} />
            <small id={`${id}-note`}>We'll also see your email and which page you're on.</small>
            {error && <p className="error dark" role="alert">{error}</p>}
            <div className="feedback-actions"><button className="btn solid small" disabled={state === "sending" || !message.trim()}>{state === "sending" ? "Sending…" : "Send"}</button><button type="button" className="btn ghost" onClick={() => box.current!.close()}>Cancel</button></div>
          </form>
        )}
      </dialog>
    </>
  );
}
