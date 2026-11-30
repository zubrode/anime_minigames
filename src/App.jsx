import { useState } from 'react'
import AniCard from './games/AniCard'
import Hangman from './games/Hangman'
import HigherOrLower from './games/HigherOrLower'
import { fetchUserProfile } from './services/anilistApi'

const USER_STORAGE_KEY = 'anilist_user'

function App() {
  const [activeGame, setActiveGame] = useState(null) // null | 'higher-or-lower' | 'anicard' | 'hangman'
  const [anilistUser, setAnilistUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_STORAGE_KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [usernameInput, setUsernameInput] = useState('')
  const [userLoading, setUserLoading] = useState(false)
  const [userError, setUserError] = useState(null)

  async function handleConnectUser(event) {
    event.preventDefault()
    const trimmedName = usernameInput.trim()
    if (!trimmedName) return

    setUserLoading(true)
    setUserError(null)

    try {
      const profile = await fetchUserProfile(trimmedName)
      setAnilistUser(profile)
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile))
      setUsernameInput('')
    } catch (err) {
      setUserError(err.message || 'No se pudo conectar con ese usuario')
    } finally {
      setUserLoading(false)
    }
  }

  function handleDisconnectUser() {
    setAnilistUser(null)
    setUserError(null)
    localStorage.removeItem(USER_STORAGE_KEY)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        {/* Barra superior de navegación y usuario AniList */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 sm:px-5 mb-6 flex flex-col sm:flex-row items-center justify-between gap-3">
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

          {anilistUser ? (
            <div className="flex items-center gap-3">
              <img
                src={anilistUser.avatar.medium}
                alt={anilistUser.name}
                className="w-8 h-8 rounded-full object-cover border border-indigo-500/50"
              />
              <span className="text-sm text-slate-200">
                Conectado como{' '}
                <strong className="text-indigo-300">@{anilistUser.name}</strong>
              </span>
              <button
                onClick={handleDisconnectUser}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
              >
                Salir
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleConnectUser}
              className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto"
            >
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Tu usuario de AniList..."
                disabled={userLoading}
                className="w-full sm:w-52 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={userLoading || !usernameInput.trim()}
                className="w-full sm:w-auto px-4 py-1.5 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white transition cursor-pointer"
              >
                {userLoading ? 'Buscando...' : 'Conectar'}
              </button>
            </form>
          )}
        </div>

        {userError && (
          <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-center text-xs">
            {userError}
          </div>
        )}

        {/* Vista del Menú Principal (Hub) */}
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
                Pon a prueba tus conocimientos con datos en tiempo real de AniList. Conecta tu usuario arriba si quieres jugar con tu propia lista.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Tarjeta Minijuego #1 */}
              <div className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-2xl p-6 flex flex-col justify-between transition shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl">⚖️</span>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      Global y Tu Lista
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    Higher or Lower
                  </h2>
                  <p className="text-slate-400 text-sm mb-6">
                    Compara personajes o animes y adivina cuál tiene más favoritos o popularidad en AniList. Incluye 3 dificultades.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('higher-or-lower')}
                  className="w-full py-3 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              {/* Tarjeta Minijuego #2 */}
              <div className="bg-slate-900 border border-slate-800 hover:border-purple-500/60 rounded-2xl p-6 flex flex-col justify-between transition shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl">🃏</span>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                      Global y Tu Lista
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    AniCard
                  </h2>
                  <p className="text-slate-400 text-sm mb-6">
                    Adivina el anime oculto en 10 intentos usando pistas progresivas: iniciales, fuente, estudio, etiquetas y portada.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('anicard')}
                  className="w-full py-3 rounded-xl font-semibold bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>

              {/* Tarjeta Minijuego #3 */}
              <div className="bg-slate-900 border border-slate-800 hover:border-rose-500/60 rounded-2xl p-6 flex flex-col justify-between transition shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl">🪢</span>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      ¡Nuevo! · 5 Vidas
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    Ahorcado Anime
                  </h2>
                  <p className="text-slate-400 text-sm mb-6">
                    Descubre letra a letra el nombre del personaje o anime oculto antes de quedarte sin tus 5 vidas.
                  </p>
                </div>
                <button
                  onClick={() => setActiveGame('hangman')}
                  className="w-full py-3 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
                >
                  Jugar →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Vista de Higher or Lower */}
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
              key={anilistUser ? anilistUser.name : 'guest'}
              anilistUser={anilistUser}
            />
          </div>
        )}

        {/* Vista de AniCard */}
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
              key={anilistUser ? anilistUser.name : 'guest'}
              anilistUser={anilistUser}
            />
          </div>
        )}

        {/* Vista de Ahorcado */}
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
              key={anilistUser ? anilistUser.name : 'guest'}
              anilistUser={anilistUser}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default App