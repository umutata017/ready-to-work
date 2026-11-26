import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Speech-to-text with the browser's built-in recognition (Chrome on Android, Safari on iPhone).
 * Nothing is uploaded by the app itself; the browser handles the speech.
 * Browsers only allow the microphone on https or localhost.
 */

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionErrorEvent = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => Recognition;

export type DictationSupport = "supported" | "insecure" | "unsupported";

/** Languages the report can be spoken in. The phone's own language is not used: it may be neither. */
export const DICTATION_LANGUAGES = [
  { code: "en-GB", label: "English" },
  { code: "nl-NL", label: "Nederlands" },
] as const;
export type DictationLanguage = (typeof DICTATION_LANGUAGES)[number]["code"];

const LANGUAGE_KEY = "advantiq.dictationLanguage";

export function savedDictationLanguage(): DictationLanguage {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    if (DICTATION_LANGUAGES.some((l) => l.code === saved)) return saved as DictationLanguage;
  } catch {
    // Private mode: fall through to the default.
  }
  return navigator.language.toLowerCase().startsWith("nl") ? "nl-NL" : "en-GB";
}

export function saveDictationLanguage(code: DictationLanguage): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    // Not remembered in private mode; still used for this visit.
  }
}

function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function dictationSupport(): DictationSupport {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  return recognitionConstructor() ? "supported" : "unsupported";
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow the microphone for this site in your browser settings.",
  "service-not-allowed": "Microphone access was blocked. Allow the microphone for this site in your browser settings.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection.",
};

/** Adds spoken text to what is already written, with a space or new sentence in between. */
export function appendDictation(existing: string, spoken: string): string {
  const text = spoken.trim();
  if (!text) return existing;
  const sentence = text.charAt(0).toLocaleUpperCase() + text.slice(1);
  if (!existing.trim()) return sentence;
  const spacer = /\s$/.test(existing) ? "" : " ";
  return existing + spacer + (/[.!?]\s*$/.test(existing) ? sentence : text);
}

export function useDictation(onFinalText: (text: string) => void, language: DictationLanguage) {
  const [support, setSupport] = useState<DictationSupport>("unsupported");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const wanted = useRef(false); // the user still wants to record (browsers stop after a pause)
  const onText = useRef(onFinalText);
  onText.current = onFinalText;

  useEffect(() => setSupport(dictationSupport()), []);
  useEffect(() => () => {
    wanted.current = false;
    recognition.current?.abort();
  }, []);

  const stop = useCallback(() => {
    wanted.current = false;
    recognition.current?.stop();
    setListening(false);
    setInterim("");
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionConstructor();
    if (!Ctor || !window.isSecureContext) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = language;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        if (result.isFinal) onText.current(result[0].transcript);
        else pending += result[0].transcript;
      }
      setInterim(pending);
    };
    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      wanted.current = false;
      setError(ERRORS[event.error] ?? "Recording stopped because of an error. Try again.");
    };
    rec.onend = () => {
      setInterim("");
      // Phones end recognition after a short silence; keep going until the user taps Stop.
      if (wanted.current) {
        try {
          rec.start();
          return;
        } catch {
          wanted.current = false;
        }
      }
      setListening(false);
    };
    recognition.current = rec;
    wanted.current = true;
    try {
      rec.start();
      setListening(true);
    } catch {
      wanted.current = false;
      setError("Recording could not start. Try again.");
    }
  }, [language]);

  return { support, listening, interim, error, start, stop };
}
