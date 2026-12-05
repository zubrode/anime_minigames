import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchHigherOrLowerPool,
  fetchMultiplayerAniCardPool,
  fetchMultiplayerCharactersPool,
  fetchUserAniCardPool,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const ZOOM_STATS_KEY = 'zoom_out_stats_by_key'
const MAX_ATTEMPTS = 6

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

const ZOOM_LEVELS = [
  { scale: 5.5, blur: 14 },
  { scale: 4.0, blur: 10 },
  { scale: 2.9, blur: 7 },
  { scale: 2.1, blur: 4 },
  { scale: 1.45, blur: 2 },
  { scale: 1.0, blur: 0 },
]

const DEFAULT_STATS = {
  played: 0,
  won: 0,
  streak: 0,
  bestStreak: 0,
  totalScore: 0,
}

function getItemImage(item, mode) {
  if (!item) return ''
  return mode === 'animes' ? item.coverImage?.large || '' : item.image || ''
}

function getItemName(item, mode) {
  if (!item) return ''
  if (mode === 'animes') {
    return item.title?.english || item.title?.romaji || 'Anime'
  }
  return item.name || ''
}

function getItemSubtitle(item, mode) {
  if (!item) return null
  if (mode === 'animes') {
    if (
      item.title?.english &&
      item.title?.romaji &&
      item.title.english !== item.title.romaji
    ) {
      return item.title.romaji
    }
    return item.studios?.nodes?.[0]?.name || null
  }
  return item.subtitle || null
}

function createRound(pool, mode, excludeId = null) {
  const withImages = pool.filter((item) => Boolean(getItemImage(item, mode)))
  const basePool = withImages.length > 0 ? withImages : pool
  const candidates = excludeId
    ? basePool.filter((item) => item.id !== excludeId)
    : basePool
  const sourceList = candidates.length > 0 ? candidates : basePool
  const target = sourceList[Math.floor(Math.random() * sourceList.length)]

  const focalPoint =
    mode === 'animes'
      ? {
          x: 25 + Math.floor(Math.random() * 51),
          y: 25 + Math.floor(Math.random() * 51),
        }
      : {
          x: 35 + Math.floor(Math.random() * 31),
          y: 20 + Math.floor(Math.random() * 31),
        }

  return { target, focalPoint }
}

function loadZoomOutPool(
  source,
  mode,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (mode === 'animes') {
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

  if (source === 'multi' && player1 && player2) {
    return fetchMultiplayerCharactersPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchUserCharactersPool(singlePlayer.name, includePlanning)
  }

  return fetchHigherOrLowerPool('characters', globalPages)
}

function ZoomOut({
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
  const [mode, setMode] = useState('characters')
  const [difficulty, setDifficulty] = useState('top500')
  const [pool, setPool] = useState([])
  const [round, setRound] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(ZOOM_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1

  const modeSuffix = mode === 'animes' ? '-animes' : ''
  let statsKey = `global-${difficulty}${modeSuffix}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}${modeSuffix}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}${modeSuffix}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadZoomOutPool(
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
        setRound(createRound(data, mode))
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
        setError(
          err.message ||
            (mode === 'animes'
              ? 'No se pudieron cargar los animes'
              : 'No se pudieron cargar los personajes')
        )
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

  function getModeLabel() {
    const typeText = mode === 'animes' ? 'Animes' : 'Personajes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${typeText}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${typeText}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${typeText}`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadZoomOutPool(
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
        setRound(createRound(data, mode))
        setAttempts([])
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(
          err.message ||
            (mode === 'animes'
              ? 'No se pudieron cargar los animes'
              : 'No se pudieron cargar los personajes')
        )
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
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return

    setLoading(true)
    setError(null)
    setAttempts([])
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setMode(newMode)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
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
    localStorage.setItem(ZOOM_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleGuess(selectedItem) {
    if (status !== 'playing' || !round?.target) return

    const guessedName = getItemName(selectedItem, mode)
    const targetName = getItemName(round.target, mode)
    const isCorrect = selectedItem.id === round.target.id

    const newAttempts = [
      ...attempts,
      {
        id: selectedItem.id,
        name: guessedName,
        correct: isCorrect,
      },
    ]

    setAttempts(newAttempts)

    if (isCorrect) {
      const earnedPoints = Math.round(
        (MAX_ATTEMPTS - attempts.length) * 10 * multiplier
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
          gameId: 'zoom-out',
          modeLabel: getModeLabel(),
          score: nextScore,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            mode,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
            lastTarget: targetName,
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
    }
  }

  function handleZoomOutStep() {
    if (status !== 'playing') return

    const newAttempts = [
      ...attempts,
      {
        id: `skip-${attempts.length}`,
        name: 'Zoom alejado',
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
    }
  }

  function handleNewRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    setRound(createRound(pool, mode, round?.target?.id))
    setAttempts([])
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isGameOver = status !== 'playing'
  const currentLevelIndex = Math.min(attempts.length, MAX_ATTEMPTS - 1)
  const currentZoom = isGameOver
    ? { scale: 1.0, blur: 0 }
    : ZOOM_LEVELS[currentLevelIndex]

  const potentialPoints = Math.round(
    (MAX_ATTEMPTS - currentLevelIndex) * 10 * multiplier
  )
  const wonPoints = Math.round(
    (MAX_ATTEMPTS - (attempts.length - 1)) * 10 * multiplier
  )
  const guessedIds = attempts.map((a) => a.id)

  const targetImage = getItemImage(round?.target, mode)
  const targetName = getItemName(round?.target, mode)
  const targetSubtitle = getItemSubtitle(round?.target, mode)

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
                ? `Jugar con ${mode === 'animes' ? 'animes' : 'personajes'} de ${singlePlayer.name}`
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

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Categoría:
          </span>
          <button
            onClick={() => handleSelectMode('characters')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'characters'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🧑‍🎤 Personajes
          </button>
          <button
            onClick={() => handleSelectMode('animes')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'animes'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🎬 Animes (Portadas)
          </button>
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
          {mode === 'animes'
            ? 'Cargando portadas para Zoom Out...'
            : 'Cargando personajes para Zoom Out...'}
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-teal-500/30 text-sm">
              Zoom{' '}
              <strong className="text-teal-300">
                {isGameOver ? '1.0x' : `${currentZoom.scale}x`}
              </strong>{' '}
              <span className="text-slate-500 text-xs">
                (Intento {Math.min(attempts.length + 1, MAX_ATTEMPTS)}/
                {MAX_ATTEMPTS})
              </span>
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
              Catálogo: {pool.length}{' '}
              {mode === 'animes' ? 'animes' : 'personajes'}
            </div>
          </div>

          <div className="flex flex-col items-center">
            <div
              className={`w-72 sm:w-80 aspect-[3/4] rounded-2xl overflow-hidden border-2 bg-slate-900 shadow-2xl transition-colors ${
                status === 'won'
                  ? 'border-emerald-400 shadow-emerald-500/20'
                  : status === 'lost'
                    ? 'border-rose-500 shadow-rose-500/20'
                    : 'border-teal-500/50'
              }`}
            >
              <img
                src={targetImage}
                alt={
                  isGameOver
                    ? targetName
                    : mode === 'animes'
                      ? 'Portada de anime ampliada'
                      : 'Personaje ampliado'
                }
                style={{
                  transform: `scale(${currentZoom.scale})`,
                  transformOrigin: `${round.focalPoint.x}% ${round.focalPoint.y}%`,
                  filter: `blur(${currentZoom.blur}px)`,
                }}
                className={`w-full h-full object-cover ${
                  mode === 'animes' ? 'object-center' : 'object-top'
                } transition-all duration-500 ease-out select-none pointer-events-none`}
              />
            </div>

            {isGameOver && (
              <div className="mt-4 text-center">
                <h2 className="text-2xl font-extrabold text-white">
                  {targetName}
                </h2>
                {targetSubtitle && (
                  <p className="text-sm text-teal-300 mt-0.5">
                    {targetSubtitle}
                  </p>
                )}
              </div>
            )}
          </div>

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
              <p className="text-xs text-slate-400 text-center max-w-xl">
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
              key={`${mode}-${round?.target?.id}`}
              items={pool}
              guessedIds={guessedIds}
              mode={mode === 'animes' ? 'anime' : 'character'}
              theme="teal"
              onSelect={handleGuess}
              placeholder={
                mode === 'animes'
                  ? source === 'global'
                    ? `Escribe el título del anime (${activeDifficulty.shortLabel})...`
                    : 'Escribe el título del anime...'
                  : source === 'global'
                    ? `Escribe el nombre del personaje (${activeDifficulty.shortLabel})...`
                    : 'Escribe el nombre del personaje...'
              }
              rightAction={
                <button
                  type="button"
                  onClick={handleZoomOutStep}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  🔍 Alejar zoom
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
                className={`text-lg font-bold mb-3 ${
                  status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {status === 'won'
                  ? versus?.enabled
                    ? `¡@${activePlayer?.name} lo reconoció en ${attempts.length} ${
                        attempts.length === 1 ? 'intento' : 'intentos'
                      }! (+${wonPoints} pts)`
                    : `¡Acertaste! Racha: ${runStreak} (${runScore} pts)`
                  : versus?.enabled
                    ? `¡Se acabaron los 6 intentos! 0 pts para @${activePlayer?.name}.`
                    : `¡Se acabaron los 6 intentos! Racha final de ${runStreak} ${
                        runStreak === 1 ? 'acierto' : 'aciertos'
                      } (${runScore} pts guardados).`}
              </p>
              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-teal-600 hover:bg-teal-500 text-white transition cursor-pointer"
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

export default ZoomOut