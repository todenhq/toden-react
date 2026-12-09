// ---------------------------------------------------------------------------
// Spoken liveness instructions
//
// A Toden voice clip plays when the workflow picked a voice and a clip for the
// exact text is loaded (voice-clips.ts). Everything else is spoken by the
// device's speech engine, preferring a natural-sounding female voice.
//
// The voice speaks the language the flow is shown in where it can: a Toden
// voice in that language, else the browser's, else the English line as before
// (kyc-core docs/VOICE_GUIDANCE.md, "Other languages", 2026-12-07).
//
// Chrome has multiple known bugs with speechSynthesis:
// 1. speak() requires user activation for the first call
// 2. cancel() followed by speak() silently fails
// 3. Synthesis gets stuck in "paused" state after cancel/tab switch
// This module works around all of them.
// ---------------------------------------------------------------------------

import type { LanguagePack } from '../i18n/locales';
import type { VoiceGuidanceOption } from '../types/config';
import {
  clipLanguage,
  clipState,
  isVoiceAudioUnlocked,
  loadVoiceClips,
  playVoiceClip,
  primaryLanguage,
  resetVoiceClips,
  stopVoiceClip,
  unlockVoiceAudio,
  waitForClip,
} from './voice-clips';

/** The browser voice picked per language, once the browser has listed its voices. */
const preferredVoices = new Map<string, SpeechSynthesisVoice | null>();
let primed = false;

// ---------------------------------------------------------------------------
// Runtime voice-guidance configuration
//
// Set once per session from the SDK config (see configureSpeech). When disabled,
// speak()/primeSpeech() become no-ops so the liveness flow runs silently. The
// `language` selects the spoken voice/lang and the clip language; `voice` is a
// Toden voice id. The text itself mirrors the on-screen instruction.
// ---------------------------------------------------------------------------

let speechEnabled = true;
let speechLanguage = 'en-US';
/** The workflow's own Toden voice: who speaks when the applicant's country and its neighbours have none. */
let speechVoice: string | undefined;
/** The admin chose the device's own voice (`voice: 'device'`): no Toden voice speaks. */
let speechDeviceVoice = false;
/** How a voice is matched to the applicant's country (the workflow's `localVoice`, default `any`). */
let speechLocalVoice: 'female' | 'male' | 'any' | 'off' = 'any';
/** A neighbouring country's voice where the applicant's own has none. */
let speechLocalNeighbours = true;
/** The country of the document being verified, once the flow knows it (setSpeechApplicant). */
let speechCountry: string | undefined;
/** One per person: the flow's user reference when it has one, else one per page load. */
let speechSeed = Math.random().toString(36).slice(2);
/** The server's voice assets URL, known once the flow's API client exists (VerificationConfigContext). */
let voiceAssetsUrl: string | undefined;
/** The language the flow is shown in, with its lines' English (setSpeechFlowLanguage). */
let speechFlow: SpokenLanguage | null = null;

/**
 * The flow's language, for a voice that may speak it: the language the screen
 * is shown in (a pack code, e.g. `fr`) and the English line for each of its
 * lines, for when nothing can say it in that language.
 */
export interface SpokenLanguage {
  language: string;
  toEnglish: (text: string) => string;
}

/**
 * The flow's language for the voice: the language the screen is shown in, and
 * the English line for each line shown (the pack is keyed by its English).
 * Null while the screen is in English (no pack: English, or a pack not loaded
 * yet, which shows English too). A line the pack does not hold (one with a
 * value filled in, or the workflow's own words) is its own English.
 */
export function spokenLanguageOf(flowLanguage: string, pack: LanguagePack | null): SpokenLanguage | null {
  if (!pack) return null;
  const english = new Map<string, string>();
  for (const [source, translated] of Object.entries(pack)) {
    if (!english.has(translated)) english.set(translated, source);
  }
  return { language: flowLanguage, toEnglish: (text) => english.get(text) ?? text };
}

/**
 * The flow's language where it is not the voice's own: what is said is the
 * screen's line in it, by a Toden voice that speaks it, else by the browser
 * in it, else the English line as before. Null where the screen is in English
 * or in the voice's own language.
 */
function flowLanguage(): SpokenLanguage | null {
  const flow = speechFlow;
  return flow && primaryLanguage(flow.language) !== primaryLanguage(speechLanguage) ? flow : null;
}

/**
 * Tell the voice which language the flow is shown in (spokenLanguageOf), as
 * it becomes known or changes: its clips are then asked for in that language,
 * with the voice-guidance language behind them.
 */
export function setSpeechFlowLanguage(flow: SpokenLanguage | null): void {
  speechFlow = flow;
  loadConfiguredClips();
}

/**
 * Whether Toden clips are wanted: always, from 4.4.0, unless the admin chose
 * the device's voice (product owner, 2026-11-21). A server with no clips, or a
 * phrase without one, still falls back to the device's voice.
 */
const wantsClips = (): boolean => !speechDeviceVoice;

/** The `voice` that means the device's own speech, chosen by the admin. */
export const DEVICE_VOICE_ID = 'device';

export interface ResolvedVoiceGuidance {
  enabled: boolean;
  language: string;
  /** The workflow's own Toden voice, or undefined for none. */
  voice: string | undefined;
  /** The admin chose the device's own voice: no Toden voice speaks. */
  deviceVoice: boolean;
  /** How a voice is matched to the applicant's country; `off` skips their country and its neighbours. */
  localVoice: 'female' | 'male' | 'any' | 'off';
  /** A neighbouring country's voice where their own has none. */
  localVoiceNeighbours: boolean;
}

/** Normalize the public `voiceGuidance` prop (boolean | object | undefined). */
export function resolveVoiceGuidance(option?: VoiceGuidanceOption): ResolvedVoiceGuidance {
  const object = option === undefined || typeof option === 'boolean' ? {} : option;
  const named = typeof object.voice === 'string' && object.voice.trim() ? object.voice.trim() : undefined;
  const deviceVoice = named === DEVICE_VOICE_ID;
  const local = object.localVoice;
  return {
    enabled: typeof option === 'boolean' ? option : object.enabled ?? true,
    language: object.language ?? 'en-US',
    voice: deviceVoice ? undefined : named,
    deviceVoice,
    localVoice: local === 'female' || local === 'male' || local === 'off' ? local : 'any',
    localVoiceNeighbours: object.localVoiceNeighbours !== false,
  };
}

/** Apply the resolved voice-guidance config for the rest of the session. */
export function configureSpeech(option?: VoiceGuidanceOption): void {
  const { enabled, language, voice, deviceVoice, localVoice, localVoiceNeighbours } = resolveVoiceGuidance(option);
  speechEnabled = enabled;
  // A different voice or language drops the clips loaded for the old one.
  const sameVoices =
    voice === speechVoice &&
    deviceVoice === speechDeviceVoice &&
    language === speechLanguage &&
    localVoice === speechLocalVoice &&
    localVoiceNeighbours === speechLocalNeighbours;
  if (!sameVoices) resetVoiceClips();
  speechVoice = voice;
  speechDeviceVoice = deviceVoice;
  speechLocalVoice = localVoice;
  speechLocalNeighbours = localVoiceNeighbours;
  speechLanguage = language;
  if (!enabled) stopSpeaking();
  if (enabled && wantsClips()) armGestureUnlock();
  // A voice set while the liveness step is already open loads now.
  loadConfiguredClips();
}

const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;
let gestureUnlockArmed = false;

/**
 * Unlock Web Audio on the applicant's next tap or key press anywhere on the
 * page, not only on the liveness step's own buttons. Safari keeps an
 * AudioContext silent until it is started inside a gesture, while the device
 * voice works after any earlier tap, so a flow that reaches the camera without
 * one of those buttons (camera already allowed, primer skipped) would play
 * every prompt with the device voice. Listens until audio is running.
 */
function armGestureUnlock(): void {
  if (gestureUnlockArmed || typeof document === 'undefined') return;
  gestureUnlockArmed = true;
  const onGesture = () => {
    if (!speechEnabled || !wantsClips()) return;
    unlockVoiceAudio();
    if (isVoiceAudioUnlocked()) disarm();
  };
  const disarm = () => {
    for (const type of UNLOCK_EVENTS) document.removeEventListener(type, onGesture, true);
    gestureUnlockArmed = false;
  };
  for (const type of UNLOCK_EVENTS) document.addEventListener(type, onGesture, true);
}

/**
 * Start loading the Toden voice clips, in the background. Called as soon as
 * the flow's API client exists (VerificationConfigContext), so the clips load
 * while the person is still on the earlier steps, and again by the liveness
 * step (harmless: a load for the same voice happens once). Does nothing with
 * the device's voice chosen, with guidance off, or without the server's voice
 * assets URL.
 */
export function prepareVoiceClips(assetsUrl: string | undefined): void {
  if (assetsUrl !== undefined) voiceAssetsUrl = assetsUrl;
  loadConfiguredClips();
}

function loadConfiguredClips(): void {
  if (!speechEnabled || !wantsClips() || voiceAssetsUrl === undefined) return;
  const flow = flowLanguage();
  void loadVoiceClips({
    assetsUrl: voiceAssetsUrl,
    voice: speechVoice,
    language: flow?.language ?? speechLanguage,
    ...(flow ? { fallbackLanguage: speechLanguage } : {}),
    local: {
      choice: speechLocalVoice,
      // With matching off the country changes nothing, so it is left out: a
      // country picked later then loads nothing again.
      country: speechLocalVoice === 'off' ? undefined : speechCountry,
      seed: speechSeed,
      neighbours: speechLocalNeighbours,
    },
  });
}

/**
 * The country whose accent the voice speaks: the holder's nationality where
 * the capture check named one other than the document's own country (a
 * residence card, 2026-12-08), else the country of the document being
 * verified: the one picked in the flow, or the one the app passed.
 */
export function applicantVoiceCountry(flow: {
  holderNationality?: string | null;
  selectedCountry?: string | null;
  configCountry?: string | null;
}): string | null {
  return flow.holderNationality ?? flow.selectedCountry ?? flow.configCountry ?? null;
}

/**
 * Who the prompts are spoken to: the country of the document being verified
 * (the one picked in the flow, or the one the app passed) and something that
 * names the person for the whole session. The voice is chosen from these
 * (pickVoice). Called by the flow as the country becomes known.
 */
export function setSpeechApplicant(applicant: { country?: string | null; seed?: string | null }): void {
  const country = applicant.country?.trim().toUpperCase() || undefined;
  const seed = applicant.seed?.trim() || speechSeed;
  if (country === speechCountry && seed === speechSeed) return;
  speechCountry = country;
  speechSeed = seed;
  loadConfiguredClips();
}

/** Whether spoken guidance is currently enabled. */
export function isSpeechEnabled(): boolean {
  return speechEnabled;
}

function synth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  return window.speechSynthesis;
}

/** Names of the better-sounding device voices (Edge "Natural"/"Online", Chrome "Google", Apple "Premium"/"Enhanced"). */
const NATURAL_VOICE_KEYWORDS = ['natural', 'online', 'google', 'premium', 'enhanced'];

/** Whether the browser has any voice for `language` (its primary subtag). */
export function deviceSpeaks(voices: readonly Pick<SpeechSynthesisVoice, 'lang'>[], language: string): boolean {
  const wanted = primaryLanguage(language);
  return voices.some((v) => primaryLanguage(v.lang) === wanted);
}

/**
 * Whether the browser can say a line in `language`. Asked at each phrase, not
 * once: some browsers list no voices until `voiceschanged` has fired.
 */
function browserSpeaks(language: string): boolean {
  const s = synth();
  return !!s && deviceSpeaks(s.getVoices(), language);
}

function resolveVoice(language: string): SpeechSynthesisVoice | null {
  const s = synth();
  if (!s) return null;

  const voices = s.getVoices();
  // No voices listed yet: nothing to keep, ask again at the next phrase.
  if (voices.length === 0) return null;
  const known = preferredVoices.get(language);
  if (known !== undefined) return known;
  const picked = pickBrowserVoice(voices, language);
  preferredVoices.set(language, picked);
  return picked;
}

/** PURE. The best-sounding voice for `language`, preferring a female one. */
function pickBrowserVoice(voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | null {
  const femaleKeywords = ['female', 'woman', 'samantha', 'karen', 'moira', 'fiona', 'victoria', 'zira', 'hazel'];
  // Prefer voices for the language (e.g. 'en', 'fr'); fall back to all.
  const langPrefix = primaryLanguage(language);
  const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  // Within the language, the networked and premium voices sound far less
  // robotic than the default local ones, so they go first.
  const naturalVoices = langVoices.filter((v) => {
    const name = v.name.toLowerCase();
    return NATURAL_VOICE_KEYWORDS.some((kw) => name.includes(kw));
  });
  const candidates =
    naturalVoices.length > 0 ? naturalVoices : langVoices.length > 0 ? langVoices : voices;

  const female = candidates.find((v) => {
    const name = v.name.toLowerCase();
    return femaleKeywords.some((kw) => name.includes(kw));
  });
  if (female) return female;

  const googleFemale = candidates.find((v) =>
    v.name.toLowerCase().includes('google') && v.name.toLowerCase().includes('female'),
  );
  if (googleFemale) return googleFemale;

  return candidates[0] ?? voices[0] ?? null;
}

// Eagerly load voices
if (synth()) {
  synth()!.getVoices();
  if (synth()!.onvoiceschanged !== undefined) {
    synth()!.onvoiceschanged = () => { preferredVoices.clear(); };
  }
}

// Chrome resume workaround — periodically resume to prevent stuck state
let resumeInterval: ReturnType<typeof setInterval> | null = null;

function startResumeWorkaround(): void {
  stopResumeWorkaround();
  resumeInterval = setInterval(() => {
    const s = synth();
    if (s && s.speaking && !s.paused) {
      // Intentionally empty — the interval itself keeps Chrome from pausing
    } else if (s && s.paused) {
      s.resume();
    }
  }, 5000);
}

function stopResumeWorkaround(): void {
  if (resumeInterval) {
    clearInterval(resumeInterval);
    resumeInterval = null;
  }
}

let pendingText: string | null = null;
let speakTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Prime speech synthesis — must be called from a user gesture (click/tap).
 * After priming, all subsequent speak() calls work even from async contexts.
 */
export function primeSpeech(): void {
  if (!speechEnabled) return;
  if (wantsClips()) unlockVoiceAudio();
  const s = synth();
  if (!s || primed) return;

  const utterance = new SpeechSynthesisUtterance('');
  utterance.volume = 0;
  utterance.rate = 10;
  s.speak(utterance);
  primed = true;
}

// Turn-taking. A phrase is never cut off mid-word: one that arrives while
// another is being said waits for it to finish, then a short pause, and only the
// NEWEST waiting phrase is said (guidance that changed twice meanwhile skips the
// stale one in between). Cutting the last phrase off for every new one made
// the prompts run into each other ("Hold sti- Turn your head"), which a person
// following them can mistake for one garbled instruction.
//
// The pause is a breath, as between two things a person says to you: at a
// quarter of a second the prompts came back to back ("Hold still" "Turn your
// head" "Good.") and read as rushed, barked commands, though each clip alone
// is calm (user, 2026-11-17).
export const PAUSE_BETWEEN_PHRASES_MS = 700;
/**
 * How long a phrase waits for its Toden clip while the clips are still
 * loading, before the device voice says it. Without it, a slow connection had
 * the first prompt in the device voice and the rest in the Toden voice (user,
 * 2026-11-20). Only a phrase that has a clip on its way waits, and only while
 * audio can play it.
 */
export const CLIP_GRACE_MS = 2_000;
let clipGraceMs = CLIP_GRACE_MS;

/** Tests only: a shorter grace, so a slow clip can be waited out quickly. */
export function setClipGraceMs(ms: number): void {
  clipGraceMs = ms;
}
/** The phrase being said, clip or device voice, until its pause is over. */
let speakingText: string | null = null;
/** The latest phrase waiting for its turn. */
let waitingText: string | null = null;
/** Counts phrases, so a late end event from an earlier one is ignored. */
let turn = 0;
/** The pause after a phrase, or the watchdog that ends a phrase whose end never came. */
let turnTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Speak `text` once the phrase being said has finished: its Toden voice clip
 * when one is loaded, otherwise the device voice.
 */
export function speak(text: string): void {
  if (!speechEnabled) return;
  if (speakingText !== null) {
    waitingText = text === speakingText ? null : text;
    return;
  }
  startPhrase(text);
}

function startPhrase(text: string): void {
  speakingText = text;
  const thisTurn = ++turn;
  const words = wantsClips() ? clipWords(text) : null;
  if (words !== null && isVoiceAudioUnlocked() && clipState(words) === 'loading') {
    // Its clip is on its way: give it a moment rather than say it twice over
    // in two voices. A phrase stopped or replaced meanwhile is dropped.
    void waitForClip(words, clipGraceMs).then(() => {
      if (thisTurn === turn && speakingText === text && speechEnabled) sayPhrase(text, thisTurn);
    });
    return;
  }
  sayPhrase(text, thisTurn);
}

/**
 * The words a clip would say for the screen's `text`: the line itself, or its
 * English where the clips are English (no Toden voice speaks the flow's
 * language). Null where no clip should: the clips are English but the browser
 * can say the line in the flow's language, which a person reading it follows
 * better. While the manifest is coming, the line itself.
 */
function clipWords(text: string): string | null {
  const flow = flowLanguage();
  if (!flow) return text;
  const language = clipLanguage();
  if (language === undefined || language === flow.language) return text;
  return browserSpeaks(flow.language) ? null : flow.toEnglish(text);
}

/** Says the phrase now: its loaded Toden clip, else the device voice. */
function sayPhrase(text: string, thisTurn: number): void {
  const finished = () => finishPhrase(thisTurn);
  // An end event that never comes (a Chrome speech bug, a clip the browser
  // dropped) must not silence every prompt after it.
  setTurnTimer(finished, longestPhraseMs(text));
  const words = wantsClips() ? clipWords(text) : null;
  if (words !== null && playVoiceClip(words, finished)) {
    pendingText = null;
    cancelDeviceSpeech();
    return;
  }
  stopVoiceClip();
  speakWithDeviceVoice(text, finished);
}

/** The phrase has been said: pause, then say the one waiting, if any. */
function finishPhrase(ofTurn: number): void {
  if (ofTurn !== turn || speakingText === null) return;
  setTurnTimer(() => {
    speakingText = null;
    const next = waitingText;
    waitingText = null;
    if (next !== null && speechEnabled) startPhrase(next);
  }, PAUSE_BETWEEN_PHRASES_MS);
}

/** PURE. Far longer than any prompt takes to say, at the device voice's slowest. */
function longestPhraseMs(text: string): number {
  return 2_000 + text.length * 120;
}

function setTurnTimer(run: () => void, ms: number): void {
  if (turnTimer) clearTimeout(turnTimer);
  turnTimer = setTimeout(() => {
    turnTimer = null;
    run();
  }, ms);
}

/**
 * The browser says the line: in the flow's language where it has a voice for
 * it, else the English line in the voice-guidance language.
 */
function speakWithDeviceVoice(line: string, finished: () => void): void {
  const s = synth();
  if (!s) {
    finished();
    return;
  }
  const flow = flowLanguage();
  const inFlow = !flow || browserSpeaks(flow.language);
  const text = inFlow ? line : flow.toEnglish(line);
  const language = flow && inFlow ? flow.language : speechLanguage;
  pendingText = text;

  // Unstick Chrome
  if (s.paused) s.resume();
  s.cancel();

  // Delay after cancel to avoid Chrome silent-fail bug
  if (speakTimer) clearTimeout(speakTimer);
  speakTimer = setTimeout(() => {
    speakTimer = null;
    const s2 = synth();
    if (!s2 || pendingText !== text) return; // stopped meanwhile

    // Unstick again just in case
    if (s2.paused) s2.resume();

    const voice = resolveVoice(language);
    const utterance = deviceUtterance(text, voice, language);
    utterance.onend = () => {
      stopResumeWorkaround();
      finished();
    };
    utterance.onerror = (ev) => {
      stopResumeWorkaround();
      // Retry once on 'interrupted' or 'canceled' — Chrome sometimes fires
      // these spuriously after a cancel() even with the delay.
      const s3 = synth();
      if ((ev.error === 'interrupted' || ev.error === 'canceled') && s3 && pendingText === text) {
        const retry = deviceUtterance(text, voice, language);
        retry.onend = () => {
          stopResumeWorkaround();
          finished();
        };
        retry.onerror = () => {
          stopResumeWorkaround();
          finished();
        };
        s3.speak(retry);
        startResumeWorkaround();
        return;
      }
      finished();
    };

    s2.speak(utterance);
    startResumeWorkaround();
  }, 150);
}

function deviceUtterance(text: string, voice: SpeechSynthesisVoice | null, language: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  // The device voice is the fallback where no Toden clip plays. Left alone it
  // is brisk and loud; a touch slower and quieter sits nearer the clips.
  utterance.rate = 0.9;
  utterance.pitch = 1.0;
  utterance.volume = 0.8;
  utterance.lang = language;
  if (voice) utterance.voice = voice;
  return utterance;
}

/**
 * Stop any ongoing speech, and forget the phrase waiting for its turn.
 */
export function stopSpeaking(): void {
  if (speakTimer) { clearTimeout(speakTimer); speakTimer = null; }
  if (turnTimer) { clearTimeout(turnTimer); turnTimer = null; }
  pendingText = null;
  speakingText = null;
  waitingText = null;
  turn += 1;
  stopVoiceClip();
  cancelDeviceSpeech();
}

function cancelDeviceSpeech(): void {
  stopResumeWorkaround();
  const s = synth();
  if (!s) return;
  s.cancel();
}
