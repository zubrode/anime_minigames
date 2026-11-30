const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutos
const STORAGE_CACHE_PREFIX = 'anilist_cache_'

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

  return {
    id: anime.id,
    title: anime.title,
    synonyms: anime.synonyms || [],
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
    studios: anime.studios,
    listStatus,
    tags: (anime.tags || [])
      .filter((tag) => !tag.isMediaSpoiler)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 5),
  }
}

export async function fetchPopularCharacters(page = 1, perPage = 50) {
  const cacheKey = `characters-v2-p${page}-n${perPage}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          characters(sort: FAVOURITES_DESC) {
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
        }
      }
    `

    const data = await runGraphQLQuery(query, { page, perPage })
    return data.Page.characters
  })
}

export async function fetchPopularAnimes(page = 1, perPage = 50) {
  const cacheKey = `animes-p${page}-n${perPage}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
            id
            title {
              romaji
              english
            }
            coverImage {
              large
            }
            popularity
          }
        }
      }
    `

    const data = await runGraphQLQuery(query, { page, perPage })
    return data.Page.media
  })
}

export async function fetchHigherOrLowerPool(mode = 'characters', totalPages = 4) {
  const requests = []
  for (let page = 1; page <= totalPages; page++) {
    if (mode === 'animes') {
      requests.push(fetchPopularAnimes(page, 50))
    } else {
      requests.push(fetchPopularCharacters(page, 50))
    }
  }

  const pages = await Promise.all(requests)
  const rawItems = pages.flat()

  const uniqueMap = new Map()
  for (const item of rawItems) {
    if (mode === 'animes') {
      uniqueMap.set(item.id, {
        id: item.id,
        name: item.title.english || item.title.romaji,
        image: item.coverImage.large,
        value: item.popularity,
      })
    } else {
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

export async function fetchUserAnimeEntries(userName) {
  const cacheKey = `user-animes-v2-${userName.toLowerCase()}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($userName: String) {
        MediaListCollection(userName: $userName, type: ANIME) {
          lists {
            entries {
              status
              media {
                id
                isAdult
                title {
                  romaji
                  english
                }
                coverImage {
                  large
                }
                popularity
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

        uniqueMap.set(media.id, {
          id: media.id,
          name: media.title.english || media.title.romaji,
          image: media.coverImage.large,
          value: media.popularity,
          listStatus: entry.status,
        })
      }
    }

    return Array.from(uniqueMap.values())
  })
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

export async function fetchAniCardPage(page = 1, perPage = 50) {
  const cacheKey = `anicard-v4-p${page}-n${perPage}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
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
        }
      }
    `

    const data = await runGraphQLQuery(query, { page, perPage })
    return data.Page.media.map((anime, index) =>
      normalizeAniCardMedia(anime, (page - 1) * perPage + index + 1)
    )
  })
}

export async function fetchAniCardPool(totalPages = 4) {
  const requests = []
  for (let page = 1; page <= totalPages; page++) {
    requests.push(fetchAniCardPage(page, 50))
  }

  const pages = await Promise.all(requests)
  const rawList = pages.flat()

  const uniqueMap = new Map()
  rawList.forEach((anime, index) => {
    if (!uniqueMap.has(anime.id)) {
      uniqueMap.set(anime.id, {
        ...anime,
        popularityRank: anime.popularityRank || index + 1,
      })
    }
  })

  return Array.from(uniqueMap.values())
}

export async function fetchUserAniCardEntries(userName) {
  const cacheKey = `user-anicard-v4-${userName.toLowerCase()}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($userName: String) {
        MediaListCollection(userName: $userName, type: ANIME) {
          lists {
            entries {
              status
              media {
                id
                isAdult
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

export async function fetchUserAniCardPool(userName, includePlanning = true) {
  const entries = await fetchUserAniCardEntries(userName)
  const filtered = filterEntriesByPlanning(entries, includePlanning)

  if (filtered.length < 2) {
    throw new Error(
      'No hay al menos 2 animes disponibles en esta lista para jugar a AniCard'
    )
  }

  return filtered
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

async function fetchSeiyuuGlobalPage(page = 1, perPage = 50) {
  const cacheKey = `seiyuu-media-p${page}-n${perPage}`

  return cachedFetch(cacheKey, async () => {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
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
        }
      }
    `

    const data = await runGraphQLQuery(query, { page, perPage })
    return data.Page.media
  })
}

async function fetchSeiyuuFromAnimeIds(animeIds, cacheKey) {
  const mediaList = await cachedFetch(cacheKey, async () => {
    const query = `
      query ($ids: [Int]) {
        Page(page: 1, perPage: 35) {
          media(id_in: $ids, type: ANIME) {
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
        }
      }
    `

    const data = await runGraphQLQuery(query, { ids: animeIds })
    return data.Page?.media || []
  })

  return buildSeiyuuDataset(mediaList)
}

export async function fetchSeiyuuGlobalDataset(totalPages = 2) {
  const requests = []
  for (let page = 1; page <= totalPages; page++) {
    requests.push(fetchSeiyuuGlobalPage(page, 50))
  }

  const pages = await Promise.all(requests)
  return buildSeiyuuDataset(pages.flat())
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