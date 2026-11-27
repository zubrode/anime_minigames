import { useState } from 'react'
import HigherOrLower from './games/HigherOrLower'
import { fetchUserProfile } from './services/anilistApi'

const USER_STORAGE_KEY = 'anilist_user'

function App() {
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
      <div className="max-w-4xl mx-auto">
        {/* Barra superior de usuario AniList */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 sm:px-5 mb-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <span className="text-indigo-400">◆</span> Anime Minigames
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

        <header className="text-center mb-8">
          <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wider uppercase rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 mb-3">
            Minijuego #1
          </span>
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
    </div>
  )
}

export default App