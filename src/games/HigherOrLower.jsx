import { useEffect, useState } from 'react'
import {
  fetchHigherOrLowerPool,
  fetchUserAnimeList,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const BEST_SCORES_KEY = 'higher_or_lower_best_scores'

const DIFFICULTIES = [
  { id: 'easy', label: 'Fácil (Top 50)', pages: 1 },
  { id: 'normal', label: 'Normal (Top 200)', pages: 4 },
  { id: 'hard', label: 'Difícil (Top 350)', pages: 7 },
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

function loadPoolForSettings(source, mode, pages, anilistUser) {
  if (source === 'user' && anilistUser) {
    return mode === 'characters'
      ? fetchUserCharactersPool(anilistUser.name)
      : fetchUserAnimeList(anilistUser.name)
  }
  return fetchHigherOrLowerPool(mode, pages)
}

function HigherOrLower({ anilistUser }) {
  const [source, setSource] = useState('global') // 'global' | 'user'
  const [mode, setMode] = useState('characters') // 'characters' | 'animes'
  const [difficulty, setDifficulty] = useState('normal') // 'easy' | 'normal' | 'hard'
  const [itemsPool, setItemsPool] = useState([])
  const [leftItem, setLeftItem] = useState(null)
  const [rightItem, setRightItem] = useState(null)
  const [usedIds, setUsedIds] = useState([])
  const [score, setScore] = useState(0)
  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(BEST_SCORES_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })
  const [isNewRecord, setIsNewRecord] = useState(false)
  const [status, setStatus] = useState('playing') // 'playing' | 'correct' | 'gameover'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const currentDifficulty = DIFFICULTIES.find((d) => d.id === difficulty)
  const recordKey =
    source === 'user' && anilistUser
      ? `user-${anilistUser.name.toLowerCase()}-${mode}`
      : `${mode}-${difficulty}`
  const currentBestScore = bestScores[recordKey] || 0

  useEffect(() => {
    let isCancelled = false

    loadPoolForSettings(source, mode, currentDifficulty.pages, anilistUser)
      .then((data) => {
        if (isCancelled) return
        const first = getRandomItem(data)
        const second = getRandomItem(data, first, [first.id])
        setItemsPool(data)
        setLeftItem(first)
        setRightItem(second)
        setUsedIds([first.id, second.id])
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
  }, [source, mode, currentDifficulty.pages, anilistUser])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadPoolForSettings(source, mode, currentDifficulty.pages, anilistUser)
      .then((data) => {
        const first = getRandomItem(data)
        const second = getRandomItem(data, first, [first.id])
        setItemsPool(data)
        setLeftItem(first)
        setRightItem(second)
        setUsedIds([first.id, second.id])
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los datos')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !anilistUser) return

    setLoading(true)
    setError(null)
    setScore(0)
    setIsNewRecord(false)
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return

    setLoading(true)
    setError(null)
    setScore(0)
    setIsNewRecord(false)
    setStatus('playing')
    setMode(newMode)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return
    setLoading(true)
    setError(null)
    setScore(0)
    setIsNewRecord(false)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  function handleGuess(choice) {
    if (status !== 'playing') return

    const isHigher = rightItem.value > leftItem.value
    const isCorrect =
      (choice === 'higher' && isHigher) || (choice === 'lower' && !isHigher)

    if (isCorrect) {
      const nextScore = score + 1
      setScore(nextScore)
      if (nextScore > currentBestScore) {
        const updatedBestScores = { ...bestScores, [recordKey]: nextScore }
        setBestScores(updatedBestScores)
        setIsNewRecord(true)
        localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(updatedBestScores))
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
  }

  function handleRestart() {
    const first = getRandomItem(itemsPool)
    const second = getRandomItem(itemsPool, first, [first.id])
    setLeftItem(first)
    setRightItem(second)
    setUsedIds([first.id, second.id])
    setScore(0)
    setIsNewRecord(false)
    setStatus('playing')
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
      {/* Panel de configuración del juego */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 mb-6 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
          {/* Selector de Origen */}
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
              🌍 Global
            </button>
            <button
              onClick={() => handleSelectSource('user')}
              disabled={loading || !anilistUser}
              title={
                anilistUser
                  ? `Jugar con la lista de ${anilistUser.name}`
                  : 'Conecta tu usuario de AniList arriba primero'
              }
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                !anilistUser
                  ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                  : source === 'user'
                    ? 'bg-emerald-600 text-white cursor-pointer'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer'
              }`}
            >
              📋{' '}
              {anilistUser
                ? `Lista de @${anilistUser.name}`
                : 'Tu lista (conecta arriba)'}
            </button>
          </div>

          {/* Selector de Modo */}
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

        {/* Selector de Dificultad (solo en Global) */}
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
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {diff.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center text-xs text-slate-400 pt-3 border-t border-slate-800/80">
            {mode === 'characters' ? (
              <>
                Jugando con personajes de los animes de{' '}
                <strong className="text-emerald-300">
                  @{anilistUser?.name}
                </strong>
              </>
            ) : (
              <>
                Jugando con los animes de la lista pública de{' '}
                <strong className="text-emerald-300">
                  @{anilistUser?.name}
                </strong>
              </>
            )}
          </div>
        )}
      </div>

      {/* Estado de carga o error */}
      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          {source === 'user'
            ? `Cargando ${mode === 'characters' ? 'personajes de tu lista' : 'tus animes'} (@${anilistUser?.name})...`
            : `Cargando ${mode === 'animes' ? 'animes' : 'personajes'} (${currentDifficulty.label})...`}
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
          {/* Marcadores */}
          <div className="flex flex-wrap justify-center gap-3 mb-6">
            <div className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm font-semibold">
              Puntuación:{' '}
              <span className="text-indigo-400 text-lg font-bold ml-1">
                {score}
              </span>
            </div>

            <div className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm font-semibold">
              🏆 Mejor racha:{' '}
              <span className="text-amber-400 text-lg font-bold ml-1">
                {currentBestScore}
              </span>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400 flex items-center">
              Catálogo: {itemsPool.length}{' '}
              {mode === 'animes' ? 'animes' : 'personajes'}
            </div>
          </div>

          {/* Tablero de los 2 elementos */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Izquierda (valor conocido) */}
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

            {/* Derecha (a adivinar) */}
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

          {/* Resultado de la ronda */}
          {status === 'correct' && (
            <div className="mt-6 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 text-center">
              <p className="text-emerald-300 font-semibold mb-3">
                ¡Correcto! Sumas 1 punto.
              </p>
              <button
                onClick={handleNextRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                Siguiente ronda →
              </button>
            </div>
          )}

          {status === 'gameover' && (
            <div className="mt-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl p-5 text-center">
              {isNewRecord && (
                <p className="text-amber-300 font-bold text-sm mb-2">
                  🎉 ¡Nuevo récord personal en esta categoría!
                </p>
              )}
              <p className="text-rose-300 font-semibold mb-1">
                ¡Fallaste! Fin de la partida.
              </p>
              <p className="text-slate-300 text-sm mb-4">
                Tu puntuación final ha sido de{' '}
                <strong className="text-white">{score}</strong>{' '}
                {score === 1 ? 'punto' : 'puntos'}.
              </p>
              <button
                onClick={handleRestart}
                className="px-6 py-2.5 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
              >
                Jugar de nuevo
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default HigherOrLower