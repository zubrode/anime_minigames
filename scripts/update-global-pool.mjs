import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const ANIME_PAGES = 15 // 15 * 50 = Top 750 animes
const CHAR_PAGES = 30 // 30 * 25 = Top 750 personajes (25/pág evita timeouts por complejidad)
const SEIYUU_PAGES = 8 // 8 * 50 = Top 400 animes para Seiyuu Connection
const REQUEST_GAP_MS = 1600

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUTPUT_DIR = path.resolve(__dirname, '../public/data')

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runGraphQL(query, variables = {}, attempt = 0) {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  })

  if (response.status === 429) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 30
    const waitMs = (retryAfterSec + 2) * 1000
    console.warn(`⏳ Límite 429 alcanzado. Esperando ${retryAfterSec + 2}s...`)
    await pause(waitMs)
    return runGraphQL(query, variables, attempt + 1)
  }

  const result = await response.json().catch(() => null)

  if (!response.ok || result?.errors) {
    if (attempt < 3) {
      console.warn(`⚠️ Error ${response.status} en AniList. Reintentando (${attempt + 1}/3)...`)
      await pause(3000 * (attempt + 1))
      return runGraphQL(query, variables, attempt + 1)
    }
    const apiMessage = result?.errors?.[0]?.message
    throw new Error(apiMessage || `Error HTTP ${response.status} de AniList`)
  }

  return result.data
}

// ======================================================
// 1. GLOBAL ANIMES (Top 750)
// ======================================================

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

function normalizeAniCardMedia(anime, fallbackRank) {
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
    listStatus: null,
    tags: (anime.tags || [])
      .filter((tag) => !tag.isMediaSpoiler)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 10),
  }
}

async function generateGlobalAnimes() {
  console.log(`\n📦 Descargando Top ${ANIME_PAGES * 50} animes...`)
  const query = `
    ${ANICARD_MEDIA_FRAGMENT}
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
          ...AniCardMediaFields
        }
      }
    }
  `

  const uniqueMap = new Map()
  for (let page = 1; page <= ANIME_PAGES; page++) {
    const data = await runGraphQL(query, { page, perPage: 50 })
    const rawList = data.Page?.media || []

    rawList.forEach((anime, index) => {
      if (!uniqueMap.has(anime.id)) {
        const rank = (page - 1) * 50 + index + 1
        uniqueMap.set(anime.id, normalizeAniCardMedia(anime, rank))
      }
    })

    console.log(`  ✓ Animes página ${page}/${ANIME_PAGES} (${uniqueMap.size} acumulados)`)
    await pause(REQUEST_GAP_MS)
  }

  return Array.from(uniqueMap.values())
}

// ======================================================
// 2. GLOBAL CHARACTERS UNIFICADO (Top 750)
// ======================================================

const UNIFIED_CHARACTER_FRAGMENT = `
  fragment UnifiedCharacterFields on Character {
    id
    name {
      full
    }
    image {
      large
    }
    favourites
    popularMedia: media(type: ANIME, sort: POPULARITY_DESC, page: 1, perPage: 3) {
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
    earliestMedia: media(type: ANIME, sort: START_DATE, page: 1, perPage: 10) {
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
  return dateObj.year * 10000 + (dateObj.month || 12) * 100 + (dateObj.day || 31)
}

function pickEarliestAnimeDebut(mediaNodes = []) {
  const validNodes = mediaNodes.filter(
    (node) => node && node.startDate?.year && node.status !== 'NOT_YET_RELEASED'
  )
  if (validNodes.length === 0) return null

  const storyNodes = validNodes.filter((node) => node.format !== 'MUSIC')
  const candidates = storyNodes.length > 0 ? storyNodes : validNodes

  const sorted = [...candidates].sort(
    (a, b) => getComparableTimestamp(a.startDate) - getComparableTimestamp(b.startDate)
  )
  return sorted[0]
}

function buildImpostorCharacterData(char) {
  const edges = (char.popularMedia?.edges || []).filter((e) => e?.node?.id)
  if (edges.length === 0) return null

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

    for (const g of node.genres || []) allGenres.push(g)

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

  return {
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
  }
}

function normalizeUnifiedCharacter(char) {
  const mainPopularNode = char.popularMedia?.edges?.[0]?.node || null
  const debut = pickEarliestAnimeDebut(char.earliestMedia?.nodes || [])

  return {
    id: char.id,
    name: char.name,
    image: char.image,
    favourites: char.favourites || 0,
    media: {
      nodes: mainPopularNode ? [{ title: mainPopularNode.title }] : [],
    },
    timelineDebut: debut
      ? {
          startDate: debut.startDate,
          subtitle: `Debut: ${debut.title?.romaji || debut.title?.english || 'Anime'}`,
        }
      : null,
    impostor: buildImpostorCharacterData(char),
  }
}

async function generateGlobalCharacters() {
  console.log(`\n📦 Descargando Top ${CHAR_PAGES * 25} personajes...`)
  const query = `
    ${UNIFIED_CHARACTER_FRAGMENT}
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        characters(sort: FAVOURITES_DESC) {
          ...UnifiedCharacterFields
        }
      }
    }
  `

  const uniqueMap = new Map()
  for (let page = 1; page <= CHAR_PAGES; page++) {
    const data = await runGraphQL(query, { page, perPage: 25 })
    const rawList = data.Page?.characters || []

    for (const char of rawList) {
      if (!char?.id || !char.name?.full || uniqueMap.has(char.id)) continue
      uniqueMap.set(char.id, normalizeUnifiedCharacter(char))
    }

    console.log(`  ✓ Personajes página ${page}/${CHAR_PAGES} (${uniqueMap.size} acumulados)`)
    await pause(REQUEST_GAP_MS)
  }

  return Array.from(uniqueMap.values())
}

// ======================================================
// 3. GLOBAL SEIYUU (Top 400 animes)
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
        existing.vaIds = Array.from(
          new Set([...existing.vaIds, ...vas.map((v) => v.id)])
        )
      }
    }
  }

  const characters = Array.from(charMap.values())
  const vaGroups = new Map()
  for (const char of characters) {
    const vaId = char.primaryVa.id
    if (!vaGroups.has(vaId)) vaGroups.set(vaId, [])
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

  return { characters, validPromptIds }
}

async function generateGlobalSeiyuu() {
  console.log(`\n📦 Descargando Top ${SEIYUU_PAGES * 50} animes para Seiyuu Connection...`)
  const query = `
    ${SEIYUU_MEDIA_FRAGMENT}
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
          ...SeiyuuMediaFields
        }
      }
    }
  `

  const allMedia = []
  for (let page = 1; page <= SEIYUU_PAGES; page++) {
    const data = await runGraphQL(query, { page, perPage: 50 })
    const items = data.Page?.media || []
    allMedia.push(...items)
    console.log(`  ✓ Seiyuu página ${page}/${SEIYUU_PAGES} (${allMedia.length} animes)`)
    await pause(REQUEST_GAP_MS)
  }

  return buildSeiyuuDataset(allMedia)
}

async function main() {
  const startedAt = Date.now()
  await fs.mkdir(OUTPUT_DIR, { recursive: true })

  const animes = await generateGlobalAnimes()
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'global-animes.json'),
    JSON.stringify(animes)
  )

  const characters = await generateGlobalCharacters()
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'global-characters.json'),
    JSON.stringify(characters)
  )

  const seiyuu = await generateGlobalSeiyuu()
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'global-seiyuu.json'),
    JSON.stringify(seiyuu)
  )

  const elapsedSec = Math.round((Date.now() - startedAt) / 1000)
  console.log(`\n✅ Snapshots generados en public/data/ en ${elapsedSec}s:`)
  console.log(`   - global-animes.json: ${animes.length} animes`)
  console.log(`   - global-characters.json: ${characters.length} personajes`)
  console.log(
    `   - global-seiyuu.json: ${seiyuu.characters.length} personajes (${seiyuu.validPromptIds.length} preguntas válidas)`
  )
}

main().catch((err) => {
  console.error('\n❌ Error generando los snapshots:', err.message)
  process.exit(1)
})