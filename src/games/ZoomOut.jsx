import { useEffect, useState } from 'react'
import {
  fetchHigherOrLowerPool,
  fetchMultiplayerCharactersPool,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const ZOOM_STATS_KEY = 'zoom_out_stats_by_key'
const MAX_ATTEMPTS = 6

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

function createRound(pool, excludeId = null) {
  const candidates = excludeId
    ? pool.filter((char) => char.id !== excludeId)
    : pool
  const sourceList = candidates.length > 0 ? candidates : pool
  const character = sourceList[Math.floor(Math.random() * sourceList.length)]

  // Elegimos un punto de enfoque cercano a la parte superior/central para no enfocar esquinas vacías
  const focalPoint = {
    x: 35 + Math.floor(Math.random() * 31),
    y: 20 + Math.floor(Math.random() * 31),
  }

  return { character, focalPoint }
}

function filterCharacterSuggestions(pool, searchQuery, guessedIds) {
  const q = searchQuery.trim().toLowerCase()
  if (!q) return []

  const available = pool.filter((char) => !guessedIds.includes(char.id))

  if (q.length === 1) {
    return available
      .filter((char) => char.name.toLowerCase().startsWith(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 12)
  }

  const startsWithWord = (text) =>
    text.split(/[\s:,\-!?()]+/).some((word) => word.startsWith(q))

  const exactPrefix = []
  const partialMatches = []

  for (const char of available) {
    const nameLower = char.name.toLowerCase()
    if (nameLower.startsWith(q)) {
      exactPrefix.push(char)
    } else if (q.length === 2) {
      if (startsWithWord(nameLower)) {
        partialMatches.push(char)
      }
    } else if (nameLower.includes(q)) {
      partialMatches.push(char)
    }
  }

  return [...exactPrefix, ...partialMatches].slice(0, 12)
}

function loadZoomOutPool(
  source,
  player1,
  player2,
  combineMode,
  includePlanning
) {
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

  return fetchHigherOrLowerPool('characters', 4)
}

function ZoomOut({ player1, player2, combineMode, includePlanning, versus }) {
  const isMultiplayerReady = Boolean(player1 && player2)
  const singlePlayer = player1 || player2

  const [source, setSource] = useState(() =>
    isMultiplayerReady ? 'multi' : 'global'
  )
  const [pool, setPool] = useState([])
  const [round, setRound] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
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

  let statsKey = 'global'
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

    loadZoomOutPool(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        if (isCancelled) return
        setPool(data)
        setRound(createRound(data))
        setAttempts([])
        setSearchQuery('')
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los personajes')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [source, player1, player2, combineMode, includePlanning])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadZoomOutPool(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        setPool(data)
        setRound(createRound(data))
        setAttempts([])
        setSearchQuery('')
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los personajes')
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
    setSearchQuery('')
    setStatus('playing')
    setSource(newSource)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(ZOOM_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleGuessCharacter(character) {
    if (status !== 'playing' || !round) return

    const isCorrect = character.id === round.character.id
    const newAttempts = [
      ...attempts,
      {
        id: character.id,
        name: character.name,
        correct: isCorrect,
      },
    ]

    setAttempts(newAttempts)
    setSearchQuery('')

    if (isCorrect) {
      const earnedPoints = (MAX_ATTEMPTS - attempts.length) * 10
      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, earnedPoints)
      } else {
        const nextStreak = stats.streak + 1
        saveStats({
          played: stats.played + 1,
          won: stats.won + 1,
          streak: nextStreak,
          bestStreak: Math.max(stats.bestStreak, nextStreak),
          totalScore: stats.totalScore + earnedPoints,
        })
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
    setSearchQuery('')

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
    setRound(createRound(pool, round?.character?.id))
    setAttempts([])
    setSearchQuery('')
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

  const potentialPoints = (MAX_ATTEMPTS - currentLevelIndex) * 10
  const guessedIds = attempts.map((a) => a.id)
  const suggestions = filterCharacterSuggestions(pool, searchQuery, guessedIds)
  const hasQuery = searchQuery.trim().length > 0

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-center gap-3">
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
          🌍 Global (Top 200)
        </button>

        <button
          onClick={() => handleSelectSource('user')}
          disabled={loading || !singlePlayer}
          title={
            singlePlayer
              ? `Jugar con personajes de ${singlePlayer.name}`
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

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando personajes para Zoom Out...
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
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  🔥 Racha:{' '}
                  <strong className="text-amber-400">{stats.streak}</strong>{' '}
                  <span className="text-slate-500 text-xs">
                    (Máx: {stats.bestStreak})
                  </span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  ⭐ Total:{' '}
                  <strong className="text-indigo-300">
                    {stats.totalScore}
                  </strong>
                </div>
              </>
            )}

            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
              Catálogo: {pool.length} personajes
            </div>
          </div>

          {/* Tarjeta de imagen con Zoom + Blur progresivo */}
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
                src={round.character.image}
                alt={isGameOver ? round.character.name : 'Personaje ampliado'}
                style={{
                  transform: `scale(${currentZoom.scale})`,
                  transformOrigin: `${round.focalPoint.x}% ${round.focalPoint.y}%`,
                  filter: `blur(${currentZoom.blur}px)`,
                }}
                className="w-full h-full object-cover object-top transition-all duration-500 ease-out select-none pointer-events-none"
              />
            </div>

            {isGameOver && (
              <div className="mt-4 text-center">
                <h2 className="text-2xl font-extrabold text-white">
                  {round.character.name}
                </h2>
                {round.character.subtitle && (
                  <p className="text-sm text-teal-300 mt-0.5">
                    {round.character.subtitle}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Bolitas de intentos */}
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
            <div className="max-w-xl mx-auto relative">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && suggestions.length > 0) {
                      e.preventDefault()
                      handleGuessCharacter(suggestions[0])
                    }
                  }}
                  placeholder="Escribe el nombre del personaje..."
                  className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-teal-500/40 text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                />
                <button
                  type="button"
                  onClick={handleZoomOutStep}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  🔍 Alejar zoom
                </button>
              </div>

              {hasQuery && (
                <div className="mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
                  {suggestions.length > 0 ? (
                    suggestions.map((char) => (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => handleGuessCharacter(char)}
                        className="w-full text-left px-4 py-2.5 hover:bg-teal-600/20 border-b border-slate-800/80 last:border-b-0 transition cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-white">
                          {char.name}
                        </p>
                        {char.subtitle && (
                          <p className="text-xs text-slate-400">
                            {char.subtitle}
                          </p>
                        )}
                      </button>
                    ))
                  ) : (
                    <p className="px-4 py-3 text-xs text-slate-400">
                      No se encontraron personajes con &ldquo;{searchQuery}&rdquo;
                      en este catálogo.
                    </p>
                  )}
                </div>
              )}
            </div>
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
                      }! (+${(MAX_ATTEMPTS - (attempts.length - 1)) * 10} pts)`
                    : `¡Acertaste en ${attempts.length} ${
                        attempts.length === 1 ? 'intento' : 'intentos'
                      }! (+${(MAX_ATTEMPTS - (attempts.length - 1)) * 10} pts)`
                  : versus?.enabled
                    ? `¡Se acabaron los 6 intentos! 0 pts para @${activePlayer?.name}.`
                    : '¡Se acabaron los 6 intentos!'}
              </p>
              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-teal-600 hover:bg-teal-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : 'Siguiente personaje →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ZoomOut