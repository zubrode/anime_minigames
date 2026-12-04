import { useEffect, useRef, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchCharactersPool,
  fetchMultiplayerCharactersPool,
  fetchUserCharactersPool,
} from '../services/anilistApi'
import {
  buildQuoteSearchCharacters,
  fetchGlobalQuotesPool,
  fetchMultiplayerQuotesPool,
  fetchUserQuotesPool,
  normalizeQuoteKey,
} from '../services/animeQuotesApi'

const QUOTE_STATS_KEY = 'who_said_it_stats_by_key'
const BASE_POINTS = 20

const ANSWER_MODE_OPTIONS = [
  {
    id: 'options4',
    label: 'Fácil · 4 Opciones',
    shortLabel: '4 Opciones',
    multiplier: 1,
    badgeText: '×1 pts',
    activeClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'search',
    label: 'Difícil · Buscador',
    shortLabel: 'Buscador',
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

function getInitials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
}

function createQuoteRound(quotesPool, searchPool, previousQuoteId = null) {
  const candidates = previousQuoteId
    ? quotesPool.filter((q) => q.id !== previousQuoteId)
    : quotesPool
  const pool = candidates.length > 0 ? candidates : quotesPool
  const targetQuote = pool[Math.floor(Math.random() * pool.length)]

  const targetCharKey = normalizeQuoteKey(targetQuote.characterName)
  const targetAnimeKey = normalizeQuoteKey(targetQuote.animeTitle)

  const correctOption = {
    optionId: `correct-${targetQuote.characterId || targetCharKey}`,
    characterId: targetQuote.characterId || null,
    characterName: targetQuote.characterName,
    characterImage: targetQuote.characterImage || null,
    animeId: targetQuote.animeId,
    animeTitle: targetQuote.animeTitle,
    isCorrect: true,
  }

  // Candidatos únicos de otros animes dentro del pool de citas
  const quoteDistractorCandidates = []
  const seenCharKeys = new Set([targetCharKey])

  for (const q of shuffleArray(quotesPool)) {
    const charKey = normalizeQuoteKey(q.characterName)
    const animeKey = normalizeQuoteKey(q.animeTitle)
    if (!charKey || seenCharKeys.has(charKey)) continue
    if (q.animeId === targetQuote.animeId || animeKey === targetAnimeKey) {
      continue
    }

    seenCharKeys.add(charKey)
    quoteDistractorCandidates.push({
      optionId: `dist-q-${q.characterId || charKey}`,
      characterId: q.characterId || null,
      characterName: q.characterName,
      characterImage: q.characterImage || null,
      animeId: q.animeId,
      animeTitle: q.animeTitle,
      isCorrect: false,
    })
  }

  // Priorizamos que los 3 distractores sean también de animes distintos entre sí
  const selectedDistractors = []
  const usedAnimeKeys = new Set([targetAnimeKey])

  for (const cand of quoteDistractorCandidates) {
    if (selectedDistractors.length >= 3) break
    const aKey = normalizeQuoteKey(cand.animeTitle)
    if (usedAnimeKeys.has(aKey)) continue
    usedAnimeKeys.add(aKey)
    selectedDistractors.push(cand)
  }

  // Si todavía faltan distractores, completamos con otros de animes distintos al correcto
  if (selectedDistractors.length < 3) {
    for (const cand of quoteDistractorCandidates) {
      if (selectedDistractors.length >= 3) break
      if (selectedDistractors.some((d) => d.optionId === cand.optionId)) continue
      selectedDistractors.push(cand)
    }
  }

  // Último respaldo usando el catálogo extra de personajes (animes distintos al correcto)
  if (selectedDistractors.length < 3 && Array.isArray(searchPool)) {
    for (const char of shuffleArray(searchPool)) {
      if (selectedDistractors.length >= 3) break
      const charName =
        typeof char?.name === 'string' ? char.name : char?.name?.full || ''
      const charKey = normalizeQuoteKey(charName)
      if (!charKey || seenCharKeys.has(charKey)) continue

      const animeNode = char?.media?.nodes?.[0]?.title
      const charAnimeTitle =
        char?.subtitle || animeNode?.english || animeNode?.romaji || 'Anime'
      const charAnimeKey = normalizeQuoteKey(charAnimeTitle)
      if (charAnimeKey === targetAnimeKey) continue

      const charImage =
        typeof char?.image === 'string'
          ? char.image
          : char?.image?.large || null

      seenCharKeys.add(charKey)
      selectedDistractors.push({
        optionId: `dist-s-${char.id || charKey}`,
        characterId: char.id || null,
        characterName: charName,
        characterImage: charImage,
        animeId: null,
        animeTitle: charAnimeTitle,
        isCorrect: false,
      })
    }
  }

  return {
    quote: targetQuote,
    options: shuffleArray([correctOption, ...selectedDistractors]),
  }
}

async function loadQuoteGamePools(
  source,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  let quotesPool;
  let extraCharacters;

  if (source === 'multi' && player1 && player2) {
    const [quotes, multiChars] = await Promise.all([
      fetchMultiplayerQuotesPool(
        player1.name,
        player2.name,
        combineMode,
        includePlanning
      ),
      fetchMultiplayerCharactersPool(
        player1.name,
        player2.name,
        combineMode,
        includePlanning
      ).catch(() => []),
    ])
    quotesPool = quotes
    extraCharacters = multiChars
  } else {
    const singlePlayer = player1 || player2
    if (source === 'user' && singlePlayer) {
      const [quotes, userChars] = await Promise.all([
        fetchUserQuotesPool(singlePlayer.name, includePlanning),
        fetchUserCharactersPool(singlePlayer.name, includePlanning).catch(
          () => []
        ),
      ])
      quotesPool = quotes
      extraCharacters = userChars
    } else {
      const [quotes, globalChars] = await Promise.all([
        fetchGlobalQuotesPool(),
        fetchCharactersPool(15).catch(() => []),
      ])
      quotesPool = quotes
      extraCharacters = globalChars
    }
  }

  const searchPool = buildQuoteSearchCharacters(quotesPool, extraCharacters)
  return { quotesPool, searchPool }
}

function CharacterAvatar({ image, name, sizeClass = 'w-14 h-14' }) {
  const [imgError, setImgError] = useState(false)

  if (!image || imgError) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-gradient-to-br from-violet-600/40 to-fuchsia-600/30 border border-violet-500/30 flex items-center justify-center text-sm font-bold text-violet-200 shrink-0`}
      >
        {getInitials(name)}
      </div>
    )
  }

  return (
    <img
      src={image}
      alt={name}
      onError={() => setImgError(true)}
      className={`${sizeClass} rounded-xl object-cover shrink-0 border border-slate-700 bg-slate-800`}
    />
  )
}

function QuoteTextDisplay({ text }) {
  const parts = String(text || '').split(/(\[████\])/g)
  return (
    <p className="text-lg sm:text-xl md:text-2xl font-medium text-slate-100 leading-relaxed text-center">
      “
      {parts.map((part, idx) =>
        part === '[████]' ? (
          <span
            key={idx}
            title="Nombre ocultado"
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-violet-500/20 border border-violet-400/40 text-violet-300 font-mono text-sm sm:text-base align-middle select-none"
          >
            [████]
          </span>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
      ”
    </p>
  )
}

function WhoSaidIt({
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
  const [answerMode, setAnswerMode] = useState('options4')
  const [quotesPool, setQuotesPool] = useState([])
  const [searchPool, setSearchPool] = useState([])
  const [round, setRound] = useState(null)
  const [selectedChoice, setSelectedChoice] = useState(null)
  const [hintUsed, setHintUsed] = useState(false)
  const [status, setStatus] = useState('playing')
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [lastEarnedPoints, setLastEarnedPoints] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(QUOTE_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeMode =
    ANSWER_MODE_OPTIONS.find((opt) => opt.id === answerMode) ||
    ANSWER_MODE_OPTIONS[0]

  let sourceKey = 'global'
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    sourceKey = `multi-${pair}-${combineMode}`
  } else if (source === 'user' && singlePlayer) {
    sourceKey = `user-${singlePlayer.name.toLowerCase()}`
  }

  const statsKey = `${sourceKey}-${answerMode}`
  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  const potentialPoints =
    answerMode === 'options4'
      ? BASE_POINTS
      : hintUsed
        ? BASE_POINTS
        : BASE_POINTS * 2

  useEffect(() => {
    let isCancelled = false

    loadQuoteGamePools(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        if (isCancelled) return
        setQuotesPool(data.quotesPool)
        setSearchPool(data.searchPool)
        setRound(createQuoteRound(data.quotesPool, data.searchPool))
        setSelectedChoice(null)
        setHintUsed(false)
        setStatus('playing')
        setRunStreak(0)
        setRunScore(0)
        setLastEarnedPoints(0)
        setScoreRowId(null)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar las citas de anime')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [source, player1, player2, combineMode, includePlanning])

  function getModeLabel() {
    let sourceLabel = 'Global'
    if (source === 'multi') {
      sourceLabel = `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'})`
    } else if (source === 'user' && singlePlayer) {
      sourceLabel = `Lista @${singlePlayer.name}`
    }
    return `${sourceLabel} · ${activeMode.shortLabel}`
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadQuoteGamePools(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        setQuotesPool(data.quotesPool)
        setSearchPool(data.searchPool)
        setRound(createQuoteRound(data.quotesPool, data.searchPool))
        setSelectedChoice(null)
        setHintUsed(false)
        setStatus('playing')
        setRunStreak(0)
        setRunScore(0)
        setLastEarnedPoints(0)
        setScoreRowId(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar las citas de anime')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSelectedChoice(null)
    setHintUsed(false)
    setStatus('playing')
    setRunStreak(0)
    setRunScore(0)
    setLastEarnedPoints(0)
    setScoreRowId(null)
    setSource(newSource)
  }

  function handleSelectAnswerMode(newMode) {
    if (newMode === answerMode || loading) return
    setAnswerMode(newMode)
    setSelectedChoice(null)
    setHintUsed(false)
    setStatus('playing')
    setRunStreak(0)
    setRunScore(0)
    setLastEarnedPoints(0)
    setScoreRowId(null)
    if (quotesPool.length > 0) {
      setRound(createQuoteRound(quotesPool, searchPool, round?.quote?.id))
    }
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(QUOTE_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function resolveRound({ isCorrect, choiceLabel, choiceId = null }) {
    if (status !== 'playing' || !round) return

    setSelectedChoice({ id: choiceId, label: choiceLabel, isCorrect })

    if (isCorrect) {
      const earnedPoints = potentialPoints
      setLastEarnedPoints(earnedPoints)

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
          gameId: 'who-said-it',
          modeLabel: getModeLabel(),
          score: nextScore,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: answerMode,
            multiplier: answerMode === 'search' ? 2 : 1,
            usedHint: answerMode === 'search' ? hintUsed : false,
            lastCharacter: round.quote.characterName,
            lastAnime: round.quote.animeTitle,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }

      setStatus('won')
    } else {
      setLastEarnedPoints(0)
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

  function handleOptionClick(option) {
    if (status !== 'playing' || answerMode !== 'options4') return
    resolveRound({
      isCorrect: option.isCorrect,
      choiceLabel: option.characterName,
      choiceId: option.optionId,
    })
  }

  function handleSearchSelect(character) {
    if (status !== 'playing' || answerMode !== 'search' || !round) return

    const guessedName =
      typeof character?.name === 'string'
        ? character.name
        : character?.name?.full || ''
    const matchesById =
      Boolean(character?.id) &&
      Boolean(round.quote.characterId) &&
      character.id === round.quote.characterId
    const matchesByName =
      normalizeQuoteKey(guessedName) ===
      normalizeQuoteKey(round.quote.characterName)

    resolveRound({
      isCorrect: matchesById || matchesByName,
      choiceLabel: guessedName,
      choiceId: character?.id || guessedName,
    })
  }

  function handleGiveUp() {
    if (status !== 'playing') return
    resolveRound({
      isCorrect: false,
      choiceLabel: 'Se rindió',
      choiceId: 'give-up',
    })
  }

  function handleNextRound() {
    const wasCorrect = status === 'won'
    if (!wasCorrect && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    setRound(createQuoteRound(quotesPool, searchPool, round?.quote?.id))
    setSelectedChoice(null)
    setHintUsed(false)
    setLastEarnedPoints(0)
    setStatus('playing')

    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const keyHandlersRef = useRef(null)

  useEffect(() => {
    keyHandlersRef.current = {
      status,
      answerMode,
      round,
      handleOptionClick,
      handleNextRound,
    }
  })

  useEffect(() => {
    function onKeyDown(e) {
      const state = keyHandlersRef.current
      if (!state || !state.round) return

      const tag = document.activeElement?.tagName?.toLowerCase()
      const isTyping = tag === 'input' || tag === 'textarea'

      if (state.status !== 'playing') {
        if (e.key === 'Enter' && !isTyping) {
          e.preventDefault()
          state.handleNextRound()
        }
        return
      }

      if (state.answerMode === 'options4' && !isTyping) {
        const index = ['1', '2', '3', '4'].indexOf(e.key)
        if (index !== -1 && state.round.options[index]) {
          e.preventDefault()
          state.handleOptionClick(state.round.options[index])
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const isGameOver = status !== 'playing'

  return (
    <div className="space-y-6">
      {/* Selector de origen + modo de respuesta */}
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
                ? 'bg-violet-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global
          </button>

          <button
            onClick={() => handleSelectSource('user')}
            disabled={loading || !singlePlayer}
            title={
              singlePlayer
                ? `Jugar con las citas de la lista de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-violet-600 text-white cursor-pointer'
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
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Dificultad:
          </span>
          {ANSWER_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleSelectAnswerMode(opt.id)}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                answerMode === opt.id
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
          Cargando citas de anime...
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
          {/* Barra de estadísticas y valor de la ronda */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-violet-500/30 text-sm">
              Valor ronda:{' '}
              <strong className="text-violet-300">+{potentialPoints} pts</strong>
              {answerMode === 'search' && !hintUsed && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×2)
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
                  🏆 Mejor racha ({activeMode.shortLabel}):{' '}
                  <strong className="text-amber-400">{stats.bestStreak}</strong>
                </div>
              </>
            )}

            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
              Citas disponibles: {quotesPool.length}
            </div>
          </div>

          {/* Tarjeta principal con la cita */}
          {round && (
            <div className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-violet-950/30 border border-slate-800 rounded-2xl p-6 sm:p-10 shadow-xl">
              <div className="text-center mb-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-violet-500/15 border border-violet-500/30 text-violet-300 uppercase tracking-wider">
                  💬 ¿Quién dijo esta frase?
                </span>
              </div>

              <QuoteTextDisplay text={round.quote.quote} />

              {/* Pista opcional en modo Buscador */}
              {answerMode === 'search' && status === 'playing' && (
                <div className="mt-6 flex flex-col items-center gap-3">
                  {!hintUsed ? (
                    <button
                      type="button"
                      onClick={() => setHintUsed(true)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition cursor-pointer"
                    >
                      💡 Pista: Revelar Anime (-50% pts)
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 bg-slate-950/70 border border-amber-500/30 rounded-xl px-4 py-2.5 max-w-md">
                      {round.quote.animeCover && (
                        <img
                          src={round.quote.animeCover}
                          alt={round.quote.animeTitle}
                          className="w-10 h-14 rounded-lg object-cover shrink-0 border border-slate-700"
                        />
                      )}
                      <div className="min-w-0 text-left">
                        <p className="text-[11px] text-amber-300 uppercase tracking-wider font-semibold">
                          Pista · Anime
                        </p>
                        <p className="text-sm font-bold text-white line-clamp-2">
                          {round.quote.animeTitle}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Área de respuesta: 4 Opciones o Buscador */}
          {round && answerMode === 'options4' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl mx-auto">
              {round.options.map((option, idx) => {
                const isSelected = selectedChoice?.id === option.optionId
                let cardStyle =
                  'bg-slate-900 border-slate-800 hover:border-violet-500/60 hover:bg-slate-800/80 cursor-pointer'

                if (isGameOver) {
                  if (option.isCorrect) {
                    cardStyle =
                      'bg-emerald-500/15 border-emerald-500 shadow-lg shadow-emerald-500/10'
                  } else if (isSelected && !option.isCorrect) {
                    cardStyle = 'bg-rose-500/15 border-rose-500'
                  } else {
                    cardStyle = 'bg-slate-900/50 border-slate-800/60 opacity-50'
                  }
                }

                return (
                  <button
                    key={option.optionId}
                    type="button"
                    disabled={isGameOver}
                    onClick={() => handleOptionClick(option)}
                    className={`relative flex items-center gap-3.5 p-3.5 rounded-2xl border text-left transition ${cardStyle}`}
                  >
                    <span className="absolute top-2.5 right-3 text-[11px] font-bold text-slate-500">
                      {idx + 1}
                    </span>
                    <CharacterAvatar
                      image={option.characterImage}
                      name={option.characterName}
                      sizeClass="w-14 h-14"
                    />
                    <div className="min-w-0 pr-5">
                      <p className="font-bold text-white text-sm sm:text-base line-clamp-1">
                        {option.characterName}
                      </p>
                      <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                        {option.animeTitle}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {round && answerMode === 'search' && status === 'playing' && (
            <div className="space-y-2">
              <SearchAutocomplete
                key={round.quote.id}
                items={searchPool}
                guessedIds={[]}
                mode="character"
                theme="violet"
                onSelect={handleSearchSelect}
                placeholder="Escribe el nombre del personaje..."
                rightAction={
                  <button
                    type="button"
                    onClick={handleGiveUp}
                    className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                  >
                    Rendirse
                  </button>
                }
              />
            </div>
          )}

          {/* Resultado de la ronda */}
          {isGameOver && round && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 flex items-center gap-4">
                <CharacterAvatar
                  image={round.quote.characterImage}
                  name={round.quote.characterName}
                  sizeClass="w-16 h-20"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-400 uppercase tracking-wider">
                    Personaje correcto
                  </p>
                  <h2 className="text-lg font-bold text-white line-clamp-1">
                    {round.quote.characterName}
                  </h2>
                  <p className="text-xs text-violet-300 line-clamp-1 mt-0.5">
                    {round.quote.animeTitle}
                  </p>
                </div>
                {round.quote.animeCover && (
                  <img
                    src={round.quote.animeCover}
                    alt={round.quote.animeTitle}
                    className="w-12 h-16 rounded-lg object-cover shrink-0 border border-slate-700"
                  />
                )}
              </div>

              <div
                className={`rounded-2xl p-5 text-center border ${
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
                      ? `¡@${activePlayer?.name} acertó! (+${lastEarnedPoints} pts)`
                      : `¡Correcto! +${lastEarnedPoints} pts · Racha: ${runStreak} (${runScore} pts)`
                    : versus?.enabled
                      ? `¡Fallaste${selectedChoice?.label && selectedChoice.id !== 'give-up' ? ` (${selectedChoice.label})` : ''}! 0 pts para @${activePlayer?.name}.`
                      : `¡Incorrecto! Racha final de ${runStreak} ${
                          runStreak === 1 ? 'acierto' : 'aciertos'
                        } (${runScore} pts guardados).`}
                </p>
                <button
                  onClick={handleNextRound}
                  className="px-6 py-2.5 rounded-xl font-semibold bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
                >
                  {versus?.enabled
                    ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                    : status === 'won'
                      ? 'Continuar racha →'
                      : 'Empezar nueva racha →'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default WhoSaidIt