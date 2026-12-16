import { useEffect, useState, useCallback } from 'react'
import { DIFFICULTY_META, generateConnectionsBoard } from '../data/connectionRules'
import {
  fetchImpostorCharactersGlobal,
  fetchImpostorCharactersMultiplayer,
  fetchImpostorCharactersUser,
} from '../services/anilistApi'
import ReportModal from '../components/ReportModal'

const MAX_LIVES = 5
const POINTS_PER_LIFE = 20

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

let cachedTraits = null
let traitsLoadPromise = null

async function loadCharacterTraits() {
  if (cachedTraits !== null) {
    return cachedTraits
  }

  if (traitsLoadPromise) {
    return traitsLoadPromise
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/character-traits.json`

  traitsLoadPromise = fetch(url, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        return {}
      }
      const data = await response.json()
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        cachedTraits = data
        return cachedTraits
      }
      return {}
    })
    .catch(() => ({}))
    .finally(() => {
      traitsLoadPromise = null
    })

  return traitsLoadPromise
}

function shuffleList(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

function buildSelectionKey(ids) {
  return [...ids].sort((a, b) => a - b).join('-')
}

async function loadEnrichedCharactersPool(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  const singlePlayer = player1 || player2

  let rawChars
  if (source === 'multi' && player1 && player2) {
    rawChars = await fetchImpostorCharactersMultiplayer(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  } else if (source === 'user' && singlePlayer) {
    rawChars = await fetchImpostorCharactersUser(
      singlePlayer.name,
      includePlanning
    )
  } else {
    rawChars = await fetchImpostorCharactersGlobal(globalPages)
  }

  const traitsMap = await loadCharacterTraits()

  return rawChars
    .filter((char) => char?.id && char?.name)
    .map((char) => ({
      ...char,
      traits: traitsMap[String(char.id)] || null,
    }))
}

function AniConnections({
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

  const [pool, setPool] = useState([])
  const [groups, setGroups] = useState([])
  const [remainingTiles, setRemainingTiles] = useState([])
  const [solvedGroupIds, setSolvedGroupIds] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [attemptedKeys, setAttemptedKeys] = useState([])
  const [lives, setLives] = useState(MAX_LIVES)

  const [status, setStatus] = useState('playing')
  const [feedback, setFeedback] = useState(null)
  const [lastRoundPoints, setLastRoundPoints] = useState(0)

  const [sessionScore, setSessionScore] = useState(0)
  const [sessionWins, setSessionWins] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reportEntity, setReportEntity] = useState(null)

  const activeDifficulty =
    DIFFICULTIES.find((d) => d.id === difficulty) || DIFFICULTIES[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1

  function getModeLabel() {
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'})`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name}`
    }
    return `Global (${activeDifficulty.shortLabel})`
  }

  function applyBoard(board) {
    setGroups(board.groups)
    setRemainingTiles(board.tiles)
    setSolvedGroupIds([])
    setSelectedIds([])
    setAttemptedKeys([])
    setLives(MAX_LIVES)
    setStatus('playing')
    setFeedback(null)
    setLastRoundPoints(0)
  }

  const createBoardErrorMessage = useCallback(() => {
    if (source === 'global') {
      return 'No se pudo generar un tablero sin ambigüedades en este intento. Pulsa Reintentar para generar uno nuevo.'
    }
    return 'No se pudieron formar 4 grupos exclusivos con esta lista (faltan suficientes personajes distintos o rasgos compatibles).'
  }, [source])

  useEffect(() => {
    let isCancelled = false

    loadEnrichedCharactersPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((enrichedPool) => {
        if (isCancelled) return
        const board = generateConnectionsBoard(enrichedPool)
        if (!board) {
          setPool(enrichedPool)
          setError(createBoardErrorMessage())
          setLoading(false)
          return
        }
        setPool(enrichedPool)
        applyBoard(board)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(
          err.message ||
            'No se pudieron cargar los personajes para AniConnections.'
        )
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
    createBoardErrorMessage,
  ])

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSessionScore(0)
    setSessionWins(0)
    setScoreRowId(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDiff) {
    if (newDiff === difficulty || loading) return
    setLoading(true)
    setError(null)
    setSessionScore(0)
    setSessionWins(0)
    setScoreRowId(null)
    setDifficulty(newDiff)
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadEnrichedCharactersPool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((enrichedPool) => {
        const board = generateConnectionsBoard(enrichedPool)
        if (!board) {
          setPool(enrichedPool)
          setError(createBoardErrorMessage())
          setLoading(false)
          return
        }
        setPool(enrichedPool)
        applyBoard(board)
        setLoading(false)
      })
      .catch((err) => {
        setError(
          err.message ||
            'No se pudieron cargar los personajes para AniConnections.'
        )
        setLoading(false)
      })
  }

  function handlePlayNextRound() {
    if (status === 'lost') {
      setSessionScore(0)
      setSessionWins(0)
      setScoreRowId(null)
    }

    const board = generateConnectionsBoard(pool)
    if (!board) {
      setError(createBoardErrorMessage())
      return
    }

    applyBoard(board)
    setError(null)
  }

  function handleToggleTile(charId) {
    if (status !== 'playing') return

    setSelectedIds((prev) => {
      if (prev.includes(charId)) {
        return prev.filter((id) => id !== charId)
      }
      if (prev.length >= 4) {
        return prev
      }
      return [...prev, charId]
    })
  }

  function handleShuffleRemaining() {
    if (status !== 'playing' || remainingTiles.length <= 1) return
    setRemainingTiles((prev) => shuffleList(prev))
  }

  function handleDeselectAll() {
    if (status !== 'playing' || selectedIds.length === 0) return
    setSelectedIds([])
  }

  async function handleSubmitSelection() {
    if (status !== 'playing' || selectedIds.length !== 4) return

    const selectionKey = buildSelectionKey(selectedIds)
    if (attemptedKeys.includes(selectionKey)) {
      setFeedback({
        type: 'warning',
        text: 'Ya probaste exactamente esa combinación.',
      })
      return
    }

    const unsolvedGroups = groups.filter(
      (group) => !solvedGroupIds.includes(group.id)
    )

    const matchedGroup = unsolvedGroups.find((group) =>
      group.characterIds.every((id) => selectedIds.includes(id))
    )

    if (matchedGroup) {
      const nextSolvedIds = [...solvedGroupIds, matchedGroup.id]
      setSolvedGroupIds(nextSolvedIds)
      setRemainingTiles((prev) =>
        prev.filter((tile) => !matchedGroup.characterIds.includes(tile.id))
      )
      setSelectedIds([])

      if (nextSolvedIds.length === groups.length) {
        const earned = Math.round(lives * POINTS_PER_LIFE * multiplier)
        const nextTotalScore = sessionScore + earned
        const nextWins = sessionWins + 1

        setLastRoundPoints(earned)
        setSessionScore(nextTotalScore)
        setSessionWins(nextWins)
        setStatus('won')
        setFeedback({
          type: 'success',
          text: `🎉 ¡Tablero completado! +${earned} pts (${lives} ${
            lives === 1 ? 'vida' : 'vidas'
          } restantes).`,
        })

        if (versus?.enabled) {
          versus.onAwardPoints(versus.currentTurn, earned)
        } else {
          const newRowId = await onSaveScore?.({
            rowId: scoreRowId,
            gameId: 'ani-connections',
            modeLabel: getModeLabel(),
            score: nextTotalScore,
            details: {
              correct: nextWins,
              streak: nextWins,
              livesLeft: lives,
              difficulty: source === 'global' ? difficulty : 'list',
              multiplier,
            },
          })
          if (newRowId) setScoreRowId(newRowId)
        }
      } else {
        setFeedback({
          type: 'success',
          text: `✅ ¡Grupo encontrado! "${matchedGroup.title}"`,
        })
      }

      return
    }

    setAttemptedKeys((prev) => [...prev, selectionKey])

    const isOneAway = unsolvedGroups.some((group) => {
      const overlapCount = selectedIds.filter((id) =>
        group.characterIds.includes(id)
      ).length
      return overlapCount === 3
    })

    const nextLives = lives - 1
    setLives(nextLives)

    if (nextLives <= 0) {
      setStatus('lost')
      setSelectedIds([])
      setRemainingTiles([])
      setFeedback({
        type: 'error',
        text: '💀 Te quedaste sin vidas. Se han revelado los 4 grupos y la racha acumulada se reinicia en la próxima partida.',
      })
      return
    }

    setFeedback({
      type: isOneAway ? 'one-away' : 'error',
      text: isOneAway
        ? '🔥 ¡A 1 de acertar! (One away) — 3 de esos 4 comparten grupo.'
        : '❌ Esos 4 personajes no comparten la misma conexión.',
    })
  }

  const solvedGroups = solvedGroupIds
    .map((id) => groups.find((g) => g.id === id))
    .filter(Boolean)

  const revealedMissingGroups =
    status === 'lost'
      ? groups.filter((g) => !solvedGroupIds.includes(g.id))
      : []

  const potentialPoints = Math.round(lives * POINTS_PER_LIFE * multiplier)

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 justify-between items-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Origen:
            </span>
            <button
              type="button"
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
              type="button"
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
                type="button"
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

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-200 font-semibold">
              ● Fácil
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-semibold">
              ● Medio
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 font-semibold">
              ● Difícil
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200 font-semibold">
              ● Experto
            </span>
          </div>
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTIES.map((diff) => (
              <button
                key={diff.id}
                type="button"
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
        )}
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Generando tablero de 4×4 sin ambigüedades para AniConnections...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300 space-y-4">
          <p>{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-sm">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-xs text-slate-400 mr-1">Vidas:</span>
                {Array.from({ length: MAX_LIVES }, (_, idx) => (
                  <span
                    key={idx}
                    className={`text-base transition ${
                      idx < lives ? 'opacity-100 scale-100' : 'opacity-20 grayscale'
                    }`}
                  >
                    ❤️
                  </span>
                ))}
              </div>

              <span className="px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                Valor tablero:{' '}
                <strong className="text-lime-400">{potentialPoints} pts</strong>
                {multiplier > 1 && (
                  <span className="ml-1 text-amber-300 font-bold">
                    (×{multiplier})
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              {!versus?.enabled && (
                <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
                  Racha acumulada:{' '}
                  <strong className="text-amber-300">{sessionScore} pts</strong>{' '}
                  <span className="text-slate-500">
                    ({sessionWins}{' '}
                    {sessionWins === 1 ? 'tablero' : 'tableros'})
                  </span>
                </span>
              )}
              <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
                Grupos:{' '}
                <strong className="text-white">{solvedGroups.length}</strong>/4
              </span>
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-2xl px-4 py-3 border text-center text-sm font-semibold ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : feedback.type === 'one-away'
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                    : feedback.type === 'warning'
                      ? 'bg-slate-800 border-slate-600 text-slate-200'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {solvedGroups.length > 0 && (
            <div className="space-y-2.5">
              {solvedGroups.map((group) => {
                const meta =
                  DIFFICULTY_META[group.difficulty] || DIFFICULTY_META[1]
                return (
                  <div
                    key={group.id}
                    className={`rounded-2xl border p-3.5 shadow-lg ${meta.bannerClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${meta.badgeClass}`}
                        >
                          Nivel {meta.level} · {meta.name}
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold">
                          {group.title}
                        </h3>
                      </div>
                      <span className="text-[11px] font-semibold opacity-80">
                        ✅ Resuelto
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {group.characters.map((char) => (
                        <div
                          key={char.id}
                          className="bg-slate-950/75 border border-white/10 rounded-xl p-2 flex items-center gap-2.5"
                        >
                          <img
                            src={char.image}
                            alt={char.name}
                            className="w-14 h-20 rounded-lg object-cover object-top shrink-0 bg-slate-800"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white line-clamp-2 leading-tight">
                              {char.name}
                            </p>
                            <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                              {char.primaryAnimeTitle}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setReportEntity({
                                  ...char,
                                  type: 'character',
                                  contextDetail: `Grupo: ${group.title}`,
                                })
                              }
                              className="mt-1 text-[10px] font-semibold text-amber-300/80 hover:text-amber-300 underline cursor-pointer"
                            >
                              🚩 Reportar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {revealedMissingGroups.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 text-center">
                Grupos restantes revelados
              </p>
              {revealedMissingGroups.map((group) => {
                const meta =
                  DIFFICULTY_META[group.difficulty] || DIFFICULTY_META[1]
                return (
                  <div
                    key={group.id}
                    className={`rounded-2xl border p-3.5 shadow-lg opacity-90 ${meta.bannerClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${meta.badgeClass}`}
                        >
                          Nivel {meta.level} · {meta.name}
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold">
                          {group.title}
                        </h3>
                      </div>
                      <span className="text-[11px] font-semibold opacity-80">
                        Sin resolver
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {group.characters.map((char) => (
                        <div
                          key={char.id}
                          className="bg-slate-950/75 border border-white/10 rounded-xl p-2 flex items-center gap-2.5"
                        >
                          <img
                            src={char.image}
                            alt={char.name}
                            className="w-14 h-20 rounded-lg object-cover object-top shrink-0 bg-slate-800"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white line-clamp-2 leading-tight">
                              {char.name}
                            </p>
                            <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                              {char.primaryAnimeTitle}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setReportEntity({
                                  ...char,
                                  type: 'character',
                                  contextDetail: `Grupo: ${group.title}`,
                                })
                              }
                              className="mt-1 text-[10px] font-semibold text-amber-300/80 hover:text-amber-300 underline cursor-pointer"
                            >
                              🚩 Reportar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {status === 'playing' && remainingTiles.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {remainingTiles.map((char) => {
                  const isSelected = selectedIds.includes(char.id)
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => handleToggleTile(char.id)}
                      className={`group rounded-2xl overflow-hidden border text-left transition cursor-pointer select-none flex flex-col ${
                        isSelected
                          ? 'bg-indigo-950/70 border-indigo-400 ring-2 ring-indigo-400/60 scale-[0.98] shadow-xl shadow-indigo-500/20'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600 shadow-lg'
                      }`}
                    >
                      <div className="aspect-[3/4] w-full bg-slate-800 overflow-hidden relative">
                        <img
                          src={char.image}
                          alt={char.name}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition duration-300"
                        />
                        {isSelected && (
                          <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center shadow-lg">
                            ✓
                          </div>
                        )}
                      </div>

                      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-center">
                        <p className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-tight">
                          {char.name}
                        </p>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {char.primaryAnimeTitle}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleShuffleRemaining}
                  disabled={remainingTiles.length <= 1}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 disabled:bg-slate-800/40 disabled:text-slate-500 text-slate-200 transition cursor-pointer"
                >
                  🔀 Mezclar
                </button>

                <button
                  type="button"
                  onClick={handleDeselectAll}
                  disabled={selectedIds.length === 0}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 disabled:bg-slate-800/40 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-200 transition cursor-pointer"
                >
                  ✕ Deseleccionar ({selectedIds.length}/4)
                </button>

                <button
                  type="button"
                  onClick={handleSubmitSelection}
                  disabled={selectedIds.length !== 4}
                  className={`px-6 py-2.5 rounded-xl text-sm font-bold transition ${
                    selectedIds.length === 4
                      ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-lg shadow-indigo-600/20'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  ✓ Comprobar
                </button>
              </div>
            </>
          )}

          {(status === 'won' || status === 'lost') && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xl">
              {status === 'won' ? (
                <>
                  <h3 className="text-xl font-extrabold text-emerald-300">
                    🏆 ¡Victoria! +{lastRoundPoints} pts
                  </h3>
                  <p className="text-sm text-slate-300">
                    {versus?.enabled
                      ? `Puntos sumados para ${
                          versus.currentTurn === 1
                            ? versus.player1?.name || 'J1'
                            : versus.player2?.name || 'J2'
                        }.`
                      : `Llevas ${sessionScore} pts acumulados en esta racha (${sessionWins} ${
                          sessionWins === 1 ? 'tablero' : 'tableros'
                        }). ¡Sigue jugando para acumular más!`}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-xl font-extrabold text-rose-300">
                    💥 Fin de la racha
                  </h3>
                  <p className="text-sm text-slate-300">
                    {sessionWins > 0
                      ? `Completaste ${sessionWins} ${
                          sessionWins === 1 ? 'tablero' : 'tableros'
                        } seguidos (${sessionScore} pts totales guardados en tu récord).`
                      : 'No lograste completar este tablero. ¡Inténtalo de nuevo con 16 nuevos personajes!'}
                  </p>
                </>
              )}

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handlePlayNextRound}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
                >
                  {status === 'won'
                    ? 'Siguiente tablero (+acumulado) →'
                    : '↻ Jugar otra ronda'}
                </button>

                {versus?.enabled && (
                  <button
                    type="button"
                    onClick={versus.onNextTurn}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                  >
                    Pasar turno →
                  </button>
                )}
              </div>

              {groups.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-slate-400">
                    ¿Algún dato mal en este tablero?
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const chosenId = Number(e.target.value)
                      if (!chosenId) return
                      for (const g of groups) {
                        const found = g.characters.find((c) => c.id === chosenId)
                        if (found) {
                          setReportEntity({
                            ...found,
                            type: 'character',
                            contextDetail: `Grupo: ${g.title}`,
                          })
                          break
                        }
                      }
                      e.target.value = ''
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-amber-300 font-semibold cursor-pointer"
                  >
                    <option value="">
                      🚩 Elegir personaje para reportar...
                    </option>
                    {groups.flatMap((g) =>
                      g.characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({g.title})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ReportModal
        isOpen={Boolean(reportEntity)}
        onClose={() => setReportEntity(null)}
        gameId="ani-connections"
        entity={reportEntity}
      />
    </div>
  )
}

export default AniConnections