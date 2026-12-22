import { pickLocalVoice, readAloudTone, type Voice } from '@plauderkiste/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reading a bubble aloud with the browser's own speech synthesis (specification section 15.4).
 * Only a voice that works on the device itself is used: a voice that sends the text to a service
 * would carry the conversation out of the instance. Without such a voice there is no button.
 */

const synth = (): SpeechSynthesis | null => ('speechSynthesis' in window ? window.speechSynthesis : null);

function findVoice(language: string): SpeechSynthesisVoice | null {
  const voices = synth()?.getVoices() ?? [];
  return voices[pickLocalVoice(voices, language, navigator.language)] ?? null;
}

export type Reader = {
  /** The line that is being read aloud right now, by the id of its message. */
  reading: string | null;
  /** Reads a line, or stops if it is the one being read. */
  toggle: (id: string, text: string, voice: Voice) => void;
};

/** The reader of a room, or null where nothing can be read aloud: switched off, or no voice on the device. */
export function useReader(language: string, enabled: boolean): Reader | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const current = useRef<string | null>(null);

  useEffect(() => {
    const speech = synth();
    if (!speech || !enabled) {
      current.current = null;
      speech?.cancel();
      setVoice(null);
      setReading(null);
      return;
    }
    // Browsers fill the list of voices late, and say so with an event.
    const look = () => setVoice(findVoice(language));
    look();
    speech.addEventListener('voiceschanged', look);
    return () => speech.removeEventListener('voiceschanged', look);
  }, [language, enabled]);

  // Leaving the room, or the parents' switch, ends the reading.
  useEffect(
    () => () => {
      current.current = null;
      synth()?.cancel();
    },
    [],
  );

  const toggle = useCallback(
    (id: string, text: string, tone: Voice) => {
      const speech = synth();
      if (!speech || !voice) return;
      const stop = current.current === id;
      current.current = null;
      speech.cancel();
      if (stop) {
        setReading(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      const { pitch, rate } = readAloudTone(tone);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.pitch = pitch;
      utterance.rate = rate;
      const done = () => {
        if (current.current !== id) return;
        current.current = null;
        setReading(null);
      };
      utterance.onend = done;
      utterance.onerror = done;
      current.current = id;
      setReading(id);
      speech.speak(utterance);
    },
    [voice],
  );

  return voice ? { reading, toggle } : null;
}
