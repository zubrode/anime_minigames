import { useEffect, useState } from 'react'
import {
  fetchLeaderboardData,
  GAMES_CATALOG,
} from '../services/supabaseClient'

function formatDateTime(isoString) {
  try {
    return new Date(isoString).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function getGameMeta(gameId) {
  return (
    GAMES_CATALOG.find((g) => g.id === gameId) || {
      id: gameId,
      name: gameId,
      emoji: '🎮',
    }
  )
}

function extractHitCount(details, gameId = null) {
  if (!details) return null
  if (gameId === 'theme-guess') {
    if (typeof details.correct === 'number') return details.correct
    if (typeof details.streak === 'number') return details.streak
    return null
  }
  if (typeof details.streak === 'number') return details.streak
  if (typeof details.correct === 'number') return details.correct
  return null
}

function formatHitLabel(hits, gameId) {
  if (gameId === 'theme-guess') {
    return `${hits}/20 aciertos`
  }
  return `${hits} ${hits === 1 ? 'acierto' : 'aciertos'}`
}

function buildGlobalStandings(profiles, scores) {
  const bestByGameAndUser = {}
  const statsByUser = {}

  for (const profile of profiles) {
    statsByUser[profile.id] = {
      userId: profile.id,
      username: profile.username,
      totalScore: 0,
      bestSum: 0,
      gamesPlayed: 0,
      firstPlaces: 0,
    }
  }

  for (const entry of scores) {
    if (!statsByUser[entry.user_id]) continue

    statsByUser[entry.user_id].totalScore += entry.score
    statsByUser[entry.user_id].gamesPlayed += 1

    if (!bestByGameAndUser[entry.game_id]) {
      bestByGameAndUser[entry.game_id] = {}
    }
    const prevBest = bestByGameAndUser[entry.game_id][entry.user_id] || 0
    if (entry.score > prevBest) {
      bestByGameAndUser[entry.game_id][entry.user_id] = entry.score
    }
  }

  for (const game of GAMES_CATALOG) {
    const gameBests = bestByGameAndUser[game.id] || {}
    let topScore = 0
    for (const userId of Object.keys(gameBests)) {
      const val = gameBests[userId]
      statsByUser[userId].bestSum += val
      if (val > topScore) topScore = val
    }

    if (topScore > 0) {
      for (const userId of Object.keys(gameBests)) {
        if (gameBests[userId] === topScore) {
          statsByUser[userId].firstPlaces += 1
        }
      }
    }
  }

  return Object.values(statsByUser).sort(
    (a, b) =>
      b.bestSum - a.bestSum ||
      b.firstPlaces - a.firstPlaces ||
      b.totalScore - a.totalScore
  )
}

function buildGameStandings(profiles, scores, gameId) {
  const userBestMap = {}

  for (const profile of profiles) {
    userBestMap[profile.id] = {
      userId: profile.id,
      username: profile.username,
      bestScore: 0,
      bestHits: null,
      bestMode: '—',
      bestDate: null,
      totalScore: 0,
      plays: 0,
    }
  }

  for (const entry of scores) {
    if (entry.game_id !== gameId || !userBestMap[entry.user_id]) continue

    const player = userBestMap[entry.user_id]
    player.totalScore += entry.score
    player.plays += 1

    if (entry.score > player.bestScore) {
      player.bestScore = entry.score
      player.bestHits = extractHitCount(entry.details, gameId)
      player.bestMode = entry.mode_label
      player.bestDate = entry.created_at
    }
  }

  return Object.values(userBestMap)
    .filter((p) => p.plays > 0)
    .sort((a, b) => b.bestScore - a.bestScore || b.totalScore - a.totalScore)
}

function Leaderboard({ currentUserId }) {
  const [selectedTab, setSelectedTab] = useState('global')
  const [profiles, setProfiles] = useState([])
  const [scores, setScores] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let isCancelled = false

    fetchLeaderboardData()
      .then((data) => {
        if (isCancelled) return
        setProfiles(data.profiles)
        setScores(data.scores)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el ranking')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [])

  function handleRefresh() {
    setLoading(true)
    setError(null)

    fetchLeaderboardData()
      .then((data) => {
        setProfiles(data.profiles)
        setScores(data.scores)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el ranking')
        setLoading(false)
      })
  }

  const profileNameMap = {}
  for (const p of profiles) {
    profileNameMap[p.id] = p.username
  }

  const globalStandings = buildGlobalStandings(profiles, scores)
  const gameStandings =
    selectedTab !== 'global'
      ? buildGameStandings(profiles, scores, selectedTab)
      : []

  const recentPlays = (
    selectedTab === 'global'
      ? scores
      : scores.filter((s) => s.game_id === selectedTab)
  ).slice(0, 15)

  const selectedMeta =
    selectedTab === 'global' ? null : getGameMeta(selectedTab)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white">
            🏆 Ranking Histórico
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm">
            La Copa Global suma tu mejor récord de cada uno de los{' '}
            {GAMES_CATALOG.length} minijuegos
          </p>
        </div>

        <button
          onClick={handleRefresh}
          disabled={loading}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition cursor-pointer"
        >
          {loading ? 'Actualizando...' : '🔄 Actualizar ranking'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedTab('global')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            selectedTab === 'global'
              ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
              : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
          }`}
        >
          🏆 Copa Global
        </button>

        {GAMES_CATALOG.map((game) => (
          <button
            key={game.id}
            onClick={() => setSelectedTab(game.id)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              selectedTab === game.id
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {game.emoji} {game.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Cargando ranking desde Supabase...
        </div>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-6 text-center text-rose-300">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              {selectedTab === 'global' ? (
                <>👑 Copa Global (Suma de mejores récords)</>
              ) : (
                <>
                  {selectedMeta.emoji} Mejores marcas · {selectedMeta.name}
                </>
              )}
            </h3>

            {selectedTab === 'global' ? (
              globalStandings.length > 0 ? (
                <div className="space-y-2.5">
                  {globalStandings.map((player, index) => {
                    const isMe = player.userId === currentUserId
                    const medal =
                      index === 0
                        ? '🥇'
                        : index === 1
                          ? '🥈'
                          : index === 2
                            ? '🥉'
                            : `#${index + 1}`

                    return (
                      <div
                        key={player.userId}
                        className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                          isMe
                            ? 'bg-indigo-500/15 border-indigo-400/60'
                            : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-lg font-extrabold w-8 text-center shrink-0">
                            {medal}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {player.username}{' '}
                              {isMe && (
                                <span className="text-[10px] text-indigo-300 ml-1">
                                  (Tú)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              🥇×{player.firstPlaces} récords ·{' '}
                              {player.gamesPlayed} partidas · Acumulado:{' '}
                              {player.totalScore.toLocaleString('es-ES')} pts
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-xl font-extrabold text-amber-300">
                            {player.bestSum.toLocaleString('es-ES')}
                          </p>
                          <p className="text-[10px] text-slate-500 uppercase">
                            pts copa
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-400 py-6 text-center">
                  Todavía no hay jugadores registrados.
                </p>
              )
            ) : gameStandings.length > 0 ? (
              <div className="space-y-2.5">
                {gameStandings.map((player, index) => {
                  const isMe = player.userId === currentUserId
                  const medal =
                    index === 0
                      ? '🥇'
                      : index === 1
                        ? '🥈'
                        : index === 2
                          ? '🥉'
                          : `#${index + 1}`

                  return (
                    <div
                      key={player.userId}
                      className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                        isMe
                          ? 'bg-indigo-500/15 border-indigo-400/60'
                          : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-lg font-extrabold w-8 text-center shrink-0">
                          {medal}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {player.username}{' '}
                            {isMe && (
                              <span className="text-[10px] text-indigo-300 ml-1">
                                (Tú)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {player.bestHits !== null && (
                              <strong className="text-emerald-300">
                                {formatHitLabel(player.bestHits, selectedTab)} ·{' '}
                              </strong>
                            )}
                            {player.bestMode} · {player.plays}{' '}
                            {player.plays === 1 ? 'partida' : 'partidas'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xl font-extrabold text-emerald-300">
                          {player.bestScore.toLocaleString('es-ES')}
                        </p>
                        <p className="text-[10px] text-slate-500 uppercase">
                          récord pts
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-400 py-6 text-center">
                Aún no hay puntuaciones guardadas en {selectedMeta.name}. ¡Sé el
                primero en marcar un récord!
              </p>
            )}
          </div>

          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="text-base font-bold text-white mb-4">
              📜 Últimas partidas registradas
            </h3>

            {recentPlays.length > 0 ? (
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {recentPlays.map((entry) => {
                  const meta = getGameMeta(entry.game_id)
                  const username = profileNameMap[entry.user_id] || 'Jugador'
                  const hits = extractHitCount(entry.details, entry.game_id)

                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl p-3 bg-slate-950/60 border border-slate-800/90 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {meta.emoji} {username}{' '}
                          <span className="text-slate-400 font-normal">
                            en {meta.name}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {hits !== null
                            ? `${formatHitLabel(hits, entry.game_id)} · `
                            : ''}
                          {entry.mode_label} · {formatDateTime(entry.created_at)}
                        </p>
                      </div>

                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-extrabold text-emerald-300 shrink-0">
                        {entry.score} pts
                      </span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-400 py-6 text-center">
                Todavía no hay historial de partidas.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default Leaderboard