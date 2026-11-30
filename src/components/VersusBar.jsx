function VersusBar({
  player1,
  player2,
  currentTurn,
  scores,
  onToggleTurn,
  onResetScores,
}) {
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 mb-6 shadow-xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        <div
          className={`rounded-xl p-3 border flex items-center justify-between transition-all ${
            currentTurn === 1
              ? 'bg-indigo-500/15 border-indigo-400 shadow-lg shadow-indigo-500/10'
              : 'bg-slate-950/60 border-slate-800 opacity-65'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={player1.avatar.medium}
              alt={player1.name}
              className="w-10 h-10 rounded-full object-cover border border-indigo-400/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                  J1
                </span>
                {currentTurn === 1 && (
                  <span className="text-[10px] font-bold uppercase text-amber-300 animate-pulse">
                    🎯 Tu turno
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-white truncate">
                @{player1.name}
              </p>
            </div>
          </div>

          <div className="text-right pl-2 shrink-0">
            <p className="text-2xl font-extrabold text-indigo-300">
              {scores[1]}
            </p>
            <p className="text-[10px] text-slate-400 uppercase">pts</p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-2">
          <span className="text-xs font-extrabold tracking-widest uppercase text-slate-400">
            ⚔️ Duelo por Turnos
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleTurn}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              ⇄ Cambiar turno
            </button>
            <button
              onClick={onResetScores}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-rose-900/50 text-slate-300 hover:text-rose-200 transition cursor-pointer"
            >
              ↺ Reiniciar
            </button>
          </div>
        </div>

        <div
          className={`rounded-xl p-3 border flex items-center justify-between transition-all ${
            currentTurn === 2
              ? 'bg-fuchsia-500/15 border-fuchsia-400 shadow-lg shadow-fuchsia-500/10'
              : 'bg-slate-950/60 border-slate-800 opacity-65'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={player2.avatar.medium}
              alt={player2.name}
              className="w-10 h-10 rounded-full object-cover border border-fuchsia-400/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300">
                  J2
                </span>
                {currentTurn === 2 && (
                  <span className="text-[10px] font-bold uppercase text-amber-300 animate-pulse">
                    🎯 Tu turno
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-white truncate">
                @{player2.name}
              </p>
            </div>
          </div>

          <div className="text-right pl-2 shrink-0">
            <p className="text-2xl font-extrabold text-fuchsia-300">
              {scores[2]}
            </p>
            <p className="text-[10px] text-slate-400 uppercase">pts</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default VersusBar