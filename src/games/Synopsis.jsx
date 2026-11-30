import { useEffect, useState } from 'react'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const SYNOPSIS_STATS_KEY = 'synopsis_stats_by_key'
const MAX_ATTEMPTS = 5 // 20% -> 40% -> 60% -> 80% -> 100%, fallo tras el 100% = derrota

const DEFAULT_STATS = {
  played: 0,
  won: 0,
  streak: 0,
  bestStreak: 0,
  totalScore: 0,
}

const COMMON_ENGLISH_STARTERS = new Set([
  'the',
  'a',
  'an',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'by',
  'with',
  'from',
  'as',
  'when',
  'while',
  'after',
  'before',
  'during',
  'since',
  'until',
  'despite',
  'however',
  'although',
  'though',
  'once',
  'one',
  'two',
  'three',
  'now',
  'then',
  'but',
  'and',
  'or',
  'yet',
  'so',
  'soon',
  'years',
  'many',
  'every',
  'all',
  'some',
  'no',
  'not',
  'he',
  'she',
  'they',
  'his',
  'her',
  'their',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'there',
  'here',
  'living',
  'born',
  'raised',
  'forced',
  'determined',
  'following',
  'seeking',
  'set',
  'having',
  'being',
  'upon',
  'amid',
  'amidst',
  'among',
  'within',
  'without',
  'through',
  'under',
  'over',
  'behind',
  'between',
  'centuries',
  'long',
  'ever',
  'only',
  'even',
  'still',
  'meanwhile',
  'fortunately',
  'unfortunately',
  'unknown',
  'shortly',
  'eventually',
  'suddenly',
  'together',
  'instead',
  'unlike',
  'besides',
  'moreover',
  'furthermore',
  'nevertheless',
])

const IGNORED_CAPS = new Set(['i', "i'm", "i've", "i'll", "i'd"])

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

function cleanSynopsisText(rawText) {
  if (!rawText) return ''
  return rawText
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\(Source:[^)]+\)/gi, '')
    .replace(/\[Written by[^\]]+\]/gi, '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isGoodSynopsis(text) {
  if (!text || text.length < 140) return false

  const words = text.split(/\s+/).filter(Boolean)
  if (words.length < 25) return false

  const startsLikeSequel =
    /^(the\s+)?(second|third|fourth|fifth|final|\d+(st|nd|rd|th))\s+season\s+of\b/i.test(
      text
    ) ||
    /^(a\s+)?(sequel|prequel|continuation|spin-?off|recap|summary|ova|special|movie)\s+(to|of|for)\b/i.test(
      text
    )

  if (startsLikeSequel) return false

  if (
    text.length < 220 &&
    /\b(sequel|second season|third season|recap|continuation of)\b/i.test(text)
  ) {
    return false
  }

  return true
}

function tokenizeAndTierSynopsis(cleanText) {
  const rawTokens = cleanText.split(/\s+/).filter(Boolean)

  const parsed = rawTokens.map((raw) => {
    const match = raw.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/)
    const prefix = match ? match[1] : ''
    const core = match ? match[2] : raw
    const suffix = match ? match[3] : ''
    const isWord = /[A-Za-z0-9]/.test(core)

    return {
      raw,
      prefix,
      core,
      suffix,
      isWord,
      isProperNoun: false,
      revealTier: 0,
    }
  })

  // Pasada 1: detectar nombres propios por contexto de mayúsculas
  const knownProperWords = new Set()
  for (let i = 0; i < parsed.length; i++) {
    const token = parsed[i]
    if (!token.isWord) continue

    const prevToken = i > 0 ? parsed[i - 1] : null
    const isSentenceStart =
      i === 0 || /[.!?:]$/.test(prevToken?.suffix || prevToken?.raw || '')

    const baseCore = token.core.replace(/['’]s$/i, '')
    const startsWithUpper = /^[A-Z]/.test(baseCore)
    const lower = baseCore.toLowerCase()

    if (startsWithUpper && !IGNORED_CAPS.has(lower)) {
      if (!isSentenceStart) {
        token.isProperNoun = true
        knownProperWords.add(lower)
      } else if (!COMMON_ENGLISH_STARTERS.has(lower)) {
        token.isProperNoun = true
        knownProperWords.add(lower)
      }
    }
  }

  // Pasada 2: si una palabra apareció como nombre propio, ocultarla también al inicio de otras frases
  for (const token of parsed) {
    if (!token.isWord) continue
    const baseCore = token.core.replace(/['’]s$/i, '').toLowerCase()
    if (knownProperWords.has(baseCore)) {
      token.isProperNoun = true
    }
  }

  const properIndices = []
  const regularIndices = []

  parsed.forEach((token, idx) => {
    if (!token.isWord) return
    if (token.isProperNoun) {
      properIndices.push(idx)
    } else {
      regularIndices.push(idx)
    }
  })

  const totalWords = properIndices.length + regularIndices.length
  const targetFinalBatch = Math.max(1, Math.round(totalWords * 0.2))
  const shuffledRegular = shuffleArray(regularIndices)

  // Todos los nombres propios van siempre al Tier 4 (última revelación)
  for (const idx of properIndices) {
    parsed[idx].revealTier = 4
  }

  // Si hay menos del 20% de nombres propios, rellenamos el Tier 4 hasta el 20%
  const extraNeededForFinal = Math.max(0, targetFinalBatch - properIndices.length)
  for (let i = 0; i < extraNeededForFinal && shuffledRegular.length > 0; i++) {
    const idx = shuffledRegular.pop()
    parsed[idx].revealTier = 4
  }

  // Repartimos el resto de palabras equitativamente entre Tiers 0, 1, 2 y 3 (~20% cada uno)
  for (let i = 0; i < shuffledRegular.length; i++) {
    const idx = shuffledRegular[i]
    parsed[idx].revealTier = Math.min(
      3,
      Math.floor((i * 4) / shuffledRegular.length)
    )
  }

  return parsed
}

function createSynopsisRound(validPool, excludeId = null) {
  const candidates = excludeId
    ? validPool.filter((anime) => anime.id !== excludeId)
    : validPool
  const sourceList = candidates.length > 0 ? candidates : validPool
  const anime = sourceList[Math.floor(Math.random() * sourceList.length)]
  const tokens = tokenizeAndTierSynopsis(anime.cleanDescription)

  return { anime, tokens }
}

function filterAnimeSuggestions(pool, searchQuery, guessedIds) {
  const q = searchQuery.trim().toLowerCase()
  if (!q) return []

  const available = pool.filter((anime) => !guessedIds.includes(anime.id))

  if (q.length === 1) {
    return available
      .filter((anime) => {
        const romaji = anime.title.romaji?.toLowerCase() || ''
        const english = anime.title.english?.toLowerCase() || ''
        return romaji.startsWith(q) || english.startsWith(q)
      })
      .sort((a, b) => a.title.romaji.localeCompare(b.title.romaji))
      .slice(0, 12)
  }

  const startsWithWord = (text) =>
    text.split(/[\s:,\-!?()]+/).some((word) => word.startsWith(q))

  const exactPrefixMatches = []
  const wordOrPartialMatches = []

  for (const anime of available) {
    const romaji = anime.title.romaji?.toLowerCase() || ''
    const english = anime.title.english?.toLowerCase() || ''
    const synonyms = (anime.synonyms || []).map((s) => s.toLowerCase())

    if (romaji.startsWith(q) || english.startsWith(q)) {
      exactPrefixMatches.push(anime)
    } else if (q.length === 2) {
      if (startsWithWord(romaji) || startsWithWord(english)) {
        wordOrPartialMatches.push(anime)
      }
    } else if (
      romaji.includes(q) ||
      english.includes(q) ||
      synonyms.some((syn) => syn.includes(q))
    ) {
      wordOrPartialMatches.push(anime)
    }
  }

  return [...exactPrefixMatches, ...wordOrPartialMatches].slice(0, 12)
}

async function loadSynopsisPools(
  source,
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
      rawPool = await fetchAniCardPool(4)
    }
  }

  const validPool = rawPool
    .map((anime) => ({
      ...anime,
      cleanDescription: cleanSynopsisText(anime.description),
    }))
    .filter((anime) => isGoodSynopsis(anime.cleanDescription))

  if (validPool.length < 2) {
    throw new Error(
      'No hay suficientes animes con sinopsis válida en este catálogo (prueba con "Cualquiera" o "Global").'
    )
  }

  return { searchPool: rawPool, validPool }
}

function Synopsis({
  player1,
  player2,
  combineMode,
  includePlanning,
  versus,
}) {
  const isMultiplayerReady = Boolean(player1 && player2)
  const singlePlayer = player1 || player2

  const [source, setSource] = useState(() =>
    isMultiplayerReady ? 'multi' : 'global'
  )
  const [searchPool, setSearchPool] = useState([])
  const [validPool, setValidPool] = useState([])
  const [round, setRound] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [pickedWordIndex, setPickedWordIndex] = useState(null)
  const [isPickMode, setIsPickMode] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [status, setStatus] = useState('playing')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(SYNOPSIS_STATS_KEY)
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

    loadSynopsisPools(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        if (isCancelled) return
        setSearchPool(data.searchPool)
        setValidPool(data.validPool)
        setRound(createSynopsisRound(data.validPool))
        setAttempts([])
        setPickedWordIndex(null)
        setIsPickMode(false)
        setSearchQuery('')
        setStatus('playing')
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar las sinopsis')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [source, player1, player2, combineMode, includePlanning])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadSynopsisPools(source, player1, player2, combineMode, includePlanning)
      .then((data) => {
        setSearchPool(data.searchPool)
        setValidPool(data.validPool)
        setRound(createSynopsisRound(data.validPool))
        setAttempts([])
        setPickedWordIndex(null)
        setIsPickMode(false)
        setSearchQuery('')
        setStatus('playing')
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar las sinopsis')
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
    setPickedWordIndex(null)
    setIsPickMode(false)
    setSearchQuery('')
    setStatus('playing')
    setSource(newSource)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(SYNOPSIS_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleGuessAnime(anime) {
    if (status !== 'playing' || !round) return

    const isCorrect = anime.id === round.anime.id
    const newAttempts = [
      ...attempts,
      {
        id: anime.id,
        name: anime.title.romaji,
        correct: isCorrect,
      },
    ]

    setAttempts(newAttempts)
    setSearchQuery('')
    setIsPickMode(false)

    if (isCorrect) {
      const earnedPoints = (MAX_ATTEMPTS - attempts.length) * 20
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

  function handleSkipReveal() {
    if (status !== 'playing') return

    const newAttempts = [
      ...attempts,
      {
        id: `skip-${attempts.length}`,
        name: 'Sinopsis revelada (+20%)',
        correct: false,
      },
    ]

    setAttempts(newAttempts)
    setSearchQuery('')
    setIsPickMode(false)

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

  function handlePickWord(index) {
    if (status !== 'playing' || !isPickMode || pickedWordIndex !== null) return
    setPickedWordIndex(index)
    setIsPickMode(false)
  }

  function handleNewRound() {
    setRound(createSynopsisRound(validPool, round?.anime?.id))
    setAttempts([])
    setPickedWordIndex(null)
    setIsPickMode(false)
    setSearchQuery('')
    setStatus('playing')
    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const isGameOver = status !== 'playing'
  const currentTier = Math.min(attempts.length, 4)
  const visiblePercent = isGameOver ? 100 : (currentTier + 1) * 20
  const potentialPoints = (MAX_ATTEMPTS - attempts.length) * 20
  const wordHintUsed = pickedWordIndex !== null
  const hasHiddenWords =
    round &&
    !isGameOver &&
    round.tokens.some(
      (t, idx) =>
        t.isWord && t.revealTier > currentTier && idx !== pickedWordIndex
    )

  const guessedIds = attempts.map((a) => a.id)
  const suggestions = filterAnimeSuggestions(searchPool, searchQuery, guessedIds)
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

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando y filtrando sinopsis de calidad...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-cyan-500/30 text-sm">
              Visible:{' '}
              <strong className="text-cyan-300">{visiblePercent}%</strong>{' '}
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
              Animes válidos: {validPool.length}
            </div>
          </div>

          {/* Botón de Pista: elegir 1 palabra */}
          {status === 'playing' && (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPickMode((prev) => !prev)}
                disabled={wordHintUsed || !hasHiddenWords}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                  wordHintUsed || !hasHiddenWords
                    ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                    : isPickMode
                      ? 'bg-amber-500 border-amber-400 text-slate-950 cursor-pointer'
                      : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-300 cursor-pointer'
                }`}
              >
                {wordHintUsed
                  ? '✓ Pista de palabra usada'
                  : isPickMode
                    ? '✕ Cancelar selección'
                    : '🔎 Pista: Elegir 1 palabra'}
              </button>

              {isPickMode && (
                <p className="text-xs text-amber-300 animate-pulse">
                  👆 Haz clic sobre cualquier bloque tapado para descubrir esa
                  palabra
                </p>
              )}
            </div>
          )}

          {/* Caja de la sinopsis */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <div className="leading-relaxed text-base sm:text-lg text-slate-200 flex flex-wrap gap-x-1.5 gap-y-2">
              {round.tokens.map((token, idx) => {
                const isVisible =
                  !token.isWord ||
                  isGameOver ||
                  token.revealTier <= currentTier ||
                  idx === pickedWordIndex

                if (isVisible) {
                  const wasManuallyPicked = idx === pickedWordIndex && !isGameOver
                  return (
                    <span
                      key={idx}
                      className={
                        wasManuallyPicked
                          ? 'text-amber-300 font-semibold underline decoration-amber-400/50'
                          : ''
                      }
                    >
                      {token.raw}
                    </span>
                  )
                }

                const maskLength = Math.min(Math.max(token.core.length, 3), 12)
                const maskText = '\u00A0'.repeat(maskLength)

                return (
                  <span key={idx} className="inline-flex items-baseline">
                    {token.prefix && <span>{token.prefix}</span>}
                    {isPickMode ? (
                      <button
                        type="button"
                        onClick={() => handlePickWord(idx)}
                        title="Clic para revelar esta palabra"
                        className="inline-block rounded-md px-1.5 py-0.5 bg-amber-500/25 hover:bg-amber-400/40 border border-amber-400/70 cursor-pointer transition select-none text-transparent"
                      >
                        {maskText}
                      </button>
                    ) : (
                      <span
                        className="inline-block rounded-md px-1.5 py-0.5 bg-slate-800 border border-slate-700/70 select-none text-transparent"
                        aria-hidden="true"
                      >
                        {maskText}
                      </span>
                    )}
                    {token.suffix && <span>{token.suffix}</span>}
                  </span>
                )
              })}
            </div>

            {!isGameOver && currentTier < 4 && (
              <p className="text-[11px] text-slate-500 mt-5 pt-3 border-t border-slate-800/80">
                Nota: los nombres propios permanecen ocultos hasta la última
                revelación (100%).
              </p>
            )}
          </div>

          {/* Resultado visual del anime al terminar */}
          {isGameOver && (
            <div className="max-w-md mx-auto bg-slate-900 border border-slate-700 rounded-2xl p-4 flex items-center gap-4">
              <img
                src={round.anime.coverImage.large}
                alt={round.anime.title.romaji}
                className="w-20 h-28 rounded-xl object-cover shrink-0 border border-slate-700"
              />
              <div className="min-w-0">
                <p className="text-xs text-slate-400 uppercase tracking-wider">
                  El anime era
                </p>
                <h2 className="text-lg font-bold text-white line-clamp-2">
                  {round.anime.title.romaji}
                </h2>
                {round.anime.title.english &&
                  round.anime.title.english !== round.anime.title.romaji && (
                    <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                      {round.anime.title.english}
                    </p>
                  )}
              </div>
            </div>
          )}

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
                      handleGuessAnime(suggestions[0])
                    }
                  }}
                  placeholder="Escribe el nombre del anime..."
                  className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={handleSkipReveal}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  {currentTier < 4 ? 'Revelar +20%' : 'Rendirse'}
                </button>
              </div>

              {hasQuery && (
                <div className="mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
                  {suggestions.length > 0 ? (
                    suggestions.map((anime) => (
                      <button
                        key={anime.id}
                        type="button"
                        onClick={() => handleGuessAnime(anime)}
                        className="w-full text-left px-4 py-2.5 hover:bg-cyan-600/20 border-b border-slate-800/80 last:border-b-0 transition cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-white">
                          {anime.title.romaji}
                        </p>
                        {anime.title.english &&
                          anime.title.english !== anime.title.romaji && (
                            <p className="text-xs text-slate-400">
                              {anime.title.english}
                            </p>
                          )}
                      </button>
                    ))
                  ) : (
                    <p className="px-4 py-3 text-xs text-slate-400">
                      No se encontraron animes con &ldquo;{searchQuery}&rdquo; en
                      este catálogo.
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
                    ? `¡@${activePlayer?.name} lo adivinó con el ${visiblePercent}% visible! (+${(MAX_ATTEMPTS - (attempts.length - 1)) * 20} pts)`
                    : `¡Acertaste en ${attempts.length} ${
                        attempts.length === 1 ? 'intento' : 'intentos'
                      }! (+${(MAX_ATTEMPTS - (attempts.length - 1)) * 20} pts)`
                  : versus?.enabled
                    ? `¡Fallaste con toda la sinopsis! 0 pts para @${activePlayer?.name}.`
                    : '¡Fallaste con la sinopsis completa!'}
              </p>
              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                  : 'Siguiente sinopsis →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default Synopsis