import { useCallback, useEffect, useRef, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const SLOT_MACHINE_BEST_KEY = 'slot_machine_best_scores'
const ROUND_DURATION_SECONDS = 60
const BASE_POINTS_PER_HIT = 20
const BASE_PLENO_BONUS = 100
const REEL_ITEM_HEIGHT_PX = 80

const DECADE_LABELS = ['1980s', '1990s', '2000s', '2010s', '2020s']

const DIFFICULTY_OPTIONS = [
  {
    id: 'top250',
    label: 'Fácil · Top 250',
    shortLabel: 'Top 250',
    pages: 5,
    multiplier: 1,
    badgeText: '×1 pts',
    activeClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'top500',
    label: 'Normal · Top 500',
    shortLabel: 'Top 500',
    pages: 10,
    multiplier: 1.5,
    badgeText: '×1.5 pts',
    activeClass: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'top750',
    label: 'Difícil · Top 750',
    shortLabel: 'Top 750',
    pages: 15,
    multiplier: 2,
    badgeText: '×2 pts',
    activeClass: 'bg-rose-600 text-white',
  },
]

function getAnimeYear(anime) {
  return anime.seasonYear || anime.startDate?.year || null
}

function getDecadeLabel(year) {
  if (!year || year < 1980 || year > 2029) return null
  return `${Math.floor(year / 10) * 10}s`
}

function getValidTagNames(anime) {
  return (anime.tags || [])
    .filter((tag) => !tag.isMediaSpoiler && (tag.rank ?? 0) >= 60)
    .map((tag) => tag.name)
}

function buildSlotMachineDataset(rawPool, source) {
  const uniqueMap = new Map()
  for (const anime of rawPool) {
    if (anime?.id && !uniqueMap.has(anime.id)) {
      uniqueMap.set(anime.id, anime)
    }
  }
  const pool = Array.from(uniqueMap.values())

  const comboMap = new Map()
  const genresSet = new Set()
  const tagsSet = new Set()
  const decadesSet = new Set()

  for (const anime of pool) {
    const year = getAnimeYear(anime)
    const decade = getDecadeLabel(year)
    if (!decade) continue

    const genres = anime.genres || []
    const validTags = getValidTagNames(anime)
    if (genres.length === 0 || validTags.length === 0) continue

    decadesSet.add(decade)

    for (const genre of genres) {
      genresSet.add(genre)
      for (const tag of validTags) {
        tagsSet.add(tag)
        const key = `${genre}|||${tag}|||${decade}`
        if (!comboMap.has(key)) {
          comboMap.set(key, {
            key,
            genre,
            tag,
            decade,
            matches: [],
          })
        }
        comboMap.get(key).matches.push(anime)
      }
    }
  }

  const allCombos = Array.from(comboMap.values())
  let playableCombos

  if (source === 'global') {
    playableCombos = allCombos.filter(
      (c) => c.matches.length >= 4 && c.matches.length <= 18
    )
    if (playableCombos.length === 0) {
      playableCombos = allCombos.filter(
        (c) => c.matches.length >= 2 && c.matches.length <= 25
      )
    }
  } else {
    playableCombos = allCombos.filter(
      (c) => c.matches.length >= 2 && c.matches.length <= 18
    )
    if (playableCombos.length === 0) {
      playableCombos = allCombos.filter((c) => c.matches.length >= 2)
    }
  }

  if (playableCombos.length === 0) {
    playableCombos = allCombos.filter((c) => c.matches.length >= 1)
  }

  if (playableCombos.length === 0) {
    throw new Error(
      'No hay suficientes animes con género, tag y década (1980s–2020s) en esta selección para jugar a Slot Machine.'
    )
  }

  return {
    pool,
    combos: playableCombos,
    reelOptions: {
      genres: Array.from(genresSet),
      tags: Array.from(tagsSet),
      decades: DECADE_LABELS.filter((d) => decadesSet.has(d)),
    },
  }
}

function buildReelStrip(options, finalValue, totalItems) {
  const pool = options.length > 0 ? options : [finalValue]
  const strip = []
  for (let i = 0; i < totalItems - 1; i++) {
    const candidate = pool[Math.floor(Math.random() * pool.length)]
    strip.push(candidate)
  }
  strip.push(finalValue)
  return strip
}

async function loadSlotMachineData(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  let rawPool
  if (source === 'multi' && player1 && player2) {
    rawPool = await fetchMultiplayerAniCardPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  } else {
    const singlePlayer = player1 || player2
    if (source === 'user' && singlePlayer) {
      rawPool = await fetchUserAniCardPool(singlePlayer.name, includePlanning)
    } else {
      rawPool = await fetchAniCardPool(globalPages)
    }
  }

  return buildSlotMachineDataset(rawPool, source)
}

function SlotMachine({
  player1,
  player2,
  combineMode,
  includePlanning,
  versus,
  onSaveScore,
}) {
  const isMultiplayerReady = Boolean(player1 && player2)
  const singlePlayer = player1 || player2

  const [source, setSource] = useState(() =>
    isMultiplayerReady ? 'multi' : 'global'
  )
  const [difficulty, setDifficulty] = useState('top500')
  const [retryCount, setRetryCount] = useState(0)

  const [dataset, setDataset] = useState({
    signature: null,
    pool: [],
    combos: [],
    reelOptions: { genres: [], tags: [], decades: [] },
    error: null,
  })

  const [phase, setPhase] = useState('ready')
  const [activeCombo, setActiveCombo] = useState(null)
  const [usedComboKeys, setUsedComboKeys] = useState([])

  const [reelStrips, setReelStrips] = useState({
    genres: ['🎭 Género'],
    tags: ['🏷️ Tag'],
    decades: ['📅 Década'],
  })
  const [spinScrolled, setSpinScrolled] = useState(false)
  const [reelStopped, setReelStopped] = useState({
    genre: false,
    tag: false,
    decade: false,
  })

  const [endTime, setEndTime] = useState(null)
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SECONDS)
  const [foundAnimes, setFoundAnimes] = useState([])
  const [wrongIds, setWrongIds] = useState([])
  const [score, setScore] = useState(0)
  const [isFullClear, setIsFullClear] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(SLOT_MACHINE_BEST_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const runSavedRef = useRef(false)
  const spinTimersRef = useRef([])

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const difficultyMultiplier =
    source === 'global' ? activeDifficulty.multiplier : 1
  const pointsPerHit = Math.round(BASE_POINTS_PER_HIT * difficultyMultiplier)
  const plenoBonus = Math.round(BASE_PLENO_BONUS * difficultyMultiplier)

  const poolSignature = `${source}|${activeDifficulty.pages}|${player1?.name || ''}|${player2?.name || ''}|${combineMode}|${includePlanning}|${retryCount}`
  const isLoading = dataset.signature !== poolSignature

  let recordKey = `global-${difficulty}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    recordKey = `multi-${pair}-${combineMode}`
  } else if (source === 'user' && singlePlayer) {
    recordKey = `user-${singlePlayer.name.toLowerCase()}`
  }

  const currentBestScore = bestScores[recordKey] || 0
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  const clearSpinTimers = useCallback(() => {
    for (const timerId of spinTimersRef.current) {
      clearTimeout(timerId)
    }
    spinTimersRef.current = []
  }, [])

  const getModeLabel = useCallback(() => {
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'})`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name}`
    }
    return `Global (${activeDifficulty.shortLabel})`
  }, [source, activeDifficulty.shortLabel, combineMode, singlePlayer])

  useEffect(() => {
    return () => {
      clearSpinTimers()
    }
  }, [clearSpinTimers])

  useEffect(() => {
    let isCancelled = false

    loadSlotMachineData(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        clearSpinTimers()
        setDataset({
          signature: poolSignature,
          pool: data.pool,
          combos: data.combos,
          reelOptions: data.reelOptions,
          error: null,
        })
        setPhase('ready')
        setActiveCombo(null)
        setUsedComboKeys([])
        setReelStrips({
          genres: ['🎭 Género'],
          tags: ['🏷️ Tag'],
          decades: ['📅 Década'],
        })
        setSpinScrolled(false)
        setReelStopped({ genre: false, tag: false, decade: false })
        setEndTime(null)
        setTimeLeft(ROUND_DURATION_SECONDS)
        setFoundAnimes([])
        setWrongIds([])
        setScore(0)
        setIsFullClear(false)
        setFeedback(null)
      })
      .catch((err) => {
        if (isCancelled) return
        clearSpinTimers()
        setDataset({
          signature: poolSignature,
          pool: [],
          combos: [],
          reelOptions: { genres: [], tags: [], decades: [] },
          error: err.message || 'No se pudieron cargar los datos de Slot Machine',
        })
      })

    return () => {
      isCancelled = true
    }
  }, [
    poolSignature,
    source,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
    clearSpinTimers,
  ])

  useEffect(() => {
    if (phase !== 'playing' || !endTime) return

    const intervalId = setInterval(() => {
      const remainingMs = endTime - Date.now()
      if (remainingMs <= 0) {
        clearInterval(intervalId)
        setTimeLeft(0)
        setFeedback(null)
        setPhase('finished')
      } else {
        setTimeLeft(Math.ceil(remainingMs / 1000))
      }
    }, 100)

    return () => clearInterval(intervalId)
  }, [phase, endTime])

  useEffect(() => {
    if (phase === 'finished' && !runSavedRef.current) {
      runSavedRef.current = true
      if (!versus?.enabled && score > 0 && activeCombo) {
        onSaveScore?.({
          gameId: 'slot-machine',
          modeLabel: getModeLabel(),
          score,
          details: {
            correct: foundAnimes.length,
            total: activeCombo.matches.length,
            fullClear: isFullClear,
            comboLabel: `${activeCombo.genre} · ${activeCombo.tag} · ${activeCombo.decade}`,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier: difficultyMultiplier,
          },
        })
      }
    }
  }, [
    phase,
    score,
    activeCombo,
    foundAnimes.length,
    isFullClear,
    versus,
    onSaveScore,
    getModeLabel,
    source,
    difficulty,
    difficultyMultiplier,
  ])

  function handleRetry() {
    clearSpinTimers()
    setDataset((prev) => ({ ...prev, signature: null, error: null }))
    setRetryCount((prev) => prev + 1)
  }

  function handleSelectSource(newSource) {
    if (
      newSource === source ||
      isLoading ||
      phase === 'spinning' ||
      phase === 'playing'
    ) {
      return
    }
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    clearSpinTimers()
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (
      newDifficulty === difficulty ||
      isLoading ||
      phase === 'spinning' ||
      phase === 'playing'
    ) {
      return
    }

    clearSpinTimers()
    setDifficulty(newDifficulty)
  }

  function handlePullLever() {
    if (isLoading || dataset.combos.length === 0 || phase === 'spinning') return

    clearSpinTimers()
    runSavedRef.current = false

    let available = dataset.combos.filter(
      (c) => !usedComboKeys.includes(c.key)
    )
    let resetUsed = false
    if (available.length === 0) {
      available = dataset.combos
      resetUsed = true
    }

    const chosen = available[Math.floor(Math.random() * available.length)]
    setActiveCombo(chosen)
    setUsedComboKeys(
      resetUsed ? [chosen.key] : [...usedComboKeys, chosen.key]
    )

    setReelStrips({
      genres: buildReelStrip(dataset.reelOptions.genres, chosen.genre, 12),
      tags: buildReelStrip(dataset.reelOptions.tags, chosen.tag, 18),
      decades: buildReelStrip(dataset.reelOptions.decades, chosen.decade, 24),
    })

    setSpinScrolled(false)
    setReelStopped({ genre: false, tag: false, decade: false })
    setFoundAnimes([])
    setWrongIds([])
    setScore(0)
    setIsFullClear(false)
    setFeedback(null)
    setTimeLeft(ROUND_DURATION_SECONDS)
    setEndTime(null)
    setPhase('spinning')

    const startScrollTimer = setTimeout(() => {
      setSpinScrolled(true)
    }, 30)

    const stopGenreTimer = setTimeout(() => {
      setReelStopped((prev) => ({ ...prev, genre: true }))
    }, 600)

    const stopTagTimer = setTimeout(() => {
      setReelStopped((prev) => ({ ...prev, tag: true }))
    }, 1100)

    const stopDecadeTimer = setTimeout(() => {
      setReelStopped({ genre: true, tag: true, decade: true })
      setEndTime(Date.now() + ROUND_DURATION_SECONDS * 1000)
      setPhase('playing')
    }, 1600)

    spinTimersRef.current = [
      startScrollTimer,
      stopGenreTimer,
      stopTagTimer,
      stopDecadeTimer,
    ]
  }

  function handleGuessAnime(anime) {
    if (phase !== 'playing' || !activeCombo || !anime) return

    if (foundAnimes.some((item) => item.id === anime.id)) {
      setFeedback({
        type: 'repeat',
        message: `⚠️ Ya habías nombrado ${anime.title.english || anime.title.romaji}`,
      })
      return
    }

    const animeTitle = anime.title?.english || anime.title?.romaji || 'Anime'
    const animeYear = getAnimeYear(anime)
    const animeDecade = getDecadeLabel(animeYear)
    const animeTags = getValidTagNames(anime)

    const hasGenre = (anime.genres || []).includes(activeCombo.genre)
    const hasTag = animeTags.includes(activeCombo.tag)
    const hasDecade = animeDecade === activeCombo.decade

    if (hasGenre && hasTag && hasDecade) {
      const nextFound = [...foundAnimes, anime]
      const completedAll = nextFound.length >= activeCombo.matches.length
      const pointsEarned = completedAll
        ? pointsPerHit + plenoBonus
        : pointsPerHit
      const nextScore = score + pointsEarned

      setFoundAnimes(nextFound)
      setScore(nextScore)

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, pointsEarned)
      } else if (nextScore > currentBestScore) {
        const updatedBest = { ...bestScores, [recordKey]: nextScore }
        setBestScores(updatedBest)
        localStorage.setItem(
          SLOT_MACHINE_BEST_KEY,
          JSON.stringify(updatedBest)
        )
      }

      if (completedAll) {
        setIsFullClear(true)
        setEndTime(null)
        setFeedback(null)
        setPhase('finished')
      } else {
        setFeedback({
          type: 'hit',
          message: `✓ ¡${animeTitle}! +${pointsPerHit} pts`,
        })
      }
      return
    }

    const reasons = []
    if (!hasGenre) {
      reasons.push(`No tiene el género ${activeCombo.genre}`)
    }
    if (!hasTag) {
      reasons.push(`No tiene el tag ${activeCombo.tag}`)
    }
    if (!hasDecade) {
      reasons.push(
        animeYear
          ? `Es de ${animeYear} (no ${activeCombo.decade})`
          : `Sin año válido (no ${activeCombo.decade})`
      )
    }

    setWrongIds((prev) =>
      prev.includes(anime.id) ? prev : [...prev, anime.id]
    )
    setFeedback({
      type: 'miss',
      message: `❌ ${animeTitle}: ${reasons.join(' · ')}`,
    })
  }

  function handlePassTurn() {
    clearSpinTimers()
    setPhase('ready')
    setActiveCombo(null)
    setReelStrips({
      genres: ['🎭 Género'],
      tags: ['🏷️ Tag'],
      decades: ['📅 Década'],
    })
    setSpinScrolled(false)
    setReelStopped({ genre: false, tag: false, decade: false })
    setFoundAnimes([])
    setWrongIds([])
    setScore(0)
    setIsFullClear(false)
    setFeedback(null)
    setTimeLeft(ROUND_DURATION_SECONDS)
    setEndTime(null)
    versus?.onNextTurn?.()
  }

  const totalMatches = activeCombo ? activeCombo.matches.length : 0
  const foundIds = foundAnimes.map((a) => a.id)
  const guessedIds = [...foundIds, ...wrongIds]
  const hitsScore = foundAnimes.length * pointsPerHit
  const lockedControls = phase === 'spinning' || phase === 'playing'

  function renderReel({ label, badgeEmoji, items, durationMs, isStopped }) {
    const targetOffsetPx = spinScrolled
      ? -Math.max(0, items.length - 1) * REEL_ITEM_HEIGHT_PX
      : 0

    return (
      <div
        className={`rounded-2xl border bg-slate-950 p-3 transition-all ${
          isStopped
            ? 'border-amber-400 shadow-lg shadow-amber-500/20'
            : phase === 'spinning'
              ? 'border-amber-500/50'
              : 'border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
          <span>
            {badgeEmoji} {label}
          </span>
          {isStopped && <span className="text-emerald-400">✓ FIJADO</span>}
        </div>

        <div className="relative h-20 overflow-hidden rounded-xl bg-slate-900 border border-slate-800">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-950/90 to-transparent z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-slate-950/90 to-transparent z-10" />

          <div
            className="transition-transform ease-[cubic-bezier(0.15,0.85,0.25,1)]"
            style={{
              transform: `translateY(${targetOffsetPx}px)`,
              transitionDuration: spinScrolled ? `${durationMs}ms` : '0ms',
            }}
          >
            {items.map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className="h-20 px-3 flex items-center justify-center text-center"
              >
                <span
                  className={`font-extrabold text-sm sm:text-base line-clamp-2 ${
                    isStopped && idx === items.length - 1
                      ? 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {item}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Selector de origen y dificultad */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            type="button"
            onClick={() => handleSelectSource('global')}
            disabled={isLoading || lockedControls}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              lockedControls
                ? 'opacity-50 cursor-not-allowed'
                : 'cursor-pointer'
            } ${
              source === 'global'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({activeDifficulty.shortLabel})
          </button>

          <button
            type="button"
            onClick={() => handleSelectSource('user')}
            disabled={isLoading || !singlePlayer || lockedControls}
            title={
              singlePlayer
                ? `Jugar con la lista de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer || lockedControls
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-amber-500 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer'
            }`}
          >
            📋{' '}
            {singlePlayer
              ? `Lista de @${singlePlayer.name}`
              : 'Tu lista (conecta arriba)'}
          </button>

          {isMultiplayerReady && (
            <button
              type="button"
              onClick={() => handleSelectSource('multi')}
              disabled={isLoading || lockedControls}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                lockedControls
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer'
              } ${
                source === 'multi'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectDifficulty(opt.id)}
                disabled={isLoading || lockedControls}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  lockedControls
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer'
                } ${
                  difficulty === opt.id
                    ? opt.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}{' '}
                <span className="opacity-80">({opt.badgeText})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando rodillos y combinaciones de AniList...
        </div>
      ) : dataset.error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{dataset.error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Máquina Tragaperras */}
          <div className="max-w-3xl mx-auto bg-slate-900 border-2 border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🎰</span>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-white">
                    {versus?.enabled
                      ? `Turno de @${activePlayer?.name}`
                      : 'Tragaperras Anime'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    +{pointsPerHit} pts por anime · +{plenoBonus} pts bonus por
                    pleno
                  </p>
                </div>
              </div>

              {!versus?.enabled && (
                <div className="px-3.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  🏆 Récord:{' '}
                  <strong className="text-amber-400">
                    {currentBestScore} pts
                  </strong>
                </div>
              )}
            </div>

            {/* 3 Rodillos */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {renderReel({
                label: 'Género',
                badgeEmoji: '🎭',
                items: reelStrips.genres,
                durationMs: 600,
                isStopped: reelStopped.genre,
              })}
              {renderReel({
                label: 'Tag',
                badgeEmoji: '🏷️',
                items: reelStrips.tags,
                durationMs: 1100,
                isStopped: reelStopped.tag,
              })}
              {renderReel({
                label: 'Década',
                badgeEmoji: '📅',
                items: reelStrips.decades,
                durationMs: 1600,
                isStopped: reelStopped.decade,
              })}
            </div>

            {phase === 'ready' && (
              <div className="text-center space-y-3 pt-1">
                <p className="text-xs text-slate-400">
                  {dataset.combos.length} combinaciones jugables en{' '}
                  {dataset.pool.length} animes. ¡Tira de la palanca y nombra
                  todos los que cumplan las 3 condiciones en 60s!
                </p>
                <button
                  type="button"
                  onClick={handlePullLever}
                  className="px-8 py-3.5 rounded-2xl font-extrabold text-base bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 transition cursor-pointer shadow-lg shadow-amber-500/25"
                >
                  🎰 Tirar de la palanca
                </button>
              </div>
            )}

            {phase === 'spinning' && (
              <div className="text-center py-2">
                <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-sm font-bold text-amber-300 animate-pulse">
                  🎲 Girando rodillos...
                </span>
              </div>
            )}
          </div>

          {/* Fase de Juego */}
          {phase === 'playing' && activeCombo && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <div
                  className={`px-5 py-2 rounded-xl border text-base font-extrabold transition ${
                    timeLeft <= 10
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse'
                      : 'bg-slate-900 border-amber-500/40 text-amber-300'
                  }`}
                >
                  ⏱️ {timeLeft}s
                </div>

                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/40 text-sm">
                  Progreso:{' '}
                  <strong className="text-emerald-300 text-base">
                    {foundAnimes.length} / {totalMatches}
                  </strong>{' '}
                  <span className="text-slate-400 text-xs">
                    animes encontrados
                  </span>
                </div>

                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  Puntos ronda:{' '}
                  <strong className="text-indigo-300 text-base">{score}</strong>
                </div>
              </div>

              <SearchAutocomplete
                key={activeCombo.key}
                items={dataset.pool}
                guessedIds={guessedIds}
                mode="anime"
                theme="amber"
                onSelect={handleGuessAnime}
                placeholder={`Nombra un anime ${activeCombo.genre} · ${activeCombo.tag} · ${activeCombo.decade}...`}
              />

              {feedback && (
                <div
                  className={`max-w-xl mx-auto px-4 py-2.5 rounded-xl border text-center text-sm font-bold ${
                    feedback.type === 'hit'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : feedback.type === 'repeat'
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {feedback.message}
                </div>
              )}

              {foundAnimes.length > 0 && (
                <div className="max-w-3xl mx-auto bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    ✓ Acertados ({foundAnimes.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {foundAnimes.map((anime) => {
                      const title = anime.title?.english || anime.title?.romaji
                      const year = getAnimeYear(anime)
                      return (
                        <div
                          key={anime.id}
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-emerald-950/30 border border-emerald-500/35"
                        >
                          <img
                            src={anime.coverImage?.large}
                            alt={title}
                            className="w-9 h-12 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white line-clamp-2">
                              {title}
                            </p>
                            <p className="text-[11px] text-emerald-300">
                              {year || '—'} · +{pointsPerHit} pts
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pantalla de Resultados */}
          {phase === 'finished' && activeCombo && (
            <div className="max-w-4xl mx-auto bg-slate-900 border border-amber-500/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
              <div className="text-center space-y-2">
                <div className="text-4xl">{isFullClear ? '🏆' : '🏁'}</div>
                <h3 className="text-2xl font-extrabold text-white">
                  {isFullClear
                    ? '¡PLENO! Encontraste todos los animes'
                    : versus?.enabled
                      ? `¡Tiempo agotado para @${activePlayer?.name}!`
                      : '¡Tiempo agotado!'}
                </h3>
                <p className="text-xs text-slate-400">
                  Combinación:{' '}
                  <strong className="text-amber-300">
                    {activeCombo.genre}
                  </strong>{' '}
                  ·{' '}
                  <strong className="text-amber-300">{activeCombo.tag}</strong>{' '}
                  ·{' '}
                  <strong className="text-amber-300">
                    {activeCombo.decade}
                  </strong>
                </p>
              </div>

              {/* Desglose de puntos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5">
                  <p className="text-xs text-slate-400">Aciertos</p>
                  <p className="text-xl font-extrabold text-emerald-400 mt-0.5">
                    {foundAnimes.length} / {totalMatches}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {foundAnimes.length} × {pointsPerHit} pts = {hitsScore} pts
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5">
                  <p className="text-xs text-slate-400">Bonus Pleno</p>
                  <p
                    className={`text-xl font-extrabold mt-0.5 ${
                      isFullClear ? 'text-amber-300' : 'text-slate-600'
                    }`}
                  >
                    {isFullClear ? `+${plenoBonus} pts` : '0 pts'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isFullClear
                      ? '¡Colección completada!'
                      : 'Completa todos para +bonus'}
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-amber-500/35 rounded-2xl p-3.5">
                  <p className="text-xs text-slate-400">Total ronda</p>
                  <p className="text-2xl font-black text-amber-300 mt-0.5">
                    {score} pts
                  </p>
                  {!versus?.enabled && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      🏆 Récord: {currentBestScore} pts
                    </p>
                  )}
                </div>
              </div>

              {/* Cuadrícula de todas las soluciones válidas */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Todos los animes válidos ({totalMatches})
                  </p>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-emerald-300 font-semibold">
                      ● Acertados ({foundAnimes.length})
                    </span>
                    <span className="text-rose-300 font-semibold">
                      ● Faltaron ({totalMatches - foundAnimes.length})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {activeCombo.matches.map((anime) => {
                    const wasFound = foundIds.includes(anime.id)
                    const title = anime.title?.english || anime.title?.romaji
                    const year = getAnimeYear(anime)

                    return (
                      <div
                        key={anime.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                          wasFound
                            ? 'bg-emerald-950/35 border-emerald-500/50'
                            : 'bg-rose-950/20 border-rose-500/35 opacity-90'
                        }`}
                      >
                        <img
                          src={anime.coverImage?.large}
                          alt={title}
                          className="w-10 h-14 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white line-clamp-2">
                            {title}
                          </p>
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="text-[11px] text-slate-400">
                              {year || '—'}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                wasFound
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {wasFound ? '✓ Acertado' : 'Faltó'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Botón de siguiente acción */}
              <div className="text-center pt-2">
                {versus?.enabled ? (
                  <button
                    type="button"
                    onClick={handlePassTurn}
                    className="px-7 py-3 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                  >
                    Pasar turno a @{nextPlayer?.name} →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePullLever}
                    className="px-7 py-3 rounded-xl font-bold bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 transition cursor-pointer shadow-lg shadow-amber-500/20"
                  >
                    🎰 Tirar otra vez
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default SlotMachine