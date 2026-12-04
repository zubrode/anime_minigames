import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from './anilistApi'

const memoryCache = new Map()
const inFlightRequests = new Map()
const preloadedImages = new Set()

async function loadFramesSnapshot() {
  const cacheKey = 'static-snapshot-global-frames'
  const cached = memoryCache.get(cacheKey)
  if (cached) return cached

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/global-frames.json`

  const promise = fetch(url, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(
          `No se pudo cargar el snapshot de AniFramed (${response.status}). Ejecuta "npm run update:frames" para generarlo.`
        )
      }
      const data = await response.json()
      const validEntries = Array.isArray(data)
        ? data.filter(
            (item) =>
              item?.anilistId &&
              Array.isArray(item.frames) &&
              item.frames.length >= 5
          )
        : []

      memoryCache.set(cacheKey, validEntries)
      inFlightRequests.delete(cacheKey)
      return validEntries
    })
    .catch((err) => {
      inFlightRequests.delete(cacheKey)
      throw err
    })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

export function preloadFrameImage(url) {
  if (!url || typeof Image === 'undefined' || preloadedImages.has(url)) return
  preloadedImages.add(url)
  const img = new Image()
  img.referrerPolicy = 'no-referrer'
  img.src = url
}

function toSearchCatalogItem(frameEntry, fallbackMedia = null) {
  const fallbackTitle = frameEntry.title || 'Anime'
  const titleObj = fallbackMedia?.title ||
    frameEntry.titleObj || {
      romaji: fallbackTitle,
      english: fallbackTitle,
    }

  const coverUrl =
    fallbackMedia?.coverImage?.large || frameEntry.coverImage || ''

  return {
    id: frameEntry.anilistId,
    title: titleObj,
    synonyms: fallbackMedia?.synonyms || frameEntry.synonyms || [],
    coverImage: {
      large: coverUrl,
    },
  }
}

function buildSessionData(roundsPool, baseMediaList) {
  const searchMap = new Map()

  for (const media of baseMediaList) {
    if (!media?.id) continue
    searchMap.set(media.id, {
      id: media.id,
      title: media.title,
      synonyms: media.synonyms || [],
      coverImage: media.coverImage || { large: '' },
    })
  }

  const enrichedRounds = roundsPool.map((entry) => {
    const existingMedia = searchMap.get(entry.anilistId) || null
    const catalogItem = toSearchCatalogItem(entry, existingMedia)
    if (!existingMedia) {
      searchMap.set(entry.anilistId, catalogItem)
    }

    return {
      anilistId: entry.anilistId,
      title:
        catalogItem.title?.english ||
        catalogItem.title?.romaji ||
        entry.title ||
        'Anime',
      secondaryTitle:
        catalogItem.title?.english &&
        catalogItem.title?.romaji &&
        catalogItem.title.english !== catalogItem.title.romaji
          ? catalogItem.title.romaji
          : null,
      coverImage: catalogItem.coverImage?.large || '',
      frames: entry.frames.slice(0, 5),
      curated: Boolean(entry.curated),
    }
  })

  return {
    roundsPool: enrichedRounds,
    searchCatalog: Array.from(searchMap.values()),
    searchById: searchMap,
  }
}

export async function fetchGlobalAniFramedSession() {
  const [framesSnapshot, globalAnimes] = await Promise.all([
    loadFramesSnapshot(),
    fetchAniCardPool(15).catch(() => []),
  ])

  if (framesSnapshot.length < 2) {
    throw new Error(
      'No hay suficientes animes en global-frames.json. Ejecuta "npm run update:frames".'
    )
  }

  return buildSessionData(framesSnapshot, globalAnimes)
}

export async function fetchUserAniFramedSession(
  userName,
  includePlanning = true
) {
  const [framesSnapshot, userAnimes] = await Promise.all([
    loadFramesSnapshot(),
    fetchUserAniCardPool(userName, includePlanning),
  ])

  const allowedIds = new Set(userAnimes.map((anime) => anime.id))
  const filteredFrames = framesSnapshot.filter((entry) =>
    allowedIds.has(entry.anilistId)
  )

  if (filteredFrames.length < 2) {
    throw new Error(
      'Hay menos de 2 animes con fotogramas disponibles en esta lista (prueba a activar "Plan to Watch" o jugar en modo Global).'
    )
  }

  return buildSessionData(filteredFrames, userAnimes)
}

export async function fetchMultiplayerAniFramedSession(
  user1Name,
  user2Name,
  combineMode = 'common',
  includePlanning = false
) {
  const [framesSnapshot, multiAnimes] = await Promise.all([
    loadFramesSnapshot(),
    fetchMultiplayerAniCardPool(
      user1Name,
      user2Name,
      combineMode,
      includePlanning
    ),
  ])

  const allowedIds = new Set(multiAnimes.map((anime) => anime.id))
  const filteredFrames = framesSnapshot.filter((entry) =>
    allowedIds.has(entry.anilistId)
  )

  if (filteredFrames.length < 2) {
    throw new Error(
      combineMode === 'common'
        ? 'Tenéis menos de 2 animes en común con fotogramas disponibles. Prueba con "Cualquiera" o activa "Plan to Watch".'
        : 'Hay menos de 2 animes con fotogramas disponibles entre ambas listas.'
    )
  }

  return buildSessionData(filteredFrames, multiAnimes)
}