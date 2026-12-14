import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { ALL_KANJI } from "../lib/kanjiData.js";

export type QuizItemSource = {
  character: string;
  jlpt_level?: string;
  meanings?: string[];
  onyomi?: string[];
  kunyomi?: string[];
  example_words?: Array<{ word: string; reading: string; meaning: string }>;
};

type QuizMode = "exam" | "practice";
type ContentMode = "kanji" | "vocabulary" | "mixed";
type PromptMode = "reading" | "orthography" | "meaning" | "mixed";
type QuizCount = "10" | "20" | "all";
type QuestionKind = "reading" | "orthography" | "meaning";

type QuizSettings = {
  quizMode: QuizMode;
  contentMode: ContentMode;
  promptMode: PromptMode;
  questionCount: QuizCount;
  timed: boolean;
};

type QuizQuestion = {
  id: string;
  sectionLabel: string;
  prompt: string;
  question: string;
  hint?: string;
  options: string[];
  answer: string;
  explanation: string;
  type: "kanji" | "vocabulary";
  kind: QuestionKind;
};

type QuizProps = {
  title: string;
  subtitle: string;
  items: QuizItemSource[];
  onBack?: () => void;
};

const PASS_THRESHOLD_PERCENT = 60;
const SECONDS_PER_QUESTION = 45;

// Global pools extracted once from ALL_KANJI to guarantee rich distractors
const GLOBAL_MEANINGS_POOL = Array.from(
  new Set(ALL_KANJI.flatMap((k) => k.meanings ?? []).filter(Boolean))
);
const GLOBAL_READINGS_POOL = Array.from(
  new Set(ALL_KANJI.flatMap((k) => [...(k.onyomi ?? []), ...(k.kunyomi ?? [])]).filter(Boolean))
);
const GLOBAL_VOCAB_ENTRIES = ALL_KANJI.flatMap((k) => k.example_words ?? []).filter(
  (w) => Boolean(w.word && w.reading && w.meaning)
);
const GLOBAL_VOCAB_READING_POOL = Array.from(
  new Set(GLOBAL_VOCAB_ENTRIES.map((w) => w.reading.split("/")[0].trim()).filter(Boolean))
);
const GLOBAL_VOCAB_MEANING_POOL = Array.from(
  new Set(GLOBAL_VOCAB_ENTRIES.map((w) => w.meaning).filter(Boolean))
);

const hasKanjiChar = (s: string) => /[\u4E00-\u9FAF]/.test(s);
const isKatakana = (s: string) => /^[\u30A0-\u30FF\u30FC\s]+$/.test(s);
const isPlainKana = (s: string) => /^[\u3040-\u309F\u30A0-\u30FF\u30FC]+$/.test(s);

const shuffle = <T,>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const formatTime = (totalSeconds: number) => {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

// Dakuten / handakuten swap table for authentic JLPT reading traps
const KANA_VOICING_MAP: Record<string, string[]> = {
  か: ["が"], が: ["か"], き: ["ぎ"], ぎ: ["き"], く: ["ぐ"], ぐ: ["く"], け: ["げ"], げ: ["け"], こ: ["ご"], ご: ["こ"],
  さ: ["ざ"], ざ: ["さ"], し: ["じ"], じ: ["し"], す: ["ず"], ず: ["す"], せ: ["ぜ"], ぜ: ["せ"], そ: ["ぞ"], ぞ: ["そ"],
  た: ["だ"], だ: ["た"], ち: ["ぢ"], つ: ["づ"], て: ["で"], で: ["て"], と: ["ど"], ど: ["と"],
  は: ["ば", "ぱ"], ば: ["は", "ぱ"], ぱ: ["は", "ば"],
  ひ: ["び", "ぴ"], び: ["ひ", "ぴ"], ぴ: ["ひ", "び"],
  ふ: ["ぶ", "ぷ"], ぶ: ["ふ", "ぷ"], ぷ: ["ふ", "ぶ"],
  へ: ["べ", "ぺ"], べ: ["へ", "ぺ"], ぺ: ["へ", "べ"],
  ほ: ["ぼ", "ぽ"], ぼ: ["ほ", "ぽ"], ぽ: ["ほ", "ぼ"],
  カ: ["ガ"], ガ: ["カ"], キ: ["ギ"], ギ: ["キ"], ク: ["グ"], グ: ["ク"], ケ: ["ゲ"], ゲ: ["ケ"], コ: ["ゴ"], ゴ: ["コ"],
  サ: ["ザ"], ザ: ["サ"], シ: ["ジ"], ジ: ["シ"], ス: ["ズ"], ズ: ["ス"], セ: ["ゼ"], ゼ: ["セ"], ソ: ["ゾ"], ゾ: ["ソ"],
  タ: ["ダ"], ダ: ["タ"], テ: ["デ"], デ: ["テ"], ト: ["ド"], ド: ["ト"],
  ハ: ["バ", "パ"], バ: ["ハ", "パ"], パ: ["ハ", "バ"],
  ヒ: ["ビ", "ピ"], ビ: ["ヒ", "ピ"], ピ: ["ヒ", "ビ"],
  フ: ["ブ", "プ"], ブ: ["フ", "プ"], プ: ["フ", "ブ"],
  ヘ: ["ベ", "ペ"], ベ: ["ヘ", "ペ"], ペ: ["ヘ", "ベ"],
  ホ: ["ボ", "ポ"], ボ: ["ホ", "ポ"], ポ: ["ホ", "ボ"],
};

const O_ROW_HIRA = new Set(["お", "こ", "ご", "そ", "ぞ", "と", "ど", "の", "ほ", "ぼ", "ぽ", "も", "よ", "ょ", "ろ"]);
const U_ROW_HIRA = new Set(["う", "く", "ぐ", "す", "ず", "つ", "づ", "ぬ", "ふ", "ぶ", "ぷ", "む", "ゆ", "ゅ", "る"]);

const generatePhoneticTraps = (reading: string): string[] => {
  if (!isPlainKana(reading) || reading.length < 2) return [];
  const traps = new Set<string>();
  const chars = Array.from(reading);

  // 1. Dakuten / handakuten swap on individual characters
  for (let i = 0; i < chars.length; i++) {
    const alts = KANA_VOICING_MAP[chars[i]];
    if (alts) {
      for (const alt of alts) {
        const candidate = [...chars.slice(0, i), alt, ...chars.slice(i + 1)].join("");
        if (candidate !== reading) traps.add(candidate);
      }
    }
  }

  // 2. Long vowel shortening / lengthening (e.g. こうこう <-> ここう / こうこ)
  for (let i = 0; i < chars.length - 1; i++) {
    if (O_ROW_HIRA.has(chars[i]) && chars[i + 1] === "う") {
      traps.add([...chars.slice(0, i + 1), ...chars.slice(i + 2)].join(""));
    } else if (U_ROW_HIRA.has(chars[i]) && chars[i + 1] === "う") {
      traps.add([...chars.slice(0, i + 1), ...chars.slice(i + 2)].join(""));
    }
  }
  if (chars.length <= 4) {
    for (let i = 0; i < chars.length; i++) {
      if ((O_ROW_HIRA.has(chars[i]) || U_ROW_HIRA.has(chars[i])) && chars[i + 1] !== "う") {
        traps.add([...chars.slice(0, i + 1), "う", ...chars.slice(i + 1)].join(""));
      }
    }
  }

  // 3. Geminate sokuon (っ / ッ) insertion or removal
  if (reading.includes("っ")) {
    traps.add(reading.replace("っ", ""));
  } else if (reading.includes("ッ")) {
    traps.add(reading.replace("ッ", ""));
  }

  traps.delete(reading);
  return shuffle(Array.from(traps));
};

const KUNYOMI_ROOTS = [
  "あ", "い", "う", "え", "お",
  "か", "き", "く", "け", "こ",
  "さ", "し", "す", "せ", "そ",
  "た", "ち", "つ", "て", "と",
  "な", "に", "ぬ", "ね", "の",
  "は", "ひ", "ふ", "へ", "ほ",
  "ま", "み", "む", "め", "も",
  "や", "ゆ", "よ",
  "ら", "り", "る", "れ", "ろ",
  "わ", "が", "ぎ", "ぐ", "げ", "ご",
  "ざ", "じ", "ず", "ぜ", "ぞ",
  "だ", "で", "ど",
  "ば", "び", "ぶ", "べ", "ぼ",
  "やま", "かわ", "うみ", "もり", "はな", "みず", "つき", "ひ", "かぜ", "そら",
];

const ONYOMI_ROOTS = [
  "コウ", "ショウ", "トウ", "ソウ", "キョウ", "ジョウ", "ドウ", "ホウ", "ボウ",
  "カン", "サン", "セン", "テン", "ゲン", "レン", "シン", "ジン", "キン", "ギン",
  "サイ", "カイ", "タイ", "ダイ", "ライ", "バイ", "マイ",
  "シ", "ジ", "チ", "キ", "ギ", "ニ", "ヒ", "ビ", "リ",
  "カ", "ガ", "タ", "ダ", "ナ", "ハ", "バ", "マ", "ラ",
  "ク", "グ", "ツ", "ド", "ブ", "プ", "フ", "ル",
  "イチ", "ニチ", "ガク", "ロク", "ハチ", "ジュウ", "リツ", "ショク", "ブツ",
];

const ONYOMI_HIRAGANA_ROOTS = [
  "こう", "しょう", "とう", "そう", "きょう", "じょう", "どう", "ほう", "ぼう",
  "かん", "さん", "せん", "てん", "げん", "れん", "しん", "じん", "きん", "ぎん",
  "さい", "かい", "たい", "だい", "らい", "ばい", "まい",
  "し", "じ", "ち", "き", "ぎ", "に", "ひ", "び", "り",
  "か", "が", "た", "だ", "な", "は", "ば", "ま", "ら",
];

type ReadingAffixes = {
  isKat: boolean;
  tildePrefix: string;
  tildeSuffix: string;
  isPrefixHyphen: boolean;
  isSuffixHyphen: boolean;
  midHyphenSuffix: string;
  dotSuffix: string;
  leadingKana: string;
  trailingKana: string;
};

const extractReadingAffixes = (answer: string, questionWord = ""): ReadingAffixes => {
  const isKat = isKatakana(answer.replace(/[~～〜\-.\s/]/g, ""));

  let tildePrefix = "";
  if (answer.startsWith("~") || answer.startsWith("～") || answer.startsWith("〜")) {
    tildePrefix = answer[0];
  } else if (questionWord.startsWith("~") || questionWord.startsWith("～") || questionWord.startsWith("〜")) {
    tildePrefix = questionWord[0];
  }

  let tildeSuffix = "";
  if (answer.endsWith("~") || answer.endsWith("～") || answer.endsWith("〜")) {
    tildeSuffix = answer[answer.length - 1];
  } else if (questionWord.endsWith("~") || questionWord.endsWith("～") || questionWord.endsWith("〜")) {
    tildeSuffix = questionWord[questionWord.length - 1];
  }

  const isPrefixHyphen = answer.startsWith("-");
  const isSuffixHyphen = answer.endsWith("-");
  const hasMidHyphen = !isPrefixHyphen && !isSuffixHyphen && answer.includes("-");
  const hasDot = answer.includes(".");

  let midHyphenSuffix = "";
  if (hasMidHyphen) {
    midHyphenSuffix = answer.substring(answer.lastIndexOf("-"));
  }
  let dotSuffix = "";
  if (hasDot) {
    dotSuffix = answer.substring(answer.lastIndexOf("."));
  }

  let leadingKana = "";
  let trailingKana = "";

  if (questionWord && !hasMidHyphen && !hasDot && !isPrefixHyphen && !isSuffixHyphen) {
    const cleanWord = questionWord.replace(/^[~～〜]/, "").replace(/[~～〜]$/, "");
    const cleanAns = answer.replace(/^[~～〜]/, "").replace(/[~～〜]$/, "");

    const leadMatch = cleanWord.match(/^[\u3040-\u309F\u30A0-\u30FF]+/);
    if (leadMatch && cleanAns.startsWith(leadMatch[0])) {
      leadingKana = leadMatch[0];
    }

    const trailMatch = cleanWord.match(/[\u3040-\u309F\u30A0-\u30FF]+$/);
    if (trailMatch && cleanAns.endsWith(trailMatch[0])) {
      trailingKana = trailMatch[0];
    }
  }

  return {
    isKat,
    tildePrefix,
    tildeSuffix,
    isPrefixHyphen,
    isSuffixHyphen,
    midHyphenSuffix,
    dotSuffix,
    leadingKana,
    trailingKana,
  };
};

const buildSmartReadingChoices = (
  answer: string,
  localPool: string[],
  globalPool: string[],
  questionWord = ""
): string[] => {
  const aff = extractReadingAffixes(answer, questionWord);
  const choices = new Set<string>([answer]);

  const applyTemplate = (stem: string): string | null => {
    let cleanStem = stem.replace(/^[~～〜\-.\s/]+/, "").replace(/[~～〜\-.\s/]+$/, "");
    if (aff.leadingKana && cleanStem.startsWith(aff.leadingKana)) {
      cleanStem = cleanStem.slice(aff.leadingKana.length);
    }
    if (aff.trailingKana && cleanStem.endsWith(aff.trailingKana)) {
      cleanStem = cleanStem.slice(0, cleanStem.length - aff.trailingKana.length);
    }
    if (aff.midHyphenSuffix && cleanStem.endsWith(aff.midHyphenSuffix.replace(/^-/, ""))) {
      cleanStem = cleanStem.slice(0, cleanStem.length - aff.midHyphenSuffix.length + 1);
    }
    if (aff.dotSuffix && cleanStem.endsWith(aff.dotSuffix.replace(/^\./, ""))) {
      cleanStem = cleanStem.slice(0, cleanStem.length - aff.dotSuffix.length + 1);
    }
    if (!cleanStem) return null;

    if (aff.isPrefixHyphen) return `-${cleanStem}`;
    if (aff.isSuffixHyphen) return `${cleanStem}-`;
    if (aff.midHyphenSuffix) return `${cleanStem}${aff.midHyphenSuffix}`;
    if (aff.dotSuffix) return `${cleanStem}${aff.dotSuffix}`;

    let res = cleanStem;
    if (aff.leadingKana) res = `${aff.leadingKana}${res}`;
    if (aff.trailingKana) res = `${res}${aff.trailingKana}`;
    if (aff.tildePrefix) res = `${aff.tildePrefix}${res}`;
    if (aff.tildeSuffix) res = `${res}${aff.tildeSuffix}`;
    return res;
  };

  // Step 0: Include up to 2 JLPT phonetic traps (dakuten, long vowel, sokuon) when applicable
  const phoneticTraps = generatePhoneticTraps(answer);
  for (const trap of phoneticTraps) {
    if (
      (!aff.leadingKana || trap.startsWith(aff.leadingKana)) &&
      (!aff.trailingKana || trap.endsWith(aff.trailingKana))
    ) {
      choices.add(trap);
      if (choices.size >= 3) break;
    }
  }

  const pool = Array.from(new Set([...localPool, ...globalPool].filter(Boolean)));

  // Step 1: Natural exact matches from pool that share the same pattern & similar length
  const naturalMatches = pool.filter((cand) => {
    if (cand.toLowerCase() === answer.toLowerCase()) return false;
    const candAff = extractReadingAffixes(cand, "");
    if (aff.isKat !== candAff.isKat) return false;
    if (aff.tildePrefix && aff.tildePrefix !== candAff.tildePrefix) return false;
    if (aff.tildeSuffix && aff.tildeSuffix !== candAff.tildeSuffix) return false;
    if (aff.isPrefixHyphen !== candAff.isPrefixHyphen) return false;
    if (aff.isSuffixHyphen !== candAff.isSuffixHyphen) return false;
    if (aff.midHyphenSuffix && aff.midHyphenSuffix !== candAff.midHyphenSuffix) return false;
    if (aff.dotSuffix && aff.dotSuffix !== candAff.dotSuffix) return false;
    if (aff.leadingKana && !cand.startsWith(aff.leadingKana)) return false;
    if (aff.trailingKana && !cand.endsWith(aff.trailingKana)) return false;
    return true;
  });

  const lengthSortedMatches = [
    ...shuffle(naturalMatches.filter((m) => Math.abs(m.length - answer.length) <= 1)),
    ...shuffle(naturalMatches.filter((m) => Math.abs(m.length - answer.length) > 1)),
  ];

  for (const match of lengthSortedMatches) {
    choices.add(match);
    if (choices.size >= 4) break;
  }

  // Step 2: Pool items adapted with template
  if (choices.size < 4 && !aff.midHyphenSuffix && !aff.dotSuffix && !aff.isPrefixHyphen && !aff.isSuffixHyphen) {
    for (const cand of shuffle(pool)) {
      if (cand.toLowerCase() === answer.toLowerCase()) continue;
      const formatted = applyTemplate(cand);
      if (formatted && formatted.toLowerCase() !== answer.toLowerCase() && !choices.has(formatted)) {
        if (aff.isKat === isKatakana(formatted.replace(/[~～〜\-.\s/]/g, ""))) {
          choices.add(formatted);
          if (choices.size >= 4) break;
        }
      }
    }
  }

  // Step 3: Synthetic roots fallback
  if (choices.size < 4) {
    const roots = aff.isKat ? ONYOMI_ROOTS : aff.tildeSuffix ? ONYOMI_HIRAGANA_ROOTS : KUNYOMI_ROOTS;
    for (const root of shuffle(roots)) {
      const formatted = applyTemplate(root);
      if (formatted && formatted.toLowerCase() !== answer.toLowerCase() && !choices.has(formatted)) {
        choices.add(formatted);
        if (choices.size >= 4) break;
      }
    }
  }

  return shuffle(Array.from(choices));
};

type MeaningAffixes = {
  tildePrefix: string;
  tildeSuffix: string;
  dotsPrefix: string;
  dotsSuffix: string;
  counterPrefix: string;
  isVerb: boolean;
};

const extractMeaningAffixes = (answer: string): MeaningAffixes => {
  const trimmed = answer.trim();

  let tildePrefix = "";
  if (trimmed.startsWith("~ ") || trimmed.startsWith("～ ")) {
    tildePrefix = trimmed.slice(0, 2);
  } else if (trimmed.startsWith("~") || trimmed.startsWith("～") || trimmed.startsWith("〜")) {
    tildePrefix = trimmed[0];
  }

  let tildeSuffix = "";
  if (trimmed.endsWith(" ~") || trimmed.endsWith(" ～")) {
    tildeSuffix = trimmed.slice(-2);
  } else if (trimmed.endsWith("~") || trimmed.endsWith("～") || trimmed.endsWith("〜")) {
    tildeSuffix = trimmed[trimmed.length - 1];
  }

  const dotsPrefix = trimmed.startsWith("...") ? "..." : "";
  const dotsSuffix = trimmed.endsWith("...") ? "..." : "";

  let counterPrefix = "";
  if (trimmed.toLowerCase().startsWith("counter for ")) {
    counterPrefix = "counter for ";
  } else if (trimmed.toLowerCase().startsWith("counter of ")) {
    counterPrefix = "counter of ";
  }

  return {
    tildePrefix,
    tildeSuffix,
    dotsPrefix,
    dotsSuffix,
    counterPrefix,
    isVerb: trimmed.toLowerCase().startsWith("to "),
  };
};

const buildSmartMeaningChoices = (
  answer: string,
  localPool: string[],
  globalPool: string[]
): string[] => {
  const aff = extractMeaningAffixes(answer);
  const choices = new Set<string>([answer]);

  const applyTemplate = (cand: string): string | null => {
    let clean = cand
      .trim()
      .replace(/^[~～〜\s.]+/, "")
      .replace(/[~～〜\s.]+$/, "")
      .replace(/^counter (for|of)\s+/i, "");

    if (aff.isVerb && !clean.toLowerCase().startsWith("to ")) {
      clean = `to ${clean}`;
    } else if (!aff.isVerb && clean.toLowerCase().startsWith("to ")) {
      clean = clean.slice(3);
    }

    if (!clean) return null;

    let res = clean;
    if (aff.counterPrefix) res = `${aff.counterPrefix}${res}`;
    if (aff.dotsPrefix) res = `${aff.dotsPrefix}${res}`;
    if (aff.dotsSuffix) res = `${res}${aff.dotsSuffix}`;
    if (aff.tildePrefix) res = `${aff.tildePrefix}${res}`;
    if (aff.tildeSuffix) res = `${res}${aff.tildeSuffix}`;

    return res;
  };

  const pool = Array.from(new Set([...localPool, ...globalPool].filter(Boolean)));

  const naturalMatches = pool.filter((cand) => {
    if (cand.toLowerCase() === answer.toLowerCase()) return false;
    const candAff = extractMeaningAffixes(cand);
    if (aff.tildePrefix && !candAff.tildePrefix) return false;
    if (aff.tildeSuffix && !candAff.tildeSuffix) return false;
    if (aff.dotsPrefix && !candAff.dotsPrefix) return false;
    if (aff.dotsSuffix && !candAff.dotsSuffix) return false;
    if (aff.counterPrefix && !candAff.counterPrefix) return false;
    if (aff.isVerb !== candAff.isVerb) return false;
    return true;
  });

  for (const match of shuffle(naturalMatches)) {
    choices.add(match);
    if (choices.size >= 4) break;
  }

  if (choices.size < 4) {
    for (const cand of shuffle(pool)) {
      if (cand.toLowerCase() === answer.toLowerCase()) continue;
      const formatted = applyTemplate(cand);
      if (formatted && formatted.toLowerCase() !== answer.toLowerCase() && !choices.has(formatted)) {
        choices.add(formatted);
        if (choices.size >= 4) break;
      }
    }
  }

  return shuffle(Array.from(choices));
};

const buildKanjiOrthographyChoices = (
  targetKanji: string,
  targetReading: string,
  localItems: QuizItemSource[]
): string[] => {
  const choices = new Set<string>([targetKanji]);

  const isSafeDistractor = (k: QuizItemSource) => {
    if (k.character === targetKanji) return false;
    const allReadings = [...(k.onyomi ?? []), ...(k.kunyomi ?? [])];
    return !allReadings.includes(targetReading);
  };

  const localCandidates = shuffle(localItems.filter(isSafeDistractor).map((k) => k.character));
  for (const ch of localCandidates) {
    choices.add(ch);
    if (choices.size >= 4) break;
  }

  if (choices.size < 4) {
    const globalCandidates = shuffle(ALL_KANJI.filter(isSafeDistractor).map((k) => k.character));
    for (const ch of globalCandidates) {
      choices.add(ch);
      if (choices.size >= 4) break;
    }
  }

  return shuffle(Array.from(choices));
};

const buildVocabOrthographyChoices = (
  targetWord: string,
  targetReading: string,
  localVocab: Array<{ word: string; reading: string; meaning: string }>
): string[] => {
  const choices = new Set<string>([targetWord]);
  const targetChars = new Set(Array.from(targetWord).filter(hasKanjiChar));
  const trailingKana = targetWord.match(/[\u3040-\u309F]+$/)?.[0] ?? "";

  const isSafe = (w: { word: string; reading: string }) =>
    w.word !== targetWord &&
    hasKanjiChar(w.word) &&
    w.reading.split("/")[0].trim() !== targetReading;

  const allCandidates = Array.from(
    new Map(
      [...localVocab, ...GLOBAL_VOCAB_ENTRIES]
        .filter(isSafe)
        .map((w) => [w.word, w])
    ).values()
  );

  // 1. Best JLPT traps: share a kanji character and same length or same okurigana
  const strongTraps = shuffle(
    allCandidates.filter((w) => {
      const sharesKanji = Array.from(w.word).some((c) => targetChars.has(c));
      const sameLength = w.word.length === targetWord.length;
      const sameEnding = !trailingKana || w.word.endsWith(trailingKana);
      return sharesKanji && (sameLength || sameEnding);
    })
  );

  for (const cand of strongTraps) {
    choices.add(cand.word);
    if (choices.size >= 4) break;
  }

  // 2. Same word length + same trailing okurigana
  if (choices.size < 4) {
    const mediumTraps = shuffle(
      allCandidates.filter(
        (w) =>
          w.word.length === targetWord.length &&
          (!trailingKana || w.word.endsWith(trailingKana))
      )
    );
    for (const cand of mediumTraps) {
      choices.add(cand.word);
      if (choices.size >= 4) break;
    }
  }

  // 3. Any remaining kanji word
  if (choices.size < 4) {
    for (const cand of shuffle(allCandidates)) {
      choices.add(cand.word);
      if (choices.size >= 4) break;
    }
  }

  return shuffle(Array.from(choices));
};

const buildQuestions = (items: QuizItemSource[], settings: QuizSettings, quizVersion = 0): QuizQuestion[] => {
  const shuffledItems = shuffle(items);

  const localMeaningsPool = items.flatMap((entry) => entry.meanings ?? []);
  const localReadingsPool = items.flatMap((entry) => [...(entry.onyomi ?? []), ...(entry.kunyomi ?? [])]);
  const localVocabEntries = items.flatMap((entry) => entry.example_words ?? []);
  const localVocabReadingPool = localVocabEntries.map((w) => w.reading.split("/")[0].trim());
  const localVocabMeaningPool = localVocabEntries.map((w) => w.meaning);

  const wantKanji = settings.contentMode === "kanji" || settings.contentMode === "mixed";
  const wantVocab = settings.contentMode === "vocabulary" || settings.contentMode === "mixed";
  const wantReading = settings.promptMode === "reading" || settings.promptMode === "mixed";
  const wantOrthography = settings.promptMode === "orthography" || settings.promptMode === "mixed";
  const wantMeaning = settings.promptMode === "meaning" || settings.promptMode === "mixed";

  const readingQuestions: QuizQuestion[] = [];
  const orthographyQuestions: QuizQuestion[] = [];
  const meaningQuestions: QuizQuestion[] = [];

  for (let index = 0; index < shuffledItems.length; index += 1) {
    const item = shuffledItems[(index + (quizVersion % Math.max(1, shuffledItems.length))) % shuffledItems.length];

    // --- Kanji-level questions ---
    if (wantKanji) {
      if (wantMeaning && item.meanings?.length) {
        const answer = item.meanings[0];
        meaningQuestions.push({
          id: `${item.character}-${index}-kanji-meaning`,
          sectionLabel: "意味 · Meaning",
          prompt: "Choose the correct meaning for this kanji",
          question: item.character,
          options: buildSmartMeaningChoices(answer, localMeaningsPool, GLOBAL_MEANINGS_POOL),
          answer,
          explanation: `${item.character} means "${answer}".`,
          type: "kanji",
          kind: "meaning",
        });
      }

      if (wantReading) {
        const allReadings = [...(item.onyomi ?? []), ...(item.kunyomi ?? [])];
        if (allReadings.length > 0) {
          for (let ri = 0; ri < allReadings.length; ri++) {
            const reading = allReadings[ri];
            const isOn = ri < (item.onyomi?.length ?? 0);
            readingQuestions.push({
              id: `${item.character}-${index}-kanji-reading-${ri}`,
              sectionLabel: "漢字読み · Reading",
              prompt: isOn ? "Choose the on'yomi reading" : "Choose the kun'yomi reading",
              question: item.character,
              hint: item.meanings?.length ? `Meaning: ${item.meanings.slice(0, 2).join(", ")}` : undefined,
              options: buildSmartReadingChoices(reading, localReadingsPool, GLOBAL_READINGS_POOL),
              answer: reading,
              explanation: `${item.character} is read as ${reading} (${isOn ? "on'yomi" : "kun'yomi"}).`,
              type: "kanji",
              kind: "reading",
            });
          }
        }
      }

      if (wantOrthography) {
        const primaryReading = item.kunyomi?.[0] ?? item.onyomi?.[0];
        if (primaryReading) {
          orthographyQuestions.push({
            id: `${item.character}-${index}-kanji-orthography`,
            sectionLabel: "表記 · Orthography",
            prompt: "Choose the kanji that matches this reading",
            question: primaryReading,
            hint: item.meanings?.length ? `Meaning: ${item.meanings.slice(0, 2).join(", ")}` : undefined,
            options: buildKanjiOrthographyChoices(item.character, primaryReading, items),
            answer: item.character,
            explanation: `${primaryReading} (${item.meanings?.[0] ?? ""}) is written as ${item.character}.`,
            type: "kanji",
            kind: "orthography",
          });
        }
      }
    }

    // --- Vocabulary questions ---
    if (wantVocab) {
      const words = item.example_words ?? [];
      for (let wi = 0; wi < words.length; wi++) {
        const vocab = words[wi];
        const cleanReading = vocab.reading.split("/")[0].trim();

        if (wantMeaning && vocab.meaning) {
          meaningQuestions.push({
            id: `${item.character}-${index}-vocab-meaning-${wi}`,
            sectionLabel: "意味 · Meaning",
            prompt: "Choose the correct meaning for this word",
            question: vocab.word,
            hint: `Reading: ${vocab.reading}`,
            options: buildSmartMeaningChoices(vocab.meaning, localVocabMeaningPool, GLOBAL_VOCAB_MEANING_POOL),
            answer: vocab.meaning,
            explanation: `${vocab.word} (${vocab.reading}) means "${vocab.meaning}".`,
            type: "vocabulary",
            kind: "meaning",
          });
        }

        if (wantReading && cleanReading && hasKanjiChar(vocab.word)) {
          readingQuestions.push({
            id: `${item.character}-${index}-vocab-reading-${wi}`,
            sectionLabel: "漢字読み · Reading",
            prompt: "Choose the correct reading for this word",
            question: vocab.word,
            options: buildSmartReadingChoices(cleanReading, localVocabReadingPool, GLOBAL_VOCAB_READING_POOL, vocab.word),
            answer: cleanReading,
            explanation: `${vocab.word} (${vocab.meaning}) is read as ${vocab.reading}.`,
            type: "vocabulary",
            kind: "reading",
          });
        }

        if (wantOrthography && cleanReading && hasKanjiChar(vocab.word) && vocab.word !== cleanReading) {
          orthographyQuestions.push({
            id: `${item.character}-${index}-vocab-orthography-${wi}`,
            sectionLabel: "表記 · Orthography",
            prompt: "Choose the correct kanji spelling",
            question: cleanReading,
            hint: `Meaning: ${vocab.meaning}`,
            options: buildVocabOrthographyChoices(vocab.word, cleanReading, localVocabEntries),
            answer: vocab.word,
            explanation: `${cleanReading} ("${vocab.meaning}") is written as ${vocab.word}.`,
            type: "vocabulary",
            kind: "orthography",
          });
        }
      }
    }
  }

  const buckets = [
    shuffle(readingQuestions),
    shuffle(orthographyQuestions),
    shuffle(meaningQuestions),
  ].filter((b) => b.length > 0);

  if (buckets.length === 0) return [];

  if (settings.questionCount === "all") {
    return buckets.flat();
  }

  const targetCount = Number(settings.questionCount);
  const picked: QuizQuestion[][] = buckets.map(() => []);
  const cursors = buckets.map(() => 0);
  let totalPicked = 0;

  // Round-robin across active JLPT sections so every exam has balanced 問題1 / 問題2 / 問題3
  while (totalPicked < targetCount) {
    let addedInRound = false;
    for (let bi = 0; bi < buckets.length && totalPicked < targetCount; bi++) {
      if (cursors[bi] < buckets[bi].length) {
        picked[bi].push(buckets[bi][cursors[bi]]);
        cursors[bi] += 1;
        totalPicked += 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  return picked.flat();
};

const SECTION_META: Array<{ kind: QuestionKind; code: string; label: string }> = [
  { kind: "reading", code: "問題 1", label: "漢字読み (Reading)" },
  { kind: "orthography", code: "問題 2", label: "表記 (Orthography)" },
  { kind: "meaning", code: "問題 3", label: "意味 (Meaning)" },
];

const Quiz = ({ title, subtitle, items, onBack }: QuizProps) => {
  const [settings, setSettings] = useState<QuizSettings>({
    quizMode: "exam",
    contentMode: "mixed",
    promptMode: "mixed",
    questionCount: "10",
    timed: true,
  });
  const [isStarted, setIsStarted] = useState(false);
  const [quizVersion, setQuizVersion] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  const [userAnswers, setUserAnswers] = useState<Record<number, string>>({});
  const [flaggedIndices, setFlaggedIndices] = useState<Record<number, boolean>>({});
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const deadlineRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const [filterMode, setFilterMode] = useState<"all" | "incorrect" | "correct">("all");
  const [isReviewExpanded, setIsReviewExpanded] = useState(false);
  const [expandedQuestionIds, setExpandedQuestionIds] = useState<Record<string, boolean>>({});

  const toggleQuestionExpanded = (id: string) => {
    setExpandedQuestionIds((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  };

  const questions = useMemo(() => buildQuestions(items, settings, quizVersion), [items, settings, quizVersion]);
  const currentQuestion = questions[selectedIndex];
  const isExamMode = settings.quizMode === "exam";

  // Countdown timer for timed JLPT Exam mode
  useEffect(() => {
    if (!isStarted || isFinished || !isExamMode || !settings.timed) return;

    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        setElapsedSeconds(Math.round((Date.now() - startTimeRef.current) / 1000));
        setShowSubmitConfirm(false);
        setIsFinished(true);
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [isStarted, isFinished, isExamMode, settings.timed]);

  const answeredCount = useMemo(
    () => questions.reduce((acc, _, idx) => (userAnswers[idx] !== undefined ? acc + 1 : acc), 0),
    [questions, userAnswers]
  );

  const score = useMemo(
    () => questions.reduce((acc, q, idx) => (userAnswers[idx] === q.answer ? acc + 1 : acc), 0),
    [questions, userAnswers]
  );

  const progress = useMemo(() => {
    if (!questions.length) return 0;
    if (isExamMode) {
      return (answeredCount / questions.length) * 100;
    }
    return ((selectedIndex + (userAnswers[selectedIndex] ? 1 : 0)) / questions.length) * 100;
  }, [questions.length, isExamMode, answeredCount, selectedIndex, userAnswers]);

  const filteredQuestions = useMemo(() => {
    return questions
      .map((q, index) => ({ q, originalIndex: index }))
      .filter(({ q, originalIndex }) => {
        const userAnswer = userAnswers[originalIndex];
        const isCorrect = userAnswer === q.answer;
        if (filterMode === "correct") return isCorrect;
        if (filterMode === "incorrect") return !isCorrect;
        return true;
      });
  }, [questions, userAnswers, filterMode]);

  const sectionBreakdown = useMemo(() => {
    return SECTION_META.map((meta) => {
      const sectionItems = questions
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => q.kind === meta.kind);
      const correct = sectionItems.filter(({ q, idx }) => userAnswers[idx] === q.answer).length;
      return {
        ...meta,
        total: sectionItems.length,
        correct,
        percent: sectionItems.length ? Math.round((correct / sectionItems.length) * 100) : 0,
      };
    }).filter((s) => s.total > 0);
  }, [questions, userAnswers]);

  const handleAnswer = (option: string) => {
    if (!currentQuestion) return;
    // Practice mode locks after answering; Exam mode allows changing answers until submission
    if (!isExamMode && userAnswers[selectedIndex] !== undefined) return;
    setUserAnswers((previousAnswers) => ({ ...previousAnswers, [selectedIndex]: option }));
    setShowSubmitConfirm(false);
  };

  const toggleFlag = (index: number) => {
    setFlaggedIndices((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const startSession = (nextVersion: number) => {
    const generated = buildQuestions(items, settings, nextVersion);
    const totalSeconds = Math.max(60, generated.length * SECONDS_PER_QUESTION);
    const now = Date.now();
    startTimeRef.current = now;
    deadlineRef.current = now + totalSeconds * 1000;
    setSecondsLeft(totalSeconds);
    setElapsedSeconds(0);
    setQuizVersion(nextVersion);
    setIsStarted(true);
    setIsFinished(false);
    setSelectedIndex(0);
    setUserAnswers({});
    setFlaggedIndices({});
    setShowSubmitConfirm(false);
    setFilterMode("all");
    setIsReviewExpanded(false);
    setExpandedQuestionIds({});
  };

  const handleStartQuiz = () => {
    startSession(quizVersion + 1);
  };

  const handleTryAgain = () => {
    startSession(quizVersion + 1);
  };

  const finishExam = () => {
    setElapsedSeconds(Math.round((Date.now() - startTimeRef.current) / 1000));
    setShowSubmitConfirm(false);
    setIsFinished(true);
  };

  const handleRequestSubmit = () => {
    if (isExamMode && answeredCount < questions.length && !showSubmitConfirm) {
      setShowSubmitConfirm(true);
      return;
    }
    finishExam();
  };

  const goToNext = () => {
    if (!currentQuestion) return;
    if (!isExamMode && userAnswers[selectedIndex] === undefined) return;

    if (selectedIndex === questions.length - 1) {
      handleRequestSubmit();
      return;
    }

    setSelectedIndex((previousIndex) => previousIndex + 1);
    setShowSubmitConfirm(false);
  };

  const goToPrevious = () => {
    if (selectedIndex <= 0) return;
    setSelectedIndex((previousIndex) => previousIndex - 1);
    setShowSubmitConfirm(false);
  };

  // Keyboard shortcuts: 1-4 to pick choice, ArrowLeft/ArrowRight to move
  useEffect(() => {
    if (!isStarted || isFinished || !currentQuestion) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (["1", "2", "3", "4"].includes(event.key)) {
        const optionIndex = Number(event.key) - 1;
        const option = currentQuestion.options[optionIndex];
        if (option) {
          if (!isExamMode && userAnswers[selectedIndex] !== undefined) return;
          setUserAnswers((prev) => ({ ...prev, [selectedIndex]: option }));
          setShowSubmitConfirm(false);
        }
      } else if (event.key === "ArrowLeft" && isExamMode && selectedIndex > 0) {
        setSelectedIndex((prev) => prev - 1);
        setShowSubmitConfirm(false);
      } else if (event.key === "ArrowRight") {
        if (isExamMode && selectedIndex < questions.length - 1) {
          setSelectedIndex((prev) => prev + 1);
          setShowSubmitConfirm(false);
        } else if (!isExamMode && userAnswers[selectedIndex] !== undefined) {
          if (selectedIndex === questions.length - 1) {
            setElapsedSeconds(Math.round((Date.now() - startTimeRef.current) / 1000));
            setIsFinished(true);
          } else {
            setSelectedIndex((prev) => prev + 1);
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isStarted, isFinished, currentQuestion, isExamMode, selectedIndex, questions.length, userAnswers]);

  const handleBack = () => {
    onBack?.();
  };

  const correctCount = score;
  const missedCount = questions.length - score;
  const percentage = questions.length ? Math.round((score / questions.length) * 100) : 0;
  const isPassed = percentage >= PASS_THRESHOLD_PERCENT;

  if (!isStarted) {
    const estimatedMinutes = Math.max(
      1,
      Math.ceil((questions.length * SECONDS_PER_QUESTION) / 60)
    );

    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[18px] font-semibold uppercase tracking-[0.2em] text-[#464c91]">{title}</p>
            </div>
            <h3 className="mt-2 text-2xl font-semibold text-slate-900">{subtitle}</h3>
            <p className="mt-1.5 text-[16px] text-slate-600">
              Choose how you want to practice before you begin.
            </p>
          </div>
        </div>

        {/* Mode selection */}
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setSettings((prev) => ({ ...prev, quizMode: "exam" }))}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${settings.quizMode === "exam"
              ? "border-[#464c91] bg-[#464c91] ring-2 ring-[#464c91]/20 transition-all text-white "
              : "border-slate-200 bg-slate-50 hover:bg-slate-200 transition-all hover:-translate-y-1 text-black "
              }`}
          >
            <div className="flex items-center justify-center py-4">
              <span className=" text-center text-2xl font-bold ">Exam Mode</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSettings((prev) => ({ ...prev, quizMode: "practice" }))}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${settings.quizMode === "practice"
              ? "border-[#464c91] bg-[#464c91] ring-2 ring-[#464c91]/20 transition-all text-white "
              : "border-slate-200 bg-slate-50 hover:bg-slate-200 transition-all hover:-translate-y-1 text-black "
              }`}
          >
            <div className="flex items-center justify-center py-4">
              <span className="text-2xl text-center font-bold ">Practice Mode</span>
            </div>
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#464c91]">Content</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {([
                { value: "kanji", label: "Kanji only" },
                { value: "vocabulary", label: "Words only" },
                { value: "mixed", label: "Both" },
              ] as Array<{ value: ContentMode; label: string }>).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, contentMode: option.value }))}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer ${settings.contentMode === option.value
                    ? "bg-[#464c91] text-white"
                    : "bg-white text-black hover:bg-gray-200"
                    }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#464c91]">Focus</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {([
                { value: "reading", label: "Reading" },
                { value: "orthography", label: "Orthography" },
                { value: "meaning", label: "Meaning" },
                { value: "mixed", label: "All" },
              ] as Array<{ value: PromptMode; label: string }>).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, promptMode: option.value }))}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer ${settings.promptMode === option.value
                    ? "bg-[#464c91] text-white"
                    : "bg-white text-black hover:bg-gray-200"
                    }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#464c91]">Questions</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {([
                { value: "10", label: "10" },
                { value: "20", label: "20" },
                { value: "all", label: "All" },
              ] as Array<{ value: QuizCount; label: string }>).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, questionCount: option.value }))}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer ${settings.questionCount === option.value
                    ? "bg-[#464c91] text-white"
                    : "bg-white text-black hover:bg-gray-200"
                    }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#464c91]">Timer</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isExamMode}
                onClick={() => setSettings((prev) => ({ ...prev, timed: true }))}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer disabled:opacity-40 ${isExamMode && settings.timed
                  ? "bg-[#464c91] text-white"
                  : "bg-white text-black hover:bg-gray-200"
                  }`}
              >
                Timed (~{estimatedMinutes}m)
              </button>
              <button
                type="button"
                disabled={!isExamMode}
                onClick={() => setSettings((prev) => ({ ...prev, timed: false }))}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition cursor-pointer disabled:opacity-40 ${!isExamMode || !settings.timed
                  ? "bg-[#464c91] text-white"
                  : "bg-white text-black hover:bg-gray-200"
                  }`}
              >
                No limit
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-slate-500">
            {items.length} kanji · {questions.length} questions ready
            {isExamMode && settings.timed ? ` · ${estimatedMinutes} min exam limit` : ""}
          </p>
          <button
            type="button"
            onClick={handleStartQuiz}
            disabled={questions.length === 0}
            className="rounded-full bg-[#464c91] px-6 py-2.5 text-lg font-semibold text-white transition hover:bg-[#34396f] disabled:opacity-40 cursor-pointer"
          >
            Start
          </button>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#464c91]">Quiz</p>
        <h3 className="mt-2 text-xl font-semibold text-slate-900">No questions available yet.</h3>
      </div>
    );
  }

  if (isFinished) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#464c91]">
              {isExamMode ? "Exam Score Report" : "Quiz complete"}
            </p>
            <h3 className="mt-2 text-2xl font-semibold text-slate-900">Results</h3>
            <p className="mt-1 text-[15px] text-slate-600">
              {isExamMode
                ? `Passing threshold is ${PASS_THRESHOLD_PERCENT}%. Review your section breakdown and answers below.`
                : "You finished this practice session."}
            </p>
          </div>

          {isExamMode && (
            <div
              className={`inline-flex items-center gap-2.5 self-start rounded-2xl border px-4 py-2.5 ${isPassed
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-rose-300 bg-rose-50 text-rose-800"
                }`}
            >
              <Award className="h-5 w-5" />
              <div className="text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">合否判定</p>
                <p className="text-base font-bold">
                  {isPassed ? "合格 · PASSED" : "不合格 · NOT PASSED"}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Accuracy</p>
            <p className="mt-2 text-3xl font-semibold text-emerald-800">{percentage}%</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Correct</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">
              {correctCount} <span className="text-base font-normal text-slate-500">/ {questions.length}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-700">Missed</p>
            <p className="mt-2 text-3xl font-semibold text-rose-800">{missedCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Time Taken</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{formatTime(elapsedSeconds)}</p>
          </div>
        </div>



        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleTryAgain}
            className="inline-flex items-center gap-2 rounded-full bg-[#464c91] px-5 py-2.5 text-base font-semibold text-white transition hover:bg-[#34396f] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Retake
          </button>
          <button
            type="button"
            onClick={() => {
              setIsFinished(false);
              setIsStarted(false);
            }}
            className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-[#464c91] hover:text-[#464c91] cursor-pointer"
          >
            Change Settings
          </button>
          {onBack && (
            <button
              type="button"
              onClick={handleBack}
              className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-[#464c91] hover:text-[#464c91] cursor-pointer"
            >
              Back to Quiz Sets
            </button>
          )}
        </div>

        <div className="mt-10 border-t border-slate-200 pt-8">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setIsReviewExpanded((prev) => !prev)}
              className="w-full bg-slate-50 p-5 text-left transition hover:bg-slate-100/80 cursor-pointer"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-[#464c91]/10 text-[#464c91] shrink-0">
                    {isReviewExpanded ? (
                      <ChevronDown className="h-5 w-5" />
                    ) : (
                      <ChevronRight className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold px-2.5 py-0.5 rounded-full bg-[#464c91] text-white">
                        REVIEW
                      </span>
                      <span className="text-[14px] font-semibold text-[#464c91]">
                        Answer Sheet Review
                      </span>
                    </div>
                    <h3 className="mt-1 text-xl font-semibold text-slate-900">
                      Review Questions & Answers
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 text-left sm:text-right ml-11 sm:ml-0">
                  <span className="text-sm font-medium text-slate-600">
                    {questions.length} questions · {percentage}% accuracy
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-200 text-slate-700">
                    {isReviewExpanded ? "Hide" : "Show"}
                  </span>
                </div>
              </div>
            </button>

            {isReviewExpanded && (
              <div className="p-4 sm:p-5 bg-slate-50/50 space-y-4 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Filter Questions:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterMode("all")}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${filterMode === "all"
                        ? "bg-[#464c91] text-white shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                    >
                      All ({questions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterMode("incorrect")}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${filterMode === "incorrect"
                        ? "bg-rose-600 text-white shadow-sm"
                        : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                    >
                      Incorrect ({missedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterMode("correct")}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${filterMode === "correct"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                    >
                      Correct ({correctCount})
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredQuestions.map(({ q, originalIndex }) => {
                    const userAnswer = userAnswers[originalIndex];
                    const isUserCorrect = userAnswer === q.answer;
                    const isQuestionExpanded = Boolean(expandedQuestionIds[q.id]);

                    return (
                      <div
                        key={q.id}
                        className={`rounded-xl border bg-white transition-all shadow-xs ${isUserCorrect ? "border-emerald-200" : "border-rose-200"
                          }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleQuestionExpanded(q.id)}
                          className="w-full flex items-center justify-between p-4 text-left cursor-pointer select-none rounded-xl hover:bg-slate-50/80 transition"
                        >
                          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              #{originalIndex + 1}
                            </span>
                            {/* <span className="rounded-full bg-[#464c91]/10 px-2.5 py-0.5 text-xs font-semibold text-[#464c91]">
                              {q.sectionCode}
                            </span> */}
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                              {q.sectionLabel}
                            </span>
                            <span
                              className="font-bold text-slate-900 text-lg sm:text-xl ml-1"
                              style={{ fontFamily: "var(--font-display)" }}
                            >
                              {q.question}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-semibold ${isUserCorrect
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                                }`}
                            >
                              {isUserCorrect ? "✓ Correct" : userAnswer ? "✕ Incorrect" : "— Unanswered"}
                            </span>
                            <ChevronDown
                              className={`h-5 w-5 text-slate-400 transition-transform duration-200 ${isQuestionExpanded ? "rotate-180 text-[#464c91]" : ""
                                }`}
                            />
                          </div>
                        </button>

                        {isQuestionExpanded && (
                          <div className="border-t border-slate-100 p-4 sm:p-5 bg-slate-50/30">
                            <div>
                              <p className="text-xs font-medium uppercase tracking-wider text-[#464c91]">
                                {q.prompt}
                              </p>
                              <p
                                className="mt-1 text-3xl font-semibold text-slate-900"
                                style={{ fontFamily: "var(--font-display)" }}
                              >
                                {q.question}
                              </p>
                              {q.hint && (
                                <p className="mt-1 text-xs text-slate-500">{q.hint}</p>
                              )}
                            </div>

                            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                              {q.options.map((option, optIdx) => {
                                const isSelected = userAnswer === option;
                                const isCorrectOption = option === q.answer;

                                let optionBoxClass = "border-slate-200 bg-white text-slate-700";
                                if (isCorrectOption) {
                                  optionBoxClass = "border-emerald-400 bg-emerald-50 text-emerald-800 font-medium";
                                } else if (isSelected && !isCorrectOption) {
                                  optionBoxClass = "border-rose-400 bg-rose-50 text-rose-800 font-medium line-through";
                                }

                                return (
                                  <div
                                    key={option}
                                    className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${optionBoxClass}`}
                                  >
                                    <span className="flex items-center gap-2">
                                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                                        {optIdx + 1}
                                      </span>
                                      <span>{option}</span>
                                    </span>
                                    {isSelected && isCorrectOption && (
                                      <span className="rounded-md bg-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                                        Your Answer ✓
                                      </span>
                                    )}
                                    {isSelected && !isCorrectOption && (
                                      <span className="rounded-md bg-rose-200 px-2 py-0.5 text-xs font-semibold text-rose-800">
                                        Your Choice ✕
                                      </span>
                                    )}
                                    {!isSelected && isCorrectOption && (
                                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                                        Correct Answer
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-600">
                              <span className="font-semibold text-slate-800">Explanation: </span>
                              {q.explanation}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredQuestions.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                      No questions found for this filter mode.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const selectedAnswer = userAnswers[selectedIndex] ?? null;
  const isAnswered = Boolean(selectedAnswer);
  const isCorrect = selectedAnswer === currentQuestion.answer;
  const isLastQuestion = selectedIndex === questions.length - 1;
  const isFlagged = Boolean(flaggedIndices[selectedIndex]);
  const isLowTime = isExamMode && settings.timed && secondsLeft <= 60;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* Top Exam Header */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold uppercase tracking-[0.2em] text-[#464c91]">{title}</p>
          </div>
          <h3 className="mt-1 text-xl font-semibold text-slate-900">{subtitle}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isExamMode && settings.timed && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-bold tabular-nums ${isLowTime
                ? "border-rose-300 bg-rose-50 text-rose-700 animate-pulse"
                : "border-slate-200 bg-slate-50 text-slate-800"
                }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatTime(secondsLeft)}</span>
            </div>
          )}

          {isExamMode ? (
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700">
              Answered {answeredCount} / {questions.length}
            </span>
          ) : (
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700">
              Score {score} / {questions.length}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#464c91] transition-all" style={{ width: `${progress}%` }} />
      </div>

      {/* Question Meta Bar */}
      <div className="mb-5 flex items-center justify-between text-sm text-slate-600">
        <span className="font-semibold text-slate-800">
          問 {selectedIndex + 1} <span className="font-normal text-slate-500">of {questions.length}</span>
        </span>
        {isExamMode && (
          <button
            type="button"
            onClick={() => toggleFlag(selectedIndex)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${isFlagged
              ? "border-amber-300 bg-amber-50 text-amber-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {isFlagged ? "Flagged" : "Flag"}
          </button>
        )}
      </div>

      {/* JLPT Question Sheet Area */}
      <div className="mx-auto max-w-2xl">
        {/* Authentic JLPT Instruction Banner */}
        <div className="mb-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left">

          <p className="mt-0.5 text-[1rem] text-center text-[#464c91]">{currentQuestion.prompt}</p>
        </div>

        {/* Question Target Card */}
        <div className="rounded-2xl border border-slate-200 bg-gray-50 p-5 sm:p-6">
          <div className="rounded-2xl bg-white px-4 py-6 text-center shadow-sm border border-slate-100">
            <div className="inline-block  border-slate-800 pb-1 px-3">
              <h4
                className={`font-semibold text-slate-900 ${currentQuestion.question.length > 4 ? "text-3xl sm:text-4xl" : "text-5xl sm:text-6xl"
                  }`}
                style={{ fontFamily: "var(--font-display)" }}
              >
                {currentQuestion.question}
              </h4>
            </div>
            {currentQuestion.hint && (
              <p className="mt-3 text-sm font-medium text-slate-600">{currentQuestion.hint}</p>
            )}
          </div>

          {/* 4 Numbered JLPT Choices (1・2・3・4) */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {currentQuestion.options.map((option, optionIndex) => {
              const isChosen = selectedAnswer === option;
              const isRight = option === currentQuestion.answer;

              let optionClasses =
                "w-full rounded-2xl border border-gray-300 bg-white px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition flex items-center gap-3 cursor-pointer";
              let badgeClasses =
                "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 text-xs font-bold text-slate-700 bg-slate-50";

              if (isExamMode) {
                if (isChosen) {
                  optionClasses =
                    "w-full rounded-2xl border-2 border-[#464c91] bg-[#f4f5ff] px-4 py-3.5 text-left text-sm font-semibold text-[#464c91] transition flex items-center gap-3 cursor-pointer shadow-xs";
                  badgeClasses =
                    "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#464c91] text-xs font-bold text-white";
                } else {
                  optionClasses += " hover:border-[#464c91] hover:bg-slate-50";
                }
              } else if (isAnswered) {
                if (isRight) {
                  optionClasses =
                    "w-full rounded-2xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3.5 text-left text-sm font-semibold text-emerald-800 transition flex items-center gap-3";
                  badgeClasses =
                    "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white";
                } else if (isChosen) {
                  optionClasses =
                    "w-full rounded-2xl border-2 border-rose-500 bg-rose-50 px-4 py-3.5 text-left text-sm font-semibold text-rose-800 transition flex items-center gap-3";
                  badgeClasses =
                    "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white";
                } else {
                  optionClasses += " opacity-60";
                }
              } else {
                optionClasses += " hover:border-[#464c91] hover:bg-slate-50";
              }

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleAnswer(option)}
                  disabled={!isExamMode && isAnswered}
                  className={optionClasses}
                >
                  <span className={badgeClasses}>{optionIndex + 1}</span>
                  <span className="flex-1 break-words">{option}</span>
                  {!isExamMode && isAnswered && isRight && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                  {!isExamMode && isAnswered && isChosen && !isRight && (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Practice Mode Instant Feedback */}
          {!isExamMode && isAnswered && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-center">
              <p className={`font-semibold text-[15px] ${isCorrect ? "text-emerald-600" : "text-rose-600"}`}>
                {isCorrect ? "Correct!" : `Not quite — the correct answer is ${currentQuestion.answer}.`}
              </p>
              <p className="mt-1.5 text-[14px] text-slate-600">{currentQuestion.explanation}</p>
            </div>
          )}
        </div>
      </div>

      {/* Unanswered Warning on Submit (Exam Mode) */}
      {isExamMode && showSubmitConfirm && (
        <div className="mx-auto mt-4 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />
            <p className="text-sm">
              You have <span className="font-bold">{questions.length - answeredCount}</span> unanswered question
              {questions.length - answeredCount === 1 ? "" : "s"}. Submit exam anyway?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(false)}
              className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Keep Reviewing
            </button>
            <button
              type="button"
              onClick={finishExam}
              className="rounded-xl bg-[#464c91] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#34396f] cursor-pointer"
            >
              Submit Now
            </button>
          </div>
        </div>
      )}

      {/* Navigation Controls */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {isExamMode ? (
            <button
              type="button"
              onClick={goToPrevious}
              disabled={selectedIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-[#464c91] hover:text-[#464c91] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
          ) : (
            <p className="text-sm text-slate-500">
              {isAnswered
                ? isLastQuestion
                  ? "You reached the end of this quiz."
                  : "Tap Next to continue."
                : "Pick 1, 2, 3, or 4 (keys 1–4 supported)."}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isExamMode && !isLastQuestion && (
            <button
              type="button"
              onClick={handleRequestSubmit}
              className="rounded-full border border-[#464c91]/30 bg-white px-4 py-2 text-sm font-semibold text-[#464c91] transition hover:bg-[#f4f5ff] cursor-pointer"
            >
              Submit Exam
            </button>
          )}

          {isExamMode ? (
            <button
              type="button"
              onClick={goToNext}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#464c91] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#34396f] cursor-pointer"
            >
              {isLastQuestion ? "Submit Exam" : "Next"}
              {!isLastQuestion && <ChevronRight className="h-4 w-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={goToNext}
              disabled={!isAnswered}
              className="rounded-full bg-[#464c91] px-5 py-2 text-base font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-slate-300 hover:bg-[#34396f] cursor-pointer"
            >
              {isLastQuestion ? "Finish" : "Next"}
            </button>
          )}
        </div>
      </div>

      {/* JLPT Answer Sheet Navigator (Exam Mode) */}
      {isExamMode && (
        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Answer Sheet · 解答用紙 (Keys 1–4, ←/→)
            </p>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#464c91]" /> Answered
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Flagged
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-white" /> Unanswered
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === selectedIndex;
              const isDone = userAnswers[idx] !== undefined;
              const flagged = Boolean(flaggedIndices[idx]);

              let pillClass = "border-slate-200 bg-white text-slate-700 hover:border-[#464c91]";
              if (isDone) {
                pillClass = "border-[#464c91] bg-[#464c91] text-white";
              }
              if (flagged && !isDone) {
                pillClass = "border-amber-400 bg-amber-50 text-amber-800";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(idx);
                    setShowSubmitConfirm(false);
                  }}
                  className={`relative h-9 min-w-[2.25rem] px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${pillClass} ${isCurrent ? "ring-2 ring-[#464c91] ring-offset-2" : ""
                    }`}
                // title={`${q.sectionCode} · Question ${idx + 1}`}
                >
                  {idx + 1}
                  {flagged && (
                    <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-400 border border-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default Quiz;
