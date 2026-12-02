import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const ANIWORDLE_STATS_KEY = 'aniwordle_stats_by_key'
const MAX_ATTEMPTS = 8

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

function getMainStudio(anime) {
  return anime.studios?.nodes?.[0]?.name || 'Desconocido'
}

function formatSource(source) {
  if (!source) return 'Desconocida'
  return SOURCE_LABELS[source] || source
}

function pickSecretAnime(validPool, excludeId = null) {
  const candidates = excludeId
    ? validPool.filter((a) => a.id !== excludeId)
    : validPool
  const sourceList = candidates.length > 0 ? candidates : validPool
  return sourceList[Math.floor(Math.random() * sourceList.length)]
}

function compareExactText(guessVal, secretVal) {
  if (
    guessVal === secretVal &&
    guessVal !== 'Desconocido' &&
    guessVal !== 'Desconocida'
  ) {
    return 'exact'
  }
  return 'none'
}

function compareGenres(guessGenres = [], secretGenres = []) {
  if (guessGenres.length === 0 || secretGenres.length === 0) return 'none'

  const overlapCount = guessGenres.filter((g) => secretGenres.includes(g)).length
  if (
    overlapCount === guessGenres.length &&
    guessGenres.length === secretGenres.length
  ) {
    return 'exact'
  }
  if (overlapCount > 0) {
    return 'partial'
  }
  return 'none'
}

function compareNumeric(guessNum, secretNum, closeThreshold) {
  if (guessNum == null || secretNum == null) {
    return { status: 'none', arrow: '' }
  }
  if (guessNum === secretNum) {
    return { status: 'exact', arrow: '' }
  }

  const arrow = secretNum > guessNum ? '⬆️' : '⬇️'
  const isClose = Math.abs(secretNum - guessNum) <= closeThreshold

  return {
    status: isClose ? 'partial' : 'none',
    arrow,
  }
}

function getCellClass(status) {
  if (status === 'exact') {
    return 'bg-emerald-600/30 border-emerald-400/70 text-emerald-200'
  }
  if (status === 'partial') {
    return 'bg-amber-500/25 border-amber-400/70 text-amber-200'
  }
  return 'bg-rose-950/50 border-rose-700/50 text-rose-200'
}

async function loadAniWordlePools(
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

  const validTargets = rawPool.filter(
    (a) => a.seasonYear != null && a.episodes != null && a.averageScore != null
  )

  return {
    searchPool: rawPool,
    validTargets: validTargets.length >= 2 ? validTargets : rawPool,
  }
}

function AniWordle({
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
  const [searchPool, setSearchPool] = useState([])
  const [validTargets, setValidTargets] = useState([])
  const [secretAnime, setSecretAnime] = useState(null)
  const [guesses, setGuesses] = useState([])
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(ANIWORDLE_STATS_KEY)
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

    loadAniWordlePools(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        setSearchPool(data.searchPool)
        setValidTargets(data.validTargets)
        setSecretAnime(pickSecretAnime(data.validTargets))
        setGuesses([])
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de AniWordle')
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

    loadAniWordlePools(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        setSearchPool(data.searchPool)
        setValidTargets(data.validTargets)
        setSecretAnime(pickSecretAnime(data.validTargets))
        setGuesses([])
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de AniWordle')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setGuesses([])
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
    setGuesses([])
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(ANIWORDLE_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleGuessAnime(anime) {
    if (status !== 'playing' || !secretAnime) return

    const nextGuesses = [anime, ...guesses]
    const isCorrect = anime.id === secretAnime.id

    setGuesses(nextGuesses)

    if (isCorrect) {
      const basePoints = Math.max(30, 100 - (nextGuesses.length - 1) * 10)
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
          gameId: 'aniwordle',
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
    } else if (nextGuesses.length >= MAX_ATTEMPTS) {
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

  function handleGiveUp() {
    if (status !== 'playing') return
    if (!versus?.enabled) {
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
    }
    setStatus('lost')
  }

  function handleNewRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    setSecretAnime(pickSecretAnime(validTargets, secretAnime?.id))
    setGuesses([])
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isGameOver = status !== 'playing'
  const potentialPoints = Math.round(
    Math.max(30, 100 - guesses.length * 10) * multiplier
  )
  const wonPoints = Math.round(
    Math.max(30, 100 - (guesses.length - 1) * 10) * multiplier
  )
  const guessedIds = guesses.map((g) => g.id)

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
          Preparando catálogo para AniWordle...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-sm">
              Intento{' '}
              <strong className="text-emerald-300">
                {Math.min(
                  isGameOver ? guesses.length : guesses.length + 1,
                  MAX_ATTEMPTS
                )}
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
              Catálogo: {searchPool.length} animes
            </div>
          </div>

          {status === 'playing' && (
            <SearchAutocomplete
              key={secretAnime?.id}
              items={searchPool}
              guessedIds={guessedIds}
              mode="anime"
              theme="emerald"
              onSelect={handleGuessAnime}
              placeholder={
                versus?.enabled
                  ? `Turno de @${activePlayer?.name}: escribe un anime...`
                  : source === 'global'
                    ? `Escribe un anime (${activeDifficulty.shortLabel}) para comparar...`
                    : 'Escribe un anime para comparar atributos...'
              }
              rightAction={
                guesses.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleGiveUp}
                    className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 transition cursor-pointer whitespace-nowrap"
                  >
                    Rendirse
                  </button>
                ) : null
              }
            />
          )}

          <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-400">
            <span>🟩 Exacto</span>
            <span>🟨 Parcial / Cerca (±2 años, ±5 eps, ±3 nota)</span>
            <span>🟥 No coincide</span>
            <span>⬆️ / ⬇️ El secreto es mayor / menor</span>
          </div>

          {isGameOver && (
            <div
              className={`max-w-xl mx-auto rounded-2xl p-5 text-center border ${
                status === 'won'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <div className="flex items-center justify-center gap-4 mb-4 text-left">
                <img
                  src={secretAnime.coverImage.large}
                  alt={secretAnime.title.romaji}
                  className="w-16 h-24 rounded-xl object-cover border border-slate-700 shrink-0"
                />
                <div>
                  <p
                    className={`text-lg font-bold ${
                      status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {status === 'won'
                      ? versus?.enabled
                        ? `¡@${activePlayer?.name} acertó en ${guesses.length} ${
                            guesses.length === 1 ? 'intento' : 'intentos'
                          }! (+${wonPoints} pts)`
                        : `¡Acertaste! Racha: ${runStreak} (${runScore} pts)`
                      : versus?.enabled
                        ? `¡Se acabaron los intentos! 0 pts para @${activePlayer?.name}.`
                        : `¡No pudo ser! Racha final de ${runStreak} ${
                            runStreak === 1 ? 'acierto' : 'aciertos'
                          } (${runScore} pts guardados).`}
                  </p>
                  <p className="text-sm text-slate-300 mt-1">
                    El anime secreto era{' '}
                    <strong className="text-white">
                      {secretAnime.title.romaji}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : status === 'won'
                    ? 'Continuar racha →'
                    : 'Empezar nueva racha →'}
              </button>
            </div>
          )}

          {guesses.length > 0 && (
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[740px] space-y-2">
                <div className="grid grid-cols-7 gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 text-center">
                  <div>Anime</div>
                  <div>Estudio</div>
                  <div>Fuente</div>
                  <div>Géneros</div>
                  <div>Año</div>
                  <div>Episodios</div>
                  <div>Nota</div>
                </div>

                {guesses.map((guess) => {
                  const guessStudio = getMainStudio(guess)
                  const secretStudio = getMainStudio(secretAnime)
                  const studioMatch = compareExactText(
                    guessStudio,
                    secretStudio
                  )

                  const sourceMatch = compareExactText(
                    formatSource(guess.source),
                    formatSource(secretAnime.source)
                  )

                  const genresMatch = compareGenres(
                    guess.genres,
                    secretAnime.genres
                  )

                  const yearComp = compareNumeric(
                    guess.seasonYear,
                    secretAnime.seasonYear,
                    2
                  )
                  const epsComp = compareNumeric(
                    guess.episodes,
                    secretAnime.episodes,
                    5
                  )
                  const scoreComp = compareNumeric(
                    guess.averageScore,
                    secretAnime.averageScore,
                    3
                  )

                  return (
                    <div
                      key={guess.id}
                      className="grid grid-cols-7 gap-2 items-stretch"
                    >
                      <div className="rounded-xl p-2 bg-slate-900 border border-slate-700 flex flex-col items-center justify-center text-center">
                        <img
                          src={guess.coverImage.large}
                          alt={guess.title.romaji}
                          className="w-10 h-14 rounded-md object-cover mb-1"
                        />
                        <span className="text-[11px] font-semibold text-white line-clamp-2">
                          {guess.title.romaji}
                        </span>
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex items-center justify-center text-center text-xs font-bold ${getCellClass(
                          studioMatch
                        )}`}
                      >
                        <span className="line-clamp-3">{guessStudio}</span>
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex items-center justify-center text-center text-xs font-bold ${getCellClass(
                          sourceMatch
                        )}`}
                      >
                        {formatSource(guess.source)}
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex items-center justify-center text-center text-[11px] font-semibold ${getCellClass(
                          genresMatch
                        )}`}
                      >
                        <span className="line-clamp-3">
                          {(guess.genres || []).join(', ') || '—'}
                        </span>
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex flex-col items-center justify-center text-center text-sm font-extrabold ${getCellClass(
                          yearComp.status
                        )}`}
                      >
                        <span>{guess.seasonYear || '—'}</span>
                        {yearComp.arrow && (
                          <span className="text-xs mt-0.5">
                            {yearComp.arrow}
                          </span>
                        )}
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex flex-col items-center justify-center text-center text-sm font-extrabold ${getCellClass(
                          epsComp.status
                        )}`}
                      >
                        <span>{guess.episodes ?? '—'}</span>
                        {epsComp.arrow && (
                          <span className="text-xs mt-0.5">
                            {epsComp.arrow}
                          </span>
                        )}
                      </div>

                      <div
                        className={`rounded-xl p-2 border flex flex-col items-center justify-center text-center text-sm font-extrabold ${getCellClass(
                          scoreComp.status
                        )}`}
                      >
                        <span>{guess.averageScore ?? '—'}</span>
                        {scoreComp.arrow && (
                          <span className="text-xs mt-0.5">
                            {scoreComp.arrow}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AniWordle