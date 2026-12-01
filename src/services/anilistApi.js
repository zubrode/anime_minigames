const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const CACHE_TTL_MS = 2 * 60 * 60 * 1000 // 2 horas
const STORAGE_CACHE_PREFIX = 'anilist_cache_'
const MEDIA_BATCH_SIZE = 3 // 150 animes por petición HTTP

const inFlightRequests = new Map()

function getStoredCache(key) {
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_PREFIX + key)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (Date.now() - parsed.timestamp > CACHE_TTL_MS) {
      localStorage.removeItem(STORAGE_CACHE_PREFIX + key)
      return null
    }

    return parsed.data
  } catch {
    return null
  }
}

function setStoredCache(key, data) {
  try {
    localStorage.setItem(
      STORAGE_CACHE_PREFIX + key,
      JSON.stringify({ timestamp: Date.now(), data })
    )
  } catch {
    // Si localStorage estuviera lleno, continuamos sin guardar en disco
  }
}

export function clearAniListCache() {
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

async function cachedFetch(cacheKey, fetcherFn) {
  const cached = getStoredCache(cacheKey)
  if (cached) {
    return cached
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const promise = fetcherFn()
    .then((data) => {
      setStoredCache(cacheKey, data)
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

async function runGraphQLQuery(query, variables = {}) {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  })

  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After')
    const waitText = retryAfter
      ? `Espera unos ${retryAfter} segundos`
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

function chunkArray(list, chunkSize) {
  const chunks = []
  for (let i = 0; i < list.length; i += chunkSize) {
    chunks.push(list.slice(i, i + chunkSize))
  }
  return chunks
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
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
      .slice(0, 5),
  }
}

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
        setStoredCache(`characters-v3-p${page}-n${perPage}`, items)
      }
      return resultsByPage
    } catch {
      // Respaldo página a página si la API rechazara el lote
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
        setStoredCache(`characters-v3-p${page}-n${perPage}`, items)
        await pause(120)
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
  const batchKey = `anicard-v5-batch-${pagesToFetch.join('-')}-n${perPage}`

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
        setStoredCache(`anicard-v5-p${page}-n${perPage}`, normalized)
      }
      return resultsByPage
    } catch {
      // Respaldo página a página si el lote fuese demasiado pesado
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
        setStoredCache(`anicard-v5-p${page}-n${perPage}`, normalized)
        await pause(120)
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

export async function fetchPopularCharacters(page = 1, perPage = 50) {
  const cached = getStoredCache(`characters-v3-p${page}-n${perPage}`)
  if (cached) return cached

  const results = await fetchCharactersBatch([page], perPage)
  return results[page] || []
}

export async function fetchCharactersPool(totalPages = 6) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getStoredCache(`characters-v3-p${page}-n${perPage}`)
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, MEDIA_BATCH_SIZE)
  for (let i = 0; i < batches.length; i++) {
    const batchResult = await fetchCharactersBatch(batches[i], perPage)
    Object.assign(pageData, batchResult)
    if (i < batches.length - 1) {
      await pause(120)
    }
  }

  const allCharacters = []
  for (let page = 1; page <= totalPages; page++) {
    allCharacters.push(...(pageData[page] || []))
  }
  return allCharacters
}

export async function fetchPopularAnimes(page = 1, perPage = 50) {
  const cached = getStoredCache(`anicard-v5-p${page}-n${perPage}`)
  if (cached) return cached

  const results = await fetchMediaBatch([page], perPage)
  return results[page] || []
}

export async function fetchAniCardPage(page = 1, perPage = 50) {
  return fetchPopularAnimes(page, perPage)
}

export async function fetchAniCardPool(totalPages = 6) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getStoredCache(`anicard-v5-p${page}-n${perPage}`)
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, MEDIA_BATCH_SIZE)
  for (let i = 0; i < batches.length; i++) {
    const batchResult = await fetchMediaBatch(batches[i], perPage)
    Object.assign(pageData, batchResult)
    if (i < batches.length - 1) {
      await pause(120)
    }
  }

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

export async function fetchHigherOrLowerPool(mode = 'characters', totalPages = 6) {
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

export async function fetchUserProfile(userName) {
  const cacheKey = `user-profile-${userName.toLowerCase()}`

  return cachedFetch(cacheKey, async () => {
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
  })
}

export async function fetchUserAniCardEntries(userName) {
  const cacheKey = `user-anicard-v5-${userName.toLowerCase()}`

  return cachedFetch(cacheKey, async () => {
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
  })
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
    throw new Error(
      'No hay al menos 2 animes disponibles en esta lista'
    )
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

async function fetchCharactersFromAnimeIds(animeIds, cacheKey) {
  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($ids: [Int]) {
        Page(page: 1, perPage: 35) {
          media(id_in: $ids, type: ANIME) {
            id
            title {
              romaji
              english
            }
            characters(sort: FAVOURITES_DESC, page: 1, perPage: 8) {
              nodes {
                id
                name {
                  full
                }
                image {
                  large
                }
                favourites
              }
            }
          }
        }
      }
    `

    const data = await runGraphQLQuery(query, { ids: animeIds })
    const mediaList = data.Page?.media || []

    const uniqueMap = new Map()
    for (const media of mediaList) {
      const animeTitle = media.title.english || media.title.romaji
      const nodes = media.characters?.nodes || []

      for (const char of nodes) {
        if (!char || !char.name?.full || uniqueMap.has(char.id)) continue

        uniqueMap.set(char.id, {
          id: char.id,
          name: char.name.full,
          subtitle: animeTitle,
          image: char.image.large,
          value: char.favourites,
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
  })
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

  const cacheKey = `user-chars-v2-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
  return fetchCharactersFromAnimeIds(selectedIds, cacheKey)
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
  const cacheKey = `multi-chars-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`

  return fetchCharactersFromAnimeIds(selectedIds, cacheKey)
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
      setStoredCache(`seiyuu-media-p${page}-n${perPage}`, items)
    }
    return resultsByPage
  }

  const promise = runBatch().finally(() => {
    inFlightRequests.delete(batchKey)
  })
  inFlightRequests.set(batchKey, promise)
  return promise
}

async function fetchSeiyuuFromAnimeIds(animeIds, cacheKey) {
  const mediaList = await cachedFetch(cacheKey, async () => {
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
  })

  return buildSeiyuuDataset(mediaList)
}

export async function fetchSeiyuuGlobalDataset(totalPages = 3) {
  const perPage = 50
  const pageData = {}
  const missingPages = []

  for (let page = 1; page <= totalPages; page++) {
    const cached = getStoredCache(`seiyuu-media-p${page}-n${perPage}`)
    if (cached) {
      pageData[page] = cached
    } else {
      missingPages.push(page)
    }
  }

  const batches = chunkArray(missingPages, 2)
  for (let i = 0; i < batches.length; i++) {
    const batchResult = await fetchSeiyuuBatch(batches[i], perPage)
    Object.assign(pageData, batchResult)
    if (i < batches.length - 1) {
      await pause(120)
    }
  }

  const allMedia = []
  for (let page = 1; page <= totalPages; page++) {
    allMedia.push(...(pageData[page] || []))
  }

  return buildSeiyuuDataset(allMedia)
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

  const cacheKey = `user-seiyuu-${userName.toLowerCase()}-${includePlanning ? 'all' : 'watched'}`
  return fetchSeiyuuFromAnimeIds(selectedIds, cacheKey)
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
  const cacheKey = `multi-seiyuu-${sortedPair}-${combineMode}-${includePlanning ? 'all' : 'watched'}`

  return fetchSeiyuuFromAnimeIds(selectedIds, cacheKey)
}