import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const ANICARD_STATS_KEY = 'anicard_stats_by_source'
const MAX_ATTEMPTS = 10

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

const SOURCE_LABELS = {
  MANGA: 'Manga',
  LIGHT_NOVEL: 'Novela Ligera',
  ORIGINAL: 'Original',
  VISUAL_NOVEL: 'Visual Novel',
  VIDEO_GAME: 'Videojuego',
  WEB_NOVEL: 'Novela Web',
  NOVEL: 'Novela',
  DOUJINSHI: 'Doujinshi',
  ANIME: 'Anime',
  GAME: 'Juego',
  COMIC: 'Cómic',
  MULTIMEDIA_PROJECT: 'Proyecto Multimedia',
  PICTURE_BOOK: 'Libro Ilustrado',
  OTHER: 'Otro',
}

const SEASON_LABELS = {
  WINTER: 'Invierno',
  SPRING: 'Primavera',
  SUMMER: 'Verano',
  FALL: 'Otoño',
}

function JapanFlagIcon() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="w-6 h-4 rounded-[3px] shadow-sm inline-block shrink-0 border border-slate-700"
      aria-label="Japonés"
    >
      <rect width="24" height="16" fill="#ffffff" />
      <circle cx="12" cy="8" r="4.5" fill="#bc002d" />
    </svg>
  )
}

function UkFlagIcon() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="w-6 h-4 rounded-[3px] shadow-sm inline-block shrink-0 border border-slate-700"
      aria-label="Inglés"
    >
      <rect width="24" height="16" fill="#012169" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#ffffff" strokeWidth="3" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#c8102e" strokeWidth="1.4" />
      <path d="M12,0 V16 M0,8 H24" stroke="#ffffff" strokeWidth="5" />
      <path d="M12,0 V16 M0,8 H24" stroke="#c8102e" strokeWidth="3" />
    </svg>
  )
}

function getFirstLetter(text) {
  if (!text) return '—'
  const match = text.trim().match(/[A-Za-z0-9]/)
  return match ? match[0].toUpperCase() : text.trim().charAt(0).toUpperCase()
}

function formatSource(source) {
  if (!source) return 'Desconocida'
  return SOURCE_LABELS[source] || source
}

function formatSeason(season, year) {
  if (!season && !year) return 'Desconocida'
  if (!season) return String(year)
  const seasonName = SEASON_LABELS[season] || season
  return year ? `${seasonName} ${year}` : seasonName
}

function getThreeTags(anime) {
  const tagNames = (anime.tags || []).map((t) => t.name)
  const genreNames = anime.genres || []
  const combined = [...new Set([...tagNames, ...genreNames])]

  return {
    mainTag: combined[0] || 'Anime',
    secondTag: combined[1] || '—',
    thirdTag: combined[2] || '—',
  }
}

function pickRandomAnime(pool, excludeId = null) {
  const candidates = excludeId
    ? pool.filter((anime) => anime.id !== excludeId)
    : pool
  const index = Math.floor(Math.random() * candidates.length)
  return candidates[index]
}

function loadAniCardPool(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (source === 'multi' && player1 && player2) {
    return fetchMultiplayerAniCardPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchUserAniCardPool(singlePlayer.name, includePlanning)
  }

  return fetchAniCardPool(globalPages)
}

function ClueBox({ number, label, unlocked, highlight = false, children }) {
  return (
    <div
      className={`rounded-2xl p-4 border text-center flex flex-col justify-center min-h-24 transition-all ${
        unlocked
          ? highlight
            ? 'bg-lime-400/15 border-lime-400/60 shadow-lg shadow-lime-500/10'
            : 'bg-slate-900 border-purple-500/40 shadow-md'
          : 'bg-slate-900/40 border-slate-800/80 text-slate-600'
      }`}
    >
      <span
        className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${
          unlocked
            ? highlight
              ? 'text-lime-300'
              : 'text-purple-300/80'
            : 'text-slate-600'
        }`}
      >
        Pista {number} · {label}
      </span>

      {unlocked ? (
        <div>{children}</div>
      ) : (
        <div className="text-lg opacity-40">🔒</div>
      )}
    </div>
  )
}

function AniCard({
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
  const [pool, setPool] = useState([])
  const [secretAnime, setSecretAnime] = useState(null)
  const [revealedCount, setRevealedCount] = useState(1)
  const [attempts, setAttempts] = useState([])
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(ANICARD_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1

  let statsKey = `global-${difficulty}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadAniCardPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        setPool(data)
        setSecretAnime(pickRandomAnime(data))
        setRevealedCount(1)
        setAttempts([])
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de AniCard')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
  ])

  function getModeLabel() {
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'})`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name}`
    }
    return `Global (${activeDifficulty.shortLabel})`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadAniCardPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        setPool(data)
        setSecretAnime(pickRandomAnime(data))
        setRevealedCount(1)
        setAttempts([])
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de AniCard')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setRevealedCount(1)
    setAttempts([])
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setRevealedCount(1)
    setAttempts([])
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(ANICARD_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleGuessAnime(anime) {
    if (status !== 'playing' || !secretAnime) return

    const isCorrect = anime.id === secretAnime.id
    const newAttempts = [
      ...attempts,
      {
        id: anime.id,
        name: anime.title.romaji,
        correct: isCorrect,
      },
    ]

    setAttempts(newAttempts)

    if (isCorrect) {
      const earnedPoints = Math.round((110 - revealedCount * 10) * multiplier)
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
          gameId: 'anicard',
          modeLabel: getModeLabel(),
          score: nextScore,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
            lastAnime: secretAnime.title.romaji,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
      setStatus('won')
    } else if (newAttempts.length >= MAX_ATTEMPTS) {
      if (!versus?.enabled) {
        saveStats({
          ...stats,
          played: stats.played + 1,
          streak: 0,
        })
      }
      setStatus('lost')
    } else {
      setRevealedCount((prev) => prev + 1)
    }
  }

  function handleSkipClue() {
    if (status !== 'playing') return

    const newAttempts = [
      ...attempts,
      {
        id: `skip-${attempts.length}`,
        name: 'Pista saltada',
        correct: false,
      },
    ]

    setAttempts(newAttempts)

    if (newAttempts.length >= MAX_ATTEMPTS) {
      if (!versus?.enabled) {
        saveStats({
          ...stats,
          played: stats.played + 1,
          streak: 0,
        })
      }
      setStatus('lost')
    } else {
      setRevealedCount((prev) => prev + 1)
    }
  }

  function handleNewRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    setSecretAnime(pickRandomAnime(pool, secretAnime?.id))
    setRevealedCount(1)
    setAttempts([])
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isGameOver = status !== 'playing'
  const potentialPoints = Math.round((110 - revealedCount * 10) * multiplier)
  const guessedIds = attempts.map((a) => a.id)

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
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
          Cargando catálogo para AniCard...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-purple-500/30 text-sm">
              Pista{' '}
              <strong className="text-purple-300">
                {isGameOver ? MAX_ATTEMPTS : revealedCount}
              </strong>{' '}
              de {MAX_ATTEMPTS}
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Valor actual:{' '}
              <strong className="text-lime-400">{potentialPoints} pts</strong>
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
              Catálogo: {pool.length} animes
            </div>
          </div>

          {(() => {
            const { mainTag, secondTag, thirdTag } = getThreeTags(secretAnime)
            const studioName =
              secretAnime.studios?.nodes?.[0]?.name || 'Desconocido'
            const jpInitial = getFirstLetter(secretAnime.title.romaji)
            const enInitial = getFirstLetter(secretAnime.title.english)

            const isClueUnlocked = (clueNumber) =>
              isGameOver || revealedCount >= clueNumber

            const isImageUnlocked = isClueUnlocked(10)
            const shouldBlurImage =
              status === 'playing' && revealedCount === 10

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div
                  className={`lg:col-span-4 rounded-2xl border p-4 flex flex-col items-center justify-between transition-all ${
                    status === 'won'
                      ? 'bg-emerald-950/40 border-emerald-500 shadow-lg shadow-emerald-500/10'
                      : status === 'lost'
                        ? 'bg-rose-950/40 border-rose-500 shadow-lg shadow-rose-500/10'
                        : 'bg-slate-900 border-purple-500/30'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300/80 mb-3">
                    Pista 10 · Portada
                  </span>

                  <div className="w-full max-w-60 aspect-[2/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
                    {isImageUnlocked ? (
                      <img
                        src={secretAnime.coverImage.large}
                        alt={
                          isGameOver
                            ? secretAnime.title.romaji
                            : 'Portada oculta'
                        }
                        className={`w-full h-full object-cover transition-all duration-500 ${
                          shouldBlurImage
                            ? 'blur-xl scale-110'
                            : 'blur-0 scale-100'
                        }`}
                      />
                    ) : (
                      <div className="text-center p-4">
                        <p className="text-4xl mb-2 opacity-40">🔒</p>
                        <p className="text-xs text-slate-500">
                          Se revela (borrosa) en la pista 10
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 text-center min-h-12 flex flex-col justify-center">
                    {isGameOver ? (
                      <>
                        <p
                          className={`font-bold text-base ${
                            status === 'won'
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {secretAnime.title.romaji}
                        </p>
                        {secretAnime.title.english &&
                          secretAnime.title.english !==
                            secretAnime.title.romaji && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              {secretAnime.title.english}
                            </p>
                          )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">??? ??? ???</p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <ClueBox
                    number={1}
                    label="Empieza por"
                    unlocked={isClueUnlocked(1)}
                  >
                    <div className="flex justify-center items-center gap-5 text-xl font-extrabold">
                      <span
                        className="flex items-center gap-2"
                        title="Título japonés (Romaji)"
                      >
                        <JapanFlagIcon />
                        <span className="text-lime-400">{jpInitial}</span>
                      </span>
                      <span
                        className="flex items-center gap-2"
                        title="Título en inglés"
                      >
                        <UkFlagIcon />
                        <span className="text-lime-400">{enInitial}</span>
                      </span>
                    </div>
                  </ClueBox>

                  <ClueBox
                    number={2}
                    label="Fuente"
                    unlocked={isClueUnlocked(2)}
                  >
                    <p className="text-lg font-bold text-white">
                      {formatSource(secretAnime.source)}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={3}
                    label="Estudio"
                    unlocked={isClueUnlocked(3)}
                  >
                    <p className="text-base font-bold text-white line-clamp-2">
                      {studioName}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={4}
                    label="Puntuación AniList"
                    unlocked={isClueUnlocked(4)}
                  >
                    <p className="text-2xl font-extrabold text-lime-400">
                      {secretAnime.averageScore
                        ? `${secretAnime.averageScore} / 100`
                        : 'Sin nota'}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={5}
                    label="Popularidad AniList"
                    unlocked={isClueUnlocked(5)}
                  >
                    {secretAnime.popularityRank ? (
                      <>
                        <p className="text-2xl font-extrabold text-lime-400">
                          #{secretAnime.popularityRank}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {secretAnime.popularity.toLocaleString('es-ES')}{' '}
                          usuarios
                        </p>
                      </>
                    ) : (
                      <p className="text-lg font-extrabold text-lime-400">
                        {secretAnime.popularity.toLocaleString('es-ES')}{' '}
                        usuarios
                      </p>
                    )}
                  </ClueBox>

                  <ClueBox
                    number={6}
                    label="Temporada"
                    unlocked={isClueUnlocked(6)}
                  >
                    <p className="text-lg font-bold text-amber-300">
                      {formatSeason(secretAnime.season, secretAnime.seasonYear)}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={7}
                    label="Etiqueta 3"
                    unlocked={isClueUnlocked(7)}
                    highlight={true}
                  >
                    <p className="text-base font-bold text-lime-200">
                      {thirdTag}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={8}
                    label="Etiqueta 2"
                    unlocked={isClueUnlocked(8)}
                    highlight={true}
                  >
                    <p className="text-base font-bold text-lime-200">
                      {secondTag}
                    </p>
                  </ClueBox>

                  <ClueBox
                    number={9}
                    label="Etiqueta Principal"
                    unlocked={isClueUnlocked(9)}
                    highlight={true}
                  >
                    <p className="text-base font-extrabold text-lime-300">
                      ★ {mainTag}
                    </p>
                  </ClueBox>
                </div>
              </div>
            )
          })()}

          <div className="flex flex-col items-center gap-2">
            <div className="flex gap-2">
              {Array.from({ length: MAX_ATTEMPTS }).map((_, index) => {
                const attempt = attempts[index]
                return (
                  <span
                    key={index}
                    title={attempt ? attempt.name : `Intento ${index + 1}`}
                    className={`w-4 h-4 rounded-full border transition-all ${
                      !attempt
                        ? 'bg-slate-800 border-slate-700'
                        : attempt.correct
                          ? 'bg-emerald-500 border-emerald-300 shadow-sm shadow-emerald-500/60'
                          : 'bg-rose-500 border-rose-300 shadow-sm shadow-rose-500/40'
                    }`}
                  />
                )
              })}
            </div>

            {attempts.some((a) => !a.correct) && (
              <p className="text-xs text-slate-400 text-center max-w-2xl">
                Fallaste con:{' '}
                <span className="text-rose-400">
                  {attempts
                    .filter((a) => !a.correct)
                    .map((a) => a.name)
                    .join(', ')}
                </span>
              </p>
            )}
          </div>

          {status === 'playing' ? (
            <SearchAutocomplete
              key={secretAnime?.id}
              items={pool}
              guessedIds={guessedIds}
              mode="anime"
              theme="purple"
              onSelect={handleGuessAnime}
              placeholder={
                source === 'multi'
                  ? `Busca entre los animes de @${player1?.name} y @${player2?.name}...`
                  : source === 'user'
                    ? `Busca un anime de la lista de @${singlePlayer?.name}...`
                    : `Escribe el nombre de un anime (${activeDifficulty.shortLabel})...`
              }
              rightAction={
                <button
                  type="button"
                  onClick={handleSkipClue}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  Saltar pista
                </button>
              }
            />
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
                    ? `¡@${activePlayer?.name} acertó en ${attempts.length} ${
                        attempts.length === 1 ? 'intento' : 'intentos'
                      }! (+${potentialPoints} pts)`
                    : `¡Acertaste! Racha: ${runStreak} (${runScore} pts)`
                  : versus?.enabled
                    ? `¡Se acabaron las 10 pistas! 0 pts para @${activePlayer?.name}.`
                    : `¡Se acabaron las 10 pistas! Racha final de ${runStreak} ${
                        runStreak === 1 ? 'acierto' : 'aciertos'
                      } (${runScore} pts guardados).`}
              </p>
              <p className="text-sm text-slate-300 mb-4">
                El anime era{' '}
                <strong className="text-white">
                  {secretAnime.title.romaji}
                </strong>
              </p>
              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer"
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

export default AniCard