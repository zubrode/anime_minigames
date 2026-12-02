import { useRef, useState } from 'react'

const THEME_STYLES = {
  purple: {
    input: 'border-purple-500/40 focus:border-purple-400',
    activeItem: 'bg-purple-600/30 border-l-2 border-l-purple-400',
    hoverItem: 'hover:bg-purple-600/20',
  },
  teal: {
    input: 'border-teal-500/40 focus:border-teal-400',
    activeItem: 'bg-teal-600/30 border-l-2 border-l-teal-400',
    hoverItem: 'hover:bg-teal-600/20',
  },
  cyan: {
    input: 'border-cyan-500/40 focus:border-cyan-400',
    activeItem: 'bg-cyan-600/30 border-l-2 border-l-cyan-400',
    hoverItem: 'hover:bg-cyan-600/20',
  },
  violet: {
    input: 'border-violet-500/40 focus:border-violet-400',
    activeItem: 'bg-violet-600/30 border-l-2 border-l-violet-400',
    hoverItem: 'hover:bg-violet-600/20',
  },
  emerald: {
    input: 'border-emerald-500/40 focus:border-emerald-400',
    activeItem: 'bg-emerald-600/30 border-l-2 border-l-emerald-400',
    hoverItem: 'hover:bg-emerald-600/20',
  },
  amber: {
    input: 'border-amber-500/40 focus:border-amber-400',
    activeItem: 'bg-amber-600/30 border-l-2 border-l-amber-400',
    hoverItem: 'hover:bg-amber-600/20',
  },
}

function getFilteredSuggestions(items, query, guessedIds, mode) {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const available = items.filter((item) => !guessedIds.includes(item.id))

  if (mode === 'character') {
    if (q.length === 1) {
      return available
        .filter((char) => char.name.toLowerCase().startsWith(q))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 12)
    }

    const startsWithWord = (text) =>
      text.split(/[\s:,\-!?()]+/).some((word) => word.startsWith(q))

    const exactPrefix = []
    const partialMatches = []

    for (const char of available) {
      const nameLower = char.name.toLowerCase()
      if (nameLower.startsWith(q)) {
        exactPrefix.push(char)
      } else if (q.length === 2) {
        if (startsWithWord(nameLower)) {
          partialMatches.push(char)
        }
      } else if (nameLower.includes(q)) {
        partialMatches.push(char)
      }
    }

    return [...exactPrefix, ...partialMatches].slice(0, 12)
  }

  // Modo 'anime'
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

function SearchAutocomplete({
  items,
  guessedIds = [],
  mode = 'anime',
  placeholder = 'Escribe para buscar...',
  theme = 'purple',
  onSelect,
  rightAction = null,
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef(null)

  const styles = THEME_STYLES[theme] || THEME_STYLES.purple
  const suggestions = getFilteredSuggestions(items, query, guessedIds, mode)
  const hasQuery = query.trim().length > 0
  const safeActiveIndex =
    suggestions.length > 0 ? Math.min(activeIndex, suggestions.length - 1) : -1

  function handleSelectItem(item) {
    setQuery('')
    setActiveIndex(0)
    onSelect(item)
  }

  function handleKeyDown(event) {
    if (!hasQuery || suggestions.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const nextIndex = (safeActiveIndex + 1) % suggestions.length
      setActiveIndex(nextIndex)
      listRef.current?.children[nextIndex]?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const nextIndex =
        (safeActiveIndex - 1 + suggestions.length) % suggestions.length
      setActiveIndex(nextIndex)
      listRef.current?.children[nextIndex]?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && safeActiveIndex >= 0) {
      event.preventDefault()
      handleSelectItem(suggestions[safeActiveIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setQuery('')
      setActiveIndex(0)
    }
  }

  return (
    <div className="max-w-xl mx-auto relative">
      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`flex-1 px-4 py-3 rounded-xl bg-slate-900 border text-white placeholder-slate-500 focus:outline-none ${styles.input}`}
        />
        {rightAction}
      </div>

      {hasQuery && (
        <div
          ref={listRef}
          className="mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto relative z-20"
        >
          {suggestions.length > 0 ? (
            suggestions.map((item, index) => {
              const isActive = index === safeActiveIndex
              const primaryText =
                mode === 'character' ? item.name : item.title.romaji
              const secondaryText =
                mode === 'character'
                  ? item.subtitle
                  : item.title.english &&
                      item.title.english !== item.title.romaji
                    ? item.title.english
                    : null

              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full text-left px-4 py-2.5 border-b border-slate-800/80 last:border-b-0 transition cursor-pointer flex items-center justify-between gap-2 ${
                    isActive ? styles.activeItem : styles.hoverItem
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {primaryText}
                    </p>
                    {secondaryText && (
                      <p className="text-xs text-slate-400 truncate">
                        {secondaryText}
                      </p>
                    )}
                  </div>
                  {isActive && (
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">
                      Enter ↵
                    </span>
                  )}
                </button>
              )
            })
          ) : (
            <p className="px-4 py-3 text-xs text-slate-400">
              No se encontraron coincidencias con &ldquo;{query}&rdquo; en este
              catálogo.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default SearchAutocomplete