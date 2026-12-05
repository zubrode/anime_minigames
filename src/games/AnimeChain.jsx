import { useEffect, useState } from 'react'
import SearchAutocomplete from '../components/SearchAutocomplete'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const CHAIN_STATS_KEY = 'anime_chain_stats_by_key'
const CHAIN_TARGET = 5
const BASE_POINTS_PER_LINK = 20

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

const FORMAT_LABELS = {
  TV: 'Serie TV',
  TV_SHORT: 'TV Corto',
  MOVIE: 'Película',
  SPECIAL: 'Especial',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Musical',
}

function getFirstLetter(text) {
  if (!text) return null
  const match = text.trim().match(/[A-Za-z0-9]/)
  return match ? match[0].toUpperCase() : null
}

function getEpisodeRange(episodes) {
  if (!episodes || episodes <= 0) return null
  if (episodes <= 13) return { id: 'short', label: 'Corto (1–13 eps)' }
  if (episodes <= 26) return { id: 'medium', label: 'Estándar (14–26 eps)' }
  return { id: 'long', label: 'Largo (27+ eps)' }
}

function getScoreRange(score) {
  if (!score) return null
  if (score >= 85) return { id: 'high', label: 'Obra maestra (85–100)' }
  if (score >= 75) return { id: 'mid', label: 'Muy buena (75–84)' }
  return { id: 'low', label: 'Nota < 75' }
}

function matchesChallenge(candidate, currentAnime, challenge, usedIds) {
  if (candidate.id === currentAnime.id || usedIds.includes(candidate.id)) {
    return false
  }

  switch (challenge.type) {
    case 'STUDIO':
      return candidate.studios?.nodes?.[0]?.name === challenge.targetValue
    case 'YEAR':
      return candidate.seasonYear === challenge.targetValue
    case 'GENRE':
      return (candidate.genres || []).includes(challenge.targetValue)
    case 'FIRST_LETTER': {
      const jp = getFirstLetter(candidate.title.romaji)
      const en = getFirstLetter(candidate.title.english)
      return jp === challenge.targetValue || en === challenge.targetValue
    }
    case 'FORMAT':
      return candidate.format === challenge.targetValue
    case 'SOURCE':
      return candidate.source === challenge.targetValue
    case 'EPISODE_RANGE':
      return getEpisodeRange(candidate.episodes)?.id === challenge.targetValue
    case 'MAIN_TAG':
      return (candidate.tags || []).some(
        (tag) => tag.name === challenge.targetValue
      )
    case 'SCORE_RANGE':
      return getScoreRange(candidate.averageScore)?.id === challenge.targetValue
    default:
      return false
  }
}

function describeMismatch(guessedAnime, challenge) {
  switch (challenge.type) {
    case 'STUDIO': {
      const studio = guessedAnime.studios?.nodes?.[0]?.name || 'Desconocido'
      return `su estudio es ${studio}`
    }
    case 'YEAR':
      return `su año es ${guessedAnime.seasonYear || 'Desconocido'}`
    case 'GENRE': {
      const genres = (guessedAnime.genres || []).join(', ') || 'Ninguno'
      return `sus géneros son ${genres}`
    }
    case 'FIRST_LETTER': {
      const jp = getFirstLetter(guessedAnime.title.romaji) || '—'
      const en = getFirstLetter(guessedAnime.title.english) || '—'
      return `empieza por ${jp} / ${en}`
    }
    case 'FORMAT': {
      const fmt =
        FORMAT_LABELS[guessedAnime.format] ||
        guessedAnime.format ||
        'Desconocido'
      return `su formato es ${fmt}`
    }
    case 'SOURCE': {
      const src =
        SOURCE_LABELS[guessedAnime.source] ||
        guessedAnime.source ||
        'Desconocida'
      return `su fuente es ${src}`
    }
    case 'EPISODE_RANGE': {
      const range = getEpisodeRange(guessedAnime.episodes)
      return range
        ? `tiene ${guessedAnime.episodes} eps (${range.label})`
        : 'no tiene episodios registrados'
    }
    case 'MAIN_TAG': {
      const tags = (guessedAnime.tags || []).map((t) => t.name).join(', ')
      return tags ? `sus etiquetas son ${tags}` : 'no tiene esa etiqueta'
    }
    case 'SCORE_RANGE': {
      const range = getScoreRange(guessedAnime.averageScore)
      return range
        ? `su nota es ${guessedAnime.averageScore}/100 (${range.label})`
        : 'no tiene puntuación'
    }
    default:
      return 'no cumple la condición'
  }
}

function buildPossibleChallenges(anime) {
  const challenges = []

  const studio = anime.studios?.nodes?.[0]?.name
  if (studio) {
    challenges.push({
      type: 'STUDIO',
      categoryLabel: 'Mismo estudio',
      valueLabel: studio,
      targetValue: studio,
    })
  }

  if (anime.seasonYear) {
    challenges.push({
      type: 'YEAR',
      categoryLabel: 'Mismo año',
      valueLabel: String(anime.seasonYear),
      targetValue: anime.seasonYear,
    })
  }

  for (const genre of anime.genres || []) {
    challenges.push({
      type: 'GENRE',
      categoryLabel: 'Mismo género',
      valueLabel: genre,
      targetValue: genre,
    })
  }

  const firstLetter =
    getFirstLetter(anime.title.romaji) || getFirstLetter(anime.title.english)
  if (firstLetter) {
    challenges.push({
      type: 'FIRST_LETTER',
      categoryLabel: 'Misma letra inicial',
      valueLabel: `"${firstLetter}" (JP o EN)`,
      targetValue: firstLetter,
    })
  }

  if (anime.format) {
    challenges.push({
      type: 'FORMAT',
      categoryLabel: 'Mismo formato',
      valueLabel: FORMAT_LABELS[anime.format] || anime.format,
      targetValue: anime.format,
    })
  }

  if (anime.source) {
    challenges.push({
      type: 'SOURCE',
      categoryLabel: 'Misma fuente',
      valueLabel: SOURCE_LABELS[anime.source] || anime.source,
      targetValue: anime.source,
    })
  }

  const epRange = getEpisodeRange(anime.episodes)
  if (epRange) {
    challenges.push({
      type: 'EPISODE_RANGE',
      categoryLabel: 'Mismo rango de episodios',
      valueLabel: epRange.label,
      targetValue: epRange.id,
    })
  }

  const mainTag = anime.tags?.[0]?.name
  if (mainTag) {
    challenges.push({
      type: 'MAIN_TAG',
      categoryLabel: 'Misma etiqueta principal',
      valueLabel: mainTag,
      targetValue: mainTag,
    })
  }

  const scoreRange = getScoreRange(anime.averageScore)
  if (scoreRange) {
    challenges.push({
      type: 'SCORE_RANGE',
      categoryLabel: 'Mismo rango de puntuación',
      valueLabel: scoreRange.label,
      targetValue: scoreRange.id,
    })
  }

  return challenges
}

function pickChallengeForAnime(anime, pool, usedIds, usedCategoryTypes = []) {
  const validChallenges = buildPossibleChallenges(anime).filter((challenge) =>
    pool.some((item) => matchesChallenge(item, anime, challenge, usedIds))
  )

  if (validChallenges.length === 0) return null

  const unusedTypeChallenges = validChallenges.filter(
    (c) => !usedCategoryTypes.includes(c.type)
  )

  let listToPick = unusedTypeChallenges
  if (listToPick.length === 0) {
    const lastType = usedCategoryTypes[usedCategoryTypes.length - 1]
    const notSameAsLast = validChallenges.filter((c) => c.type !== lastType)
    listToPick = notSameAsLast.length > 0 ? notSameAsLast : validChallenges
  }

  return listToPick[Math.floor(Math.random() * listToPick.length)]
}

function createChainStart(pool, excludeId = null) {
  const shuffled = [...pool].sort(() => Math.random() - 0.5)
  const ordered = excludeId
    ? [
        ...shuffled.filter((a) => a.id !== excludeId),
        ...shuffled.filter((a) => a.id === excludeId),
      ]
    : shuffled

  for (const anime of ordered) {
    const challenge = pickChallengeForAnime(anime, pool, [anime.id], [])
    if (challenge) {
      return { startAnime: anime, challenge }
    }
  }

  return null
}

function loadChainPool(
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

function AnimeChain({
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
  const [versusVariant, setVersusVariant] = useState('pingpong')
  const [pool, setPool] = useState([])
  const [chain, setChain] = useState([])
  const [currentChallenge, setCurrentChallenge] = useState(null)
  const [runStreak, setRunStreak] = useState(0)
  const [runScore, setRunScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [status, setStatus] = useState('playing')
  const [lossDetails, setLossDetails] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(CHAIN_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1
  const pointsPerLink = Math.round(BASE_POINTS_PER_LINK * multiplier)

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

    loadChainPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        const start = createChainStart(data)
        if (!start) {
          throw new Error(
            'No hay suficientes animes conectados para iniciar una cadena.'
          )
        }
        setPool(data)
        setChain([{ anime: start.startAnime, linkedByChallenge: null }])
        setCurrentChallenge(start.challenge)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLossDetails(null)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de Anime Chain')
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

    loadChainPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const start = createChainStart(data)
        if (!start) {
          throw new Error(
            'No hay suficientes animes conectados para iniciar una cadena.'
          )
        }
        setPool(data)
        setChain([{ anime: start.startAnime, linkedByChallenge: null }])
        setCurrentChallenge(start.challenge)
        setRunStreak(0)
        setRunScore(0)
        setScoreRowId(null)
        setStatus('playing')
        setLossDetails(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de Anime Chain')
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
    setStatus('playing')
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return

    setLoading(true)
    setError(null)
    setRunStreak(0)
    setRunScore(0)
    setScoreRowId(null)
    setStatus('playing')
    setDifficulty(newDifficulty)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(CHAIN_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  async function handleGuessAnime(guessedAnime) {
    if (status !== 'playing' || !currentChallenge || chain.length === 0) return

    const currentAnime = chain[chain.length - 1].anime
    const usedIds = chain.map((node) => node.anime.id)
    const isMatch = matchesChallenge(
      guessedAnime,
      currentAnime,
      currentChallenge,
      usedIds
    )

    if (!isMatch) {
      const validExamples = pool
        .filter((item) =>
          matchesChallenge(item, currentAnime, currentChallenge, usedIds)
        )
        .slice(0, 3)
        .map((item) => item.title.romaji)

      setLossDetails({
        guessedTitle: guessedAnime.title.romaji,
        reason: describeMismatch(guessedAnime, currentChallenge),
        validExamples,
      })

      if (!versus?.enabled) {
        saveStats({
          ...stats,
          played: stats.played + 1,
          streak: 0,
        })
      }
      setStatus('lost')
      return
    }

    const nextChain = [
      ...chain,
      { anime: guessedAnime, linkedByChallenge: currentChallenge },
    ]
    const linksCompleted = nextChain.length - 1
    setChain(nextChain)

    const nextUsedIds = nextChain.map((node) => node.anime.id)
    const usedCategoryTypes = nextChain
      .map((node) => node.linkedByChallenge?.type)
      .filter(Boolean)

    const nextChallenge =
      linksCompleted >= CHAIN_TARGET
        ? null
        : pickChallengeForAnime(
            guessedAnime,
            pool,
            nextUsedIds,
            usedCategoryTypes
          )

    const chainCompleted = linksCompleted >= CHAIN_TARGET || !nextChallenge

    if (versus?.enabled) {
      versus.onAwardPoints(versus.currentTurn, pointsPerLink)
    } else {
      const nextRunStreak = runStreak + 1
      const nextRunScore = runScore + pointsPerLink
      setRunStreak(nextRunStreak)
      setRunScore(nextRunScore)

      saveStats({
        played: chainCompleted ? stats.played + 1 : stats.played,
        won: chainCompleted ? stats.won + 1 : stats.won,
        streak: nextRunStreak,
        bestStreak: Math.max(stats.bestStreak, nextRunStreak),
        totalScore: stats.totalScore + pointsPerLink,
      })

      const newRowId = await onSaveScore?.({
        rowId: scoreRowId,
        gameId: 'anime-chain',
        modeLabel: getModeLabel(),
        score: nextRunScore,
        details: {
          streak: nextRunStreak,
          correct: nextRunStreak,
          chainsCompleted: Math.floor(nextRunStreak / CHAIN_TARGET),
          difficulty: source === 'global' ? difficulty : 'list',
          multiplier,
        },
      })
      if (newRowId) setScoreRowId(newRowId)
    }

    if (chainCompleted) {
      setStatus('won')
      return
    }

    setCurrentChallenge(nextChallenge)

    if (versus?.enabled && versusVariant === 'pingpong') {
      versus.onNextTurn()
    }
  }

  function handleNewChain() {
    const keepRunAlive = status === 'won' && !versus?.enabled
    if (!keepRunAlive && !versus?.enabled) {
      setRunStreak(0)
      setRunScore(0)
      setScoreRowId(null)
    }

    const start = createChainStart(pool, chain[chain.length - 1]?.anime?.id)
    if (!start) return

    setChain([{ anime: start.startAnime, linkedByChallenge: null }])
    setCurrentChallenge(start.challenge)
    setStatus('playing')
    setLossDetails(null)

    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const linksDone = Math.max(0, chain.length - 1)
  const usedIds = chain.map((node) => node.anime.id)
  const currentAnime = chain[chain.length - 1]?.anime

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
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'}
              )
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

        {versus?.enabled && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider mr-1">
              Estilo de cadena (2P):
            </span>
            <button
              onClick={() => setVersusVariant('pingpong')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                versusVariant === 'pingpong'
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🏓 Compartida (Ping-Pong)
            </button>
            <button
              onClick={() => setVersusVariant('individual')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                versusVariant === 'individual'
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👤 Cadena individual
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Preparando cadena de animes...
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
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-violet-500/30 text-sm">
              Cadena actual:{' '}
              <strong className="text-violet-300">
                {linksDone} / {CHAIN_TARGET}
              </strong>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Por enlace:{' '}
              <strong className="text-lime-400">+{pointsPerLink} pts</strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{multiplier})
                </span>
              )}
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-rose-500/30 text-xs text-rose-300 font-semibold">
              ⚠️ 1 fallo rompe la racha
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  Racha actual:{' '}
                  <strong className="text-emerald-400">
                    {runStreak} {runStreak === 1 ? 'enlace' : 'enlaces'}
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
              Catálogo: {pool.length} animes
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {chain.map((node, index) => (
                <div key={node.anime.id} className="flex items-center gap-2">
                  {index > 0 && node.linkedByChallenge && (
                    <div className="flex flex-col items-center px-1">
                      <span className="text-[10px] text-emerald-300 font-semibold whitespace-nowrap">
                        {node.linkedByChallenge.categoryLabel}
                      </span>
                      <span className="text-emerald-400 text-sm font-bold">
                        →
                      </span>
                    </div>
                  )}

                  <div
                    className={`w-24 sm:w-28 rounded-xl border overflow-hidden bg-slate-950 flex flex-col ${
                      index === chain.length - 1 && status === 'playing'
                        ? 'border-violet-400 shadow-lg shadow-violet-500/15'
                        : 'border-emerald-500/40'
                    }`}
                  >
                    <div className="h-28 sm:h-32 w-full overflow-hidden bg-slate-800">
                      <img
                        src={node.anime.coverImage.large}
                        alt={node.anime.title.romaji}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="p-1.5 text-[11px] font-semibold text-white text-center line-clamp-2 min-h-9 flex items-center justify-center">
                      {node.anime.title.romaji}
                    </p>
                  </div>
                </div>
              ))}

              {Array.from({ length: CHAIN_TARGET - linksDone }).map((_, i) => (
                <div key={`pending-${i}`} className="flex items-center gap-2">
                  <span className="text-slate-600 font-bold">→</span>
                  <div
                    className={`w-20 sm:w-24 h-36 sm:h-40 rounded-xl border border-dashed flex flex-col items-center justify-center text-center p-2 ${
                      i === 0 && status === 'playing'
                        ? 'border-violet-400/70 bg-violet-500/5 text-violet-300'
                        : 'border-slate-800 bg-slate-950/40 text-slate-600'
                    }`}
                  >
                    <span className="text-lg font-bold">
                      #{linksDone + i + 1}
                    </span>
                    <span className="text-[10px] mt-1">
                      {i === 0 && status === 'playing'
                        ? 'Siguiente'
                        : 'Bloqueado'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {status === 'playing' && currentAnime && currentChallenge ? (
            <>
              <div className="max-w-xl mx-auto bg-slate-900 border border-violet-500/40 rounded-2xl p-5 text-center shadow-xl">
                <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                  {versus?.enabled
                    ? `Turno de @${activePlayer?.name} · Eslabón ${linksDone + 1} de ${CHAIN_TARGET}`
                    : `Eslabón ${linksDone + 1} de ${CHAIN_TARGET}`}
                </p>
                <p className="text-sm text-slate-300">
                  Anime actual:{' '}
                  <strong className="text-white">
                    {currentAnime.title.romaji}
                  </strong>
                </p>
                <div className="mt-3 inline-block px-4 py-2 rounded-xl bg-violet-500/15 border border-violet-400/40">
                  <span className="text-xs text-violet-300 uppercase tracking-wider block">
                    {currentChallenge.categoryLabel}
                  </span>
                  <span className="text-xl font-extrabold text-lime-300">
                    {currentChallenge.valueLabel}
                  </span>
                </div>
              </div>

              <SearchAutocomplete
                key={`${chain[0]?.anime?.id}-${linksDone}`}
                items={pool}
                guessedIds={usedIds}
                mode="anime"
                theme="violet"
                onSelect={handleGuessAnime}
                placeholder="Escribe un anime que cumpla la condición..."
              />
            </>
          ) : (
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
                  ? `🔗 ¡Cadena completada (${linksDone}/${CHAIN_TARGET})!`
                  : `💥 ¡Racha rota en el eslabón ${linksDone + 1}!`}
              </p>

              {status === 'lost' && lossDetails && (
                <div className="text-sm text-slate-300 space-y-2 mb-4">
                  <p>
                    Elegiste{' '}
                    <strong className="text-white">
                      {lossDetails.guessedTitle}
                    </strong>
                    , pero {lossDetails.reason} (se pedía{' '}
                    <strong className="text-lime-300">
                      {currentChallenge?.categoryLabel}:{' '}
                      {currentChallenge?.valueLabel}
                    </strong>
                    ).
                  </p>
                  {!versus?.enabled && (
                    <p
                      className={`text-xs font-semibold ${
                        runStreak > 0 ? 'text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      {runStreak > 0
                        ? `Racha final de ${runStreak} ${
                            runStreak === 1 ? 'enlace' : 'enlaces'
                          } (${runScore} pts guardados en el ranking).`
                        : 'No sumaste enlaces en esta racha (0 pts).'}
                    </p>
                  )}
                  {lossDetails.validExamples.length > 0 && (
                    <p className="text-xs text-slate-400">
                      Ejemplos válidos:{' '}
                      <span className="text-emerald-300">
                        {lossDetails.validExamples.join(', ')}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {status === 'won' && (
                <p className="text-sm text-slate-300 mb-4">
                  {versus?.enabled
                    ? '¡Gran trabajo enlazando los 5 animes!'
                    : `¡+${linksDone * pointsPerLink} pts en esta cadena! Racha acumulada: ${runStreak} ${
                        runStreak === 1 ? 'enlace' : 'enlaces'
                      } (${runScore} pts en el ranking).`}
                </p>
              )}

              <button
                onClick={handleNewChain}
                className="px-6 py-2.5 rounded-xl font-semibold bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
              >
                {versus?.enabled
                  ? `Nueva cadena (Turno de @${nextPlayer?.name}) →`
                  : status === 'won'
                    ? 'Continuar racha (Nueva cadena) →'
                    : 'Empezar nueva racha →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AnimeChain