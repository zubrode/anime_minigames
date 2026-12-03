// src/services/animeThemesApi.js

const ANIMETHEMES_GRAPHQL_URL = 'https://graphql.animethemes.moe/'
const VIDEO_CDN_BASE = 'https://v.animethemes.moe/'
const AUDIO_CDN_BASE = 'https://a.animethemes.moe/'
const STORAGE_CACHE_PREFIX = 'animethemes_cache_v9_'
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 días
const MAX_CONCURRENT_REQUESTS = 1
const MIN_DISPATCH_GAP_MS = 750 // Máx. ~80 req/min (margen seguro bajo ~90/min)

export const THEME_FILTER_OPTIONS = [
  { id: 'ALL', label: '🎵 OP + ED + Insert' },
  { id: 'OP', label: '🎬 Openings' },
  { id: 'ED', label: '🌙 Endings' },
  { id: 'IN', label: '✨ Inserts' },
]

const GENERIC_TITLE_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'and',
  'or',
  'in',
  'on',
  'to',
  'for',
  'with',
  'no',
  'wa',
  'ga',
  'wo',
  'ni',
  'de',
  'ka',
  'season',
  'part',
  'cour',
  'final',
  'movie',
  'film',
  'ova',
  'special',
  'specials',
  'arc',
  'chapter',
  'hen',
  '2nd',
  '3rd',
  '4th',
  'ii',
  'iii',
  'iv',
  'v',
  'vi',
])

const memoryCache = new Map()
const inFlightRequests = new Map()
const emptyAnimeCache = new Set()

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
}

function enqueueRequest(fn) {
  return new Promise((resolve, reject) => {
    pendingQueue.push({ fn, resolve, reject })
    pumpQueue()
  })
}

function getCacheEntry(key, allowExpired = false) {
  const mem = memoryCache.get(key)
  if (mem) {
    if (allowExpired || Date.now() - mem.timestamp <= CACHE_TTL_MS) {
      return mem.data
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_CACHE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!allowExpired && Date.now() - parsed.timestamp > CACHE_TTL_MS) {
      return null
    }
    memoryCache.set(key, parsed)
    return parsed.data
  } catch {
    return null
  }
}

function pruneOldestCacheEntries(countToRemove = 12) {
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
    // Ignorar si localStorage no está disponible
  }
}

function setCacheEntry(key, data) {
  const payload = { timestamp: Date.now(), data }
  memoryCache.set(key, payload)

  try {
    localStorage.setItem(STORAGE_CACHE_PREFIX + key, JSON.stringify(payload))
  } catch {
    pruneOldestCacheEntries(12)
    try {
      localStorage.setItem(STORAGE_CACHE_PREFIX + key, JSON.stringify(payload))
    } catch {
      // Mantenemos al menos la caché en memoria
    }
  }
}

export function clearAnimeThemesCache() {
  memoryCache.clear()
  emptyAnimeCache.clear()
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
    // Ignorar errores de almacenamiento
  }
}

async function executeGraphQLWithRetry(query, variables = {}, attempt = 0) {
  const response = await fetch(ANIMETHEMES_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  })

  if (response.status === 429 || response.status === 503) {
    const retryAfterSec = Number(response.headers.get('Retry-After')) || 0
    if (attempt < 2 && retryAfterSec <= 10) {
      await pause(Math.max(2000, retryAfterSec * 1000))
      return executeGraphQLWithRetry(query, variables, attempt + 1)
    }

    throw new Error(
      'AnimeThemes está limitando temporalmente las peticiones. Espera unos segundos e inténtalo de nuevo.'
    )
  }

  const result = await response.json().catch(() => null)

  if (!response.ok || result?.errors) {
    const msg = result?.errors?.[0]?.message
    throw new Error(
      msg || `Error al consultar AnimeThemes (código ${response.status})`
    )
  }

  return result.data
}

function runAnimeThemesGraphQL(query, variables = {}) {
  return enqueueRequest(() => executeGraphQLWithRetry(query, variables))
}

async function loadStaticThemesSnapshot() {
  const cacheKey = 'static-snapshot-global-themes'
  const mem = memoryCache.get(cacheKey)
  if (mem && 'data' in mem) {
    return mem.data
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/global-themes.json`

  const promise = fetch(url, { headers: { Accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok) {
        memoryCache.set(cacheKey, { timestamp: Date.now(), data: null })
        inFlightRequests.delete(cacheKey)
        return null
      }
      const data = await res.json()
      memoryCache.set(cacheKey, { timestamp: Date.now(), data })
      inFlightRequests.delete(cacheKey)
      return data
    })
    .catch(() => {
      memoryCache.set(cacheKey, { timestamp: Date.now(), data: null })
      inFlightRequests.delete(cacheKey)
      return null
    })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

function unwrapTypeInfo(typeObj) {
  let curr = typeObj
  while (curr && !curr.name && curr.ofType) {
    curr = curr.ofType
  }
  return {
    name: curr?.name || null,
    kind: curr?.kind || null,
  }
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
    // Fallback estándar de Relay
  }
  return 'nodes'
}

async function getSchemaCapabilities() {
  const cacheKey = 'schema-capabilities-v9'
  const cached = getCacheEntry(cacheKey)
  if (cached) return cached

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const promise = (async () => {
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
                      ofType {
                        kind
                        name
                      }
                    }
                  }
                }
              }
              type {
                kind
                name
                ofType {
                  kind
                  name
                  ofType {
                    kind
                    name
                  }
                }
              }
            }
          }
        }
        animeType: __type(name: "Anime") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
        synonymType: __type(name: "AnimeSynonym") {
          fields {
            name
            type { kind name ofType { kind name } }
          }
        }
        themeType: __type(name: "AnimeTheme") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
        entryType: __type(name: "AnimeThemeEntry") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
        songType: __type(name: "Song") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
        artistType: __type(name: "Artist") {
          fields {
            name
            type { kind name ofType { kind name } }
          }
        }
        videoType: __type(name: "Video") {
          fields {
            name
            type { kind name ofType { kind name } }
          }
        }
        audioType: __type(name: "Audio") {
          fields {
            name
            type { kind name ofType { kind name } }
          }
        }
        resourceType: __type(name: "Resource") {
          fields {
            name
            type { kind name ofType { kind name } }
          }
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
          searchReturnFields = (searchMeta.__type?.fields || []).map(
            (f) => f.name
          )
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
      animePagArgs.find((a) => ['resources_site', 'site'].includes(a.name)) ||
      null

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

    const capabilities = {
      paginatorListField,
      animePagLimitArg:
        animePagArgs.find((a) => ['first', 'limit', 'perPage'].includes(a.name))
          ?.name || 'first',
      animePagSearchArg,
      animePagExtIdArg,
      animePagSiteArg,
      anilistSiteEnumValue,
      animeSingleSlugArg:
        animeSingleArgs.find((a) => a.name === 'slug') || null,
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

    setCacheEntry(cacheKey, capabilities)
    return capabilities
  })().finally(() => {
    inFlightRequests.delete(cacheKey)
  })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

function normalizeTitleText(value = '') {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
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
    const cleanBase = video.basename.replace(/^\/+/, '')
    const fileWithExt = /\.(webm|mp4)$/i.test(cleanBase)
      ? cleanBase
      : `${cleanBase}.webm`
    return `${VIDEO_CDN_BASE}${fileWithExt}`
  }

  if (typeof video.filename === 'string' && video.filename.trim()) {
    const cleanFile = video.filename.replace(/^\/+/, '')
    const fileWithExt = /\.(webm|mp4)$/i.test(cleanFile)
      ? cleanFile
      : `${cleanFile}.webm`
    return `${VIDEO_CDN_BASE}${fileWithExt}`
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
    const cleanBase = audio.basename.replace(/^\/+/, '')
    const fileWithExt = /\.(ogg|opus|mp3)$/i.test(cleanBase)
      ? cleanBase
      : `${cleanBase}.ogg`
    return `${AUDIO_CDN_BASE}${fileWithExt}`
  }

  if (typeof audio.filename === 'string' && audio.filename.trim()) {
    const cleanFile = audio.filename.replace(/^\/+/, '')
    const fileWithExt = /\.(ogg|opus|mp3)$/i.test(cleanFile)
      ? cleanFile
      : `${cleanFile}.ogg`
    return `${AUDIO_CDN_BASE}${fileWithExt}`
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

function chooseBestVideos(entries = []) {
  const candidates = []

  for (const entry of entries) {
    if (entry.nsfw) continue
    const videos = unwrapNodes(entry.videos)
    for (const video of videos) {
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

  const uniqueVideoUrls = Array.from(
    new Set(candidates.map((c) => c.videoUrl))
  )
  const firstAudio = candidates.find((c) => c.audioUrl)?.audioUrl || null

  return {
    videoUrl: uniqueVideoUrls[0],
    videoUrls: uniqueVideoUrls.slice(0, 3),
    audioUrl: firstAudio,
  }
}

function formatThemeLabel(type, sequence) {
  if (type === 'IN') {
    return sequence ? `Insert ${sequence}` : 'Insert Song'
  }
  if (type === 'OP') {
    return sequence ? `OP ${sequence}` : 'OP'
  }
  if (type === 'ED') {
    return sequence ? `ED ${sequence}` : 'ED'
  }
  return sequence ? `${type} ${sequence}` : type || 'Tema'
}

function normalizeAnimeThemesRecord(animeRecord, cap) {
  if (!animeRecord) return []
  const rawThemes = unwrapNodes(animeRecord[cap.themesField])
  const normalized = []
  const artistField = cap.artistNameField || 'name'

  for (const theme of rawThemes) {
    const rawType = (theme.type || '').toUpperCase()
    if (!['OP', 'ED', 'IN'].includes(rawType)) continue

    const entries = unwrapNodes(theme[cap.entriesField])
    const best = chooseBestVideos(entries)
    if (!best?.videoUrl) continue

    const song = theme.song || {}
    let artistNames = []
    const perfList = unwrapNodes(song.performances)
    const directArtists = unwrapNodes(song.artists)

    if (perfList.length > 0) {
      artistNames = perfList
        .map((p) => p?.artist?.[artistField])
        .filter(Boolean)
    } else if (directArtists.length > 0) {
      artistNames = directArtists.map((a) => a?.[artistField]).filter(Boolean)
    }
    const uniqueArtists = Array.from(new Set(artistNames))

    normalized.push({
      id: `${animeRecord.id || animeRecord.slug}-${theme.id || theme.slug || normalized.length}`,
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

  return normalized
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

async function fetchThemesLiveFromApi(anilistAnime) {
  const cacheKey = `anime-themes-al-${anilistAnime.id}`

  const cached = getCacheEntry(cacheKey)
  if (cached !== null) {
    if (cached.length === 0) emptyAnimeCache.add(anilistAnime.id)
    return cached
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const promise = (async () => {
    const cap = await getSchemaCapabilities()
    const selection = buildAnimeSelectionBlock(cap)

    let matchedRecord = null
    let succeededAnyQuery = false
    let lastError = null

    if (!matchedRecord && cap.animePagExtIdArg) {
      const arg = cap.animePagExtIdArg
      const extVal =
        arg.baseType === 'Int'
          ? Number(anilistAnime.id)
          : String(anilistAnime.id)

      const argsList = [`${cap.animePagLimitArg}: 3`, `${arg.name}: $extId`]
      if (cap.animePagSiteArg && cap.anilistSiteEnumValue) {
        argsList.push(
          `${cap.animePagSiteArg.name}: ${cap.anilistSiteEnumValue}`
        )
      }

      const queryById = `
        query FetchAnimeByExternalId($extId: ${arg.gqlType}) {
          animePagination(${argsList.join(', ')}) {
            ${cap.paginatorListField} {
              ${selection}
            }
          }
        }
      `

      try {
        const res = await runAnimeThemesGraphQL(queryById, {
          extId: arg.baseKind === 'LIST' ? [extVal] : extVal,
        })
        succeededAnyQuery = true
        const list = res.animePagination?.[cap.paginatorListField] || []
        matchedRecord =
          matchAnilistRecord(list, anilistAnime, cap) || list[0] || null
      } catch (err) {
        lastError = err
      }
    }

    if (!matchedRecord && cap.animePagSearchArg) {
      const searchArg = cap.animePagSearchArg
      const searchTitles = Array.from(
        new Set(
          [anilistAnime.title?.romaji, anilistAnime.title?.english].filter(
            Boolean
          )
        )
      )

      for (const titleQuery of searchTitles) {
        const formattedSearch = searchArg.name.endsWith('_like')
          ? `%${titleQuery}%`
          : titleQuery

        const queryByTitle = `
          query SearchAnimePagination($search: ${searchArg.gqlType}) {
            animePagination(${cap.animePagLimitArg}: 5, ${searchArg.name}: $search) {
              ${cap.paginatorListField} {
                ${selection}
              }
            }
          }
        `
        try {
          const res = await runAnimeThemesGraphQL(queryByTitle, {
            search: formattedSearch,
          })
          succeededAnyQuery = true
          const list = res.animePagination?.[cap.paginatorListField] || []
          matchedRecord = matchAnilistRecord(list, anilistAnime, cap)
          if (matchedRecord) break
        } catch (err) {
          lastError = err
        }
      }
    }

    if (
      !matchedRecord &&
      cap.searchGlobalAnimeField &&
      cap.searchGlobalIsInput
    ) {
      const titleQuery =
        anilistAnime.title?.romaji || anilistAnime.title?.english
      if (titleQuery) {
        const argsFields = [
          `${cap.searchGlobalQueryField}: $q`,
          cap.searchGlobalHasFirst ? 'first: 5' : null,
        ]
          .filter(Boolean)
          .join(', ')

        const queryGlobalSearch = `
          query GlobalSearchAnime($q: String!) {
            search(${cap.searchGlobalArgName}: { ${argsFields} }) {
              ${cap.searchGlobalAnimeField} {
                ${selection}
              }
            }
          }
        `
        try {
          const res = await runAnimeThemesGraphQL(queryGlobalSearch, {
            q: titleQuery,
          })
          succeededAnyQuery = true
          const list = res.search?.[cap.searchGlobalAnimeField] || []
          matchedRecord = matchAnilistRecord(list, anilistAnime, cap)
        } catch (err) {
          lastError = err
        }
      }
    }

    if (!matchedRecord && cap.animeSingleSlugArg) {
      const slugCandidates = buildSlugCandidates(anilistAnime)
      const slugArg = cap.animeSingleSlugArg

      for (const slugCandidate of slugCandidates) {
        const queryBySlug = `
          query FetchAnimeBySlug($slug: ${slugArg.gqlType}) {
            anime(slug: $slug) {
              ${selection}
            }
          }
        `
        try {
          const res = await runAnimeThemesGraphQL(queryBySlug, {
            slug: slugCandidate,
          })
          succeededAnyQuery = true
          if (res.anime) {
            matchedRecord = res.anime
            break
          }
        } catch (err) {
          lastError = err
        }
      }
    }

    if (!succeededAnyQuery && lastError) {
      throw lastError
    }

    const normalized = normalizeAnimeThemesRecord(matchedRecord, cap)
    if (normalized.length === 0) {
      emptyAnimeCache.add(anilistAnime.id)
    }
    setCacheEntry(cacheKey, normalized)
    return normalized
  })().finally(() => {
    inFlightRequests.delete(cacheKey)
  })

  inFlightRequests.set(cacheKey, promise)
  return promise
}

export async function fetchThemesForAnime(anilistAnime) {
  if (!anilistAnime?.id) return []

  // 1. Buscar primero en el snapshot estático (public/data/global-themes.json en memoria)
  const snapshot = await loadStaticThemesSnapshot()
  const key = String(anilistAnime.id)
  if (snapshot && Object.prototype.hasOwnProperty.call(snapshot, key)) {
    const snapThemes = Array.isArray(snapshot[key]) ? snapshot[key] : []
    if (snapThemes.length === 0) {
      emptyAnimeCache.add(anilistAnime.id)
    }
    return snapThemes
  }

  // 2. Solo si el anime no está en el snapshot, fallback en vivo a AnimeThemes
  return fetchThemesLiveFromApi(anilistAnime)
}

function filterThemesByType(themes = [], themeFilter = 'ALL') {
  const validWithVideo = themes.filter((t) => Boolean(t?.videoUrl))
  if (themeFilter === 'ALL') return validWithVideo
  return validWithVideo.filter((t) => t.type === themeFilter)
}

function extractFranchiseTokens(anime) {
  const rawTitles = [anime.title?.romaji, anime.title?.english].filter(Boolean)
  const tokens = new Set()

  for (const title of rawTitles) {
    const words = normalizeTitleText(title).split(' ')
    for (const word of words) {
      if (
        word.length >= 3 &&
        !/^\d+$/.test(word) &&
        !GENERIC_TITLE_WORDS.has(word)
      ) {
        tokens.add(word)
      }
    }
  }
  return tokens
}

function getBaseFranchisePrefix(anime) {
  const raw = anime.title?.english || anime.title?.romaji || ''
  return normalizeTitleText(
    raw
      .split(':')[0]
      .replace(/\b(season|part|cour|final|2nd|3rd|4th)\b.*$/i, '')
  )
}

function scoreCandidateSimilarity(target, candidate) {
  let score = 0
  let isRelative = false

  const targetPrefix = getBaseFranchisePrefix(target)
  const candPrefix = getBaseFranchisePrefix(candidate)
  if (
    targetPrefix.length >= 4 &&
    candPrefix.length >= 4 &&
    (targetPrefix === candPrefix ||
      targetPrefix.includes(candPrefix) ||
      candPrefix.includes(targetPrefix))
  ) {
    score += 55
    isRelative = true
  } else {
    const targetTokens = extractFranchiseTokens(target)
    const candTokens = extractFranchiseTokens(candidate)
    let sharedTitleTokens = 0
    for (const tok of targetTokens) {
      if (candTokens.has(tok)) sharedTitleTokens++
    }
    if (
      sharedTitleTokens >= 2 ||
      (sharedTitleTokens === 1 && targetTokens.size <= 2 && candTokens.size <= 2)
    ) {
      score += 38
      isRelative = true
    }
  }

  const targetTags = new Map(
    (target.tags || []).map((t) => [t.name, Number(t.rank) || 60])
  )
  let tagBonus = 0
  for (const candTag of candidate.tags || []) {
    if (targetTags.has(candTag.name)) {
      const avgRank = (targetTags.get(candTag.name) + (candTag.rank || 60)) / 2
      tagBonus += avgRank >= 80 ? 8 : 5
    }
  }
  score += Math.min(tagBonus, 34)

  const targetGenres = new Set(target.genres || [])
  let genreMatches = 0
  for (const g of candidate.genres || []) {
    if (targetGenres.has(g)) genreMatches++
  }
  score += genreMatches * 7

  const targetStudio = target.studios?.nodes?.[0]?.name
  const candStudio = candidate.studios?.nodes?.[0]?.name
  if (targetStudio && candStudio && targetStudio === candStudio) {
    score += 11
  }

  if (target.source && candidate.source && target.source === candidate.source) {
    score += 4
  }
  if (target.format && candidate.format && target.format === candidate.format) {
    score += 3
  }

  const targetYear = target.seasonYear || target.startDate?.year
  const candYear = candidate.seasonYear || candidate.startDate?.year
  if (targetYear && candYear) {
    const diff = Math.abs(targetYear - candYear)
    if (diff <= 1) score += 7
    else if (diff <= 3) score += 4
    else if (diff <= 6) score += 2
  }

  return { score, isRelative }
}

function buildFourOptions(targetAnime, pool) {
  const targetTitleNorm = normalizeTitleText(
    targetAnime.title?.english || targetAnime.title?.romaji || ''
  )

  const seenTitles = new Set([targetTitleNorm])
  const uniquePool = []

  for (const candidate of pool) {
    if (candidate.id === targetAnime.id) continue
    const candNorm = normalizeTitleText(
      candidate.title?.english || candidate.title?.romaji || ''
    )
    if (!candNorm || seenTitles.has(candNorm)) continue
    seenTitles.add(candNorm)
    uniquePool.push(candidate)
  }

  const scored = uniquePool.map((candidate) => {
    const { score, isRelative } = scoreCandidateSimilarity(
      targetAnime,
      candidate
    )
    return {
      candidate,
      score,
      isRelative,
      jitter: Math.random() * 6,
    }
  })

  scored.sort((a, b) => b.score + b.jitter - (a.score + a.jitter))

  const chosen = []
  const chosenIds = new Set()

  // Como máximo 1 pariente directo si existe en el pool
  const relatives = scored.filter((item) => item.isRelative).slice(0, 1)
  for (const rel of relatives) {
    chosen.push(rel.candidate)
    chosenIds.add(rel.candidate.id)
  }

  const remainingNeeded = 3 - chosen.length
  if (remainingNeeded > 0) {
    const nonRelativeSimilar = scored
      .filter((item) => !chosenIds.has(item.candidate.id) && !item.isRelative)
      .slice(0, 10)
      .sort(() => Math.random() - 0.5)

    for (const item of nonRelativeSimilar.slice(0, remainingNeeded)) {
      chosen.push(item.candidate)
      chosenIds.add(item.candidate.id)
    }

    if (chosen.length < 3) {
      const fallbackPool = scored.filter((item) => !chosenIds.has(item.candidate.id))
      for (const item of fallbackPool.slice(0, 3 - chosen.length)) {
        chosen.push(item.candidate)
        chosenIds.add(item.candidate.id)
      }
    }
  }

  return [targetAnime, ...chosen].sort(() => Math.random() - 0.5)
}

export async function pickPlayableThemeRound({
  pool,
  source = 'global',
  globalLimit = 500,
  themeFilter = 'ALL',
  excludedAnimeIds = [],
}) {
  if (!Array.isArray(pool) || pool.length < 4) {
    throw new Error(
      'Se necesitan al menos 4 animes en la selección para generar las 4 opciones.'
    )
  }

  const excludedSet = new Set(excludedAnimeIds)
  const snapshot = await loadStaticThemesSnapshot()

  // En modo Global Top 250 (o si el snapshot cubre suficientes opciones), resolvemos al instante sin red
  if (source === 'global' && snapshot && typeof snapshot === 'object') {
    const slicedPool = pool.slice(0, globalLimit)
    const snapshotCandidates = slicedPool.filter((anime) => {
      if (excludedSet.has(anime.id)) return false
      const themes = snapshot[String(anime.id)] || []
      return filterThemesByType(themes, themeFilter).length > 0
    })

    if (
      snapshotCandidates.length > 0 &&
      (globalLimit <= 250 || snapshotCandidates.length >= 60)
    ) {
      const pickedAnime =
        snapshotCandidates[
          Math.floor(Math.random() * snapshotCandidates.length)
        ]
      const matchingThemes = filterThemesByType(
        snapshot[String(pickedAnime.id)],
        themeFilter
      )
      const pickedTheme =
        matchingThemes[Math.floor(Math.random() * matchingThemes.length)]

      return {
        anime: pickedAnime,
        theme: pickedTheme,
        options: buildFourOptions(pickedAnime, pool),
      }
    }
  }

  const candidates = pool.filter(
    (anime) => !excludedSet.has(anime.id) && !emptyAnimeCache.has(anime.id)
  )

  // Priorizar en listas los que están en el snapshot o mezclar aleatoriamente
  const shuffledCandidates = [...candidates].sort(() => Math.random() - 0.5)
  const maxAttempts = Math.min(shuffledCandidates.length, 25)

  for (let i = 0; i < maxAttempts; i++) {
    const candidate = shuffledCandidates[i]
    const themes = await fetchThemesForAnime(candidate)
    const matching = filterThemesByType(themes, themeFilter)

    if (matching.length > 0) {
      const pickedTheme = matching[Math.floor(Math.random() * matching.length)]
      return {
        anime: candidate,
        theme: pickedTheme,
        options: buildFourOptions(candidate, pool),
      }
    }
  }

  throw new Error(
    themeFilter === 'IN'
      ? 'No se encontraron Insert Songs reproducibles en estos animes. Prueba con OP + ED + Insert.'
      : 'No se encontraron temas reproducibles en AnimeThemes para estos animes.'
  )
}

export async function prefetchThemeCandidate(pool, excludedAnimeIds = []) {
  if (!Array.isArray(pool) || pool.length === 0) return
  const snapshot = await loadStaticThemesSnapshot()
  const excludedSet = new Set(excludedAnimeIds)

  const candidates = pool.filter((a) => {
    if (excludedSet.has(a.id) || emptyAnimeCache.has(a.id)) return false
    if (snapshot && Object.prototype.hasOwnProperty.call(snapshot, String(a.id))) {
      return false
    }
    return getCacheEntry(`anime-themes-al-${a.id}`) === null
  })

  if (candidates.length === 0) return
  const randomCandidate =
    candidates[Math.floor(Math.random() * candidates.length)]
  try {
    await fetchThemesLiveFromApi(randomCandidate)
  } catch {
    // Prefetch silencioso
  }
}