import { useEffect, useState } from 'react'
import VersusBar from './components/VersusBar'
import AniCard from './games/AniCard'
import AnimeChain from './games/AnimeChain'
import AniWordle from './games/AniWordle'
import Hangman from './games/Hangman'
import HigherOrLower from './games/HigherOrLower'
import SeiyuuConnection from './games/SeiyuuConnection'
import Synopsis from './games/Synopsis'
import TimeAttack from './games/TimeAttack'
import ZoomOut from './games/ZoomOut'
import {
  fetchMultiplayerSummary,
  fetchUserProfile,
} from './services/anilistApi'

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
  const [activeGame, setActiveGame] = useState(null)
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
    if (!player1 || !player2) return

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
  }, [player1, player2, includePlanning])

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

  const playersKey = `${player1 ? player1.name : 'none'}-${player2 ? player2.name : 'none'}`

  const versusConfig = {
    enabled: isVersusEnabled,
    currentTurn,
    player1,
    player2,
    scores: versusScores,
    onAwardPoints: handleAwardVersusPoints,
    onNextTurn: handleNextTurn,
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 sm:px-5 mb-4 flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveGame(null)}
              className="text-sm font-semibold text-slate-200 hover:text-white flex items-center gap-2 cursor-pointer"
            >
              <span className="text-indigo-400">◆</span> Anime Minigames
            </button>

            {activeGame && (
              <button
                onClick={() => setActiveGame(null)}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
              >
                ← Menú
              </button>
            )}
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

        {activeGame !== null && isVersusEnabled && (
          <VersusBar
            player1={player1}
            player2={player2}
            currentTurn={currentTurn}
            scores={versusScores}
            onToggleTurn={handleNextTurn}
            onResetScores={handleResetVersus}
          />
        )}

        {activeGame === null && (
          <div>
            <header className="text-center mb-10 mt-4">
              <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wider uppercase rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 mb-3">
                Centro de Minijuegos
              </span>
              <h1 className="text-3xl md:text-5xl font-extrabold text-white mb-3">
                Elige tu desafío anime
              </h1>
              <p className="text-slate-400 text-sm max-w-xl mx-auto">
                Pon a prueba tus conocimientos con datos en tiempo real de
                AniList. Conecta a J1 y J2 arriba para competir por turnos con
                vuestras listas.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-2xl p-5 flex flex-col justify-between transition shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">⚖️</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      1P / 2P
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Higher or Lower
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🃏</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                      10 Pistas
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    AniCard
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🪢</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      5 Vidas
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Ahorcado Anime
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🎙️</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      4 Opciones
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Seiyuu Connection
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🔍</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
                      6 Intentos
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Zoom Out
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">⚡</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      60s Blitz
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Time Attack
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">📖</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      5 Intentos
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Sinopsis
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🔗</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
                      5 Enlaces
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    Anime Chain
                  </h2>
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
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-3xl">🟩</span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      ¡Nuevo! · 8 Intentos
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">
                    AniWordle
                  </h2>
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
            </div>
          </div>
        )}

        {activeGame === 'higher-or-lower' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Higher or Lower: Popularidad Anime
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'anicard' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-lime-300 via-purple-300 to-indigo-300 mb-2">
                ANICARD
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'hangman' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Ahorcado Anime
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'seiyuu' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Seiyuu Connection
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'zoom-out' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Zoom Out
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'time-attack' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Time Attack · 60s
              </h1>
              <p className="text-slate-400 text-sm">
                Adivina el anime de cada personaje antes de que se acabe el tiempo
              </p>
            </header>
            <TimeAttack
              key={playersKey}
              player1={player1}
              player2={player2}
              combineMode={combineMode}
              includePlanning={includePlanning}
              versus={versusConfig}
            />
          </div>
        )}

        {activeGame === 'synopsis' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Sinopsis
              </h1>
              <p className="text-slate-400 text-sm">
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
            />
          </div>
        )}

        {activeGame === 'anime-chain' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                Anime Chain
              </h1>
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
            />
          </div>
        )}

        {activeGame === 'aniwordle' && (
          <div>
            <header className="text-center mb-8">
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
                AniWordle
              </h1>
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
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default App