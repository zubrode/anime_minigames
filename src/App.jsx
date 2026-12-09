import { useEffect, useState } from 'react'
import AuthGate from './components/AuthGate'
import GamePreview from './components/GamePreview'
import Leaderboard from './components/Leaderboard'
import VersusBar from './components/VersusBar'
import AniCard from './games/AniCard'
import AniConnections from './games/AniConnections'
import AniFramed from './games/AniFramed'
import AnimeChain from './games/AnimeChain'
import AnimeTimeline from './games/AnimeTimeline'
import AniPuzzle from './games/AniPuzzle'
import AniWho from './games/AniWho'
import AniWordle from './games/AniWordle'
import Hangman from './games/Hangman'
import HigherOrLower from './games/HigherOrLower'
import ListDetective from './games/ListDetective'
import SeiyuuConnection from './games/SeiyuuConnection'
import SlotMachine from './games/SlotMachine'
import Synopsis from './games/Synopsis'
import TagGuess from './games/TagGuess'
import TheImpostor from './games/TheImpostor'
import ThemeGuess from './games/ThemeGuess'
import TimeAttack from './games/TimeAttack'
import WhoSaidIt from './games/WhoSaidIt'
import ZoomOut from './games/ZoomOut'
import {
  clearAniListCache,
  fetchMultiplayerSummary,
  fetchUserProfile,
} from './services/anilistApi'
import {
  fetchMyProfile,
  isSupabaseConfigured,
  logoutAccount,
  saveGameScore,
  supabase,
} from './services/supabaseClient'

const PLAYER1_STORAGE_KEY = 'anilist_user'
const PLAYER2_STORAGE_KEY = 'anilist_player2'
const INCLUDE_PLANNING_KEY = 'anilist_include_planning'
const COMBINE_MODE_KEY = 'anilist_combine_mode'
const PLAY_STYLE_KEY = 'anilist_play_style'

function readStoredJson(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved !== null ? JSON.parse(saved) : fallback
  } catch {
    return fallback
  }
}

function PlayerSlot({
  badge,
  badgeColorClass,
  player,
  otherPlayer,
  onConnect,
  onDisconnect,
}) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = input.trim()
    if (!trimmed) return

    if (otherPlayer && trimmed.toLowerCase() === otherPlayer.name.toLowerCase()) {
      setError('Elige un usuario distinto al del otro jugador')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const profile = await fetchUserProfile(trimmed)
      onConnect(profile)
      setInput('')
    } catch (err) {
      setError(err.message || 'No se pudo conectar con ese usuario')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2">
        <span
          className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${badgeColorClass}`}
        >
          {badge}
        </span>

        {player ? (
          <div className="flex items-center gap-2 bg-slate-950/70 border border-slate-700/80 rounded-xl px-2.5 py-1">
            <img
              src={player.avatar.medium}
              alt={player.name}
              className="w-6 h-6 rounded-full object-cover"
            />
            <span className="text-xs font-semibold text-slate-200">
              @{player.name}
            </span>
            <button
              onClick={() => {
                setError(null)
                onDisconnect()
              }}
              title={`Desconectar ${badge}`}
              className="text-slate-400 hover:text-rose-400 text-xs font-bold px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Usuario ${badge}...`}
              disabled={loading}
              className="w-36 sm:w-40 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white transition cursor-pointer"
            >
              {loading ? '...' : 'Conectar'}
            </button>
          </form>
        )}
      </div>

      {error && <p className="text-[11px] text-rose-400 mt-1">{error}</p>}
    </div>
  )
}

function App() {
  const [session, setSession] = useState(null)
  const [accountProfile, setAccountProfile] = useState(null)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)

  const [activeGame, setActiveGame] = useState(null)
  const [cacheVersion, setCacheVersion] = useState(0)
  const [cacheNotice, setCacheNotice] = useState(false)
  const [player1, setPlayer1] = useState(() =>
    readStoredJson(PLAYER1_STORAGE_KEY, null)
  )
  const [player2, setPlayer2] = useState(() =>
    readStoredJson(PLAYER2_STORAGE_KEY, null)
  )
  const [includePlanning, setIncludePlanning] = useState(() =>
    readStoredJson(INCLUDE_PLANNING_KEY, false)
  )
  const [combineMode, setCombineMode] = useState(() =>
    readStoredJson(COMBINE_MODE_KEY, 'common')
  )
  const [playStyle, setPlayStyle] = useState(() =>
    readStoredJson(PLAY_STYLE_KEY, 'versus')
  )
  const [currentTurn, setCurrentTurn] = useState(1)
  const [versusScores, setVersusScores] = useState({ 1: 0, 2: 0 })
  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(null)

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return

    let isCancelled = false

    supabase.auth.getSession().then(async ({ data }) => {
      if (isCancelled) return
      const currentSession = data.session || null
      setSession(currentSession)

      if (currentSession?.user) {
        try {
          const profile = await fetchMyProfile(currentSession.user.id)
          if (!isCancelled) setAccountProfile(profile)
        } catch {
          // Si falla la carga de perfil, permitimos seguir
        }
      }
      if (!isCancelled) setAuthLoading(false)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (isCancelled) return
        setSession(nextSession)

        if (nextSession?.user) {
          try {
            const profile = await fetchMyProfile(nextSession.user.id)
            if (!isCancelled) setAccountProfile(profile)
          } catch {
            if (!isCancelled) setAccountProfile(null)
          }
        } else {
          setAccountProfile(null)
          setActiveGame(null)
        }
      }
    )

    return () => {
      isCancelled = true
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session || !player1 || !player2) return

    let isCancelled = false

    fetchMultiplayerSummary(player1.name, player2.name, includePlanning)
      .then((data) => {
        if (isCancelled) return
        setSummary(data)
        setSummaryError(null)
      })
      .catch((err) => {
        if (isCancelled) return
        setSummaryError(
          err.message || 'No se pudieron cruzar las listas de ambos jugadores'
        )
      })

    return () => {
      isCancelled = true
    }
  }, [session, player1, player2, includePlanning, cacheVersion])

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md bg-slate-900 border border-amber-500/40 rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-xl font-bold text-amber-300">
            Falta configurar .env.local
          </h1>
          <p className="text-sm text-slate-300">
            Crea el archivo <code>.env.local</code> en la raíz con{' '}
            <code>VITE_SUPABASE_URL</code> y{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> y reinicia{' '}
            <code>npm run dev</code>.
          </p>
        </div>
      </div>
    )
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6">
        Comprobando sesión...
      </div>
    )
  }

  if (!session) {
    return <AuthGate />
  }

  async function handleSaveScore({
    rowId = null,
    gameId,
    modeLabel,
    score,
    details = {},
  }) {
    if (!session?.user?.id || !score || score <= 0) return rowId
    try {
      return await saveGameScore({
        rowId,
        userId: session.user.id,
        gameId,
        modeLabel,
        score,
        details,
      })
    } catch {
      return rowId
    }
  }

  function handleClearCache() {
    clearAniListCache()
    setCacheVersion((prev) => prev + 1)
    setCacheNotice(true)
    if (player1 && player2) {
      setSummary(null)
      setSummaryError(null)
    }
    setTimeout(() => setCacheNotice(false), 2500)
  }

  function handleConnectPlayer1(profile) {
    setPlayer1(profile)
    setVersusScores({ 1: 0, 2: 0 })
    setCurrentTurn(1)
    localStorage.setItem(PLAYER1_STORAGE_KEY, JSON.stringify(profile))
    if (player2) {
      setSummary(null)
      setSummaryError(null)
    }
  }

  function handleDisconnectPlayer1() {
    setPlayer1(null)
    setSummary(null)
    setSummaryError(null)
    setVersusScores({ 1: 0, 2: 0 })
    setCurrentTurn(1)
    localStorage.removeItem(PLAYER1_STORAGE_KEY)
  }

  function handleConnectPlayer2(profile) {
    setPlayer2(profile)
    setVersusScores({ 1: 0, 2: 0 })
    setCurrentTurn(1)
    localStorage.setItem(PLAYER2_STORAGE_KEY, JSON.stringify(profile))
    if (player1) {
      setSummary(null)
      setSummaryError(null)
    }
  }

  function handleDisconnectPlayer2() {
    setPlayer2(null)
    setSummary(null)
    setSummaryError(null)
    setVersusScores({ 1: 0, 2: 0 })
    setCurrentTurn(1)
    localStorage.removeItem(PLAYER2_STORAGE_KEY)
  }

  function handleTogglePlanning() {
    const nextValue = !includePlanning
    setIncludePlanning(nextValue)
    localStorage.setItem(INCLUDE_PLANNING_KEY, JSON.stringify(nextValue))
    if (player1 && player2) {
      setSummary(null)
      setSummaryError(null)
    }
  }

  function handleSelectCombineMode(nextMode) {
    setCombineMode(nextMode)
    localStorage.setItem(COMBINE_MODE_KEY, JSON.stringify(nextMode))
  }

  function handleSelectPlayStyle(nextStyle) {
    setPlayStyle(nextStyle)
    localStorage.setItem(PLAY_STYLE_KEY, JSON.stringify(nextStyle))
  }

  function handleAwardVersusPoints(playerNum, points) {
    setVersusScores((prev) => ({
      ...prev,
      [playerNum]: prev[playerNum] + points,
    }))
  }

  function handleNextTurn() {
    setCurrentTurn((prev) => (prev === 1 ? 2 : 1))
  }

  function handleResetVersus() {
    setVersusScores({ 1: 0, 2: 0 })
    setCurrentTurn(1)
  }

  const isMultiplayerReady = Boolean(player1 && player2)
  const isVersusEnabled = isMultiplayerReady && playStyle === 'versus'
  const activeCombinedCount = summary
    ? combineMode === 'common'
      ? summary.commonCount
      : summary.unionCount
    : null

  const playersKey = `${player1 ? player1.name : 'none'}-${player2 ? player2.name : 'none'}-${cacheVersion}`

  const versusConfig = {
    enabled: isVersusEnabled,
    currentTurn,
    player1,
    player2,
    scores: versusScores,
    onAwardPoints: handleAwardVersusPoints,
    onNextTurn: handleNextTurn,
  }

  const displayAccountName =
    accountProfile?.username ||
    session.user?.user_metadata?.username ||
    'Jugador'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        <header className="text-center mb-5 relative">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <button
              onClick={() =>
                setActiveGame(activeGame === 'leaderboard' ? null : 'leaderboard')
              }
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                activeGame === 'leaderboard'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-amber-500/30'
              }`}
            >
              {activeGame === 'leaderboard'
                ? '← Volver a Minijuegos'
                : '🏆 Ranking Histórico'}
            </button>

            <div className="inline-flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs">
              <span className="text-emerald-400">●</span>
              <span className="text-slate-300">
                Cuenta:{' '}
                <strong className="text-white">{displayAccountName}</strong>
              </span>
              <button
                onClick={logoutAccount}
                className="ml-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 transition cursor-pointer"
              >
                Cerrar sesión
              </button>
            </div>
          </div>

          <button
            onClick={() => setActiveGame(null)}
            className="cursor-pointer group"
          >
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight leading-tight pb-2 text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-300 to-fuchsia-400 group-hover:opacity-90 transition">
              Anime Minigames
            </h1>
          </button>
        </header>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 sm:px-5 mb-4 flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {activeGame && activeGame !== 'leaderboard' ? (
              <button
                onClick={() => setActiveGame(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                ← Volver al menú
              </button>
            ) : (
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                👤 Jugadores AniList
              </span>
            )}

            <button
              onClick={handleClearCache}
              title="Limpia la caché de AniList si has añadido animes recientes a tu lista"
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-950/70 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition cursor-pointer"
            >
              {cacheNotice ? '✓ Actualizada' : '🔄 Refrescar datos'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <PlayerSlot
              badge="J1"
              badgeColorClass="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
              player={player1}
              otherPlayer={player2}
              onConnect={handleConnectPlayer1}
              onDisconnect={handleDisconnectPlayer1}
            />

            <PlayerSlot
              badge="J2"
              badgeColorClass="bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30"
              player={player2}
              otherPlayer={player1}
              onConnect={handleConnectPlayer2}
              onDisconnect={handleDisconnectPlayer2}
            />
          </div>
        </div>

        {(player1 || player2) && (
          <div className="bg-slate-900/50 border border-slate-800/90 rounded-2xl px-4 py-3 mb-6 space-y-2.5">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePlanning}
                  onChange={handleTogglePlanning}
                  className="w-4 h-4 accent-indigo-500 rounded cursor-pointer"
                />
                <span>
                  Incluir animes en{' '}
                  <strong className="text-slate-100">Plan to Watch</strong>{' '}
                  (Pendientes)
                </span>
              </label>

              {isMultiplayerReady && (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider">
                      Modo 2P:
                    </span>
                    <button
                      onClick={() => handleSelectPlayStyle('versus')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        playStyle === 'versus'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      ⚔️ Turnos
                    </button>
                    <button
                      onClick={() => handleSelectPlayStyle('coop')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        playStyle === 'coop'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      🤝 Cooperativo
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider">
                      Cruce:
                    </span>
                    <button
                      onClick={() => handleSelectCombineMode('common')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        combineMode === 'common'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      🤝 En común
                      {summary ? ` (${summary.commonCount})` : ''}
                    </button>
                    <button
                      onClick={() => handleSelectCombineMode('any')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        combineMode === 'any'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      🌐 Cualquiera
                      {summary ? ` (${summary.unionCount})` : ''}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {isMultiplayerReady && (
              <div className="text-center text-xs pt-2 border-t border-slate-800/80">
                {summaryError ? (
                  <p className="text-rose-400">{summaryError}</p>
                ) : summary ? (
                  <div className="space-y-1">
                    <p className="text-slate-400">
                      <strong className="text-indigo-300">
                        @{player1.name}
                      </strong>{' '}
                      ({summary.user1Count} animes) +{' '}
                      <strong className="text-fuchsia-300">
                        @{player2.name}
                      </strong>{' '}
                      ({summary.user2Count} animes) →{' '}
                      <strong className="text-emerald-300">
                        {summary.commonCount} en común
                      </strong>{' '}
                      ·{' '}
                      <strong className="text-sky-300">
                        {summary.unionCount} entre los dos
                      </strong>
                    </p>
                    {activeCombinedCount < 2 && (
                      <p className="text-amber-300">
                        ⚠️ Con esta configuración hay menos de 2 animes
                        disponibles. Prueba a activar &ldquo;Plan to Watch&rdquo;
                        o cambiar a &ldquo;Cualquiera&rdquo;.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-400">
                    Calculando cruce de listas entre @{player1.name} y @
                    {player2.name}...
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {activeGame !== null &&
          activeGame !== 'leaderboard' &&
          isVersusEnabled && (
            <VersusBar
              player1={player1}
              player2={player2}
              currentTurn={currentTurn}
              scores={versusScores}
              onToggleTurn={handleNextTurn}
              onResetScores={handleResetVersus}
            />
          )}

        {activeGame === 'leaderboard' && (
          <Leaderboard currentUserId={session.user.id} />
        )}

        {activeGame === null && (
          <div>
            <div className="text-center mb-8 mt-4">
              <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wider uppercase rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 mb-3">
                Centro de Minijuegos
              </span>
              <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-2">
                Elige tu desafío anime
              </h2>
              <p className="text-slate-400 text-sm max-w-xl mx-auto">
                Pon a prueba tus conocimientos con datos de AniList,
                AnimeThemes, Animechan y TMDB. Tus puntuaciones individuales se
                guardan en el{' '}
                <strong className="text-amber-300">Ranking Histórico</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="higher-or-lower" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>⚖️</span> Higher or Lower
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                      1P / 2P
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Compara personajes o animes y adivina cuál tiene más
                    favoritos o popularidad en AniList.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('higher-or-lower')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-purple-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="anicard" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🃏</span> AniCard
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 shrink-0">
                      10 Pistas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina el anime oculto en 10 intentos con iniciales,
                    estudio, puntuación, etiquetas y portada.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('anicard')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-rose-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="hangman" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🪢</span> Ahorcado Anime
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 shrink-0">
                      5 Vidas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Descubre letra a letra el nombre del personaje o anime
                    oculto antes de quedarte sin 5 vidas.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('hangman')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-sky-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="seiyuu" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🎙️</span> Seiyuu Connection
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                      4 Opciones
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina cuál de los 4 personajes comparte el mismo actor de
                    voz japonés.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('seiyuu')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-teal-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="zoom-out" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🔍</span> Zoom Out
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30 shrink-0">
                      6 Intentos
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Reconoce al personaje a partir de una imagen ampliada y
                    borrosa que se aclara con cada fallo.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('zoom-out')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-teal-600 hover:bg-teal-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-amber-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="time-attack" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>⚡</span> Time Attack
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                      60s Blitz
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Contrarreloj de 60s con ratón, 1-4 o flechas para
                    multiplicar tu combo hasta ×3.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('time-attack')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-cyan-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="synopsis" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>📖</span> Sinopsis
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                      5 Intentos
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina el anime con su descripción tapada al 80% y pista de
                    palabra a elegir.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('synopsis')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-violet-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="anime-chain" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🔗</span> Anime Chain
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 shrink-0">
                      5 Enlaces
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Enlaza 5 animes seguidos cumpliendo la categoría aleatoria
                    sin cometer ni un fallo.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('anime-chain')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-emerald-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="aniwordle" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🟩</span> AniWordle
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      8 Intentos
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Compara estudio, fuente, géneros, año, episodios y nota con
                    colores y flechas hasta acertar.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('aniwordle')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-sky-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="anime-timeline" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>⏳</span> Anime Timeline
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                      10 Cartas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Ordena cronológicamente animes o debuts de personajes con
                    Drag &amp; Drop o teclado y gana vidas extra al 3 y al 7.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('anime-timeline')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-rose-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="the-impostor" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🕵️</span> El Impostor
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 shrink-0">
                      4 Cartas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Descubre cuál de los 4 animes o personajes no comparte el
                    vínculo secreto del grupo.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('the-impostor')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-amber-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="tag-guess" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🏷️</span> Tag Guess
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                      8 Tags
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina el anime partiendo de su género y desbloquea hasta 8
                    tags progresivos sin spoilers.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('tag-guess')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-fuchsia-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="theme-guess" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🎵</span> OP / ED Quiz
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 shrink-0">
                      20 Rondas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Escucha y adivina openings, endings e inserts en clips
                    borrosos de 20 segundos.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('theme-guess')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-fuchsia-600 hover:bg-fuchsia-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-violet-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="who-said-it" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>💬</span> Who Said It?
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 shrink-0">
                      4 Op / Buscador
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina qué personaje pronunció cada cita icónica en modo 4
                    opciones o buscador.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('who-said-it')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-cyan-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="aniframed" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🎬</span> AniFramed
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                      5 Frames
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Adivina el anime en 5 fotogramas progresivos estilo Framed
                    con modo Normal o Sin Saltos.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('aniframed')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-lime-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="list-detective" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🧐</span> List Detective
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-lime-500/15 text-lime-300 border border-lime-500/30 shrink-0">
                      Listas AniList
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Encuentra la oveja negra (nota ≤ 7) entre 4 animes de la
                    lista puntuada de un usuario.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('list-detective')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-lime-500 hover:bg-lime-400 text-slate-950 transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-yellow-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="slot-machine" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🎰</span> Slot Machine
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-yellow-500/15 text-yellow-300 border border-yellow-500/30 shrink-0">
                      60s · 3 Rodillos
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Gira los rodillos (Género + Tag + Década) y nombra todos
                    los animes válidos antes de que acabe el tiempo.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('slot-machine')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-yellow-400 hover:bg-yellow-300 text-slate-950 transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-blue-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="ani-puzzle" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🧩</span> AniPuzzle
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 shrink-0">
                      3×3 · 4×4 · 5×5
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Reconstruye portadas anime deslizando fichas y alcanza el
                    par óptimo de movimientos.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('ani-puzzle')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-pink-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="ani-who" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🎭</span> AniWho?
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30 shrink-0">
                      16 Cartas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Clásico &ldquo;¿Quién es quién?&rdquo; de deducción sobre
                    tableros de 16 personajes o animes en Solo o 2P.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('ani-who')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-pink-600 hover:bg-pink-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 hover:border-orange-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <GamePreview gameId="ani-connections" />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🗂️</span> AniConnections
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30 shrink-0">
                      4×4 Grupos
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mb-5">
                    Encuentra las 4 conexiones ocultas entre 16 personajes de
                    animes distintos antes de perder 5 vidas.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('ani-connections')}
                  className="w-full py-2.5 rounded-xl font-semibold text-sm bg-orange-600 hover:bg-orange-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>
            </div>
          </div>
        )}

        {activeGame === 'higher-or-lower' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                ⚖️ Higher or Lower: Popularidad Anime
              </h2>
              <p className="text-slate-400 text-sm">
                ¿Qué personaje o anime es más popular en AniList?
              </p>
            </header>
            <HigherOrLower
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'anicard' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-lime-300 via-purple-300 to-indigo-300 mb-1">
                🃏 ANICARD
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime con 10 pistas progresivas
              </p>
            </header>
            <AniCard
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'hangman' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🪢 Ahorcado Anime
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el personaje o anime letra a letra con 5 vidas
              </p>
            </header>
            <Hangman
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'seiyuu' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🎙️ Seiyuu Connection
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina qué personaje comparte actor de voz japonés
              </p>
            </header>
            <SeiyuuConnection
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'zoom-out' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🔍 Zoom Out
              </h2>
              <p className="text-slate-400 text-sm">
                Reconoce al personaje mientras se aleja y aclara la imagen
              </p>
            </header>
            <ZoomOut
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'time-attack' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                ⚡ Time Attack · 60s
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime de cada personaje antes de que se acabe el
                tiempo
              </p>
            </header>
            <TimeAttack
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'synopsis' && (
          <div>
            <header className="text-2xl md:text-3xl text-center mb-8 font-bold text-white">
              <h2>📖 Sinopsis</h2>
              <p className="text-slate-400 text-sm font-normal mt-1">
                Descubre el anime oculto tras su descripción censurada
              </p>
            </header>
            <Synopsis
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'anime-chain' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🔗 Anime Chain
              </h2>
              <p className="text-slate-400 text-sm">
                Enlaza 5 animes consecutivos según la categoría de cada eslabón
              </p>
            </header>
            <AnimeChain
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'aniwordle' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🟩 AniWordle
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime secreto comparando sus atributos
              </p>
            </header>
            <AniWordle
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'anime-timeline' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                ⏳ Anime Timeline
              </h2>
              <p className="text-slate-400 text-sm">
                Ordena cronológicamente 10 animes o debuts de personajes
              </p>
            </header>
            <AnimeTimeline
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'the-impostor' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🕵️ El Impostor
              </h2>
              <p className="text-slate-400 text-sm">
                Encuentra al anime o personaje infiltrado que no comparte el
                vínculo del grupo
              </p>
            </header>
            <TheImpostor
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'tag-guess' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🏷️ Tag Guess
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime con su género inicial y hasta 8 tags de AniList
              </p>
            </header>
            <TagGuess
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'theme-guess' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🎵 OP / ED Quiz
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime con 20 segundos aleatorios de su opening,
                ending o insert
              </p>
            </header>
            <ThemeGuess
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'who-said-it' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                💬 Who Said It?
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina qué personaje pronunció esta cita en modo 4 opciones o
                buscador
              </p>
            </header>
            <WhoSaidIt
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'aniframed' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🎬 AniFramed
              </h2>
              <p className="text-slate-400 text-sm">
                Adivina el anime en 5 fotogramas progresivos sin zoom ni
                desenfoque
              </p>
            </header>
            <AniFramed
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'list-detective' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🧐 List Detective
              </h2>
              <p className="text-slate-400 text-sm">
                Encuentra la oveja negra entre 4 animes puntuados en la lista de
                un usuario
              </p>
            </header>
            <ListDetective
              key={playersKey}
              player1={player1}
              player2={player2}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'slot-machine' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🎰 Slot Machine
              </h2>
              <p className="text-slate-400 text-sm">
                Gira 3 rodillos (Género + Tag + Década) y nombra todos los
                animes posibles en 60 segundos
              </p>
            </header>
            <SlotMachine
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'ani-puzzle' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🧩 AniPuzzle
              </h2>
              <p className="text-slate-400 text-sm">
                Desliza las fichas para reconstruir la portada en el menor
                número de movimientos
              </p>
            </header>
            <AniPuzzle
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'ani-who' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🎭 AniWho?
              </h2>
              <p className="text-slate-400 text-sm">
                Filtra 16 personajes o animes por sus atributos hasta aislar al
                objetivo secreto
              </p>
            </header>
            <AniWho
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}

        {activeGame === 'ani-connections' && (
          <div>
            <header className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-1">
                🗂️ AniConnections
              </h2>
              <p className="text-slate-400 text-sm">
                Agrupa los 16 personajes en 4 categorías ocultas antes de
                quedarte sin vidas
              </p>
            </header>
            <AniConnections
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
              onSaveScore={handleSaveScore}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default App