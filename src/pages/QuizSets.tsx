import { useMemo, useState, useRef, useEffect } from "react";
import Quiz, { type QuizItemSource } from "../components/Quiz";
import KanjiDetailModal from "../components/KanjiDetailModal";
import { ALL_KANJI, N1_KANJI, N2_KANJI, N3_KANJI, N4_KANJI, N5_KANJI } from "../lib/kanjiData.js";
import {
  addCustomQuizSet,
  clearSelectedQuizCharacters,
  createRandomQuizSet,
  deleteCustomQuizSet,
  getCustomQuizSets,
  getCustomQuizSetItems,
  getSelectedQuizItems,
} from "../lib/customQuiz";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoltLightning,
  faArrowLeft,
  faDice,
  faTrash,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

type KanjiItem = QuizItemSource & {
  grade?: string | null;
  stroke_count?: number;
};

type QuizSetDefinition = {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  items: KanjiItem[];
  color: string;
  border: string;
  badge: string;
  accent: string;
  btn: string;
};

const QUIZ_SETS: QuizSetDefinition[] = [
  {
    id: "random",
    name: "Random Quiz Sets",
    subtitle: "Mixed",
    description: "A mixed set of kanji and vocabulary questions drawn from all available levels.",
    items: ALL_KANJI as KanjiItem[],
    color: "from-purple-50 to-purple-100",
    border: "border-purple-200",
    badge: "bg-purple-100 text-purple-800",
    accent: "text-purple-700",
    btn: "bg-purple-600 hover:bg-purple-700",
  },
  {
    id: "n5",
    name: "JLPT N5",
    subtitle: "Beginner",
    description: "Starter kanji and vocabulary prompts for the most common beginner level.",
    items: N5_KANJI as KanjiItem[],
    color: "from-green-50 to-emerald-50",
    border: "border-green-200",
    badge: "bg-green-100 text-green-800",
    accent: "text-green-700",
    btn: "bg-green-600 hover:bg-green-700",
  },
  {
    id: "n4",
    name: "JLPT N4",
    subtitle: "Elementary",
    description: "Build confidence with everyday vocabulary and core elementary kanji.",
    items: N4_KANJI as KanjiItem[],
    color: "from-blue-50 to-sky-50",
    border: "border-blue-200",
    badge: "bg-blue-100 text-blue-800",
    accent: "text-blue-700",
    btn: "bg-blue-600 hover:bg-blue-700",
  },
  {
    id: "n3",
    name: "JLPT N3",
    subtitle: "Intermediate",
    description: "Practice broader vocabulary and more intermediate kanji usage.",
    items: N3_KANJI as KanjiItem[],
    color: "from-yellow-50 to-amber-50",
    border: "border-yellow-200",
    badge: "bg-yellow-100 text-yellow-800",
    accent: "text-yellow-700",
    btn: "bg-yellow-500 hover:bg-yellow-600",
  },
  {
    id: "n2",
    name: "JLPT N2",
    subtitle: "Advanced",
    description: "Tackle more demanding vocabulary and kanji recognition with a advanced level set.",
    items: N2_KANJI as KanjiItem[],
    color: "from-orange-50 to-red-50",
    border: "border-orange-200",
    badge: "bg-orange-100 text-orange-800",
    accent: "text-orange-700",
    btn: "bg-orange-600 hover:bg-orange-700",
  },
  {
    id: "n1",
    name: "JLPT N1",
    subtitle: "Master",
    description: "Challenge yourself with highest-level kanji and vocabulary prompts.",
    items: N1_KANJI as KanjiItem[],
    color: "from-red-50 to-rose-50",
    border: "border-red-200",
    badge: "bg-red-100 text-red-800",
    accent: "text-red-700",
    btn: "bg-red-600 hover:bg-red-700",
  },
];

const QuizSets = () => {
  const [activeQuizSet, setActiveQuizSet] = useState<QuizSetDefinition | null>(null);
  const [viewingSet, setViewingSet] = useState<QuizSetDefinition | null>(null);
  const [savedSets, setSavedSets] = useState(() => getCustomQuizSets());
  const [newSetTitle, setNewSetTitle] = useState("");
  const [pendingCustomItems, setPendingCustomItems] = useState(() => getSelectedQuizItems());
  const [detailKanji, setDetailKanji] = useState<KanjiItem | null>(null);
  const [setSearchQuery, setSetSearchQuery] = useState("");

  // Random set creator state
  const [isRandomModalOpen, setIsRandomModalOpen] = useState(false);
  const [randomTitle, setRandomTitle] = useState("");
  const [randomCount, setRandomCount] = useState(10);
  const [randomLevel, setRandomLevel] = useState("all");

  // Delete confirmation modal state
  const [deleteConfirmSet, setDeleteConfirmSet] = useState<{
    id: string;
    name: string;
    count: number;
  } | null>(null);

  const hasPendingCustomSelection = pendingCustomItems.length > 0;

  // Preserve scroll position when entering/leaving set view or quiz
  const savedScrollY = useRef(0);

  const openSetKanjiView = (set: QuizSetDefinition) => {
    savedScrollY.current = window.scrollY;
    setSetSearchQuery("");
    setViewingSet(set);
  };

  const startQuizDirectly = (set: QuizSetDefinition) => {
    savedScrollY.current = window.scrollY;
    setActiveQuizSet(set);
  };

  const goBackToList = () => {
    setViewingSet(null);
    setActiveQuizSet(null);
    setSetSearchQuery("");
  };

  const goBackFromQuiz = () => {
    setActiveQuizSet(null);
  };

  // Restore scroll position whenever returning to list view
  useEffect(() => {
    if (viewingSet === null && activeQuizSet === null) {
      const y = savedScrollY.current;
      requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: "instant" });
      });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [viewingSet, activeQuizSet]);

  const customSavedSets = useMemo<QuizSetDefinition[]>(() => {
    return savedSets.map((set) => ({
      id: set.id,
      name: set.title,
      subtitle: `${set.characters.length} kanji`,
      description: "Saved custom quiz set",
      items: getCustomQuizSetItems(set) as KanjiItem[],
      color: "from-zinc-100 to-zinc-200",
      border: "border-zinc-200",
      badge: "bg-zinc-300 text-zinc-800",
      accent: "text-zinc-700",
      btn: "bg-zinc-600 hover:bg-zinc-700",
    }));
  }, [savedSets]);

  // Keep viewingSet synchronized with customSavedSets if changes happen
  const currentViewingSet = useMemo(() => {
    if (!viewingSet) return null;
    return (
      [...customSavedSets, ...QUIZ_SETS].find((set) => set.id === viewingSet.id) ?? viewingSet
    );
  }, [viewingSet, customSavedSets]);

  const currentQuizSet = useMemo(() => {
    if (!activeQuizSet) return QUIZ_SETS[0];
    return (
      [...customSavedSets, ...QUIZ_SETS].find((set) => set.id === activeQuizSet.id) ?? activeQuizSet
    );
  }, [activeQuizSet, customSavedSets]);

  const displayedSetItems = useMemo(() => {
    if (!currentViewingSet) return [];
    const query = setSearchQuery.trim().toLowerCase();
    if (!query) return currentViewingSet.items;

    return currentViewingSet.items.filter((item) => {
      if (item.character.includes(query)) return true;
      if ((item.meanings || []).some((m) => m.toLowerCase().includes(query))) return true;
      if ((item.onyomi || []).some((r) => r.toLowerCase().includes(query))) return true;
      if ((item.kunyomi || []).some((r) => r.toLowerCase().includes(query))) return true;
      return false;
    });
  }, [currentViewingSet, setSearchQuery]);

  const handleDeleteSavedSet = (id: string) => {
    const nextSets = deleteCustomQuizSet(id);
    setSavedSets(nextSets);
    if (viewingSet?.id === id) {
      setViewingSet(null);
    }
    if (activeQuizSet?.id === id) {
      setActiveQuizSet(null);
    }
  };

  const requestDeleteSet = (set: QuizSetDefinition) => {
    setDeleteConfirmSet({
      id: set.id,
      name: set.name,
      count: set.items.length,
    });
  };

  const confirmDeleteSet = () => {
    if (!deleteConfirmSet) return;
    handleDeleteSavedSet(deleteConfirmSet.id);
    setDeleteConfirmSet(null);
  };

  const deleteConfirmationModal = deleteConfirmSet ? (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => setDeleteConfirmSet(null)}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
              <FontAwesomeIcon icon={faTrash} className="text-lg" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Delete Quiz Set?</h2>
              <p className="text-xs text-slate-500">This action cannot be undone</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeleteConfirmSet(null)}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
            aria-label="Close delete confirmation"
          >
            <FontAwesomeIcon icon={faXmark} className="text-base" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Are you sure you want to delete{" "}
          <span className="font-semibold text-slate-900">"{deleteConfirmSet.name}"</span> (
          {deleteConfirmSet.count} kanji)?
        </p>

        <div className="flex gap-3 pt-6">
          <button
            type="button"
            onClick={() => setDeleteConfirmSet(null)}
            className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDeleteSet}
            className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <FontAwesomeIcon icon={faTrash} />
            Delete
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const handleSavePendingCustomSet = () => {
    if (!newSetTitle.trim() || !hasPendingCustomSelection) {
      return;
    }

    const nextSets = addCustomQuizSet(newSetTitle.trim(), pendingCustomItems);
    setSavedSets(nextSets);
    setNewSetTitle("");
    clearSelectedQuizCharacters();
    setPendingCustomItems([]);

    // Immediately open the newly created set so user can view its kanji
    const newlyCreated = nextSets[0];
    if (newlyCreated) {
      const def: QuizSetDefinition = {
        id: newlyCreated.id,
        name: newlyCreated.title,
        subtitle: `${newlyCreated.characters.length} kanji`,
        description: "Saved custom quiz set",
        items: getCustomQuizSetItems(newlyCreated) as KanjiItem[],
        color: "from-zinc-100 to-zinc-200",
        border: "border-zinc-200",
        badge: "bg-zinc-300 text-zinc-800",
        accent: "text-zinc-700",
        btn: "bg-zinc-600 hover:bg-zinc-700",
      };
      savedScrollY.current = window.scrollY;
      setViewingSet(def);
    }
  };

  const handleGenerateRandomSet = () => {
    const nextSets = createRandomQuizSet(randomTitle, randomCount, randomLevel);
    setSavedSets(nextSets);
    setIsRandomModalOpen(false);
    setRandomTitle("");

    // Immediately open the newly created random set to inspect its kanji!
    const newlyCreated = nextSets[0];
    if (newlyCreated) {
      const def: QuizSetDefinition = {
        id: newlyCreated.id,
        name: newlyCreated.title,
        subtitle: `${newlyCreated.characters.length} kanji`,
        description: `Random quiz set (${randomLevel === "all" ? "All Levels" : randomLevel})`,
        items: getCustomQuizSetItems(newlyCreated) as KanjiItem[],
        color: "from-zinc-100 to-zinc-200",
        border: "border-zinc-200",
        badge: "bg-zinc-300 text-zinc-800",
        accent: "text-zinc-700",
        btn: "bg-zinc-600 hover:bg-zinc-700",
      };
      savedScrollY.current = window.scrollY;
      setViewingSet(def);
    }
  };

  // -------------------------------------------------------------------------
  // 1. ACTIVE QUIZ VIEW
  // -------------------------------------------------------------------------
  if (activeQuizSet) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-4">
          <button
            type="button"
            onClick={goBackFromQuiz}
            className="group inline-flex items-center overflow-hidden rounded-full border border-slate-200 bg-white px-4 py-2 text-[18px] font-medium text-black transition-all duration-500 ease-out hover:pr-3.5 hover:border-[#464c91] hover:bg-[#464c91] hover:text-white cursor-pointer"
          >
            <FontAwesomeIcon icon={faArrowLeft} className="mr-2" />
             {viewingSet && (
              <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                <span className="overflow-hidden whitespace-nowrap ">Back to {viewingSet.name}</span>
              </span>
            )}
            {/* {viewingSet ? `Back to ${viewingSet.name}` : "Back to quiz sets"} */}
          </button>
          <Quiz
            title={currentQuizSet.name}
            subtitle={currentQuizSet.description}
            items={currentQuizSet.items}
            onBack={goBackFromQuiz}
          />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. SET KANJI DETAIL VIEW (Clicking any set reveals this view)
  // -------------------------------------------------------------------------
  if (currentViewingSet) {
    const isCustom = savedSets.some((s) => s.id === currentViewingSet.id);

    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {/* Navigation & Header Actions */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={goBackToList}
            className="group inline-flex items-center overflow-hidden rounded-full border border-slate-300 bg-white px-4 py-2 text-[16px] font-medium text-black transition-all duration-500 ease-out hover:pr-3.5 hover:border-[#464c91] hover:bg-[#464c91] hover:text-white cursor-pointer"
          >
            <FontAwesomeIcon icon={faArrowLeft} className="mr-2 whitespace-nowrap" />
            <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
              <span className="overflow-hidden whitespace-nowrap text-[18px]">Back to quiz sets</span>
            </span>
          </button>
          
        </div>

        {/* Set Header Card */}
        <div
          className={`rounded-2xl border ${currentViewingSet.border} bg-linear-to-r ${currentViewingSet.color} p-6 shadow-sm`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span
                  className={`text-[14px] font-bold px-2.5 py-0.5 rounded-full ${currentViewingSet.badge}`}
                >
                  {isCustom ? "Custom Set" : currentViewingSet.subtitle}
                </span>
                <span className="text-sm font-semibold text-slate-700">
                  {currentViewingSet.items.length} kanji
                </span>
              </div>
              <h1 className="text-3xl font-bold text-slate-900">{currentViewingSet.name}</h1>
              <p className="mt-2 text-sm text-slate-600">{currentViewingSet.description}</p>
            </div>

            <div className="flex gap-4">
            {isCustom && (
              <button
                type="button"
                onClick={() => requestDeleteSet(currentViewingSet)}
                className="group/btn inline-flex items-center overflow-hidden px-0 py-0 text-[17px] font-semibold text-red-600 rounded-2xl transition-all duration-500 ease-out hover:pr-1 hover:bg-red-100 hover:border hover:border-red-300 cursor-pointer"
              >
                <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover/btn:ml-2 group-hover/btn:max-w-xs group-hover/btn:grid-cols-[1fr] group-hover/btn:opacity-100">
                  <span className="overflow-hidden whitespace-nowrap text-[17px]">Delete Set</span>
                </span>
                <FontAwesomeIcon icon={faTrash} className=" whitespace-nowrap" />
                
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveQuizSet(currentViewingSet)}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl text-white text-sm font-semibold transition-colors shadow-sm cursor-pointer ${currentViewingSet.btn}`}
            >
              <FontAwesomeIcon icon={faBoltLightning} />
              Start Quiz
            </button>
          </div>
          </div>
        </div>

        {/* Kanji Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {displayedSetItems.map((item) => (
            <button
              key={item.character}
              type="button"
              onClick={() => setDetailKanji(item)}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:-translate-y-1 hover:border-[#464c91] hover:shadow-md cursor-pointer flex flex-col justify-between"
            >
              <div className="flex justify-between items-start mb-1 w-full">
                {item.jlpt_level && item.jlpt_level !== "None" ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                    {item.jlpt_level}
                  </span>
                ) : (
                  <span />
                )}
                {item.stroke_count ? (
                  <span className="text-[11px] text-slate-400">
                    {item.stroke_count} strokes
                  </span>
                ) : null}
              </div>

              <h3
                className="text-5xl font-bold text-slate-900 my-2"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {item.character}
              </h3>

              <p className="text-sm text-slate-600 truncate font-medium w-full">
                {(item.meanings || []).slice(0, 2).join(", ") || "—"}
              </p>

              <div className="mt-2 flex flex-wrap justify-center gap-1 w-full">
                {(item.onyomi || []).slice(0, 1).map((r) => (
                  <span
                    key={r}
                    className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold"
                  >
                    {r}
                  </span>
                ))}
                {(item.kunyomi || []).slice(0, 1).map((r) => (
                  <span
                    key={r}
                    className="px-2 py-0.5 rounded-full bg-green-50 text-green-700 text-xs font-semibold"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>

        {displayedSetItems.length === 0 && (
          <div className="text-center py-12 bg-white rounded-2xl border border-slate-200">
            <p className="text-sm text-slate-500">No kanji matched your search "{setSearchQuery}".</p>
          </div>
        )}

        {/* Bottom Start Quiz */}
        <div className="pt-4 pb-8 flex justify-center">
          <button
            type="button"
            onClick={() => setActiveQuizSet(currentViewingSet)}
            className={`flex items-center gap-2 px-8 py-3.5 rounded-2xl text-white text-base font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer ${currentViewingSet.btn}`}
          >
            <FontAwesomeIcon icon={faBoltLightning} />
            Start Quiz with {currentViewingSet.name}
          </button>
        </div>

        {/* Kanji Detail Modal */}
        {detailKanji && (
          <KanjiDetailModal
            kanji={detailKanji}
            selected={false}
            onSelect={() => {}}
            onClose={() => setDetailKanji(null)}
          />
        )}

        {deleteConfirmationModal}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 3. QUIZ SETS LIST VIEW (Default)
  // -------------------------------------------------------------------------
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 grid justify-center">
      <div className="mb-8">
        <h1 className="mt-2 text-5xl font-semibold text-slate-900">Quiz Sets</h1>
        <p className="mt-3 text-[#464c91] text-lg">
          Choose a set to inspect its kanji or start a multiple-choice quiz.
        </p>
      </div>

      <div className="grid gap-4 justify-center">
        {/* Pending custom selection save card (from Home selection) */}
        {hasPendingCustomSelection ? (
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Save custom quiz set</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Finish creating your custom set from the selected kanji you chose on the Home page.
                </p>
              </div>
              <span className="rounded-full bg-[#464c91] px-3 py-1 text-sm font-semibold text-white">
                {pendingCustomItems.length} kanji selected
              </span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
              <input
                type="text"
                value={newSetTitle}
                onChange={(event) => setNewSetTitle(event.target.value)}
                placeholder="Enter a title for your quiz set"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-black outline-none focus:border-[#464c91] focus:ring-2 focus:ring-[#464c91]/30"
              />
              <button
                type="button"
                onClick={handleSavePendingCustomSet}
                className="rounded-xl bg-[#464c91] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3c437d] cursor-pointer"
              >
                Save & View Set
              </button>
            </div>
          </div>
        ) : null}

        {/* Custom Saved Sets Section */}
        <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Saved custom quiz sets</h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setRandomTitle(`Random Quiz Set (${randomCount} kanji)`);
                setIsRandomModalOpen(true);
              }}
              className="group inline-flex overflow-hidden items-center gap-2 rounded-xl  px-4 py-2 text-sm font-semibold text-[#464c91] transition-all duration-500 ease-out hover:pr-3.5 hover:bg-[#3c437d] hover:text-white cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:ml-2 group-hover:max-w-xs group-hover:grid-cols-[1fr] group-hover:opacity-100">
                <span className="overflow-hidden whitespace-nowrap text-[15px]">Create Random Quiz Set</span>
              </span>
              <FontAwesomeIcon icon={faDice} className=" text-2xl" />
            </button>
          </div>

          {customSavedSets.length > 0 ? (
            <div className="mt-4 space-y-4">
              {customSavedSets.map((set) => (
                <div
                  key={set.id}
                  onClick={() => openSetKanjiView(set)}
                  className={`w-full rounded-2xl border ${set.border} bg-linear-to-r ${set.color} p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-[#464c91] hover:shadow-md cursor-pointer group`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    {/* Kanji Character Previews */}
                    <div className="flex gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                      {set.items.slice(0, 5).map((k) => (
                        <span
                          key={k.character}
                          className="w-10 h-10 flex items-center justify-center text-2xl text-black font-semibold bg-white/70 rounded-lg shadow-sm"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          {k.character}
                        </span>
                      ))}
                      {set.items.length > 5 && (
                        <span className="w-10 h-10 flex items-center justify-center text-xs text-slate-600 font-semibold bg-white/60 rounded-lg shadow-sm">
                          +{set.items.length - 5}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[14px] font-bold px-2 py-0.5 rounded-full ${set.badge}`}>
                          Custom
                        </span>
                        <span className="text-[13px] text-slate-600 font-semibold">
                          {set.items.length} kanji
                        </span>
                      </div>
                      <h3 className="mt-1 text-xl font-semibold text-slate-900 group-hover:text-[#464c91] transition-colors">
                        {set.name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 line-clamp-1">{set.description}</p>
                    </div>

                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          requestDeleteSet(set);
                        }}
                        className="group/btn inline-flex items-center overflow-hidden px-0 py-0 text-[17px] font-semibold text-red-600 rounded-2xl transition-all duration-500 ease-out hover:pr-1 hover:bg-red-100 hover:border hover:border-red-300 cursor-pointer"
                      >
                        <span className="grid max-w-0 grid-cols-[0fr] opacity-0 transition-all duration-300 ease-out group-hover/btn:ml-2 group-hover/btn:max-w-xs group-hover/btn:grid-cols-[1fr] group-hover/btn:opacity-100">
                          <span className="overflow-hidden whitespace-nowrap text-[17px]">Delete Set</span>
                        </span>
                        <FontAwesomeIcon icon={faTrash} className=" whitespace-nowrap" />
                        
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startQuizDirectly(set);
                        }}
                        className={`flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold transition-colors cursor-pointer ${set.btn}`}
                      >
                        <FontAwesomeIcon icon={faBoltLightning} />
                        Start Quiz
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 p-6 rounded-xl border border-dashed border-slate-200 text-center">
              <p className="text-sm text-slate-600">
                No saved custom quiz sets yet. Click above to create a random quiz set, or select kanjis on the Home page!
              </p>
            </div>
          )}
        </div>

        {/* Standard Predefined Sets */}
        {QUIZ_SETS.map((set) => (
          <div
            key={set.id}
            onClick={() => openSetKanjiView(set)}
            className={`w-full max-w-4xl rounded-2xl border ${set.border} bg-linear-to-r ${set.color} p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-[#464c91] hover:shadow-md cursor-pointer group`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                {set.items.slice(0, 5).map((k) => (
                  <span
                    key={k.character}
                    className="w-10 h-10 flex items-center justify-center text-2xl text-black font-semibold bg-white/70 rounded-lg shadow-sm"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {k.character}
                  </span>
                ))}
                {set.items.length > 5 && (
                  <span className="w-10 h-10 flex items-center justify-center text-xs text-slate-600 font-semibold bg-white/60 rounded-lg shadow-sm">
                    +{set.items.length - 5}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[14px] font-bold px-2 py-0.5 rounded-full ${set.badge}`}>
                    {set.id.toUpperCase()}
                  </span>
                  <span className={`text-[14px] font-semibold ${set.accent}`}>{set.subtitle}</span>
                  <span className="text-[13px] text-slate-600 font-semibold ml-auto">
                    {set.items.length} kanji
                  </span>
                </div>
                <h3 className="mt-1 text-xl font-semibold text-slate-900 group-hover:text-[#464c91] transition-colors">
                  {set.name}
                </h3>
                <p className="mt-1 text-sm text-slate-600 line-clamp-1">{set.description}</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startQuizDirectly(set);
                  }}
                  className={`flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold transition-colors cursor-pointer ${set.btn}`}
                >
                  <FontAwesomeIcon icon={faBoltLightning} />
                  Start Quiz
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* --------------------------------------------------------------------- */}
      {/* CREATE RANDOM QUIZ SET MODAL                                          */}
      {/* --------------------------------------------------------------------- */}
      {isRandomModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-purple-100 text-[#464c91] flex items-center justify-center">
                  <FontAwesomeIcon icon={faDice} className="text-xl" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Create Random Quiz Set</h2>
                  <p className="text-xs text-slate-500">Generate a quiz set with random kanji</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRandomModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} className="text-base" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Set Title</label>
                <input
                  type="text"
                  value={randomTitle}
                  onChange={(e) => setRandomTitle(e.target.value)}
                  placeholder="e.g. Random Quiz Set"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-black outline-none focus:border-[#464c91] focus:ring-2 focus:ring-[#464c91]/30 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">JLPT Level</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "all", label: "All Levels" },
                    { id: "N5", label: "JLPT N5" },
                    { id: "N4", label: "JLPT N4" },
                    { id: "N3", label: "JLPT N3" },
                    { id: "N2", label: "JLPT N2" },
                    { id: "N1", label: "JLPT N1" },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setRandomLevel(lvl.id)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                        randomLevel === lvl.id
                          ? "border-[#464c91] bg-[#464c91] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Number of Kanji: <span className="text-[#464c91] font-bold">{randomCount}</span>
                </label>
                <div className="flex gap-2">
                  {[5, 10, 15, 20, 25, 30].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRandomCount(num)}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition cursor-pointer ${
                        randomCount === num
                          ? "border-[#464c91] bg-[#464c91] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRandomModalOpen(false)}
                  className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGenerateRandomSet}
                  className="flex-1 rounded-xl bg-[#464c91] py-2.5 text-sm font-semibold text-white hover:bg-[#3c437d] transition flex items-center justify-center gap-2 shadow cursor-pointer"
                >
                  <FontAwesomeIcon icon={faDice} />
                  Create & View Set
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmationModal}
    </div>
  );
};

export default QuizSets;
