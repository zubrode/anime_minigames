import { useEffect, useRef, useState } from 'react'
import {
  fetchAniCardPool,
  fetchImpostorCharactersGlobal,
  fetchImpostorCharactersMultiplayer,
  fetchImpostorCharactersUser,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'
import ReportModal from '../components/ReportModal'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const CUSTOM_QUESTIONS_KEY = 'aniwho_custom_questions'
const CHAR_META_CACHE_PREFIX = 'aniwho_char_meta_v2_'
const ANIME_META_CACHE_PREFIX = 'aniwho_anime_meta_v1_'
const ALL_TAGS_CACHE_KEY = 'aniwho_all_tags_v1'
const ALL_TAGS_TTL_MS = 7 * 24 * 60 * 60 * 1000

const BASE_START_POINTS = 150
const QUESTION_PENALTY = 15
const MIN_ROUND_POINTS = 15
const BOARD_SIZE = 16

const charMetaMemoryCache = new Map()
const animeMetaMemoryCache = new Map()
let allTagsMemoryCache = null
let cachedTraits = null
let traitsLoadPromise = null

const FALLBACK_TAGS = [
  'Action',
  'Anti-Hero',
  'Battle Royale',
  'Comedy',
  'Coming of Age',
  'Cyberpunk',
  'Dark Fantasy',
  'Demons',
  'Detective',
  'Dragons',
  'Dystopian',
  'Ensemble Cast',
  'Episodic',
  'Family Life',
  'Female Protagonist',
  'Food',
  'Gore',
  'Historical',
  'Idol',
  'Isekai',
  'Magic',
  'Male Protagonist',
  'Martial Arts',
  'Mecha',
  'Military',
  'Music',
  'Mythology',
  'Parody',
  'Philosophy',
  'Police',
  'Politics',
  'Post-Apocalyptic',
  'Psychological',
  'Reincarnation',
  'Revenge',
  'Robots',
  'Samurai',
  'School',
  'School Club',
  'Seinen',
  'Shounen',
  'Space',
  'Super Power',
  'Survival',
  'Swordplay',
  'Time Manipulation',
  'Tragedy',
  'Urban Fantasy',
  'Vampire',
  'Video Games',
  'Work',
]

const ALPHABET_OPTIONS = Array.from({ length: 26 }, (_, i) => {
  const letter = String.fromCharCode(65 + i)
  return { value: letter, label: letter }
})

const SEASON_LABELS = {
  WINTER: 'Invierno',
  SPRING: 'Primavera',
  SUMMER: 'Verano',
  FALL: 'Otoño',
}

const HAIR_COLOR_OPTIONS = [
  { value: 'black', label: 'Negro' },
  { value: 'brown', label: 'Castaño' },
  { value: 'blonde', label: 'Rubio' },
  { value: 'white_silver', label: 'Blanco o Plateado' },
  { value: 'red', label: 'Rojo' },
  { value: 'pink', label: 'Rosa' },
  { value: 'blue', label: 'Azul' },
  { value: 'green', label: 'Verde' },
  { value: 'purple', label: 'Morado' },
  { value: 'orange', label: 'Naranja' },
  { value: 'multicolor', label: 'Multicolor' },
  { value: 'bald', label: 'Calvo' },
]

const HAIR_LENGTH_OPTIONS = [
  { value: 'short', label: 'Corto' },
  { value: 'medium', label: 'Media melena' },
  { value: 'long', label: 'Largo' },
  { value: 'bald', label: 'Calvo' },
]

const EYE_COLOR_OPTIONS = [
  { value: 'black', label: 'Negros' },
  { value: 'brown', label: 'Marrones' },
  { value: 'blue', label: 'Azules' },
  { value: 'green', label: 'Verdes' },
  { value: 'red', label: 'Rojos' },
  { value: 'yellow_gold', label: 'Amarillos o Dorados' },
  { value: 'purple', label: 'Morados' },
  { value: 'grey', label: 'Grises' },
  { value: 'pink', label: 'Rosas' },
  { value: 'heterochromia', label: 'Heterocromía' },
  { value: 'closed_hidden', label: 'Cerrados u Ocultos' },
]

const HEIGHT_CATEGORY_OPTIONS = [
  { value: 'short', label: 'Baja (< 1,65 m)' },
  { value: 'average', label: 'Media (1,65 - 1,94 m)' },
  { value: 'tall', label: 'Muy alta (≥ 1,95 m)' },
]

const AGE_GROUP_OPTIONS = [
  { value: 'child', label: 'Niño/a (< 13)' },
  { value: 'teen', label: 'Adolescente (13-17)' },
  { value: 'young_adult', label: 'Adulto joven (18-29)' },
  { value: 'adult', label: 'Adulto (30-59)' },
  { value: 'elderly_or_immortal', label: 'Anciano o Inmortal (60+)' },
]

const SPECIES_OPTIONS = [
  { value: 'human', label: 'Humano' },
  { value: 'non_human', label: 'No humano (demonio, elfo, espíritu, etc.)' },
]

const FEATURE_OPTIONS = [
  { value: 'glasses', label: 'Gafas' },
  { value: 'scar', label: 'Cicatriz visible' },
  { value: 'hat_headwear', label: 'Sombrero o tocado' },
  { value: 'mask_eyepatch', label: 'Máscara o parche' },
  { value: 'facial_hair', label: 'Vello facial' },
  { value: 'sword_weapon', label: 'Espada o arma' },
  { value: 'armor', label: 'Armadura' },
  { value: 'school_uniform', label: 'Uniforme escolar' },
  { value: 'suit_tie', label: 'Traje o corbata' },
  { value: 'wings', label: 'Alas' },
  { value: 'horns_ears', label: 'Cuernos u orejas especiales' },
  { value: 'tattoo_markings', label: 'Tatuajes o marcas' },
  { value: 'cigarette_pipe', label: 'Cigarrillo o pipa' },
]

const OCCUPATION_OPTIONS = [
  { value: 'student', label: 'Estudiante' },
  { value: 'military_soldier', label: 'Militar, caballero o guardia' },
  { value: 'shinobi_assassin', label: 'Ninja, asesino o espía' },
  { value: 'pirate_outlaw', label: 'Pirata, bandido o criminal' },
  { value: 'hunter_adventurer', label: 'Cazador, aventurero o mercenario' },
  { value: 'athlete', label: 'Deportista' },
  { value: 'royalty_noble', label: 'Realeza o nobleza' },
  { value: 'scientist_doctor', label: 'Científico, médico o inventor' },
  { value: 'mage_clergy', label: 'Mago, sacerdote o exorcista' },
  { value: 'artist_performer', label: 'Músico, idol o artista' },
  { value: 'merchant_worker', label: 'Comerciante o trabajador civil' },
  { value: 'none_wanderer', label: 'Vagabundo o sin oficio' },
]

const COMBAT_STYLE_OPTIONS = [
  { value: 'mecha_vehicle', label: 'Piloto de mecha o vehículo' },
  { value: 'sword_melee_weapon', label: 'Espada o arma blanca' },
  { value: 'ranged_firearms_bow', label: 'Armas de fuego o arco' },
  { value: 'melee_martial_arts', label: 'Lucha cuerpo a cuerpo' },
  { value: 'magic_supernatural', label: 'Magia o poderes sobrenaturales' },
  { value: 'intellect_strategy', label: 'Estrategia o intelecto' },
  { value: 'non_combatant', label: 'No combatiente' },
]

function optionsToMap(options) {
  const map = {}
  for (const opt of options) {
    map[opt.value] = opt.label
  }
  return map
}

const HAIR_COLOR_LABELS = optionsToMap(HAIR_COLOR_OPTIONS)
const HAIR_LENGTH_LABELS = optionsToMap(HAIR_LENGTH_OPTIONS)
const EYE_COLOR_LABELS = optionsToMap(EYE_COLOR_OPTIONS)
const HEIGHT_LABELS = optionsToMap(HEIGHT_CATEGORY_OPTIONS)
const AGE_GROUP_LABELS = optionsToMap(AGE_GROUP_OPTIONS)
const SPECIES_LABELS = optionsToMap(SPECIES_OPTIONS)
const FEATURE_LABELS = optionsToMap(FEATURE_OPTIONS)
const OCCUPATION_LABELS = optionsToMap(OCCUPATION_OPTIONS)
const COMBAT_STYLE_LABELS = optionsToMap(COMBAT_STYLE_OPTIONS)

const INITIAL_RANGE_BOUNDS = {
  'A-E': ['A', 'E'],
  'F-J': ['F', 'J'],
  'K-O': ['K', 'O'],
  'P-T': ['P', 'T'],
  'U-Z': ['U', 'Z'],
}

const DIFFICULTIES = [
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

function getStartingLetter(name = '') {
  const clean = String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^A-Z0-9]+/i, '')
    .toUpperCase()
  return clean && /^[A-Z]/.test(clean[0]) ? clean[0] : ''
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

function buildAnimeTemplates(allTags, availableYears) {
  const tagOptions = allTags.map((tag) => ({ value: tag, label: tag }))
  const yearOptions = availableYears.map((y) => ({
    value: String(y),
    label: String(y),
  }))

  return [
    {
      id: 'anime_genre',
      group: '🎬 Datos del Anime',
      label: 'Género del anime',
      prefix: '¿Su género es',
      suffix: '?',
      options: [
        { value: 'Action', label: 'Action' },
        { value: 'Adventure', label: 'Adventure' },
        { value: 'Comedy', label: 'Comedy' },
        { value: 'Drama', label: 'Drama' },
        { value: 'Fantasy', label: 'Fantasy' },
        { value: 'Horror', label: 'Horror' },
        { value: 'Mystery', label: 'Mystery' },
        { value: 'Psychological', label: 'Psychological' },
        { value: 'Romance', label: 'Romance' },
        { value: 'Sci-Fi', label: 'Sci-Fi' },
        { value: 'Slice of Life', label: 'Slice of Life' },
        { value: 'Sports', label: 'Sports' },
        { value: 'Thriller', label: 'Thriller' },
      ],
      evaluate: (item, value) =>
        item.genres?.length ? item.genres.includes(value) : null,
    },
    {
      id: 'anime_tag',
      group: '🎬 Datos del Anime',
      label: `Tag del anime (${tagOptions.length})`,
      prefix: '¿Tiene el tag',
      suffix: '?',
      options: tagOptions,
      evaluate: (item, value) =>
        item.tags?.length
          ? item.tags.some((tag) => tag.toLowerCase() === value.toLowerCase())
          : null,
    },
    {
      id: 'anime_season',
      group: '🎬 Datos del Anime',
      label: 'Temporada (Season)',
      prefix: '¿Su temporada de emisión es',
      suffix: '?',
      options: [
        { value: 'WINTER', label: 'Invierno' },
        { value: 'SPRING', label: 'Primavera' },
        { value: 'SUMMER', label: 'Verano' },
        { value: 'FALL', label: 'Otoño' },
      ],
      evaluate: (item, value) =>
        item.season ? item.season === value : null,
    },
    {
      id: 'anime_year_exact',
      group: '🎬 Datos del Anime',
      label: 'Año exacto de estreno',
      prefix: '¿Su año de estreno es',
      suffix: '?',
      options: yearOptions,
      evaluate: (item, value) =>
        item.year ? Number(item.year) === Number(value) : null,
    },
    {
      id: 'anime_year_decade',
      group: '🎬 Datos del Anime',
      label: 'Década (antes / después)',
      prefix: '¿Se estrenó',
      suffix: '?',
      operators: [
        { value: 'before', label: 'antes de' },
        { value: 'after', label: 'después de' },
      ],
      options: [
        { value: '1980', label: '1980' },
        { value: '1990', label: '1990' },
        { value: '2000', label: '2000' },
        { value: '2010', label: '2010' },
        { value: '2020', label: '2020' },
      ],
      evaluate: (item, value, operator) => {
        if (!item.year) return null
        return operator === 'after'
          ? item.year > Number(value)
          : item.year < Number(value)
      },
    },
    {
      id: 'anime_starts_with',
      group: '🎬 Datos del Anime',
      label: 'Letra inicial (A-Z)',
      prefix: '¿Empieza por la letra',
      suffix: '?',
      options: ALPHABET_OPTIONS,
      evaluate: (item, value) => {
        const letter = getStartingLetter(item.name)
        return letter ? letter === value : null
      },
    },
    {
      id: 'anime_episodes',
      group: '🎬 Datos del Anime',
      label: 'Episodios (más / menos)',
      prefix: '¿Tiene',
      suffix: 'episodios?',
      operators: [
        { value: 'gt', label: 'más de' },
        { value: 'lt', label: 'menos de' },
      ],
      options: [
        { value: '12', label: '12' },
        { value: '24', label: '24' },
        { value: '48', label: '48' },
        { value: '100', label: '100' },
      ],
      evaluate: (item, value, operator) => {
        if (!item.episodes) return null
        return operator === 'lt'
          ? Number(item.episodes) < Number(value)
          : Number(item.episodes) > Number(value)
      },
    },
    {
      id: 'anime_relations',
      group: '🎬 Datos del Anime',
      label: 'Precuela / Secuela',
      prefix: '¿Tiene',
      suffix: '?',
      options: [
        { value: 'prequel', label: 'precuela' },
        { value: 'sequel', label: 'secuela' },
        { value: 'either', label: 'precuela o secuela' },
      ],
      evaluate: (item, value) => {
        if (!item.relationsLoaded) return null
        if (value === 'prequel') return Boolean(item.hasPrequel)
        if (value === 'sequel') return Boolean(item.hasSequel)
        return Boolean(item.hasPrequel || item.hasSequel)
      },
    },
    {
      id: 'anime_score',
      group: '🎬 Datos del Anime',
      label: 'Nota media en AniList',
      prefix: '¿Su nota media es',
      suffix: 'en AniList?',
      operators: [
        { value: 'gt', label: 'mayor a' },
        { value: 'lt', label: 'menor a' },
      ],
      options: [
        { value: '75', label: '75' },
        { value: '85', label: '85' },
        { value: '90', label: '90' },
      ],
      evaluate: (item, value, operator) => {
        if (item.averageScore === null || item.averageScore === undefined) {
          return null
        }
        return operator === 'lt'
          ? Number(item.averageScore) < Number(value)
          : Number(item.averageScore) > Number(value)
      },
    },
    {
      id: 'anime_format',
      group: '🎬 Datos del Anime',
      label: 'Formato de emisión',
      prefix: '¿Su formato es',
      suffix: '?',
      options: [
        { value: 'TV', label: 'TV' },
        { value: 'MOVIE', label: 'MOVIE (Película)' },
        { value: 'OVA', label: 'OVA' },
        { value: 'ONA', label: 'ONA' },
      ],
      evaluate: (item, value) => (item.format ? item.format === value : null),
    },
    {
      id: 'anime_source',
      group: '🎬 Datos del Anime',
      label: 'Material original',
      prefix: '¿Su fuente es',
      suffix: '?',
      options: [
        { value: 'MANGA', label: 'MANGA' },
        { value: 'LIGHT_NOVEL', label: 'LIGHT_NOVEL' },
        { value: 'ORIGINAL', label: 'ORIGINAL' },
        { value: 'VISUAL_NOVEL', label: 'VISUAL_NOVEL' },
        { value: 'VIDEO_GAME', label: 'VIDEO_GAME' },
      ],
      evaluate: (item, value) => (item.source ? item.source === value : null),
    },
    {
      id: 'anime_studio',
      group: '🎬 Datos del Anime',
      label: 'Estudio de animación',
      prefix: '¿Su estudio es',
      suffix: '?',
      options: [
        { value: 'MAPPA', label: 'MAPPA' },
        { value: 'Madhouse', label: 'Madhouse' },
        { value: 'Bones', label: 'Bones' },
        { value: 'Ufotable', label: 'Ufotable' },
        { value: 'Kyoto Animation', label: 'Kyoto Animation' },
        { value: 'Wit Studio', label: 'Wit Studio' },
        { value: 'A-1 Pictures', label: 'A-1 Pictures' },
        { value: 'Pierrot', label: 'Pierrot' },
        { value: 'Toei Animation', label: 'Toei Animation' },
        { value: 'Sunrise', label: 'Sunrise' },
        { value: 'Production I.G', label: 'Production I.G' },
        { value: 'Shaft', label: 'Shaft' },
      ],
      evaluate: (item, value) =>
        item.studio
          ? item.studio.toLowerCase().includes(value.toLowerCase())
          : null,
    },
  ]
}

function buildCharacterTemplates(allTags, includePhysicalTraits) {
  const tagOptions = allTags.map((tag) => ({ value: tag, label: tag }))

  const physicalTemplates = includePhysicalTraits
    ? [
        {
          id: 'trait_hair_color',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Color de pelo',
          prefix: '¿Su color de pelo es',
          suffix: '?',
          options: HAIR_COLOR_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.hairColor ||
              target.traits.hairColor === 'unknown'
            ) {
              return null
            }
            return target.traits.hairColor === val
          },
        },
        {
          id: 'trait_hair_length',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Largo del pelo',
          prefix: '¿Su pelo es',
          suffix: '?',
          options: HAIR_LENGTH_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.hairLength ||
              target.traits.hairLength === 'unknown'
            ) {
              return null
            }
            return target.traits.hairLength === val
          },
        },
        {
          id: 'trait_eye_color',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Color de ojos',
          prefix: '¿Su color de ojos es',
          suffix: '?',
          options: EYE_COLOR_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.eyeColor ||
              target.traits.eyeColor === 'unknown'
            ) {
              return null
            }
            return target.traits.eyeColor === val
          },
        },
        {
          id: 'trait_height',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Estatura',
          prefix: '¿Su estatura es',
          suffix: '?',
          options: HEIGHT_CATEGORY_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.heightCategory ||
              target.traits.heightCategory === 'unknown'
            ) {
              return null
            }
            return target.traits.heightCategory === val
          },
        },
        {
          id: 'trait_age_group',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Grupo de edad',
          prefix: '¿Su grupo de edad es',
          suffix: '?',
          options: AGE_GROUP_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.ageGroup ||
              target.traits.ageGroup === 'unknown'
            ) {
              return null
            }
            return target.traits.ageGroup === val
          },
        },
        {
          id: 'trait_species',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Especie (Humano / No humano)',
          prefix: '¿Es',
          suffix: '?',
          options: SPECIES_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.species ||
              target.traits.species === 'unknown'
            ) {
              return null
            }
            return target.traits.species === val
          },
        },
        {
          id: 'trait_features',
          group: '🎨 Rasgos Físicos y Apariencia',
          label: 'Accesorios y rasgos distintivos',
          prefix: '¿Tiene o lleva',
          suffix: '?',
          options: FEATURE_OPTIONS,
          evaluate: (target, val) => {
            if (!target.traits || !Array.isArray(target.traits.features)) {
              return null
            }
            return target.traits.features.includes(val)
          },
        },
        {
          id: 'trait_occupation',
          group: '⚔️ Rol y Estilo de Combate',
          label: 'Ocupación / Rol social',
          prefix: '¿Su ocupación o rol es',
          suffix: '?',
          options: OCCUPATION_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.occupation ||
              target.traits.occupation === 'unknown'
            ) {
              return null
            }
            return target.traits.occupation === val
          },
        },
        {
          id: 'trait_combat_style',
          group: '⚔️ Rol y Estilo de Combate',
          label: 'Estilo de combate',
          prefix: '¿Su estilo de combate es',
          suffix: '?',
          options: COMBAT_STYLE_OPTIONS,
          evaluate: (target, val) => {
            if (
              !target.traits ||
              !target.traits.combatStyle ||
              target.traits.combatStyle === 'unknown'
            ) {
              return null
            }
            return target.traits.combatStyle === val
          },
        },
      ]
    : []

  const characterDataTemplates = [
    {
      id: 'char_gender',
      group: '👤 Datos del Personaje',
      label: 'Género del personaje',
      prefix: '¿Su género es',
      suffix: '?',
      options: [
        { value: 'Male', label: 'Hombre (Male)' },
        { value: 'Female', label: 'Mujer (Female)' },
      ],
      evaluate: (target, val) => {
        if (!target.gender || target.gender.toLowerCase() === 'unknown') {
          return null
        }
        return target.gender.toLowerCase() === val.toLowerCase()
      },
    },
    {
      id: 'char_role',
      group: '👤 Datos del Personaje',
      label: 'Rol en el anime',
      prefix: '¿Su rol es',
      suffix: '?',
      options: [
        { value: 'MAIN', label: 'Protagonista (MAIN)' },
        { value: 'SUPPORTING', label: 'Secundario (SUPPORTING)' },
      ],
      evaluate: (target, val) => {
        const role = target.effectiveRole || target.strictRole
        if (!role) return null
        return role === val
      },
    },
    {
      id: 'char_favourites',
      group: '👤 Datos del Personaje',
      label: 'Favoritos en AniList',
      prefix: '¿Tiene',
      suffix: 'favoritos en AniList?',
      operators: [
        { value: 'gt', label: 'más de' },
        { value: 'lt', label: 'menos de' },
      ],
      options: [
        { value: '1000', label: '1,000' },
        { value: '5000', label: '5,000' },
        { value: '15000', label: '15,000' },
        { value: '30000', label: '30,000' },
      ],
      evaluate: (target, val, operator) => {
        if (target.favourites === null || target.favourites === undefined) {
          return null
        }
        const favs = Number(target.favourites)
        return operator === 'lt' ? favs < Number(val) : favs > Number(val)
      },
    },
    {
      id: 'char_initial_range',
      group: '👤 Datos del Personaje',
      label: 'Inicial del nombre (por rango)',
      prefix: '¿Su nombre empieza por',
      suffix: '?',
      options: [
        { value: 'A-E', label: 'A – E' },
        { value: 'F-J', label: 'F – J' },
        { value: 'K-O', label: 'K – O' },
        { value: 'P-T', label: 'P – T' },
        { value: 'U-Z', label: 'U – Z' },
      ],
      evaluate: (target, val) => {
        const letter = getStartingLetter(target.name)
        const bounds = INITIAL_RANGE_BOUNDS[val]
        if (!letter || !bounds) return null
        return letter >= bounds[0] && letter <= bounds[1]
      },
    },
    {
      id: 'char_compound_name',
      group: '👤 Datos del Personaje',
      label: 'Nombre compuesto (nombre y apellido)',
      prefix: '¿Tiene nombre y apellido (más de 1 palabra)?',
      suffix: '',
      options: [],
      evaluate: (target) => {
        if (!target.name) return null
        return target.name.trim().split(/\s+/).length > 1
      },
    },
  ]

  const animeTemplates = [
    {
      id: 'char_anime_genre',
      group: '🎬 Sobre su Anime',
      label: 'Género de su anime',
      prefix: '¿Su anime es de género',
      suffix: '?',
      options: [
        { value: 'Action', label: 'Action' },
        { value: 'Comedy', label: 'Comedy' },
        { value: 'Drama', label: 'Drama' },
        { value: 'Fantasy', label: 'Fantasy' },
        { value: 'Romance', label: 'Romance' },
        { value: 'Sci-Fi', label: 'Sci-Fi' },
        { value: 'Psychological', label: 'Psychological' },
        { value: 'Slice of Life', label: 'Slice of Life' },
      ],
      evaluate: (target, val) => {
        const genres = Array.from(
          new Set([
            ...(target.primaryGenres || []),
            ...(target.allGenres || []),
          ])
        )
        if (genres.length === 0) return null
        return genres.includes(val)
      },
    },
    {
      id: 'char_anime_decade',
      group: '🎬 Sobre su Anime',
      label: 'Año de debut (antes / después)',
      prefix: '¿Su anime debutó',
      suffix: '?',
      operators: [
        { value: 'before', label: 'antes de' },
        { value: 'after', label: 'después de' },
      ],
      options: [
        { value: '1980', label: '1980' },
        { value: '1990', label: '1990' },
        { value: '2000', label: '2000' },
        { value: '2010', label: '2010' },
        { value: '2020', label: '2020' },
      ],
      evaluate: (target, val, operator) => {
        if (!target.debutYear) return null
        return operator === 'after'
          ? target.debutYear > Number(val)
          : target.debutYear < Number(val)
      },
    },
    {
      id: 'char_anime_score',
      group: '🎬 Sobre su Anime',
      label: 'Nota media de su anime',
      prefix: '¿Su anime tiene una nota media superior a',
      suffix: '?',
      options: [
        { value: '75', label: '75%' },
        { value: '80', label: '80%' },
        { value: '85', label: '85%' },
      ],
      evaluate: (target, val) => {
        if (
          target.animeAverageScore === null ||
          target.animeAverageScore === undefined
        ) {
          return null
        }
        return Number(target.animeAverageScore) > Number(val)
      },
    },
    {
      id: 'char_anime_tag',
      group: '🎬 Sobre su Anime',
      label: `Tag de su anime (${tagOptions.length})`,
      prefix: '¿Su anime tiene el tag',
      suffix: '?',
      options: tagOptions,
      evaluate: (target, val) => {
        if (!target.allTags || target.allTags.length === 0) return null
        return target.allTags.some(
          (tag) => tag.toLowerCase() === val.toLowerCase()
        )
      },
    },
  ]

  return [...physicalTemplates, ...characterDataTemplates, ...animeTemplates]
}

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

function loadCustomQuestionsFromStorage() {
  try {
    const raw = localStorage.getItem(CUSTOM_QUESTIONS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveCustomQuestionsToStorage(questions) {
  try {
    localStorage.setItem(CUSTOM_QUESTIONS_KEY, JSON.stringify(questions))
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function getCachedMeta(prefix, memoryCache, id) {
  if (memoryCache.has(id)) {
    return memoryCache.get(id)
  }
  try {
    const raw = localStorage.getItem(prefix + id)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    memoryCache.set(id, parsed)
    return parsed
  } catch {
    return null
  }
}

function setCachedMeta(prefix, memoryCache, id, meta) {
  memoryCache.set(id, meta)
  try {
    localStorage.setItem(prefix + id, JSON.stringify(meta))
  } catch {
    // Ignorar si localStorage está lleno
  }
}

async function fetchAllAniListTags() {
  if (allTagsMemoryCache) {
    return allTagsMemoryCache
  }

  try {
    const raw = localStorage.getItem(ALL_TAGS_CACHE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (
        Array.isArray(parsed?.tags) &&
        parsed.tags.length > 0 &&
        Date.now() - (parsed.timestamp || 0) <= ALL_TAGS_TTL_MS
      ) {
        allTagsMemoryCache = parsed.tags
        return allTagsMemoryCache
      }
    }
  } catch {
    // Ignorar caché corrupta
  }

  try {
    const query = `
      query {
        MediaTagCollection {
          name
          isAdult
        }
      }
    `
    const response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query }),
    })

    if (response.ok) {
      const json = await response.json()
      const collection = json?.data?.MediaTagCollection || []
      const names = Array.from(
        new Set(
          collection
            .filter((t) => t?.name && !t.isAdult)
            .map((t) => t.name.trim())
        )
      ).sort((a, b) => a.localeCompare(b))

      if (names.length > 0) {
        allTagsMemoryCache = names
        try {
          localStorage.setItem(
            ALL_TAGS_CACHE_KEY,
            JSON.stringify({ timestamp: Date.now(), tags: names })
          )
        } catch {
          // Ignorar si localStorage está lleno
        }
        return names
      }
    }
  } catch {
    // Fallback a lista local si falla la red
  }

  return FALLBACK_TAGS
}

async function enrichCharactersMetadata(cards) {
  const metaMap = new Map()
  const missingIds = []

  for (const card of cards) {
    const cached = getCachedMeta(
      CHAR_META_CACHE_PREFIX,
      charMetaMemoryCache,
      card.id
    )
    if (cached) {
      metaMap.set(card.id, cached)
    } else if (!missingIds.includes(card.id)) {
      missingIds.push(card.id)
    }
  }

  if (missingIds.length > 0) {
    try {
      const query = `
        query ($ids: [Int]) {
          Page(page: 1, perPage: 35) {
            characters(id_in: $ids) {
              id
              gender
              media(type: ANIME, sort: POPULARITY_DESC, page: 1, perPage: 1) {
                edges {
                  characterRole
                  node {
                    averageScore
                  }
                }
              }
            }
          }
        }
      `
      const response = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query, variables: { ids: missingIds } }),
      })

      if (response.ok) {
        const json = await response.json()
        const chars = json?.data?.Page?.characters || []
        for (const char of chars) {
          const edge = char.media?.edges?.[0]
          const meta = {
            gender: char.gender || null,
            primaryRole: edge?.characterRole || null,
            animeAverageScore: edge?.node?.averageScore ?? null,
          }
          metaMap.set(char.id, meta)
          setCachedMeta(
            CHAR_META_CACHE_PREFIX,
            charMetaMemoryCache,
            char.id,
            meta
          )
        }
      }
    } catch {
      // Si falla la red, mantenemos los metadatos disponibles sin bloquear el juego
    }
  }

  return cards.map((card) => {
    const meta = metaMap.get(card.id)
    return {
      ...card,
      gender: meta?.gender || card.gender || null,
      effectiveRole: card.strictRole || meta?.primaryRole || null,
      animeAverageScore: meta?.animeAverageScore ?? null,
    }
  })
}

async function enrichAnimesMetadata(cards) {
  const metaMap = new Map()
  const missingIds = []

  for (const card of cards) {
    const cached = getCachedMeta(
      ANIME_META_CACHE_PREFIX,
      animeMetaMemoryCache,
      card.id
    )
    if (cached) {
      metaMap.set(card.id, cached)
    } else if (!missingIds.includes(card.id)) {
      missingIds.push(card.id)
    }
  }

  if (missingIds.length > 0) {
    try {
      const query = `
        query ($ids: [Int]) {
          Page(page: 1, perPage: 35) {
            media(id_in: $ids, type: ANIME) {
              id
              tags {
                name
                isMediaSpoiler
              }
              relations {
                edges {
                  relationType
                  node {
                    type
                  }
                }
              }
            }
          }
        }
      `
      const response = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query, variables: { ids: missingIds } }),
      })

      if (response.ok) {
        const json = await response.json()
        const mediaList = json?.data?.Page?.media || []
        for (const media of mediaList) {
          const edges = media.relations?.edges || []
          const hasPrequel = edges.some(
            (e) => e.relationType === 'PREQUEL' && e.node?.type === 'ANIME'
          )
          const hasSequel = edges.some(
            (e) => e.relationType === 'SEQUEL' && e.node?.type === 'ANIME'
          )
          const fullTags = (media.tags || [])
            .filter((t) => !t.isMediaSpoiler && t.name)
            .map((t) => t.name)

          const meta = {
            hasPrequel,
            hasSequel,
            fullTags,
            relationsLoaded: true,
          }
          metaMap.set(media.id, meta)
          setCachedMeta(
            ANIME_META_CACHE_PREFIX,
            animeMetaMemoryCache,
            media.id,
            meta
          )
        }
      }
    } catch {
      // Si falla la red, mantenemos los metadatos disponibles sin bloquear el juego
    }
  }

  return cards.map((card) => {
    const meta = metaMap.get(card.id)
    if (!meta) return card
    const mergedTags = Array.from(
      new Set([...(card.tags || []), ...(meta.fullTags || [])])
    )
    return {
      ...card,
      hasPrequel: meta.hasPrequel,
      hasSequel: meta.hasSequel,
      relationsLoaded: Boolean(meta.relationsLoaded),
      tags: mergedTags,
    }
  })
}

function normalizeAnimeCard(anime) {
  const studio = anime.studios?.nodes?.[0]?.name || null
  const year = anime.startDate?.year || anime.seasonYear || null
  const infoParts = [anime.format, year ? String(year) : null].filter(Boolean)

  return {
    id: anime.id,
    type: 'anime',
    name: anime.title.english || anime.title.romaji,
    subtitle: studio || infoParts.join(' · ') || 'Anime',
    image: anime.coverImage?.large || '',
    genres: anime.genres || [],
    tags: (anime.tags || []).map((t) => t.name),
    format: anime.format || null,
    source: anime.source || null,
    episodes: anime.episodes || null,
    season: anime.season || null,
    year,
    averageScore: anime.averageScore ?? null,
    studio,
    hasPrequel: false,
    hasSequel: false,
    relationsLoaded: false,
  }
}

function normalizeCharacterCard(char) {
  return {
    id: char.id,
    type: 'character',
    name: char.name,
    subtitle: char.primaryAnimeTitle || 'Anime',
    image: char.image || '',
    favourites: char.favourites ?? null,
    strictRole: char.strictRole || null,
    effectiveRole: char.strictRole || null,
    gender: null,
    animeAverageScore: null,
    traits: null,
    primaryAnimeId: char.primaryAnimeId || char.primaryAnimeTitle || char.id,
    primaryAnimeTitle: char.primaryAnimeTitle || 'Anime',
    primaryGenres: char.primaryGenres || [],
    allGenres: char.allGenres || [],
    allTags: Array.from(
      new Set([...(char.primaryTags || []), ...(char.allTagNames || [])])
    ),
    debutYear: char.debutYear || null,
  }
}

function pickBoardFromPool(pool, count, entityMode, excludeIds) {
  const shuffled = shuffleArray(pool)
  const selected = []
  const selectedIds = new Set()
  const animeCounts = new Map()

  function tryAddPass(allowExcluded, maxPerAnime) {
    for (const card of shuffled) {
      if (selected.length >= count) break
      if (selectedIds.has(card.id)) continue
      if (!allowExcluded && excludeIds.has(card.id)) continue

      if (entityMode === 'character') {
        const animeKey = card.primaryAnimeId || card.primaryAnimeTitle
        const currentCount = animeCounts.get(animeKey) || 0
        if (currentCount >= maxPerAnime) continue
        animeCounts.set(animeKey, currentCount + 1)
      }

      selected.push(card)
      selectedIds.add(card.id)
    }
  }

  tryAddPass(false, 2)
  if (selected.length < count) tryAddPass(true, 2)
  if (selected.length < count) tryAddPass(true, 4)
  if (selected.length < count) tryAddPass(true, 99)

  return selected
}

async function createRoundData(pool, entityMode, playMode) {
  if (pool.length < BOARD_SIZE) {
    throw new Error(
      `Se necesitan al menos ${BOARD_SIZE} ${
        entityMode === 'anime' ? 'animes' : 'personajes'
      } para crear un tablero de AniWho?.`
    )
  }

  let boardP1 = pickBoardFromPool(pool, BOARD_SIZE, entityMode, new Set())
  let boardP2 = []

  if (playMode === '2p') {
    const usedIds = new Set(boardP1.map((c) => c.id))
    boardP2 = pickBoardFromPool(pool, BOARD_SIZE, entityMode, usedIds)
  }

  if (entityMode === 'character') {
    const [enrichedChars, traitsMap] = await Promise.all([
      enrichCharactersMetadata([...boardP1, ...boardP2]),
      loadCharacterTraits(),
    ])
    const withTraits = enrichedChars.map((char) => ({
      ...char,
      traits: traitsMap[String(char.id)] || null,
    }))
    boardP1 = withTraits.slice(0, boardP1.length)
    if (playMode === '2p') {
      boardP2 = withTraits.slice(boardP1.length)
    }
  } else {
    const combined = await enrichAnimesMetadata([...boardP1, ...boardP2])
    boardP1 = combined.slice(0, boardP1.length)
    if (playMode === '2p') {
      boardP2 = combined.slice(boardP1.length)
    }
  }

  const targetP1 =
    playMode === 'solo'
      ? boardP1[Math.floor(Math.random() * boardP1.length)]
      : null

  return {
    boardP1,
    boardP2,
    targetP1,
    targetP2: null,
    initialPhase: playMode === '2p' ? 'setup_p1' : 'playing',
  }
}

async function loadAniWhoPool(
  source,
  entityMode,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  if (entityMode === 'anime') {
    let rawAnimes
    if (source === 'multi' && player1 && player2) {
      rawAnimes = await fetchMultiplayerAniCardPool(
        player1.name,
        player2.name,
        combineMode,
        includePlanning
      )
    } else {
      const singlePlayer = player1 || player2
      if (source === 'user' && singlePlayer) {
        rawAnimes = await fetchUserAniCardPool(
          singlePlayer.name,
          includePlanning
        )
      } else {
        rawAnimes = await fetchAniCardPool(globalPages)
      }
    }

    const normalized = rawAnimes
      .filter((item) => item?.id && item?.title)
      .map(normalizeAnimeCard)

    if (normalized.length < BOARD_SIZE) {
      throw new Error(
        `Solo hay ${normalized.length} animes disponibles y se necesitan al menos ${BOARD_SIZE} para formar un tablero.`
      )
    }
    return normalized
  }

  let rawChars
  if (source === 'multi' && player1 && player2) {
    rawChars = await fetchImpostorCharactersMultiplayer(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  } else {
    const singlePlayer = player1 || player2
    if (source === 'user' && singlePlayer) {
      rawChars = await fetchImpostorCharactersUser(
        singlePlayer.name,
        includePlanning
      )
    } else {
      rawChars = await fetchImpostorCharactersGlobal(globalPages)
    }
  }

  const normalized = rawChars
    .filter((item) => item?.id && item?.name)
    .map(normalizeCharacterCard)

  if (normalized.length < BOARD_SIZE) {
    throw new Error(
      `Solo hay ${normalized.length} personajes disponibles y se necesitan al menos ${BOARD_SIZE} para formar un tablero.`
    )
  }
  return normalized
}

function formatGenderLabel(gender) {
  if (!gender || gender.toLowerCase() === 'unknown') return 'Desconocido'
  if (gender.toLowerCase() === 'male') return 'Hombre (Male)'
  if (gender.toLowerCase() === 'female') return 'Mujer (Female)'
  return gender
}

function formatRoleLabel(role) {
  if (role === 'MAIN') return 'Protagonista (MAIN)'
  if (role === 'SUPPORTING') return 'Secundario (SUPPORTING)'
  return 'Variable / Desconocido'
}

function formatTraitLabel(value, labelsMap) {
  if (!value || value === 'unknown') return 'Desconocido'
  return labelsMap[value] || value
}

function buildCustomQuestionDisplay(customQ, selectedValue) {
  const cleanPrompt = customQ.promptText.trim().replace(/\?+$/, '')
  const startsWithQuestion = cleanPrompt.startsWith('¿')
  const core = startsWithQuestion ? cleanPrompt : `¿${cleanPrompt}`
  return `${core} "${selectedValue}"?`
}

function computePoolYears(pool, entityMode) {
  const currentYear = new Date().getFullYear()
  const years = pool
    .map((item) => (entityMode === 'anime' ? item.year : item.debutYear))
    .filter((y) => Number.isInteger(y) && y > 1910 && y <= currentYear + 1)

  const minYear = years.length > 0 ? Math.min(...years) : 1970
  const maxYear = Math.max(
    currentYear,
    ...(years.length > 0 ? years : [currentYear])
  )

  const list = []
  for (let y = minYear; y <= maxYear; y++) {
    list.push(y)
  }
  return list
}

function groupTemplatesForSelect(templates) {
  const groups = []
  const groupMap = new Map()

  for (const tpl of templates) {
    const groupName = tpl.group || 'Otras'
    if (!groupMap.has(groupName)) {
      const bucket = { name: groupName, items: [] }
      groupMap.set(groupName, bucket)
      groups.push(bucket)
    }
    groupMap.get(groupName).items.push(tpl)
  }

  return groups
}

function formatAnswerBadge(answer) {
  if (answer === true) {
    return {
      text: '✅ SÍ',
      shortText: 'SÍ',
      bannerClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200',
      badgeClass: 'bg-emerald-500/20 text-emerald-300',
    }
  }
  if (answer === false) {
    return {
      text: '❌ NO',
      shortText: 'NO',
      bannerClass: 'bg-rose-500/15 border-rose-500/40 text-rose-200',
      badgeClass: 'bg-rose-500/20 text-rose-300',
    }
  }
  return {
    text: '🤷 NO LO SÉ',
    shortText: 'NO LO SÉ',
    bannerClass: 'bg-amber-500/15 border-amber-500/40 text-amber-200',
    badgeClass: 'bg-amber-500/20 text-amber-300',
  }
}

function AniWho({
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
  const [entityMode, setEntityMode] = useState('character')
  const [playMode, setPlayMode] = useState(() =>
    versus?.enabled ? '2p' : 'solo'
  )
  const [difficulty, setDifficulty] = useState('top500')

  const [pool, setPool] = useState([])
  const [allAniListTags, setAllAniListTags] = useState(FALLBACK_TAGS)
  const [boardP1, setBoardP1] = useState([])
  const [boardP2, setBoardP2] = useState([])
  const [targetP1, setTargetP1] = useState(null)
  const [targetP2, setTargetP2] = useState(null)

  const [phase, setPhase] = useState('playing')
  const [privacyReady, setPrivacyReady] = useState(false)
  const [turnHandoff, setTurnHandoff] = useState(false)
  const [activeTurn, setActiveTurn] = useState(1)
  const [turnAsked, setTurnAsked] = useState(false)

  const [flippedIdsP1, setFlippedIdsP1] = useState([])
  const [flippedIdsP2, setFlippedIdsP2] = useState([])
  const [historyP1, setHistoryP1] = useState([])
  const [historyP2, setHistoryP2] = useState([])
  const [pendingQuestion, setPendingQuestion] = useState(null)
  const [lastFeedback, setLastFeedback] = useState(null)

  const [accuseMode, setAccuseMode] = useState(false)
  const [inspectedCard, setInspectedCard] = useState(null)
  const [reportEntity, setReportEntity] = useState(null)
  const [winnerInfo, setWinnerInfo] = useState(null)

  const [selectedTemplateId, setSelectedTemplateId] = useState('char_gender')
  const [selectedOperator, setSelectedOperator] = useState('')
  const [selectedOptionValue, setSelectedOptionValue] = useState('Male')

  const [customQuestions, setCustomQuestions] = useState(() =>
    loadCustomQuestionsFromStorage()
  )
  const [showCustomModal, setShowCustomModal] = useState(false)
  const [customEntityInput, setCustomEntityInput] = useState('character')
  const [customPromptInput, setCustomPromptInput] = useState('')
  const [customOptionsInput, setCustomOptionsInput] = useState('')
  const [customFormError, setCustomFormError] = useState(null)

  const [sessionScore, setSessionScore] = useState(0)
  const [sessionWins, setSessionWins] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)
  const [localWinsP1, setLocalWinsP1] = useState(0)
  const [localWinsP2, setLocalWinsP2] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const entryIdRef = useRef(0)

  function nextEntryId(prefix = 'entry') {
    entryIdRef.current += 1
    return `${prefix}-${entryIdRef.current}`
  }

  const activeDifficulty =
    DIFFICULTIES.find((d) => d.id === difficulty) || DIFFICULTIES[1]
  const multiplier = source === 'global' ? activeDifficulty.multiplier : 1

  const player1Label =
    (versus?.enabled ? versus.player1?.name : player1?.name) || 'Jugador 1'
  const player2Label =
    (versus?.enabled ? versus.player2?.name : player2?.name) || 'Jugador 2'

  const currentBoard = activeTurn === 1 ? boardP1 : boardP2
  const currentFlippedIds = activeTurn === 1 ? flippedIdsP1 : flippedIdsP2
  const currentHistory = activeTurn === 1 ? historyP1 : historyP2
  const currentTarget = activeTurn === 1 ? targetP1 : targetP2

  const hasBoardPhysicalTraits =
    entityMode === 'character' &&
    [...boardP1, ...boardP2].some((card) => Boolean(card.traits))

  const mergedTagsList = Array.from(
    new Set([
      ...allAniListTags,
      ...pool.flatMap((item) =>
        entityMode === 'anime' ? item.tags || [] : item.allTags || []
      ),
    ])
  ).sort((a, b) => a.localeCompare(b))

  const availableYears = computePoolYears(pool, entityMode)

  const baseTemplates =
    entityMode === 'anime'
      ? buildAnimeTemplates(mergedTagsList, availableYears)
      : buildCharacterTemplates(mergedTagsList, hasBoardPhysicalTraits)

  const entityCustomTemplates =
    playMode === '2p'
      ? customQuestions
          .filter((cq) => cq.entityType === entityMode)
          .map((cq) => ({
            id: cq.id,
            group: '⭐ Personalizadas',
            isCustom: true,
            label: cq.promptText,
            promptText: cq.promptText,
            options: cq.options.map((opt) => ({ value: opt, label: opt })),
          }))
      : []

  const allAvailableTemplates = [...baseTemplates, ...entityCustomTemplates]
  const groupedTemplates = groupTemplatesForSelect(allAvailableTemplates)

  const currentTemplate =
    allAvailableTemplates.find((t) => t.id === selectedTemplateId) ||
    allAvailableTemplates[0]

  const effectiveOperator = currentTemplate?.operators?.some(
    (op) => op.value === selectedOperator
  )
    ? selectedOperator
    : currentTemplate?.operators?.[0]?.value || ''

  const effectiveOptionValue = currentTemplate?.options?.some(
    (opt) => opt.value === selectedOptionValue
  )
    ? selectedOptionValue
    : currentTemplate?.options?.[0]?.value || ''

  const soloPenalizedQuestions = historyP1.filter(
    (entry) => entry.answer !== null
  ).length

  const soloPointsPreview = Math.max(
    MIN_ROUND_POINTS,
    Math.round(
      Math.max(
        MIN_ROUND_POINTS,
        BASE_START_POINTS - soloPenalizedQuestions * QUESTION_PENALTY
      ) * multiplier
    )
  )

  const autoEliminatableIds =
    playMode === 'solo' && phase === 'playing'
      ? boardP1
          .filter((card) => {
            if (flippedIdsP1.includes(card.id)) return false
            return historyP1.some((entry) => {
              if (!entry.evaluate || entry.answer === null) return false
              const cardResult = entry.evaluate(
                card,
                entry.selectedValue,
                entry.selectedOperator
              )
              return cardResult !== null && cardResult !== entry.answer
            })
          })
          .map((card) => card.id)
      : []

  function getModeLabel() {
    const entityLabel = entityMode === 'anime' ? 'Animes' : 'Personajes'
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${entityLabel}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${entityLabel}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${entityLabel}`
  }

  function applyNewRoundState(roundData) {
    setBoardP1(roundData.boardP1)
    setBoardP2(roundData.boardP2)
    setTargetP1(roundData.targetP1)
    setTargetP2(roundData.targetP2)
    setPhase(roundData.initialPhase)
    setPrivacyReady(false)
    setTurnHandoff(false)
    setActiveTurn(1)
    setTurnAsked(false)
    setFlippedIdsP1([])
    setFlippedIdsP2([])
    setHistoryP1([])
    setHistoryP2([])
    setPendingQuestion(null)
    setLastFeedback(null)
    setAccuseMode(false)
    setInspectedCard(null)
    setWinnerInfo(null)
  }

  useEffect(() => {
    let isCancelled = false

    fetchAllAniListTags().then((tags) => {
      if (!isCancelled && Array.isArray(tags) && tags.length > 0) {
        setAllAniListTags(tags)
      }
    })

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    let isCancelled = false

    loadAniWhoPool(
      source,
      entityMode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then(async (loadedPool) => {
        if (isCancelled) return
        const roundData = await createRoundData(loadedPool, entityMode, playMode)
        if (isCancelled) return
        setPool(loadedPool)
        applyNewRoundState(roundData)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudieron cargar los datos de AniWho?')
        setLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [
    source,
    entityMode,
    playMode,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
  ])

  function resetQuestionSelectorForEntity(nextEntity) {
    if (nextEntity === 'anime') {
      setSelectedTemplateId('anime_genre')
      setSelectedOperator('')
      setSelectedOptionValue('Action')
    } else {
      setSelectedTemplateId('char_gender')
      setSelectedOperator('')
      setSelectedOptionValue('Male')
    }
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    setLoading(true)
    setError(null)
    setSessionScore(0)
    setSessionWins(0)
    setScoreRowId(null)
    setSource(newSource)
  }

  function handleSelectEntityMode(newEntity) {
    if (newEntity === entityMode || loading) return
    setLoading(true)
    setError(null)
    setSessionScore(0)
    setSessionWins(0)
    setScoreRowId(null)
    resetQuestionSelectorForEntity(newEntity)
    setEntityMode(newEntity)
  }

  function handleSelectPlayMode(newPlayMode) {
    if (newPlayMode === playMode || loading) return
    setLoading(true)
    setError(null)
    resetQuestionSelectorForEntity(entityMode)
    setPlayMode(newPlayMode)
  }

  function handleSelectDifficulty(newDiff) {
    if (newDiff === difficulty || loading) return
    setLoading(true)
    setError(null)
    setSessionScore(0)
    setSessionWins(0)
    setScoreRowId(null)
    setDifficulty(newDiff)
  }

  async function handleStartNextRound() {
    if (pool.length < BOARD_SIZE) return
    setLoading(true)
    setError(null)
    try {
      const roundData = await createRoundData(pool, entityMode, playMode)
      applyNewRoundState(roundData)
      setLoading(false)
    } catch (err) {
      setError(err.message || 'No se pudo generar una nueva ronda')
      setLoading(false)
    }
  }

  function handleRetry() {
    setLoading(true)
    setError(null)
    loadAniWhoPool(
      source,
      entityMode,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then(async (loadedPool) => {
        const roundData = await createRoundData(loadedPool, entityMode, playMode)
        setPool(loadedPool)
        applyNewRoundState(roundData)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message || 'No se pudieron cargar los datos')
        setLoading(false)
      })
  }

  function handleTemplateChange(nextId) {
    setSelectedTemplateId(nextId)
    const found = allAvailableTemplates.find((t) => t.id === nextId)
    setSelectedOperator(found?.operators?.[0]?.value || '')
    setSelectedOptionValue(found?.options?.[0]?.value || '')
  }

  function handleSelectCrossTarget(card) {
    if (phase === 'setup_p1') {
      setTargetP2(card)
      setPrivacyReady(false)
      setPhase('setup_p2')
    } else if (phase === 'setup_p2') {
      setTargetP1(card)
      setPrivacyReady(false)
      setTurnHandoff(true)
      setActiveTurn(1)
      setPhase('playing')
    }
  }

  function handleAskQuestion() {
    if (phase !== 'playing' || !currentTemplate || pendingQuestion) return
    if (playMode === '2p' && turnAsked) return

    const hasOptions =
      Array.isArray(currentTemplate.options) &&
      currentTemplate.options.length > 0

    const chosenOption = hasOptions
      ? currentTemplate.options.find((o) => o.value === effectiveOptionValue) ||
        currentTemplate.options[0]
      : null

    const chosenOperator = currentTemplate.operators
      ? currentTemplate.operators.find((op) => op.value === effectiveOperator) ||
        currentTemplate.operators[0]
      : null

    const operatorText = chosenOperator ? ` ${chosenOperator.label}` : ''
    const optionText = chosenOption ? ` ${chosenOption.label}` : ''

    const questionText = currentTemplate.isCustom
      ? buildCustomQuestionDisplay(
          currentTemplate,
          chosenOption?.label || ''
        )
      : currentTemplate.suffix
        ? `${currentTemplate.prefix}${operatorText}${optionText}${
            currentTemplate.suffix.startsWith('?')
              ? currentTemplate.suffix
              : ` ${currentTemplate.suffix}`
          }`
        : `${currentTemplate.prefix}${operatorText}${optionText}`

    if (playMode === 'solo') {
      if (!currentTemplate.evaluate || !targetP1) return
      const answer = currentTemplate.evaluate(
        targetP1,
        chosenOption?.value || '',
        chosenOperator?.value
      )
      const entry = {
        id: nextEntryId('q'),
        questionText,
        answer,
        templateId: currentTemplate.id,
        selectedValue: chosenOption?.value || '',
        selectedOperator: chosenOperator?.value || '',
        evaluate: currentTemplate.evaluate,
        isCustom: false,
      }
      setHistoryP1((prev) => [entry, ...prev])
      setLastFeedback({
        questionText,
        answer,
        playerTurn: 1,
      })
      setAccuseMode(false)
      return
    }

    setPendingQuestion({
      id: nextEntryId('q'),
      questionText,
      templateId: currentTemplate.id,
      selectedValue: chosenOption?.value || '',
      selectedOperator: chosenOperator?.value || '',
      isCustom: Boolean(currentTemplate.isCustom),
    })
    setAccuseMode(false)
  }

  function handleRivalAnswer(answerTriState) {
    if (!pendingQuestion || playMode !== '2p') return

    const entry = {
      ...pendingQuestion,
      answer: answerTriState,
    }

    if (activeTurn === 1) {
      setHistoryP1((prev) => [entry, ...prev])
    } else {
      setHistoryP2((prev) => [entry, ...prev])
    }

    setLastFeedback({
      questionText: pendingQuestion.questionText,
      answer: answerTriState,
      playerTurn: activeTurn,
    })
    setPendingQuestion(null)

    if (answerTriState !== null) {
      setTurnAsked(true)
    }
  }

  function handleAutoFlipDiscarded() {
    if (autoEliminatableIds.length === 0) return
    setFlippedIdsP1((prev) =>
      Array.from(new Set([...prev, ...autoEliminatableIds]))
    )
  }

  function handleEndTurn() {
    if (playMode !== '2p' || pendingQuestion) return
    const nextTurn = activeTurn === 1 ? 2 : 1
    setActiveTurn(nextTurn)
    setTurnAsked(false)
    setAccuseMode(false)
    setLastFeedback(null)
    setTurnHandoff(true)
  }

  async function handleCardClick(card) {
    if (phase !== 'playing' || pendingQuestion) return

    if (accuseMode) {
      if (!currentTarget) return
      const isCorrect = card.id === currentTarget.id
      setAccuseMode(false)

      if (playMode === 'solo') {
        if (isCorrect) {
          const earned = soloPointsPreview
          const nextTotalScore = sessionScore + earned
          const nextWins = sessionWins + 1
          setSessionScore(nextTotalScore)
          setSessionWins(nextWins)

          if (versus?.enabled) {
            versus.onAwardPoints(versus.currentTurn, earned)
          } else {
            const newRowId = await onSaveScore?.({
              rowId: scoreRowId,
              gameId: 'ani-who',
              modeLabel: getModeLabel(),
              score: nextTotalScore,
              details: {
                correct: nextWins,
                questionsAsked: soloPenalizedQuestions,
                entityMode,
                difficulty: source === 'global' ? difficulty : 'list',
                multiplier,
              },
            })
            if (newRowId) setScoreRowId(newRowId)
          }

          setWinnerInfo({
            winnerTurn: 1,
            reason: 'correct_guess',
            guessedCard: card,
            actualTarget: currentTarget,
            pointsEarned: earned,
          })
        } else {
          setWinnerInfo({
            winnerTurn: 'cpu',
            reason: 'wrong_guess',
            guessedCard: card,
            actualTarget: currentTarget,
            pointsEarned: 0,
          })
        }
        setPhase('gameover')
        return
      }

      const winnerTurn = isCorrect
        ? activeTurn
        : activeTurn === 1
          ? 2
          : 1
      const pointsEarned = Math.round(100 * multiplier)

      if (versus?.enabled) {
        versus.onAwardPoints(winnerTurn, pointsEarned)
      } else if (winnerTurn === 1) {
        setLocalWinsP1((prev) => prev + 1)
      } else {
        setLocalWinsP2((prev) => prev + 1)
      }

      setWinnerInfo({
        winnerTurn,
        accusingTurn: activeTurn,
        reason: isCorrect ? 'correct_guess' : 'wrong_guess',
        guessedCard: card,
        actualTarget: currentTarget,
        pointsEarned,
      })
      setPhase('gameover')
      return
    }

    if (activeTurn === 1) {
      setFlippedIdsP1((prev) =>
        prev.includes(card.id)
          ? prev.filter((id) => id !== card.id)
          : [...prev, card.id]
      )
    } else {
      setFlippedIdsP2((prev) =>
        prev.includes(card.id)
          ? prev.filter((id) => id !== card.id)
          : [...prev, card.id]
      )
    }
  }

  function handleSaveCustomQuestion(event) {
    event.preventDefault()
    const prompt = customPromptInput.trim()
    const options = customOptionsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (prompt.length < 3) {
      setCustomFormError('Escribe una pregunta de al menos 3 caracteres.')
      return
    }
    if (options.length < 2) {
      setCustomFormError(
        'Añade al menos 2 opciones separadas por comas (ej. azul, rojo, verde).'
      )
      return
    }

    const newItem = {
      id: nextEntryId('custom'),
      entityType: customEntityInput,
      promptText: prompt,
      options: Array.from(new Set(options)),
    }

    const updated = [...customQuestions, newItem]
    setCustomQuestions(updated)
    saveCustomQuestionsToStorage(updated)
    setCustomPromptInput('')
    setCustomOptionsInput('')
    setCustomFormError(null)

    if (playMode === '2p' && customEntityInput === entityMode) {
      setSelectedTemplateId(newItem.id)
      setSelectedOperator('')
      setSelectedOptionValue(newItem.options[0])
    }
  }

  function handleDeleteCustomQuestion(idToRemove) {
    const updated = customQuestions.filter((q) => q.id !== idToRemove)
    setCustomQuestions(updated)
    saveCustomQuestionsToStorage(updated)
    if (selectedTemplateId === idToRemove) {
      resetQuestionSelectorForEntity(entityMode)
    }
  }

  const imageFitClass =
    entityMode === 'anime'
      ? 'object-cover object-center'
      : 'object-cover object-top'

  const activePlayerName = activeTurn === 1 ? player1Label : player2Label
  const rivalPlayerName = activeTurn === 1 ? player2Label : player1Label
  const remainingCardsCount = currentBoard.length - currentFlippedIds.length

  function renderInspectorModal() {
    if (!inspectedCard) return null

    const traits = inspectedCard.traits

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setInspectedCard(null)}
      >
        <div
          className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex gap-4 p-5 border-b border-slate-800">
            <img
              src={inspectedCard.image}
              alt={inspectedCard.name}
              className={`w-28 aspect-[3/4] rounded-xl bg-slate-800 shrink-0 ${imageFitClass}`}
            />
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                {inspectedCard.type === 'anime'
                  ? 'Ficha de Anime'
                  : 'Ficha de Personaje'}
              </span>
              <h3 className="text-lg font-bold text-white mt-0.5 leading-snug">
                {inspectedCard.name}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {inspectedCard.subtitle}
              </p>
            </div>
          </div>

          <div className="p-5 space-y-2.5 text-xs text-slate-300 max-h-96 overflow-y-auto">
            {inspectedCard.type === 'anime' ? (
              <>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Formato:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.format || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Episodios:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.episodes || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Temporada:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.season
                      ? SEASON_LABELS[inspectedCard.season] ||
                        inspectedCard.season
                      : 'No especificada'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Año de estreno:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.year || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Nota media AniList:</span>
                  <span className="font-semibold text-amber-300">
                    {inspectedCard.averageScore
                      ? `${inspectedCard.averageScore}/100`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Estudio:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.studio || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Fuente:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.source || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Precuela / Secuela:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.hasPrequel
                      ? 'Precuela: Sí'
                      : 'Precuela: No'}{' '}
                    ·{' '}
                    {inspectedCard.hasSequel ? 'Secuela: Sí' : 'Secuela: No'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Géneros:</span>
                  <div className="flex flex-wrap gap-1">
                    {(inspectedCard.genres || []).map((g) => (
                      <span
                        key={g}
                        className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-200"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
                {inspectedCard.tags?.length > 0 && (
                  <div>
                    <span className="text-slate-400 block mb-1">Tags:</span>
                    <div className="flex flex-wrap gap-1">
                      {inspectedCard.tags.slice(0, 12).map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Género:</span>
                  <span className="font-semibold text-white">
                    {formatGenderLabel(inspectedCard.gender)}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Rol:</span>
                  <span className="font-semibold text-white">
                    {formatRoleLabel(
                      inspectedCard.effectiveRole || inspectedCard.strictRole
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Favoritos AniList:</span>
                  <span className="font-semibold text-amber-300">
                    ❤️{' '}
                    {inspectedCard.favourites !== null &&
                    inspectedCard.favourites !== undefined
                      ? Number(inspectedCard.favourites).toLocaleString('es-ES')
                      : 'Desconocido'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Año debut:</span>
                  <span className="font-semibold text-white">
                    {inspectedCard.debutYear || 'Desconocido'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Nota media de su anime:</span>
                  <span className="font-semibold text-amber-300">
                    {inspectedCard.animeAverageScore !== null &&
                    inspectedCard.animeAverageScore !== undefined
                      ? `${inspectedCard.animeAverageScore}%`
                      : 'Desconocida'}
                  </span>
                </div>

                {traits && (
                  <div className="pt-2 mt-2 border-t border-slate-800 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                      🎨 Rasgos físicos
                    </p>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Color de pelo:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.hairColor, HAIR_COLOR_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Largo del pelo:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(
                          traits.hairLength,
                          HAIR_LENGTH_LABELS
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Color de ojos:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.eyeColor, EYE_COLOR_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Estatura:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.heightCategory, HEIGHT_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Grupo de edad:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.ageGroup, AGE_GROUP_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Especie:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.species, SPECIES_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Ocupación:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(traits.occupation, OCCUPATION_LABELS)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-400">Estilo de combate:</span>
                      <span className="font-semibold text-white">
                        {formatTraitLabel(
                          traits.combatStyle,
                          COMBAT_STYLE_LABELS
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-1">
                        Rasgos y accesorios:
                      </span>
                      {Array.isArray(traits.features) &&
                      traits.features.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {traits.features.map((feat) => (
                            <span
                              key={feat}
                              className="px-2 py-0.5 rounded-md bg-pink-500/15 border border-pink-500/30 text-pink-200"
                            >
                              {FEATURE_LABELS[feat] || feat}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          {Array.isArray(traits.features)
                            ? 'Ninguno destacado'
                            : 'Desconocido'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-1">
                  <span className="text-slate-400 block mb-1">
                    Géneros de su anime:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(inspectedCard.primaryGenres || []).map((g) => (
                      <span
                        key={g}
                        className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-200"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
                {inspectedCard.allTags?.length > 0 && (
                  <div>
                    <span className="text-slate-400 block mb-1">
                      Tags de su anime:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {inspectedCard.allTags.slice(0, 10).map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="px-5 py-3 bg-slate-950/60 border-t border-slate-800 flex items-center justify-end gap-2">
         {inspectedCard.type === 'character' && (
           <button
             type="button"
             onClick={() => setReportEntity(inspectedCard)}
             className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition cursor-pointer"
           >
             🚩 Reportar dato
           </button>
         )}
         <button
           type="button"
           onClick={() => setInspectedCard(null)}
           className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer"
         >
           Cerrar ficha
         </button>
       </div>
        </div>
      </div>
    )
  }

  function renderCustomQuestionsModal() {
    if (!showCustomModal) return null

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setShowCustomModal(false)}
      >
        <div
          className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">
                ➕ Preguntas personalizadas
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Activas en Modo 2 Jugadores (requieren respuesta manual del
                rival).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomModal(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSaveCustomQuestion} className="p-5 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCustomEntityInput('character')}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  customEntityInput === 'character'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                👤 Para Personajes
              </button>
              <button
                type="button"
                onClick={() => setCustomEntityInput('anime')}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  customEntityInput === 'anime'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                🎬 Para Animes
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Texto de la pregunta (prefijo):
              </label>
              <input
                type="text"
                value={customPromptInput}
                onChange={(e) => setCustomPromptInput(e.target.value)}
                placeholder="Ej: Tiene los ojos"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Opciones del desplegable (separadas por comas):
              </label>
              <input
                type="text"
                value={customOptionsInput}
                onChange={(e) => setCustomOptionsInput(e.target.value)}
                placeholder="Ej: azules, verdes, rojos, marrones, amarillos"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            {customFormError && (
              <p className="text-xs text-rose-400 font-semibold">
                {customFormError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
            >
              Guardar pregunta personalizada
            </button>
          </form>

          <div className="px-5 pb-5 max-h-56 overflow-y-auto space-y-2 border-t border-slate-800 pt-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Tus preguntas guardadas ({customQuestions.length})
            </p>
            {customQuestions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no has creado ninguna pregunta personalizada.
              </p>
            ) : (
              customQuestions.map((cq) => (
                <div
                  key={cq.id}
                  className="flex items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {cq.entityType === 'character' ? '👤' : '🎬'}{' '}
                      {cq.promptText}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      [{cq.options.join(' / ')}]
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomQuestion(cq.id)}
                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 text-xs shrink-0 cursor-pointer"
                  >
                    Eliminar
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    )
  }

  const lastFeedbackStyle = lastFeedback
    ? formatAnswerBadge(lastFeedback.answer)
    : null

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 justify-between items-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Origen:
            </span>
            <button
              type="button"
              onClick={() => handleSelectSource('global')}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'global'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🌍 Global ({activeDifficulty.shortLabel})
            </button>

            <button
              type="button"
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
                    ? 'bg-emerald-600 text-white cursor-pointer'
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
                type="button"
                onClick={() => handleSelectSource('multi')}
                disabled={loading}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  source === 'multi'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                👥 J1 + J2 (
                {combineMode === 'common' ? 'En común' : 'Cualquiera'})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectEntityMode('character')}
              disabled={loading}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                entityMode === 'character'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👤 Personajes
            </button>
            <button
              type="button"
              onClick={() => handleSelectEntityMode('anime')}
              disabled={loading}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                entityMode === 'anime'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🎬 Animes
            </button>

            <span className="text-slate-700 hidden sm:inline">|</span>

            <button
              type="button"
              onClick={() => handleSelectPlayMode('solo')}
              disabled={loading}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                playMode === 'solo'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🤖 Solo (vs Máquina)
            </button>
            <button
              type="button"
              onClick={() => handleSelectPlayMode('2p')}
              disabled={loading}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                playMode === '2p'
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🎭 2 Jugadores
            </button>
          </div>
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Dificultad:
            </span>
            {DIFFICULTIES.map((diff) => (
              <button
                key={diff.id}
                type="button"
                onClick={() => handleSelectDifficulty(diff.id)}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  difficulty === diff.id
                    ? diff.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {diff.label}{' '}
                <span className="opacity-80">({diff.badgeText})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Preparando {playMode === '2p' ? 'tableros independientes' : 'tablero'}{' '}
          de AniWho?...
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (phase === 'setup_p1' || phase === 'setup_p2') && playMode === '2p' ? (
        <div className="space-y-5">
          {!privacyReady ? (
            <div className="max-w-xl mx-auto bg-slate-900 border border-violet-500/40 rounded-2xl p-8 text-center space-y-5 shadow-xl">
              <div className="text-4xl">🛡️</div>
              <h2 className="text-2xl font-bold text-white">
                Selección secreta — Turno de{' '}
                <span className="text-violet-300">
                  {phase === 'setup_p1' ? player1Label : player2Label}
                </span>
              </h2>
              <p className="text-sm text-slate-400">
                Asegúrate de que{' '}
                <strong className="text-white">
                  {phase === 'setup_p1' ? player2Label : player1Label}
                </strong>{' '}
                no mire la pantalla. Vas a elegir el objetivo secreto en su tablero
                de 16 cartas.
              </p>
              <button
                type="button"
                onClick={() => setPrivacyReady(true)}
                className="px-7 py-3 rounded-xl font-bold bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
              >
                👁️ Soy {phase === 'setup_p1' ? player1Label : player2Label},
                mostrar tablero del rival
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-violet-500/10 border border-violet-500/30 rounded-2xl p-4 text-center">
                <p className="text-sm font-bold text-violet-200">
                  🎯 {phase === 'setup_p1' ? player1Label : player2Label}: elige
                  la carta objetivo secreta que{' '}
                  <span className="text-white">
                    {phase === 'setup_p1' ? player2Label : player1Label}
                  </span>{' '}
                  tendrá que adivinar en su tablero
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {(phase === 'setup_p1' ? boardP2 : boardP1).map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectCrossTarget(card)}
                    className="group bg-slate-900 border border-slate-800 hover:border-violet-400 rounded-2xl overflow-hidden text-left transition cursor-pointer shadow-lg flex flex-col"
                  >
                    <div className="aspect-[3/4] w-full bg-slate-800 overflow-hidden relative">
                      <img
                        src={card.image}
                        alt={card.name}
                        className={`w-full h-full ${imageFitClass} group-hover:scale-105 transition duration-300`}
                      />
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-violet-600/90 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100 transition">
                        Elegir objetivo
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-3">
                      <p className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-tight">
                        {card.name}
                      </p>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : phase === 'playing' && playMode === '2p' && turnHandoff ? (
        <div className="max-w-xl mx-auto bg-slate-900 border border-indigo-500/40 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="text-4xl">🎭</div>
          <h2 className="text-2xl font-bold text-white">
            Turno de <span className="text-indigo-300">{activePlayerName}</span>
          </h2>
          <p className="text-sm text-slate-400">
            Tu tablero independiente de 16 cartas está oculto para proteger tus
            descartes. Pulsa cuando tengas el control de la pantalla.
          </p>
          <button
            type="button"
            onClick={() => setTurnHandoff(false)}
            className="px-7 py-3 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
          >
            👁️ Ver tablero de {activePlayerName}
          </button>
        </div>
      ) : phase === 'gameover' && winnerInfo ? (
        <div className="space-y-6">
          <div
            className={`max-w-3xl mx-auto rounded-2xl p-6 text-center space-y-5 border shadow-xl ${
              winnerInfo.winnerTurn === 'cpu'
                ? 'bg-rose-500/10 border-rose-500/40'
                : 'bg-emerald-500/10 border-emerald-500/40'
            }`}
          >
            <div className="text-4xl">
              {winnerInfo.winnerTurn === 'cpu' ? '💥' : '🏆'}
            </div>

            {playMode === 'solo' ? (
              <>
                <h2 className="text-2xl font-extrabold text-white">
                  {winnerInfo.winnerTurn === 1
                    ? `¡Adivinaste! +${winnerInfo.pointsEarned} pts`
                    : '¡Has fallado la acusación!'}
                </h2>
                <p className="text-sm text-slate-300">
                  {winnerInfo.winnerTurn === 1 ? (
                    <>
                      Has descubierto al objetivo en{' '}
                      <strong className="text-white">
                        {soloPenalizedQuestions}
                      </strong>{' '}
                      {soloPenalizedQuestions === 1 ? 'pregunta' : 'preguntas'}.
                      Total acumulado en la sesión:{' '}
                      <strong className="text-amber-300">
                        {sessionScore} pts
                      </strong>
                      .
                    </>
                  ) : (
                    <>
                      Elegiste a{' '}
                      <strong className="text-rose-300">
                        {winnerInfo.guessedCard.name}
                      </strong>
                      , pero el objetivo secreto era{' '}
                      <strong className="text-emerald-300">
                        {winnerInfo.actualTarget.name}
                      </strong>
                      .
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-extrabold text-white">
                  ¡Gana{' '}
                  <span className="text-emerald-300">
                    {winnerInfo.winnerTurn === 1 ? player1Label : player2Label}
                  </span>
                  !
                </h2>
                <p className="text-sm text-slate-300">
                  {winnerInfo.reason === 'correct_guess' ? (
                    <>
                      {winnerInfo.accusingTurn === 1
                        ? player1Label
                        : player2Label}{' '}
                      acertó su objetivo secreto:{' '}
                      <strong className="text-white">
                        {winnerInfo.actualTarget.name}
                      </strong>
                      .
                    </>
                  ) : (
                    <>
                      {winnerInfo.accusingTurn === 1
                        ? player1Label
                        : player2Label}{' '}
                      acusó a{' '}
                      <strong className="text-rose-300">
                        {winnerInfo.guessedCard.name}
                      </strong>{' '}
                      y falló (su objetivo era{' '}
                      <strong className="text-white">
                        {winnerInfo.actualTarget.name}
                      </strong>
                      ).
                    </>
                  )}
                </p>
              </>
            )}

            <div
              className={`grid gap-4 text-left ${
                playMode === '2p'
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'max-w-xs mx-auto'
              }`}
            >
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex items-center gap-3">
                <img
                  src={targetP1?.image}
                  alt={targetP1?.name}
                  className={`w-20 h-28 rounded-lg bg-slate-800 shrink-0 ${imageFitClass}`}
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    {playMode === '2p'
                      ? `Objetivo de ${player1Label}`
                      : 'Objetivo secreto'}
                  </p>
                  <p className="text-sm font-bold text-white line-clamp-2">
                    {targetP1?.name}
                  </p>
                  <p className="text-xs text-slate-400 line-clamp-1">
                    {targetP1?.subtitle}
                  </p>
                </div>
              </div>

              {playMode === '2p' && targetP2 && (
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex items-center gap-3">
                  <img
                    src={targetP2.image}
                    alt={targetP2.name}
                    className={`w-20 h-28 rounded-lg bg-slate-800 shrink-0 ${imageFitClass}`}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                      Objetivo de {player2Label}
                    </p>
                    <p className="text-sm font-bold text-white line-clamp-2">
                      {targetP2.name}
                    </p>
                    <p className="text-xs text-slate-400 line-clamp-1">
                      {targetP2.subtitle}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
           {entityMode === 'character' && targetP1 && (
             <button
               type="button"
               onClick={() => setReportEntity(targetP1)}
               className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 transition cursor-pointer"
             >
               🚩 Reportar {targetP1.name}
             </button>
           )}

           {entityMode === 'character' && playMode === '2p' && targetP2 && (
             <button
               type="button"
               onClick={() => setReportEntity(targetP2)}
               className="px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 transition cursor-pointer"
             >
               🚩 Reportar {targetP2.name}
             </button>
           )}

           <button
             type="button"
             onClick={handleStartNextRound}
             className="px-7 py-3 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
           >
             ↻ Jugar otra ronda
           </button>
         </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/70 border border-slate-800 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {playMode === 'solo' ? (
                <>
                  <span className="px-3 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                    Valor actual ronda:{' '}
                    <strong className="text-lime-400">
                      {soloPointsPreview} pts
                    </strong>
                    {multiplier > 1 && (
                      <span className="ml-1 text-xs text-amber-300 font-bold">
                        (×{multiplier})
                      </span>
                    )}
                  </span>
                  <span className="px-3 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                    Sesión:{' '}
                    <strong className="text-amber-300">
                      {sessionScore} pts
                    </strong>{' '}
                    <span className="text-xs text-slate-500">
                      ({sessionWins}{' '}
                      {sessionWins === 1 ? 'victoria' : 'victorias'})
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 font-semibold">
                    🎭 Turno de {activePlayerName}
                  </span>
                  {!versus?.enabled && (
                    <span className="px-3 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                      Marcador: <strong>{player1Label}</strong> {localWinsP1} -{' '}
                      {localWinsP2} <strong>{player2Label}</strong>
                    </span>
                  )}
                </>
              )}
              <span className="px-3 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                Activas:{' '}
                <strong className="text-white">{remainingCardsCount}</strong>/
                {currentBoard.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {playMode === 'solo' && (
                <button
                  type="button"
                  onClick={handleAutoFlipDiscarded}
                  disabled={autoEliminatableIds.length === 0}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    autoEliminatableIds.length === 0
                      ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer'
                  }`}
                >
                  🪄 Abatir descartados ({autoEliminatableIds.length})
                </button>
              )}

              <button
                type="button"
                onClick={() => setAccuseMode((prev) => !prev)}
                disabled={Boolean(pendingQuestion)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  pendingQuestion
                    ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                    : accuseMode
                      ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                }`}
              >
                {accuseMode
                  ? '✕ Cancelar acusación'
                  : '🎯 ¡Es este! (Adivinar objetivo)'}
              </button>

              {playMode === '2p' && (
                <button
                  type="button"
                  onClick={handleEndTurn}
                  disabled={Boolean(pendingQuestion)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                    pendingQuestion
                      ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                  }`}
                >
                  Terminar turno →
                </button>
              )}
            </div>
          </div>

          {accuseMode && (
            <div className="bg-amber-500/15 border border-amber-400/50 rounded-2xl p-3.5 text-center text-sm font-semibold text-amber-200">
              🎯 Modo acusación activo: haz clic sobre la carta que crees que es
              el objetivo secreto. ¡Un fallo te hace perder la ronda!
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  ❓ Constructor de preguntas
                </h3>
                <p className="text-xs text-slate-400">
                  {playMode === 'solo'
                    ? 'Cada SÍ o NO resta 15 pts (mín. 15 pts base). Si sale "NO LO SÉ", no penaliza ni descarta.'
                    : 'Elige una pregunta, lánzala y espera a que tu rival responda SÍ, NO o NO LO SÉ.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomEntityInput(entityMode)
                  setCustomFormError(null)
                  setShowCustomModal(true)
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 transition cursor-pointer"
              >
                ➕ Añadir pregunta personalizada
              </button>
            </div>

            {pendingQuestion ? (
              <div className="bg-violet-500/15 border border-violet-400/50 rounded-2xl p-5 text-center space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                  🗣️ Respuesta manual de {rivalPlayerName}
                </p>
                <p className="text-lg sm:text-xl font-extrabold text-white">
                  {pendingQuestion.questionText}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleRivalAnswer(true)}
                    className="px-7 py-3 rounded-xl font-extrabold text-base bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer shadow-lg shadow-emerald-600/20"
                  >
                    ✅ SÍ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRivalAnswer(false)}
                    className="px-7 py-3 rounded-xl font-extrabold text-base bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer shadow-lg shadow-rose-600/20"
                  >
                    ❌ NO
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRivalAnswer(null)}
                    className="px-7 py-3 rounded-xl font-extrabold text-base bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer shadow-lg shadow-amber-500/20"
                  >
                    🤷 NO LO SÉ
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
                <select
                  value={currentTemplate.id}
                  onChange={(e) => handleTemplateChange(e.target.value)}
                  disabled={playMode === '2p' && turnAsked}
                  className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  {groupedTemplates.map((grp) => (
                    <optgroup key={grp.name} label={grp.name}>
                      {grp.items.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <div className="flex-1 flex flex-wrap items-center gap-2 bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-200">
                  {currentTemplate.isCustom ? (
                    <span>
                      {currentTemplate.promptText.trim().startsWith('¿')
                        ? currentTemplate.promptText
                        : `¿${currentTemplate.promptText}`}
                    </span>
                  ) : (
                    <span>{currentTemplate.prefix}</span>
                  )}

                  {currentTemplate.operators && (
                    <select
                      value={effectiveOperator}
                      onChange={(e) => setSelectedOperator(e.target.value)}
                      disabled={playMode === '2p' && turnAsked}
                      className="px-2.5 py-1 rounded-lg bg-cyan-600/20 border border-cyan-400/50 text-cyan-200 font-bold text-sm focus:outline-none"
                    >
                      {currentTemplate.operators.map((op) => (
                        <option
                          key={op.value}
                          value={op.value}
                          className="bg-slate-900 text-white"
                        >
                          {op.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {currentTemplate.options?.length > 0 && (
                    <select
                      value={effectiveOptionValue}
                      onChange={(e) => setSelectedOptionValue(e.target.value)}
                      disabled={playMode === '2p' && turnAsked}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-400/50 text-indigo-200 font-bold text-sm focus:outline-none max-w-60"
                    >
                      {currentTemplate.options.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          className="bg-slate-900 text-white"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {currentTemplate.isCustom ? (
                    <span>?</span>
                  ) : currentTemplate.suffix ? (
                    <span>{currentTemplate.suffix}</span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleAskQuestion}
                  disabled={playMode === '2p' && turnAsked}
                  className={`px-5 py-2.5 rounded-xl text-sm font-bold transition shrink-0 ${
                    playMode === '2p' && turnAsked
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                  }`}
                >
                  {playMode === '2p' && turnAsked
                    ? 'Pregunta realizada'
                    : '❓ Hacer pregunta'}
                </button>
              </div>
            )}

            {lastFeedback &&
              lastFeedback.playerTurn === activeTurn &&
              lastFeedbackStyle && (
                <div
                  className={`rounded-xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 ${lastFeedbackStyle.bannerClass}`}
                >
                  <span className="text-sm font-medium">
                    {lastFeedback.questionText}
                  </span>
                  <span className="text-base font-extrabold px-3 py-0.5 rounded-lg bg-slate-950/60">
                    {lastFeedbackStyle.text}
                  </span>
                </div>
              )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
            <div className="xl:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {currentBoard.map((card) => {
                const isFlipped = currentFlippedIds.includes(card.id)
                return (
                  <div
                    key={card.id}
                    onClick={() => handleCardClick(card)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleCardClick(card)
                      }
                    }}
                    className={`relative rounded-2xl overflow-hidden border transition cursor-pointer select-none flex flex-col ${
                      accuseMode
                        ? isFlipped
                          ? 'bg-slate-950 border-slate-800 opacity-40'
                          : 'bg-slate-900 border-amber-400 ring-2 ring-amber-400/40 hover:scale-[1.02] shadow-lg shadow-amber-500/10'
                        : isFlipped
                          ? 'bg-slate-950 border-slate-800/80 opacity-40 grayscale'
                          : 'bg-slate-900 border-slate-800 hover:border-indigo-400 shadow-lg'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full bg-slate-800 overflow-hidden relative">
                      <img
                        src={card.image}
                        alt={card.name}
                        className={`w-full h-full ${imageFitClass}`}
                      />

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setInspectedCard(card)
                        }}
                        title="Ver ficha de AniList"
                        className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-slate-950/80 hover:bg-indigo-600 border border-slate-700 text-xs text-white flex items-center justify-center transition cursor-pointer"
                      >
                        ℹ️
                      </button>

                      {isFlipped && (
                        <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                            Descartada
                          </span>
                        </div>
                      )}

                      {accuseMode && !isFlipped && (
                        <div className="absolute bottom-2 inset-x-2 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow">
                            🎯 Acusar
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-center">
                      <p className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-tight">
                        {card.name}
                      </p>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  📝 Historial de preguntas
                </h3>
                <span className="text-xs text-slate-400">
                  {currentHistory.length}
                </span>
              </div>

              {currentHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Todavía no has hecho ninguna pregunta en esta ronda.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {currentHistory.map((item) => {
                    const style = formatAnswerBadge(item.answer)
                    return (
                      <div
                        key={item.id}
                        className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 text-xs flex items-start justify-between gap-2"
                      >
                        <span className="text-slate-300 leading-snug">
                          {item.questionText}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${style.badgeClass}`}
                        >
                          {style.shortText}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {renderInspectorModal()}
      {renderCustomQuestionsModal()}

      <ReportModal
        isOpen={Boolean(reportEntity)}
        onClose={() => setReportEntity(null)}
        gameId="ani-who"
        entity={reportEntity}
      />
    </div>
  )
}

export default AniWho