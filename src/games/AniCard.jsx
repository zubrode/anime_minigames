import { useEffect, useState } from 'react'
import { fetchAniCardPool, fetchUserAniCardPool } from '../services/anilistApi'

const ANICARD_STATS_KEY = 'anicard_stats_by_source'
const MAX_ATTEMPTS = 10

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

const SEASON_LABELS = {
  WINTER: 'Invierno',
  SPRING: 'Primavera',
  SUMMER: 'Verano',
  FALL: 'Otoño',
}

function JapanFlagIcon() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="w-6 h-4 rounded-[3px] shadow-sm inline-block shrink-0 border border-slate-700"
      aria-label="Japonés"
    >
      <rect width="24" height="16" fill="#ffffff" />
      <circle cx="12" cy="8" r="4.5" fill="#bc002d" />
    </svg>
  )
}

function UkFlagIcon() {
  return (
    <svg
      viewBox="0 0 24 16"
      className="w-6 h-4 rounded-[3px] shadow-sm inline-block shrink-0 border border-slate-700"
      aria-label="Inglés"
    >
      <rect width="24" height="16" fill="#012169" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#ffffff" strokeWidth="3" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#c8102e" strokeWidth="1.4" />
      <path d="M12,0 V16 M0,8 H24" stroke="#ffffff" strokeWidth="5" />
      <path d="M12,0 V16 M0,8 H24" stroke="#c8102e" strokeWidth="3" />
    </svg>
  )
}

function getFirstLetter(text) {
  if (!text) return '—'
  const match = text.trim().match(/[A-Za-z0-9]/)
  return match ? match[0].toUpperCase() : text.trim().charAt(0).toUpperCase()
}

function formatSource(source) {
  if (!source) return 'Desconocida'
  return SOURCE_LABELS[source] || source
}

function formatSeason(season, year) {
  if (!season && !year) return 'Desconocida'
  if (!season) return String(year)
  const seasonName = SEASON_LABELS[season] || season
  return year ? `${seasonName} ${year}` : seasonName
}

function getThreeTags(anime) {
  const tagNames = (anime.tags || []).map((t) => t.name)
  const genreNames = anime.genres || []
  const combined = [...new Set([...tagNames, ...genreNames])]

  return {
    mainTag: combined[0] || 'Anime',
    secondTag: combined[1] || '—',
    thirdTag: combined[2] || '—',
  }
}

function pickRandomAnime(pool, excludeId = null) {
  const candidates = excludeId
    ? pool.filter((anime) => anime.id !== excludeId)
    : pool
  const index = Math.floor(Math.random() * candidates.length)
  return candidates[index]
}

function filterAnimeSuggestions(pool, searchQuery, guessedIds) {
  const q = searchQuery.trim().toLowerCase()
  if (!q) return []

  const available = pool.filter((anime) => !guessedIds.includes(anime.id))

  // Con 1 sola letra, mostramos únicamente animes cuyo título empiece por esa letra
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

function loadAniCardPool(source, anilistUser) {
  if (source === 'user' && anilistUser) {
    return fetchUserAniCardPool(anilistUser.name)
  }
  return fetchAniCardPool(4)
}

function ClueBox({ number, label, unlocked, highlight = false, children }) {
  return (
    <div
      className={`rounded-2xl p-4 border text-center flex flex-col justify-center min-h-24 transition-all ${
        unlocked
          ? highlight
            ? 'bg-lime-400/15 border-lime-400/60 shadow-lg shadow-lime-500/10'
            : 'bg-slate-900 border-purple-500/40 shadow-md'
          : 'bg-slate-900/40 border-slate-800/80 text-slate-600'
      }`}
    >
      <span
        className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${
          unlocked
            ? highlight
              ? 'text-lime-300'
              : 'text-purple-300/80'
            : 'text-slate-600'
        }`}
      >
        Pista {number} · {label}
      </span>

      {unlocked ? (
        <div>{children}</div>
      ) : (
        <div className="text-lg opacity-40">🔒</div>
      )}
    </div>
  )
}

function AniCard({ anilistUser }) {
  const [source, setSource] = useState('global') // 'global' | 'user'
  const [pool, setPool] = useState([])
  const [secretAnime, setSecretAnime] = useState(null)
  const [revealedCount, setRevealedCount] = useState(1)
  const [attempts, setAttempts] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [status, setStatus] = useState('playing') // 'playing' | 'won' | 'lost'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(ANICARD_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const statsKey =
    source === 'user' && anilistUser
      ? `user-${anilistUser.name.toLowerCase()}`
      : 'global'
  const stats = statsByKey[statsKey] || DEFAULT_STATS

  useEffect(() => {
    let isCancelled = false

    loadAniCardPool(source, anilistUser)
      .then((data) => {
        if (isCancelled) return
        setPool(data)
        setSecretAnime(pickRandomAnime(data))
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de AniCard')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [source, anilistUser])

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadAniCardPool(source, anilistUser)
      .then((data) => {
        setPool(data)
        setSecretAnime(pickRandomAnime(data))
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de AniCard')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !anilistUser) return

    setLoading(true)
    setError(null)
    setRevealedCount(1)
    setAttempts([])
    setSearchQuery('')
    setStatus('playing')
    setSource(newSource)
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(ANICARD_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleGuessAnime(anime) {
    if (status !== 'playing' || !secretAnime) return

    const isCorrect = anime.id === secretAnime.id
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

    if (isCorrect) {
      const earnedPoints = 110 - revealedCount * 10
      const nextStreak = stats.streak + 1
      saveStats({
        played: stats.played + 1,
        won: stats.won + 1,
        streak: nextStreak,
        bestStreak: Math.max(stats.bestStreak, nextStreak),
        totalScore: stats.totalScore + earnedPoints,
      })
      setStatus('won')
    } else if (newAttempts.length >= MAX_ATTEMPTS) {
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
      setStatus('lost')
    } else {
      setRevealedCount((prev) => prev + 1)
    }
  }

  function handleSkipClue() {
    if (status !== 'playing') return

    const newAttempts = [
      ...attempts,
      {
        id: `skip-${attempts.length}`,
        name: 'Pista saltada',
        correct: false,
      },
    ]

    setAttempts(newAttempts)
    setSearchQuery('')

    if (newAttempts.length >= MAX_ATTEMPTS) {
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
      setStatus('lost')
    } else {
      setRevealedCount((prev) => prev + 1)
    }
  }

  function handleNewRound() {
    setSecretAnime(pickRandomAnime(pool, secretAnime?.id))
    setRevealedCount(1)
    setAttempts([])
    setSearchQuery('')
    setStatus('playing')
  }

  const isGameOver = status !== 'playing'
  const potentialPoints = 110 - revealedCount * 10
  const guessedIds = attempts.map((a) => a.id)
  const suggestions = filterAnimeSuggestions(pool, searchQuery, guessedIds)
  const hasQuery = searchQuery.trim().length > 0

  return (
    <div className="space-y-6">
      {/* Selector de Origen (Global o Tu lista) */}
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

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          {source === 'user'
            ? `Cargando los animes de @${anilistUser?.name} para AniCard...`
            : 'Cargando Top 200 animes para AniCard...'}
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
          {/* Cabecera de puntuación y estado de la ronda */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-purple-500/30 text-sm">
              Pista{' '}
              <strong className="text-purple-300">
                {isGameOver ? MAX_ATTEMPTS : revealedCount}
              </strong>{' '}
              de {MAX_ATTEMPTS}
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Valor actual:{' '}
              <strong className="text-lime-400">{potentialPoints} pts</strong>
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
              🔥 Racha:{' '}
              <strong className="text-amber-400">{stats.streak}</strong>{' '}
              <span className="text-slate-500 text-xs">
                (Máx: {stats.bestStreak})
              </span>
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
              ⭐ Total:{' '}
              <strong className="text-indigo-300">{stats.totalScore}</strong>
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
              Catálogo: {pool.length} animes
            </div>
          </div>

          {(() => {
            const { mainTag, secondTag, thirdTag } = getThreeTags(secretAnime)
            const studioName =
              secretAnime.studios?.nodes?.[0]?.name || 'Desconocido'
            const jpInitial = getFirstLetter(secretAnime.title.romaji)
            const enInitial = getFirstLetter(secretAnime.title.english)

            const isClueUnlocked = (clueNumber) =>
              isGameOver || revealedCount >= clueNumber

            const isImageUnlocked = isClueUnlocked(10)
            const shouldBlurImage =
              status === 'playing' && revealedCount === 10

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Pista 10: Tarjeta de Portada (Izquierda en escritorio) */}
                <div
                  className={`lg:col-span-4 rounded-2xl border p-4 flex flex-col items-center justify-between transition-all ${
                    status === 'won'
                      ? 'bg-emerald-950/40 border-emerald-500 shadow-lg shadow-emerald-500/10'
                      : status === 'lost'
                        ? 'bg-rose-950/40 border-rose-500 shadow-lg shadow-rose-500/10'
                        : 'bg-slate-900 border-purple-500/30'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300/80 mb-3">
                    Pista 10 · Portada
                  </span>

                  <div className="w-full max-w-60 aspect-[2/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
                    {isImageUnlocked ? (
                      <img
                        src={secretAnime.coverImage.large}
                        alt={
                          isGameOver
                            ? secretAnime.title.romaji
                            : 'Portada oculta'
                        }
                        className={`w-full h-full object-cover transition-all duration-500 ${
                          shouldBlurImage
                            ? 'blur-xl scale-110'
                            : 'blur-0 scale-100'
                        }`}
                      />
                    ) : (
                      <div className="text-center p-4">
                        <p className="text-4xl mb-2 opacity-40">🔒</p>
                        <p className="text-xs text-slate-500">
                          Se revela (borrosa) en la pista 10
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 text-center min-h-12 flex flex-col justify-center">
                    {isGameOver ? (
                      <>
                        <p
                          className={`font-bold text-base ${
                            status === 'won'
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {secretAnime.title.romaji}
                        </p>
                        {secretAnime.title.english &&
                          secretAnime.title.english !==
                            secretAnime.title.romaji && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              {secretAnime.title.english}
                            </p>
                          )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">??? ??? ???</p>
                    )}
                  </div>
                </div>

                {/* Pistas 1 a 9 (Derecha en escritorio) */}
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 1. Empieza por */}
                  <ClueBox
                    number={1}
                    label="Empieza por"
                    unlocked={isClueUnlocked(1)}
                  >
                    <div className="flex justify-center items-center gap-5 text-xl font-extrabold">
                      <span
                        className="flex items-center gap-2"
                        title="Título japonés (Romaji)"
                      >
                        <JapanFlagIcon />
                        <span className="text-lime-400">{jpInitial}</span>
                      </span>
                      <span
                        className="flex items-center gap-2"
                        title="Título en inglés"
                      >
                        <UkFlagIcon />
                        <span className="text-lime-400">{enInitial}</span>
                      </span>
                    </div>
                  </ClueBox>

                  {/* 2. Fuente */}
                  <ClueBox
                    number={2}
                    label="Fuente"
                    unlocked={isClueUnlocked(2)}
                  >
                    <p className="text-lg font-bold text-white">
                      {formatSource(secretAnime.source)}
                    </p>
                  </ClueBox>

                  {/* 3. Estudio */}
                  <ClueBox
                    number={3}
                    label="Estudio"
                    unlocked={isClueUnlocked(3)}
                  >
                    <p className="text-base font-bold text-white line-clamp-2">
                      {studioName}
                    </p>
                  </ClueBox>

                  {/* 4. Puntuación en AniList */}
                  <ClueBox
                    number={4}
                    label="Puntuación AniList"
                    unlocked={isClueUnlocked(4)}
                  >
                    <p className="text-2xl font-extrabold text-lime-400">
                      {secretAnime.averageScore
                        ? `${secretAnime.averageScore} / 100`
                        : 'Sin nota'}
                    </p>
                  </ClueBox>

                  {/* 5. Popularidad en AniList */}
                  <ClueBox
                    number={5}
                    label="Popularidad AniList"
                    unlocked={isClueUnlocked(5)}
                  >
                    {secretAnime.popularityRank ? (
                      <>
                        <p className="text-2xl font-extrabold text-lime-400">
                          #{secretAnime.popularityRank}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {secretAnime.popularity.toLocaleString('es-ES')}{' '}
                          usuarios
                        </p>
                      </>
                    ) : (
                      <p className="text-lg font-extrabold text-lime-400">
                        {secretAnime.popularity.toLocaleString('es-ES')}{' '}
                        usuarios
                      </p>
                    )}
                  </ClueBox>

                  {/* 6. Temporada */}
                  <ClueBox
                    number={6}
                    label="Temporada"
                    unlocked={isClueUnlocked(6)}
                  >
                    <p className="text-lg font-bold text-amber-300">
                      {formatSeason(secretAnime.season, secretAnime.seasonYear)}
                    </p>
                  </ClueBox>

                  {/* 7. Etiqueta 3 */}
                  <ClueBox
                    number={7}
                    label="Etiqueta 3"
                    unlocked={isClueUnlocked(7)}
                    highlight={true}
                  >
                    <p className="text-base font-bold text-lime-200">
                      {thirdTag}
                    </p>
                  </ClueBox>

                  {/* 8. Etiqueta 2 */}
                  <ClueBox
                    number={8}
                    label="Etiqueta 2"
                    unlocked={isClueUnlocked(8)}
                    highlight={true}
                  >
                    <p className="text-base font-bold text-lime-200">
                      {secondTag}
                    </p>
                  </ClueBox>

                  {/* 9. Etiqueta Principal */}
                  <ClueBox
                    number={9}
                    label="Etiqueta Principal"
                    unlocked={isClueUnlocked(9)}
                    highlight={true}
                  >
                    <p className="text-base font-extrabold text-lime-300">
                      ★ {mainTag}
                    </p>
                  </ClueBox>
                </div>
              </div>
            )
          })()}

          {/* 10 bolitas de intentos */}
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
              <p className="text-xs text-slate-400 text-center max-w-2xl">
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

          {/* Buscador de anime o Resultado final */}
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
                  placeholder={
                    source === 'user'
                      ? `Busca un anime de la lista de @${anilistUser?.name}...`
                      : 'Escribe el nombre de un anime (Top 200)...'
                  }
                  className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-purple-500/40 text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
                <button
                  type="button"
                  onClick={handleSkipClue}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  Saltar pista
                </button>
              </div>

              {/* Lista desplegable de autocompletado */}
              {hasQuery && (
                <div className="mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
                  {suggestions.length > 0 ? (
                    suggestions.map((anime) => (
                      <button
                        key={anime.id}
                        type="button"
                        onClick={() => handleGuessAnime(anime)}
                        className="w-full text-left px-4 py-2.5 hover:bg-purple-600/20 border-b border-slate-800/80 last:border-b-0 transition cursor-pointer"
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
                      No se encontraron animes con &ldquo;{searchQuery}&rdquo; en este catálogo.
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
                className={`text-lg font-bold mb-1 ${
                  status === 'won' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {status === 'won'
                  ? `¡Acertaste en ${attempts.length} ${
                      attempts.length === 1 ? 'intento' : 'intentos'
                    }! (+${potentialPoints} pts)`
                  : '¡Se acabaron las 10 pistas!'}
              </p>
              <p className="text-sm text-slate-300 mb-4">
                El anime era{' '}
                <strong className="text-white">
                  {secretAnime.title.romaji}
                </strong>
              </p>
              <button
                onClick={handleNewRound}
                className="px-6 py-2.5 rounded-xl font-semibold bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer"
              >
                Siguiente anime →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AniCard