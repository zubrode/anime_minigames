// src/components/GamePreview.jsx

function GamePreview({ gameId }) {
  switch (gameId) {
    case 'higher-or-lower':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex items-center justify-center gap-2 relative select-none">
          <div className="w-20 h-24 rounded-lg bg-slate-900 border border-indigo-500/40 p-1.5 flex flex-col justify-between items-center">
            <div className="w-full h-12 rounded bg-gradient-to-br from-indigo-500/40 to-purple-500/30 flex items-center justify-center text-lg">
              🧑‍🎤
            </div>
            <span className="text-[10px] font-extrabold text-indigo-300">
              ❤️ 94.2k
            </span>
          </div>

          <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-black text-amber-300 shrink-0">
            VS
          </div>

          <div className="w-20 h-24 rounded-lg bg-slate-900 border border-slate-700 p-1.5 flex flex-col justify-between items-center">
            <div className="w-full h-12 rounded bg-gradient-to-br from-rose-500/30 to-amber-500/20 flex items-center justify-center text-lg">
              🥷
            </div>
            <div className="flex gap-1">
              <span className="px-1.5 py-0.5 rounded bg-emerald-600/80 text-[8px] font-bold text-white">
                ▲
              </span>
              <span className="px-1.5 py-0.5 rounded bg-rose-600/80 text-[8px] font-bold text-white">
                ▼
              </span>
            </div>
          </div>
        </div>
      )

    case 'anicard':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex items-center justify-center gap-2.5 select-none">
          <div className="w-16 h-24 rounded-lg bg-slate-900 border border-purple-500/40 flex flex-col items-center justify-center">
            <span className="text-xl opacity-60">🔒</span>
            <span className="text-[8px] text-purple-300 mt-1 font-bold">
              PISTA 10
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 flex-1 max-w-44">
            <div className="h-7 rounded bg-slate-900 border border-purple-500/40 flex items-center justify-center text-[9px] font-bold text-lime-300">
              JP G
            </div>
            <div className="h-7 rounded bg-slate-900 border border-purple-500/40 flex items-center justify-center text-[9px] font-bold text-white">
              Manga
            </div>
            <div className="h-7 rounded bg-slate-900 border border-purple-500/40 flex items-center justify-center text-[9px] font-bold text-lime-300">
              86/100
            </div>
            <div className="h-7 rounded bg-lime-400/15 border border-lime-400/50 flex items-center justify-center text-[8px] font-bold text-lime-200">
              ★ Tag
            </div>
            <div className="h-7 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-center text-[10px] opacity-40">
              🔒
            </div>
            <div className="h-7 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-center text-[10px] opacity-40">
              🔒
            </div>
          </div>
        </div>
      )

    case 'hangman':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 80 70" className="w-16 h-14">
              <line
                x1="10"
                y1="65"
                x2="50"
                y2="65"
                stroke="#475569"
                strokeWidth="3"
              />
              <line
                x1="22"
                y1="65"
                x2="22"
                y2="10"
                stroke="#475569"
                strokeWidth="3"
              />
              <line
                x1="22"
                y1="10"
                x2="55"
                y2="10"
                stroke="#475569"
                strokeWidth="3"
              />
              <line
                x1="55"
                y1="10"
                x2="55"
                y2="18"
                stroke="#475569"
                strokeWidth="2.5"
              />
              <circle
                cx="55"
                cy="25"
                r="7"
                fill="none"
                stroke="#fb7185"
                strokeWidth="2.5"
              />
              <line
                x1="55"
                y1="32"
                x2="55"
                y2="48"
                stroke="#fb7185"
                strokeWidth="2.5"
              />
            </svg>
            <div className="text-[11px] tracking-widest">❤️❤️❤️🖤🖤</div>
          </div>

          <div className="flex gap-1.5">
            {['G', 'O', '_', 'O'].map((ch, idx) => (
              <span
                key={idx}
                className={`w-6 h-7 rounded border-b-2 flex items-center justify-center text-xs font-extrabold ${
                  ch === '_'
                    ? 'bg-slate-900 border-slate-600 text-slate-500'
                    : 'bg-slate-800 border-emerald-400 text-white'
                }`}
              >
                {ch}
              </span>
            ))}
          </div>
        </div>
      )

    case 'seiyuu':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <div className="flex items-center gap-2 bg-slate-900 border border-sky-500/40 rounded-lg px-3 py-1">
            <span className="text-sm">🎙️</span>
            <span className="text-[10px] font-bold text-sky-300">
              Misma voz japonesa
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 w-full">
            <div className="h-14 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sm opacity-60">
              👤
            </div>
            <div className="h-14 rounded-lg bg-emerald-950/50 border border-emerald-400 flex flex-col items-center justify-center text-sm shadow shadow-emerald-500/20">
              <span>🧙‍♂️</span>
              <span className="text-[8px] font-bold text-emerald-300">✓</span>
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sm opacity-60">
              👤
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sm opacity-60">
              👤
            </div>
          </div>
        </div>
      )

    case 'zoom-out':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex items-center justify-center gap-4 select-none">
          <div className="w-24 h-24 rounded-xl bg-slate-900 border-2 border-teal-500/50 overflow-hidden relative flex items-center justify-center">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-teal-400/50 via-indigo-400/40 to-amber-300/40 blur-md scale-150" />
            <span className="absolute text-2xl">🔍</span>
          </div>
          <div className="flex flex-col gap-1.5 text-[10px] font-bold">
            <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
              5.5x borroso
            </span>
            <span className="text-slate-500 text-center">↓</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              1.0x nítido
            </span>
          </div>
        </div>
      )

    case 'time-attack':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-extrabold text-amber-300">
              ⏱️ 42s
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-extrabold text-emerald-300">
              🔥 ×3
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 w-40 items-center">
            <div className="col-start-2 h-6 rounded bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] font-bold text-amber-300">
              1 · ↑
            </div>
            <div className="col-start-1 row-start-2 h-6 rounded bg-emerald-600/30 border border-emerald-400 flex items-center justify-center text-[9px] font-bold text-emerald-200">
              2 · ←
            </div>
            <div className="col-start-3 row-start-2 h-6 rounded bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] font-bold text-amber-300">
              3 · →
            </div>
            <div className="col-start-2 row-start-3 h-6 rounded bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] font-bold text-amber-300">
              4 · ↓
            </div>
          </div>
        </div>
      )

    case 'synopsis':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3.5 flex flex-col justify-center gap-2 select-none">
          <div className="flex flex-wrap gap-1.5 items-center text-[10px] text-slate-300">
            <span>After</span>
            <span className="w-10 h-3.5 rounded bg-slate-800 border border-slate-700" />
            <span>boy</span>
            <span className="w-12 h-3.5 rounded bg-amber-500/30 border border-amber-400/70" />
            <span>to</span>
            <span className="w-9 h-3.5 rounded bg-slate-800 border border-slate-700" />
          </div>
          <div className="flex flex-wrap gap-1.5 items-center text-[10px] text-slate-300">
            <span className="w-14 h-3.5 rounded bg-slate-800 border border-slate-700" />
            <span>world</span>
            <span className="w-11 h-3.5 rounded bg-slate-800 border border-slate-700" />
            <span>with</span>
            <span className="w-8 h-3.5 rounded bg-slate-800 border border-slate-700" />
          </div>
          <div className="flex justify-between items-center pt-1 text-[9px] text-cyan-300 font-bold">
            <span>80% tapado</span>
            <span>🔎 Elegir palabra</span>
          </div>
        </div>
      )

    case 'anime-chain':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex items-center justify-center gap-1.5 select-none">
          <div className="w-14 h-20 rounded-lg bg-slate-900 border border-emerald-500/50 flex items-center justify-center text-xs font-bold text-white">
            #1
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[7px] text-emerald-300 font-bold">
              Estudio
            </span>
            <span className="text-emerald-400 text-xs font-bold">→</span>
          </div>
          <div className="w-14 h-20 rounded-lg bg-slate-900 border border-emerald-500/50 flex items-center justify-center text-xs font-bold text-white">
            #2
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[7px] text-violet-300 font-bold">Año</span>
            <span className="text-violet-400 text-xs font-bold">→</span>
          </div>
          <div className="w-14 h-20 rounded-lg bg-violet-500/10 border border-dashed border-violet-400 flex items-center justify-center text-xs font-bold text-violet-300">
            ?
          </div>
        </div>
      )

    case 'aniwordle':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-center gap-1.5 select-none">
          <div className="grid grid-cols-6 gap-1">
            <span className="w-6 h-6 rounded bg-rose-900/70 border border-rose-600/60" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-amber-500/35 border border-amber-400" />
            <span className="w-6 h-6 rounded bg-rose-900/70 border border-rose-600/60 flex items-center justify-center text-[9px]">
              ⬆️
            </span>
            <span className="w-6 h-6 rounded bg-amber-500/35 border border-amber-400 flex items-center justify-center text-[9px]">
              ⬇️
            </span>
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
          </div>
          <div className="grid grid-cols-6 gap-1">
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
            <span className="w-6 h-6 rounded bg-emerald-600/40 border border-emerald-400" />
          </div>
        </div>
      )

    case 'anime-timeline':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <div className="w-full flex items-center justify-between text-[8px] font-bold text-slate-400 px-1">
            <span>⏪ Antes</span>
            <span className="text-sky-300">⏳ Timeline 10</span>
            <span>Después ⏩</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 w-full">
            <div className="w-14 h-16 rounded-lg bg-slate-900 border border-slate-700 flex flex-col items-center justify-center gap-1">
              <span className="text-xs">🏴‍☠️</span>
              <span className="px-1 py-0.5 rounded bg-sky-500/20 text-[8px] font-extrabold text-sky-300">
                1999
              </span>
            </div>

            <div className="w-8 h-16 rounded-lg bg-sky-500/15 border-2 border-dashed border-sky-400 flex flex-col items-center justify-center text-[9px] font-black text-sky-300">
              <span>+</span>
              <span className="text-[7px]">Aquí</span>
            </div>

            <div className="w-14 h-16 rounded-lg bg-slate-900 border border-slate-700 flex flex-col items-center justify-center gap-1">
              <span className="text-xs">⚔️</span>
              <span className="px-1 py-0.5 rounded bg-sky-500/20 text-[8px] font-extrabold text-sky-300">
                2013
              </span>
            </div>
          </div>

          <div className="text-[8px] text-slate-400 font-semibold">
            Drag & Drop · ← → + Enter
          </div>
        </div>
      )

    case 'the-impostor':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[9px] font-bold text-rose-300">
            🕵️ 3 iguales · 1 infiltrado
          </span>

          <div className="grid grid-cols-4 gap-1.5 w-full">
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center text-xs">
              <span>🎬</span>
              <span className="text-[7px] text-emerald-300 font-bold">✓</span>
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center text-xs">
              <span>🎬</span>
              <span className="text-[7px] text-emerald-300 font-bold">✓</span>
            </div>
            <div className="h-14 rounded-lg bg-rose-950/60 border-2 border-rose-400 flex flex-col items-center justify-center text-xs shadow shadow-rose-500/20">
              <span>🕵️</span>
              <span className="text-[7px] text-rose-300 font-extrabold">!</span>
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center text-xs">
              <span>🎬</span>
              <span className="text-[7px] text-emerald-300 font-bold">✓</span>
            </div>
          </div>

          <div className="text-[8px] text-slate-400 font-semibold">
            Estudio · Seiyuu · Nota · Popularidad
          </div>
        </div>
      )

    case 'tag-guess':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col justify-between select-none">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-[8px] font-bold text-indigo-200">
              Action · Sci-Fi
            </span>
            <span className="text-[8px] font-bold text-amber-300">
              🖼️ Pista portada
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="bg-slate-900 border border-amber-500/35 rounded px-2 py-1">
              <div className="flex justify-between text-[8px] font-bold text-slate-200 mb-0.5">
                <span>Time Manipulation</span>
                <span className="text-amber-300">94%</span>
              </div>
              <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="w-11/12 h-full bg-amber-400" />
              </div>
            </div>

            <div className="bg-slate-900 border border-amber-500/35 rounded px-2 py-1">
              <div className="flex justify-between text-[8px] font-bold text-slate-200 mb-0.5">
                <span>Psychological</span>
                <span className="text-amber-300">81%</span>
              </div>
              <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="w-4/5 h-full bg-lime-400" />
              </div>
            </div>
          </div>
        </div>
      )

    case 'theme-guess':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-2.5 flex flex-col items-center justify-between select-none">
          <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-[8px] font-extrabold text-fuchsia-300">
            1 / 20 · OP / ED / IN
          </span>

          <div className="w-28 h-14 rounded-lg bg-slate-900 border border-slate-700 relative overflow-hidden flex items-center justify-center">
            <div className="w-20 h-10 rounded-full bg-gradient-to-tr from-fuchsia-500/40 via-indigo-400/35 to-amber-300/35 blur-xs scale-125" />
            <span className="absolute text-lg font-black text-amber-100 drop-shadow">
              18
            </span>
            <div className="absolute bottom-0 left-0 w-3/4 h-1 bg-sky-400" />
          </div>

          <div className="grid grid-cols-2 gap-1 w-full">
            <span className="h-4 rounded bg-slate-900 border border-slate-700 flex items-center justify-center text-[7px] font-bold text-slate-300">
              1 · Anime A
            </span>
            <span className="h-4 rounded bg-emerald-950/60 border border-emerald-400 flex items-center justify-center text-[7px] font-bold text-emerald-200">
              2 · Anime B ✓
            </span>
          </div>
        </div>
      )

    case 'who-said-it':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col justify-between select-none">
          <div className="rounded-lg bg-slate-900 border border-violet-500/35 px-2.5 py-2 text-center">
            <p className="text-[10px] text-slate-200 font-medium leading-snug">
              “I,{' '}
              <span className="px-1 py-0.5 rounded bg-violet-500/25 border border-violet-400/40 text-violet-300 font-mono text-[8px]">
                [████]
              </span>
              , will change this world!”
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 w-full">
            <div className="h-9 rounded-lg bg-slate-900 border border-slate-800 px-2 flex items-center gap-1.5 opacity-75">
              <span className="text-xs">👤</span>
              <span className="text-[8px] font-bold text-slate-300 truncate">
                1 · Personaje A
              </span>
            </div>
            <div className="h-9 rounded-lg bg-emerald-950/50 border border-emerald-400 px-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs">🎭</span>
                <span className="text-[8px] font-bold text-emerald-200 truncate">
                  2 · Personaje B
                </span>
              </div>
              <span className="text-[8px] font-bold text-emerald-300">✓</span>
            </div>
          </div>
        </div>
      )

    case 'aniframed':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-2.5 flex flex-col items-center justify-between select-none">
          <div className="w-40 aspect-video rounded-lg bg-gradient-to-br from-slate-800 via-cyan-950/70 to-indigo-950 border border-cyan-500/40 relative overflow-hidden flex items-end justify-center">
            <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-[7px] font-extrabold text-cyan-300">
              Frame 3 / 5
            </div>
            <div className="w-7 h-7 rounded-full bg-amber-300/35 blur-xs absolute top-2 right-5" />
            <div className="w-full h-6 bg-gradient-to-t from-slate-950/90 to-transparent flex items-center justify-center text-sm pb-1">
              🎬
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[8px] font-bold text-rose-300">
              #1 ✕
            </span>
            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[8px] font-bold text-rose-300">
              #2 ✕
            </span>
            <span className="px-1.5 py-0.5 rounded bg-cyan-600 border border-cyan-400 text-[8px] font-bold text-white">
              #3
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[8px] font-bold text-slate-500">
              🔒4
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[8px] font-bold text-slate-500">
              🔒5
            </span>
          </div>
        </div>
      )

    case 'list-detective':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <span className="px-2 py-0.5 rounded bg-lime-500/15 border border-lime-400/40 text-[9px] font-bold text-lime-300">
            🧐 @usuario · ¿Nota ≤ 7?
          </span>

          <div className="grid grid-cols-4 gap-1.5 w-full">
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center gap-0.5">
              <span className="text-xs">⭐</span>
              <span className="text-[8px] text-emerald-300 font-extrabold">
                9.0
              </span>
            </div>
            <div className="h-14 rounded-lg bg-rose-950/60 border-2 border-rose-400 flex flex-col items-center justify-center gap-0.5 shadow shadow-rose-500/20">
              <span className="text-xs">🐑</span>
              <span className="text-[8px] text-rose-300 font-extrabold">
                6.0
              </span>
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center gap-0.5">
              <span className="text-xs">⭐</span>
              <span className="text-[8px] text-emerald-300 font-extrabold">
                8.5
              </span>
            </div>
            <div className="h-14 rounded-lg bg-slate-900 border border-emerald-500/50 flex flex-col items-center justify-center gap-0.5">
              <span className="text-xs">⭐</span>
              <span className="text-[8px] text-emerald-300 font-extrabold">
                9.5
              </span>
            </div>
          </div>

          <div className="text-[8px] text-slate-400 font-semibold">
            3 favoritos (≥8) · 1 oveja negra (≤7)
          </div>
        </div>
      )

    case 'slot-machine':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-yellow-500/15 border border-yellow-400/40 text-[9px] font-extrabold text-yellow-300">
              🎰 3 Rodillos
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[9px] font-extrabold text-emerald-300">
              4 / 8 · ⏱️ 60s
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 w-full">
            <div className="h-12 rounded-lg bg-slate-900 border border-amber-400/70 flex flex-col items-center justify-center px-1">
              <span className="text-[7px] text-slate-400 font-bold">
                GÉNERO
              </span>
              <span className="text-[9px] font-extrabold text-amber-300 truncate">
                Action
              </span>
            </div>
            <div className="h-12 rounded-lg bg-slate-900 border border-amber-400/70 flex flex-col items-center justify-center px-1">
              <span className="text-[7px] text-slate-400 font-bold">TAG</span>
              <span className="text-[9px] font-extrabold text-amber-300 truncate">
                Time Travel
              </span>
            </div>
            <div className="h-12 rounded-lg bg-slate-900 border border-amber-400/70 flex flex-col items-center justify-center px-1">
              <span className="text-[7px] text-slate-400 font-bold">
                DÉCADA
              </span>
              <span className="text-[9px] font-extrabold text-amber-300 truncate">
                2010s
              </span>
            </div>
          </div>

          <div className="text-[8px] text-slate-400 font-semibold">
            +20 pts por anime · +100 pts pleno
          </div>
        </div>
      )

    case 'ani-puzzle':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex items-center justify-center gap-4 select-none">
          <div className="w-18 h-26 rounded-lg bg-slate-900 border border-blue-500/40 p-1 grid grid-cols-3 gap-0.5">
            <div className="rounded-xs bg-indigo-500/40 border border-indigo-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              1
            </div>
            <div className="rounded-xs bg-blue-500/35 border border-blue-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              2
            </div>
            <div className="rounded-xs bg-cyan-500/35 border border-cyan-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              3
            </div>
            <div className="rounded-xs bg-indigo-500/30 border border-indigo-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              4
            </div>
            <div className="rounded-xs bg-blue-500/40 border border-blue-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              5
            </div>
            <div className="rounded-xs bg-cyan-500/30 border border-cyan-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              6
            </div>
            <div className="rounded-xs bg-indigo-500/35 border border-indigo-400/40 flex items-center justify-center text-[8px] font-bold text-white">
              7
            </div>
            <div className="rounded-xs bg-emerald-500/40 border border-emerald-400 flex items-center justify-center text-[8px] font-bold text-emerald-200">
              8
            </div>
            <div className="rounded-xs bg-slate-950 border border-dashed border-slate-700" />
          </div>

          <div className="flex flex-col gap-1.5 text-[9px] font-bold">
            <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
              🧩 3×3 · 4×4 · 5×5
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              🎯 Par óptimo: 100 pts
            </span>
            <span className="text-[8px] text-slate-400">
              Clic o flechas ↑ ↓ ← →
            </span>
          </div>
        </div>
      )

    case 'ani-who':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col justify-between select-none">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded bg-pink-500/15 border border-pink-400/40 text-[8px] font-bold text-pink-200 truncate">
              ¿Su género es Mujer?
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[8px] font-extrabold shrink-0">
              ✅ SÍ
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 w-full">
            <div className="h-12 rounded-lg bg-slate-900 border border-pink-400/60 flex flex-col items-center justify-center text-xs">
              <span>🧙‍♀️</span>
              <span className="text-[7px] text-pink-200 font-bold">Activa</span>
            </div>
            <div className="h-12 rounded-lg bg-slate-950 border border-slate-800 opacity-35 flex flex-col items-center justify-center text-xs">
              <span>🥷</span>
              <span className="text-[7px] text-slate-500 font-bold">✕</span>
            </div>
            <div className="h-12 rounded-lg bg-slate-900 border border-amber-400/80 flex flex-col items-center justify-center text-xs shadow shadow-amber-500/15">
              <span>🎯</span>
              <span className="text-[7px] text-amber-300 font-extrabold">
                ¿Este?
              </span>
            </div>
            <div className="h-12 rounded-lg bg-slate-950 border border-slate-800 opacity-35 flex flex-col items-center justify-center text-xs">
              <span>🤖</span>
              <span className="text-[7px] text-slate-500 font-bold">✕</span>
            </div>
          </div>

          <div className="flex justify-between text-[8px] text-slate-400 font-semibold">
            <span>16 Cartas · Deducción</span>
            <span>🤖 Solo / 🎭 2P</span>
          </div>
        </div>
      )

    case 'ani-connections':
      return (
        <div className="w-full h-36 rounded-xl bg-slate-950 border border-slate-800/90 overflow-hidden mb-4 p-3 flex flex-col justify-between select-none">
          <div className="rounded-lg bg-amber-400/20 border border-amber-400/60 px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[8px] font-extrabold text-amber-200 truncate">
              Pelo blanco o plateado
            </span>
            <span className="text-[8px] font-extrabold text-amber-300 shrink-0">
              ✓ 4/4
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 w-full">
            <div className="h-11 rounded-lg bg-indigo-950/70 border border-indigo-400 flex flex-col items-center justify-center text-xs shadow shadow-indigo-500/15">
              <span>🗡️</span>
              <span className="text-[7px] text-indigo-200 font-bold">✓</span>
            </div>
            <div className="h-11 rounded-lg bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-xs opacity-75">
              <span>👓</span>
              <span className="text-[7px] text-slate-400 font-bold">•</span>
            </div>
            <div className="h-11 rounded-lg bg-indigo-950/70 border border-indigo-400 flex flex-col items-center justify-center text-xs shadow shadow-indigo-500/15">
              <span>🔥</span>
              <span className="text-[7px] text-indigo-200 font-bold">✓</span>
            </div>
            <div className="h-11 rounded-lg bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-xs opacity-75">
              <span>🎭</span>
              <span className="text-[7px] text-slate-400 font-bold">•</span>
            </div>
          </div>

          <div className="flex justify-between items-center text-[8px] text-slate-400 font-semibold">
            <span>4 Grupos · 16 Personajes</span>
            <span>❤️❤️❤️❤️❤️</span>
          </div>
        </div>
      )

    default:
      return null
  }
}

export default GamePreview