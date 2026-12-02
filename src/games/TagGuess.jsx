import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const TAG_GUESS_STATS_KEY = 'tag_guess_stats_by_key'
const MAX_TAGS_TO_REVEAL = 8
const BASE_POINTS = 100
const PENALTY_PER_WRONG = 10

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

function pickRandomTarget(pool, excludeId = null) {
  const validTargets = pool.filter(
    (anime) =>
      (anime.tags || []).length >= 3 && (anime.genres || []).length >= 1
  )
  const sourceList = validTargets.length > 0 ? validTargets : pool

  const filtered = excludeId
    ? sourceList.filter((a) => a.id !== excludeId)
    : sourceList
  const candidates = filtered.length > 0 ? filtered : sourceList

  return candidates[Math.floor(Math.random() * candidates.length)]
}

function loadTagGuessPool(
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

function TagGuess({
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
  const [target, setTarget] = useState(null)
  const [guesses, setGuesses] = useState([])
  const [coverHintUsed, setCoverHintUsed] = useState(false)
  const [status, setStatus] = useState('playing')
  const [currentScore, setCurrentScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(TAG_GUESS_STATS_KEY)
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

    loadTagGuessPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        const firstTarget = pickRandomTarget(data)
        setPool(data)
        setTarget(firstTarget)
        setGuesses([])
        setCoverHintUsed(false)
        setStatus('playing')
        setCurrentScore(0)
        setScoreRowId(null)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de Tag Guess')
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

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(TAG_GUESS_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadTagGuessPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const firstTarget = pickRandomTarget(data)
        setPool(data)
        setTarget(firstTarget)
        setGuesses([])
        setCoverHintUsed(false)
        setStatus('playing')
        setCurrentScore(0)
        setScoreRowId(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de Tag Guess')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setDifficulty(newDifficulty)
  }

  const maxTagsAvailable = target
    ? Math.min(MAX_TAGS_TO_REVEAL, (target.tags || []).length)
    : MAX_TAGS_TO_REVEAL
  const maxAttempts = maxTagsAvailable + 1
  const wrongGuessesCount = guesses.length
  const revealedTagsCount =
    status === 'playing'
      ? Math.min(wrongGuessesCount, maxTagsAvailable)
      : maxTagsAvailable

  const basePoints = Math.max(
    20,
    BASE_POINTS - wrongGuessesCount * PENALTY_PER_WRONG
  )
  const scaledPoints = Math.round(basePoints * multiplier)
  const potentialPoints = coverHintUsed
    ? Math.max(10, Math.round(scaledPoints * 0.5))
    : scaledPoints

  async function handleGuessAnime(guessedAnime) {
    if (!target || status !== 'playing') return
    if (guesses.some((g) => g.id === guessedAnime.id)) return

    if (guessedAnime.id === target.id) {
      const earned = potentialPoints
      const nextStreak = stats.streak + 1

      setStatus('won')

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, earned)
      } else {
        const nextTotal = currentScore + earned
        setCurrentScore(nextTotal)
        saveStats({
          ...stats,
          played: stats.played + 1,
          won: stats.won + 1,
          streak: nextStreak,
          bestStreak: Math.max(stats.bestStreak, nextStreak),
          totalScore: stats.totalScore + earned,
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'tag-guess',
          modeLabel: getModeLabel(),
          score: nextTotal,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
      return
    }

    const nextGuesses = [...guesses, guessedAnime]
    setGuesses(nextGuesses)

    if (nextGuesses.length >= maxAttempts) {
      setStatus('lost')
      if (!versus?.enabled) {
        setCurrentScore(0)
        setScoreRowId(null)
        saveStats({
          ...stats,
          played: stats.played + 1,
          streak: 0,
        })
      }
    }
  }

  function handleNextRound() {
    if (!pool.length) return
    const nextTarget = pickRandomTarget(pool, target?.id)
    setTarget(nextTarget)
    setGuesses([])
    setCoverHintUsed(false)
    setStatus('playing')

    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const targetTags = (target?.tags || []).slice(0, maxTagsAvailable)
  const visibleTags = targetTags.slice(0, revealedTagsCount)
  const guessedIds = guesses.map((g) => g.id)
  const maxRoundPoints = Math.round(BASE_POINTS * multiplier)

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
                ? 'bg-amber-500 text-slate-950'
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
              onClick={() => handleSelectSource('multi')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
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
          Cargando etiquetas de la comunidad desde AniList...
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
        target && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/30 text-sm">
                Intentos:{' '}
                <strong className="text-amber-300">
                  {guesses.length} / {maxAttempts}
                </strong>
              </div>

              <div className="px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-sm">
                Premio actual:{' '}
                <strong className="text-emerald-300">
                  +{potentialPoints} pts
                </strong>
                {multiplier > 1 && (
                  <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                    (×{multiplier})
                  </span>
                )}
                {coverHintUsed && (
                  <span className="text-[11px] text-rose-300 ml-1">
                    (-50% portada)
                  </span>
                )}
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
                    ⭐ Racha pts:{' '}
                    <strong className="text-indigo-300">{currentScore}</strong>
                  </div>
                </>
              )}
            </div>

            <div className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs uppercase tracking-wider font-bold text-amber-300 mb-1.5">
                    {versus?.enabled
                      ? `Turno de @${activePlayer?.name} · Géneros iniciales`
                      : 'Pista inicial · Géneros del anime'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(target.genres || []).length > 0 ? (
                      target.genres.map((genre) => (
                        <span
                          key={genre}
                          className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-500/40"
                        >
                          {genre}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">
                        Sin géneros registrados
                      </span>
                    )}
                  </div>
                </div>

                {status === 'playing' && !coverHintUsed && (
                  <button
                    type="button"
                    onClick={() => setCoverHintUsed(true)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-500/40 text-xs font-bold text-amber-300 transition cursor-pointer shrink-0"
                  >
                    🖼️ Portada borrosa (-50% pts)
                  </button>
                )}
              </div>

              {(coverHintUsed || status !== 'playing') && (
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                  <div className="w-24 h-36 rounded-xl overflow-hidden border border-slate-700 shadow-lg shrink-0 bg-slate-950">
                    <img
                      src={target.coverImage.large}
                      alt={
                        status === 'playing'
                          ? 'Portada borrosa de pista'
                          : target.title.romaji
                      }
                      draggable={false}
                      className={`w-full h-full object-cover transition-all duration-500 ${
                        status === 'playing'
                          ? 'blur-sm scale-115 contrast-125 pointer-events-none select-none'
                          : 'blur-none scale-100'
                      }`}
                    />
                  </div>
                  {status === 'playing' ? (
                    <div className="text-center sm:text-left">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        🖼️ Portada borrosa desbloqueada
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Los puntos de esta ronda se han reducido al 50% (premio
                        actual: +{potentialPoints} pts).
                      </p>
                    </div>
                  ) : (
                    <div className="text-center sm:text-left">
                      <p
                        className={`text-sm font-extrabold ${
                          status === 'won'
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {status === 'won'
                          ? `🏷️ ¡Correcto! (+${potentialPoints} pts)`
                          : '💥 Se agotaron los intentos'}
                      </p>
                      <h3 className="text-xl font-black text-white mt-0.5">
                        {target.title.romaji}
                      </h3>
                      {target.title.english &&
                        target.title.english !== target.title.romaji && (
                          <p className="text-xs text-slate-400">
                            {target.title.english}
                          </p>
                        )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    🏷️ Tags de la comunidad ({revealedTagsCount} /{' '}
                    {maxTagsAvailable} revelados)
                  </p>
                  {status === 'playing' && (
                    <span className="text-[11px] text-slate-500">
                      Cada fallo desbloquea 1 tag nuevo
                    </span>
                  )}
                </div>

                {visibleTags.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                    Aún no se ha revelado ningún tag. ¡Atrévete a adivinar solo
                    con los géneros para ganar <strong>{maxRoundPoints} pts</strong>!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {targetTags.map((tag, idx) => {
                      const isUnlocked = idx < revealedTagsCount
                      if (!isUnlocked) {
                        return (
                          <div
                            key={`${tag.name}-${idx}`}
                            className="rounded-xl border border-slate-800/80 bg-slate-950/40 px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-600"
                          >
                            <span>🔒 Tag #{idx + 1} oculto</span>
                            <span>—%</span>
                          </div>
                        )
                      }

                      return (
                        <div
                          key={`${tag.name}-${idx}`}
                          className="rounded-xl border border-amber-500/35 bg-slate-950 px-3.5 py-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-100">
                              #{idx + 1} · {tag.name}
                            </span>
                            <span className="font-extrabold text-amber-300 shrink-0">
                              {tag.rank}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-lime-400"
                              style={{
                                width: `${Math.min(100, Math.max(8, tag.rank))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {status === 'playing' ? (
              <SearchAutocomplete
                key={target.id}
                items={pool}
                guessedIds={guessedIds}
                mode="anime"
                theme="amber"
                onSelect={handleGuessAnime}
                placeholder={
                  source === 'global'
                    ? `Escribe el nombre del anime (${activeDifficulty.shortLabel})...`
                    : 'Escribe el nombre del anime...'
                }
              />
            ) : (
              <div className="text-center">
                <button
                  onClick={handleNextRound}
                  className="px-6 py-2.5 rounded-xl font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                >
                  {versus?.enabled
                    ? `Siguiente anime (Turno de @${nextPlayer?.name}) →`
                    : 'Siguiente anime →'}
                </button>
              </div>
            )}

            {guesses.length > 0 && (
              <div className="max-w-xl mx-auto bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Intentos fallidos ({guesses.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {guesses.map((guess) => (
                    <div
                      key={guess.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-200"
                    >
                      <img
                        src={guess.coverImage.large}
                        alt={guess.title.romaji}
                        className="w-5 h-7 rounded object-cover"
                      />
                      <span className="line-through">{guess.title.romaji}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  )
}

export default TagGuess