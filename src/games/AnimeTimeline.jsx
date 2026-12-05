import { useEffect, useRef, useState } from 'react'
import {
  fetchTimelineGlobalPool,
  fetchTimelineMultiplayerPool,
  fetchTimelineUserPool,
} from '../services/anilistApi'

const TIMELINE_STATS_KEY = 'anime_timeline_stats_by_key'
const TIMELINE_TARGET = 10 // 1 de referencia inicial + 9 aciertos = 10 en la línea temporal
const BASE_POINTS_PER_CORRECT = 15
const BASE_COMPLETION_BONUS = 25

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

const MONTH_NAMES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

function formatReleaseDate(startDate) {
  if (!startDate || !startDate.year) return 'Fecha desconocida'
  const { year, month, day } = startDate
  if (month && day) {
    return `${day} ${MONTH_NAMES[month - 1] || month} ${year}`
  }
  if (month) {
    return `${MONTH_NAMES[month - 1] || month} ${year}`
  }
  return `${year}`
}

function compareStartDates(a, b) {
  if (!a?.year || !b?.year) return 0
  if (a.year !== b.year) return a.year < b.year ? -1 : 1

  if (!a.month || !b.month) return 0
  if (a.month !== b.month) return a.month < b.month ? -1 : 1

  if (!a.day || !b.day) return 0
  if (a.day !== b.day) return a.day < b.day ? -1 : 1

  return 0
}

function getDateIdentityKey(startDate) {
  if (!startDate?.year) return 'unknown'
  return `${startDate.year}-${startDate.month || 0}-${startDate.day || 0}`
}

function isPlacementValid(timeline, card, slotIndex) {
  const left = slotIndex > 0 ? timeline[slotIndex - 1] : null
  const right = slotIndex < timeline.length ? timeline[slotIndex] : null

  if (left && compareStartDates(left.startDate, card.startDate) > 0) {
    return false
  }
  if (right && compareStartDates(card.startDate, right.startDate) > 0) {
    return false
  }
  return true
}

function findValidSlotRange(timeline, card) {
  const validSlots = []
  for (let i = 0; i <= timeline.length; i++) {
    if (isPlacementValid(timeline, card, i)) {
      validSlots.push(i)
    }
  }
  return validSlots
}

function describeCorrectPosition(timeline, card) {
  const validSlots = findValidSlotRange(timeline, card)
  const slot = validSlots[0] ?? 0

  if (slot === 0) {
    return `antes de ${timeline[0].name}`
  }
  if (slot === timeline.length) {
    return `después de ${timeline[timeline.length - 1].name}`
  }
  return `entre ${timeline[slot - 1].name} y ${timeline[slot].name}`
}

function pickNextCard(pool, usedIds, timeline = []) {
  const available = pool.filter((item) => !usedIds.includes(item.id))
  if (available.length === 0) return null

  const timelineDateKeys = new Set(
    timeline.map((item) => getDateIdentityKey(item.startDate))
  )

  const distinctDateCandidates = available.filter(
    (item) => !timelineDateKeys.has(getDateIdentityKey(item.startDate))
  )

  const candidates =
    distinctDateCandidates.length > 0 ? distinctDateCandidates : available

  return candidates[Math.floor(Math.random() * candidates.length)]
}

function createInitialRound(pool) {
  if (!pool || pool.length < TIMELINE_TARGET) {
    throw new Error(
      `Se necesitan al menos ${TIMELINE_TARGET} elementos para crear un timeline.`
    )
  }

  const firstAnchor = pickNextCard(pool, [], [])
  const secondCard = pickNextCard(pool, [firstAnchor.id], [firstAnchor])

  if (!firstAnchor || !secondCard) {
    throw new Error('No hay suficientes cartas disponibles para empezar.')
  }

  return {
    timeline: [firstAnchor],
    currentCard: secondCard,
    usedIds: [firstAnchor.id, secondCard.id],
    selectedSlot: 1,
  }
}

function loadTimelinePool(
  source,
  mode,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (source === 'multi' && player1 && player2) {
    return fetchTimelineMultiplayerPool(
      player1.name,
      player2.name,
      mode,
      combineMode,
      includePlanning
    )
  }

  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchTimelineUserPool(singlePlayer.name, mode, includePlanning)
  }

  return fetchTimelineGlobalPool(mode, globalPages)
}

function AnimeTimeline({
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
  const [mode, setMode] = useState('animes')
  const [pool, setPool] = useState([])
  const [timeline, setTimeline] = useState([])
  const [currentCard, setCurrentCard] = useState(null)
  const [usedIds, setUsedIds] = useState([])
  const [selectedSlot, setSelectedSlot] = useState(0)
  const [dragOverSlot, setDragOverSlot] = useState(null)
  const [isDragging, setIsDragging] = useState(false)

  const [correctCount, setCorrectCount] = useState(0)
  const [lives, setLives] = useState(0)
  const [milestonesEarned, setMilestonesEarned] = useState({
    three: false,
    seven: false,
  })
  const [lastPlacedId, setLastPlacedId] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [status, setStatus] = useState('playing')
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [roundScore, setRoundScore] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(TIMELINE_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const slotRefs = useRef([])
  const keyActionRef = useRef(null)

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1
  const pointsPerCorrect = Math.round(BASE_POINTS_PER_CORRECT * multiplier)
  const completionBonus = Math.round(BASE_COMPLETION_BONUS * multiplier)

  let statsKey = `global-${difficulty}-${mode}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}-${mode}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}-${mode}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadTimelinePool(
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
        const round = createInitialRound(data)
        setPool(data)
        setTimeline(round.timeline)
        setCurrentCard(round.currentCard)
        setUsedIds(round.usedIds)
        setSelectedSlot(round.selectedSlot)
        setCorrectCount(0)
        setLives(0)
        setMilestonesEarned({ three: false, seven: false })
        setLastPlacedId(null)
        setFeedback(null)
        setStatus('playing')
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setRoundScore(0)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(
          err.message || 'No se pudo cargar el catálogo de Anime Timeline'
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

  useEffect(() => {
    const el = slotRefs.current[selectedSlot]
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
    }
  }, [selectedSlot, timeline.length])

  function getModeLabel() {
    const typeText = mode === 'characters' ? 'Personajes' : 'Animes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${typeText}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${typeText}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${typeText}`
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(TIMELINE_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadTimelinePool(
      source,
      mode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const round = createInitialRound(data)
        setPool(data)
        setTimeline(round.timeline)
        setCurrentCard(round.currentCard)
        setUsedIds(round.usedIds)
        setSelectedSlot(round.selectedSlot)
        setCorrectCount(0)
        setLives(0)
        setMilestonesEarned({ three: false, seven: false })
        setLastPlacedId(null)
        setFeedback(null)
        setStatus('playing')
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setRoundScore(0)
        setLoading(false)
      })
      .catch((err) => {
        setError(
          err.message || 'No se pudo cargar el catálogo de Anime Timeline'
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
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setDifficulty(newDifficulty)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return
    setLoading(true)
    setError(null)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setMode(newMode)
  }

  function handleStartNewRound() {
    const keepRunAlive = status === 'won' && !versus?.enabled
    if (!keepRunAlive && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    try {
      const round = createInitialRound(pool)
      setTimeline(round.timeline)
      setCurrentCard(round.currentCard)
      setUsedIds(round.usedIds)
      setSelectedSlot(round.selectedSlot)
      setCorrectCount(0)
      setLives(0)
      setMilestonesEarned({ three: false, seven: false })
      setLastPlacedId(null)
      setFeedback(null)
      setStatus('playing')
      setRoundScore(0)

      if (versus?.enabled) {
        versus.onNextTurn()
      }
    } catch (err) {
      setError(err.message)
    }
  }

  async function handlePlaceCard(slotIndex) {
    if (
      status !== 'playing' ||
      loading ||
      !currentCard ||
      slotIndex < 0 ||
      slotIndex > timeline.length
    ) {
      return
    }

    const valid = isPlacementValid(timeline, currentCard, slotIndex)

    if (valid) {
      const nextTimeline = [
        ...timeline.slice(0, slotIndex),
        currentCard,
        ...timeline.slice(slotIndex),
      ]
      const nextCorrect = correctCount + 1

      let bonusLifeText = ''
      let nextLives = lives
      const nextMilestones = { ...milestonesEarned }

      if (nextCorrect === 3 && !milestonesEarned.three) {
        nextLives += 1
        nextMilestones.three = true
        bonusLifeText = ' · 🎉 ¡Hito de 3 aciertos! +1 ❤️ Vida extra'
      } else if (nextCorrect === 7 && !milestonesEarned.seven) {
        nextLives += 1
        nextMilestones.seven = true
        bonusLifeText = ' · 🎉 ¡Hito de 7 aciertos! +1 ❤️ Vida extra'
      }

      const completed = nextTimeline.length >= TIMELINE_TARGET
      const pointsEarned =
        pointsPerCorrect + (completed ? completionBonus : 0)
      const nextRoundScore = roundScore + pointsEarned

      setTimeline(nextTimeline)
      setCorrectCount(nextCorrect)
      setLives(nextLives)
      setMilestonesEarned(nextMilestones)
      setLastPlacedId(currentCard.id)
      setRoundScore(nextRoundScore)

      let nextRunStreak = runStreak
      let nextRunScore = runScore

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, pointsEarned)
      } else {
        nextRunStreak = runStreak + 1
        nextRunScore = runScore + pointsEarned
        setRunStreak(nextRunStreak)
        setRunScore(nextRunScore)

        saveStats({
          played: completed ? stats.played + 1 : stats.played,
          won: completed ? stats.won + 1 : stats.won,
          streak: nextRunStreak,
          bestStreak: Math.max(stats.bestStreak, nextRunStreak),
          totalScore: stats.totalScore + pointsEarned,
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'anime-timeline',
          modeLabel: getModeLabel(),
          score: nextRunScore,
          details: {
            streak: nextRunStreak,
            correct: nextRunStreak,
            timelinesCompleted: Math.floor(
              nextRunStreak / (TIMELINE_TARGET - 1)
            ),
            timelineLength: nextTimeline.length,
            completed,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }

      if (completed) {
        setFeedback({
          type: 'win',
          message: `✅ ${currentCard.name} (${formatReleaseDate(currentCard.startDate)}) completó el timeline de ${TIMELINE_TARGET}.`,
        })
        setCurrentCard(null)
        setStatus('won')
        return
      }

      const nextCard = pickNextCard(pool, usedIds, nextTimeline)
      if (!nextCard) {
        setFeedback({
          type: 'win',
          message: `✅ ${currentCard.name} (${formatReleaseDate(currentCard.startDate)}) colocado. ¡No quedan más cartas en el catálogo!`,
        })
        setCurrentCard(null)
        setStatus('won')
        return
      }

      setFeedback({
        type: 'success',
        message: `✅ ¡Correcto! ${currentCard.name} salió el ${formatReleaseDate(currentCard.startDate)}.${bonusLifeText}`,
      })
      setCurrentCard(nextCard)
      setUsedIds((prev) => [...prev, nextCard.id])
      setSelectedSlot(Math.min(slotIndex + 1, nextTimeline.length))

      if (versus?.enabled) {
        versus.onNextTurn()
      }
      return
    }

    const correctWhere = describeCorrectPosition(timeline, currentCard)
    const releaseText = formatReleaseDate(currentCard.startDate)

    if (lives > 0) {
      const nextLives = lives - 1
      const nextCard = pickNextCard(pool, usedIds, timeline)

      if (!nextCard) {
        setLives(0)
        setStatus('lost')
        setFeedback({
          type: 'loss',
          message: `❌ ${currentCard.name} salió el ${releaseText} (iba ${correctWhere}). No quedan más cartas disponibles.`,
        })
        if (!versus?.enabled) {
          saveStats({
            ...stats,
            played: stats.played + 1,
            streak: 0,
          })
        }
        return
      }

      setLives(nextLives)
      setFeedback({
        type: 'saved',
        message: `💔 Fallaste con ${currentCard.name} (${releaseText}, iba ${correctWhere}). Usaste 1 ❤️ vida extra.`,
      })
      setCurrentCard(nextCard)
      setUsedIds((prev) => [...prev, nextCard.id])

      if (versus?.enabled) {
        versus.onNextTurn()
      }
      return
    }

    setFeedback({
      type: 'loss',
      message: `💥 ${currentCard.name} salió el ${releaseText} (iba ${correctWhere}).`,
    })
    setStatus('lost')

    if (!versus?.enabled) {
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
    }
  }

  useEffect(() => {
    keyActionRef.current = {
      canPlay:
        status === 'playing' && !loading && !error && Boolean(currentCard),
      timelineLength: timeline.length,
      selectedSlot,
      placeAtSelected: () => handlePlaceCard(selectedSlot),
    }
  })

  useEffect(() => {
    function handleKeyDown(event) {
      const state = keyActionRef.current
      if (!state || !state.canPlay) return

      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setSelectedSlot((prev) => Math.max(0, prev - 1))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setSelectedSlot((prev) => Math.min(state.timelineLength, prev + 1))
      } else if (event.key === 'Enter') {
        if (
          tag === 'BUTTON' &&
          document.activeElement?.dataset?.timelineSlot !== 'true'
        ) {
          return
        }
        event.preventDefault()
        state.placeAtSelected()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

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
                ? 'bg-sky-600 text-white'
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
                  ? 'bg-sky-600 text-white cursor-pointer'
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
                  ? 'bg-sky-600 text-white'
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

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Categoría:
          </span>
          <button
            onClick={() => handleSelectMode('animes')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'animes'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🎬 Animes (Fecha de estreno)
          </button>
          <button
            onClick={() => handleSelectMode('characters')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'characters'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🧑‍🎤 Personajes (Primer debut en anime)
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Ordenando fechas cronológicas...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-sky-500/30 text-sm">
              Timeline:{' '}
              <strong className="text-sky-300">
                {timeline.length} / {TIMELINE_TARGET}
              </strong>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Por acierto:{' '}
              <strong className="text-lime-400">+{pointsPerCorrect} pts</strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{multiplier})
                </span>
              )}
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-rose-500/30 text-sm flex items-center gap-2">
              <span>Vidas extra:</span>
              <strong className="text-rose-300">
                {lives > 0 ? '❤️'.repeat(lives) : '0 (Sin vidas)'}
              </strong>
              <span className="text-[11px] text-slate-400">
                (Hitos: {milestonesEarned.three ? '3✓' : '3'} y{' '}
                {milestonesEarned.seven ? '7✓' : '7'})
              </span>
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
              Catálogo: {pool.length}
            </div>
          </div>

          {status === 'playing' && currentCard && (
            <div className="max-w-xl mx-auto bg-slate-900 border border-sky-500/40 rounded-2xl p-4 sm:p-5 shadow-xl">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', String(currentCard.id))
                    setIsDragging(true)
                  }}
                  onDragEnd={() => {
                    setIsDragging(false)
                    setDragOverSlot(null)
                  }}
                  className={`w-28 sm:w-32 shrink-0 rounded-xl border-2 bg-slate-950 overflow-hidden shadow-lg transition cursor-grab active:cursor-grabbing ${
                    isDragging
                      ? 'opacity-60 scale-95 border-amber-400'
                      : 'border-sky-400 hover:border-amber-300'
                  }`}
                >
                  <div className="h-36 w-full bg-slate-800 overflow-hidden">
                    <img
                      src={currentCard.image}
                      alt={currentCard.name}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2 text-center bg-slate-950">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Arrastrar ✋
                    </p>
                  </div>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[11px] font-bold text-sky-300">
                    {versus?.enabled
                      ? `Turno de @${activePlayer?.name}`
                      : `Carta por colocar (#${correctCount + 1})`}
                  </div>

                  <h3 className="text-xl font-extrabold text-white leading-snug">
                    {currentCard.name}
                  </h3>

                  {currentCard.secondaryTitle && (
                    <p className="text-xs text-slate-400">
                      {currentCard.secondaryTitle}
                    </p>
                  )}

                  {mode === 'animes' && currentCard.subtitle && (
                    <p className="text-xs text-slate-400">
                      Estudio / Formato: {currentCard.subtitle}
                    </p>
                  )}

                  {mode === 'characters' && (
                    <p className="text-xs text-amber-300/90">
                      Pista: se toma la fecha de su primer debut en anime.
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      onClick={() =>
                        setSelectedSlot((prev) => Math.max(0, prev - 1))
                      }
                      disabled={selectedSlot === 0}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                      ← Anterior
                    </button>
                    <button
                      onClick={() => handlePlaceCard(selectedSlot)}
                      className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition cursor-pointer"
                    >
                      Colocar en ranura #{selectedSlot + 1} (Enter)
                    </button>
                    <button
                      onClick={() =>
                        setSelectedSlot((prev) =>
                          Math.min(timeline.length, prev + 1)
                        )
                      }
                      disabled={selectedSlot === timeline.length}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                      Siguiente →
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    Controles: arrastra la carta a una ranura, o usa flechas{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      ←
                    </kbd>{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      →
                    </kbd>{' '}
                    y{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      Enter
                    </kbd>
                    .
                  </p>
                </div>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`max-w-2xl mx-auto rounded-xl px-4 py-3 text-sm text-center font-medium border ${
                feedback.type === 'success' || feedback.type === 'win'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : feedback.type === 'saved'
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.message}
            </div>
          )}

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3 px-1">
              <span>⏪ Más antiguo (Antes)</span>
              <span>Más reciente (Después) ⏩</span>
            </div>

            <div className="flex items-stretch gap-2 overflow-x-auto pb-3 pt-1 px-1">
              {timeline.map((item, idx) => (
                <div key={item.id} className="flex items-stretch gap-2 shrink-0">
                  {status === 'playing' && (
                    <button
                      type="button"
                      data-timeline-slot="true"
                      ref={(el) => {
                        slotRefs.current[idx] = el
                      }}
                      onClick={() => {
                        setSelectedSlot(idx)
                        handlePlaceCard(idx)
                      }}
                      onDragOver={(e) => {
                        e.preventDefault()
                        if (dragOverSlot !== idx) setDragOverSlot(idx)
                      }}
                      onDragLeave={() => {
                        if (dragOverSlot === idx) setDragOverSlot(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragOverSlot(null)
                        setIsDragging(false)
                        setSelectedSlot(idx)
                        handlePlaceCard(idx)
                      }}
                      className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all cursor-pointer shrink-0 ${
                        dragOverSlot === idx
                          ? 'w-24 bg-amber-500/20 border-amber-400 text-amber-200 scale-105'
                          : selectedSlot === idx
                            ? 'w-16 sm:w-20 bg-sky-500/20 border-sky-400 text-sky-200 shadow-lg shadow-sky-500/15'
                            : isDragging
                              ? 'w-14 bg-slate-800/80 border-slate-500 text-slate-300'
                              : 'w-10 sm:w-12 bg-slate-950/60 border-slate-700 hover:border-sky-400/70 text-slate-500 hover:text-sky-300'
                      }`}
                      title={`Colocar antes de ${item.name}`}
                    >
                      <span className="text-base font-black">+</span>
                      {(selectedSlot === idx || dragOverSlot === idx) && (
                        <span className="text-[9px] font-bold uppercase tracking-tight px-1 text-center leading-tight mt-1">
                          {dragOverSlot === idx ? 'Soltar' : 'Aquí'}
                        </span>
                      )}
                    </button>
                  )}

                  <div
                    className={`w-32 sm:w-36 rounded-xl border bg-slate-950 overflow-hidden flex flex-col shrink-0 transition ${
                      lastPlacedId === item.id
                        ? 'border-emerald-400 shadow-lg shadow-emerald-500/20'
                        : 'border-slate-700/90'
                    }`}
                  >
                    <div className="h-36 sm:h-40 w-full bg-slate-800 relative overflow-hidden">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-[10px] font-bold text-slate-300">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                      <p className="text-xs font-bold text-white line-clamp-2 leading-tight">
                        {item.name}
                      </p>
                      <div className="space-y-0.5">
                        <span className="inline-block w-full text-center px-1.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-[11px] font-extrabold text-sky-300">
                          📅 {formatReleaseDate(item.startDate)}
                        </span>
                        {mode === 'characters' && item.subtitle && (
                          <p className="text-[10px] text-slate-400 truncate text-center">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {status === 'playing' && (
                <button
                  type="button"
                  data-timeline-slot="true"
                  ref={(el) => {
                    slotRefs.current[timeline.length] = el
                  }}
                  onClick={() => {
                    setSelectedSlot(timeline.length)
                    handlePlaceCard(timeline.length)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragOverSlot !== timeline.length) {
                      setDragOverSlot(timeline.length)
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverSlot === timeline.length) {
                      setDragOverSlot(null)
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOverSlot(null)
                    setIsDragging(false)
                    setSelectedSlot(timeline.length)
                    handlePlaceCard(timeline.length)
                  }}
                  className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all cursor-pointer shrink-0 ${
                    dragOverSlot === timeline.length
                      ? 'w-24 bg-amber-500/20 border-amber-400 text-amber-200 scale-105'
                      : selectedSlot === timeline.length
                        ? 'w-16 sm:w-20 bg-sky-500/20 border-sky-400 text-sky-200 shadow-lg shadow-sky-500/15'
                        : isDragging
                          ? 'w-14 bg-slate-800/80 border-slate-500 text-slate-300'
                          : 'w-10 sm:w-12 bg-slate-950/60 border-slate-700 hover:border-sky-400/70 text-slate-500 hover:text-sky-300'
                  }`}
                  title="Colocar al final (más reciente)"
                >
                  <span className="text-base font-black">+</span>
                  {(selectedSlot === timeline.length ||
                    dragOverSlot === timeline.length) && (
                    <span className="text-[9px] font-bold uppercase tracking-tight px-1 text-center leading-tight mt-1">
                      {dragOverSlot === timeline.length ? 'Soltar' : 'Aquí'}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {status !== 'playing' && (
            <div
              className={`max-w-xl mx-auto rounded-2xl p-6 text-center border ${
                status === 'won'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <p
                className={`text-xl font-extrabold mb-2 ${
                  status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {status === 'won'
                  ? `⏳ ¡Timeline completado (${timeline.length}/${TIMELINE_TARGET})!`
                  : `💥 Fin de la racha (${timeline.length}/${TIMELINE_TARGET} en el tablero)`}
              </p>

              {status === 'lost' && currentCard && (
                <div className="flex items-center justify-center gap-3 my-4 bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-left max-w-sm mx-auto">
                  <img
                    src={currentCard.image}
                    alt={currentCard.name}
                    className="w-12 h-16 rounded-lg object-cover shrink-0"
                  />
                  <div>
                    <p className="text-xs font-bold text-white">
                      {currentCard.name}
                    </p>
                    <p className="text-xs text-amber-300 font-semibold">
                      📅 {formatReleaseDate(currentCard.startDate)}
                    </p>
                    {currentCard.subtitle && (
                      <p className="text-[11px] text-slate-400">
                        {currentCard.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {!versus?.enabled && (
                <p className="text-sm text-slate-300 mb-4">
                  {status === 'won' ? (
                    <>
                      Tablero: <strong className="text-emerald-300">+{roundScore} pts</strong> · Racha viva:{' '}
                      <strong className="text-amber-300">
                        {runStreak} {runStreak === 1 ? 'acierto' : 'aciertos'}
                      </strong>{' '}
                      (<strong className="text-indigo-300">{runScore} pts</strong> en el ranking).
                    </>
                  ) : (
                    <>
                      Racha final:{' '}
                      <strong className="text-amber-300">
                        {runStreak} {runStreak === 1 ? 'acierto' : 'aciertos'}
                      </strong>{' '}
                      (<strong className="text-indigo-300">{runScore} pts</strong> guardados en el ranking).
                    </>
                  )}
                </p>
              )}

              <button
                onClick={handleStartNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Nuevo Timeline (Turno de @${nextPlayer?.name}) →`
                  : status === 'won'
                    ? 'Continuar racha (Nuevo Timeline) →'
                    : 'Empezar nueva racha →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AnimeTimeline