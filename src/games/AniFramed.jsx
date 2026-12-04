import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchGlobalAniFramedSession,
  fetchMultiplayerAniFramedSession,
  fetchUserAniFramedSession,
  preloadFrameImage,
} from '../services/aniFramedApi'

const FRAMED_STATS_KEY = 'aniframed_stats_by_key'
const MAX_ATTEMPTS = 5
const FRAME_POINTS = [100, 80, 60, 40, 20]

const PLAY_MODE_OPTIONS = [
  {
    id: 'normal',
    label: 'Normal',
    multiplier: 1,
    badgeText: '×1 pts',
    description: 'Puedes saltar al siguiente frame sin arriesgar nombre.',
    activeClass: 'bg-cyan-600 text-white',
  },
  {
    id: 'hardcore',
    label: 'Sin Saltos',
    multiplier: 1.5,
    badgeText: '×1.5 pts',
    description: 'Solo desbloqueas el siguiente frame enviando una respuesta.',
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

function createRound(roundsPool, excludeId = null) {
  const candidates = excludeId
    ? roundsPool.filter((item) => item.anilistId !== excludeId)
    : roundsPool
  const poolToPick = candidates.length > 0 ? candidates : roundsPool
  return poolToPick[Math.floor(Math.random() * poolToPick.length)]
}

function loadAniFramedSession(
  source,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (source === 'multi' && player1 && player2) {
    return fetchMultiplayerAniFramedSession(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchUserAniFramedSession(singlePlayer.name, includePlanning)
  }

  return fetchGlobalAniFramedSession()
}

function AniFramed({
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
  const [playMode, setPlayMode] = useState('normal')
  const [roundsPool, setRoundsPool] = useState([])
  const [searchCatalog, setSearchCatalog] = useState([])
  const [round, setRound] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [activeFrameIndex, setActiveFrameIndex] = useState(0)
  const [loadedUrl, setLoadedUrl] = useState(null)
  const [failedUrl, setFailedUrl] = useState(null)
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(FRAMED_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activePlayMode =
    PLAY_MODE_OPTIONS.find((opt) => opt.id === playMode) || PLAY_MODE_OPTIONS[0]
  const multiplier = activePlayMode.multiplier

  let statsKey = `global-${playMode}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}-${playMode}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}-${playMode}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadAniFramedSession(
      source,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((session) => {
        if (isCancelled) return
        const firstRound = createRound(session.roundsPool)
        setRoundsPool(session.roundsPool)
        setSearchCatalog(session.searchCatalog)
        setRound(firstRound)
        setAttempts([])
        setActiveFrameIndex(0)
        setLoadedUrl(null)
        setFailedUrl(null)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setError(null)
        setLoading(false)
        if (firstRound?.frames?.[1]) {
          preloadFrameImage(firstRound.frames[1])
        }
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los fotogramas')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [source, player1, player2, combineMode, includePlanning])

  function getModeLabel() {
    const modeSuffix = playMode === 'hardcore' ? 'Sin Saltos' : 'Normal'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${modeSuffix}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${modeSuffix}`
    }
    return `Global · ${modeSuffix}`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadAniFramedSession(
      source,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((session) => {
        const firstRound = createRound(session.roundsPool)
        setRoundsPool(session.roundsPool)
        setSearchCatalog(session.searchCatalog)
        setRound(firstRound)
        setAttempts([])
        setActiveFrameIndex(0)
        setLoadedUrl(null)
        setFailedUrl(null)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLoading(false)
        if (firstRound?.frames?.[1]) {
          preloadFrameImage(firstRound.frames[1])
        }
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los fotogramas')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setAttempts([])
    setActiveFrameIndex(0)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectPlayMode(newMode) {
    if (newMode === playMode || loading) return

    setPlayMode(newMode)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    if (roundsPool.length > 0) {
      const freshRound = createRound(roundsPool, round?.anilistId)
      setRound(freshRound)
      setAttempts([])
      setActiveFrameIndex(0)
      setLoadedUrl(null)
      setFailedUrl(null)
      setStatus('playing')
      if (freshRound?.frames?.[1]) {
        preloadFrameImage(freshRound.frames[1])
      }
    }
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(FRAMED_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleGuessAnime(anime) {
    if (status !== 'playing' || !round) return

    const guessedTitle =
      anime.title?.english || anime.title?.romaji || 'Anime desconocido'
    const isCorrect = anime.id === round.anilistId
    const newAttempts = [
      ...attempts,
      {
        id: anime.id,
        title: guessedTitle,
        correct: isCorrect,
        skipped: false,
      },
    ]

    setAttempts(newAttempts)

    if (isCorrect) {
      const basePoints = FRAME_POINTS[attempts.length] || 20
      const earnedPoints = Math.round(basePoints * multiplier)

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
          gameId: 'aniframed',
          modeLabel: getModeLabel(),
          score: nextScore,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: playMode,
            multiplier,
            lastAnime: round.title,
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
      const nextFrameIdx = newAttempts.length
      setActiveFrameIndex(nextFrameIdx)
      if (round.frames?.[nextFrameIdx + 1]) {
        preloadFrameImage(round.frames[nextFrameIdx + 1])
      }
    }
  }

  function handleSkipFrame() {
    if (status !== 'playing' || playMode === 'hardcore' || !round) return

    const newAttempts = [
      ...attempts,
      {
        id: `skip-${attempts.length}`,
        title: 'Frame saltado',
        correct: false,
        skipped: true,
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
      const nextFrameIdx = newAttempts.length
      setActiveFrameIndex(nextFrameIdx)
      if (round.frames?.[nextFrameIdx + 1]) {
        preloadFrameImage(round.frames[nextFrameIdx + 1])
      }
    }
  }

  function handleNewRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    const nextRound = createRound(roundsPool, round?.anilistId)
    setRound(nextRound)
    setAttempts([])
    setActiveFrameIndex(0)
    setLoadedUrl(null)
    setFailedUrl(null)
    setStatus('playing')

    if (nextRound?.frames?.[1]) {
      preloadFrameImage(nextRound.frames[1])
    }

    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isGameOver = status !== 'playing'
  const unlockedCount = isGameOver
    ? MAX_ATTEMPTS
    : Math.min(attempts.length + 1, MAX_ATTEMPTS)
  const safeFrameIndex = Math.min(activeFrameIndex, unlockedCount - 1)
  const currentFrameUrl = round?.frames?.[safeFrameIndex] || ''
  const isImageLoading = Boolean(
    currentFrameUrl &&
      loadedUrl !== currentFrameUrl &&
      failedUrl !== currentFrameUrl
  )
  const isImageFailed = Boolean(currentFrameUrl && failedUrl === currentFrameUrl)

  const currentAttemptIndex = Math.min(attempts.length, MAX_ATTEMPTS - 1)
  const potentialPoints = Math.round(
    (FRAME_POINTS[currentAttemptIndex] || 20) * multiplier
  )
  const wonPoints = Math.round(
    (FRAME_POINTS[Math.max(0, attempts.length - 1)] || 20) * multiplier
  )
  const guessedIds = attempts.filter((a) => !a.skipped).map((a) => a.id)

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            type="button"
            onClick={() => handleSelectSource('global')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              source === 'global'
                ? 'bg-cyan-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({roundsPool.length > 0 && source === 'global' ? `${roundsPool.length} animes` : 'Snapshot'})
          </button>

          <button
            type="button"
            onClick={() => handleSelectSource('user')}
            disabled={loading || !singlePlayer}
            title={
              singlePlayer
                ? `Jugar con animes de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-cyan-600 text-white cursor-pointer'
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
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'multi'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Modo:
          </span>
          {PLAY_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectPlayMode(opt.id)}
              disabled={loading}
              title={opt.description}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                playMode === opt.id
                  ? opt.activeClass
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {opt.label} <span className="opacity-80">({opt.badgeText})</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando fotogramas de AniFramed...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-cyan-500/30 text-sm">
              Frame{' '}
              <strong className="text-cyan-300">
                {safeFrameIndex + 1}/{MAX_ATTEMPTS}
              </strong>{' '}
              <span className="text-slate-500 text-xs">
                (Desbloqueados: {unlockedCount}/{MAX_ATTEMPTS})
              </span>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Valor actual:{' '}
              <strong className="text-lime-400">{potentialPoints} pts</strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-rose-300">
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
              Catálogo: {roundsPool.length} animes
            </div>
          </div>

          <div className="max-w-3xl mx-auto space-y-3">
            <div
              className={`relative w-full aspect-video rounded-2xl overflow-hidden border-2 bg-slate-950 shadow-2xl transition-colors ${
                status === 'won'
                  ? 'border-emerald-400 shadow-emerald-500/20'
                  : status === 'lost'
                    ? 'border-rose-500 shadow-rose-500/20'
                    : 'border-cyan-500/50'
              }`}
            >
              {isImageLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 z-10">
                  <span className="text-xs font-semibold text-cyan-300 animate-pulse">
                    Cargando fotograma {safeFrameIndex + 1}...
                  </span>
                </div>
              )}

              {isImageFailed ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-sm p-6 text-center">
                  <p>No se pudo cargar este fotograma desde TMDB.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Prueba con otro frame o salta al siguiente.
                  </p>
                </div>
              ) : (
                <img
                  key={currentFrameUrl}
                  src={currentFrameUrl}
                  alt={
                    isGameOver
                      ? `${round.title} - Frame ${safeFrameIndex + 1}`
                      : `Fotograma ${safeFrameIndex + 1}`
                  }
                  referrerPolicy="no-referrer"
                  onLoad={() => setLoadedUrl(currentFrameUrl)}
                  onError={() => setFailedUrl(currentFrameUrl)}
                  className="w-full h-full object-cover select-none pointer-events-none"
                />
              )}

              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700/80 text-xs font-bold text-cyan-300 backdrop-blur-xs">
                Frame {safeFrameIndex + 1} / {MAX_ATTEMPTS}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: MAX_ATTEMPTS }).map((_, idx) => {
                const isUnlocked = idx < unlockedCount
                const isActive = idx === safeFrameIndex
                const attempt = attempts[idx]

                let buttonStyle =
                  'bg-slate-900/70 border-slate-800 text-slate-500 cursor-not-allowed'
                if (isUnlocked) {
                  if (isActive) {
                    buttonStyle =
                      'bg-cyan-600 border-cyan-400 text-white shadow-md shadow-cyan-500/30 cursor-pointer'
                  } else if (attempt?.correct) {
                    buttonStyle =
                      'bg-emerald-500/20 border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer'
                  } else if (attempt) {
                    buttonStyle =
                      'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25 cursor-pointer'
                  } else {
                    buttonStyle =
                      'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer'
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => {
                      if (isUnlocked) setActiveFrameIndex(idx)
                    }}
                    className={`min-w-14 px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${buttonStyle}`}
                  >
                    {isUnlocked ? (
                      <>
                        <span>#{idx + 1}</span>
                        {attempt && (
                          <span>{attempt.correct ? '✓' : '✕'}</span>
                        )}
                      </>
                    ) : (
                      <>
                        <span>🔒</span>
                        <span>{idx + 1}</span>
                      </>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {attempts.length > 0 && (
            <div className="max-w-xl mx-auto flex flex-col gap-1.5">
              {attempts.map((attempt, idx) => (
                <div
                  key={`${attempt.id}-${idx}`}
                  className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-xs font-medium ${
                    attempt.correct
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : attempt.skipped
                        ? 'bg-slate-900/80 border-slate-800 text-slate-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  <span className="truncate">
                    <span className="text-slate-500 mr-2">#{idx + 1}</span>
                    {attempt.title}
                  </span>
                  <span className="ml-2 font-bold">
                    {attempt.correct ? '✓' : attempt.skipped ? '⏭️' : '✕'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {status === 'playing' ? (
            <SearchAutocomplete
              key={round?.anilistId}
              items={searchCatalog}
              guessedIds={guessedIds}
              mode="anime"
              theme="cyan"
              onSelect={handleGuessAnime}
              placeholder="Escribe el título del anime..."
              rightAction={
                playMode === 'normal' ? (
                  <button
                    type="button"
                    onClick={handleSkipFrame}
                    className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                  >
                    {attempts.length + 1 >= MAX_ATTEMPTS
                      ? '🏳️ Rendirse'
                      : '⏭️ Saltar frame'}
                  </button>
                ) : null
              }
            />
          ) : (
            <div
              className={`max-w-2xl mx-auto rounded-2xl p-5 border ${
                status === 'won'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-center gap-5">
                {round.coverImage && (
                  <img
                    src={round.coverImage}
                    alt={round.title}
                    className="w-24 sm:w-28 aspect-[2/3] object-cover rounded-xl border border-slate-700 shadow-lg shrink-0"
                  />
                )}

                <div className="flex-1 text-center sm:text-left">
                  <p className="text-xs uppercase tracking-wider text-slate-400">
                    El anime era
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                    {round.title}
                  </h2>
                  {round.secondaryTitle && (
                    <p className="text-xs text-cyan-300 mt-0.5">
                      {round.secondaryTitle}
                    </p>
                  )}

                  <p
                    className={`text-sm font-bold mt-3 ${
                      status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {status === 'won'
                      ? versus?.enabled
                        ? `¡@${activePlayer?.name} lo adivinó en el frame ${attempts.length}! (+${wonPoints} pts)`
                        : `¡Acertaste en el frame ${attempts.length}! (+${wonPoints} pts · Racha: ${runStreak} · Total: ${runScore} pts)`
                      : versus?.enabled
                        ? `¡Se agotaron los 5 frames! 0 pts para @${activePlayer?.name}.`
                        : `¡Se agotaron los 5 frames! Racha final de ${runStreak} ${
                            runStreak === 1 ? 'acierto' : 'aciertos'
                          } (${runScore} pts guardados).`}
                  </p>

                  <p className="text-xs text-slate-400 mt-1">
                    Puedes revisar los 5 fotogramas arriba antes de continuar.
                  </p>

                  <button
                    type="button"
                    onClick={handleNewRound}
                    className="mt-4 px-6 py-2.5 rounded-xl font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
                  >
                    {versus?.enabled
                      ? `Siguiente Anime (Turno de @${nextPlayer?.name}) →`
                      : status === 'won'
                        ? 'Continuar racha →'
                        : 'Siguiente Anime →'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AniFramed