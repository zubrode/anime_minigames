import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const ANIMECHAN_V1_BASE = 'https://api.animechan.io/v1'
const ANIMECHAN_FALLBACK_BASE = 'https://animechan.xyz/api'
const TMDB_API_BASE = 'https://api.themoviedb.org/3'
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w780'

const ANIME_PAGES = 15 // 15 * 50 = Top 750 animes
const CHAR_PAGES = 30 // 30 * 25 = Top 750 personajes (25/pág evita timeouts por complejidad)
const SEIYUU_PAGES = 8 // 8 * 50 = Top 400 animes para Seiyuu Connection
const QUOTES_TOP_ANIMES = 250
const FRAMES_TOP_ANIMES = 250
const EXTRA_TARGET_USERS = ['bluefox284', 'mzubiriar']

const REQUEST_GAP_MS = 1600
const ANIMECHAN_GAP_MS = 2200
const TMDB_GAP_MS = 160
const MIN_QUOTE_LENGTH = 25
const MAX_QUOTE_LENGTH = 240

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUTPUT_DIR = path.resolve(__dirname, '../public/data')
const QUOTES_FILE = path.join(OUTPUT_DIR, 'global-quotes.json')
const QUOTES_PROGRESS_FILE = path.join(OUTPUT_DIR, '.quotes-progress.json')
const FRAMES_FILE = path.join(OUTPUT_DIR, 'global-frames.json')
const FRAMES_PROGRESS_FILE = path.join(OUTPUT_DIR, '.frames-progress.json')

const QUOTES_ONLY =
  process.argv.includes('--quotes') || process.argv.includes('--quotes-only')
const WITH_QUOTES = process.argv.includes('--with-quotes')
const FRAMES_ONLY =
  process.argv.includes('--frames') || process.argv.includes('--frames-only')
const WITH_FRAMES = process.argv.includes('--with-frames')
const CLEAN_FRAMES_ONLY = process.argv.includes('--clean-frames')
const RESUME_PROGRESS = process.argv.includes('--resume')
const ENRICH_QUOTES = process.argv.includes('--enrich')

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function loadLocalEnv() {
  for (const fileName of ['.env.local', '.env']) {
    try {
      const envPath = path.resolve(__dirname, '..', fileName)
      const content = await fs.readFile(envPath, 'utf8')
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim()
        if (!line || line.startsWith('#')) continue
        const eqIndex = line.indexOf('=')
        if (eqIndex <= 0) continue
        const key = line.slice(0, eqIndex).trim()
        let value = line.slice(eqIndex + 1).trim()
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1)
        }
        if (!(key in process.env)) {
          process.env[key] = value
        }
      }
    } catch {
      // Archivo opcional
    }
  }
}

async function readJsonIfExists(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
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
    console.warn(
      `⏳ Límite 429 alcanzado en AniList. Esperando ${retryAfterSec + 2}s...`
    )
    await pause(waitMs)
    return runGraphQL(query, variables, attempt + 1)
  }

  const result = await response.json().catch(() => null)

  if (!response.ok || result?.errors) {
    if (attempt < 3) {
      console.warn(
        `⚠️ Error ${response.status} en AniList. Reintentando (${attempt + 1}/3)...`
      )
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
    status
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
    status: anime.status || null,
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

    console.log(
      `  ✓ Animes página ${page}/${ANIME_PAGES} (${uniqueMap.size} acumulados)`
    )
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

    console.log(
      `  ✓ Personajes página ${page}/${CHAR_PAGES} (${uniqueMap.size} acumulados)`
    )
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
  console.log(
    `\n📦 Descargando Top ${SEIYUU_PAGES * 50} animes para Seiyuu Connection...`
  )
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
    console.log(
      `  ✓ Seiyuu página ${page}/${SEIYUU_PAGES} (${allMedia.length} animes)`
    )
    await pause(REQUEST_GAP_MS)
  }

  return buildSeiyuuDataset(allMedia)
}

// ======================================================
// UTILIDADES COMPARTIDAS (Texto + Listas de Usuarios)
// ======================================================

function normalizeTextKey(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fetchUserAnimeListExtended(userName) {
  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: ANIME) {
        lists {
          entries {
            media {
              id
              status
              isAdult
              format
              episodes
              seasonYear
              startDate {
                year
                month
                day
              }
              title {
                romaji
                english
              }
              synonyms
              coverImage {
                large
              }
            }
          }
        }
      }
    }
  `

  const data = await runGraphQL(query, { userName })
  const lists = data.MediaListCollection?.lists || []
  const items = []

  for (const list of lists) {
    for (const entry of list.entries || []) {
      const media = entry?.media
      if (!media || media.isAdult) continue
      items.push({
        id: media.id,
        status: media.status || null,
        format: media.format || null,
        episodes: media.episodes || null,
        seasonYear: media.seasonYear || null,
        startDate: media.startDate || null,
        title: media.title,
        synonyms: (media.synonyms || []).slice(0, 6),
        coverImage: media.coverImage,
      })
    }
  }

  return items
}

async function buildMergedAnimeTargetPool(animes, topLimit) {
  const targetMap = new Map()
  for (const anime of animes.slice(0, topLimit)) {
    if (anime?.id && !targetMap.has(anime.id)) {
      targetMap.set(anime.id, anime)
    }
  }

  for (const userName of EXTRA_TARGET_USERS) {
    try {
      const userList = await fetchUserAnimeListExtended(userName)
      let added = 0
      for (const anime of userList) {
        if (!targetMap.has(anime.id)) {
          targetMap.set(anime.id, anime)
          added++
        }
      }
      console.log(
        `  ✓ Lista @${userName}: ${userList.length} animes (+${added} nuevos al pool)`
      )
      await pause(REQUEST_GAP_MS)
    } catch (err) {
      console.warn(
        `  ⚠️ No se pudo cargar la lista de @${userName}: ${err.message}`
      )
    }
  }

  return Array.from(targetMap.values())
}

function buildCandidateTitles(anime) {
  const candidates = []
  const rawList = [anime.title?.english, anime.title?.romaji]

  for (const t of rawList) {
    if (!t || typeof t !== 'string') continue
    const clean = t.trim()
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean)
    }
  }

  for (const base of [...candidates]) {
    const stripped = base
      .replace(/\s*:\s*(Season\s+\d+|Part\s+\d+|Final Season.*)$/i, '')
      .replace(/\s+(2nd|3rd|\d+th)\s+Season$/i, '')
      .replace(/\s+Season\s+\d+$/i, '')
      .replace(/\s+Part\s+\d+$/i, '')
      .trim()
    if (stripped.length >= 4 && !candidates.includes(stripped)) {
      candidates.push(stripped)
    }
  }

  return candidates
}

// ======================================================
// 4. GLOBAL QUOTES (Animechan + AniList Top 250 + Listas)
// ======================================================

function getSortedTokenVariants(str) {
  const variants = new Set()
  const normal = normalizeTextKey(str)
  if (normal) {
    variants.add(normal.split(' ').filter(Boolean).sort().join(' '))
  }

  const hyphenCollapsed = normalizeTextKey(String(str || '').replace(/-/g, ''))
  if (hyphenCollapsed) {
    variants.add(hyphenCollapsed.split(' ').filter(Boolean).sort().join(' '))
  }

  return Array.from(variants)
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

function isValidAniListAvatar(url) {
  return Boolean(url && !url.endsWith('/default.jpg'))
}

function buildGlobalCharacterLookup(globalCharacters = []) {
  const byExact = new Map()
  const bySorted = new Map()

  for (const char of globalCharacters) {
    const fullName = char?.name?.full
    if (!fullName) continue

    const image = isValidAniListAvatar(char.image?.large)
      ? char.image.large
      : null

    const entry = {
      id: char.id,
      name: fullName,
      image,
      animeIds: new Set(char.impostor?.allAnimeIds || []),
    }

    const exactKey = normalizeTextKey(fullName)
    if (exactKey) {
      if (!byExact.has(exactKey)) byExact.set(exactKey, [])
      byExact.get(exactKey).push(entry)
    }

    for (const sortedKey of getSortedTokenVariants(fullName)) {
      if (!bySorted.has(sortedKey)) bySorted.set(sortedKey, [])
      bySorted.get(sortedKey).push(entry)
    }
  }

  return { byExact, bySorted }
}

function chunkArray(list, size) {
  const chunks = []
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size))
  }
  return chunks
}

async function fetchCharactersByAnimeIds(animeIds) {
  const uniqueIds = Array.from(new Set(animeIds.filter(Boolean)))
  const animeCastMap = new Map()
  if (uniqueIds.length === 0) return animeCastMap

  const query = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 25) {
        media(id_in: $ids, type: ANIME) {
          id
          characters(sort: FAVOURITES_DESC, page: 1, perPage: 25) {
            nodes {
              id
              name {
                full
                alternative
              }
              image {
                large
              }
            }
          }
        }
      }
    }
  `

  const chunks = chunkArray(uniqueIds, 25)
  console.log(
    `  🔎 Indexando reparto en AniList para ${uniqueIds.length} animes (${chunks.length} lotes)...`
  )

  for (let idx = 0; idx < chunks.length; idx++) {
    try {
      const data = await runGraphQL(query, { ids: chunks[idx] })
      for (const media of data.Page?.media || []) {
        const nodes = (media.characters?.nodes || []).map((c) => ({
          id: c.id,
          fullName: c.name?.full || '',
          alternatives: c.name?.alternative || [],
          image: isValidAniListAvatar(c.image?.large) ? c.image.large : null,
        }))
        animeCastMap.set(media.id, nodes)
      }
    } catch (err) {
      console.warn(
        `  ⚠️ No se pudo cargar el reparto del lote ${idx + 1}/${chunks.length}: ${err.message}`
      )
    }

    if (idx + 1 < chunks.length) {
      await pause(REQUEST_GAP_MS)
    }
  }

  return animeCastMap
}

function matchCharacterInAnimeCast(castList, characterName) {
  if (!Array.isArray(castList) || castList.length === 0) return null

  const targetNorm = normalizeTextKey(characterName)
  const targetSortedVariants = new Set(getSortedTokenVariants(characterName))
  const targetTokens = targetNorm.split(' ').filter((t) => t.length > 3)

  for (const c of castList) {
    const names = [c.fullName, ...c.alternatives].filter(Boolean)
    for (const n of names) {
      if (normalizeTextKey(n) === targetNorm) {
        return { id: c.id, image: c.image }
      }
    }
  }

  for (const c of castList) {
    const names = [c.fullName, ...c.alternatives].filter(Boolean)
    for (const n of names) {
      const variants = getSortedTokenVariants(n)
      if (variants.some((v) => targetSortedVariants.has(v))) {
        return { id: c.id, image: c.image }
      }
    }
  }

  if (targetTokens.length > 0) {
    const partialMatches = castList.filter((c) => {
      const allText = [c.fullName, ...c.alternatives]
        .map(normalizeTextKey)
        .join(' ')
      const castTokens = new Set(allText.split(' ').filter(Boolean))
      return targetTokens.some((tok) => castTokens.has(tok))
    })

    if (partialMatches.length === 1) {
      return { id: partialMatches[0].id, image: partialMatches[0].image }
    }
  }

  return null
}

function findBestCharacterMatch({
  characterName,
  animeId,
  globalLookup,
  animeCastMap,
}) {
  const animeCast = animeCastMap?.get(animeId)
  const castMatch = matchCharacterInAnimeCast(animeCast, characterName)
  if (castMatch) return castMatch

  const exactKey = normalizeTextKey(characterName)
  const exactCandidates = globalLookup.byExact.get(exactKey)
  if (exactCandidates && exactCandidates.length > 0) {
    const sameAnime = exactCandidates.find((c) => c.animeIds.has(animeId))
    return sameAnime || exactCandidates[0]
  }

  for (const sortedKey of getSortedTokenVariants(characterName)) {
    const sortedCandidates = globalLookup.bySorted.get(sortedKey)
    if (sortedCandidates && sortedCandidates.length > 0) {
      const sameAnime = sortedCandidates.find((c) => c.animeIds.has(animeId))
      return sameAnime || sortedCandidates[0]
    }
  }

  return null
}

async function enrichExistingQuotesFile({ characters }) {
  const existingQuotes = await readJsonIfExists(QUOTES_FILE)
  if (!Array.isArray(existingQuotes) || existingQuotes.length === 0) {
    console.log('⚠️ No existe global-quotes.json o está vacío todavía.')
    return []
  }

  const missingAnimeIds = Array.from(
    new Set(
      existingQuotes
        .filter((q) => !q.characterImage || !q.characterId)
        .map((q) => q.animeId)
        .filter(Boolean)
    )
  )

  if (missingAnimeIds.length === 0) {
    console.log('✅ Todas las citas ya tienen personaje e imagen enlazados.')
    return existingQuotes
  }

  const globalLookup = buildGlobalCharacterLookup(characters)
  const animeCastMap = await fetchCharactersByAnimeIds(missingAnimeIds)

  let newlyMatchedImages = 0
  const enriched = existingQuotes.map((q) => {
    if (q.characterImage && q.characterId) return q

    const match = findBestCharacterMatch({
      characterName: q.characterName,
      animeId: q.animeId,
      globalLookup,
      animeCastMap,
    })

    if (!match) return q

    const nextImage = q.characterImage || match.image || null
    if (!q.characterImage && nextImage) {
      newlyMatchedImages++
    }

    return {
      ...q,
      characterId: q.characterId || match.id || null,
      characterImage: nextImage,
    }
  })

  await fs.writeFile(QUOTES_FILE, JSON.stringify(enriched))
  console.log(
    `✅ Citas enriquecidas en global-quotes.json: +${newlyMatchedImages} fotos nuevas de personaje añadidas.`
  )
  return enriched
}

function isMatchingAnimeTitle(returnedTitle, targetAnime) {
  const ret = normalizeTextKey(returnedTitle)
  if (!ret) return true

  const targetTitles = [
    targetAnime.title?.english,
    targetAnime.title?.romaji,
    ...(targetAnime.synonyms || []),
  ]
    .map(normalizeTextKey)
    .filter(Boolean)

  for (const t of targetTitles) {
    if (ret === t) return true
    if (t.length >= 5 && (ret.includes(t) || t.includes(ret))) return true
  }

  const retTokens = new Set(ret.split(' ').filter((w) => w.length > 2))
  for (const t of targetTitles) {
    const tTokens = t.split(' ').filter((w) => w.length > 2)
    if (tTokens.length === 0) continue
    const matches = tTokens.filter((w) => retTokens.has(w)).length
    if (matches / tTokens.length >= 0.6) return true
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
      const charName = (
        typeof item.character === 'string'
          ? item.character
          : item.character?.name || ''
      ).trim()
      const animeName = (
        typeof item.anime === 'string' ? item.anime : item.anime?.name || ''
      ).trim()

      if (!quoteText || !charName) return null
      return {
        quoteText,
        characterName: charName,
        animeName,
      }
    })
    .filter(Boolean)
}

async function fetchAnimechanEndpoint(url, attempt = 0) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    },
  })

  if (response.status === 429) {
    if (attempt >= 3) {
      throw new Error('RATE_LIMIT_EXHAUSTED')
    }

    const retryAfterSec = Number(response.headers.get('Retry-After')) || 0
    const resetHeader = Number(response.headers.get('X-RateLimit-Reset')) || 0
    const resetSec =
      resetHeader > 1000000000
        ? Math.max(5, Math.ceil(resetHeader - Date.now() / 1000))
        : resetHeader

    const waitSec = Math.min(
      180,
      Math.max(retryAfterSec, resetSec, 20 * (attempt + 1))
    )
    console.warn(
      `  ⏳ Animechan 429 en ${url}. Esperando ${waitSec}s (intento ${attempt + 1}/3)...`
    )
    await pause((waitSec + 2) * 1000)
    return fetchAnimechanEndpoint(url, attempt + 1)
  }

  if (response.status === 404) {
    return []
  }

  if (!response.ok) {
    if (attempt < 2 && response.status >= 500) {
      await pause(3000 * (attempt + 1))
      return fetchAnimechanEndpoint(url, attempt + 1)
    }
    throw new Error(`HTTP ${response.status}`)
  }

  const json = await response.json().catch(() => null)
  return normalizeAnimechanPayload(json)
}

async function fetchQuotesForTitle(title) {
  const encoded = encodeURIComponent(title)

  try {
    const v1Quotes = await fetchAnimechanEndpoint(
      `${ANIMECHAN_V1_BASE}/quotes?anime=${encoded}`
    )
    if (v1Quotes.length > 0) return v1Quotes
  } catch (err) {
    if (err.message === 'RATE_LIMIT_EXHAUSTED') throw err
  }

  try {
    const fallbackQuotes = await fetchAnimechanEndpoint(
      `${ANIMECHAN_FALLBACK_BASE}/quotes/anime?title=${encoded}`
    )
    if (fallbackQuotes.length > 0) return fallbackQuotes
  } catch (err) {
    if (err.message === 'RATE_LIMIT_EXHAUSTED') throw err
  }

  return []
}

async function generateGlobalQuotes({ animes, characters, resume = false }) {
  console.log('\n💬 Generando snapshot de citas (global-quotes.json)...')

  const targetAnimes = await buildMergedAnimeTargetPool(
    animes,
    QUOTES_TOP_ANIMES
  )
  const globalLookup = buildGlobalCharacterLookup(characters)

  let processedIds = new Set()
  const quotesByDedupKey = new Map()

  if (resume) {
    const progress = await readJsonIfExists(QUOTES_PROGRESS_FILE)
    const existingQuotes = await readJsonIfExists(QUOTES_FILE)
    if (Array.isArray(progress?.processedIds)) {
      processedIds = new Set(progress.processedIds)
    }
    if (Array.isArray(existingQuotes)) {
      for (const q of existingQuotes) {
        const key = `${normalizeTextKey(q.quote)}::${normalizeTextKey(q.characterName)}`
        quotesByDedupKey.set(key, q)
      }
    }
    console.log(
      `  ↻ Reanudando desde progreso: ${processedIds.size}/${targetAnimes.length} animes procesados, ${quotesByDedupKey.size} citas guardadas.`
    )
  }

  const animeIdsNeedingCast = new Set(
    targetAnimes.filter((a) => !processedIds.has(a.id)).map((a) => a.id)
  )
  for (const q of quotesByDedupKey.values()) {
    if ((!q.characterImage || !q.characterId) && q.animeId) {
      animeIdsNeedingCast.add(q.animeId)
    }
  }
  const animeCastMap = await fetchCharactersByAnimeIds(
    Array.from(animeIdsNeedingCast)
  )

  for (const [key, q] of quotesByDedupKey.entries()) {
    if (q.characterImage && q.characterId) continue
    const match = findBestCharacterMatch({
      characterName: q.characterName,
      animeId: q.animeId,
      globalLookup,
      animeCastMap,
    })
    if (match) {
      quotesByDedupKey.set(key, {
        ...q,
        characterId: q.characterId || match.id || null,
        characterImage: q.characterImage || match.image || null,
      })
    }
  }

  let nextQuoteIndex = quotesByDedupKey.size + 1

  for (let i = 0; i < targetAnimes.length; i++) {
    const anime = targetAnimes[i]
    if (processedIds.has(anime.id)) continue

    const titlesToTry = buildCandidateTitles(anime).slice(0, 2)
    let fetchedQuotes = []

    try {
      for (const title of titlesToTry) {
        fetchedQuotes = await fetchQuotesForTitle(title)
        await pause(ANIMECHAN_GAP_MS)
        if (fetchedQuotes.length > 0) break
      }
    } catch (err) {
      if (err.message === 'RATE_LIMIT_EXHAUSTED') {
        await fs.writeFile(
          QUOTES_FILE,
          JSON.stringify(Array.from(quotesByDedupKey.values()))
        )
        await fs.writeFile(
          QUOTES_PROGRESS_FILE,
          JSON.stringify({ processedIds: Array.from(processedIds) })
        )
        console.warn(
          `\n⚠️ Límite de Animechan persistente. Progreso guardado (${processedIds.size}/${targetAnimes.length}). Ejecuta "npm run update:quotes -- --resume" más tarde.`
        )
        return Array.from(quotesByDedupKey.values())
      }
      console.warn(
        `  ⚠️ Error consultando "${anime.title?.romaji}": ${err.message}`
      )
    }

    let acceptedCount = 0
    for (const raw of fetchedQuotes) {
      if (
        raw.quoteText.length < MIN_QUOTE_LENGTH ||
        raw.quoteText.length > MAX_QUOTE_LENGTH
      ) {
        continue
      }

      if (raw.animeName && !isMatchingAnimeTitle(raw.animeName, anime)) {
        continue
      }

      const censoredQuote = censorCharacterNameInQuote(
        raw.quoteText,
        raw.characterName
      )
      if (censoredQuote.length < MIN_QUOTE_LENGTH) continue

      const dedupKey = `${normalizeTextKey(censoredQuote)}::${normalizeTextKey(raw.characterName)}`
      if (quotesByDedupKey.has(dedupKey)) continue

      const matchedChar = findBestCharacterMatch({
        characterName: raw.characterName,
        animeId: anime.id,
        globalLookup,
        animeCastMap,
      })

      quotesByDedupKey.set(dedupKey, {
        id: `q-${nextQuoteIndex++}`,
        quote: censoredQuote,
        animeId: anime.id,
        animeTitle: anime.title?.english || anime.title?.romaji || raw.animeName,
        animeCover: anime.coverImage?.large || null,
        characterId: matchedChar?.id || null,
        characterName: raw.characterName,
        characterImage: matchedChar?.image || null,
      })
      acceptedCount++
    }

    processedIds.add(anime.id)

    if ((i + 1) % 10 === 0 || acceptedCount > 0) {
      console.log(
        `  [${i + 1}/${targetAnimes.length}] ${anime.title?.romaji} -> +${acceptedCount} citas (total: ${quotesByDedupKey.size})`
      )
    }

    if (processedIds.size % 15 === 0) {
      await fs.writeFile(
        QUOTES_FILE,
        JSON.stringify(Array.from(quotesByDedupKey.values()))
      )
      await fs.writeFile(
        QUOTES_PROGRESS_FILE,
        JSON.stringify({ processedIds: Array.from(processedIds) })
      )
    }
  }

  const finalQuotes = Array.from(quotesByDedupKey.values())
  await fs.writeFile(QUOTES_FILE, JSON.stringify(finalQuotes))
  await fs.unlink(QUOTES_PROGRESS_FILE).catch(() => {})

  return finalQuotes
}

// ======================================================
// 5. GLOBAL FRAMES (TMDB + AniList Top 250 + Listas)
// ======================================================

async function enrichAnimesWithReleaseStatus(animes) {
  const missingIds = Array.from(
    new Set(
      animes
        .filter((a) => a?.id && !a.status)
        .map((a) => a.id)
    )
  )

  if (missingIds.length === 0) return animes

  const statusMap = new Map()
  const query = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 50) {
        media(id_in: $ids, type: ANIME) {
          id
          status
          seasonYear
          startDate {
            year
            month
            day
          }
        }
      }
    }
  `

  const chunks = chunkArray(missingIds, 50)
  console.log(
    `  🔎 Comprobando estado de estreno en AniList para ${missingIds.length} animes (${chunks.length} lotes)...`
  )

  for (let idx = 0; idx < chunks.length; idx++) {
    try {
      const data = await runGraphQL(query, { ids: chunks[idx] })
      for (const media of data.Page?.media || []) {
        statusMap.set(media.id, {
          status: media.status || null,
          seasonYear: media.seasonYear || null,
          startDate: media.startDate || null,
        })
      }
    } catch (err) {
      console.warn(
        `  ⚠️ No se pudo comprobar estado del lote ${idx + 1}/${chunks.length}: ${err.message}`
      )
    }
    if (idx + 1 < chunks.length) {
      await pause(REQUEST_GAP_MS)
    }
  }

  return animes.map((anime) => {
    const info = statusMap.get(anime.id)
    if (!info) return anime
    return {
      ...anime,
      status: anime.status || info.status,
      seasonYear: anime.seasonYear || info.seasonYear,
      startDate: anime.startDate?.year ? anime.startDate : info.startDate,
    }
  })
}

function isAnimeUnreleased(anime, nowDate = new Date()) {
  if (!anime) return true

  if (
    anime.status === 'NOT_YET_RELEASED' ||
    anime.status === 'CANCELLED'
  ) {
    return true
  }

  const year = anime.startDate?.year || anime.seasonYear
  if (!year) return true

  const currentYear = nowDate.getFullYear()
  const currentMonth = nowDate.getMonth() + 1
  const currentDay = nowDate.getDate()

  if (year > currentYear) return true

  if (year === currentYear && anime.startDate?.month) {
    if (anime.startDate.month > currentMonth) return true
    if (
      anime.startDate.month === currentMonth &&
      anime.startDate.day &&
      anime.startDate.day > currentDay
    ) {
      return true
    }
  }

  return false
}

function isEpisodeAired(episode, todayIso) {
  if (!episode?.still_path) return false
  if (!episode.air_date) return true
  return episode.air_date <= todayIso
}

async function cleanExistingFramesFile() {
  const existingFrames = await readJsonIfExists(FRAMES_FILE)
  if (!Array.isArray(existingFrames) || existingFrames.length === 0) {
    console.log('⚠️ No existe global-frames.json o está vacío.')
    return []
  }

  const nonCuratedStubs = existingFrames
    .filter((item) => item?.anilistId && item.curated !== true)
    .map((item) => ({ id: item.anilistId }))

  const checked = await enrichAnimesWithReleaseStatus(nonCuratedStubs)
  const nowDate = new Date()
  const unreleasedIds = new Set()

  for (const anime of checked) {
    if (isAnimeUnreleased(anime, nowDate)) {
      unreleasedIds.add(anime.id)
    }
  }

  const cleaned = existingFrames.filter(
    (item) => item.curated === true || !unreleasedIds.has(item.anilistId)
  )

  const removedCount = existingFrames.length - cleaned.length
  await fs.writeFile(FRAMES_FILE, JSON.stringify(cleaned))
  console.log(
    `✅ global-frames.json limpiado: -${removedCount} animes no estrenados eliminados (${cleaned.length} restantes).`
  )
  return cleaned
}

function buildTmdbImageUrl(filePath) {
  if (!filePath) return null
  const clean = filePath.startsWith('/') ? filePath : `/${filePath}`
  return `${TMDB_IMAGE_BASE}${clean}`
}

async function tmdbFetch(endpointPath, params = {}, apiKey, attempt = 0) {
  const isBearerToken = apiKey.startsWith('eyJ')
  const url = new URL(`${TMDB_API_BASE}${endpointPath}`)

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v))
    }
  }
  if (!isBearerToken) {
    url.searchParams.set('api_key', apiKey)
  }

  const headers = { Accept: 'application/json' }
  if (isBearerToken) {
    headers.Authorization = `Bearer ${apiKey}`
  }

  const response = await fetch(url.toString(), { headers })

  if (response.status === 429) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 5
    if (attempt < 3) {
      await pause((retryAfterSec + 1) * 1000)
      return tmdbFetch(endpointPath, params, apiKey, attempt + 1)
    }
    throw new Error('TMDB rate limit alcanzado')
  }

  if (response.status === 404) {
    return null
  }

  if (response.status === 401) {
    throw new Error('TMDB_API_KEY inválida o sin permisos (401)')
  }

  if (!response.ok) {
    if (attempt < 2 && response.status >= 500) {
      await pause(1500 * (attempt + 1))
      return tmdbFetch(endpointPath, params, apiKey, attempt + 1)
    }
    throw new Error(`TMDB HTTP ${response.status}`)
  }

  return response.json().catch(() => null)
}

function scoreTmdbCandidate(candidate, anime, mediaType) {
  const candidateTitles = [
    candidate.name,
    candidate.original_name,
    candidate.title,
    candidate.original_title,
  ]
    .map(normalizeTextKey)
    .filter(Boolean)

  const targetTitles = [
    anime.title?.english,
    anime.title?.romaji,
    ...(anime.synonyms || []),
    ...buildCandidateTitles(anime),
  ]
    .map(normalizeTextKey)
    .filter(Boolean)

  let titleScore = 0
  for (const target of targetTitles) {
    const targetTokens = target.split(' ').filter((w) => w.length > 1)
    for (const cand of candidateTitles) {
      if (cand === target) {
        titleScore = Math.max(titleScore, 110)
      } else if (
        target.length >= 5 &&
        cand.length >= 5 &&
        (cand.includes(target) || target.includes(cand))
      ) {
        titleScore = Math.max(titleScore, 60)
      } else if (targetTokens.length > 0) {
        const candTokens = new Set(cand.split(' ').filter((w) => w.length > 1))
        const matches = targetTokens.filter((w) => candTokens.has(w)).length
        const ratio = matches / Math.max(targetTokens.length, candTokens.size || 1)
        if (ratio >= 0.5) {
          titleScore = Math.max(titleScore, Math.round(ratio * 55))
        }
      }
    }
  }

  if (titleScore < 35) return -1

  let totalScore = titleScore
  const genres = candidate.genre_ids || []
  if (genres.includes(16)) {
    totalScore += 50
  } else if (genres.length > 0) {
    totalScore -= 60
  }

  if (
    candidate.original_language === 'ja' ||
    candidate.origin_country?.includes('JP')
  ) {
    totalScore += 30
  }

  const animeYear = anime.startDate?.year || anime.seasonYear
  const rawDate =
    mediaType === 'movie' ? candidate.release_date : candidate.first_air_date
  const candYear = rawDate ? Number(rawDate.slice(0, 4)) : null

  if (animeYear && candYear) {
    const diff = Math.abs(animeYear - candYear)
    if (diff === 0) {
      totalScore += 30
    } else if (diff <= 1) {
      totalScore += 20
    } else if (mediaType === 'tv' && candYear < animeYear) {
      // Las secuelas en TMDB cuelgan de la serie principal (fecha de estreno anterior)
      totalScore += 5
    } else if (candYear > animeYear + 2) {
      totalScore -= 25
    }
  }

  return totalScore
}

async function searchBestTmdbMatch(anime, apiKey) {
  const isMovie = anime.format === 'MOVIE'
  const primaryType = isMovie ? 'movie' : 'tv'
  const titles = buildCandidateTitles(anime).slice(0, 4)
  const animeYear = anime.startDate?.year || anime.seasonYear

  let best = null

  for (const queryTitle of titles) {
    const searchData = await tmdbFetch(
      `/search/${primaryType}`,
      {
        query: queryTitle,
        include_adult: false,
        language: 'en-US',
        ...(isMovie && animeYear ? { year: animeYear } : {}),
      },
      apiKey
    )
    await pause(TMDB_GAP_MS)

    const results = searchData?.results || []
    for (const cand of results) {
      const score = scoreTmdbCandidate(cand, anime, primaryType)
      if (score > (best?.score ?? -1)) {
        best = { item: cand, mediaType: primaryType, score }
      }
    }

    if (best && best.score >= 165) break
  }

  if (!best && isMovie && animeYear) {
    for (const queryTitle of titles.slice(0, 2)) {
      const searchData = await tmdbFetch(
        '/search/movie',
        { query: queryTitle, include_adult: false, language: 'en-US' },
        apiKey
      )
      await pause(TMDB_GAP_MS)
      for (const cand of searchData?.results || []) {
        const score = scoreTmdbCandidate(cand, anime, 'movie')
        if (score > (best?.score ?? -1)) {
          best = { item: cand, mediaType: 'movie', score }
        }
      }
    }
  }

  if (!best && (anime.format === 'OVA' || anime.format === 'SPECIAL')) {
    for (const queryTitle of titles.slice(0, 2)) {
      const searchData = await tmdbFetch(
        '/search/movie',
        { query: queryTitle, include_adult: false, language: 'en-US' },
        apiKey
      )
      await pause(TMDB_GAP_MS)
      for (const cand of searchData?.results || []) {
        const score = scoreTmdbCandidate(cand, anime, 'movie')
        if (score > (best?.score ?? -1)) {
          best = { item: cand, mediaType: 'movie', score }
        }
      }
    }
  }

  if (!best || best.score < 70) return null
  return best
}

function detectSeasonHintFromTitle(anime) {
  const combined = `${anime.title?.english || ''} ${anime.title?.romaji || ''}`
  const seasonMatch =
    combined.match(/(?:Season|Part)\s*(\d+)/i) ||
    combined.match(/\b(\d+)(?:nd|rd|th)\s+Season\b/i)
  if (seasonMatch) {
    const parsed = Number(seasonMatch[1])
    if (parsed >= 1 && parsed <= 20) return parsed
  }
  return null
}

function pickBestSeasonNumber(tvDetails, anime) {
  const seasons = (tvDetails?.seasons || []).filter(
    (s) => s.season_number >= 1 && (s.episode_count || 0) > 0
  )
  if (seasons.length === 0) return 1

  const hintNumber = detectSeasonHintFromTitle(anime)
  const animeYear = anime.startDate?.year || anime.seasonYear

  if (hintNumber) {
    const exactHint = seasons.find((s) => s.season_number === hintNumber)
    if (exactHint) {
      const hintYear = exactHint.air_date ? Number(exactHint.air_date.slice(0, 4)) : null
      if (!animeYear || !hintYear || Math.abs(animeYear - hintYear) <= 2) {
        return exactHint.season_number
      }
    }
  }

  if (animeYear) {
    let closestSeason = null
    let smallestDiff = Infinity
    for (const s of seasons) {
      if (!s.air_date) continue
      const sYear = Number(s.air_date.slice(0, 4))
      const diff = Math.abs(animeYear - sYear)
      if (diff < smallestDiff) {
        smallestDiff = diff
        closestSeason = s
      }
    }
    if (closestSeason && smallestDiff <= 1) {
      return closestSeason.season_number
    }
  }

  const season1 = seasons.find((s) => s.season_number === 1)
  return season1 ? 1 : seasons[0].season_number
}

function sortCleanBackdropsAsc(backdrops = []) {
  return backdrops
    .filter((b) => b?.file_path && b.iso_639_1 === null)
    .sort((a, b) => {
      const scoreA = (a.vote_count || 0) * 2 + (a.vote_average || 0)
      const scoreB = (b.vote_count || 0) * 2 + (b.vote_average || 0)
      return scoreA - scoreB
    })
}

async function selectFiveFramesForMovie(movieId, apiKey) {
  const imagesData = await tmdbFetch(`/movie/${movieId}/images`, {}, apiKey)
  await pause(TMDB_GAP_MS)

  const cleanBackdrops = sortCleanBackdropsAsc(imagesData?.backdrops || [])
  const uniquePaths = []
  const seen = new Set()

  for (const b of cleanBackdrops) {
    if (!seen.has(b.file_path)) {
      seen.add(b.file_path)
      uniquePaths.push(b.file_path)
    }
  }

  if (uniquePaths.length < 5) return null

  const n = uniquePaths.length
  const pickedIndices = new Set([
    0,
    Math.min(1, n - 4),
    Math.floor((n - 1) * 0.45),
    Math.floor((n - 1) * 0.72),
    n - 1,
  ])

  for (let idx = 0; idx < n && pickedIndices.size < 5; idx++) {
    pickedIndices.add(idx)
  }

  return Array.from(pickedIndices)
    .sort((a, b) => a - b)
    .slice(0, 5)
    .map((idx) => buildTmdbImageUrl(uniquePaths[idx]))
}

async function selectFiveFramesForTv(
  tvId,
  anime,
  apiKey,
  tvDetailsCache,
  todayIso
) {
  let tvDetails = tvDetailsCache.get(tvId)
  if (!tvDetails) {
    tvDetails = await tmdbFetch(`/tv/${tvId}`, { language: 'en-US' }, apiKey)
    await pause(TMDB_GAP_MS)
    if (!tvDetails) return null
    tvDetailsCache.set(tvId, tvDetails)
  }

  const seasonNumber = pickBestSeasonNumber(tvDetails, anime)
  let seasonData = await tmdbFetch(
    `/tv/${tvId}/season/${seasonNumber}`,
    { language: 'en-US' },
    apiKey
  )
  await pause(TMDB_GAP_MS)

  if (
    (!seasonData ||
      !(seasonData.episodes || []).some((e) => isEpisodeAired(e, todayIso))) &&
    seasonNumber !== 1
  ) {
    seasonData = await tmdbFetch(
      `/tv/${tvId}/season/1`,
      { language: 'en-US' },
      apiKey
    )
    await pause(TMDB_GAP_MS)
  }

  const episodes = (seasonData?.episodes || []).filter((e) =>
    isEpisodeAired(e, todayIso)
  )
  const imagesData = await tmdbFetch(`/tv/${tvId}/images`, {}, apiKey)
  await pause(TMDB_GAP_MS)

  const cleanBackdropsAsc = sortCleanBackdropsAsc(imagesData?.backdrops || [])
  const usedPaths = new Set()

  const takeUnique = (candidates) => {
    for (const pathItem of candidates) {
      if (pathItem && !usedPaths.has(pathItem)) {
        usedPaths.add(pathItem)
        return pathItem
      }
    }
    return null
  }

  let ep1BestPath = null
  const usedSeason = seasonData?.season_number || seasonNumber
  const ep1 = episodes.find((e) => e.episode_number === 1)
  if (ep1) {
    const ep1Images = await tmdbFetch(
      `/tv/${tvId}/season/${usedSeason}/episode/1/images`,
      {},
      apiKey
    )
    await pause(TMDB_GAP_MS)

    const ep1Stills = [...(ep1Images?.stills || [])]
      .filter((s) => s?.file_path)
      .sort((a, b) => {
        const sA = (a.vote_average || 0) * 10 + (a.vote_count || 0)
        const sB = (b.vote_average || 0) * 10 + (b.vote_count || 0)
        return sB - sA
      })
    ep1BestPath = ep1Stills[0]?.file_path || ep1.still_path
  } else if (cleanBackdropsAsc.length > 0) {
    ep1BestPath = cleanBackdropsAsc[cleanBackdropsAsc.length - 1].file_path
  }

  const frame5Path = takeUnique([
    ep1BestPath,
    cleanBackdropsAsc[cleanBackdropsAsc.length - 1]?.file_path,
    episodes[0]?.still_path,
  ])

  const midLateEps = episodes
    .filter((e) => e.episode_number >= 6 && e.episode_number <= 12)
    .concat(episodes.filter((e) => e.episode_number > 12))
  const midLateCandidates = [
    ...midLateEps.map((e) => e.still_path),
    ...cleanBackdropsAsc
      .slice(0, Math.max(0, cleanBackdropsAsc.length - 1))
      .map((b) => b.file_path),
  ]

  const earlyEps = episodes.filter(
    (e) => e.episode_number >= 2 && e.episode_number <= 4
  )
  const earlyCandidates = [
    ...earlyEps.map((e) => e.still_path),
    ...episodes.filter((e) => e.episode_number === 5).map((e) => e.still_path),
  ]

  const fallbackAll = [
    ...episodes.slice().reverse().map((e) => e.still_path),
    ...cleanBackdropsAsc.map((b) => b.file_path),
  ]

  const frame1Path = takeUnique([...midLateCandidates, ...fallbackAll])
  const frame2Path = takeUnique([...midLateCandidates, ...fallbackAll])
  const frame3Path = takeUnique([...earlyCandidates, ...fallbackAll])
  const frame4Path = takeUnique([...earlyCandidates, ...fallbackAll])

  const ordered = [
    frame1Path,
    frame2Path,
    frame3Path,
    frame4Path,
    frame5Path,
  ].filter(Boolean)
  if (ordered.length < 5) return null

  return ordered.map(buildTmdbImageUrl)
}

async function generateGlobalFrames({ animes, resume = false }) {
  const apiKey = process.env.TMDB_API_KEY?.trim()
  if (!apiKey) {
    throw new Error(
      'Falta TMDB_API_KEY en el entorno o en .env.local. Añádela para generar global-frames.json.'
    )
  }

  console.log('\n🎬 Generando snapshot de AniFramed (global-frames.json)...')

  const rawTargetPool = await buildMergedAnimeTargetPool(
    animes,
    FRAMES_TOP_ANIMES
  )
  const enrichedPool = await enrichAnimesWithReleaseStatus(rawTargetPool)

  const nowDate = new Date()
  const todayIso = nowDate.toISOString().slice(0, 10)
  const unreleasedIds = new Set()
  const targetAnimes = []

  for (const anime of enrichedPool) {
    if (isAnimeUnreleased(anime, nowDate)) {
      unreleasedIds.add(anime.id)
    } else {
      targetAnimes.push(anime)
    }
  }

  if (unreleasedIds.size > 0) {
    console.log(
      `  🚫 Descartados ${unreleasedIds.size} animes aún no estrenados o sin fecha de estreno.`
    )
  }

  const existingFrames = await readJsonIfExists(FRAMES_FILE)
  const curatedMap = new Map()
  const generatedMap = new Map()
  let removedFromExisting = 0

  if (Array.isArray(existingFrames)) {
    for (const item of existingFrames) {
      if (
        !item?.anilistId ||
        !Array.isArray(item.frames) ||
        item.frames.length < 5
      ) {
        continue
      }
      if (item.curated === true) {
        curatedMap.set(item.anilistId, item)
      } else if (resume) {
        if (unreleasedIds.has(item.anilistId)) {
          removedFromExisting++
        } else {
          generatedMap.set(item.anilistId, item)
        }
      }
    }
  }

  if (curatedMap.size > 0) {
    console.log(
      `  🔒 Se conservarán intactos ${curatedMap.size} animes con "curated": true.`
    )
  }

  const buildCombinedOutput = () => {
    const finalMap = new Map()
    for (const [id, entry] of generatedMap.entries()) {
      finalMap.set(id, entry)
    }
    for (const [id, entry] of curatedMap.entries()) {
      finalMap.set(id, entry)
    }
    return Array.from(finalMap.values())
  }

  if (resume && removedFromExisting > 0) {
    await fs.writeFile(FRAMES_FILE, JSON.stringify(buildCombinedOutput()))
    console.log(
      `  💾 Eliminados ${removedFromExisting} animes no estrenados ya presentes en global-frames.json.`
    )
  }

  let processedIds = new Set(curatedMap.keys())
  if (resume) {
    const progress = await readJsonIfExists(FRAMES_PROGRESS_FILE)
    if (Array.isArray(progress?.processedIds)) {
      for (const id of progress.processedIds) {
        processedIds.add(id)
      }
    }
    console.log(
      `  ↻ Reanudando desde progreso: ${processedIds.size}/${targetAnimes.length} animes procesados, ${generatedMap.size + curatedMap.size} con frames.`
    )
  }

  const tvDetailsCache = new Map()
  let addedThisRun = 0
  let skippedNoMatch = 0

  for (let i = 0; i < targetAnimes.length; i++) {
    const anime = targetAnimes[i]
    if (curatedMap.has(anime.id) || processedIds.has(anime.id)) continue

    try {
      const match = await searchBestTmdbMatch(anime, apiKey)
      if (!match) {
        skippedNoMatch++
        processedIds.add(anime.id)
        continue
      }

      const frames =
        match.mediaType === 'movie'
          ? await selectFiveFramesForMovie(match.item.id, apiKey)
          : await selectFiveFramesForTv(
              match.item.id,
              anime,
              apiKey,
              tvDetailsCache,
              todayIso
            )

      if (!frames || frames.length < 5) {
        skippedNoMatch++
        processedIds.add(anime.id)
        continue
      }

      generatedMap.set(anime.id, {
        anilistId: anime.id,
        title: anime.title?.english || anime.title?.romaji,
        titleObj: anime.title,
        synonyms: (anime.synonyms || []).slice(0, 6),
        coverImage: anime.coverImage?.large || null,
        frames,
        curated: false,
      })
      addedThisRun++
      processedIds.add(anime.id)

      console.log(
        `  [${i + 1}/${targetAnimes.length}] ✓ ${anime.title?.romaji} (${match.mediaType})`
      )
    } catch (err) {
      if (err.message.includes('401')) {
        throw err
      }
      console.warn(
        `  [${i + 1}/${targetAnimes.length}] ⚠️ Error con "${anime.title?.romaji}": ${err.message}`
      )
      processedIds.add(anime.id)
    }

    if ((i + 1) % 15 === 0) {
      await fs.writeFile(FRAMES_FILE, JSON.stringify(buildCombinedOutput()))
      await fs.writeFile(
        FRAMES_PROGRESS_FILE,
        JSON.stringify({ processedIds: Array.from(processedIds) })
      )
    }
  }

  const finalFrames = buildCombinedOutput()
  await fs.writeFile(FRAMES_FILE, JSON.stringify(finalFrames))
  await fs.unlink(FRAMES_PROGRESS_FILE).catch(() => {})

  console.log(
    `  🎬 Completado: +${addedThisRun} nuevos, ${curatedMap.size} curados intactos, ${skippedNoMatch} sin suficientes frames en TMDB, ${unreleasedIds.size} no estrenados descartados.`
  )
  return finalFrames
}

// ======================================================
// MAIN
// ======================================================

async function ensureGlobalAnimesFile() {
  let animes = await readJsonIfExists(path.join(OUTPUT_DIR, 'global-animes.json'))
  if (!Array.isArray(animes) || animes.length === 0) {
    animes = await generateGlobalAnimes()
    await fs.writeFile(
      path.join(OUTPUT_DIR, 'global-animes.json'),
      JSON.stringify(animes)
    )
  }
  return animes
}

async function main() {
  await loadLocalEnv()
  const startedAt = Date.now()
  await fs.mkdir(OUTPUT_DIR, { recursive: true })

  if (ENRICH_QUOTES) {
    const characters =
      (await readJsonIfExists(path.join(OUTPUT_DIR, 'global-characters.json'))) ||
      []
    await enrichExistingQuotesFile({ characters })
    return
  }

  if (CLEAN_FRAMES_ONLY) {
    await cleanExistingFramesFile()
    return
  }

  if (FRAMES_ONLY) {
    const animes = await ensureGlobalAnimesFile()
    const frames = await generateGlobalFrames({
      animes,
      resume: RESUME_PROGRESS,
    })
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000)
    console.log(
      `\n✅ Snapshot de AniFramed generado en ${elapsedSec}s: global-frames.json (${frames.length} animes)`
    )
    return
  }

  if (QUOTES_ONLY) {
    const animes = await ensureGlobalAnimesFile()

    let characters = await readJsonIfExists(
      path.join(OUTPUT_DIR, 'global-characters.json')
    )
    if (!Array.isArray(characters) || characters.length === 0) {
      characters = await generateGlobalCharacters()
      await fs.writeFile(
        path.join(OUTPUT_DIR, 'global-characters.json'),
        JSON.stringify(characters)
      )
    }

    const quotes = await generateGlobalQuotes({
      animes,
      characters,
      resume: RESUME_PROGRESS,
    })
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000)
    console.log(
      `\n✅ Snapshot de citas generado en ${elapsedSec}s: global-quotes.json (${quotes.length} citas)`
    )
    return
  }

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

  let quotes = null
  if (WITH_QUOTES) {
    quotes = await generateGlobalQuotes({
      animes,
      characters,
      resume: RESUME_PROGRESS,
    })
  }

  let frames = null
  if (WITH_FRAMES) {
    frames = await generateGlobalFrames({
      animes,
      resume: RESUME_PROGRESS,
    })
  }

  const elapsedSec = Math.round((Date.now() - startedAt) / 1000)
  console.log(`\n✅ Snapshots generados en public/data/ en ${elapsedSec}s:`)
  console.log(`   - global-animes.json: ${animes.length} animes`)
  console.log(`   - global-characters.json: ${characters.length} personajes`)
  console.log(
    `   - global-seiyuu.json: ${seiyuu.characters.length} personajes (${seiyuu.validPromptIds.length} preguntas válidas)`
  )
  if (quotes) {
    console.log(`   - global-quotes.json: ${quotes.length} citas`)
  } else {
    console.log(
      `   💡 Ejecuta "npm run update:quotes" para actualizar también global-quotes.json.`
    )
  }
  if (frames) {
    console.log(`   - global-frames.json: ${frames.length} animes`)
  } else {
    console.log(
      `   💡 Ejecuta "npm run update:frames" para actualizar también global-frames.json.`
    )
  }
}

main().catch((err) => {
  console.error('\n❌ Error generando los snapshots:', err.message)
  process.exit(1)
})