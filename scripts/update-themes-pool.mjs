// scripts/update-themes-pool.mjs

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const ANIMETHEMES_REST_URL = 'https://api.animethemes.moe/anime'
const ANIMETHEMES_GRAPHQL_URL = 'https://graphql.animethemes.moe/'
const VIDEO_CDN_BASE = 'https://v.animethemes.moe/'
const AUDIO_CDN_BASE = 'https://a.animethemes.moe/'

const TARGET_USERS = ['bluefox284', 'mzubiriar']
const TOP_GLOBAL_LIMIT = 250
const ANILIST_GAP_MS = 1400
const ANIMETHEMES_GAP_MS = 950
const REST_BATCH_SIZE = 15

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../public/data')
const GLOBAL_ANIMES_PATH = path.join(DATA_DIR, 'global-animes.json')
const OUTPUT_THEMES_PATH = path.join(DATA_DIR, 'global-themes.json')

const RESUME_MODE = process.argv.includes('--resume')

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runAniListGraphQL(query, variables = {}, attempt = 0) {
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
    console.warn(`⏳ AniList 429. Esperando ${retryAfterSec + 2}s...`)
    await pause((retryAfterSec + 2) * 1000)
    return runAniListGraphQL(query, variables, attempt + 1)
  }

  const result = await response.json().catch(() => null)
  if (!response.ok || result?.errors) {
    if (attempt < 3) {
      await pause(2500 * (attempt + 1))
      return runAniListGraphQL(query, variables, attempt + 1)
    }
    const msg = result?.errors?.[0]?.message
    throw new Error(msg || `Error HTTP ${response.status} de AniList`)
  }

  return result.data
}

async function runAnimeThemesRest(paramsObj, attempt = 0) {
  const url = new URL(ANIMETHEMES_REST_URL)
  for (const [key, val] of Object.entries(paramsObj)) {
    url.searchParams.set(key, val)
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'User-Agent': BROWSER_USER_AGENT,
      Accept: 'application/json',
    },
  })

  if (response.status === 429 || response.status === 503) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 15
    if (attempt < 2) {
      const waitSec = Math.max(4, retryAfterSec + 1)
      console.warn(`⏳ AnimeThemes REST ${response.status}. Esperando ${waitSec}s...`)
      await pause(waitSec * 1000)
      return runAnimeThemesRest(paramsObj, attempt + 1)
    }
    const err = new Error(`AnimeThemes REST HTTP ${response.status}`)
    err.status = response.status
    throw err
  }

  if (!response.ok) {
    const err = new Error(`AnimeThemes REST HTTP ${response.status}`)
    err.status = response.status
    throw err
  }

  return response.json()
}

async function runAnimeThemesGraphQL(query, variables = {}, attempt = 0) {
  const response = await fetch(ANIMETHEMES_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'User-Agent': BROWSER_USER_AGENT,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: 'https://animethemes.moe',
      Referer: 'https://animethemes.moe/',
    },
    body: JSON.stringify({ query, variables }),
  })

  if (response.status === 429 || response.status === 503) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 15
    if (attempt < 3) {
      const waitSec = Math.max(5, retryAfterSec + 2)
      console.warn(`⏳ AnimeThemes GraphQL ${response.status}. Esperando ${waitSec}s...`)
      await pause(waitSec * 1000)
      return runAnimeThemesGraphQL(query, variables, attempt + 1)
    }
    const err = new Error(`AnimeThemes GraphQL HTTP ${response.status}`)
    err.status = response.status
    throw err
  }

  const result = await response.json().catch(() => null)
  if (!response.ok || result?.errors) {
    const msg = result?.errors?.[0]?.message
    const err = new Error(
      msg || `Error HTTP ${response.status} en AnimeThemes GraphQL`
    )
    err.status = response.status
    throw err
  }

  return result.data
}

// ======================================================
// 1. RECOPILAR ANIMES DE TOP 250 + @bluefox284 + @mzubiriar
// ======================================================

async function loadTop250Animes() {
  try {
    const raw = await fs.readFile(GLOBAL_ANIMES_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, TOP_GLOBAL_LIMIT)
    }
  } catch {
    // Fallback si global-animes.json aún no existe
  }

  console.log('📦 global-animes.json no encontrado, descargando Top 250 desde AniList...')
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
          id
          title { romaji english }
          synonyms
          seasonYear
        }
      }
    }
  `
  const list = []
  for (let page = 1; page <= 5; page++) {
    const data = await runAniListGraphQL(query, { page, perPage: 50 })
    list.push(...(data.Page?.media || []))
    await pause(ANILIST_GAP_MS)
  }
  return list
}

async function fetchUserAnimes(userName) {
  console.log(`👤 Descargando lista de AniList de @${userName}...`)
  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: ANIME) {
        lists {
          entries {
            media {
              id
              isAdult
              title {
                romaji
                english
              }
              synonyms
              seasonYear
            }
          }
        }
      }
    }
  `
  const data = await runAniListGraphQL(query, { userName })
  const lists = data.MediaListCollection?.lists || []
  const items = []
  for (const list of lists) {
    for (const entry of list.entries || []) {
      const m = entry.media
      if (!m || m.isAdult) continue
      items.push({
        id: m.id,
        title: m.title,
        synonyms: (m.synonyms || []).slice(0, 6),
        seasonYear: m.seasonYear || null,
      })
    }
  }
  console.log(`  ✓ @${userName}: ${items.length} entradas encontradas`)
  return items
}

async function collectUniqueAnimes() {
  const top250 = await loadTop250Animes()
  const unionMap = new Map()

  for (const anime of top250) {
    if (anime?.id && !unionMap.has(anime.id)) {
      unionMap.set(anime.id, {
        id: anime.id,
        title: anime.title,
        synonyms: anime.synonyms || [],
        seasonYear: anime.seasonYear || null,
      })
    }
  }
  console.log(`📚 Top ${TOP_GLOBAL_LIMIT}: ${unionMap.size} animes base`)

  for (const userName of TARGET_USERS) {
    await pause(ANILIST_GAP_MS)
    try {
      const userAnimes = await fetchUserAnimes(userName)
      for (const anime of userAnimes) {
        if (anime?.id && !unionMap.has(anime.id)) {
          unionMap.set(anime.id, anime)
        }
      }
    } catch (err) {
      console.warn(`⚠️ No se pudo leer la lista de @${userName}: ${err.message}`)
    }
  }

  return Array.from(unionMap.values())
}

// ======================================================
// 2. NORMALIZACIÓN COMPARTIDA (REST Y GRAPHQL)
// ======================================================

function unwrapNodes(value) {
  if (!value) return []
  if (Array.isArray(value)) return value
  if (Array.isArray(value.nodes)) return value.nodes
  if (Array.isArray(value.edges)) {
    return value.edges.map((e) => e?.node).filter(Boolean)
  }
  if (Array.isArray(value.data)) return value.data
  return []
}

function normalizeTitleText(value = '') {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function resolveDirectVideoUrl(video) {
  if (!video) return null
  if (
    typeof video.link === 'string' &&
    (video.link.startsWith('https://v.animethemes.moe/') ||
      /\.(webm|mp4)(\?.*)?$/i.test(video.link))
  ) {
    return video.link
  }
  if (typeof video.basename === 'string' && video.basename.trim()) {
    const clean = video.basename.replace(/^\/+/, '')
    return `${VIDEO_CDN_BASE}${/\.(webm|mp4)$/i.test(clean) ? clean : `${clean}.webm`}`
  }
  if (typeof video.filename === 'string' && video.filename.trim()) {
    const clean = video.filename.replace(/^\/+/, '')
    return `${VIDEO_CDN_BASE}${/\.(webm|mp4)$/i.test(clean) ? clean : `${clean}.webm`}`
  }
  return typeof video.link === 'string' ? video.link : null
}

function resolveDirectAudioUrl(audio) {
  if (!audio) return null
  if (
    typeof audio.link === 'string' &&
    (audio.link.startsWith('https://a.animethemes.moe/') ||
      /\.(ogg|opus|mp3)(\?.*)?$/i.test(audio.link))
  ) {
    return audio.link
  }
  if (typeof audio.basename === 'string' && audio.basename.trim()) {
    const clean = audio.basename.replace(/^\/+/, '')
    return `${AUDIO_CDN_BASE}${/\.(ogg|opus|mp3)$/i.test(clean) ? clean : `${clean}.ogg`}`
  }
  if (typeof audio.filename === 'string' && audio.filename.trim()) {
    const clean = audio.filename.replace(/^\/+/, '')
    return `${AUDIO_CDN_BASE}${/\.(ogg|opus|mp3)$/i.test(clean) ? clean : `${clean}.ogg`}`
  }
  return null
}

function inferVideoResolution(video, resolvedUrl) {
  const numeric = Number(video.resolution)
  if (numeric > 0) return numeric
  const combined = `${video.tags || ''} ${video.basename || ''} ${resolvedUrl || ''}`
  if (/360/.test(combined)) return 360
  if (/480/.test(combined)) return 480
  if (/576/.test(combined)) return 576
  if (/720/.test(combined)) return 720
  if (/1080/.test(combined)) return 1080
  return 0
}

function chooseLightestVideo(entries = []) {
  const candidates = []

  for (const entry of entries) {
    if (entry.nsfw) continue
    for (const video of unwrapNodes(entry.videos)) {
      const resolvedUrl = resolveDirectVideoUrl(video)
      if (!resolvedUrl) continue

      const isAv1 =
        Boolean(video.tags?.toUpperCase?.().includes('AV1')) ||
        resolvedUrl.toUpperCase().includes('AV1')
      const resNum = inferVideoResolution(video, resolvedUrl)
      const sizeBytes = Number(video.size) || 0
      const isCreditless =
        Boolean(video.nc) ||
        Boolean(video.tags?.toLowerCase?.().includes('nc')) ||
        Boolean(video.basename?.includes('-NC')) ||
        resolvedUrl.includes('-NC')

      let resScore = 14
      if (resNum > 0 && resNum <= 480) resScore = 30
      else if (resNum > 0 && resNum <= 576) resScore = 24
      else if (resNum > 0 && resNum <= 720) resScore = 18
      else if (resNum >= 1080) resScore = -5

      const sizeScore =
        sizeBytes > 0 ? Math.max(0, 30 - sizeBytes / (1024 * 1024)) : 5

      const score =
        resScore +
        sizeScore +
        (isAv1 ? -100 : 10) +
        (isCreditless ? 2 : 0) +
        (entry.spoiler ? -2 : 2)

      candidates.push({
        videoUrl: resolvedUrl,
        audioUrl: resolveDirectAudioUrl(video.audio),
        sizeBytes,
        score,
      })
    }
  }

  if (candidates.length === 0) return null
  candidates.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.5) return b.score - a.score
    if (a.sizeBytes > 0 && b.sizeBytes > 0) return a.sizeBytes - b.sizeBytes
    return 0
  })

  const uniqueVideoUrls = Array.from(new Set(candidates.map((c) => c.videoUrl)))
  const firstAudio = candidates.find((c) => c.audioUrl)?.audioUrl || null

  return {
    videoUrl: uniqueVideoUrls[0],
    videoUrls: uniqueVideoUrls.slice(0, 3),
    audioUrl: firstAudio,
  }
}

function formatThemeLabel(type, sequence) {
  if (type === 'IN') return sequence ? `Insert ${sequence}` : 'Insert Song'
  if (type === 'OP') return sequence ? `OP ${sequence}` : 'OP'
  if (type === 'ED') return sequence ? `ED ${sequence}` : 'ED'
  return sequence ? `${type} ${sequence}` : type || 'Tema'
}

function normalizeThemesRecord(animeRecord, cap, anilistId) {
  if (!animeRecord) return []
  const themesField = cap?.themesField || 'animethemes'
  const entriesField = cap?.entriesField || 'animethemeentries'
  const artistField = cap?.artistNameField || 'name'
  const rawThemes = unwrapNodes(animeRecord[themesField])
  const out = []

  for (const theme of rawThemes) {
    const rawType = (theme.type || '').toUpperCase()
    if (!['OP', 'ED', 'IN'].includes(rawType)) continue

    const best = chooseLightestVideo(unwrapNodes(theme[entriesField]))
    if (!best?.videoUrl) continue

    const song = theme.song || {}
    let artistNames = []
    const perfList = unwrapNodes(song.performances)
    const directArtists = unwrapNodes(song.artists)

    if (perfList.length > 0) {
      artistNames = perfList.map((p) => p?.artist?.[artistField]).filter(Boolean)
    } else if (directArtists.length > 0) {
      artistNames = directArtists.map((a) => a?.[artistField]).filter(Boolean)
    }
    const uniqueArtists = Array.from(new Set(artistNames))

    out.push({
      id: `${anilistId}-${theme.id || theme.slug || out.length}`,
      type: rawType,
      label: formatThemeLabel(rawType, theme.sequence),
      songTitle: song.title || theme.slug || 'Título desconocido',
      artists:
        uniqueArtists.length > 0
          ? uniqueArtists.join(', ')
          : 'Artista desconocido',
      videoUrl: best.videoUrl,
      videoUrls: best.videoUrls,
      audioUrl: best.audioUrl,
    })
  }

  return out
}

// ======================================================
// 3. VÍA A: REST JSON:API POR LOTES (api.animethemes.moe)
// ======================================================

function extractAnilistIdFromRecord(animeRecord) {
  const resources = unwrapNodes(animeRecord?.resources)
  for (const res of resources) {
    const isAniList =
      (res.site && String(res.site).toUpperCase().includes('ANILIST')) ||
      (typeof res.link === 'string' && res.link.includes('anilist.co/anime/'))
    if (!isAniList) continue

    if (res.external_id) return String(res.external_id)
    const match = String(res.link || '').match(/anilist\.co\/anime\/(\d+)/)
    if (match) return match[1]
  }
  return null
}

async function tryPopulateViaRestBatches(pendingAnimes, themesMap) {
  console.log('\n🌐 Probando vía REST por lotes en api.animethemes.moe...')
  const remaining = []

  for (let i = 0; i < pendingAnimes.length; i += REST_BATCH_SIZE) {
    const batch = pendingAnimes.slice(i, i + REST_BATCH_SIZE)
    const idsCsv = batch.map((a) => a.id).join(',')

    try {
      const res = await runAnimeThemesRest({
        'filter[has]': 'resources',
        'filter[site]': 'AniList',
        'filter[external_id]': idsCsv,
        'page[size]': '50',
        include:
          'resources,animethemes.animethemeentries.videos.audio,animethemes.song.artists',
      })

      const records = Array.isArray(res?.anime)
        ? res.anime
        : Array.isArray(res?.data)
          ? res.data
          : []

      const byAnilistId = new Map()
      for (const rec of records) {
        const extId = extractAnilistIdFromRecord(rec)
        if (extId && !byAnilistId.has(extId)) {
          byAnilistId.set(extId, rec)
        }
      }

      for (const anime of batch) {
        const rec = byAnilistId.get(String(anime.id))
        if (rec) {
          themesMap[String(anime.id)] = normalizeThemesRecord(
            rec,
            null,
            anime.id
          )
        } else {
          remaining.push(anime)
        }
      }

      const done = Math.min(i + batch.length, pendingAnimes.length)
      console.log(
        `  ✓ Lote REST ${done}/${pendingAnimes.length} (${Object.keys(themesMap).length} guardados)`
      )
      await pause(ANIMETHEMES_GAP_MS)
    } catch (err) {
      if (i === 0 && (err.status === 403 || err.status === 503)) {
        console.warn(`⚠️ REST bloqueado (${err.message}). Pasando a GraphQL...`)
        return { restAvailable: false, remaining: pendingAnimes }
      }
      remaining.push(...batch)
      console.warn(`⚠️ Error en lote REST: ${err.message}`)
    }
  }

  return { restAvailable: true, remaining }
}

// ======================================================
// 4. VÍA B: GRAPHQL FALLBACK (graphql.animethemes.moe)
// ======================================================

function unwrapTypeInfo(typeObj) {
  let curr = typeObj
  while (curr && !curr.name && curr.ofType) {
    curr = curr.ofType
  }
  return { name: curr?.name || null, kind: curr?.kind || null }
}

function formatGraphQLType(typeObj) {
  if (!typeObj) return 'String'
  if (typeObj.kind === 'NON_NULL') {
    return `${formatGraphQLType(typeObj.ofType)}!`
  }
  if (typeObj.kind === 'LIST') {
    return `[${formatGraphQLType(typeObj.ofType)}]`
  }
  return typeObj.name || 'String'
}

function normalizeArgsMap(args = []) {
  return args.map((a) => {
    const base = unwrapTypeInfo(a.type)
    return {
      name: a.name,
      gqlType: formatGraphQLType(a.type),
      baseType: base.name,
      baseKind: base.kind,
    }
  })
}

function extractScalarFieldsSet(typeFields = []) {
  return new Set(
    typeFields
      .filter((f) => {
        const base = unwrapTypeInfo(f.type)
        return base.kind === 'SCALAR' || base.kind === 'ENUM'
      })
      .map((f) => f.name)
  )
}

async function detectConnectionMode(typeFields = [], fieldName) {
  if (!fieldName) return 'none'
  const field = typeFields.find((f) => f.name === fieldName)
  if (!field) return 'none'
  const base = unwrapTypeInfo(field.type)
  if (!base.name || !base.name.endsWith('Connection')) {
    return 'direct'
  }
  try {
    const meta = await runAnimeThemesGraphQL(
      `query { __type(name: "${base.name}") { fields { name } } }`
    )
    const connFields = (meta.__type?.fields || []).map((f) => f.name)
    if (connFields.includes('nodes')) return 'nodes'
    if (connFields.includes('edges')) return 'edges'
  } catch {
    // Fallback
  }
  return 'nodes'
}

async function introspectSchema() {
  console.log('🔎 Inspeccionando esquema de graphql.animethemes.moe...')
  const introspectionQuery = `
    query IntrospectAnimeThemesSchema {
      __schema {
        queryType {
          fields {
            name
            args {
              name
              type {
                kind
                name
                ofType {
                  kind
                  name
                  ofType {
                    kind
                    name
                    ofType { kind name }
                  }
                }
              }
            }
            type {
              kind
              name
              ofType { kind name ofType { kind name } }
            }
          }
        }
      }
      animeType: __type(name: "Anime") {
        fields { name type { kind name ofType { kind name ofType { kind name } } } }
      }
      synonymType: __type(name: "AnimeSynonym") {
        fields { name type { kind name ofType { kind name } } }
      }
      themeType: __type(name: "AnimeTheme") {
        fields { name type { kind name ofType { kind name ofType { kind name } } } }
      }
      entryType: __type(name: "AnimeThemeEntry") {
        fields { name type { kind name ofType { kind name ofType { kind name } } } }
      }
      songType: __type(name: "Song") {
        fields { name type { kind name ofType { kind name ofType { kind name } } } }
      }
      artistType: __type(name: "Artist") {
        fields { name type { kind name ofType { kind name } } }
      }
      videoType: __type(name: "Video") {
        fields { name type { kind name ofType { kind name } } }
      }
      audioType: __type(name: "Audio") {
        fields { name type { kind name ofType { kind name } } }
      }
      resourceType: __type(name: "Resource") {
        fields { name type { kind name ofType { kind name } } }
      }
      animePaginatorType: __type(name: "AnimePaginator") {
        fields { name }
      }
    }
  `

  const data = await runAnimeThemesGraphQL(introspectionQuery)
  const queryFields = data.__schema?.queryType?.fields || []

  const animePagField = queryFields.find((f) => f.name === 'animePagination')
  const animeSingleField = queryFields.find((f) => f.name === 'anime')
  const searchGlobalField = queryFields.find((f) => f.name === 'search')

  const animePagArgs = normalizeArgsMap(animePagField?.args || [])
  const animeSingleArgs = normalizeArgsMap(animeSingleField?.args || [])
  const searchGlobalArgs = normalizeArgsMap(searchGlobalField?.args || [])

  let searchReturnFields = []
  let searchInputFields = []
  if (searchGlobalField) {
    const searchTypeName = unwrapTypeInfo(searchGlobalField.type).name
    if (searchTypeName) {
      try {
        const searchMeta = await runAnimeThemesGraphQL(
          `query { __type(name: "${searchTypeName}") { fields { name } } }`
        )
        searchReturnFields = (searchMeta.__type?.fields || []).map((f) => f.name)
      } catch {
        // Ignorar
      }
    }
    const inputArg = searchGlobalArgs[0]
    if (inputArg?.baseKind === 'INPUT_OBJECT' && inputArg.baseType) {
      try {
        const inputMeta = await runAnimeThemesGraphQL(
          `query { __type(name: "${inputArg.baseType}") { inputFields { name } } }`
        )
        searchInputFields = (inputMeta.__type?.inputFields || []).map(
          (f) => f.name
        )
      } catch {
        // Ignorar
      }
    }
  }

  const animePaginatorFields = (data.animePaginatorType?.fields || []).map(
    (f) => f.name
  )
  const paginatorListField =
    animePaginatorFields.find((n) => ['data', 'items', 'nodes'].includes(n)) ||
    'data'

  const animeRawFields = data.animeType?.fields || []
  const themeRawFields = data.themeType?.fields || []
  const entryRawFields = data.entryType?.fields || []
  const songRawFields = data.songType?.fields || []
  const videoRawFields = data.videoType?.fields || []

  const animeFieldsAll = new Set(animeRawFields.map((f) => f.name))
  const animeScalarFields = extractScalarFieldsSet(animeRawFields)
  const synonymScalarFields = extractScalarFieldsSet(
    data.synonymType?.fields || []
  )
  const themeFieldsAll = new Set(themeRawFields.map((f) => f.name))
  const themeScalarFields = extractScalarFieldsSet(themeRawFields)
  const entryFieldsAll = new Set(entryRawFields.map((f) => f.name))
  const entryScalarFields = extractScalarFieldsSet(entryRawFields)
  const songFieldsAll = new Set(songRawFields.map((f) => f.name))
  const songScalarFields = extractScalarFieldsSet(songRawFields)
  const artistScalarFields = extractScalarFieldsSet(
    data.artistType?.fields || []
  )
  const videoFieldsAll = new Set(videoRawFields.map((f) => f.name))
  const videoScalarFields = extractScalarFieldsSet(videoRawFields)
  const audioScalarFields = extractScalarFieldsSet(
    data.audioType?.fields || []
  )
  const resourceScalarFields = extractScalarFieldsSet(
    data.resourceType?.fields || []
  )

  let animeTitleSubfields = []
  const titleFieldMeta = animeRawFields.find((f) => f.name === 'title')
  if (titleFieldMeta) {
    const titleBase = unwrapTypeInfo(titleFieldMeta.type)
    if (titleBase.kind === 'OBJECT' && titleBase.name) {
      try {
        const titleMeta = await runAnimeThemesGraphQL(
          `query { __type(name: "${titleBase.name}") { fields { name } } }`
        )
        const tNames = (titleMeta.__type?.fields || []).map((f) => f.name)
        animeTitleSubfields = ['romaji', 'english', 'native'].filter((n) =>
          tNames.includes(n)
        )
      } catch {
        // Ignorar
      }
    }
  }

  const themesField = animeFieldsAll.has('animethemes')
    ? 'animethemes'
    : 'themes'
  const resourcesField = animeFieldsAll.has('resources')
    ? 'resources'
    : animeFieldsAll.has('animeresources')
      ? 'animeresources'
      : null
  const entriesField = themeFieldsAll.has('animethemeentries')
    ? 'animethemeentries'
    : 'entries'

  const [
    themesConnMode,
    resourcesConnMode,
    synonymsConnMode,
    entriesConnMode,
    videosConnMode,
    performancesConnMode,
    artistsConnMode,
  ] = await Promise.all([
    detectConnectionMode(animeRawFields, themesField),
    detectConnectionMode(animeRawFields, resourcesField),
    detectConnectionMode(animeRawFields, 'synonyms'),
    detectConnectionMode(themeRawFields, entriesField),
    detectConnectionMode(entryRawFields, 'videos'),
    detectConnectionMode(songRawFields, 'performances'),
    detectConnectionMode(songRawFields, 'artists'),
  ])

  const searchArgPriority = [
    'q',
    'search',
    'query',
    'romaji_like',
    'name_like',
    'english_like',
    'romaji',
    'name',
    'title',
  ]
  const animePagSearchArg =
    searchArgPriority
      .map((name) => animePagArgs.find((a) => a.name === name))
      .find(Boolean) || null

  const animePagExtIdArg =
    animePagArgs.find((a) =>
      ['resources_external_id', 'external_id'].includes(a.name)
    ) || null

  const animePagSiteArg =
    animePagArgs.find((a) => ['resources_site', 'site'].includes(a.name)) || null

  let anilistSiteEnumValue = null
  if (animePagSiteArg?.baseKind === 'ENUM' && animePagSiteArg.baseType) {
    try {
      const enumMeta = await runAnimeThemesGraphQL(
        `query { __type(name: "${animePagSiteArg.baseType}") { enumValues { name } } }`
      )
      const enumValues = (enumMeta.__type?.enumValues || []).map((e) => e.name)
      anilistSiteEnumValue =
        enumValues.find((v) => v.toUpperCase().includes('ANILIST')) || null
    } catch {
      // Ignorar
    }
  }

  const audioScalarList = ['basename', 'filename', 'link'].filter((f) =>
    audioScalarFields.has(f)
  )

  return {
    paginatorListField,
    animePagLimitArg:
      animePagArgs.find((a) => ['first', 'limit', 'perPage'].includes(a.name))
        ?.name || 'first',
    animePagSearchArg,
    animePagExtIdArg,
    animePagSiteArg,
    anilistSiteEnumValue,
    animeSingleSlugArg: animeSingleArgs.find((a) => a.name === 'slug') || null,
    searchGlobalAnimeField:
      searchGlobalField && searchReturnFields.includes('anime')
        ? 'anime'
        : searchGlobalField && searchReturnFields.includes('animes')
          ? 'animes'
          : null,
    searchGlobalArgName: searchGlobalArgs[0]?.name || 'args',
    searchGlobalIsInput: searchGlobalArgs[0]?.baseKind === 'INPUT_OBJECT',
    searchGlobalQueryField:
      searchInputFields.find((n) => ['query', 'q', 'search'].includes(n)) ||
      'query',
    searchGlobalHasFirst: searchInputFields.includes('first'),
    animeTitleFields: ['id', 'slug', 'year', 'name', 'romaji', 'english'].filter(
      (f) => animeScalarFields.has(f)
    ),
    animeTitleSubfields,
    animeSynonymTextField:
      animeFieldsAll.has('synonyms') && synonymScalarFields.has('text')
        ? 'text'
        : null,
    themesField,
    themesConnMode,
    resourcesField,
    resourcesConnMode,
    synonymsConnMode,
    themeScalarList: ['id', 'type', 'sequence', 'slug'].filter((f) =>
      themeScalarFields.has(f)
    ),
    entriesField,
    entriesConnMode,
    entryScalarList: ['id', 'spoiler', 'nsfw'].filter((f) =>
      entryScalarFields.has(f)
    ),
    hasEntryVideos: entryFieldsAll.has('videos'),
    videosConnMode,
    hasSongTitle: songScalarFields.has('title'),
    hasSongPerformances: songFieldsAll.has('performances'),
    performancesConnMode,
    hasSongArtists: songFieldsAll.has('artists'),
    artistsConnMode,
    artistNameField: artistScalarFields.has('name')
      ? 'name'
      : artistScalarFields.has('slug')
        ? 'slug'
        : null,
    videoScalarList: [
      'basename',
      'filename',
      'link',
      'size',
      'resolution',
      'source',
      'nc',
      'tags',
      'overlap',
    ].filter((f) => videoScalarFields.has(f)),
    hasVideoAudio: videoFieldsAll.has('audio') && audioScalarList.length > 0,
    audioScalarList,
    resourceScalarList: ['external_id', 'site', 'link'].filter((f) =>
      resourceScalarFields.has(f)
    ),
  }
}

function wrapConnectionField(fieldName, innerSelection, connMode) {
  if (!fieldName || !innerSelection || connMode === 'none') return ''
  if (connMode === 'nodes') {
    return `${fieldName} { nodes { ${innerSelection} } }`
  }
  if (connMode === 'edges') {
    return `${fieldName} { edges { node { ${innerSelection} } } }`
  }
  return `${fieldName} { ${innerSelection} }`
}

function buildAnimeSelectionBlock(cap) {
  const animeFieldsBlock = cap.animeTitleFields.join('\n')
  const titleObjBlock =
    cap.animeTitleSubfields.length > 0
      ? `title { ${cap.animeTitleSubfields.join(' ')} }`
      : ''
  const synonymsBlock = cap.animeSynonymTextField
    ? wrapConnectionField(
        'synonyms',
        cap.animeSynonymTextField,
        cap.synonymsConnMode
      )
    : ''
  const resourcesBlock =
    cap.resourcesField && cap.resourceScalarList.length > 0
      ? wrapConnectionField(
          cap.resourcesField,
          cap.resourceScalarList.join('\n'),
          cap.resourcesConnMode
        )
      : ''

  const artistSelection = cap.artistNameField || 'slug'
  const artistBlock =
    cap.hasSongPerformances && cap.artistNameField
      ? wrapConnectionField(
          'performances',
          `artist { ${artistSelection} }`,
          cap.performancesConnMode
        )
      : cap.hasSongArtists && cap.artistNameField
        ? wrapConnectionField('artists', artistSelection, cap.artistsConnMode)
        : ''

  const songSubfields = [cap.hasSongTitle ? 'title' : null, artistBlock]
    .filter(Boolean)
    .join('\n')

  const videoSubfields = [
    ...(cap.videoScalarList.length > 0 ? cap.videoScalarList : ['link']),
    cap.hasVideoAudio ? `audio { ${cap.audioScalarList.join(' ')} }` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const videosBlock = cap.hasEntryVideos
    ? wrapConnectionField('videos', videoSubfields, cap.videosConnMode)
    : ''

  const entriesInner = [cap.entryScalarList.join('\n'), videosBlock]
    .filter(Boolean)
    .join('\n')

  const entriesBlock = wrapConnectionField(
    cap.entriesField,
    entriesInner,
    cap.entriesConnMode
  )

  const themesInner = [
    cap.themeScalarList.join('\n'),
    songSubfields ? `song { ${songSubfields} }` : '',
    entriesBlock,
  ]
    .filter(Boolean)
    .join('\n')

  const themesBlock = wrapConnectionField(
    cap.themesField,
    themesInner,
    cap.themesConnMode
  )

  return `
    ${animeFieldsBlock}
    ${titleObjBlock}
    ${synonymsBlock}
    ${resourcesBlock}
    ${themesBlock}
  `
}

function buildSlugCandidates(anilistAnime) {
  const rawTitles = [
    anilistAnime.title?.romaji,
    anilistAnime.title?.english,
    ...(anilistAnime.synonyms || []),
  ].filter(Boolean)

  const slugs = new Set()
  for (const title of rawTitles) {
    const basic = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
    if (basic) slugs.add(basic)

    const collapsedPunct = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[;:'’`!?.,]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
    if (collapsedPunct) slugs.add(collapsedPunct)
  }

  return Array.from(slugs).slice(0, 4)
}

function getCandidateTitleVariants(item) {
  const synTexts = unwrapNodes(item.synonyms)
    .map((s) => (typeof s === 'string' ? s : s?.text))
    .filter(Boolean)

  return [
    item.name,
    item.romaji,
    item.english,
    item.title?.romaji,
    item.title?.english,
    ...synTexts,
  ]
    .map(normalizeTitleText)
    .filter(Boolean)
}

function matchAnilistRecord(candidates = [], anilistAnime, cap) {
  const anilistIdStr = String(anilistAnime.id)

  for (const item of candidates) {
    const resources = unwrapNodes(item[cap.resourcesField])
    const hasExactId = resources.some((res) => {
      const extMatch =
        res.external_id !== undefined &&
        res.external_id !== null &&
        String(res.external_id) === anilistIdStr &&
        (!res.site || String(res.site).toUpperCase().includes('ANILIST'))
      const linkMatch =
        typeof res.link === 'string' &&
        res.link.includes(`anilist.co/anime/${anilistIdStr}`)
      return extMatch || linkMatch
    })
    if (hasExactId) return item
  }

  const targetTitles = [
    anilistAnime.title?.romaji,
    anilistAnime.title?.english,
    ...(anilistAnime.synonyms || []),
  ]
    .map(normalizeTitleText)
    .filter(Boolean)

  for (const item of candidates) {
    const itemTitles = getCandidateTitleVariants(item)
    if (itemTitles.some((t) => targetTitles.includes(t))) {
      return item
    }
  }

  if (anilistAnime.seasonYear) {
    const sameYear = candidates.find((item) => {
      if (item.year !== anilistAnime.seasonYear) return false
      const itemTitles = getCandidateTitleVariants(item)
      return itemTitles.some((it) =>
        targetTitles.some((tt) => it.includes(tt) || tt.includes(it))
      )
    })
    if (sameYear) return sameYear
  }

  return null
}

async function fetchThemesViaGraphQL(anilistAnime, cap, selection) {
  let matchedRecord = null

  if (!matchedRecord && cap.animePagExtIdArg) {
    const arg = cap.animePagExtIdArg
    const extVal =
      arg.baseType === 'Int' ? Number(anilistAnime.id) : String(anilistAnime.id)
    const argsList = [`${cap.animePagLimitArg}: 3`, `${arg.name}: $extId`]
    if (cap.animePagSiteArg && cap.anilistSiteEnumValue) {
      argsList.push(`${cap.animePagSiteArg.name}: ${cap.anilistSiteEnumValue}`)
    }
    const queryById = `
      query FetchByExtId($extId: ${arg.gqlType}) {
        animePagination(${argsList.join(', ')}) {
          ${cap.paginatorListField} { ${selection} }
        }
      }
    `
    try {
      const res = await runAnimeThemesGraphQL(queryById, {
        extId: arg.baseKind === 'LIST' ? [extVal] : extVal,
      })
      const list = res.animePagination?.[cap.paginatorListField] || []
      matchedRecord = matchAnilistRecord(list, anilistAnime, cap) || list[0] || null
    } catch {
      // Siguiente estrategia
    }
    await pause(ANIMETHEMES_GAP_MS)
  }

  if (!matchedRecord && cap.animePagSearchArg) {
    const searchArg = cap.animePagSearchArg
    const searchTitles = Array.from(
      new Set(
        [anilistAnime.title?.romaji, anilistAnime.title?.english].filter(Boolean)
      )
    )
    for (const titleQuery of searchTitles) {
      const formatted = searchArg.name.endsWith('_like')
        ? `%${titleQuery}%`
        : titleQuery
      const queryByTitle = `
        query SearchPag($search: ${searchArg.gqlType}) {
          animePagination(${cap.animePagLimitArg}: 5, ${searchArg.name}: $search) {
            ${cap.paginatorListField} { ${selection} }
          }
        }
      `
      try {
        const res = await runAnimeThemesGraphQL(queryByTitle, {
          search: formatted,
        })
        const list = res.animePagination?.[cap.paginatorListField] || []
        matchedRecord = matchAnilistRecord(list, anilistAnime, cap)
        if (matchedRecord) break
      } catch {
        // Siguiente variante
      }
      await pause(ANIMETHEMES_GAP_MS)
    }
  }

  if (!matchedRecord && cap.searchGlobalAnimeField && cap.searchGlobalIsInput) {
    const titleQuery = anilistAnime.title?.romaji || anilistAnime.title?.english
    if (titleQuery) {
      const argsFields = [
        `${cap.searchGlobalQueryField}: $q`,
        cap.searchGlobalHasFirst ? 'first: 5' : null,
      ]
        .filter(Boolean)
        .join(', ')

      const queryGlobal = `
        query GlobalSearch($q: String!) {
          search(${cap.searchGlobalArgName}: { ${argsFields} }) {
            ${cap.searchGlobalAnimeField} { ${selection} }
          }
        }
      `
      try {
        const res = await runAnimeThemesGraphQL(queryGlobal, { q: titleQuery })
        const list = res.search?.[cap.searchGlobalAnimeField] || []
        matchedRecord = matchAnilistRecord(list, anilistAnime, cap)
      } catch {
        // Siguiente estrategia
      }
      await pause(ANIMETHEMES_GAP_MS)
    }
  }

  if (!matchedRecord && cap.animeSingleSlugArg) {
    const slugCandidates = buildSlugCandidates(anilistAnime)
    const slugArg = cap.animeSingleSlugArg
    for (const slug of slugCandidates) {
      const queryBySlug = `
        query FetchBySlug($slug: ${slugArg.gqlType}) {
          anime(slug: $slug) { ${selection} }
        }
      `
      try {
        const res = await runAnimeThemesGraphQL(queryBySlug, { slug })
        if (res.anime) {
          matchedRecord = res.anime
          break
        }
      } catch {
        // Siguiente slug
      }
      await pause(ANIMETHEMES_GAP_MS)
    }
  }

  return normalizeThemesRecord(matchedRecord, cap, anilistAnime.id)
}

async function main() {
  const startedAt = Date.now()
  await fs.mkdir(DATA_DIR, { recursive: true })

  let themesMap = {}
  if (RESUME_MODE) {
    try {
      const existing = await fs.readFile(OUTPUT_THEMES_PATH, 'utf8')
      themesMap = JSON.parse(existing)
      console.log(
        `♻️ Modo --resume activo: ${Object.keys(themesMap).length} animes ya guardados.`
      )
    } catch {
      themesMap = {}
    }
  }

  const uniqueAnimes = await collectUniqueAnimes()
  const pendingAnimes = RESUME_MODE
    ? uniqueAnimes.filter((a) => !Array.isArray(themesMap[String(a.id)]))
    : uniqueAnimes

  console.log(`\n🎯 Total único: ${uniqueAnimes.length} | Pendientes: ${pendingAnimes.length}`)

  // 1) Intentar vía REST por lotes (muy rápido si api.animethemes.moe responde)
  const { remaining } = await tryPopulateViaRestBatches(
    pendingAnimes,
    themesMap
  )
  await fs.writeFile(OUTPUT_THEMES_PATH, JSON.stringify(themesMap))

  // 2) Completar pendientes vía GraphQL
  if (remaining.length > 0) {
    console.log(
      `\n🔎 Procesando ${remaining.length} animes restantes vía graphql.animethemes.moe...`
    )
    const cap = await introspectSchema()
    const selection = buildAnimeSelectionBlock(cap)

    let count = 0
    for (const anime of remaining) {
      count++
      const key = String(anime.id)
      const titleLabel = anime.title?.romaji || anime.title?.english || key
      try {
        const themes = await fetchThemesViaGraphQL(anime, cap, selection)
        themesMap[key] = themes
        console.log(
          `  [${count}/${remaining.length}] ${titleLabel} -> ${themes.length} tema(s)`
        )
      } catch (err) {
        console.warn(
          `  [${count}/${remaining.length}] ⚠️ ${titleLabel}: ${err.message}`
        )
      }

      if (count % 20 === 0) {
        await fs.writeFile(OUTPUT_THEMES_PATH, JSON.stringify(themesMap))
      }
    }
  }

  await fs.writeFile(OUTPUT_THEMES_PATH, JSON.stringify(themesMap))

  const allValues = Object.values(themesMap)
  const withThemes = allValues.filter((arr) => Array.isArray(arr) && arr.length > 0).length
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000)

  console.log(`\n✅ Snapshot generado en public/data/global-themes.json en ${elapsedSec}s`)
  console.log(`   - Animes indexados: ${allValues.length}`)
  console.log(`   - Animes con temas reproducibles: ${withThemes}`)
}

main().catch((err) => {
  console.error('\n❌ Error generando global-themes.json:', err.message)
  process.exit(1)
})