const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const GLOBAL_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 horas para datos globales (fallback API)
const USER_CACHE_TTL_MS = 2 * 60 * 60 * 1000 // 2 horas para listas de usuario
const STORAGE_CACHE_PREFIX = 'anilist_cache_'
const MEDIA_BATCH_SIZE = 3 // 150 animes por petición HTTP
const CHAR_BATCH_SIZE = 3 // 150 personajes ligeros por petición HTTP
const MAX_CONCURRENT_REQUESTS = 2
const MIN_DISPATCH_GAP_MS = 120

const memoryCache = new Map()
const inFlightRequests = new Map()

let activeRequests = 0
let lastDispatchTime = 0
const pendingQueue = []

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pumpQueue() {
  if (activeRequests >= MAX_CONCURRENT_REQUESTS || pendingQueue.length === 0) {
    return
  }

  const now = Date.now()
  const waitMs = Math.max(0, MIN_DISPATCH_GAP_MS - (now - lastDispatchTime))

  if (waitMs > 0) {
    setTimeout(pumpQueue, waitMs)
    return
  }

  const nextTask = pendingQueue.shift()
  if (!nextTask) return

  activeRequests++
  lastDispatchTime = Date.now()

  nextTask
    .fn()
    .then(nextTask.resolve, nextTask.reject)
    .finally(() => {
      activeRequests--
      pumpQueue()
    })

  if (activeRequests < MAX_CONCURRENT_REQUESTS && pendingQueue.length > 0) {
    setTimeout(pumpQueue, MIN_DISPATCH_GAP_MS)
  }
}

function enqueueGraphQLRequest(fn) {
  return new Promise((resolve, reject) => {
    pendingQueue.push({ fn, resolve, reject })
    pumpQueue()
  })
}

function getCacheEntry(key, ttlMs, allowExpired = false) {
  const mem = memoryCache.get(key)
  if (mem) {
    if (allowExpired || Date.now() - mem.timestamp <= ttlMs) {
      return mem.data
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_CACHE_PREFIX + key)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (!allowExpired && Date.now() - parsed.timestamp > ttlMs) {
      return null
    }

    memoryCache.set(key, parsed)
    return parsed.data
  } catch {
    return null
  }
}

function pruneOldestCacheEntries(countToRemove = 8) {
  try {
    const entries = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(STORAGE_CACHE_PREFIX)) continue
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || '{}')
        entries.push({ key, timestamp: parsed.timestamp || 0 })
      } catch {
        entries.push({ key, timestamp: 0 })
      }
    }

    entries.sort((a, b) => a.timestamp - b.timestamp)
    for (const entry of entries.slice(0, countToRemove)) {
      localStorage.removeItem(entry.key)
    }
  } catch {
    // Ignoramos si no se puede acceder a localStorage
  }
}

function setCacheEntry(key, data) {
  const payload = { timestamp: Date.now(), data }
  memoryCache.set(key, payload)

  try {
    localStorage.setItem(STORAGE_CACHE_PREFIX + key, JSON.stringify(payload))
  } catch {
    pruneOldestCacheEntries(8)
    try {
      localStorage.setItem(STORAGE_CACHE_PREFIX + key, JSON.stringify(payload))
    } catch {
      // Si sigue lleno, mantenemos al menos la caché en memoria
    }
  }
}

export function clearAniListCache() {
  memoryCache.clear()
  try {
    const keysToRemove = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(STORAGE_CACHE_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key)
    }
  } catch {
    // Ignoramos si no se puede acceder a localStorage
  }
}

async function loadStaticSnapshot(fileName) {
  const cacheKey = `static-snapshot-${fileName}`
  const mem = memoryCache.get(cacheKey)
  if (mem?.data) {
    return mem.data
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/${fileName}`

  const promise = fetch(url, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`No se pudo cargar ${url} (${response.status})`)
      }
      const data = await response.json()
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

async function cachedFetch(cacheKey, fetcherFn, ttlMs = USER_CACHE_TTL_MS) {
  const cached = getCacheEntry(cacheKey, ttlMs, false)
  if (cached) {
    return cached
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const promise = fetcherFn()
    .then((data) => {
      setCacheEntry(cacheKey, data)
      inFlightRequests.delete(cacheKey)
      return data
    })
    .catch((err) => {
      inFlightRequests.delete(cacheKey)
      const stale = getCacheEntry(cacheKey, ttlMs, true)
      if (stale) {
        return stale
      }
      throw err
    })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

async function executeFetchWithRetry(query, variables = {}, attempt = 0) {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  })

  if (response.status === 429) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 0
    if (attempt === 0 && retryAfterSec <= 5) {
      await pause(Math.max(2000, retryAfterSec * 1000))
      return executeFetchWithRetry(query, variables, 1)
    }

    const waitText = retryAfterSec
      ? `Espera unos ${retryAfterSec} segundos`
      : 'Espera unos 30-60 segundos'
    throw new Error(
      `AniList ha limitado temporalmente las peticiones (demasiadas seguidas). ${waitText} e inténtalo de nuevo.`
    )
  }

  const result = await response.json().catch(() => null)

  if (!response.ok || result?.errors) {
    const apiMessage = result?.errors?.[0]?.message
    if (response.status === 404 || apiMessage === 'User not found') {
      throw new Error('No se encontró ningún usuario con ese nombre en AniList')
    }
    if (apiMessage === 'Private user') {
      throw new Error('Este perfil de AniList es privado')
    }
    throw new Error(
      apiMessage || `Error al conectar con AniList (código ${response.status})`
    )
  }

  return result.data
}

function runGraphQLQuery(query, variables = {}) {
  return enqueueGraphQLRequest(() => executeFetchWithRetry(query, variables))
}

function chunkArray(list, chunkSize) {
  const chunks = []
  for (let i = 0; i < list.length; i += chunkSize) {
    chunks.push(list.slice(i, i + chunkSize))
  }
  return chunks
}

function filterEntriesByPlanning(entries, includePlanning) {
  if (includePlanning) return entries
  return entries.filter((item) => item.listStatus !== 'PLANNING')
}

function combinePools(list1, list2, combineMode) {
  if (combineMode === 'common') {
    const ids2 = new Set(list2.map((item) => item.id))
    return list1.filter((item) => ids2.has(item.id))
  }

  const unionMap = new Map()
  for (const item of [...list1, ...list2]) {
    if (!unionMap.has(item.id)) {
      unionMap.set(item.id, item)
    }
  }
  return Array.from(unionMap.values())
}

function normalizeAniCardMedia(anime, fallbackRank = null, listStatus = null) {
  const popularRank = anime.rankings?.find(
    (r) => r.type === 'POPULAR' && r.allTime
  )?.rank

  const mainStudio = anime.studios?.nodes?.[0]

  return {
    id: anime.id,
    title: anime.title,
    synonyms: (anime.synonyms || []).slice(0, 6),
    coverImage: anime.coverImage,
    description: anime.description || '',
    format: anime.format || null,
    episodes: anime.episodes || null,
    source: anime.source,
    season: anime.season,
    seasonYear: anime.seasonYear,
    startDate: anime.startDate || null,
    averageScore: anime.averageScore,
    popularity: anime.popularity,
    popularityRank: popularRank || fallbackRank,
    genres: anime.genres || [],
    studios: {
      nodes: mainStudio ? [{ name: mainStudio.name }] : [],
    },
    listStatus,
    tags: (anime.tags || [])
      .filter((tag) => !tag.isMediaSpoiler)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 10),
  }
}

function toSimpleCharacter(char) {
  return {
    id: char.id,
    name: char.name,
    image: char.image,
    favourites: char.favourites,
    media: char.media,
  }
}

// ======================================================
// FRAGMENTOS LIGEROS Y ESPECIALIZADOS
// ======================================================

const CHARACTER_FIELDS_FRAGMENT = `
  fragment CharacterFields on Character {
    id
    name {
      full
    }
    image {
      large
    }
    favourites
    media(type: ANIME, sort: POPULARITY_DESC, page: 1, perPage: 1) {
      nodes {
        title {
          romaji
          english
        }
      }
    }
  }
`

const ANICARD_MEDIA_FRAGMENT = `
  fragment AniCardMediaFields on Media {
    id
    title {
      romaji
      english
    }
    synonyms
    coverImage {
      large
    }
    description(asHtml: false)
    format
    episodes
    source
    season
    seasonYear
    startDate {
      year
      month
      day
    }
    averageScore
    popularity
    genres
    rankings {
      rank
      type
      allTime
    }
    studios(isMain: true) {
      nodes {
        name
      }
    }
    tags {
      name
      rank
      isMediaSpoiler
    }
  }
`

async function fetchCharactersBatch(pagesToFetch, perPage = 50) {
  const batchKey = `chars-v3-batch-${pagesToFetch.join('-')}-n${perPage}`

  if (inFlightRequests.has(batchKey)) {
    return inFlightRequests.get(batchKey)
  }

  const runBatch = async () => {
    const pageBlocks = pagesToFetch
      .map(
        (page) => `
          p${page}: Page(page: ${page}, perPage: ${perPage}) {
            characters(sort: FAVOURITES_DESC) {
              ...CharacterFields
            }
          }
        `
      )
      .join('\n')

    const query = `
      ${CHARACTER_FIELDS_FRAGMENT}
      query {
        ${pageBlocks}
      }
    `

    try {
      const data = await runGraphQLQuery(query)
      const resultsByPage = {}

      for (const page of pagesToFetch) {
        const items = data[`p${page}`]?.characters || []
        resultsByPage[page] = items
        setCacheEntry(`characters-v3-p${page}-n${perPage}`, items)
      }
      return resultsByPage
    } catch {
      const resultsByPage = {}
      for (const page of pagesToFetch) {
        const singleQuery = `
          ${CHARACTER_FIELDS_FRAGMENT}
          query ($page: Int, $perPage: Int) {
            Page(page: $page, perPage: $perPage) {
              characters(sort: FAVOURITES_DESC) {
                ...CharacterFields
              }
            }
          }
        `
        const data = await runGraphQLQuery(singleQuery, { page, perPage })
        const items = data.Page?.characters || []
        resultsByPage[page] = items
        setCacheEntry(`characters-v3-p${page}-n${perPage}`, items)
      }
      return resultsByPage
    }
  }

  const promise = runBatch().finally(() => {
    inFlightRequests.delete(batchKey)
  })

  inFlightRequests.set(batchKey, promise)
  return promise
}

async function fetchMediaBatch(pagesToFetch, perPage = 50) {
  const batchKey = `anicard-v7-batch-${pagesToFetch.join('-')}-n${perPage}`

  if (inFlightRequests.has(batchKey)) {
    return inFlightRequests.get(batchKey)
  }

  const runBatch = async () => {
    const pageBlocks = pagesToFetch
      .map(
        (page) => `
          p${page}: Page(page: ${page}, perPage: ${perPage}) {
            media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
              ...AniCardMediaFields
            }
          }
        `
      )
      .join('\n')

    const query = `
      ${ANICARD_MEDIA_FRAGMENT}
      query {
        ${pageBlocks}
      }
    `

    try {
      const data = await runGraphQLQuery(query)
      const resultsByPage = {}

      for (const page of pagesToFetch) {
        const rawList = data[`p${page}`]?.media || []
        const normalized = rawList.map((anime, index) =>
          normalizeAniCardMedia(anime, (page - 1) * perPage + index + 1)
        )
        resultsByPage[page] = normalized
        setCacheEntry(`anicard-v7-p${page}-n${perPage}`, normalized)
      }
      return resultsByPage
    } catch {
      const resultsByPage = {}
      for (const page of pagesToFetch) {
        const singleQuery = `
          ${ANICARD_MEDIA_FRAGMENT}
          query ($page: Int, $perPage: Int) {
            Page(page: $page, perPage: $perPage) {
              media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
                ...AniCardMediaFields
              }
            }
          }
        `
        const data = await runGraphQLQuery(singleQuery, { page, perPage })
        const rawList = data.Page?.media || []
        const normalized = rawList.map((anime, index) =>
          normalizeAniCardMedia(anime, (page - 1) * perPage + index + 1)
        )
        resultsByPage[page] = normalized
        setCacheEntry(`anicard-v7-p${page}-n${perPage}`, normalized)
      }
      return resultsByPage
    }
  }

  const promise = runBatch().finally(() => {
    inFlightRequests.delete(batchKey)
  })

  inFlightRequests.set(batchKey, promise)
  return promise
}

async function fetchPopularCharactersFromApi(page = 1, perPage = 50) {
  const cached = getCacheEntry(
    `characters-v3-p${page}-n${perPage}`,
    GLOBAL_CACHE_TTL_MS,
    false
  )
  if (cached) return cached

  const results = await fetchCharactersBatch([page], perPage)
  return results[page] || []
}

async function fetchCharactersPoolFromApi(totalPages = 15) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getCacheEntry(
      `characters-v3-p${page}-n${perPage}`,
      GLOBAL_CACHE_TTL_MS,
      false
    )
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, CHAR_BATCH_SIZE)
  const batchPromises = batches.map((batch) =>
    fetchCharactersBatch(batch, perPage)
      .then((res) => {
        Object.assign(pageData, res)
      })
      .catch((err) => {
        let recoveredAll = true
        for (const page of batch) {
          const stale = getCacheEntry(
            `characters-v3-p${page}-n${perPage}`,
            GLOBAL_CACHE_TTL_MS,
            true
          )
          if (stale) {
            pageData[page] = stale
          } else {
            recoveredAll = false
          }
        }
        if (!recoveredAll) throw err
      })
  )

  await Promise.all(batchPromises)

  const allCharacters = []
  for (let page = 1; page <= totalPages; page++) {
    allCharacters.push(...(pageData[page] || []))
  }
  return allCharacters
}

async function fetchPopularAnimesFromApi(page = 1, perPage = 50) {
  const cached = getCacheEntry(
    `anicard-v7-p${page}-n${perPage}`,
    GLOBAL_CACHE_TTL_MS,
    false
  )
  if (cached) return cached

  const results = await fetchMediaBatch([page], perPage)
  return results[page] || []
}

async function fetchAniCardPoolFromApi(totalPages = 15) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getCacheEntry(
      `anicard-v7-p${page}-n${perPage}`,
      GLOBAL_CACHE_TTL_MS,
      false
    )
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, MEDIA_BATCH_SIZE)
  const batchPromises = batches.map((batch) =>
    fetchMediaBatch(batch, perPage)
      .then((res) => {
        Object.assign(pageData, res)
      })
      .catch((err) => {
        let recoveredAll = true
        for (const page of batch) {
          const stale = getCacheEntry(
            `anicard-v7-p${page}-n${perPage}`,
            GLOBAL_CACHE_TTL_MS,
            true
          )
          if (stale) {
            pageData[page] = stale
          } else {
            recoveredAll = false
          }
        }
        if (!recoveredAll) throw err
      })
  )

  await Promise.all(batchPromises)

  const uniqueMap = new Map()
  let globalIndex = 0
  for (let page = 1; page <= totalPages; page++) {
    for (const anime of pageData[page] || []) {
      globalIndex++
      if (!uniqueMap.has(anime.id)) {
        uniqueMap.set(anime.id, {
          ...anime,
          popularityRank: anime.popularityRank || globalIndex,
        })
      }
    }
  }

  return Array.from(uniqueMap.values())
}

// ======================================================
// POOLS GLOBALES (Snapshot JSON estático + fallback API)
// ======================================================

export async function fetchPopularCharacters(page = 1, perPage = 50) {
  const start = (page - 1) * perPage
  const end = start + perPage

  try {
    const snapshot = await loadStaticSnapshot('global-characters.json')
    if (Array.isArray(snapshot) && start < snapshot.length && end <= 750) {
      return snapshot.slice(start, end).map(toSimpleCharacter)
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchPopularCharactersFromApi(page, perPage)
}

export async function fetchCharactersPool(totalPages = 15) {
  const maxItems = totalPages * 50

  try {
    const snapshot = await loadStaticSnapshot('global-characters.json')
    if (Array.isArray(snapshot) && snapshot.length > 0 && maxItems <= 750) {
      return snapshot.slice(0, maxItems).map(toSimpleCharacter)
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchCharactersPoolFromApi(totalPages)
}

export async function fetchPopularAnimes(page = 1, perPage = 50) {
  const start = (page - 1) * perPage
  const end = start + perPage

  try {
    const snapshot = await loadStaticSnapshot('global-animes.json')
    if (Array.isArray(snapshot) && start < snapshot.length && end <= 750) {
      return snapshot.slice(start, end)
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchPopularAnimesFromApi(page, perPage)
}

export async function fetchAniCardPage(page = 1, perPage = 50) {
  return fetchPopularAnimes(page, perPage)
}

export async function fetchAniCardPool(totalPages = 15) {
  const maxItems = totalPages * 50

  try {
    const snapshot = await loadStaticSnapshot('global-animes.json')
    if (Array.isArray(snapshot) && snapshot.length > 0 && maxItems <= 750) {
      return snapshot.slice(0, maxItems)
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchAniCardPoolFromApi(totalPages)
}

export async function fetchHigherOrLowerPool(
  mode = 'characters',
  totalPages = 15
) {
  if (mode === 'animes') {
    const animes = await fetchAniCardPool(totalPages)
    return animes.map((item) => ({
      id: item.id,
      name: item.title.english || item.title.romaji,
      image: item.coverImage.large,
      value: item.popularity,
    }))
  }

  const characters = await fetchCharactersPool(totalPages)
  const uniqueMap = new Map()

  for (const item of characters) {
    if (uniqueMap.has(item.id)) continue
    const mainAnime = item.media?.nodes?.[0]
    uniqueMap.set(item.id, {
      id: item.id,
      name: item.name.full,
      subtitle: mainAnime
        ? mainAnime.title.english || mainAnime.title.romaji
        : null,
      image: item.image.large,
      value: item.favourites,
    })
  }

  return Array.from(uniqueMap.values())
}

// ======================================================
// PERFILES Y LISTAS DE USUARIO / MULTIJUGADOR
// ======================================================

export async function fetchUserProfile(userName) {
  const cacheKey = `user-profile-${userName.toLowerCase()}`

  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        query ($name: String) {
          User(name: $name) {
            id
            name
            avatar {
              medium
            }
          }
        }
      `

      const data = await runGraphQLQuery(query, { name: userName })
      return data.User
    },
    USER_CACHE_TTL_MS
  )
}

export async function fetchUserAniCardEntries(userName) {
  const cacheKey = `user-anicard-v7-${userName.toLowerCase()}`

  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        ${ANICARD_MEDIA_FRAGMENT}
        query ($userName: String) {
          MediaListCollection(userName: $userName, type: ANIME) {
            lists {
              entries {
                status
                media {
                  ...AniCardMediaFields
                  isAdult
                }
              }
            }
          }
        }
      `

      const data = await runGraphQLQuery(query, { userName })
      const lists = data.MediaListCollection?.lists || []

      const uniqueMap = new Map()
      for (const list of lists) {
        for (const entry of list.entries) {
          const media = entry.media
          if (!media || media.isAdult) continue

          const existing = uniqueMap.get(media.id)
          if (existing && existing.listStatus !== 'PLANNING') continue

          uniqueMap.set(
            media.id,
            normalizeAniCardMedia(media, null, entry.status)
          )
        }
      }

      return Array.from(uniqueMap.values())
    },
    USER_CACHE_TTL_MS
  )
}

export async function fetchUserAnimeEntries(userName) {
  const entries = await fetchUserAniCardEntries(userName)
  return entries.map((anime) => ({
    id: anime.id,
    name: anime.title.english || anime.title.romaji,
    image: anime.coverImage.large,
    value: anime.popularity,
    listStatus: anime.listStatus,
  }))
}

export async function fetchUserAnimeList(userName, includePlanning = true) {
  const entries = await fetchUserAnimeEntries(userName)
  const filtered = filterEntriesByPlanning(entries, includePlanning)

  if (filtered.length < 2) {
    throw new Error(
      'No hay al menos 2 animes disponibles en esta lista (prueba a activar "Plan to Watch")'
    )
  }

  return filtered
}

export async function fetchUserAniCardPool(userName, includePlanning = true) {
  const entries = await fetchUserAniCardEntries(userName)
  const filtered = filterEntriesByPlanning(entries, includePlanning)

  if (filtered.length < 2) {
    throw new Error('No hay al menos 2 animes disponibles en esta lista')
  }

  return filtered
}

export async function fetchMultiplayerSummary(
  user1Name,
  user2Name,
  includePlanning = false
) {
  const [raw1, raw2] = await Promise.all([
    fetchUserAnimeEntries(user1Name),
    fetchUserAnimeEntries(user2Name),
  ])

  const list1 = filterEntriesByPlanning(raw1, includePlanning)
  const list2 = filterEntriesByPlanning(raw2, includePlanning)
  const commonList = combinePools(list1, list2, 'common')
  const unionList = combinePools(list1, list2, 'any')

  return {
    user1Count: list1.length,
    user2Count: list2.length,
    commonCount: commonList.length,
    unionCount: unionList.length,
  }
}

export async function fetchMultiplayerAnimePool(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const [raw1, raw2] = await Promise.all([
    fetchUserAnimeEntries(user1Name),
    fetchUserAnimeEntries(user2Name),
  ])

  const list1 = filterEntriesByPlanning(raw1, includePlanning)
  const list2 = filterEntriesByPlanning(raw2, includePlanning)
  const combined = combinePools(list1, list2, combineMode)

  if (combined.length < 2) {
    throw new Error(
      combineMode === 'common'
        ? 'Tenéis menos de 2 animes en común. Prueba a activar "Plan to Watch" o cambiar a "Cualquiera".'
        : 'No hay al menos 2 animes entre ambas listas.'
    )
  }

  return combined
}

export async function fetchMultiplayerAniCardPool(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const [raw1, raw2] = await Promise.all([
    fetchUserAniCardEntries(user1Name),
    fetchUserAniCardEntries(user2Name),
  ])

  const list1 = filterEntriesByPlanning(raw1, includePlanning)
  const list2 = filterEntriesByPlanning(raw2, includePlanning)
  const combined = combinePools(list1, list2, combineMode)

  if (combined.length < 2) {
    throw new Error(
      combineMode === 'common'
        ? 'Tenéis menos de 2 animes en común. Prueba a activar "Plan to Watch" o cambiar a "Cualquiera".'
        : 'No hay al menos 2 animes entre ambas listas.'
    )
  }

  return combined
}

// ======================================================
// PERSONAJES + SEIYUU LIGEROS DE USUARIO (1 petición compartida)
// ======================================================

const SEIYUU_MEDIA_FRAGMENT = `
  fragment SeiyuuMediaFields on Media {
    id
    title {
      romaji
      english
    }
    characters(sort: FAVOURITES_DESC, page: 1, perPage: 10) {
      edges {
        node {
          id
          name {
            full
          }
          image {
            large
          }
          favourites
        }
        voiceActors(language: JAPANESE, sort: FAVOURITES_DESC) {
          id
          name {
            full
          }
          image {
            large
          }
        }
      }
    }
  }
`

async function fetchLiteMediaCharactersFromIds(animeIds, cacheKey) {
  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        ${SEIYUU_MEDIA_FRAGMENT}
        query ($ids: [Int]) {
          Page(page: 1, perPage: 35) {
            media(id_in: $ids, type: ANIME) {
              ...SeiyuuMediaFields
            }
          }
        }
      `
      const data = await runGraphQLQuery(query, { ids: animeIds })
      return data.Page?.media || []
    },
    USER_CACHE_TTL_MS
  )
}

function extractSimpleCharacterPoolFromMediaList(mediaList) {
  const uniqueMap = new Map()
  for (const media of mediaList) {
    const animeTitle = media.title.english || media.title.romaji
    for (const edge of media.characters?.edges || []) {
      const char = edge.node
      if (!char || !char.name?.full || uniqueMap.has(char.id)) continue

      uniqueMap.set(char.id, {
        id: char.id,
        name: char.name.full,
        subtitle: animeTitle,
        image: char.image.large,
        value: char.favourites || 0,
      })
    }
  }

  const normalizedPool = Array.from(uniqueMap.values())
  if (normalizedPool.length < 2) {
    throw new Error(
      'No se encontraron suficientes personajes en los animes seleccionados'
    )
  }

  return normalizedPool
}

export async function fetchUserCharactersPool(
  userName,
  includePlanning = true
) {
  const userAnimes = await fetchUserAnimeList(userName, includePlanning)
  const selectedIds = [...userAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const cacheKey = `user-chars-lite-v3-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
  const mediaList = await fetchLiteMediaCharactersFromIds(selectedIds, cacheKey)
  return extractSimpleCharacterPoolFromMediaList(mediaList)
}

export async function fetchMultiplayerCharactersPool(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const combinedAnimes = await fetchMultiplayerAnimePool(
    user1Name,
    user2Name,
    combineMode,
    includePlanning
  )
  const selectedIds = [...combinedAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const sortedPair = [user1Name.toLowerCase(), user2Name.toLowerCase()]
    .sort()
    .join('-')
  const cacheKey = `multi-chars-lite-v3-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`
  const mediaList = await fetchLiteMediaCharactersFromIds(selectedIds, cacheKey)
  return extractSimpleCharacterPoolFromMediaList(mediaList)
}

function buildSeiyuuDataset(mediaList) {
  const charMap = new Map()

  for (const media of mediaList) {
    const animeTitle = media.title.english || media.title.romaji
    const edges = media.characters?.edges || []

    for (const edge of edges) {
      const char = edge.node
      const vas = edge.voiceActors || []
      if (!char || !char.name?.full || vas.length === 0) continue

      const mainVa = vas[0]
      if (!mainVa || !mainVa.name?.full) continue

      if (!charMap.has(char.id)) {
        charMap.set(char.id, {
          id: char.id,
          name: char.name.full,
          image: char.image.large,
          animeTitle,
          primaryVa: {
            id: mainVa.id,
            name: mainVa.name.full,
            image: mainVa.image?.large || null,
          },
          vaIds: vas.map((v) => v.id),
        })
      } else {
        const existing = charMap.get(char.id)
        const merged = new Set([...existing.vaIds, ...vas.map((v) => v.id)])
        existing.vaIds = Array.from(merged)
      }
    }
  }

  const characters = Array.from(charMap.values())

  const vaGroups = new Map()
  for (const char of characters) {
    const vaId = char.primaryVa.id
    if (!vaGroups.has(vaId)) {
      vaGroups.set(vaId, [])
    }
    vaGroups.get(vaId).push(char)
  }

  const validPromptIds = []
  for (const char of characters) {
    const sameVaChars = vaGroups.get(char.primaryVa.id) || []
    const hasPartner = sameVaChars.some(
      (other) => other.id !== char.id && other.name !== char.name
    )
    if (!hasPartner) continue

    const distractorsCount = characters.filter(
      (other) =>
        other.id !== char.id &&
        !other.vaIds.some((id) => char.vaIds.includes(id))
    ).length

    if (distractorsCount >= 3) {
      validPromptIds.push(char.id)
    }
  }

  if (validPromptIds.length === 0) {
    throw new Error(
      'No hay suficientes coincidencias de actores de voz en esta lista (prueba con "Cualquiera" o "Global").'
    )
  }

  return { characters, validPromptIds }
}

async function fetchSeiyuuBatch(pagesToFetch, perPage = 50) {
  const batchKey = `seiyuu-batch-${pagesToFetch.join('-')}-n${perPage}`
  if (inFlightRequests.has(batchKey)) {
    return inFlightRequests.get(batchKey)
  }

  const runBatch = async () => {
    const pageBlocks = pagesToFetch
      .map(
        (page) => `
          p${page}: Page(page: ${page}, perPage: ${perPage}) {
            media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
              ...SeiyuuMediaFields
            }
          }
        `
      )
      .join('\n')

    const query = `
      ${SEIYUU_MEDIA_FRAGMENT}
      query {
        ${pageBlocks}
      }
    `

    const data = await runGraphQLQuery(query)
    const resultsByPage = {}
    for (const page of pagesToFetch) {
      const items = data[`p${page}`]?.media || []
      resultsByPage[page] = items
      setCacheEntry(`seiyuu-media-p${page}-n${perPage}`, items)
    }
    return resultsByPage
  }

  const promise = runBatch().finally(() => {
    inFlightRequests.delete(batchKey)
  })
  inFlightRequests.set(batchKey, promise)
  return promise
}

async function fetchSeiyuuGlobalDatasetFromApi(totalPages = 8) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getCacheEntry(
      `seiyuu-media-p${page}-n${perPage}`,
      GLOBAL_CACHE_TTL_MS,
      false
    )
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, 2)
  await Promise.all(
    batches.map((batch) =>
      fetchSeiyuuBatch(batch, perPage)
        .then((res) => {
          Object.assign(pageData, res)
        })
        .catch((err) => {
          let recoveredAll = true
          for (const page of batch) {
            const stale = getCacheEntry(
              `seiyuu-media-p${page}-n${perPage}`,
              GLOBAL_CACHE_TTL_MS,
              true
            )
            if (stale) {
              pageData[page] = stale
            } else {
              recoveredAll = false
            }
          }
          if (!recoveredAll) throw err
        })
    )
  )

  const allMedia = []
  for (let page = 1; page <= totalPages; page++) {
    allMedia.push(...(pageData[page] || []))
  }

  return buildSeiyuuDataset(allMedia)
}

export async function fetchSeiyuuGlobalDataset(totalPages = 8) {
  try {
    const snapshot = await loadStaticSnapshot('global-seiyuu.json')
    if (
      snapshot &&
      Array.isArray(snapshot.characters) &&
      Array.isArray(snapshot.validPromptIds) &&
      snapshot.validPromptIds.length > 0
    ) {
      return snapshot
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchSeiyuuGlobalDatasetFromApi(totalPages)
}

export async function fetchUserSeiyuuDataset(
  userName,
  includePlanning = true
) {
  const userAnimes = await fetchUserAnimeList(userName, includePlanning)
  const selectedIds = [...userAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const cacheKey = `user-chars-lite-v3-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
  const mediaList = await fetchLiteMediaCharactersFromIds(selectedIds, cacheKey)
  return buildSeiyuuDataset(mediaList)
}

export async function fetchMultiplayerSeiyuuDataset(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const combinedAnimes = await fetchMultiplayerAnimePool(
    user1Name,
    user2Name,
    combineMode,
    includePlanning
  )
  const selectedIds = [...combinedAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const sortedPair = [user1Name.toLowerCase(), user2Name.toLowerCase()]
    .sort()
    .join('-')
  const cacheKey = `multi-chars-lite-v3-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`
  const mediaList = await fetchLiteMediaCharactersFromIds(selectedIds, cacheKey)
  return buildSeiyuuDataset(mediaList)
}

// ======================================================
// ANIME TIMELINE (Fechas de estreno y debut de personajes)
// ======================================================

const TIMELINE_CHARACTER_FRAGMENT = `
  fragment TimelineCharacterFields on Character {
    id
    name {
      full
    }
    image {
      large
    }
    favourites
    media(type: ANIME, sort: START_DATE, page: 1, perPage: 10) {
      nodes {
        id
        format
        status
        title {
          romaji
          english
        }
        startDate {
          year
          month
          day
        }
      }
    }
  }
`

function getComparableTimestamp(dateObj) {
  if (!dateObj || !dateObj.year) return null
  const year = dateObj.year
  const month = dateObj.month || 12
  const day = dateObj.day || 31
  return year * 10000 + month * 100 + day
}

function pickEarliestAnimeDebut(mediaNodes = []) {
  const validNodes = mediaNodes.filter(
    (node) =>
      node &&
      node.startDate?.year &&
      node.status !== 'NOT_YET_RELEASED'
  )

  if (validNodes.length === 0) return null

  const storyNodes = validNodes.filter((node) => node.format !== 'MUSIC')
  const candidates = storyNodes.length > 0 ? storyNodes : validNodes

  const sorted = [...candidates].sort((a, b) => {
    const timeA = getComparableTimestamp(a.startDate)
    const timeB = getComparableTimestamp(b.startDate)
    return timeA - timeB
  })

  return sorted[0]
}

function normalizeTimelineAnimePool(animes) {
  const uniqueMap = new Map()
  for (const anime of animes) {
    if (uniqueMap.has(anime.id)) continue
    const startDate = anime.startDate?.year
      ? anime.startDate
      : anime.seasonYear
        ? { year: anime.seasonYear, month: null, day: null }
        : null

    if (!startDate?.year) continue

    uniqueMap.set(anime.id, {
      id: anime.id,
      name: anime.title.romaji || anime.title.english,
      secondaryTitle:
        anime.title.english && anime.title.english !== anime.title.romaji
          ? anime.title.english
          : null,
      image: anime.coverImage?.large || '',
      startDate,
      subtitle: anime.studios?.nodes?.[0]?.name || anime.format || 'Anime',
    })
  }

  return Array.from(uniqueMap.values())
}

function normalizeTimelineCharacters(rawCharacters) {
  const uniqueMap = new Map()
  for (const char of rawCharacters) {
    if (!char || !char.name?.full || uniqueMap.has(char.id)) continue
    const debut = pickEarliestAnimeDebut(char.media?.nodes || [])
    if (!debut || !debut.startDate?.year) continue

    uniqueMap.set(char.id, {
      id: char.id,
      name: char.name.full,
      secondaryTitle: null,
      image: char.image?.large || '',
      startDate: debut.startDate,
      subtitle: `Debut: ${debut.title?.romaji || debut.title?.english || 'Anime'}`,
    })
  }

  return Array.from(uniqueMap.values())
}

async function fetchTimelineCharactersBatch(pagesToFetch, perPage = 50) {
  const batchKey = `timeline-chars-v1-batch-${pagesToFetch.join('-')}-n${perPage}`

  if (inFlightRequests.has(batchKey)) {
    return inFlightRequests.get(batchKey)
  }

  const runBatch = async () => {
    const pageBlocks = pagesToFetch
      .map(
        (page) => `
          p${page}: Page(page: ${page}, perPage: ${perPage}) {
            characters(sort: FAVOURITES_DESC) {
              ...TimelineCharacterFields
            }
          }
        `
      )
      .join('\n')

    const query = `
      ${TIMELINE_CHARACTER_FRAGMENT}
      query {
        ${pageBlocks}
      }
    `

    try {
      const data = await runGraphQLQuery(query)
      const resultsByPage = {}

      for (const page of pagesToFetch) {
        const items = data[`p${page}`]?.characters || []
        resultsByPage[page] = items
        setCacheEntry(`timeline-chars-v1-p${page}-n${perPage}`, items)
      }
      return resultsByPage
    } catch {
      const resultsByPage = {}
      for (const page of pagesToFetch) {
        const singleQuery = `
          ${TIMELINE_CHARACTER_FRAGMENT}
          query ($page: Int, $perPage: Int) {
            Page(page: $page, perPage: $perPage) {
              characters(sort: FAVOURITES_DESC) {
                ...TimelineCharacterFields
              }
            }
          }
        `
        const data = await runGraphQLQuery(singleQuery, { page, perPage })
        const items = data.Page?.characters || []
        resultsByPage[page] = items
        setCacheEntry(`timeline-chars-v1-p${page}-n${perPage}`, items)
      }
      return resultsByPage
    }
  }

  const promise = runBatch().finally(() => {
    inFlightRequests.delete(batchKey)
  })

  inFlightRequests.set(batchKey, promise)
  return promise
}

async function fetchTimelineCharactersGlobalFromApi(totalPages = 5) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getCacheEntry(
      `timeline-chars-v1-p${page}-n${perPage}`,
      GLOBAL_CACHE_TTL_MS,
      false
    )
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, 3)
  await Promise.all(
    batches.map((batch) =>
      fetchTimelineCharactersBatch(batch, perPage)
        .then((res) => {
          Object.assign(pageData, res)
        })
        .catch((err) => {
          let recoveredAll = true
          for (const page of batch) {
            const stale = getCacheEntry(
              `timeline-chars-v1-p${page}-n${perPage}`,
              GLOBAL_CACHE_TTL_MS,
              true
            )
            if (stale) {
              pageData[page] = stale
            } else {
              recoveredAll = false
            }
          }
          if (!recoveredAll) throw err
        })
    )
  )

  const allCharacters = []
  for (let page = 1; page <= totalPages; page++) {
    allCharacters.push(...(pageData[page] || []))
  }

  return normalizeTimelineCharacters(allCharacters)
}

async function fetchTimelineCharactersFromAnimeIds(animeIds, cacheKey) {
  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        ${TIMELINE_CHARACTER_FRAGMENT}
        query ($ids: [Int]) {
          Page(page: 1, perPage: 35) {
            media(id_in: $ids, type: ANIME) {
              id
              characters(sort: FAVOURITES_DESC, page: 1, perPage: 8) {
                nodes {
                  ...TimelineCharacterFields
                }
              }
            }
          }
        }
      `

      const data = await runGraphQLQuery(query, { ids: animeIds })
      const mediaList = data.Page?.media || []
      const allChars = []

      for (const media of mediaList) {
        for (const char of media.characters?.nodes || []) {
          allChars.push(char)
        }
      }

      const normalized = normalizeTimelineCharacters(allChars)
      if (normalized.length < 10) {
        throw new Error(
          'No se encontraron suficientes personajes con fecha de debut en esta selección (necesitamos al menos 10).'
        )
      }

      return normalized
    },
    USER_CACHE_TTL_MS
  )
}

export async function fetchTimelineGlobalPool(
  mode = 'animes',
  totalPages = 15
) {
  const maxItems = totalPages * 50

  if (mode === 'characters') {
    try {
      const snapshot = await loadStaticSnapshot('global-characters.json')
      if (Array.isArray(snapshot) && snapshot.length > 0 && maxItems <= 750) {
        const timelineChars = snapshot
          .slice(0, maxItems)
          .filter((char) => char.timelineDebut?.startDate?.year)
          .map((char) => ({
            id: char.id,
            name: char.name?.full || '',
            secondaryTitle: null,
            image: char.image?.large || '',
            startDate: char.timelineDebut.startDate,
            subtitle: char.timelineDebut.subtitle,
          }))
        if (timelineChars.length >= 10) {
          return timelineChars
        }
      }
    } catch {
      // Fallback automático a AniList GraphQL
    }

    return fetchTimelineCharactersGlobalFromApi(Math.min(totalPages, 5))
  }

  const animes = await fetchAniCardPool(totalPages)
  return normalizeTimelineAnimePool(animes)
}

export async function fetchTimelineUserPool(
  userName,
  mode = 'animes',
  includePlanning = true
) {
  if (mode === 'characters') {
    const userAnimes = await fetchUserAnimeList(userName, includePlanning)
    const selectedIds = [...userAnimes]
      .sort((a, b) => b.value - a.value)
      .slice(0, 35)
      .map((anime) => anime.id)

    const cacheKey = `timeline-user-chars-v1-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
    return fetchTimelineCharactersFromAnimeIds(selectedIds, cacheKey)
  }

  const entries = await fetchUserAniCardPool(userName, includePlanning)
  const normalized = normalizeTimelineAnimePool(entries)
  if (normalized.length < 10) {
    throw new Error(
      'Se necesitan al menos 10 animes con fecha de estreno en tu lista (prueba a activar "Plan to Watch").'
    )
  }
  return normalized
}

export async function fetchTimelineMultiplayerPool(
  user1Name,
  user2Name,
  mode = 'animes',
  combineMode = 'common',
  includePlanning = false
) {
  if (mode === 'characters') {
    const combinedAnimes = await fetchMultiplayerAnimePool(
      user1Name,
      user2Name,
      combineMode,
      includePlanning
    )
    const selectedIds = [...combinedAnimes]
      .sort((a, b) => b.value - a.value)
      .slice(0, 35)
      .map((anime) => anime.id)

    const sortedPair = [user1Name.toLowerCase(), user2Name.toLowerCase()]
      .sort()
      .join('-')
    const cacheKey = `timeline-multi-chars-v1-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`
    return fetchTimelineCharactersFromAnimeIds(selectedIds, cacheKey)
  }

  const entries = await fetchMultiplayerAniCardPool(
    user1Name,
    user2Name,
    combineMode,
    includePlanning
  )
  const normalized = normalizeTimelineAnimePool(entries)
  if (normalized.length < 10) {
    throw new Error(
      'Se necesitan al menos 10 animes con fecha de estreno entre ambas listas (prueba a cambiar a "Cualquiera" o activar "Plan to Watch").'
    )
  }
  return normalized
}

// ======================================================
// EL IMPOSTOR (Dataset enriquecido de personajes)
// ======================================================

const IMPOSTOR_CHARACTER_FRAGMENT = `
  fragment ImpostorCharacterFields on Character {
    id
    name {
      full
    }
    image {
      large
    }
    favourites
    media(type: ANIME, sort: POPULARITY_DESC, page: 1, perPage: 3) {
      edges {
        characterRole
        voiceActors(language: JAPANESE, sort: FAVOURITES_DESC) {
          id
          name {
            full
          }
        }
        node {
          id
          format
          source
          startDate {
            year
          }
          title {
            romaji
            english
          }
          genres
          studios(isMain: true) {
            nodes {
              name
            }
          }
          tags {
            name
            rank
            isMediaSpoiler
          }
        }
      }
    }
  }
`

function normalizeImpostorCharacters(rawCharacters) {
  const uniqueMap = new Map()

  for (const char of rawCharacters) {
    if (!char || !char.name?.full || uniqueMap.has(char.id)) continue
    const edges = (char.media?.edges || []).filter((e) => e?.node?.id)
    if (edges.length === 0) continue

    const storyEdges = edges.filter((e) => e.node.format !== 'MUSIC')
    const primaryEdge = storyEdges[0] || edges[0]
    const primaryAnime = primaryEdge.node

    const allAnimeIds = []
    const allAnimeTitles = []
    const allStudioNames = []
    const allGenres = []
    const allTagNames = []
    const allVaIds = []
    const rolesSet = new Set()
    let debutYear = null
    let primaryVa = null

    for (const edge of edges) {
      const node = edge.node
      allAnimeIds.push(node.id)
      allAnimeTitles.push(node.title?.romaji || node.title?.english)

      const studio = node.studios?.nodes?.[0]?.name
      if (studio) allStudioNames.push(studio)

      for (const g of node.genres || []) {
        allGenres.push(g)
      }

      for (const t of node.tags || []) {
        if (!t.isMediaSpoiler && t.rank >= 65) {
          allTagNames.push(t.name)
        }
      }

      const year = node.startDate?.year
      if (year && (debutYear === null || year < debutYear)) {
        debutYear = year
      }

      if (edge.characterRole === 'MAIN' || edge.characterRole === 'SUPPORTING') {
        rolesSet.add(edge.characterRole)
      }

      for (const va of edge.voiceActors || []) {
        if (!va?.id) continue
        allVaIds.push(va.id)
        if (!primaryVa) {
          primaryVa = { id: va.id, name: va.name.full }
        }
      }
    }

    const strictRole = rolesSet.size === 1 ? Array.from(rolesSet)[0] : null
    const primaryTags = (primaryAnime.tags || [])
      .filter((t) => !t.isMediaSpoiler && t.rank >= 65)
      .map((t) => t.name)

    uniqueMap.set(char.id, {
      id: char.id,
      name: char.name.full,
      image: char.image?.large || '',
      favourites: char.favourites || 0,
      primaryAnimeId: primaryAnime.id,
      primaryAnimeTitle:
        primaryAnime.title?.romaji || primaryAnime.title?.english || 'Anime',
      primaryStudio: primaryAnime.studios?.nodes?.[0]?.name || null,
      primarySource: primaryAnime.source || null,
      primaryGenres: primaryAnime.genres || [],
      primaryTags,
      debutYear,
      primaryVa,
      strictRole,
      allAnimeIds: Array.from(new Set(allAnimeIds)),
      allAnimeTitles: Array.from(new Set(allAnimeTitles.filter(Boolean))),
      allStudioNames: Array.from(new Set(allStudioNames)),
      allGenres: Array.from(new Set(allGenres)),
      allTagNames: Array.from(new Set(allTagNames)),
      allVaIds: Array.from(new Set(allVaIds)),
    })
  }

  return Array.from(uniqueMap.values())
}

async function fetchImpostorCharactersPage(page, perPage = 45) {
  const cacheKey = `impostor-chars-v2-p${page}-n${perPage}`
  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        ${IMPOSTOR_CHARACTER_FRAGMENT}
        query ($page: Int, $perPage: Int) {
          Page(page: $page, perPage: $perPage) {
            characters(sort: FAVOURITES_DESC) {
              ...ImpostorCharacterFields
            }
          }
        }
      `
      const data = await runGraphQLQuery(query, { page, perPage })
      return normalizeImpostorCharacters(data.Page?.characters || [])
    },
    GLOBAL_CACHE_TTL_MS
  )
}

async function fetchImpostorCharactersGlobalFromApi(totalPages = 4) {
  const perPage = 45
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1)
  const pageResults = await Promise.all(
    pages.map((page) => fetchImpostorCharactersPage(page, perPage))
  )

  const uniqueMap = new Map()
  for (const list of pageResults) {
    for (const char of list) {
      if (!uniqueMap.has(char.id)) {
        uniqueMap.set(char.id, char)
      }
    }
  }
  return Array.from(uniqueMap.values())
}

export async function fetchImpostorCharactersGlobal(totalPages = 15) {
  const maxItems = totalPages * 50

  try {
    const snapshot = await loadStaticSnapshot('global-characters.json')
    if (Array.isArray(snapshot) && snapshot.length > 0 && maxItems <= 750) {
      const impostorChars = snapshot
        .slice(0, maxItems)
        .map((char) => char.impostor)
        .filter(Boolean)
      if (impostorChars.length >= 8) {
        return impostorChars
      }
    }
  } catch {
    // Fallback automático a AniList GraphQL
  }

  return fetchImpostorCharactersGlobalFromApi(Math.min(totalPages, 4))
}

async function fetchImpostorCharactersFromAnimeIds(animeIds, cacheKey) {
  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        ${IMPOSTOR_CHARACTER_FRAGMENT}
        query ($ids: [Int]) {
          Page(page: 1, perPage: 35) {
            media(id_in: $ids, type: ANIME) {
              id
              characters(sort: FAVOURITES_DESC, page: 1, perPage: 8) {
                nodes {
                  ...ImpostorCharacterFields
                }
              }
            }
          }
        }
      `

      const data = await runGraphQLQuery(query, { ids: animeIds })
      const mediaList = data.Page?.media || []
      const allRaw = []

      for (const media of mediaList) {
        for (const char of media.characters?.nodes || []) {
          allRaw.push(char)
        }
      }

      const normalized = normalizeImpostorCharacters(allRaw)
      if (normalized.length < 8) {
        throw new Error(
          'No hay suficientes personajes detallados en esta selección para jugar a El Impostor (necesitamos al menos 8).'
        )
      }

      return normalized
    },
    USER_CACHE_TTL_MS
  )
}

export async function fetchImpostorCharactersUser(
  userName,
  includePlanning = true
) {
  const userAnimes = await fetchUserAnimeList(userName, includePlanning)
  const selectedIds = [...userAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const cacheKey = `impostor-user-chars-v2-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
  return fetchImpostorCharactersFromAnimeIds(selectedIds, cacheKey)
}

export async function fetchImpostorCharactersMultiplayer(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const combinedAnimes = await fetchMultiplayerAnimePool(
    user1Name,
    user2Name,
    combineMode,
    includePlanning
  )
  const selectedIds = [...combinedAnimes]
    .sort((a, b) => b.value - a.value)
    .slice(0, 35)
    .map((anime) => anime.id)

  const sortedPair = [user1Name.toLowerCase(), user2Name.toLowerCase()]
    .sort()
    .join('-')
  const cacheKey = `multi-impostor-chars-v2-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`
  return fetchImpostorCharactersFromAnimeIds(selectedIds, cacheKey)
}

// ======================================================
// LIST DETECTIVE (Animes puntuados por un usuario)
// ======================================================

const RATED_LIST_ALLOWED_STATUSES = new Set([
  'COMPLETED',
  'CURRENT',
  'PAUSED',
  'DROPPED',
])

export async function fetchUserRatedList(username) {
  const cleanName = String(username || '').trim()
  if (!cleanName) {
    throw new Error('Debes indicar un nombre de usuario de AniList.')
  }

  const cacheKey = `user-rated-list-v1-${cleanName.toLowerCase()}`

  return cachedFetch(
    cacheKey,
    async () => {
      const query = `
        query ($userName: String) {
          MediaListCollection(userName: $userName, type: ANIME) {
            lists {
              entries {
                status
                score(format: POINT_100)
                media {
                  id
                  isAdult
                  title {
                    romaji
                    english
                  }
                  coverImage {
                    large
                    extraLarge
                  }
                  format
                  episodes
                  seasonYear
                  genres
                  averageScore
                  studios(isMain: true) {
                    nodes {
                      name
                    }
                  }
                }
              }
            }
          }
        }
      `

      const data = await runGraphQLQuery(query, { userName: cleanName })
      const lists = data.MediaListCollection?.lists || []
      const uniqueMap = new Map()

      for (const list of lists) {
        for (const entry of list.entries || []) {
          const media = entry.media
          if (!media || media.isAdult) continue
          if (!RATED_LIST_ALLOWED_STATUSES.has(entry.status)) continue

          const score = Number(entry.score) || 0
          if (score <= 0) continue

          if (uniqueMap.has(media.id)) continue

          const mainStudio = media.studios?.nodes?.[0]

          uniqueMap.set(media.id, {
            id: media.id,
            title: media.title,
            coverImage: media.coverImage,
            format: media.format || null,
            episodes: media.episodes || null,
            seasonYear: media.seasonYear || null,
            genres: media.genres || [],
            studios: {
              nodes: mainStudio ? [{ name: mainStudio.name }] : [],
            },
            averageScore: media.averageScore || null,
            status: entry.status,
            score,
            isFavorite: score >= 80,
            isOutlier: score > 0 && score <= 70,
            tier: score >= 80 ? 'favorite' : score <= 70 ? 'outlier' : 'mid',
          })
        }
      }

      return Array.from(uniqueMap.values())
    },
    USER_CACHE_TTL_MS
  )
}