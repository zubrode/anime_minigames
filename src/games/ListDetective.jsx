import { useEffect, useState } from 'react'
import { fetchUserRatedList } from '../services/anilistApi'

const LIST_DETECTIVE_BEST_KEY = 'list_detective_best_scores'
const POINTS_PER_HIT = 25

const FORMAT_LABELS = {
  TV: 'Serie TV',
  TV_SHORT: 'TV Corta',
  MOVIE: 'Película',
  SPECIAL: 'Especial',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Música',
}

const STATUS_LABELS = {
  COMPLETED: 'Completado',
  CURRENT: 'Viendo',
  PAUSED: 'En pausa',
  DROPPED: 'Dropeado',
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

function formatScoreOutOfTen(score100) {
  const val = score100 / 10
  return Number.isInteger(val) ? String(val) : val.toFixed(1)
}

function buildRoundFromItems(items, usedOutlierIds = []) {
  const favorites = items.filter((item) => item.isFavorite)
  const outliers = items.filter((item) => item.isOutlier)

  if (favorites.length < 3 || outliers.length < 1) {
    return {
      error: `Esta lista tiene ${favorites.length} animes con nota ≥ 8 y ${outliers.length} con nota ≤ 7. Se necesitan al menos 3 favoritos (≥ 8) y 1 infiltrado (≤ 7).`,
      question: null,
      nextUsedOutlierIds: usedOutlierIds,
      favoritesCount: favorites.length,
      outliersCount: outliers.length,
    }
  }

  let candidates = outliers.filter((item) => !usedOutlierIds.includes(item.id))
  let resetUsed = false
  if (candidates.length === 0) {
    candidates = outliers
    resetUsed = true
  }

  const chosenOutlier =
    candidates[Math.floor(Math.random() * candidates.length)]
  const chosenFavorites = shuffleArray(
    favorites.filter((item) => item.id !== chosenOutlier.id)
  ).slice(0, 3)

  if (chosenFavorites.length < 3) {
    return {
      error:
        'No hay suficientes animes distintos con nota ≥ 8 para completar la ronda.',
      question: null,
      nextUsedOutlierIds: usedOutlierIds,
      favoritesCount: favorites.length,
      outliersCount: outliers.length,
    }
  }

  const cards = shuffleArray([chosenOutlier, ...chosenFavorites])

  return {
    error: null,
    question: {
      outlierId: chosenOutlier.id,
      cards,
    },
    nextUsedOutlierIds: resetUsed
      ? [chosenOutlier.id]
      : [...usedOutlierIds, chosenOutlier.id],
    favoritesCount: favorites.length,
    outliersCount: outliers.length,
  }
}

function ListDetective({ player1, player2, versus, onSaveScore }) {
  const isCrossedVersus = Boolean(versus?.enabled && player1 && player2)

  const [manualSoloChoice, setManualSoloChoice] = useState(null)
  const [customUsername, setCustomUsername] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  const [dataset, setDataset] = useState({
    username: null,
    items: [],
    favoritesCount: 0,
    outliersCount: 0,
    error: null,
  })

  const [question, setQuestion] = useState(null)
  const [usedOutlierIds, setUsedOutlierIds] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [lastOutcome, setLastOutcome] = useState(null)

  const [runState, setRunState] = useState({
    target: null,
    turn: 1,
    streak: 0,
    score: 0,
    scoreRowId: null,
  })

  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(LIST_DETECTIVE_BEST_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  // Determinar perfil objetivo según modo
  let targetUser;
  if (isCrossedVersus) {
    const activeTurn = versus?.currentTurn === 2 ? 2 : 1
    targetUser =
      activeTurn === 1
        ? versus?.player2 || player2
        : versus?.player1 || player1
  } else if (customUsername) {
    targetUser = { name: customUsername }
  } else if (player1 && player2) {
    targetUser =
      manualSoloChoice === 'p2'
        ? player2
        : manualSoloChoice === 'p1'
          ? player1
          : player1
  } else {
    targetUser = player1 || player2 || null
  }

  const effectiveUsername = targetUser?.name || null
  const currentTurnNumber = versus?.enabled
    ? versus.currentTurn === 2
      ? 2
      : 1
    : 1

  const isSameRunContext =
    Boolean(effectiveUsername) &&
    runState.target === effectiveUsername.toLowerCase() &&
    (!versus?.enabled || runState.turn === currentTurnNumber)

  const currentStreak = isSameRunContext ? runState.streak : 0
  const currentScore = isSameRunContext ? runState.score : 0
  const currentScoreRowId = isSameRunContext ? runState.scoreRowId : null

  const recordKey = effectiveUsername
    ? `user-${effectiveUsername.toLowerCase()}`
    : 'none'
  const currentBestStreak = bestScores[recordKey] || 0

  const isLoading =
    Boolean(effectiveUsername) &&
    dataset.username !== effectiveUsername.toLowerCase()

  const activePlayer =
    versus?.currentTurn === 2 ? versus?.player2 : versus?.player1
  const nextPlayer =
    versus?.currentTurn === 2 ? versus?.player1 : versus?.player2

  useEffect(() => {
    if (!effectiveUsername) return

    let isCancelled = false
    const lowerTarget = effectiveUsername.toLowerCase()

    fetchUserRatedList(effectiveUsername)
      .then((items) => {
        if (isCancelled) return
        const round = buildRoundFromItems(items, [])
        setDataset({
          username: lowerTarget,
          items,
          favoritesCount: round.favoritesCount,
          outliersCount: round.outliersCount,
          error: round.error,
        })
        setQuestion(round.question)
        setUsedOutlierIds(round.nextUsedOutlierIds)
        setSelectedId(null)
        setLastOutcome(null)
      })
      .catch((err) => {
        if (isCancelled) return
        setDataset({
          username: lowerTarget,
          items: [],
          favoritesCount: 0,
          outliersCount: 0,
          error: err.message || 'No se pudo cargar la lista de AniList.',
        })
        setQuestion(null)
        setSelectedId(null)
        setLastOutcome(null)
      })

    return () => {
      isCancelled = true
    }
  }, [effectiveUsername, retryCount])

  function handleSelectSoloTarget(choice) {
    setCustomUsername('')
    setManualSoloChoice(choice)
    setSelectedId(null)
    setLastOutcome(null)
  }

  function handleSubmitCustomUser(event) {
    event.preventDefault()
    const trimmed = customInput.trim()
    if (!trimmed) return
    setCustomUsername(trimmed)
    setDataset({
      username: null,
      items: [],
      favoritesCount: 0,
      outliersCount: 0,
      error: null,
    })
    setSelectedId(null)
    setLastOutcome(null)
  }

  function handleClearCustomUser() {
    setCustomUsername('')
    setCustomInput('')
    setDataset({
      username: null,
      items: [],
      favoritesCount: 0,
      outliersCount: 0,
      error: null,
    })
    setSelectedId(null)
    setLastOutcome(null)
  }

  function handleRetry() {
    setDataset({
      username: null,
      items: [],
      favoritesCount: 0,
      outliersCount: 0,
      error: null,
    })
    setRetryCount((prev) => prev + 1)
  }

  function handleSelectCard(card) {
    if (selectedId !== null || !question || !effectiveUsername) return

    const isCorrect = card.id === question.outlierId
    setSelectedId(card.id)

    const lowerTarget = effectiveUsername.toLowerCase()

    if (isCorrect) {
      const nextStreak = currentStreak + 1
      const nextScore = currentScore + POINTS_PER_HIT

      setRunState({
        target: lowerTarget,
        turn: currentTurnNumber,
        streak: nextStreak,
        score: nextScore,
        scoreRowId: currentScoreRowId,
      })

      setLastOutcome({
        isCorrect: true,
        previousStreak: currentStreak,
        pointsEarned: POINTS_PER_HIT,
      })

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, POINTS_PER_HIT)
      } else {
        if (nextStreak > currentBestStreak) {
          const updatedBest = { ...bestScores, [recordKey]: nextStreak }
          setBestScores(updatedBest)
          localStorage.setItem(
            LIST_DETECTIVE_BEST_KEY,
            JSON.stringify(updatedBest)
          )
        }

        const savePromise = onSaveScore?.({
          gameId: 'list-detective',
          modeLabel: `Lista @${effectiveUsername}`,
          score: nextScore,
          details: {
            streak: nextStreak,
            targetUser: effectiveUsername,
          },
          rowId: currentScoreRowId,
        })

        Promise.resolve(savePromise)
          .then((saved) => {
            const savedId = saved?.id || saved?.data?.id
            if (savedId) {
              setRunState((prev) =>
                prev.target === lowerTarget &&
                prev.turn === currentTurnNumber
                  ? { ...prev, scoreRowId: savedId }
                  : prev
              )
            }
          })
          .catch(() => {})
      }
    } else {
      setLastOutcome({
        isCorrect: false,
        previousStreak: currentStreak,
        pointsEarned: 0,
      })

      setRunState({
        target: lowerTarget,
        turn: currentTurnNumber,
        streak: 0,
        score: 0,
        scoreRowId: null,
      })
    }
  }

  function handleNextRound() {
    if (!dataset.items.length) return
    const next = buildRoundFromItems(dataset.items, usedOutlierIds)
    if (next.error) {
      setDataset((prev) => ({ ...prev, error: next.error }))
      setQuestion(null)
    } else {
      setQuestion(next.question)
      setUsedOutlierIds(next.nextUsedOutlierIds)
    }
    setSelectedId(null)
    setLastOutcome(null)
  }

  function handlePassTurn() {
    setSelectedId(null)
    setLastOutcome(null)
    setRunState({
      target: null,
      turn: currentTurnNumber === 1 ? 2 : 1,
      streak: 0,
      score: 0,
      scoreRowId: null,
    })
    versus?.onNextTurn?.()
  }

  return (
    <div className="space-y-6">
      {/* Barra de origen / selección de lista */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        {isCrossedVersus ? (
          <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
            <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-semibold">
              ⚔️ Duelo cruzado
            </span>
            <span className="text-slate-300">
              Turno de{' '}
              <strong className="text-amber-300">
                @{activePlayer?.name}
              </strong>{' '}
              investigando la lista de{' '}
              <strong className="text-emerald-300">
                @{effectiveUsername}
              </strong>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Lista investigada:
            </span>

            {player1 && (
              <button
                type="button"
                onClick={() => handleSelectSoloTarget('p1')}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  !customUsername &&
                  effectiveUsername?.toLowerCase() ===
                    player1.name.toLowerCase()
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                📋 @{player1.name}
              </button>
            )}

            {player2 && (
              <button
                type="button"
                onClick={() => handleSelectSoloTarget('p2')}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  !customUsername &&
                  effectiveUsername?.toLowerCase() ===
                    player2.name.toLowerCase()
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                📋 @{player2.name}
              </button>
            )}

            <form
              onSubmit={handleSubmitCustomUser}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Otro usuario AniList..."
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 w-44"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                Buscar
              </button>
              {customUsername && (
                <button
                  type="button"
                  onClick={handleClearCustomUser}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                >
                  ✕
                </button>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Sin ningún usuario conectado */}
      {!effectiveUsername ? (
        <div className="max-w-xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <div className="text-4xl">🕵️</div>
          <h2 className="text-xl font-bold text-white">
            Conecta un perfil de AniList para investigar
          </h2>
          <p className="text-sm text-slate-400">
            Conecta al Jugador 1 o Jugador 2 en la barra superior, o escribe
            arriba cualquier usuario público de AniList que tenga animes
            puntuados.
          </p>
        </div>
      ) : isLoading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Analizando las puntuaciones de{' '}
          <strong className="text-emerald-300">@{effectiveUsername}</strong> en
          AniList...
        </div>
      ) : dataset.error ? (
        <div className="max-w-xl mx-auto bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300 space-y-4">
          <p>{dataset.error}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
            >
              Reintentar
            </button>
            {isCrossedVersus && (
              <button
                type="button"
                onClick={handlePassTurn}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
              >
                Pasar turno a @{nextPlayer?.name} →
              </button>
            )}
          </div>
        </div>
      ) : question ? (
        <div className="space-y-5">
          {/* Marcador de racha */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
              🔥 Racha:{' '}
              <strong className="text-emerald-400 text-base">
                {currentStreak}
              </strong>
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  Puntos:{' '}
                  <strong className="text-indigo-300 text-base">
                    {currentScore}
                  </strong>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  🏆 Récord en @{effectiveUsername}:{' '}
                  <strong className="text-amber-400">
                    {currentBestStreak}
                  </strong>
                </div>
              </>
            )}

            <div className="px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
              ⭐ {dataset.favoritesCount} favoritos (≥8) · 🐑{' '}
              {dataset.outliersCount} ovejas negras (≤7)
            </div>
          </div>

          {/* Consigna */}
          <div className="max-w-2xl mx-auto text-center space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              🕵️ List Detective · +{POINTS_PER_HIT} pts por acierto
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              ¿Cuál de estos 4 animes puntuó{' '}
              <span className="text-emerald-300">@{effectiveUsername}</span> con
              un <span className="text-rose-300">7 o menos</span>?
            </h2>
            <p className="text-xs text-slate-400">
              Los otros 3 tienen una nota de 8 o superior en su perfil.
            </p>
          </div>

          {/* 4 Tarjetas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {question.cards.map((card) => {
              const isRevealed = selectedId !== null
              const isOutlier = card.id === question.outlierId
              const isSelected = selectedId === card.id
              const mainTitle = card.title?.english || card.title?.romaji
              const altTitle =
                card.title?.romaji &&
                card.title?.english &&
                card.title.romaji !== card.title.english
                  ? card.title.romaji
                  : null
              const studio = card.studios?.nodes?.[0]?.name
              const formatLabel =
                FORMAT_LABELS[card.format] || card.format || 'Anime'
              const statusLabel =
                STATUS_LABELS[card.status] || card.status || ''

              let cardBorderClass =
                'border-slate-800 bg-slate-900 hover:border-amber-400/70 hover:-translate-y-0.5'
              if (isRevealed) {
                if (isOutlier) {
                  cardBorderClass =
                    'border-rose-500 bg-rose-950/20 shadow-lg shadow-rose-500/15'
                } else if (isSelected) {
                  cardBorderClass =
                    'border-amber-500/70 bg-slate-900/90 opacity-85'
                } else {
                  cardBorderClass =
                    'border-emerald-500/40 bg-slate-900/80 opacity-90'
                }
              }

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleSelectCard(card)}
                  disabled={isRevealed}
                  className={`group text-left rounded-2xl border overflow-hidden flex flex-col transition ${
                    isRevealed ? 'cursor-default' : 'cursor-pointer'
                  } ${cardBorderClass}`}
                >
                  <div className="relative aspect-[3/4] w-full bg-slate-950 overflow-hidden">
                    <img
                      src={
                        card.coverImage?.extraLarge || card.coverImage?.large
                      }
                      alt={mainTitle}
                      className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />

                    {isRevealed && (
                      <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border backdrop-blur-md ${
                            isOutlier
                              ? 'bg-rose-600/90 border-rose-300 text-white'
                              : 'bg-emerald-600/85 border-emerald-300 text-white'
                          }`}
                        >
                          {isOutlier ? '🐑 Oveja Negra' : '⭐ Favorito'}
                        </span>

                        {statusLabel && (
                          <span className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-950/85 border border-slate-700 text-slate-200 backdrop-blur-md">
                            {statusLabel}
                          </span>
                        )}
                      </div>
                    )}

                    {isRevealed && (
                      <div className="absolute bottom-3 inset-x-3 flex items-center justify-between">
                        <div
                          className={`px-3 py-1.5 rounded-xl border font-extrabold text-sm backdrop-blur-md ${
                            isOutlier
                              ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                              : 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                          }`}
                        >
                          {formatScoreOutOfTen(card.score)} / 10{' '}
                          <span className="text-[11px] font-normal opacity-80">
                            ({card.score}/100)
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-white text-sm sm:text-base line-clamp-2 leading-snug">
                        {mainTitle}
                      </h3>
                      {altTitle && (
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {altTitle}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                          {card.seasonYear || '—'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                          {formatLabel}
                        </span>
                        {studio && (
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 truncate max-w-[140px]">
                            {studio}
                          </span>
                        )}
                      </div>

                      {card.genres.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {card.genres.slice(0, 3).map((genre) => (
                            <span
                              key={genre}
                              className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-950 border border-slate-800 text-slate-400"
                            >
                              {genre}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Banner de resultado y siguiente paso */}
          {selectedId !== null && lastOutcome && (
            <div
              className={`max-w-2xl mx-auto rounded-2xl p-5 border text-center space-y-4 ${
                lastOutcome.isCorrect
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              {lastOutcome.isCorrect ? (
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-emerald-300">
                    ✓ ¡Oveja negra cazada! +{lastOutcome.pointsEarned} pts
                  </p>
                  <p className="text-xs text-slate-300">
                    Llevas una racha de{' '}
                    <strong className="text-white">{currentStreak}</strong>{' '}
                    {currentStreak === 1 ? 'acierto' : 'aciertos'} investigando
                    a @{effectiveUsername}.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-rose-300">
                    ✕ ¡Ese era de sus favoritos!
                  </p>
                  <p className="text-xs text-slate-300">
                    {lastOutcome.previousStreak > 0
                      ? `Tu racha terminó en ${lastOutcome.previousStreak} ${
                          lastOutcome.previousStreak === 1
                            ? 'acierto'
                            : 'aciertos'
                        }.`
                      : 'No pasa nada, sigue investigando la lista.'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3">
                {isCrossedVersus && !lastOutcome.isCorrect ? (
                  <button
                    type="button"
                    onClick={handlePassTurn}
                    className="px-6 py-2.5 rounded-xl font-bold text-sm bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                  >
                    Pasar turno a @{nextPlayer?.name} →
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleNextRound}
                      className="px-6 py-2.5 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer"
                    >
                      Siguiente ronda →
                    </button>
                    {versus?.enabled && (
                      <button
                        type="button"
                        onClick={handlePassTurn}
                        className="px-5 py-2.5 rounded-xl font-semibold text-sm bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                      >
                        Pasar turno a @{nextPlayer?.name}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default ListDetective