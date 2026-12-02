import { useCallback, useEffect, useState } from 'react'
import {
  fetchHigherOrLowerPool,
  fetchMultiplayerAnimePool,
  fetchMultiplayerCharactersPool,
  fetchUserAnimeList,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const HANGMAN_STATS_KEY = 'hangman_stats_by_key'
const MAX_LIVES = 5
const POINTS_PER_REMAINING_LIFE = 10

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

const DEFAULT_STATS = {
  played: 0,
  won: 0,
  streak: 0,
  bestStreak: 0,
  totalScore: 0,
}

const KEYBOARD_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
]

function normalizeText(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
}

function isGuessableChar(char) {
  return /^[A-Z0-9]$/.test(char)
}

function pickRandomTarget(pool, excludeId = null) {
  const validItems = pool.filter((item) =>
    normalizeText(item.name)
      .split('')
      .some((char) => isGuessableChar(char))
  )

  const candidates = excludeId
    ? validItems.filter((item) => item.id !== excludeId)
    : validItems

  const sourceList = candidates.length > 0 ? candidates : validItems
  const index = Math.floor(Math.random() * sourceList.length)
  return sourceList[index]
}

function loadHangmanPool(
  source,
  mode,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (source === 'multi' && player1 && player2) {
    return mode === 'characters'
      ? fetchMultiplayerCharactersPool(
          player1.name,
          player2.name,
          combineMode,
          includePlanning
        )
      : fetchMultiplayerAnimePool(
          player1.name,
          player2.name,
          combineMode,
          includePlanning
        )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return mode === 'characters'
      ? fetchUserCharactersPool(singlePlayer.name, includePlanning)
      : fetchUserAnimeList(singlePlayer.name, includePlanning)
  }

  return fetchHigherOrLowerPool(mode, globalPages)
}

function HangmanDrawing({ wrongCount }) {
  return (
    <svg
      viewBox="0 0 200 180"
      className="w-44 h-40 mx-auto"
      aria-label={`Dibujo del ahorcado (${wrongCount} de ${MAX_LIVES} fallos)`}
    >
      <line
        x1="20"
        y1="165"
        x2="120"
        y2="165"
        stroke="#475569"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="55"
        y1="165"
        x2="55"
        y2="20"
        stroke="#475569"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="55"
        y1="20"
        x2="135"
        y2="20"
        stroke="#475569"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="135"
        y1="20"
        x2="135"
        y2="40"
        stroke="#475569"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {wrongCount >= 1 && (
        <circle
          cx="135"
          cy="56"
          r="16"
          fill="none"
          stroke={wrongCount >= MAX_LIVES ? '#fb7185' : '#e2e8f0'}
          strokeWidth="4"
        />
      )}

      {wrongCount >= 2 && (
        <line
          x1="135"
          y1="72"
          x2="135"
          y2="118"
          stroke={wrongCount >= MAX_LIVES ? '#fb7185' : '#e2e8f0'}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}

      {wrongCount >= 3 && (
        <>
          <line
            x1="135"
            y1="82"
            x2="112"
            y2="102"
            stroke={wrongCount >= MAX_LIVES ? '#fb7185' : '#e2e8f0'}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="135"
            y1="82"
            x2="158"
            y2="102"
            stroke={wrongCount >= MAX_LIVES ? '#fb7185' : '#e2e8f0'}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}

      {wrongCount >= 4 && (
        <line
          x1="135"
          y1="118"
          x2="115"
          y2="148"
          stroke={wrongCount >= MAX_LIVES ? '#fb7185' : '#e2e8f0'}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}

      {wrongCount >= 5 && (
        <>
          <line
            x1="135"
            y1="118"
            x2="155"
            y2="148"
            stroke="#fb7185"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="127"
            y1="51"
            x2="132"
            y2="56"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="132"
            y1="51"
            x2="127"
            y2="56"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="138"
            y1="51"
            x2="143"
            y2="56"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="143"
            y1="51"
            x2="138"
            y2="56"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}

function Hangman({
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
  const [mode, setMode] = useState('characters')
  const [pool, setPool] = useState([])
  const [targetItem, setTargetItem] = useState(null)
  const [guessedChars, setGuessedChars] = useState([])
  const [wrongGuesses, setWrongGuesses] = useState(0)
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [imageHintUsed, setImageHintUsed] = useState(false)
  const [animeHintUsed, setAnimeHintUsed] = useState(false)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(HANGMAN_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1
  const pointsPerLife = Math.round(POINTS_PER_REMAINING_LIFE * multiplier)

  let statsKey = `global-${difficulty}-${mode}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}-${mode}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}-${mode}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  const saveStats = useCallback(
    (updatedStats) => {
      const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
      setStatsByKey(nextStatsByKey)
      localStorage.setItem(HANGMAN_STATS_KEY, JSON.stringify(nextStatsByKey))
    },
    [statsByKey, statsKey]
  )

  useEffect(() => {
    let isCancelled = false

    loadHangmanPool(
      source,
      mode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        setPool(data)
        setTargetItem(pickRandomTarget(data))
        setGuessedChars([])
        setWrongGuesses(0)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setImageHintUsed(false)
        setAnimeHintUsed(false)
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    mode,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
  ])

  const getModeLabel = useCallback(() => {
    const modeName = mode === 'animes' ? 'Animes' : 'Personajes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${modeName}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${modeName}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${modeName}`
  }, [source, activeDifficulty.shortLabel, mode, combineMode, singlePlayer])

  const handleGuessChar = useCallback(
    async (rawChar) => {
      if (status !== 'playing' || !targetItem) return

      const char = rawChar.toUpperCase()
      if (!isGuessableChar(char) || guessedChars.includes(char)) return

      const normalizedTarget = normalizeText(targetItem.name)
      const targetLetters = [
        ...new Set(normalizedTarget.split('').filter((c) => isGuessableChar(c))),
      ]

      const nextGuessed = [...guessedChars, char]
      setGuessedChars(nextGuessed)

      if (targetLetters.includes(char)) {
        const allFound = targetLetters.every((letter) =>
          nextGuessed.includes(letter)
        )
        if (allFound) {
          const livesRemaining = MAX_LIVES - wrongGuesses
          const earnedPoints = Math.round(
            livesRemaining * POINTS_PER_REMAINING_LIFE * multiplier
          )

          if (versus?.enabled) {
            versus.onAwardPoints(versus.currentTurn, earnedPoints)
          } else {
            const nextStreak = runStreak + 1
            const nextScore = runScore + earnedPoints
            setRunStreak(nextStreak)
            setRunScore(nextScore)

            saveStats({
              played: stats.played + 1,
              won: stats.won + 1,
              streak: nextStreak,
              bestStreak: Math.max(stats.bestStreak, nextStreak),
              totalScore: stats.totalScore + earnedPoints,
            })

            const newRowId = await onSaveScore?.({
              rowId: scoreRowId,
              gameId: 'hangman',
              modeLabel: getModeLabel(),
              score: nextScore,
              details: {
                streak: nextStreak,
                correct: nextStreak,
                difficulty: source === 'global' ? difficulty : 'list',
                multiplier,
                lastTarget: targetItem.name,
              },
            })
            if (newRowId) setScoreRowId(newRowId)
          }
          setStatus('won')
        }
      } else {
        const nextWrong = wrongGuesses + 1
        setWrongGuesses(nextWrong)
        if (nextWrong >= MAX_LIVES) {
          if (!versus?.enabled) {
            saveStats({
              ...stats,
              played: stats.played + 1,
              streak: 0,
            })
          }
          setStatus('lost')
        }
      }
    },
    [
      status,
      targetItem,
      guessedChars,
      wrongGuesses,
      runStreak,
      runScore,
      scoreRowId,
      stats,
      saveStats,
      versus,
      onSaveScore,
      getModeLabel,
      multiplier,
      source,
      difficulty,
    ]
  )

  useEffect(() => {
    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      const key = event.key.toUpperCase()
      if (isGuessableChar(key)) {
        handleGuessChar(key)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleGuessChar])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadHangmanPool(
      source,
      mode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        setPool(data)
        setTargetItem(pickRandomTarget(data))
        setGuessedChars([])
        setWrongGuesses(0)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setImageHintUsed(false)
        setAnimeHintUsed(false)
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setGuessedChars([])
    setWrongGuesses(0)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setImageHintUsed(false)
    setAnimeHintUsed(false)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setGuessedChars([])
    setWrongGuesses(0)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setImageHintUsed(false)
    setAnimeHintUsed(false)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return

    setLoading(true)
    setError(null)
    setGuessedChars([])
    setWrongGuesses(0)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setImageHintUsed(false)
    setAnimeHintUsed(false)
    setStatus('playing')
    setMode(newMode)
  }

  async function handleRevealLetterHint() {
    if (status !== 'playing' || !targetItem || wrongGuesses >= MAX_LIVES - 1) {
      return
    }

    const normalizedTarget = normalizeText(targetItem.name)
    const missingLetters = [
      ...new Set(
        normalizedTarget
          .split('')
          .filter((c) => isGuessableChar(c) && !guessedChars.includes(c))
      ),
    ]

    if (missingLetters.length === 0) return

    const randomLetter =
      missingLetters[Math.floor(Math.random() * missingLetters.length)]
    const nextGuessed = [...guessedChars, randomLetter]
    const nextWrong = wrongGuesses + 1

    setGuessedChars(nextGuessed)
    setWrongGuesses(nextWrong)

    const allTargetLetters = [
      ...new Set(normalizedTarget.split('').filter((c) => isGuessableChar(c))),
    ]
    const allFound = allTargetLetters.every((letter) =>
      nextGuessed.includes(letter)
    )

    if (allFound) {
      const livesRemaining = MAX_LIVES - nextWrong
      const earnedPoints = Math.round(
        livesRemaining * POINTS_PER_REMAINING_LIFE * multiplier
      )

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, earnedPoints)
      } else {
        const nextStreak = runStreak + 1
        const nextScore = runScore + earnedPoints
        setRunStreak(nextStreak)
        setRunScore(nextScore)

        saveStats({
          played: stats.played + 1,
          won: stats.won + 1,
          streak: nextStreak,
          bestStreak: Math.max(stats.bestStreak, nextStreak),
          totalScore: stats.totalScore + earnedPoints,
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'hangman',
          modeLabel: getModeLabel(),
          score: nextScore,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
            lastTarget: targetItem.name,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
      setStatus('won')
    }
  }

  function handleRevealImageHint() {
    if (
      status !== 'playing' ||
      imageHintUsed ||
      wrongGuesses >= MAX_LIVES - 1
    ) {
      return
    }
    setImageHintUsed(true)
    setWrongGuesses((prev) => prev + 1)
  }

  function handleRevealAnimeHint() {
    if (
      status !== 'playing' ||
      mode !== 'characters' ||
      !targetItem?.subtitle ||
      animeHintUsed ||
      wrongGuesses >= MAX_LIVES - 1
    ) {
      return
    }
    setAnimeHintUsed(true)
    setWrongGuesses((prev) => prev + 1)
  }

  function handleNewRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    setTargetItem(pickRandomTarget(pool, targetItem?.id))
    setGuessedChars([])
    setWrongGuesses(0)
    setImageHintUsed(false)
    setAnimeHintUsed(false)
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const livesLeft = MAX_LIVES - wrongGuesses
  const earnedRoundPoints = livesLeft * pointsPerLife
  const isGameOver = status !== 'playing'

  const normalizedTarget = targetItem ? normalizeText(targetItem.name) : ''
  const targetLetters = normalizedTarget
    ? [...new Set(normalizedTarget.split('').filter((c) => isGuessableChar(c)))]
    : []

  const words = targetItem ? targetItem.name.split(' ') : []

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Origen:
            </span>
            <button
              onClick={() => handleSelectSource('global')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'global'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🌍 Global ({activeDifficulty.shortLabel})
            </button>
            <button
              onClick={() => handleSelectSource('user')}
              disabled={loading || !singlePlayer}
              title={
                singlePlayer
                  ? `Jugar con la lista de ${singlePlayer.name}`
                  : 'Conecta un usuario de AniList arriba primero'
              }
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                !singlePlayer
                  ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                  : source === 'user'
                    ? 'bg-emerald-600 text-white cursor-pointer'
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
                onClick={() => handleSelectSource('multi')}
                disabled={loading}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  source === 'multi'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                👥 J1 + J2 (
                {combineMode === 'common' ? 'En común' : 'Cualquiera'})
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Modo:
            </span>
            <button
              onClick={() => handleSelectMode('characters')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                mode === 'characters'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👤 Personajes
            </button>
            <button
              onClick={() => handleSelectMode('animes')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                mode === 'animes'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🎬 Animes
            </button>
          </div>
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectDifficulty(opt.id)}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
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

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando {mode === 'animes' ? 'animes' : 'personajes'}...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{error}</p>
          <button
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-rose-500/30 text-sm flex items-center gap-2">
              <span className="text-slate-300">Vidas:</span>
              <span className="tracking-widest">
                {Array.from({ length: MAX_LIVES }).map((_, i) =>
                  i < livesLeft ? '❤️' : '🖤'
                )}
              </span>
              <strong className="text-rose-400">({livesLeft}/5)</strong>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Valor actual:{' '}
              <strong className="text-lime-400">
                {earnedRoundPoints} pts
              </strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{multiplier})
                </span>
              )}
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  Racha actual:{' '}
                  <strong className="text-emerald-400">
                    {runStreak} {runStreak === 1 ? 'acierto' : 'aciertos'}
                  </strong>{' '}
                  <span className="text-xs text-slate-400">
                    ({runScore} pts)
                  </span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  🏆 Mejor racha:{' '}
                  <strong className="text-amber-400">
                    {stats.bestStreak}
                  </strong>
                </div>
              </>
            )}

            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
              Catálogo: {pool.length}{' '}
              {mode === 'animes' ? 'animes' : 'personajes'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col items-center justify-center">
              <HangmanDrawing wrongCount={wrongGuesses} />
              <p className="text-xs text-slate-400 mt-2">
                {mode === 'animes'
                  ? 'Adivina el título del anime'
                  : 'Adivina el nombre del personaje'}
              </p>
              {mode === 'characters' &&
                targetItem.subtitle &&
                (isGameOver || animeHintUsed) && (
                  <p className="text-xs font-semibold text-emerald-300 mt-2 text-center bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-lg">
                    🎬 Anime: {targetItem.subtitle}
                  </p>
                )}
            </div>

            <div
              className={`rounded-2xl border p-5 flex flex-col items-center justify-center transition-all ${
                status === 'won'
                  ? 'bg-emerald-950/30 border-emerald-500/60'
                  : status === 'lost'
                    ? 'bg-rose-950/30 border-rose-500/60'
                    : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="w-40 aspect-[2/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                {isGameOver || imageHintUsed ? (
                  <img
                    src={targetItem.image}
                    alt={isGameOver ? targetItem.name : 'Imagen borrosa'}
                    className={`w-full h-full object-cover ${
                      mode === 'animes' ? 'object-center' : 'object-top'
                    } transition-all duration-500 ${
                      !isGameOver && imageHintUsed
                        ? 'blur-lg scale-110'
                        : 'blur-0 scale-100'
                    }`}
                  />
                ) : (
                  <div className="text-center p-4">
                    <p className="text-3xl mb-2 opacity-40">❓</p>
                    <p className="text-xs text-slate-500">
                      Imagen oculta hasta ganar, perder o usar pista
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-wrap justify-center gap-x-6 gap-y-4">
            {words.map((word, wordIdx) => (
              <div
                key={wordIdx}
                className="flex flex-wrap justify-center gap-1.5"
              >
                {word.split('').map((originalChar, charIdx) => {
                  const normalizedChar = normalizeText(originalChar)
                  const guessable = isGuessableChar(normalizedChar)
                  const revealed =
                    !guessable ||
                    isGameOver ||
                    guessedChars.includes(normalizedChar)

                  const isMissedAtLoss =
                    status === 'lost' &&
                    guessable &&
                    !guessedChars.includes(normalizedChar)

                  return (
                    <span
                      key={charIdx}
                      className={`min-w-7 sm:min-w-9 h-10 sm:h-11 px-1 flex items-center justify-center font-bold text-lg sm:text-xl rounded-lg border-b-2 transition-all ${
                        !guessable
                          ? 'text-slate-300 border-transparent min-w-4'
                          : isMissedAtLoss
                            ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                            : revealed
                              ? 'bg-slate-800 border-emerald-400 text-white'
                              : 'bg-slate-950 border-slate-600 text-transparent'
                      }`}
                    >
                      {revealed ? originalChar : '_'}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>

          {status === 'playing' ? (
            <>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  onClick={handleRevealLetterHint}
                  disabled={livesLeft <= 1}
                  title={
                    livesLeft <= 1
                      ? 'Necesitas al menos 2 vidas para usar una pista'
                      : 'Revela una letra al azar a cambio de 1 vida'
                  }
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-amber-300 border border-amber-500/30 transition cursor-pointer"
                >
                  💡 Revelar letra (-1 vida)
                </button>
                <button
                  onClick={handleRevealImageHint}
                  disabled={imageHintUsed || livesLeft <= 1}
                  title={
                    imageHintUsed
                      ? 'Ya usaste la pista de imagen'
                      : livesLeft <= 1
                        ? 'Necesitas al menos 2 vidas para usar una pista'
                        : 'Muestra la imagen borrosa a cambio de 1 vida'
                  }
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-indigo-300 border border-indigo-500/30 transition cursor-pointer"
                >
                  🖼️ Imagen borrosa (-1 vida)
                </button>
                {mode === 'characters' && (
                  <button
                    onClick={handleRevealAnimeHint}
                    disabled={
                      !targetItem?.subtitle || animeHintUsed || livesLeft <= 1
                    }
                    title={
                      !targetItem?.subtitle
                        ? 'Este personaje no tiene anime asociado en AniList'
                        : animeHintUsed
                          ? 'Ya sabes de qué anime es'
                          : livesLeft <= 1
                            ? 'Necesitas al menos 2 vidas para usar una pista'
                            : 'Muestra de qué anime es a cambio de 1 vida'
                    }
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                  >
                    🎬 Saber anime (-1 vida)
                  </button>
                )}
              </div>

              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2 max-w-2xl mx-auto">
                {KEYBOARD_ROWS.map((row, rowIndex) => (
                  <div
                    key={rowIndex}
                    className="flex justify-center gap-1 sm:gap-1.5"
                  >
                    {row.map((keyChar) => {
                      const alreadyGuessed = guessedChars.includes(keyChar)
                      const isHit =
                        alreadyGuessed && targetLetters.includes(keyChar)

                      return (
                        <button
                          key={keyChar}
                          onClick={() => handleGuessChar(keyChar)}
                          disabled={alreadyGuessed}
                          className={`w-8 sm:w-10 h-10 sm:h-11 rounded-lg font-bold text-sm border transition ${
                            !alreadyGuessed
                              ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white cursor-pointer'
                              : isHit
                                ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-300 cursor-default'
                                : 'bg-rose-950/40 border-rose-800/40 text-rose-400/40 cursor-default'
                          }`}
                        >
                          {keyChar}
                        </button>
                      )
                    })}
                  </div>
                ))}
                <p className="text-center text-[11px] text-slate-500 pt-1">
                  Consejo: también puedes escribir directamente con tu teclado
                </p>
              </div>
            </>
          ) : (
            <div
              className={`max-w-xl mx-auto rounded-2xl p-5 text-center border ${
                status === 'won'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <p
                className={`text-lg font-bold mb-1 ${
                  status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {status === 'won'
                  ? versus?.enabled
                    ? `¡@${activePlayer?.name} acertó con ${livesLeft} ${
                        livesLeft === 1 ? 'vida' : 'vidas'
                      }! (+${earnedRoundPoints} pts)`
                    : `¡Salvado! Racha: ${runStreak} (${runScore} pts)`
                  : versus?.enabled
                    ? `¡Oh no! 0 pts para @${activePlayer?.name}.`
                    : `¡Oh no! Fin de la racha de ${runStreak} ${
                        runStreak === 1 ? 'acierto' : 'aciertos'
                      } (${runScore} pts guardados).`}
              </p>
              <p className="text-sm text-slate-300">
                La respuesta era{' '}
                <strong className="text-white">{targetItem.name}</strong>
              </p>
              {mode === 'characters' && targetItem.subtitle && (
                <p className="text-xs text-slate-400 mt-1">
                  Anime:{' '}
                  <strong className="text-emerald-300">
                    {targetItem.subtitle}
                  </strong>
                </p>
              )}
              <button
                onClick={handleNewRound}
                className="mt-4 px-6 py-2.5 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : status === 'won'
                    ? 'Continuar racha →'
                    : 'Empezar nueva racha →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default Hangman