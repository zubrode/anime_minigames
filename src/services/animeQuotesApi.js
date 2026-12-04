import {
  fetchCharactersPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from './anilistApi'

const ANIMECHAN_V1_BASE = 'https://api.animechan.io/v1'
const ANIMECHAN_FALLBACK_BASE = 'https://animechan.xyz/api'
const LIVE_CACHE_PREFIX = 'animequotes_cache_v1_'
const LIVE_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const MIN_DISPATCH_GAP_MS = 1000
const MIN_QUOTE_LENGTH = 25
const MAX_QUOTE_LENGTH = 240
const MIN_QUOTES_BEFORE_FALLBACK = 10

const memoryCache = new Map()
const inFlightRequests = new Map()

let activeRequests = 0
let lastDispatchTime = 0
const pendingQueue = []

function pumpQueue() {
  if (activeRequests >= 1 || pendingQueue.length === 0) return

  const now = Date.now()
  const waitMs = Math.max(0, MIN_DISPATCH_GAP_MS - (now - lastDispatchTime))
  if (waitMs > 0) {
    setTimeout(pumpQueue, waitMs)
    return
  }

  const task = pendingQueue.shift()
  if (!task) return

  activeRequests++
  lastDispatchTime = Date.now()

  task
    .fn()
    .then(task.resolve, task.reject)
    .finally(() => {
      activeRequests--
      pumpQueue()
    })
}

function enqueueLiveRequest(fn) {
  return new Promise((resolve, reject) => {
    pendingQueue.push({ fn, resolve, reject })
    pumpQueue()
  })
}

function getLiveCache(key) {
  const mem = memoryCache.get(key)
  if (mem && Date.now() - mem.timestamp <= LIVE_CACHE_TTL_MS) {
    return mem.data
  }

  try {
    const raw = localStorage.getItem(LIVE_CACHE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (Date.now() - parsed.timestamp > LIVE_CACHE_TTL_MS) return null
    memoryCache.set(key, parsed)
    return parsed.data
  } catch {
    return null
  }
}

function setLiveCache(key, data) {
  const payload = { timestamp: Date.now(), data }
  memoryCache.set(key, payload)
  try {
    localStorage.setItem(LIVE_CACHE_PREFIX + key, JSON.stringify(payload))
  } catch {
    // Si localStorage está lleno, mantenemos la caché en memoria
  }
}

export function normalizeQuoteKey(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function censorCharacterNameInQuote(quoteText, characterName) {
  if (!quoteText || !characterName) return quoteText

  const cleanedName = characterName.trim()
  const rawParts = cleanedName
    .split(/[\s\-·,]+/)
    .map((p) => p.replace(/^['"()]+|['"()]+$/g, '').trim())
    .filter((p) => p.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '').length > 3)

  const tokens = Array.from(
    new Set([cleanedName, ...rawParts].filter((t) => t.length > 3))
  ).sort((a, b) => b.length - a.length)

  let censored = quoteText
  for (const token of tokens) {
    const regex = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'gi')
    censored = censored.replace(regex, '[████]')
  }

  censored = censored.replace(/(\[████\]\s*){2,}/g, '[████] ')
  return censored.replace(/\s+/g, ' ').trim()
}

function isMatchingAnimeTitle(returnedTitle, targetAnime) {
  const ret = normalizeQuoteKey(returnedTitle)
  if (!ret) return true

  const targetTitles = [
    targetAnime.title?.english,
    targetAnime.title?.romaji,
    ...(targetAnime.synonyms || []),
  ]
    .map(normalizeQuoteKey)
    .filter(Boolean)

  for (const t of targetTitles) {
    if (ret === t) return true
    if (t.length >= 5 && (ret.includes(t) || t.includes(ret))) return true
  }

  return false
}

function normalizeAnimechanPayload(json) {
  if (!json) return []

  const rawArray = Array.isArray(json)
    ? json
    : Array.isArray(json.data)
      ? json.data
      : json.data && typeof json.data === 'object'
        ? [json.data]
        : json.quote
          ? [json]
          : []

  return rawArray
    .map((item) => {
      const quoteText = (item.content || item.quote || '')
        .replace(/\s+/g, ' ')
        .trim()
      const characterName = (
        typeof item.character === 'string'
          ? item.character
          : item.character?.name || ''
      ).trim()
      const animeName = (
        typeof item.anime === 'string' ? item.anime : item.anime?.name || ''
      ).trim()

      if (!quoteText || !characterName) return null
      return { quoteText, characterName, animeName }
    })
    .filter(Boolean)
}

async function fetchLiveQuotesForAnime(anime, characterByNameMap) {
  const cacheKey = `anime-${anime.id}`
  const cached = getLiveCache(cacheKey)
  if (cached) return cached

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const promise = enqueueLiveRequest(async () => {
    const title = anime.title?.english || anime.title?.romaji
    if (!title) return []

    const encoded = encodeURIComponent(title)
    let rawQuotes = []

    try {
      const resV1 = await fetch(`${ANIMECHAN_V1_BASE}/quotes?anime=${encoded}`, {
        headers: { Accept: 'application/json' },
      })
      if (resV1.ok) {
        const json = await resV1.json().catch(() => null)
        rawQuotes = normalizeAnimechanPayload(json)
      }
    } catch {
      // Probamos fallback
    }

    if (rawQuotes.length === 0) {
      try {
        const resFallback = await fetch(
          `${ANIMECHAN_FALLBACK_BASE}/quotes/anime?title=${encoded}`,
          { headers: { Accept: 'application/json' } }
        )
        if (resFallback.ok) {
          const json = await resFallback.json().catch(() => null)
          rawQuotes = normalizeAnimechanPayload(json)
        }
      } catch {
        // Ignoramos error de red en fallback opcional
      }
    }

    const formatted = []
    for (let i = 0; i < rawQuotes.length; i++) {
      const raw = rawQuotes[i]
      if (
        raw.quoteText.length < MIN_QUOTE_LENGTH ||
        raw.quoteText.length > MAX_QUOTE_LENGTH
      ) {
        continue
      }
      if (raw.animeName && !isMatchingAnimeTitle(raw.animeName, anime)) {
        continue
      }

      const censored = censorCharacterNameInQuote(
        raw.quoteText,
        raw.characterName
      )
      if (censored.length < MIN_QUOTE_LENGTH) continue

      const matchedChar = characterByNameMap.get(
        normalizeQuoteKey(raw.characterName)
      )

      formatted.push({
        id: `live-${anime.id}-${i}`,
        quote: censored,
        animeId: anime.id,
        animeTitle: anime.title?.english || anime.title?.romaji,
        animeCover: anime.coverImage?.large || null,
        characterId: matchedChar?.id || null,
        characterName: raw.characterName,
        characterImage: matchedChar?.image?.large || null,
      })
    }

    setLiveCache(cacheKey, formatted)
    return formatted
  }).finally(() => {
    inFlightRequests.delete(cacheKey)
  })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

async function loadStaticQuotesSnapshot() {
  const cacheKey = 'static-snapshot-global-quotes'
  const mem = memoryCache.get(cacheKey)
  if (mem?.data) return mem.data

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/global-quotes.json`

  const promise = fetch(url, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(
          `No se pudo cargar ${url} (código ${response.status}). Ejecuta "npm run update:quotes" para generarlo.`
        )
      }
      const data = await response.json()
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error(
          'El archivo global-quotes.json está vacío. Ejecuta "npm run update:quotes" para poblarlo.'
        )
      }
      memoryCache.set(cacheKey, { timestamp: Date.now(), data })
      inFlightRequests.delete(cacheKey)
      return data
    })
    .catch((err) => {
      inFlightRequests.delete(cacheKey)
      throw err
    })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

async function getGlobalCharacterLookupMap() {
  try {
    const globalChars = await fetchCharactersPool(15)
    const map = new Map()
    for (const char of globalChars) {
      const key = normalizeQuoteKey(char?.name?.full)
      if (key && !map.has(key)) {
        map.set(key, char)
      }
    }
    return map
  } catch {
    return new Map()
  }
}

async function filterAndFallbackQuotes(targetAnimes, emptyErrorMessage) {
  const snapshot = await loadStaticQuotesSnapshot()
  const animeById = new Map(targetAnimes.map((a) => [a.id, a]))

  const dedupMap = new Map()
  const representedAnimeIds = new Set()

  for (const item of snapshot) {
    if (!animeById.has(item.animeId)) continue
    const animeMeta = animeById.get(item.animeId)
    const dedupKey = `${normalizeQuoteKey(item.quote)}::${normalizeQuoteKey(item.characterName)}`
    if (dedupMap.has(dedupKey)) continue

    dedupMap.set(dedupKey, {
      ...item,
      animeCover: item.animeCover || animeMeta?.coverImage?.large || null,
    })
    representedAnimeIds.add(item.animeId)
  }

  // Fallback opcional en vivo a Animechan si hay menos de 10 citas
  if (dedupMap.size < MIN_QUOTES_BEFORE_FALLBACK) {
    const missingAnimes = [...targetAnimes]
      .filter((a) => !representedAnimeIds.has(a.id))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 6)

    if (missingAnimes.length > 0) {
      const charMap = await getGlobalCharacterLookupMap()
      for (const anime of missingAnimes) {
        const liveQuotes = await fetchLiveQuotesForAnime(anime, charMap)
        for (const q of liveQuotes) {
          const dedupKey = `${normalizeQuoteKey(q.quote)}::${normalizeQuoteKey(q.characterName)}`
          if (!dedupMap.has(dedupKey)) {
            dedupMap.set(dedupKey, q)
          }
        }
        if (dedupMap.size >= 15) break
      }
    }
  }

  const finalQuotes = Array.from(dedupMap.values())
  if (finalQuotes.length < 4) {
    throw new Error(emptyErrorMessage)
  }

  return finalQuotes
}

export async function fetchGlobalQuotesPool() {
  return loadStaticQuotesSnapshot()
}

export async function fetchUserQuotesPool(userName, includePlanning = true) {
  const userAnimes = await fetchUserAniCardPool(userName, includePlanning)
  return filterAndFallbackQuotes(
    userAnimes,
    'No hay suficientes citas para los animes de esta lista (prueba a activar "Plan to Watch" o jugar en Global).'
  )
}

export async function fetchMultiplayerQuotesPool(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const combinedAnimes = await fetchMultiplayerAniCardPool(
    user1Name,
    user2Name,
    combineMode,
    includePlanning
  )
  return filterAndFallbackQuotes(
    combinedAnimes,
    combineMode === 'common'
      ? 'No hay suficientes citas para vuestros animes en común (prueba a activar "Plan to Watch" o cambiar a "Cualquiera").'
      : 'No hay suficientes citas entre ambas listas de anime.'
  )
}

export function buildQuoteSearchCharacters(quotesPool = [], extraCharacters = []) {
  const seenIds = new Set()
  const seenNames = new Set()
  const items = []

  // Formato plano { id, name, subtitle, image } compatible con SearchAutocomplete mode="character"
  for (const quote of quotesPool) {
    const normName = normalizeQuoteKey(quote.characterName)
    if (!normName) continue
    if (quote.characterId && seenIds.has(quote.characterId)) continue
    if (seenNames.has(normName)) continue

    const itemId = quote.characterId || `quote-char-${normName}`
    seenIds.add(itemId)
    seenNames.add(normName)

    items.push({
      id: itemId,
      name: quote.characterName,
      subtitle: quote.animeTitle || 'Anime',
      image: quote.characterImage || quote.animeCover || '',
    })
  }

  for (const char of extraCharacters) {
    const fullName =
      typeof char?.name === 'string' ? char.name : char?.name?.full || ''
    const normName = normalizeQuoteKey(fullName)
    if (!normName) continue
    if (char.id && seenIds.has(char.id)) continue
    if (seenNames.has(normName)) continue

    seenIds.add(char.id)
    seenNames.add(normName)

    const mediaTitle = char?.media?.nodes?.[0]?.title
    const subtitle =
      char?.subtitle ||
      mediaTitle?.english ||
      mediaTitle?.romaji ||
      ''

    items.push({
      id: char.id,
      name: fullName,
      subtitle,
      image:
        typeof char?.image === 'string'
          ? char.image
          : char?.image?.large || '',
    })
  }

  return items
}