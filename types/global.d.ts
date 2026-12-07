// Browser APIs the app feature-detects that TypeScript's DOM lib does not declare (vendor-prefixed or
// non-standard). Everything is optional: always check before use.

/** Minimal Web Speech API recognizer (Chrome ships it as webkitSpeechRecognition). */
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

/** Chromium's install prompt event (not standardised). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}

interface Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  /** Safari < 14.1 */
  webkitAudioContext?: typeof AudioContext;
  /** Set once OneSignal.init() has run (guards double init across client navigations). */
  OneSignalInitialized?: boolean;
}

interface Navigator {
  /** iOS Safari: true when launched from the home screen. */
  standalone?: boolean;
}

declare module "pptxgenjs";
