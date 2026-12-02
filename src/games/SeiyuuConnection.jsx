import { useEffect, useState } from 'react'
import {
  fetchMultiplayerSeiyuuDataset,
  fetchSeiyuuGlobalDataset,
  fetchUserSeiyuuDataset,
} from '../services/anilistApi'

const SEIYUU_STATS_KEY = 'seiyuu_stats_by_key'
const BASE_POINTS_PER_HIT = 20

const DIFFICULTY_OPTIONS = [
  {
    id: 'top150',
    label: 'Fácil · Top 150 animes',
    shortLabel: 'Top 150',
    ratio: 0.375,
    multiplier: 1,
    badgeText: '×1 pts',
    activeClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'top275',
    label: 'Normal · Top 275 animes',
    shortLabel: 'Top 275',
    ratio: 0.6875,
    multiplier: 1.5,
    badgeText: '×1.5 pts',
    activeClass: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'top400',
    label: 'Difícil · Top 400 animes',
    shortLabel: 'Top 400',
    ratio: 1,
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
}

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

function sliceDatasetByRatio(dataset, ratio) {
  if (!dataset || ratio >= 1) return dataset

  const limit = Math.max(20, Math.floor(dataset.characters.length * ratio))
  const characters = dataset.characters.slice(0, limit)

  const vaGroups = new Map()
  for (const char of characters) {
    const vaId = char.primaryVa.id
    if (!vaGroups.has(vaId)) {
      vaGroups.set(vaId, [])
    }
    vaGroups.get(vaId).push(char)
  }

  const validPromptIds = []
  for (const char of characters) {
    const sameVaChars = vaGroups.get(char.primaryVa.id) || []
    const hasPartner = sameVaChars.some(
      (other) => other.id !== char.id && other.name !== char.name
    )
    if (!hasPartner) continue

    const distractorsCount = characters.filter(
      (other) =>
        other.id !== char.id &&
        !other.vaIds.some((id) => char.vaIds.includes(id))
    ).length

    if (distractorsCount >= 3) {
      validPromptIds.push(char.id)
    }
  }

  if (validPromptIds.length === 0) return dataset
  return { characters, validPromptIds }
}

function generateSeiyuuQuestion(dataset, usedPromptIds = []) {
  const { characters, validPromptIds } = dataset

  let candidateIds = validPromptIds.filter((id) => !usedPromptIds.includes(id))
  if (candidateIds.length === 0) {
    candidateIds = validPromptIds
  }

  const promptId =
    candidateIds[Math.floor(Math.random() * candidateIds.length)]
  const promptChar = characters.find((c) => c.id === promptId)

  const correctCandidates = characters.filter(
    (c) =>
      c.id !== promptChar.id &&
      c.name !== promptChar.name &&
      c.primaryVa.id === promptChar.primaryVa.id
  )
  const correctChar =
    correctCandidates[Math.floor(Math.random() * correctCandidates.length)]

  const wrongPool = shuffleArray(
    characters.filter(
      (c) =>
        c.id !== promptChar.id &&
        c.id !== correctChar.id &&
        !c.vaIds.some((vaId) => promptChar.vaIds.includes(vaId))
    )
  )

  const wrongOptions = []
  const seenVaIds = new Set([promptChar.primaryVa.id])

  for (const candidate of wrongPool) {
    if (wrongOptions.length >= 3) break
    if (!seenVaIds.has(candidate.primaryVa.id)) {
      wrongOptions.push(candidate)
      seenVaIds.add(candidate.primaryVa.id)
    }
  }

  for (const candidate of wrongPool) {
    if (wrongOptions.length >= 3) break
    if (!wrongOptions.some((opt) => opt.id === candidate.id)) {
      wrongOptions.push(candidate)
    }
  }

  return {
    promptChar,
    correctCharId: correctChar.id,
    voiceActor: promptChar.primaryVa,
    options: shuffleArray([correctChar, ...wrongOptions]),
  }
}

async function loadSeiyuuDataset(
  source,
  difficultyRatio,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (source === 'multi' && player1 && player2) {
    return fetchMultiplayerSeiyuuDataset(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchUserSeiyuuDataset(singlePlayer.name, includePlanning)
  }

  const fullDataset = await fetchSeiyuuGlobalDataset(8)
  return sliceDatasetByRatio(fullDataset, difficultyRatio)
}

function SeiyuuConnection({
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
  const [difficulty, setDifficulty] = useState('top275')
  const [dataset, setDataset] = useState(null)
  const [question, setQuestion] = useState(null)
  const [usedPromptIds, setUsedPromptIds] = useState([])
  const [selectedOptionId, setSelectedOptionId] = useState(null)
  const [currentStreak, setCurrentStreak] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(SEIYUU_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1
  const pointsPerHit = Math.round(BASE_POINTS_PER_HIT * multiplier)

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

    loadSeiyuuDataset(
      source,
      activeDifficulty.ratio,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        const firstQuestion = generateSeiyuuQuestion(data, [])
        setDataset(data)
        setQuestion(firstQuestion)
        setUsedPromptIds([firstQuestion.promptChar.id])
        setSelectedOptionId(null)
        setCurrentStreak(0)
        setScoreRowId(null)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los actores de voz')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    activeDifficulty.ratio,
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
    return `Global (${activeDifficulty.shortLabel} animes)`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadSeiyuuDataset(
      source,
      activeDifficulty.ratio,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const firstQuestion = generateSeiyuuQuestion(data, [])
        setDataset(data)
        setQuestion(firstQuestion)
        setUsedPromptIds([firstQuestion.promptChar.id])
        setSelectedOptionId(null)
        setCurrentStreak(0)
        setScoreRowId(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los actores de voz')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSelectedOptionId(null)
    setCurrentStreak(0)
    setScoreRowId(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setSelectedOptionId(null)
    setCurrentStreak(0)
    setScoreRowId(null)
    setDifficulty(newDifficulty)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(SEIYUU_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleSelectOption(option) {
    if (selectedOptionId !== null || !question) return

    setSelectedOptionId(option.id)
    const isCorrect = option.id === question.correctCharId

    if (isCorrect) {
      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, pointsPerHit)
      } else {
        const nextStreak = currentStreak + 1
        setCurrentStreak(nextStreak)
        const totalPoints = nextStreak * pointsPerHit

        saveStats({
          played: stats.played + 1,
          won: stats.won + 1,
          streak: nextStreak,
          bestStreak: Math.max(stats.bestStreak, nextStreak),
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'seiyuu',
          modeLabel: getModeLabel(),
          score: totalPoints,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
            lastPrompt: question.promptChar.name,
            lastSeiyuu: question.voiceActor.name,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
    } else if (!versus?.enabled) {
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
    }
  }

  function handleNextRound() {
    if (!dataset) return

    const wasCorrect = selectedOptionId === question?.correctCharId
    if (!wasCorrect && !versus?.enabled) {
      setCurrentStreak(0)
      setScoreRowId(null)
    }

    const nextUsed =
      usedPromptIds.length >= dataset.validPromptIds.length ? [] : usedPromptIds
    const nextQuestion = generateSeiyuuQuestion(dataset, nextUsed)
    setQuestion(nextQuestion)
    setUsedPromptIds([...nextUsed, nextQuestion.promptChar.id])
    setSelectedOptionId(null)
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isAnswered = selectedOptionId !== null
  const isCorrectAnswer =
    isAnswered && selectedOptionId === question?.correctCharId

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
            🌍 Global ({activeDifficulty.shortLabel} animes)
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
          Cargando personajes y actores de voz japoneses...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Por acierto:{' '}
              <strong className="text-lime-400">+{pointsPerHit} pts</strong>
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
                    {currentStreak}{' '}
                    {currentStreak === 1 ? 'acierto' : 'aciertos'}
                  </strong>{' '}
                  <span className="text-xs text-slate-400">
                    ({currentStreak * pointsPerHit} pts)
                  </span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  🏆 Mejor racha:{' '}
                  <strong className="text-amber-400">
                    {stats.bestStreak}
                  </strong>{' '}
                  <span className="text-xs text-slate-400">
                    ({stats.bestStreak * pointsPerHit} pts)
                  </span>
                </div>
              </>
            )}
            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
              Personajes jugables: {dataset.validPromptIds.length}
            </div>
          </div>

          <div className="max-w-md mx-auto bg-slate-900 border border-sky-500/40 rounded-2xl p-5 flex items-center gap-4 shadow-xl">
            <div className="w-24 h-32 rounded-xl overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
              <img
                src={question.promptChar.image}
                alt={question.promptChar.name}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                🎙️ ¿Quién comparte voz con...?
              </span>
              <h2 className="text-xl font-bold text-white mt-1 line-clamp-2">
                {question.promptChar.name}
              </h2>
              <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                {question.promptChar.animeTitle}
              </p>
            </div>
          </div>

          {isAnswered && (
            <div className="max-w-md mx-auto bg-slate-900/90 border border-slate-700 rounded-2xl p-3 flex items-center justify-center gap-3">
              {question.voiceActor.image && (
                <img
                  src={question.voiceActor.image}
                  alt={question.voiceActor.name}
                  className="w-11 h-11 rounded-full object-cover border border-sky-400/50"
                />
              )}
              <div className="text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Seiyuu japonés
                </p>
                <p className="text-sm font-bold text-white">
                  {question.voiceActor.name}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {question.options.map((option) => {
              const isSelected = selectedOptionId === option.id
              const isRightOption = option.id === question.correctCharId

              let borderClass =
                'border-slate-800 hover:border-sky-400/70 bg-slate-900'
              if (isAnswered) {
                if (isRightOption) {
                  borderClass =
                    'border-emerald-400 bg-emerald-950/30 shadow-lg shadow-emerald-500/15'
                } else if (isSelected) {
                  borderClass =
                    'border-rose-500 bg-rose-950/30 shadow-lg shadow-rose-500/15'
                } else {
                  borderClass = 'border-slate-800/60 bg-slate-900/50 opacity-55'
                }
              }

              return (
                <button
                  key={option.id}
                  onClick={() => handleSelectOption(option)}
                  disabled={isAnswered}
                  className={`rounded-2xl border overflow-hidden text-left flex flex-col transition-all ${
                    !isAnswered ? 'cursor-pointer hover:-translate-y-0.5' : ''
                  } ${borderClass}`}
                >
                  <div className="h-56 sm:h-64 w-full bg-slate-800 overflow-hidden relative">
                    <img
                      src={option.image}
                      alt={option.name}
                      className="w-full h-full object-cover object-top"
                    />
                    {isAnswered && isRightOption && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-600 text-white">
                        ✓ Correcto
                      </span>
                    )}
                    {isAnswered && isSelected && !isRightOption && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-xs font-bold bg-rose-600 text-white">
                        ✕ Fallo
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <h3 className="font-bold text-sm text-white line-clamp-2">
                      {option.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                      {option.animeTitle}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>

          {isAnswered && (
            <div
              className={`max-w-xl mx-auto rounded-2xl p-5 text-center border ${
                isCorrectAnswer
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <p
                className={`text-lg font-bold mb-3 ${
                  isCorrectAnswer ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isCorrectAnswer
                  ? versus?.enabled
                    ? `¡Correcto! +${pointsPerHit} pts para @${activePlayer?.name}.`
                    : `¡Correcto! Racha: ${currentStreak} (${currentStreak * pointsPerHit} pts)`
                  : versus?.enabled
                    ? `¡Fallaste! 0 pts para @${activePlayer?.name}.`
                    : `¡Fallaste! Fin de la racha de ${currentStreak} ${
                        currentStreak === 1 ? 'acierto' : 'aciertos'
                      }.`}
              </p>
              <button
                onClick={handleNextRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : isCorrectAnswer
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

export default SeiyuuConnection