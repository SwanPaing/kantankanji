import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import KanjiCard from "../components/KanjiCard";
import KanjiDetailModal from "../components/KanjiDetailModal";
import { ALL_KANJI, GRADES, JLPT_LEVELS } from "../lib/kanjiData";
import {
  clearSelectedQuizCharacters,
  getSelectedQuizCharacters,
  saveSelectedQuizCharacters,
  toggleSelectedQuizCharacter,
} from "../lib/customQuiz";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCross, faDice, faEye, faEyeSlash, faFilter, faMagnifyingGlass, faPlus, faX, faXmark } from "@fortawesome/free-solid-svg-icons";

type Kanji = typeof ALL_KANJI[number];

export default function Home() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedKanji, setSelectedKanji] = useState<Kanji | null>(null);
  const [selectedLevels, setSelectedLevels] = useState<string[]>([]);
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedForQuiz, setSelectedForQuiz] = useState<string[]>(() => getSelectedQuizCharacters());
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const filteredKanji = useMemo(() => {
    const rawQuery = searchTerm.trim();
    if (!rawQuery) {
      return ALL_KANJI.filter((item) => {
        const matchesLevel = selectedLevels.length === 0 || selectedLevels.includes(item.jlpt_level ?? "None");
        const matchesGrade = selectedGrades.length === 0 || selectedGrades.includes(item.grade ?? "None");
        return matchesLevel && matchesGrade;
      });
    }

    // Convert katakana to hiragana for consistent kana comparison
    const toHiragana = (str: string) =>
      str.replace(/[\u30A1-\u30F6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));

    const normalizedQuery = toHiragana(rawQuery.toLowerCase()).replace(/[\s\-_.,/()]/g, "");
    const queryLower = rawQuery.toLowerCase();

    // Prefix matching only kicks in at 3+ characters to avoid flooding results
    // with short queries like "h" → horse, "t" → thin, "p" → profit/prefecture
    const usePrefix = normalizedQuery.length >= 3;

    // Match a word exactly, or by prefix if query is long enough
    const matchesWord = (w: string) =>
      usePrefix ? w.startsWith(queryLower) : w === queryLower;

    // True if the query matches from the start of any word in `text`
    const matchesAnyWord = (text: string) => {
      if (!text) return false;
      return text.toLowerCase().split(/[\s\-_.,/()]+/).some(matchesWord);
    };

    return ALL_KANJI.filter((item) => {
      const matchesLevel = selectedLevels.length === 0 || selectedLevels.includes(item.jlpt_level ?? "None");
      const matchesGrade = selectedGrades.length === 0 || selectedGrades.includes(item.grade ?? "None");

      // Exact kanji character match always works regardless of length
      if (item.character === rawQuery) return matchesLevel && matchesGrade;

      // Meanings: word-start match (prefix only for 3+ chars)
      const meaningsMatch = (item.meanings ?? []).some((meaning) => matchesAnyWord(meaning));

      // Readings: prefix match on normalized kana (prefix only for 3+ chars)
      const readingsMatch = [...(item.onyomi ?? []), ...(item.kunyomi ?? [])].some((reading) => {
        const normalizedReading = toHiragana(reading.toLowerCase()).replace(/[\s\-_.,/()]/g, "");
        return usePrefix
          ? normalizedReading.startsWith(normalizedQuery)
          : normalizedReading === normalizedQuery;
      });

      // Example words: match by kanji character or kana reading prefix only.
      // NOT searching by example meaning to avoid false positives.
      const exampleMatch = (item.example_words ?? []).some((ex: { word: string; reading: string; meaning: string }) => {
        if (ex.word.includes(rawQuery)) return true;
        if (!usePrefix) return false;
        const normalizedExReading = toHiragana(ex.reading.toLowerCase()).replace(/[\s\-_.,/()]/g, "");
        return normalizedExReading.startsWith(normalizedQuery);
      });

      return matchesLevel && matchesGrade && (meaningsMatch || readingsMatch || exampleMatch);
    });
  }, [searchTerm, selectedGrades, selectedLevels]);

  const toggleSelection = (value: string, currentValues: string[], updateValues: (nextValues: string[]) => void) => {
    if (currentValues.includes(value)) {
      updateValues(currentValues.filter((entry) => entry !== value));
      return;
    }

    updateValues([...currentValues, value]);
  };

  const hasActiveFilters = selectedLevels.length > 0 || selectedGrades.length > 0;
  const hasCustomSelection = selectedForQuiz.length > 0;
  const [showSelectedKanji, setShowSelectedKanji] = useState(false);

  const handleToggleCustomSelection = (item: Kanji) => {
    const nextCharacters = toggleSelectedQuizCharacter(item.character);
    setSelectedForQuiz(nextCharacters);
  };

  const handleSelectRandom = (count = 10) => {
    const shuffled = [...filteredKanji].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.min(count, shuffled.length)).map((k) => k.character);
    const combined = Array.from(new Set([...selectedForQuiz, ...chosen]));
    saveSelectedQuizCharacters(combined);
    setSelectedForQuiz(combined);
  };

  const handleClearSelection = () => {
    clearSelectedQuizCharacters();
    setSelectedForQuiz([]);
    setShowSelectedKanji(false);
  };

  return (
    <div className="flex flex-col min-h-screen">
      <h1 className="text-4xl font-bold text-black m-2 mt-8 mb-2">簡単な漢字</h1>
      <p className="text-[#464c91] text-xl m-2 mb-6">Kanji Learning App with Quizzes</p>
      <div className=" mb-6">
        <h1 className="mb-4 text-4xl font-bold text-black">Browse Kanji</h1>
        <div className="mb-4 sticky top-[58px] z-40 py-2 -mx-2 px-2 shadow-[0_4px_12px_-4px_rgba(0,0,0,0.08)]">
          <div className="flex flex-row gap-3 mb-1 md:items-center ">
            <div className="relative flex-1">
              <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-2.5 top-[50%] -translate-y-1/2 text-[#464c91]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search by meaning, onyomi, or kunyomi"
                className="w-full rounded-lg border border-gray-300 bg-gray-200 px-4 py-2 pl-9 pr-9 text-black shadow-sm outline-none focus:border-[#464c91] focus:ring-1 focus:ring-[#464c91]"
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-500 transition hover:bg-gray-300/70 hover:text-black cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
              <button
                type="button"
                onClick={() => setIsFilterOpen((current) => !current)}
                className="group inline-flex items-center overflow-hidden gap-2 rounded-lg border border-[#464c91] bg-white px-4 py-2 text-[18px] font-medium text-[#464c91] shadow-sm transition-all duration-500 ease-out hover:text-white hover:bg-[#464c91]"
              >
                <FontAwesomeIcon icon={faFilter} />
                <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                  <span className="overflow-hidden whitespace-nowrap text-[17px]">Filter</span>
                </span>
                {hasActiveFilters ? <span className="rounded-full bg-[#464c91] px-2 py-0.5 text-xs text-white">{selectedLevels.length + selectedGrades.length}</span> : null}
              </button>
              
              </div>
            </div> 
          </div>
          {isFilterOpen ? (
              <div className="mb-4  z-10 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
                <div className="mb-2">
                  <h2 className="mb-2 text-sm font-semibold text-gray-700">JLPT Levels</h2>
                  <div className="flex flex-wrap gap-2">
                    {JLPT_LEVELS.map((level) => {
                      const isSelected = selectedLevels.includes(level);
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => toggleSelection(level, selectedLevels, setSelectedLevels)}
                          className={`rounded-full px-3 py-1 text-sm ${isSelected ? "bg-[#464c91] text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-2">
                  <h2 className="mb-2 text-sm font-semibold text-gray-700">School Grades</h2>
                  <div className="flex flex-wrap gap-2">
                    {GRADES.map((grade) => {
                      const isSelected = selectedGrades.includes(grade);
                      return (
                        <button
                          key={grade}
                          type="button"
                          onClick={() => toggleSelection(grade, selectedGrades, setSelectedGrades)}
                          className={`rounded-full px-3 py-1 text-sm ${isSelected ? "bg-[#464c91] text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                        >
                          {grade}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex  gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLevels([]);
                      setSelectedGrades([]);
                    }}
                    className="rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 hover:text-red-400"
                  >
                    Clear
                  </button>
                  
                </div>
              </div>
            ) : null}
        </div>
        

        <div className="mb-4 rounded-xl border border-[#464c91]/20 bg-white p-2 shadow-sm">
          <div className="mb-5 flex gap-4 flex-row items-center justify-between">
            <div>
              <p className="text-[10px] sm:text-[16px] text-slate-600">Select kanjis to build your custom quiz set.</p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectRandom(10)}
              className="group inline-flex overflow-hidden items-center gap-2 rounded-xl  px-4 py-2 text-sm font-semibold text-[#464c91] transition-all duration-500 ease-out hover:pr-3.5 hover:bg-[#3c437d] hover:text-white cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                <span className="overflow-hidden whitespace-nowrap text-[15px]">Pick 10 Random Kanji</span>
              </span>
              <FontAwesomeIcon icon={faDice} className=" text-2xl" />
            </button>
          </div>

          <KanjiCard
            items={filteredKanji}
            onCardClick={(kanji) => setSelectedKanji(kanji)}
            selectedCharacters={selectedForQuiz}
            onSelectionToggle={handleToggleCustomSelection}
          />
        </div>

        {hasCustomSelection ? (
          <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-6xl -translate-x-1/2 rounded-2xl bg-[#333333] p-4 shadow-lg sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#d1d5db]">Selected: {selectedForQuiz.length}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSelectedKanji((value) => !value)}
                  className="rounded-md bg-transparent px-1 py-1.5 text-sm text-[#464c91] "
                >
                  {showSelectedKanji ? <FontAwesomeIcon icon={faEyeSlash} className=" text-2xl" /> : <FontAwesomeIcon icon={faEye} className=" text-2xl" />}
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="group inline-flex overflow-hidden items-center gap-2 rounded-xl  px-2 py-2 text-sm font-semibold text-red-600 transition-all duration-500 ease-out hover:pr-3.5 hover:bg-red-100 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                    <span className="overflow-hidden whitespace-nowrap text-[15px]">Clear</span>
                  </span>
                  <FontAwesomeIcon icon={faXmark} className=" text-xl" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/quizSets")}
                  className="group inline-flex overflow-hidden items-center gap-2 rounded-full  px-2 py-2 text-sm font-semibold transition-all duration-500 ease-out hover:pr-3.5 hover:bg-[#464c91] cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                    <span className="overflow-hidden whitespace-nowrap text-sm">Create a quiz set</span>
                  </span>
                  <FontAwesomeIcon icon={faPlus} className="text-[#464c91] text-xl group-hover:text-white" />
                </button>
                
              </div>
            </div>
            {showSelectedKanji ? (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#464c91]/30 pt-3 text-white">
                {selectedForQuiz.map((character) => (
                  <span key={character} className="rounded-full border border-[#464c91] bg-[#464c91]/20 px-3 py-1 text-sm font-medium">
                    {character}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        
        
      </div>

      {selectedKanji ? (
        <KanjiDetailModal
          kanji={selectedKanji}
          selected={false}
          onSelect={() => {}}
          onClose={() => setSelectedKanji(null)}
        />
      ) : null}
    </div>
  );
}
