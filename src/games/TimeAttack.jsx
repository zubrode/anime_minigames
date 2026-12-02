import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchHigherOrLowerPool,
  fetchMultiplayerCharactersPool,
  fetchUserCharactersPool,
} from '../services/anilistApi'

const TIME_ATTACK_BEST_KEY = 'time_attack_best_scores'
const ROUND_DURATION_SECONDS = 60
const BASE_POINTS_PER_HIT = 10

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

function shuffleArray(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

function getComboMultiplier(combo) {
  if (combo >= 10) return 3
  if (combo >= 6) return 2
  if (combo >= 3) return 1.5
  return 1
}

function generateTimeAttackQuestion(validChars, allAnimes, usedCharIds = []) {
  let candidates = validChars.filter((c) => !usedCharIds.includes(c.id))
  if (candidates.length === 0) {
    candidates = validChars
  }

  const character = candidates[Math.floor(Math.random() * candidates.length)]
  const correctAnime = character.subtitle

  const wrongAnimes = shuffleArray(
    allAnimes.filter((title) => title !== correctAnime)
  ).slice(0, 3)

  return {
    character,
    correctAnime,
    options: shuffleArray([correctAnime, ...wrongAnimes]),
  }
}

async function loadTimeAttackData(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  let rawPool
  if (source === 'multi' && player1 && player2) {
    rawPool = await fetchMultiplayerCharactersPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  } else {
    const singlePlayer = player1 || player2
    if (source === 'user' && singlePlayer) {
      rawPool = await fetchUserCharactersPool(
        singlePlayer.name,
        includePlanning
      )
    } else {
      rawPool = await fetchHigherOrLowerPool('characters', globalPages)
    }
  }

  const validChars = rawPool.filter((c) => Boolean(c.subtitle))
  const allAnimes = [...new Set(validChars.map((c) => c.subtitle))]

  if (allAnimes.length < 4) {
    throw new Error(
      'Se necesitan personajes de al menos 4 animes distintos para jugar a Time Attack (prueba con "Cualquiera" o "Global").'
    )
  }

  return { validChars, allAnimes }
}

const OPTION_BADGES = [
  { keyLabel: '1 · ↑' },
  { keyLabel: '2 · ←' },
  { keyLabel: '3 · →' },
  { keyLabel: '4 · ↓' },
]

function TimeAttack({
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
  const [validChars, setValidChars] = useState([])
  const [allAnimes, setAllAnimes] = useState([])
  const [phase, setPhase] = useState('ready')
  const [endTime, setEndTime] = useState(null)
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SECONDS)
  const [question, setQuestion] = useState(null)
  const [usedIds, setUsedIds] = useState([])
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCount, setWrongCount] = useState(0)
  const [feedback, setFeedback] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(TIME_ATTACK_BEST_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const runSavedRef = useRef(false)

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const difficultyMultiplier =
    source === 'global' ? activeDifficulty.multiplier : 1
  const baseHitPoints = Math.round(BASE_POINTS_PER_HIT * difficultyMultiplier)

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
    let isCancelled = false

    loadTimeAttackData(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        setValidChars(data.validChars)
        setAllAnimes(data.allAnimes)
        setPhase('ready')
        setTimeLeft(ROUND_DURATION_SECONDS)
        setEndTime(null)
        setQuestion(null)
        setFeedback(null)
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
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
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
      if (!versus?.enabled && score > 0) {
        onSaveScore?.({
          gameId: 'time-attack',
          modeLabel: getModeLabel(),
          score,
          details: {
            correct: correctCount,
            total: correctCount + wrongCount,
            maxCombo,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier: difficultyMultiplier,
          },
        })
      }
    }
  }, [
    phase,
    score,
    correctCount,
    wrongCount,
    maxCombo,
    versus,
    onSaveScore,
    getModeLabel,
    source,
    difficulty,
    difficultyMultiplier,
  ])

  useEffect(() => {
    if (!feedback || phase !== 'playing') return

    const timerId = setTimeout(() => {
      const nextUsed = usedIds.length >= validChars.length ? [] : usedIds
      const nextQuestion = generateTimeAttackQuestion(
        validChars,
        allAnimes,
        nextUsed
      )
      setQuestion(nextQuestion)
      setUsedIds([...nextUsed, nextQuestion.character.id])
      setFeedback(null)
    }, 280)

    return () => clearTimeout(timerId)
  }, [feedback, phase, usedIds, validChars, allAnimes])

  const handleSelectOption = useCallback(
    (selectedAnime) => {
      if (phase !== 'playing' || feedback !== null || !question) return

      const isCorrect = selectedAnime === question.correctAnime

      if (isCorrect) {
        const nextCombo = combo + 1
        const comboMultiplier = getComboMultiplier(nextCombo)
        const pointsEarned = Math.round(
          BASE_POINTS_PER_HIT * comboMultiplier * difficultyMultiplier
        )
        const nextScore = score + pointsEarned

        setCombo(nextCombo)
        setMaxCombo((prev) => Math.max(prev, nextCombo))
        setCorrectCount((prev) => prev + 1)
        setScore(nextScore)

        if (versus?.enabled) {
          versus.onAwardPoints(versus.currentTurn, pointsEarned)
        } else if (nextScore > currentBestScore) {
          const updatedBest = { ...bestScores, [recordKey]: nextScore }
          setBestScores(updatedBest)
          localStorage.setItem(
            TIME_ATTACK_BEST_KEY,
            JSON.stringify(updatedBest)
          )
        }

        setFeedback({
          selectedAnime,
          isCorrect: true,
          pointsEarned,
        })
      } else {
        setCombo(0)
        setWrongCount((prev) => prev + 1)
        setFeedback({
          selectedAnime,
          isCorrect: false,
          pointsEarned: 0,
        })
      }
    },
    [
      phase,
      feedback,
      question,
      combo,
      score,
      versus,
      currentBestScore,
      bestScores,
      recordKey,
      difficultyMultiplier,
    ]
  )

  useEffect(() => {
    if (phase !== 'playing') return

    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      const keyMap = {
        1: 0,
        ArrowUp: 0,
        2: 1,
        ArrowLeft: 1,
        3: 2,
        ArrowRight: 2,
        4: 3,
        ArrowDown: 3,
      }

      const optionIndex = keyMap[event.key]
      if (optionIndex !== undefined && question?.options[optionIndex]) {
        event.preventDefault()
        handleSelectOption(question.options[optionIndex])
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, question, handleSelectOption])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadTimeAttackData(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        setValidChars(data.validChars)
        setAllAnimes(data.allAnimes)
        setPhase('ready')
        setTimeLeft(ROUND_DURATION_SECONDS)
        setEndTime(null)
        setQuestion(null)
        setFeedback(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los datos')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading || phase === 'playing') return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setPhase('ready')
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading || phase === 'playing') return

    setLoading(true)
    setError(null)
    setPhase('ready')
    setDifficulty(newDifficulty)
  }

  function handleStartGame() {
    if (validChars.length === 0) return

    runSavedRef.current = false
    const firstQuestion = generateTimeAttackQuestion(validChars, allAnimes, [])
    setQuestion(firstQuestion)
    setUsedIds([firstQuestion.character.id])
    setScore(0)
    setCombo(0)
    setMaxCombo(0)
    setCorrectCount(0)
    setWrongCount(0)
    setFeedback(null)
    setTimeLeft(ROUND_DURATION_SECONDS)
    setEndTime(Date.now() + ROUND_DURATION_SECONDS * 1000)
    setPhase('playing')
  }

  function handleFinishTurn() {
    setPhase('ready')
    setTimeLeft(ROUND_DURATION_SECONDS)
    setEndTime(null)
    setQuestion(null)
    setScore(0)
    setCombo(0)
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const nextMultiplier = getComboMultiplier(combo + 1)

  function renderOptionButton(option, index) {
    const badge = OPTION_BADGES[index]
    const isSelected = feedback?.selectedAnime === option
    const isCorrectOption = option === question?.correctAnime

    let styleClass =
      'bg-slate-900 border-slate-700 hover:border-amber-400 hover:bg-slate-800 text-white'

    if (feedback) {
      if (isCorrectOption) {
        styleClass =
          'bg-emerald-600/25 border-emerald-400 text-emerald-200 shadow-lg shadow-emerald-500/15'
      } else if (isSelected) {
        styleClass = 'bg-rose-600/25 border-rose-500 text-rose-200'
      } else {
        styleClass = 'bg-slate-900/50 border-slate-800 text-slate-500'
      }
    }

    return (
      <button
        key={option}
        type="button"
        onClick={() => handleSelectOption(option)}
        disabled={feedback !== null}
        className={`w-full px-4 py-3.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${styleClass}`}
      >
        <span className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-950/80 border border-slate-700 text-amber-300 shrink-0">
          {badge.keyLabel}
        </span>
        <span className="font-semibold text-sm line-clamp-2">{option}</span>
      </button>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            onClick={() => handleSelectSource('global')}
            disabled={loading || phase === 'playing'}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              phase === 'playing'
                ? 'opacity-50 cursor-not-allowed'
                : 'cursor-pointer'
            } ${
              source === 'global'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({activeDifficulty.shortLabel})
          </button>

          <button
            onClick={() => handleSelectSource('user')}
            disabled={loading || !singlePlayer || phase === 'playing'}
            title={
              singlePlayer
                ? `Jugar con personajes de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer || phase === 'playing'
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
              disabled={loading || phase === 'playing'}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                phase === 'playing'
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer'
              } ${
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
                disabled={loading || phase === 'playing'}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  phase === 'playing'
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

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Preparando personajes para Time Attack...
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
      ) : phase === 'ready' ? (
        <div className="max-w-xl mx-auto bg-slate-900 border border-amber-500/30 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="text-4xl">⚡</div>
          <h2 className="text-2xl font-bold text-white">
            {versus?.enabled
              ? `Turno de @${activePlayer?.name}: 60 segundos`
              : '¿Listo para 60 segundos a contrarreloj?'}
          </h2>
          <p className="text-sm text-slate-400">
            Adivina a qué anime pertenece cada personaje. Base:{' '}
            <strong className="text-lime-400">+{baseHitPoints} pts</strong>
            {difficultyMultiplier > 1 && (
              <span className="text-amber-300 font-bold">
                {' '}
                (×{difficultyMultiplier})
              </span>
            )}{' '}
            y combo hasta <strong className="text-amber-300">×3</strong>.
          </p>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs text-slate-300">
            Controles: ratón, teclas{' '}
            <strong className="text-amber-300">1-4</strong> o{' '}
            <strong className="text-amber-300">flechas ↑ ← → ↓</strong>
          </div>

          {!versus?.enabled && (
            <p className="text-xs text-slate-400">
              🏆 Tu récord en esta categoría:{' '}
              <strong className="text-amber-400">{currentBestScore} pts</strong>
            </p>
          )}

          <p className="text-xs text-slate-500">
            Catálogo: {validChars.length} personajes de {allAnimes.length} animes
          </p>

          <button
            onClick={handleStartGame}
            className="px-8 py-3.5 rounded-xl font-bold text-base bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer shadow-lg shadow-amber-500/20"
          >
            ▶ Empezar 60 segundos
          </button>
        </div>
      ) : phase === 'playing' && question ? (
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

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
              Puntos ronda:{' '}
              <strong className="text-indigo-300 text-base">{score}</strong>
              {difficultyMultiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{difficultyMultiplier})
                </span>
              )}
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
              🔥 Combo:{' '}
              <strong className="text-amber-400">{combo}</strong>{' '}
              <span className="text-xs text-emerald-300 font-bold ml-1">
                (Siguiente: ×{nextMultiplier})
              </span>
            </div>
          </div>

          <div className="max-w-sm mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-xl">
            <div className="w-24 h-32 rounded-xl overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
              <img
                src={question.character.image}
                alt={question.character.name}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                ⚡ ¿De qué anime es?
              </span>
              <h2 className="text-xl font-bold text-white mt-1 line-clamp-2">
                {question.character.name}
              </h2>
              {feedback && (
                <p
                  className={`text-xs font-bold mt-2 ${
                    feedback.isCorrect ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {feedback.isCorrect
                    ? `✓ +${feedback.pointsEarned} pts`
                    : `✕ Era ${question.correctAnime}`}
                </p>
              )}
            </div>
          </div>

          <div className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 sm:w-2/3 sm:mx-auto w-full">
              {renderOptionButton(question.options[0], 0)}
            </div>
            <div>{renderOptionButton(question.options[1], 1)}</div>
            <div>{renderOptionButton(question.options[2], 2)}</div>
            <div className="sm:col-span-2 sm:w-2/3 sm:mx-auto w-full">
              {renderOptionButton(question.options[3], 3)}
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-xl mx-auto bg-slate-900 border border-amber-500/40 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="text-4xl">🏁</div>
          <h2 className="text-2xl font-extrabold text-white">
            {versus?.enabled
              ? `¡Tiempo agotado para @${activePlayer?.name}!`
              : '¡Tiempo agotado!'}
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <p className="text-xs text-slate-400">Puntos</p>
              <p className="text-2xl font-extrabold text-amber-300">{score}</p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <p className="text-xs text-slate-400">Aciertos</p>
              <p className="text-2xl font-extrabold text-emerald-400">
                {correctCount}
                <span className="text-xs text-slate-500 font-normal">
                  /{correctCount + wrongCount}
                </span>
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <p className="text-xs text-slate-400">Combo máx.</p>
              <p className="text-2xl font-extrabold text-indigo-300">
                {maxCombo}
              </p>
            </div>
          </div>

          {!versus?.enabled && (
            <p className="text-sm text-slate-300">
              🏆 Mejor marca en esta categoría:{' '}
              <strong className="text-amber-400">{currentBestScore} pts</strong>
            </p>
          )}

          {versus?.enabled ? (
            <button
              onClick={handleFinishTurn}
              className="px-7 py-3 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
            >
              Pasar turno a @{nextPlayer?.name} →
            </button>
          ) : (
            <button
              onClick={handleStartGame}
              className="px-7 py-3 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
            >
              ↻ Jugar otros 60s
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default TimeAttack