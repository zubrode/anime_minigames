import { useEffect, useState } from 'react'
import {
  fetchAniCardPool,
  fetchImpostorCharactersGlobal,
  fetchImpostorCharactersMultiplayer,
  fetchImpostorCharactersUser,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'
import ReportModal from '../components/ReportModal'

const IMPOSTOR_STATS_KEY = 'the_impostor_stats_by_key'
const BASE_POINTS_NO_HINT = 20
const BASE_POINTS_WITH_HINT = 10

let cachedTraits = null
let traitsLoadPromise = null

const DIFFICULTY_OPTIONS = [
  {
    id: 'top250',
    label: 'Fácil · Top 250',
    shortLabel: 'Top 250',
    pages: 5,
    multiplier: 1,
    badgeText: '×1 pts',
    activeClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'top500',
    label: 'Normal · Top 500',
    shortLabel: 'Top 500',
    pages: 10,
    multiplier: 1.5,
    badgeText: '×1.5 pts',
    activeClass: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'top750',
    label: 'Difícil · Top 750',
    shortLabel: 'Top 750',
    pages: 15,
    multiplier: 2,
    badgeText: '×2 pts',
    activeClass: 'bg-rose-600 text-white',
  },
]

const DEFAULT_STATS = {
  played: 0,
  won: 0,
  streak: 0,
  bestStreak: 0,
  totalScore: 0,
}

const SOURCE_LABELS = {
  MANGA: 'Manga',
  LIGHT_NOVEL: 'Novela Ligera',
  ORIGINAL: 'Original',
  VISUAL_NOVEL: 'Visual Novel',
  VIDEO_GAME: 'Videojuego',
  WEB_NOVEL: 'Novela Web',
  NOVEL: 'Novela',
  DOUJINSHI: 'Doujinshi',
  ANIME: 'Anime',
  GAME: 'Juego',
  COMIC: 'Cómic',
  MULTIMEDIA_PROJECT: 'Proyecto Multimedia',
  PICTURE_BOOK: 'Libro Ilustrado',
  OTHER: 'Otro',
}

const FORMAT_LABELS = {
  TV: 'Serie TV',
  TV_SHORT: 'TV Corto',
  MOVIE: 'Película',
  SPECIAL: 'Especial',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Musical',
}

const HAIR_COLOR_LABELS = {
  black: 'Negro',
  brown: 'Castaño',
  blonde: 'Rubio',
  white_silver: 'Blanco o Plateado',
  red: 'Rojo',
  pink: 'Rosa',
  blue: 'Azul',
  green: 'Verde',
  purple: 'Morado',
  orange: 'Naranja',
  multicolor: 'Multicolor',
  bald: 'Calvo',
}

const HAIR_LENGTH_LABELS = {
  short: 'Corto',
  medium: 'Media melena',
  long: 'Largo',
  bald: 'Calvo',
}

const EYE_COLOR_LABELS = {
  black: 'Negros',
  brown: 'Marrones',
  blue: 'Azules',
  green: 'Verdes',
  red: 'Rojos',
  yellow_gold: 'Amarillos o Dorados',
  purple: 'Morados',
  grey: 'Grises',
  pink: 'Rosas',
  heterochromia: 'Heterocromía',
  closed_hidden: 'Cerrados u Ocultos',
}

const HEIGHT_LABELS = {
  short: 'Baja (< 1,65 m)',
  average: 'Media (1,65 - 1,94 m)',
  tall: 'Muy alta (≥ 1,95 m)',
}

const AGE_GROUP_LABELS = {
  child: 'Niño/a (< 13)',
  teen: 'Adolescente (13-17)',
  young_adult: 'Adulto joven (18-29)',
  adult: 'Adulto (30-59)',
  elderly_or_immortal: 'Anciano o Inmortal (60+)',
}

const SPECIES_LABELS = {
  human: 'Humano',
  non_human: 'No humano',
}

const FEATURE_LABELS = {
  glasses: 'Gafas',
  scar: 'Cicatriz visible',
  hat_headwear: 'Sombrero o tocado',
  mask_eyepatch: 'Máscara o parche',
  facial_hair: 'Vello facial',
  sword_weapon: 'Espada o arma',
  armor: 'Armadura',
  school_uniform: 'Uniforme escolar',
  suit_tie: 'Traje o corbata',
  wings: 'Alas',
  horns_ears: 'Cuernos u orejas especiales',
  tattoo_markings: 'Tatuajes o marcas',
  cigarette_pipe: 'Cigarrillo o pipa',
}

const OCCUPATION_LABELS = {
  student: 'Estudiante',
  military_soldier: 'Militar, caballero o guardia',
  shinobi_assassin: 'Ninja, asesino o espía',
  pirate_outlaw: 'Pirata, bandido o criminal',
  hunter_adventurer: 'Cazador, aventurero o mercenario',
  athlete: 'Deportista',
  royalty_noble: 'Realeza o nobleza',
  scientist_doctor: 'Científico, médico o inventor',
  mage_clergy: 'Mago, sacerdote o exorcista',
  artist_performer: 'Músico, idol o artista',
  merchant_worker: 'Comerciante o trabajador civil',
  none_wanderer: 'Vagabundo o sin oficio',
}

const COMBAT_STYLE_LABELS = {
  mecha_vehicle: 'Piloto de mecha o vehículo',
  sword_melee_weapon: 'Espada o arma blanca',
  ranged_firearms_bow: 'Armas de fuego o arco',
  melee_martial_arts: 'Lucha cuerpo a cuerpo',
  magic_supernatural: 'Magia o poderes sobrenaturales',
  intellect_strategy: 'Estrategia o intelecto',
  non_combatant: 'No combatiente',
}

const DISTINCTIVE_GENRES = new Set([
  'Sports',
  'Mecha',
  'Horror',
  'Music',
  'Psychological',
  'Mystery',
  'Sci-Fi',
  'Romance',
  'Slice of Life',
  'Supernatural',
  'Thriller',
  'Mahou Shoujo',
])

function shuffleArray(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function getDecade(year) {
  if (!year) return null
  return Math.floor(year / 10) * 10
}

function formatNumber(n) {
  return new Intl.NumberFormat('es-ES').format(n)
}

async function loadCharacterTraits() {
  if (cachedTraits !== null) {
    return cachedTraits
  }

  if (traitsLoadPromise) {
    return traitsLoadPromise
  }

  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const url = `${normalizedBase}data/character-traits.json`

  traitsLoadPromise = fetch(url, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        return {}
      }
      const data = await response.json()
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        cachedTraits = data
        return cachedTraits
      }
      return {}
    })
    .catch(() => ({}))
    .finally(() => {
      traitsLoadPromise = null
    })

  return traitsLoadPromise
}

function buildTraitClues(traits) {
  if (!traits || typeof traits !== 'object') return []

  const clues = []

  if (traits.hairColor && traits.hairColor !== 'unknown') {
    const label = HAIR_COLOR_LABELS[traits.hairColor] || traits.hairColor
    clues.push(`Color de pelo: ${label}`)
  }

  if (
    traits.hairLength &&
    traits.hairLength !== 'unknown' &&
    traits.hairLength !== 'bald'
  ) {
    const label = HAIR_LENGTH_LABELS[traits.hairLength] || traits.hairLength
    clues.push(`Largo de pelo: ${label}`)
  }

  if (traits.eyeColor && traits.eyeColor !== 'unknown') {
    const label = EYE_COLOR_LABELS[traits.eyeColor] || traits.eyeColor
    clues.push(`Color de ojos: ${label}`)
  }

  if (traits.heightCategory && traits.heightCategory !== 'unknown') {
    const label = HEIGHT_LABELS[traits.heightCategory] || traits.heightCategory
    clues.push(`Estatura: ${label}`)
  }

  if (traits.ageGroup && traits.ageGroup !== 'unknown') {
    const label = AGE_GROUP_LABELS[traits.ageGroup] || traits.ageGroup
    clues.push(`Grupo de edad: ${label}`)
  }

  if (traits.species && traits.species !== 'unknown') {
    const label = SPECIES_LABELS[traits.species] || traits.species
    clues.push(`Especie: ${label}`)
  }

  if (Array.isArray(traits.features) && traits.features.length > 0) {
    for (const feat of traits.features) {
      const label = FEATURE_LABELS[feat] || feat
      clues.push(`Rasgo visual: ${label}`)
    }
  }

  if (traits.occupation && traits.occupation !== 'unknown') {
    const label = OCCUPATION_LABELS[traits.occupation] || traits.occupation
    clues.push(`Ocupación: ${label}`)
  }

  if (traits.combatStyle && traits.combatStyle !== 'unknown') {
    const label =
      COMBAT_STYLE_LABELS[traits.combatStyle] || traits.combatStyle
    clues.push(`Estilo de combate: ${label}`)
  }

  return clues
}

function pickBalancedBuilder(candidateBuilders, recentCategoryKeys = []) {
  const byType = new Map()
  for (const builder of candidateBuilders) {
    if (!byType.has(builder.typeKey)) {
      byType.set(builder.typeKey, [])
    }
    byType.get(builder.typeKey).push(builder)
  }

  const allTypes = Array.from(byType.keys())
  const freshTypes = allTypes.filter((t) => !recentCategoryKeys.includes(t))
  const chosenType = pickRandom(freshTypes.length > 0 ? freshTypes : allTypes)
  return pickRandom(byType.get(chosenType))
}

// ======================================================
// GENERADOR DE RONDAS: ANIMES (8 categorías)
// ======================================================

function buildAnimeRound(pool, recentCategoryKeys = []) {
  if (!pool || pool.length < 6) {
    throw new Error('Se necesitan al menos 6 animes para generar una ronda.')
  }

  const candidateBuilders = []

  // 1. Mismo Estudio
  const byStudio = new Map()
  for (const anime of pool) {
    const studio = anime.studios?.nodes?.[0]?.name
    if (!studio) continue
    if (!byStudio.has(studio)) byStudio.set(studio, [])
    byStudio.get(studio).push(anime)
  }
  for (const [studio, items] of byStudio.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((a) => {
      const s = a.studios?.nodes?.[0]?.name
      return s && s !== studio
    })
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'ANIME_STUDIO',
        hintLabel: 'Estudio de animación',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 fueron animados por ${studio}, mientras que ${impostor.title.romaji} es de ${impostor.studios.nodes[0].name}.`,
            detailAccessor: (a) => a.studios?.nodes?.[0]?.name || '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 2. Mismo Año
  const byYear = new Map()
  for (const anime of pool) {
    if (!anime.seasonYear) continue
    if (!byYear.has(anime.seasonYear)) byYear.set(anime.seasonYear, [])
    byYear.get(anime.seasonYear).push(anime)
  }
  for (const [year, items] of byYear.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter(
      (a) => a.seasonYear && Math.abs(a.seasonYear - year) >= 3
    )
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'ANIME_YEAR',
        hintLabel: 'Año de estreno',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 se estrenaron en ${year}, mientras que ${impostor.title.romaji} es de ${impostor.seasonYear}.`,
            detailAccessor: (a) =>
              a.seasonYear ? `Año ${a.seasonYear}` : '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 3. Misma Década
  const byDecade = new Map()
  for (const anime of pool) {
    const dec = getDecade(anime.seasonYear)
    if (!dec) continue
    if (!byDecade.has(dec)) byDecade.set(dec, [])
    byDecade.get(dec).push(anime)
  }
  for (const [dec, items] of byDecade.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((a) => {
      const d = getDecade(a.seasonYear)
      return d && d !== dec && Math.abs(a.seasonYear - (dec + 5)) >= 6
    })
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'ANIME_DECADE',
        hintLabel: 'Década de estreno',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 se estrenaron en los años ${dec}s, mientras que ${impostor.title.romaji} es de ${impostor.seasonYear}.`,
            detailAccessor: (a) =>
              a.seasonYear ? `Año ${a.seasonYear}` : '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 4. Mismo Formato
  const byFormat = new Map()
  for (const anime of pool) {
    if (!anime.format) continue
    if (!byFormat.has(anime.format)) byFormat.set(anime.format, [])
    byFormat.get(anime.format).push(anime)
  }
  for (const [format, items] of byFormat.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((a) => a.format && a.format !== format)
    if (impostors.length > 0) {
      const fmtLabel = FORMAT_LABELS[format] || format
      candidateBuilders.push({
        typeKey: 'ANIME_FORMAT',
        hintLabel: 'Formato de emisión',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel = FORMAT_LABELS[impostor.format] || impostor.format
          return {
            explanation: `Los otros 3 tienen formato ${fmtLabel}, mientras que ${impostor.title.romaji} es ${impLabel}.`,
            detailAccessor: (a) => FORMAT_LABELS[a.format] || a.format || '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 5. Misma Fuente original
  const bySource = new Map()
  for (const anime of pool) {
    if (!anime.source) continue
    if (!bySource.has(anime.source)) bySource.set(anime.source, [])
    bySource.get(anime.source).push(anime)
  }
  for (const [source, items] of bySource.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((a) => a.source && a.source !== source)
    if (impostors.length > 0) {
      const srcLabel = SOURCE_LABELS[source] || source
      candidateBuilders.push({
        typeKey: 'ANIME_SOURCE',
        hintLabel: 'Material de origen (Fuente)',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel = SOURCE_LABELS[impostor.source] || impostor.source
          return {
            explanation: `Los otros 3 adaptan o parten de ${srcLabel}, mientras que ${impostor.title.romaji} viene de ${impLabel}.`,
            detailAccessor: (a) => SOURCE_LABELS[a.source] || a.source || '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 6. Mismo Género distintivo
  const byGenre = new Map()
  for (const anime of pool) {
    for (const genre of anime.genres || []) {
      if (!byGenre.has(genre)) byGenre.set(genre, [])
      byGenre.get(genre).push(anime)
    }
  }
  const distinctiveEntries = Array.from(byGenre.entries()).filter(([g]) =>
    DISTINCTIVE_GENRES.has(g)
  )
  const genreEntries =
    distinctiveEntries.length > 0
      ? distinctiveEntries
      : Array.from(byGenre.entries())

  for (const [genre, items] of genreEntries) {
    if (items.length < 3) continue
    const impostors = pool.filter((a) => !(a.genres || []).includes(genre))
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'ANIME_GENRE',
        hintLabel: 'Género compartido',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 pertenecen al género ${genre}, mientras que ${impostor.title.romaji} no tiene ese género.`,
            detailAccessor: (a) =>
              (a.genres || []).slice(0, 2).join(', ') || '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 7. Misma Etiqueta temática (Tag sin spoilers)
  const byTag = new Map()
  for (const anime of pool) {
    for (const tag of anime.tags || []) {
      if (tag.rank < 65) continue
      if (!byTag.has(tag.name)) byTag.set(tag.name, [])
      byTag.get(tag.name).push(anime)
    }
  }
  for (const [tagName, items] of byTag.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter(
      (a) => !(a.tags || []).some((t) => t.name === tagName)
    )
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'ANIME_TAG',
        hintLabel: 'Etiqueta temática (Tag)',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 comparten la etiqueta "${tagName}", mientras que ${impostor.title.romaji} no la tiene.`,
            detailAccessor: (a) =>
              (a.tags || []).slice(0, 2).map((t) => t.name).join(', ') || '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 8. Mismo Rango de puntuación (con brecha clara)
  const highRated = pool.filter((a) => a.averageScore && a.averageScore >= 85)
  const lowerRated = pool.filter(
    (a) => a.averageScore && a.averageScore <= 76
  )
  if (highRated.length >= 3 && lowerRated.length >= 1) {
    candidateBuilders.push({
      typeKey: 'ANIME_SCORE_RANGE',
      hintLabel: 'Rango de puntuación en AniList',
      build: () => {
        const innocents = shuffleArray(highRated).slice(0, 3)
        const impostor = pickRandom(lowerRated)
        return {
          explanation: `Los otros 3 tienen nota de obra maestra (≥ 85/100), mientras que ${impostor.title.romaji} tiene ${impostor.averageScore}/100.`,
          detailAccessor: (a) =>
            a.averageScore ? `Nota: ${a.averageScore}/100` : '—',
          innocents,
          impostor,
        }
      },
    })
  }
  if (lowerRated.length >= 3 && highRated.length >= 1) {
    candidateBuilders.push({
      typeKey: 'ANIME_SCORE_RANGE',
      hintLabel: 'Rango de puntuación en AniList',
      build: () => {
        const innocents = shuffleArray(lowerRated).slice(0, 3)
        const impostor = pickRandom(highRated)
        return {
          explanation: `Los otros 3 tienen nota ≤ 76/100, mientras que ${impostor.title.romaji} destaca con ${impostor.averageScore}/100.`,
          detailAccessor: (a) =>
            a.averageScore ? `Nota: ${a.averageScore}/100` : '—',
          innocents,
          impostor,
        }
      },
    })
  }

  if (candidateBuilders.length === 0) {
    throw new Error(
      'No se pudieron encontrar suficientes vínculos en este catálogo para El Impostor.'
    )
  }

  const chosenBuilder = pickBalancedBuilder(
    candidateBuilders,
    recentCategoryKeys
  )
  const built = chosenBuilder.build()

  const cards = shuffleArray([
    ...built.innocents.map((item) => ({
      id: item.id,
      name: item.title.romaji,
      secondaryName:
        item.title.english && item.title.english !== item.title.romaji
          ? item.title.english
          : null,
      image: item.coverImage?.large || '',
      isImpostor: false,
      revealDetail: built.detailAccessor(item),
      traits: null,
    })),
    {
      id: built.impostor.id,
      name: built.impostor.title.romaji,
      secondaryName:
        built.impostor.title.english &&
        built.impostor.title.english !== built.impostor.title.romaji
          ? built.impostor.title.english
          : null,
      image: built.impostor.coverImage?.large || '',
      isImpostor: true,
      revealDetail: built.detailAccessor(built.impostor),
      traits: null,
    },
  ])

  return {
    typeKey: chosenBuilder.typeKey,
    hintLabel: chosenBuilder.hintLabel,
    explanation: built.explanation,
    cards,
  }
}

// ======================================================
// GENERADOR DE RONDAS: PERSONAJES (Vínculos clásicos + Rasgos físicos)
// ======================================================

function buildCharacterRound(pool, recentCategoryKeys = []) {
  if (!pool || pool.length < 6) {
    throw new Error('Se necesitan al menos 6 personajes para generar una ronda.')
  }

  const candidateBuilders = []

  // 1. Mismo Anime
  const byAnime = new Map()
  for (const char of pool) {
    for (const animeId of char.allAnimeIds) {
      if (!byAnime.has(animeId)) byAnime.set(animeId, [])
      byAnime.get(animeId).push(char)
    }
  }
  for (const [animeId, items] of byAnime.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => !c.allAnimeIds.includes(animeId))
    if (impostors.length > 0) {
      const sampleAnimeTitle =
        items.find((c) => c.primaryAnimeId === animeId)?.primaryAnimeTitle ||
        items[0].primaryAnimeTitle
      candidateBuilders.push({
        typeKey: 'CHAR_SAME_ANIME',
        hintLabel: 'Anime de origen',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 aparecen en ${sampleAnimeTitle}, mientras que ${impostor.name} pertenece a ${impostor.primaryAnimeTitle}.`,
            detailAccessor: (c) =>
              c.allAnimeIds.includes(animeId)
                ? sampleAnimeTitle
                : c.primaryAnimeTitle,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 2. Mismo Seiyuu (Voz JP)
  const byVa = new Map()
  for (const char of pool) {
    if (!char.primaryVa) continue
    const vaId = char.primaryVa.id
    if (!byVa.has(vaId)) byVa.set(vaId, [])
    byVa.get(vaId).push(char)
  }
  for (const [vaId, items] of byVa.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => !c.allVaIds.includes(vaId))
    if (impostors.length > 0) {
      const vaName = items[0].primaryVa.name
      candidateBuilders.push({
        typeKey: 'CHAR_SAME_VA',
        hintLabel: 'Mismo Seiyuu (Actor de voz JP)',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impVa = impostor.primaryVa?.name || 'Otro seiyuu'
          return {
            explanation: `Los otros 3 comparten al seiyuu ${vaName}, mientras que la voz de ${impostor.name} es ${impVa}.`,
            detailAccessor: (c) =>
              c.primaryVa ? `🎙️ ${c.primaryVa.name}` : '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 3. Mismo Estudio de su anime
  const byStudio = new Map()
  for (const char of pool) {
    if (!char.primaryStudio) continue
    if (!byStudio.has(char.primaryStudio)) byStudio.set(char.primaryStudio, [])
    byStudio.get(char.primaryStudio).push(char)
  }
  for (const [studio, items] of byStudio.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter(
      (c) => c.primaryStudio && !c.allStudioNames.includes(studio)
    )
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'CHAR_ANIME_STUDIO',
        hintLabel: 'Estudio de animación de su anime',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 pertenecen a animes de ${studio}, mientras que ${impostor.name} (${impostor.primaryAnimeTitle}) es de ${impostor.primaryStudio}.`,
            detailAccessor: (c) =>
              `${c.primaryAnimeTitle} (${c.primaryStudio || '—'})`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 4. Misma Temática / Género de su anime
  const byTheme = new Map()
  for (const char of pool) {
    const themeTokens = new Set([
      ...char.primaryGenres.filter((g) => DISTINCTIVE_GENRES.has(g)),
      ...char.primaryTags,
    ])
    for (const token of themeTokens) {
      if (!byTheme.has(token)) byTheme.set(token, [])
      byTheme.get(token).push(char)
    }
  }
  for (const [theme, items] of byTheme.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter(
      (c) => !c.allGenres.includes(theme) && !c.allTagNames.includes(theme)
    )
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'CHAR_ANIME_THEME',
        hintLabel: 'Temática o género de su anime',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 salen en animes de "${theme}", mientras que ${impostor.name} (${impostor.primaryAnimeTitle}) no pertenece a esa temática.`,
            detailAccessor: (c) => c.primaryAnimeTitle,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 5. Misma Década de debut
  const byDecade = new Map()
  for (const char of pool) {
    const dec = getDecade(char.debutYear)
    if (!dec) continue
    if (!byDecade.has(dec)) byDecade.set(dec, [])
    byDecade.get(dec).push(char)
  }
  for (const [dec, items] of byDecade.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const d = getDecade(c.debutYear)
      return d && d !== dec && Math.abs(c.debutYear - (dec + 5)) >= 6
    })
    if (impostors.length > 0) {
      candidateBuilders.push({
        typeKey: 'CHAR_DEBUT_DECADE',
        hintLabel: 'Década de debut en anime',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 debutaron en anime en los años ${dec}s, mientras que ${impostor.name} debutó en ${impostor.debutYear}.`,
            detailAccessor: (c) =>
              c.debutYear ? `Debut: ${c.debutYear} (${c.primaryAnimeTitle})` : '—',
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 6. Mismo Rol estricto (Protagonista MAIN vs Secundario SUPPORTING)
  const mainChars = pool.filter((c) => c.strictRole === 'MAIN')
  const supportingChars = pool.filter((c) => c.strictRole === 'SUPPORTING')
  if (mainChars.length >= 3 && supportingChars.length >= 1) {
    candidateBuilders.push({
      typeKey: 'CHAR_ROLE',
      hintLabel: 'Rol del personaje (Protagonista vs Secundario)',
      build: () => {
        const innocents = shuffleArray(mainChars).slice(0, 3)
        const impostor = pickRandom(supportingChars)
        return {
          explanation: `Los otros 3 son protagonistas principales (MAIN), mientras que ${impostor.name} tiene rol secundario (SUPPORTING).`,
          detailAccessor: (c) =>
            c.strictRole === 'MAIN'
              ? `Protagonista (${c.primaryAnimeTitle})`
              : `Secundario (${c.primaryAnimeTitle})`,
          innocents,
          impostor,
        }
      },
    })
  }
  if (supportingChars.length >= 3 && mainChars.length >= 1) {
    candidateBuilders.push({
      typeKey: 'CHAR_ROLE',
      hintLabel: 'Rol del personaje (Protagonista vs Secundario)',
      build: () => {
        const innocents = shuffleArray(supportingChars).slice(0, 3)
        const impostor = pickRandom(mainChars)
        return {
          explanation: `Los otros 3 son personajes secundarios (SUPPORTING), mientras que ${impostor.name} es protagonista principal (MAIN).`,
          detailAccessor: (c) =>
            c.strictRole === 'MAIN'
              ? `Protagonista (${c.primaryAnimeTitle})`
              : `Secundario (${c.primaryAnimeTitle})`,
          innocents,
          impostor,
        }
      },
    })
  }

  // 7. Mismo Rango de Popularidad (brecha mínima 4x en favoritos)
  const sortedByFavs = [...pool].sort((a, b) => b.favourites - a.favourites)
  const topQuartileCount = Math.max(3, Math.floor(sortedByFavs.length * 0.25))
  const bottomQuartileCount = Math.max(3, Math.floor(sortedByFavs.length * 0.3))

  const veryPopularGroup = sortedByFavs.slice(0, topQuartileCount)
  const minPopularFavs =
    veryPopularGroup[veryPopularGroup.length - 1]?.favourites || 0
  const lowPopImpostors = sortedByFavs.filter(
    (c) => c.favourites > 0 && c.favourites <= Math.floor(minPopularFavs / 4)
  )

  if (veryPopularGroup.length >= 3 && lowPopImpostors.length >= 1) {
    candidateBuilders.push({
      typeKey: 'CHAR_POPULARITY_RANGE',
      hintLabel: 'Rango de popularidad (Favoritos en AniList)',
      build: () => {
        const innocents = shuffleArray(veryPopularGroup).slice(0, 3)
        const minInnocent = Math.min(...innocents.map((c) => c.favourites))
        const validImps = lowPopImpostors.filter(
          (c) => c.favourites <= Math.floor(minInnocent / 4)
        )
        const impostor = pickRandom(
          validImps.length > 0 ? validImps : lowPopImpostors
        )
        return {
          explanation: `Los otros 3 superan los ${formatNumber(minInnocent)} favoritos en AniList, mientras que ${impostor.name} tiene ${formatNumber(impostor.favourites)} favoritos.`,
          detailAccessor: (c) => `❤️ ${formatNumber(c.favourites)} favs`,
          innocents,
          impostor,
        }
      },
    })
  }

  const lessPopularGroup = sortedByFavs.slice(-bottomQuartileCount)
  const maxLessFavs = lessPopularGroup[0]?.favourites || 0
  const highPopImpostors = sortedByFavs.filter(
    (c) => c.favourites >= Math.max(1, maxLessFavs * 4)
  )

  if (lessPopularGroup.length >= 3 && highPopImpostors.length >= 1) {
    candidateBuilders.push({
      typeKey: 'CHAR_POPULARITY_RANGE',
      hintLabel: 'Rango de popularidad (Favoritos en AniList)',
      build: () => {
        const innocents = shuffleArray(lessPopularGroup).slice(0, 3)
        const maxInnocent = Math.max(...innocents.map((c) => c.favourites))
        const validImps = highPopImpostors.filter(
          (c) => c.favourites >= maxInnocent * 4
        )
        const impostor = pickRandom(
          validImps.length > 0 ? validImps : highPopImpostors
        )
        return {
          explanation: `Los otros 3 tienen menos de ${formatNumber(maxInnocent + 1)} favoritos, mientras que ${impostor.name} es un icono con ${formatNumber(impostor.favourites)} favoritos.`,
          detailAccessor: (c) => `❤️ ${formatNumber(c.favourites)} favs`,
          innocents,
          impostor,
        }
      },
    })
  }

  // 8. Rasgos físicos: Color de pelo
  const byHairColor = new Map()
  for (const char of pool) {
    const val = char.traits?.hairColor
    if (!val || val === 'unknown') continue
    if (!byHairColor.has(val)) byHairColor.set(val, [])
    byHairColor.get(val).push(char)
  }
  for (const [hairColor, items] of byHairColor.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.hairColor
      return val && val !== 'unknown' && val !== hairColor
    })
    if (impostors.length > 0) {
      const label = HAIR_COLOR_LABELS[hairColor] || hairColor
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_HAIR_COLOR',
        hintLabel: 'Color de pelo',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            HAIR_COLOR_LABELS[impostor.traits.hairColor] ||
            impostor.traits.hairColor
          return {
            explanation: `Los otros 3 comparten el color de pelo ${label}, mientras que ${impostor.name} tiene color de pelo ${impLabel}.`,
            detailAccessor: (c) =>
              `Color de pelo: ${HAIR_COLOR_LABELS[c.traits?.hairColor] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 9. Rasgos físicos: Largo de pelo (ignorando 'unknown' y 'bald')
  const byHairLength = new Map()
  for (const char of pool) {
    const val = char.traits?.hairLength
    if (!val || val === 'unknown' || val === 'bald') continue
    if (!byHairLength.has(val)) byHairLength.set(val, [])
    byHairLength.get(val).push(char)
  }
  for (const [hairLength, items] of byHairLength.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.hairLength
      return val && val !== 'unknown' && val !== hairLength
    })
    if (impostors.length > 0) {
      const label = HAIR_LENGTH_LABELS[hairLength] || hairLength
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_HAIR_LENGTH',
        hintLabel: 'Largo de pelo',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            HAIR_LENGTH_LABELS[impostor.traits.hairLength] ||
            impostor.traits.hairLength
          return {
            explanation: `Los otros 3 tienen el largo de pelo ${label}, mientras que ${impostor.name} tiene largo de pelo ${impLabel}.`,
            detailAccessor: (c) =>
              `Largo de pelo: ${HAIR_LENGTH_LABELS[c.traits?.hairLength] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 10. Rasgos físicos: Color de ojos
  const byEyeColor = new Map()
  for (const char of pool) {
    const val = char.traits?.eyeColor
    if (!val || val === 'unknown') continue
    if (!byEyeColor.has(val)) byEyeColor.set(val, [])
    byEyeColor.get(val).push(char)
  }
  for (const [eyeColor, items] of byEyeColor.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.eyeColor
      return val && val !== 'unknown' && val !== eyeColor
    })
    if (impostors.length > 0) {
      const label = EYE_COLOR_LABELS[eyeColor] || eyeColor
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_EYE_COLOR',
        hintLabel: 'Color de ojos',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            EYE_COLOR_LABELS[impostor.traits.eyeColor] ||
            impostor.traits.eyeColor
          return {
            explanation: `Los otros 3 tienen ojos ${label}, mientras que ${impostor.name} tiene ojos ${impLabel}.`,
            detailAccessor: (c) =>
              `Color de ojos: ${EYE_COLOR_LABELS[c.traits?.eyeColor] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 11. Rasgos físicos: Estatura
  const byHeight = new Map()
  for (const char of pool) {
    const val = char.traits?.heightCategory
    if (!val || val === 'unknown') continue
    if (!byHeight.has(val)) byHeight.set(val, [])
    byHeight.get(val).push(char)
  }
  for (const [heightCat, items] of byHeight.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.heightCategory
      return val && val !== 'unknown' && val !== heightCat
    })
    if (impostors.length > 0) {
      const label = HEIGHT_LABELS[heightCat] || heightCat
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_HEIGHT',
        hintLabel: 'Estatura del personaje',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            HEIGHT_LABELS[impostor.traits.heightCategory] ||
            impostor.traits.heightCategory
          return {
            explanation: `Los otros 3 tienen estatura ${label}, mientras que ${impostor.name} tiene estatura ${impLabel}.`,
            detailAccessor: (c) =>
              `Estatura: ${HEIGHT_LABELS[c.traits?.heightCategory] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 12. Rasgos físicos: Grupo de edad
  const byAgeGroup = new Map()
  for (const char of pool) {
    const val = char.traits?.ageGroup
    if (!val || val === 'unknown') continue
    if (!byAgeGroup.has(val)) byAgeGroup.set(val, [])
    byAgeGroup.get(val).push(char)
  }
  for (const [ageGroup, items] of byAgeGroup.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.ageGroup
      return val && val !== 'unknown' && val !== ageGroup
    })
    if (impostors.length > 0) {
      const label = AGE_GROUP_LABELS[ageGroup] || ageGroup
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_AGE_GROUP',
        hintLabel: 'Grupo de edad',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            AGE_GROUP_LABELS[impostor.traits.ageGroup] ||
            impostor.traits.ageGroup
          return {
            explanation: `Los otros 3 pertenecen al grupo de edad ${label}, mientras que ${impostor.name} es ${impLabel}.`,
            detailAccessor: (c) =>
              `Grupo de edad: ${AGE_GROUP_LABELS[c.traits?.ageGroup] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 13. Rasgos físicos: Especie (Humano vs No humano)
  const bySpecies = new Map()
  for (const char of pool) {
    const val = char.traits?.species
    if (!val || val === 'unknown') continue
    if (!bySpecies.has(val)) bySpecies.set(val, [])
    bySpecies.get(val).push(char)
  }
  for (const [species, items] of bySpecies.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.species
      return val && val !== 'unknown' && val !== species
    })
    if (impostors.length > 0) {
      const label = SPECIES_LABELS[species] || species
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_SPECIES',
        hintLabel: 'Especie (Humano / No humano)',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            SPECIES_LABELS[impostor.traits.species] || impostor.traits.species
          return {
            explanation: `Los otros 3 son de especie: ${label}, mientras que ${impostor.name} es ${impLabel}.`,
            detailAccessor: (c) =>
              `Especie: ${SPECIES_LABELS[c.traits?.species] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 14. Rasgos físicos: Rasgos visuales / accesorios (features)
  const byFeature = new Map()
  for (const char of pool) {
    const features = char.traits?.features
    if (!Array.isArray(features) || features.length === 0) continue
    for (const feat of features) {
      if (!byFeature.has(feat)) byFeature.set(feat, [])
      byFeature.get(feat).push(char)
    }
  }
  for (const [feat, items] of byFeature.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter(
      (c) =>
        c.traits &&
        Array.isArray(c.traits.features) &&
        !c.traits.features.includes(feat)
    )
    if (impostors.length > 0) {
      const label = FEATURE_LABELS[feat] || feat
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_FEATURE',
        hintLabel: 'Rasgo visual o accesorio',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          return {
            explanation: `Los otros 3 comparten el rasgo visual "${label}", mientras que ${impostor.name} no lo tiene.`,
            detailAccessor: (c) => {
              if (c.traits?.features?.includes(feat)) {
                return `Rasgo visual: ${label}`
              }
              return `Sin ${label.toLowerCase()}`
            },
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 15. Ocupación / Rol social
  const byOccupation = new Map()
  for (const char of pool) {
    const val = char.traits?.occupation
    if (!val || val === 'unknown') continue
    if (!byOccupation.has(val)) byOccupation.set(val, [])
    byOccupation.get(val).push(char)
  }
  for (const [occupation, items] of byOccupation.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.occupation
      return val && val !== 'unknown' && val !== occupation
    })
    if (impostors.length > 0) {
      const label = OCCUPATION_LABELS[occupation] || occupation
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_OCCUPATION',
        hintLabel: 'Ocupación o rol social',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            OCCUPATION_LABELS[impostor.traits.occupation] ||
            impostor.traits.occupation
          return {
            explanation: `Los otros 3 comparten la ocupación "${label}", mientras que ${impostor.name} es ${impLabel}.`,
            detailAccessor: (c) =>
              `Ocupación: ${OCCUPATION_LABELS[c.traits?.occupation] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  // 16. Estilo de combate
  const byCombatStyle = new Map()
  for (const char of pool) {
    const val = char.traits?.combatStyle
    if (!val || val === 'unknown') continue
    if (!byCombatStyle.has(val)) byCombatStyle.set(val, [])
    byCombatStyle.get(val).push(char)
  }
  for (const [combatStyle, items] of byCombatStyle.entries()) {
    if (items.length < 3) continue
    const impostors = pool.filter((c) => {
      const val = c.traits?.combatStyle
      return val && val !== 'unknown' && val !== combatStyle
    })
    if (impostors.length > 0) {
      const label = COMBAT_STYLE_LABELS[combatStyle] || combatStyle
      candidateBuilders.push({
        typeKey: 'CHAR_TRAIT_COMBAT_STYLE',
        hintLabel: 'Estilo de combate o habilidad',
        build: () => {
          const innocents = shuffleArray(items).slice(0, 3)
          const impostor = pickRandom(impostors)
          const impLabel =
            COMBAT_STYLE_LABELS[impostor.traits.combatStyle] ||
            impostor.traits.combatStyle
          return {
            explanation: `Los otros 3 tienen como estilo de combate "${label}", mientras que ${impostor.name} usa ${impLabel}.`,
            detailAccessor: (c) =>
              `Combate: ${COMBAT_STYLE_LABELS[c.traits?.combatStyle] || '—'}`,
            innocents,
            impostor,
          }
        },
      })
    }
  }

  if (candidateBuilders.length === 0) {
    throw new Error(
      'No se pudieron encontrar suficientes vínculos entre los personajes de esta lista.'
    )
  }

  const chosenBuilder = pickBalancedBuilder(
    candidateBuilders,
    recentCategoryKeys
  )
  const built = chosenBuilder.build()

  const cards = shuffleArray([
    ...built.innocents.map((item) => ({
      id: item.id,
      name: item.name,
      secondaryName: null,
      image: item.image,
      isImpostor: false,
      revealDetail: built.detailAccessor(item),
      traits: item.traits || null,
    })),
    {
      id: built.impostor.id,
      name: built.impostor.name,
      secondaryName: null,
      image: built.impostor.image,
      isImpostor: true,
      revealDetail: built.detailAccessor(built.impostor),
      traits: built.impostor.traits || null,
    },
  ])

  return {
    typeKey: chosenBuilder.typeKey,
    hintLabel: chosenBuilder.hintLabel,
    explanation: built.explanation,
    cards,
  }
}

function generateRound(pool, mode, recentCategoryKeys = []) {
  return mode === 'characters'
    ? buildCharacterRound(pool, recentCategoryKeys)
    : buildAnimeRound(pool, recentCategoryKeys)
}

async function loadImpostorPool(
  source,
  mode,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (mode === 'characters') {
    let charsPromise
    if (source === 'multi' && player1 && player2) {
      charsPromise = fetchImpostorCharactersMultiplayer(
        player1.name,
        player2.name,
        combineMode,
        includePlanning
      )
    } else {
      const singlePlayer = player1 || player2
      if (source === 'user' && singlePlayer) {
        charsPromise = fetchImpostorCharactersUser(
          singlePlayer.name,
          includePlanning
        )
      } else {
        charsPromise = fetchImpostorCharactersGlobal(globalPages)
      }
    }

    const [chars, traitsMap] = await Promise.all([
      charsPromise,
      loadCharacterTraits(),
    ])

    return chars.map((char) => ({
      ...char,
      traits: traitsMap[String(char.id)] || null,
    }))
  }

  if (source === 'multi' && player1 && player2) {
    return fetchMultiplayerAniCardPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  }
  const singlePlayer = player1 || player2
  if (source === 'user' && singlePlayer) {
    return fetchUserAniCardPool(singlePlayer.name, includePlanning)
  }
  return fetchAniCardPool(globalPages)
}

function TheImpostor({
  player1,
  player2,
  combineMode,
  includePlanning,
  versus,
  onSaveScore,
}) {
  const isMultiplayerReady = Boolean(player1 && player2)
  const singlePlayer = player1 || player2

  const [source, setSource] = useState(() =>
    isMultiplayerReady ? 'multi' : 'global'
  )
  const [difficulty, setDifficulty] = useState('top500')
  const [mode, setMode] = useState('animes')
  const [pool, setPool] = useState([])
  const [round, setRound] = useState(null)
  const [recentCategories, setRecentCategories] = useState([])
  const [hintRevealed, setHintRevealed] = useState(false)
  const [selectedCardId, setSelectedCardId] = useState(null)
  const [reportEntity, setReportEntity] = useState(null)
  const [currentScore, setCurrentScore] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(IMPOSTOR_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1
  const pointsNoHint = Math.round(BASE_POINTS_NO_HINT * multiplier)
  const pointsWithHint = Math.round(BASE_POINTS_WITH_HINT * multiplier)

  let statsKey = `global-${difficulty}-${mode}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}-${mode}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}-${mode}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  useEffect(() => {
    let isCancelled = false

    loadImpostorPool(
      source,
      mode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        const firstRound = generateRound(data, mode, [])
        setPool(data)
        setRound(firstRound)
        setRecentCategories([firstRound.typeKey])
        setHintRevealed(false)
        setSelectedCardId(null)
        setCurrentScore(0)
        setScoreRowId(null)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los datos de El Impostor')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    mode,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
  ])

  function getModeLabel() {
    const typeText = mode === 'characters' ? 'Personajes' : 'Animes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${typeText}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${typeText}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${typeText}`
  }

  function saveStats(updatedStats) {
    const nextStatsByKey = { ...statsByKey, [statsKey]: updatedStats }
    setStatsByKey(nextStatsByKey)
    localStorage.setItem(IMPOSTOR_STATS_KEY, JSON.stringify(nextStatsByKey))
  }

  function handleRetry() {
    setLoading(true)
    setError(null)

    loadImpostorPool(
      source,
      mode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        const firstRound = generateRound(data, mode, [])
        setPool(data)
        setRound(firstRound)
        setRecentCategories([firstRound.typeKey])
        setHintRevealed(false)
        setSelectedCardId(null)
        setCurrentScore(0)
        setScoreRowId(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los datos de El Impostor')
        setLoading(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loading) return
    setLoading(true)
    setError(null)
    setDifficulty(newDifficulty)
  }

  function handleSelectMode(newMode) {
    if (newMode === mode || loading) return
    setLoading(true)
    setError(null)
    setMode(newMode)
  }

  async function handleChooseCard(card) {
    if (!round || selectedCardId !== null) return

    setSelectedCardId(card.id)
    const isCorrect = card.isImpostor

    if (isCorrect) {
      const earned = hintRevealed ? pointsWithHint : pointsNoHint
      const nextStreak = stats.streak + 1

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, earned)
      } else {
        const nextTotal = currentScore + earned
        setCurrentScore(nextTotal)
        saveStats({
          ...stats,
          played: stats.played + 1,
          won: stats.won + 1,
          streak: nextStreak,
          bestStreak: Math.max(stats.bestStreak, nextStreak),
          totalScore: stats.totalScore + earned,
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'the-impostor',
          modeLabel: getModeLabel(),
          score: nextTotal,
          details: {
            streak: nextStreak,
            correct: nextStreak,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      }
      return
    }

    if (!versus?.enabled) {
      setCurrentScore(0)
      setScoreRowId(null)
      saveStats({
        ...stats,
        played: stats.played + 1,
        streak: 0,
      })
    }
  }

  function handleNextRound() {
    if (!pool.length) return
    try {
      const nextRound = generateRound(pool, mode, recentCategories.slice(-4))
      setRound(nextRound)
      setRecentCategories((prev) => [...prev.slice(-5), nextRound.typeKey])
      setHintRevealed(false)
      setSelectedCardId(null)

      if (versus?.enabled) {
        versus.onNextTurn()
      }
    } catch (err) {
      setError(err.message)
    }
  }

  const hasAnswered = selectedCardId !== null
  const pickedCard = round?.cards.find((c) => c.id === selectedCardId)
  const wasCorrect = Boolean(pickedCard?.isImpostor)
  const impostorCard = round?.cards.find((c) => c.isImpostor)
  const impostorTraitClues =
    hasAnswered && mode === 'characters'
      ? buildTraitClues(impostorCard?.traits)
      : []

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            onClick={() => handleSelectSource('global')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              source === 'global'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({activeDifficulty.shortLabel})
          </button>

          <button
            onClick={() => handleSelectSource('user')}
            disabled={loading || !singlePlayer}
            title={
              singlePlayer
                ? `Jugar con la lista de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-rose-600 text-white cursor-pointer'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer'
            }`}
          >
            📋{' '}
            {singlePlayer
              ? `Lista de @${singlePlayer.name}`
              : 'Tu lista (conecta arriba)'}
          </button>

          {isMultiplayerReady && (
            <button
              onClick={() => handleSelectSource('multi')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'multi'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectDifficulty(opt.id)}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  difficulty === opt.id
                    ? opt.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}{' '}
                <span className="opacity-80">({opt.badgeText})</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Categoría:
          </span>
          <button
            onClick={() => handleSelectMode('animes')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'animes'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🎬 Animes (8 vínculos)
          </button>
          <button
            onClick={() => handleSelectMode('characters')}
            disabled={loading}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'characters'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🧑‍🎤 Personajes (16 vínculos)
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Buscando infiltrados...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{error}</p>
          <button
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-lime-500/30 text-sm">
              Premio:{' '}
              <strong className="text-lime-400">
                +{hintRevealed ? pointsWithHint : pointsNoHint} pts
              </strong>
              {multiplier > 1 && (
                <span className="ml-1.5 text-[11px] font-bold text-amber-300">
                  (×{multiplier})
                </span>
              )}
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  🔥 Racha:{' '}
                  <strong className="text-amber-400">{stats.streak}</strong>{' '}
                  <span className="text-slate-500 text-xs">
                    (Máx: {stats.bestStreak})
                  </span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  ⭐ Racha pts:{' '}
                  <strong className="text-indigo-300">{currentScore}</strong>
                </div>
              </>
            )}

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
              Catálogo: {pool.length}{' '}
              {mode === 'characters' ? 'personajes' : 'animes'}
            </div>
          </div>

          <div className="max-w-2xl mx-auto bg-slate-900 border border-rose-500/30 rounded-2xl p-4 sm:p-5 text-center space-y-3">
            <p className="text-xs uppercase tracking-wider font-bold text-rose-300">
              {versus?.enabled
                ? `Turno de @${activePlayer?.name} · Descubre al impostor`
                : '3 comparten un vínculo oculto · 1 es el impostor'}
            </p>

            {!hasAnswered && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hintRevealed ? (
                  <span className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-200">
                    💡 Pista del vínculo: {round?.hintLabel} (Premio:{' '}
                    {pointsWithHint} pts)
                  </span>
                ) : (
                  <button
                    onClick={() => setHintRevealed(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-amber-300 transition cursor-pointer"
                  >
                    💡 Ver pista del vínculo ({pointsWithHint} pts en vez de{' '}
                    {pointsNoHint})
                  </button>
                )}
              </div>
            )}
          </div>

          {round && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
              {round.cards.map((card) => {
                const isSelected = selectedCardId === card.id

                let borderClass =
                  'border-slate-800 hover:border-rose-400/70 hover:-translate-y-1'
                if (hasAnswered) {
                  if (card.isImpostor) {
                    borderClass =
                      'border-emerald-400 shadow-lg shadow-emerald-500/20'
                  } else if (isSelected) {
                    borderClass =
                      'border-rose-500 shadow-lg shadow-rose-500/20'
                  } else {
                    borderClass = 'border-slate-800/80 opacity-80'
                  }
                }

                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={hasAnswered}
                    onClick={() => handleChooseCard(card)}
                    className={`group rounded-2xl border-2 bg-slate-900 overflow-hidden flex flex-col text-left transition-all ${
                      hasAnswered ? 'cursor-default' : 'cursor-pointer'
                    } ${borderClass}`}
                  >
                    <div className="h-56 sm:h-64 w-full bg-slate-800 relative overflow-hidden">
                      <img
                        src={card.image}
                        alt={card.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {hasAnswered && (
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                            card.isImpostor
                              ? 'bg-rose-600/95 text-white border-rose-300'
                              : 'bg-emerald-600/90 text-white border-emerald-300'
                          }`}
                        >
                          {card.isImpostor ? '🕵️ Impostor' : '✓ Inocente'}
                        </span>
                      )}
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white line-clamp-2 leading-snug">
                          {card.name}
                        </p>
                        {card.secondaryName && (
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {card.secondaryName}
                          </p>
                        )}
                      </div>
{hasAnswered ? (
                     <div className="space-y-1.5">
                       <div
                         className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                           card.isImpostor
                             ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                             : 'bg-slate-950 border-slate-800 text-slate-300'
                         }`}
                       >
                         {card.revealDetail}
                       </div>
                       {mode === 'characters' && (
                         <span
                           role="button"
                           tabIndex={0}
                           onClick={(e) => {
                             e.stopPropagation()
                             setReportEntity({
                               ...card,
                               type: 'character',
                               contextDetail: `${round.hintLabel}: ${card.revealDetail}`,
                             })
                           }}
                           onKeyDown={(e) => {
                             if (e.key === 'Enter' || e.key === ' ') {
                               e.preventDefault()
                               e.stopPropagation()
                               setReportEntity({
                                 ...card,
                                 type: 'character',
                                 contextDetail: `${round.hintLabel}: ${card.revealDetail}`,
                               })
                             }
                           }}
                           className="inline-block text-[11px] font-semibold text-amber-300/80 hover:text-amber-300 underline cursor-pointer"
                         >
                           🚩 Reportar dato
                         </span>
                       )}
                     </div>
                   ) : (
                     <span className="text-[11px] font-semibold text-rose-300/80 group-hover:text-rose-300">
                       Señalar como impostor →
                     </span>
                   )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {hasAnswered && round && (
            <div
              className={`max-w-2xl mx-auto rounded-2xl p-5 text-center border space-y-3 ${
                wasCorrect
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-rose-500/10 border-rose-500/40'
              }`}
            >
              <p
                className={`text-lg font-extrabold ${
                  wasCorrect ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {wasCorrect
                  ? `🕵️ ¡Impostor descubierto! (+${hintRevealed ? pointsWithHint : pointsNoHint} pts)`
                  : '❌ ¡Ese no era el impostor!'}
              </p>

              <p className="text-sm text-slate-200">{round.explanation}</p>

              <p className="text-xs text-slate-400">
                Categoría de la ronda:{' '}
                <strong className="text-amber-300">{round.hintLabel}</strong>
              </p>

              {impostorTraitClues.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-400">
                    Ficha física de {impostorCard?.name}:
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {impostorTraitClues.map((clue) => (
                      <span
                        key={clue}
                        className="px-2 py-0.5 rounded-md bg-slate-900/90 border border-slate-700 text-[11px] text-slate-200"
                      >
                        {clue}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
             {mode === 'characters' && impostorCard && (
               <button
                 type="button"
                 onClick={() =>
                   setReportEntity({
                     ...impostorCard,
                     type: 'character',
                     contextDetail: round.explanation,
                   })
                 }
                 className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 transition cursor-pointer"
               >
                 🚩 Reportar dato ({impostorCard.name})
               </button>
             )}

             <button
               onClick={handleNextRound}
               className="px-6 py-2.5 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
             >
               {versus?.enabled
                 ? `Siguiente ronda (Turno de @${nextPlayer?.name}) →`
                 : 'Siguiente ronda →'}
             </button>
           </div>
            </div>
          )}
        </>
      )}

      <ReportModal
        isOpen={Boolean(reportEntity)}
        onClose={() => setReportEntity(null)}
        gameId="the-impostor"
        entity={reportEntity}
      />
    </div>
  )
}

export default TheImpostor