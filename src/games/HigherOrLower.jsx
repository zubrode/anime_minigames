import { useEffect, useState } from 'react'
import {
  fetchHigherOrLowerPool,
  fetchMultiplayerAnimePool,
  fetchMultiplayerCharactersPool,
  fetchUserAnimeList,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const BEST_SCORES_KEY = 'higher_or_lower_best_scores'
const BASE_POINTS_PER_HIT = 10

const DIFFICULTIES = [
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

function getRandomItem(pool, excludeItem = null, usedIds = []) {
  let candidates = pool.filter((item) => {
    if (excludeItem) {
      if (item.id === excludeItem.id) return false
      if (item.value === excludeItem.value) return false
    }
    return !usedIds.includes(item.id)
  })

  if (candidates.length === 0) {
    candidates = excludeItem
      ? pool.filter(
          (item) =>
            item.id !== excludeItem.id && item.value !== excludeItem.value
        )
      : pool
  }

  if (candidates.length === 0) {
    candidates = excludeItem
      ? pool.filter((item) => item.id !== excludeItem.id)
      : pool
  }

  const randomIndex = Math.floor(Math.random() * candidates.length)
  return candidates[randomIndex]
}

function loadPoolForSettings(
  source,
  mode,
  pages,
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

  return fetchHigherOrLowerPool(mode, pages)
}

function HigherOrLower({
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
  const [itemsPool, setItemsPool] = useState([])
  const [leftItem, setLeftItem] = useState(null)
  const [rightItem, setRightItem] = useState(null)
  const [usedIds, setUsedIds] = useState([])
  const [score, setScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(BEST_SCORES_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })
  const [isNewRecord, setIsNewRecord] = useState(false)
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const currentDifficulty =
    DIFFICULTIES.find((d) => d.id === difficulty) || DIFFICULTIES[1]
  const multiplier = source === 'global' ? currentDifficulty.multiplier : 1
  const pointsPerHit = Math.round(BASE_POINTS_PER_HIT * multiplier)

  let recordKey = `${mode}-${difficulty}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    recordKey = `multi-${pair}-${combineMode}-${mode}-${includePlanning ? 'all' : 'watched'}`
  } else if (source === 'user' && singlePlayer) {
    recordKey = `user-${singlePlayer.name.toLowerCase()}-${mode}-${includePlanning ? 'all' : 'watched'}`
  }

  const currentBestScore = bestScores[recordKey] || 0
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadPoolForSettings(
      source,
      mode,
      currentDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        const first = getRandomItem(data)
        const second = getRandomItem(data, first, [first.id])
        setItemsPool(data)
        setLeftItem(first)
        setRightItem(second)
        setUsedIds([first.id, second.id])
        setScore(0)
        setScoreRowId(null)
        setIsNewRecord(false)
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los datos')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    mode,
    currentDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
  ])

  function getModeLabel() {
    const modeName = mode === 'animes' ? 'Animes' : 'Personajes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${modeName}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${modeName}`
    }
    return `Global (${currentDifficulty.shortLabel}) · ${modeName}`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadPoolForSettings(
      source,
      mode,
      currentDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const first = getRandomItem(data)
        const second = getRandomItem(data, first, [first.id])
        setItemsPool(data)
        setLeftItem(first)
        setRightItem(second)
        setUsedIds([first.id, second.id])
        setScore(0)
        setScoreRowId(null)
        setIsNewRecord(false)
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los datos')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setScore(0)
    setScoreRowId(null)
    setIsNewRecord(false)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return

    setLoading(true)
    setError(null)
    setScore(0)
    setScoreRowId(null)
    setIsNewRecord(false)
    setStatus('playing')
    setMode(newMode)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return
    setLoading(true)
    setError(null)
    setScore(0)
    setScoreRowId(null)
    setIsNewRecord(false)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  async function handleGuess(choice) {
    if (status !== 'playing') return

    const isHigher = rightItem.value > leftItem.value
    const isCorrect =
      (choice === 'higher' && isHigher) || (choice === 'lower' && !isHigher)

    if (isCorrect) {
      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, pointsPerHit)
      } else {
        const nextScore = score + 1
        setScore(nextScore)
        if (nextScore > currentBestScore) {
          const updatedBestScores = { ...bestScores, [recordKey]: nextScore }
          setBestScores(updatedBestScores)
          setIsNewRecord(true)
          localStorage.setItem(
            BEST_SCORES_KEY,
            JSON.stringify(updatedBestScores)
          )
        }

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'higher-or-lower',
          modeLabel: getModeLabel(),
          score: nextScore * pointsPerHit,
          details: {
            streak: nextScore,
            mode,
            source,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
      setStatus('correct')
    } else {
      setStatus('gameover')
    }
  }

  function handleNextRound() {
    const nextRight = getRandomItem(itemsPool, rightItem, usedIds)
    setLeftItem(rightItem)
    setRightItem(nextRight)
    setUsedIds((prev) => [...prev, nextRight.id])
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  function handleRestart() {
    const first = getRandomItem(itemsPool)
    const second = getRandomItem(itemsPool, first, [first.id])
    setLeftItem(first)
    setRightItem(second)
    setUsedIds([first.id, second.id])
    setScore(0)
    setScoreRowId(null)
    setIsNewRecord(false)
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const statIcon = mode === 'animes' ? '👥' : '❤️'
  const statLabel = mode === 'animes' ? 'usuarios en su lista' : 'favoritos'
  const questionLabel =
    mode === 'animes'
      ? '¿Tiene más o menos usuarios en AniList?'
      : '¿Tiene más o menos favoritos?'
  const higherLabel = mode === 'animes' ? '▲ Más popular' : '▲ Más favoritos'
  const lowerLabel = mode === 'animes' ? '▼ Menos popular' : '▼ Menos favoritos'
  const imagePosition = mode === 'animes' ? 'object-center' : 'object-top'

  return (
    <div>
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 mb-6 space-y-3">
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
              🌍 Global ({currentDifficulty.shortLabel})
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
                  ? 'bg-indigo-600 text-white'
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
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🎬 Animes
            </button>
          </div>
        </div>

        {source === 'global' ? (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTIES.map((diff) => (
              <button
                key={diff.id}
                onClick={() => handleSelectDifficulty(diff.id)}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  difficulty === diff.id
                    ? diff.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {diff.label}{' '}
                <span className="opacity-80">({diff.badgeText})</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center text-xs text-slate-400 pt-3 border-t border-slate-800/80">
            {source === 'multi' ? (
              <>
                Jugando con{' '}
                <strong className="text-emerald-300">
                  {combineMode === 'common'
                    ? 'animes en común'
                    : 'animes de cualquiera'}
                </strong>{' '}
                entre @{player1?.name} y @{player2?.name}
              </>
            ) : (
              <>
                Jugando con la lista de{' '}
                <strong className="text-emerald-300">
                  @{singlePlayer?.name}
                </strong>
              </>
            )}{' '}
            ·{' '}
            {includePlanning
              ? 'Incluyendo Plan to Watch'
              : 'Sin Plan to Watch'}
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando catálogo de{' '}
          {mode === 'animes' ? 'animes' : 'personajes'}...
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
          <div className="flex flex-wrap justify-center gap-3 mb-6">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm flex items-center">
              Por acierto:{' '}
              <strong className="text-lime-400 ml-1">+{pointsPerHit} pts</strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{multiplier})
                </span>
              )}
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm font-semibold">
                  Racha actual:{' '}
                  <span className="text-indigo-400 text-lg font-bold ml-1">
                    {score}
                  </span>{' '}
                  <span className="text-xs text-slate-400">
                    ({score * pointsPerHit} pts)
                  </span>
                </div>

                <div className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm font-semibold">
                  🏆 Mejor racha:{' '}
                  <span className="text-amber-400 text-lg font-bold ml-1">
                    {currentBestScore}
                  </span>
                </div>
              </>
            )}

            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400 flex items-center">
              Catálogo: {itemsPool.length}{' '}
              {mode === 'animes' ? 'animes' : 'personajes'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
              <div className="h-80 sm:h-96 w-full bg-slate-800 overflow-hidden">
                <img
                  src={leftItem.image}
                  alt={leftItem.name}
                  className={`w-full h-full object-cover ${imagePosition}`}
                />
              </div>
              <div className="p-6 text-center flex-1 flex flex-col justify-center">
                <h2 className="text-xl font-bold text-white mb-1 line-clamp-2">
                  {leftItem.name}
                </h2>
                {leftItem.subtitle && (
                  <p className="text-xs text-indigo-300/80 mb-2 line-clamp-1">
                    {leftItem.subtitle}
                  </p>
                )}
                <p className="text-slate-400 text-xs uppercase tracking-wider mb-1 mt-1">
                  Tiene
                </p>
                <p className="text-3xl font-extrabold text-indigo-400">
                  {statIcon} {leftItem.value.toLocaleString('es-ES')}
                </p>
                <p className="text-slate-400 text-xs mt-1">{statLabel}</p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
              <div className="h-80 sm:h-96 w-full bg-slate-800 overflow-hidden">
                <img
                  src={rightItem.image}
                  alt={rightItem.name}
                  className={`w-full h-full object-cover ${imagePosition}`}
                />
              </div>
              <div className="p-6 text-center flex-1 flex flex-col justify-center">
                <h2 className="text-xl font-bold text-white mb-1 line-clamp-2">
                  {rightItem.name}
                </h2>
                {rightItem.subtitle && (
                  <p className="text-xs text-indigo-300/80 mb-2 line-clamp-1">
                    {rightItem.subtitle}
                  </p>
                )}
                <p className="text-slate-400 text-xs uppercase tracking-wider mb-3 mt-1">
                  {questionLabel}
                </p>

                {status === 'playing' ? (
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                      onClick={() => handleGuess('higher')}
                      className="px-5 py-3 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                    >
                      {higherLabel}
                    </button>
                    <button
                      onClick={() => handleGuess('lower')}
                      className="px-5 py-3 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
                    >
                      {lowerLabel}
                    </button>
                  </div>
                ) : (
                  <div>
                    <p
                      className={`text-3xl font-extrabold ${
                        status === 'correct'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {statIcon} {rightItem.value.toLocaleString('es-ES')}
                    </p>
                    <p className="text-slate-400 text-xs mt-1">{statLabel}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {status === 'correct' && (
            <div className="mt-6 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 text-center">
              <p className="text-emerald-300 font-semibold mb-3">
                {versus?.enabled
                  ? `¡Correcto! +${pointsPerHit} pts para @${activePlayer?.name}.`
                  : `¡Correcto! +${pointsPerHit} pts a tu racha.`}
              </p>
              <button
                onClick={handleNextRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : 'Siguiente ronda →'}
              </button>
            </div>
          )}

          {status === 'gameover' && (
            <div className="mt-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl p-5 text-center">
              {!versus?.enabled && isNewRecord && (
                <p className="text-amber-300 font-bold text-sm mb-2">
                  🎉 ¡Nuevo récord personal en esta categoría!
                </p>
              )}
              <p className="text-rose-300 font-semibold mb-1">
                {versus?.enabled
                  ? `¡Fallaste! @${activePlayer?.name} no suma puntos.`
                  : '¡Fallaste! Fin de la racha.'}
              </p>
              {!versus?.enabled && (
                <p className="text-slate-300 text-sm mb-4">
                  Tu racha final ha sido de{' '}
                  <strong className="text-white">{score}</strong>{' '}
                  {score === 1 ? 'acierto' : 'aciertos'} ({score * pointsPerHit}{' '}
                  pts guardados en el ranking).
                </p>
              )}
              <button
                onClick={handleRestart}
                className="mt-2 px-6 py-2.5 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Pasar turno a @${nextPlayer?.name} →`
                  : 'Jugar de nuevo'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default HigherOrLower