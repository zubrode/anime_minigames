const ANIME_STOP_PREFIXES = /^(the|a|an)\s+/i

export const DIFFICULTY_META = {
  1: {
    level: 1,
    name: 'Fácil',
    bannerClass:
      'bg-amber-400/20 border-amber-400/60 text-amber-100 shadow-amber-500/10',
    badgeClass: 'bg-amber-400 text-slate-950',
    dotClass: 'bg-amber-400',
  },
  2: {
    level: 2,
    name: 'Medio',
    bannerClass:
      'bg-emerald-500/20 border-emerald-400/60 text-emerald-100 shadow-emerald-500/10',
    badgeClass: 'bg-emerald-400 text-slate-950',
    dotClass: 'bg-emerald-400',
  },
  3: {
    level: 3,
    name: 'Difícil',
    bannerClass:
      'bg-sky-500/20 border-sky-400/60 text-sky-100 shadow-sky-500/10',
    badgeClass: 'bg-sky-400 text-slate-950',
    dotClass: 'bg-sky-400',
  },
  4: {
    level: 4,
    name: 'Experto',
    bannerClass:
      'bg-purple-500/20 border-purple-400/60 text-purple-100 shadow-purple-500/10',
    badgeClass: 'bg-purple-400 text-slate-950',
    dotClass: 'bg-purple-400',
  },
}

function isKnown(value) {
  return (
    value !== null &&
    value !== undefined &&
    value !== '' &&
    String(value).toLowerCase() !== 'unknown'
  )
}

function hasTraitField(char, field, expected) {
  const val = char?.traits?.[field]
  if (!isKnown(val)) return false
  return val === expected
}

function hasTraitFeature(char, feature) {
  const features = char?.traits?.features
  if (!Array.isArray(features) || features.length === 0) return false
  return features.includes(feature)
}

function getAllGenres(char) {
  return Array.from(
    new Set([...(char?.primaryGenres || []), ...(char?.allGenres || [])])
  )
}

function getAllTags(char) {
  return Array.from(
    new Set([...(char?.primaryTags || []), ...(char?.allTagNames || [])])
  )
}

function hasGenreOrTag(char, target) {
  const normalizedTarget = target.toLowerCase()
  const genres = getAllGenres(char).map((g) => g.toLowerCase())
  if (genres.includes(normalizedTarget)) return true
  const tags = getAllTags(char).map((t) => t.toLowerCase())
  return tags.includes(normalizedTarget)
}

function getStartingLetter(text = '') {
  const clean = String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^A-Z0-9]+/i, '')
    .toUpperCase()
  return clean && /^[A-Z]/.test(clean[0]) ? clean[0] : ''
}

function getCharYear(char) {
  const year = char?.seasonYear ?? char?.debutYear ?? null
  return Number.isInteger(year) && year > 1900 ? year : null
}

function getCharVoiceActors(char) {
  const map = new Map()
  if (char?.primaryVa?.id && char?.primaryVa?.name) {
    map.set(char.primaryVa.id, {
      id: char.primaryVa.id,
      name: char.primaryVa.name,
    })
  }
  if (Array.isArray(char?.voiceActors)) {
    for (const va of char.voiceActors) {
      if (va?.id && va?.name && !map.has(va.id)) {
        map.set(va.id, { id: va.id, name: va.name })
      }
    }
  }
  return Array.from(map.values())
}

function getAnimeFranchiseKey(char) {
  if (char?.primaryAnimeId) {
    return `id:${char.primaryAnimeId}`
  }
  const title = String(char?.primaryAnimeTitle || char?.id || '')
    .toLowerCase()
    .replace(ANIME_STOP_PREFIXES, '')
    .replace(/[^a-z0-9]/g, '')
  return `title:${title}`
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

export const CONNECTION_RULES = [
  // ======================================================
  // NIVEL 1 — FÁCIL (Amarillo)
  // ======================================================
  {
    id: 'hair_white_silver',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo blanco o plateado',
    match: (char) => hasTraitField(char, 'hairColor', 'white_silver'),
  },
  {
    id: 'hair_blonde',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo rubio',
    match: (char) => hasTraitField(char, 'hairColor', 'blonde'),
  },
  {
    id: 'hair_pink',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo rosa',
    match: (char) => hasTraitField(char, 'hairColor', 'pink'),
  },
  {
    id: 'hair_red',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo rojo',
    match: (char) => hasTraitField(char, 'hairColor', 'red'),
  },
  {
    id: 'hair_blue',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo azul',
    match: (char) => hasTraitField(char, 'hairColor', 'blue'),
  },
  {
    id: 'hair_green',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo verde',
    match: (char) => hasTraitField(char, 'hairColor', 'green'),
  },
  {
    id: 'hair_black',
    family: 'hairColor',
    difficulty: 1,
    title: 'Pelo negro',
    match: (char) => hasTraitField(char, 'hairColor', 'black'),
  },
  {
    id: 'hair_bald',
    family: 'hairColor',
    difficulty: 1,
    title: 'Calvos',
    match: (char) =>
      hasTraitField(char, 'hairColor', 'bald') ||
      hasTraitField(char, 'hairLength', 'bald'),
  },
  {
    id: 'feature_glasses',
    family: 'feature',
    difficulty: 1,
    title: 'Llevan gafas',
    match: (char) => hasTraitFeature(char, 'glasses'),
  },
  {
    id: 'feature_hat_headwear',
    family: 'feature',
    difficulty: 1,
    title: 'Llevan sombrero o tocado',
    match: (char) => hasTraitFeature(char, 'hat_headwear'),
  },
  {
    id: 'feature_mask_eyepatch',
    family: 'feature',
    difficulty: 1,
    title: 'Llevan máscara o parche',
    match: (char) => hasTraitFeature(char, 'mask_eyepatch'),
  },
  {
    id: 'eye_red',
    family: 'eyeColor',
    difficulty: 1,
    title: 'Ojos rojos',
    match: (char) => hasTraitField(char, 'eyeColor', 'red'),
  },
  {
    id: 'eye_yellow_gold',
    family: 'eyeColor',
    difficulty: 1,
    title: 'Ojos amarillos o dorados',
    match: (char) => hasTraitField(char, 'eyeColor', 'yellow_gold'),
  },
  {
    id: 'eye_blue',
    family: 'eyeColor',
    difficulty: 1,
    title: 'Ojos azules',
    match: (char) => hasTraitField(char, 'eyeColor', 'blue'),
  },
  {
    id: 'eye_green',
    family: 'eyeColor',
    difficulty: 1,
    title: 'Ojos verdes',
    match: (char) => hasTraitField(char, 'eyeColor', 'green'),
  },
  {
    id: 'eye_heterochromia',
    family: 'eyeColor',
    difficulty: 1,
    title: 'Heterocromía',
    match: (char) => hasTraitField(char, 'eyeColor', 'heterochromia'),
  },
  {
    id: 'feature_school_uniform',
    family: 'feature',
    difficulty: 1,
    title: 'Visten uniforme escolar',
    match: (char) => hasTraitFeature(char, 'school_uniform'),
  },
  {
    id: 'feature_suit_tie',
    family: 'feature',
    difficulty: 1,
    title: 'Llevan traje y corbata',
    match: (char) => hasTraitFeature(char, 'suit_tie'),
  },

  // ======================================================
  // NIVEL 2 — MEDIO (Verde)
  // ======================================================
  {
    id: 'height_tall',
    family: 'height',
    difficulty: 2,
    title: 'Miden 1,95 m o más',
    match: (char) => hasTraitField(char, 'heightCategory', 'tall'),
  },
  {
    id: 'height_short',
    family: 'height',
    difficulty: 2,
    title: 'Miden menos de 1,65 m',
    match: (char) => hasTraitField(char, 'heightCategory', 'short'),
  },
  {
    id: 'species_non_human',
    family: 'species',
    difficulty: 2,
    title: 'No son humanos',
    match: (char) => hasTraitField(char, 'species', 'non_human'),
  },
  {
    id: 'age_elderly_immortal',
    family: 'age',
    difficulty: 2,
    title: 'Ancianos o inmortales',
    match: (char) => hasTraitField(char, 'ageGroup', 'elderly_or_immortal'),
  },
  {
    id: 'age_child',
    family: 'age',
    difficulty: 2,
    title: 'Niños',
    match: (char) => hasTraitField(char, 'ageGroup', 'child'),
  },
  {
    id: 'feature_scar',
    family: 'feature',
    difficulty: 2,
    title: 'Tienen cicatriz visible',
    match: (char) => hasTraitFeature(char, 'scar'),
  },
  {
    id: 'feature_tattoo_markings',
    family: 'feature',
    difficulty: 2,
    title: 'Tienen tatuajes o marcas',
    match: (char) => hasTraitFeature(char, 'tattoo_markings'),
  },
  {
    id: 'feature_cigarette_pipe',
    family: 'feature',
    difficulty: 2,
    title: 'Fuman cigarrillo o pipa',
    match: (char) => hasTraitFeature(char, 'cigarette_pipe'),
  },
  {
    id: 'feature_horns_ears',
    family: 'feature',
    difficulty: 2,
    title: 'Tienen cuernos u orejas especiales',
    match: (char) => hasTraitFeature(char, 'horns_ears'),
  },
  {
    id: 'occ_student',
    family: 'occupation',
    difficulty: 2,
    title: 'Son estudiantes',
    match: (char) => hasTraitField(char, 'occupation', 'student'),
  },
  {
    id: 'occ_military_soldier',
    family: 'occupation',
    difficulty: 2,
    title: 'Militares, caballeros o guardias',
    match: (char) => hasTraitField(char, 'occupation', 'military_soldier'),
  },
  {
    id: 'occ_pirate_outlaw',
    family: 'occupation',
    difficulty: 2,
    title: 'Piratas, bandidos o criminales',
    match: (char) => hasTraitField(char, 'occupation', 'pirate_outlaw'),
  },
  {
    id: 'occ_athlete',
    family: 'occupation',
    difficulty: 2,
    title: 'Deportistas',
    match: (char) => hasTraitField(char, 'occupation', 'athlete'),
  },
  {
    id: 'combat_sword_melee_weapon',
    family: 'combatStyle',
    difficulty: 2,
    title: 'Pelean con espada o arma blanca',
    match: (char) =>
      hasTraitField(char, 'combatStyle', 'sword_melee_weapon'),
  },
  {
    id: 'combat_ranged_firearms_bow',
    family: 'combatStyle',
    difficulty: 2,
    title: 'Usan armas de fuego o arco',
    match: (char) =>
      hasTraitField(char, 'combatStyle', 'ranged_firearms_bow'),
  },
  {
    id: 'combat_mecha_vehicle',
    family: 'combatStyle',
    difficulty: 2,
    title: 'Pilotan mechas o vehículos de combate',
    match: (char) => hasTraitField(char, 'combatStyle', 'mecha_vehicle'),
  },

  // ======================================================
  // NIVEL 3 — DIFÍCIL (Azul)
  // ======================================================
  {
    id: 'occ_shinobi_assassin',
    family: 'occupation',
    difficulty: 3,
    title: 'Ninjas, asesinos o espías',
    match: (char) => hasTraitField(char, 'occupation', 'shinobi_assassin'),
  },
  {
    id: 'occ_hunter_adventurer',
    family: 'occupation',
    difficulty: 3,
    title: 'Cazadores, aventureros o mercenarios',
    match: (char) => hasTraitField(char, 'occupation', 'hunter_adventurer'),
  },
  {
    id: 'occ_royalty_noble',
    family: 'occupation',
    difficulty: 3,
    title: 'Pertenecen a la realeza o nobleza',
    match: (char) => hasTraitField(char, 'occupation', 'royalty_noble'),
  },
  {
    id: 'occ_scientist_doctor',
    family: 'occupation',
    difficulty: 3,
    title: 'Científicos, médicos o inventores',
    match: (char) => hasTraitField(char, 'occupation', 'scientist_doctor'),
  },
  {
    id: 'occ_mage_clergy',
    family: 'occupation',
    difficulty: 3,
    title: 'Magos, sacerdotes o exorcistas',
    match: (char) => hasTraitField(char, 'occupation', 'mage_clergy'),
  },
  {
    id: 'occ_artist_performer',
    family: 'occupation',
    difficulty: 3,
    title: 'Músicos, idols o artistas',
    match: (char) => hasTraitField(char, 'occupation', 'artist_performer'),
  },
  {
    id: 'combat_melee_martial_arts',
    family: 'combatStyle',
    difficulty: 3,
    title: 'Luchadores cuerpo a cuerpo',
    match: (char) =>
      hasTraitField(char, 'combatStyle', 'melee_martial_arts'),
  },
  {
    id: 'combat_magic_supernatural',
    family: 'combatStyle',
    difficulty: 3,
    title: 'Combaten con magia o poderes sobrenaturales',
    match: (char) =>
      hasTraitField(char, 'combatStyle', 'magic_supernatural'),
  },
  {
    id: 'combat_intellect_strategy',
    family: 'combatStyle',
    difficulty: 3,
    title: 'Estrategas o genios que no pelean físicamente',
    match: (char) =>
      hasTraitField(char, 'combatStyle', 'intellect_strategy'),
  },
  {
    id: 'combat_non_combatant',
    family: 'combatStyle',
    difficulty: 3,
    title: 'Personajes no combatientes',
    match: (char) => hasTraitField(char, 'combatStyle', 'non_combatant'),
  },
  {
    id: 'pop_superstars',
    family: 'popularity',
    difficulty: 3,
    title: 'Superestrellas (+25.000 favoritos en AniList)',
    match: (char) =>
      typeof char?.favourites === 'number' && char.favourites >= 25000,
  },
  {
    id: 'pop_very_popular',
    family: 'popularity',
    difficulty: 3,
    title: 'Muy populares (10k–25k favoritos)',
    match: (char) =>
      typeof char?.favourites === 'number' &&
      char.favourites >= 10000 &&
      char.favourites < 25000,
  },
  {
    id: 'pop_mid',
    family: 'popularity',
    difficulty: 3,
    title: 'Popularidad media (3k–10k favoritos)',
    match: (char) =>
      typeof char?.favourites === 'number' &&
      char.favourites >= 3000 &&
      char.favourites < 10000,
  },
  {
    id: 'pop_hidden_gems',
    family: 'popularity',
    difficulty: 3,
    title: 'Joyas ocultas (< 3.000 favoritos)',
    match: (char) =>
      typeof char?.favourites === 'number' &&
      char.favourites >= 0 &&
      char.favourites < 3000,
  },
  {
    id: 'genre_sports',
    family: 'genre',
    difficulty: 3,
    title: 'Personajes de animes de Deportes (Sports)',
    match: (char) => hasGenreOrTag(char, 'Sports'),
  },
  {
    id: 'genre_mecha',
    family: 'genre',
    difficulty: 3,
    title: 'Personajes de Mecha',
    match: (char) => hasGenreOrTag(char, 'Mecha'),
  },
  {
    id: 'genre_horror_mystery',
    family: 'genre',
    difficulty: 3,
    title: 'Personajes de Terror / Misterio',
    match: (char) =>
      hasGenreOrTag(char, 'Horror') || hasGenreOrTag(char, 'Mystery'),
  },
  {
    id: 'genre_music',
    family: 'genre',
    difficulty: 3,
    title: 'Personajes de Música',
    match: (char) => hasGenreOrTag(char, 'Music'),
  },

  // ======================================================
  // NIVEL 4 — EXPERTO / INGENIOSO (Morado)
  // ======================================================
  {
    id: 'combo_blonde_blue_eyes',
    family: 'combo',
    difficulty: 4,
    title: 'Rubios con ojos azules',
    match: (char) =>
      hasTraitField(char, 'hairColor', 'blonde') &&
      hasTraitField(char, 'eyeColor', 'blue'),
  },
  {
    id: 'combo_black_hair_sword',
    family: 'combo',
    difficulty: 4,
    title: 'Espadachines de pelo negro',
    match: (char) =>
      hasTraitField(char, 'hairColor', 'black') &&
      hasTraitFeature(char, 'sword_weapon'),
  },
  {
    id: 'combo_nonhuman_horns',
    family: 'combo',
    difficulty: 4,
    title: 'No humanos con cuernos u orejas especiales',
    match: (char) =>
      hasTraitField(char, 'species', 'non_human') &&
      hasTraitFeature(char, 'horns_ears'),
  },
  {
    id: 'combo_white_hair_red_eyes',
    family: 'combo',
    difficulty: 4,
    title: 'Pelo blanco/plateado y ojos rojos',
    match: (char) =>
      hasTraitField(char, 'hairColor', 'white_silver') &&
      hasTraitField(char, 'eyeColor', 'red'),
  },
  {
    id: 'pattern_single_name',
    family: 'pattern',
    difficulty: 4,
    title: 'Conocidos por un solo nombre (sin apellido)',
    match: (char) => {
      const name = String(char?.name || '').trim()
      if (!name) return false
      return name.split(/\s+/).length === 1
    },
  },
  {
    id: 'pattern_same_initial_as_anime',
    family: 'pattern',
    difficulty: 4,
    title: 'Su nombre empieza por la misma letra que su anime',
    match: (char) => {
      const charLetter = getStartingLetter(char?.name)
      const animeLetter = getStartingLetter(char?.primaryAnimeTitle)
      if (!charLetter || !animeLetter) return false
      return charLetter === animeLetter
    },
  },
  {
    id: 'pattern_number_in_anime_title',
    family: 'pattern',
    difficulty: 4,
    title: 'Su anime tiene un número en el título',
    match: (char) => /\d/.test(String(char?.primaryAnimeTitle || '')),
  },
]

export function buildDynamicRules(pool = []) {
  const yearBuckets = new Map()
  const seiyuuBuckets = new Map()

  for (const char of pool) {
    const animeKey = getAnimeFranchiseKey(char)

    const year = getCharYear(char)
    if (year) {
      if (!yearBuckets.has(year)) {
        yearBuckets.set(year, new Set())
      }
      yearBuckets.get(year).add(animeKey)
    }

    const vas = getCharVoiceActors(char)
    for (const va of vas) {
      if (!seiyuuBuckets.has(va.id)) {
        seiyuuBuckets.set(va.id, { name: va.name, animeKeys: new Set() })
      }
      seiyuuBuckets.get(va.id).animeKeys.add(animeKey)
    }
  }

  const validYears = Array.from(yearBuckets.entries())
    .filter(([, animeKeys]) => animeKeys.size >= 4)
    .map(([year]) => year)

  const selectedYears = shuffleArray(validYears).slice(0, 2)
  const yearRules = selectedYears.map((year) => ({
    id: `dyn_year_${year}`,
    family: 'releaseYear',
    difficulty: 3,
    title: `Estrenados en ${year}`,
    match: (char) => getCharYear(char) === year,
  }))

  const validSeiyuus = Array.from(seiyuuBuckets.entries())
    .filter(([, entry]) => entry.animeKeys.size >= 4)
    .map(([vaId, entry]) => ({ id: vaId, name: entry.name }))

  const selectedSeiyuus = shuffleArray(validSeiyuus).slice(0, 2)
  const seiyuuRules = selectedSeiyuus.map((va) => ({
    id: `dyn_seiyuu_${va.id}`,
    family: 'seiyuu',
    difficulty: 4,
    title: `Voz de ${va.name}`,
    match: (char) => getCharVoiceActors(char).some((v) => v.id === va.id),
  }))

  return [...yearRules, ...seiyuuRules]
}

export function buildCandidateRules(pool = []) {
  return [...CONNECTION_RULES, ...buildDynamicRules(pool)]
}

function countDistinctAnimes(chars) {
  const keys = new Set()
  for (const c of chars) {
    keys.add(getAnimeFranchiseKey(c))
  }
  return keys.size
}

function hasAnyOverlap(char, otherRules) {
  for (const rule of otherRules) {
    if (rule.match(char)) return true
  }
  return false
}

function pickDisjointQuartetForRules(selectedRules, ruleMatchesMap) {
  const exclusiveBuckets = selectedRules.map((rule, idx) => {
    const otherRules = selectedRules.filter((_, j) => j !== idx)
    const candidates = (ruleMatchesMap.get(rule.id) || []).filter(
      (char) => !hasAnyOverlap(char, otherRules)
    )
    return {
      rule,
      candidates: shuffleArray(candidates),
    }
  })

  for (const bucket of exclusiveBuckets) {
    if (countDistinctAnimes(bucket.candidates) < 4) {
      return null
    }
  }

  const ordered = exclusiveBuckets
    .map((bucket, originalIndex) => ({ ...bucket, originalIndex }))
    .sort((a, b) => a.candidates.length - b.candidates.length)

  const usedCharIds = new Set()
  const usedAnimeKeys = new Set()
  const chosenByOriginalIndex = Array(4).fill(null)

  let searchSteps = 0
  const MAX_SEARCH_STEPS = 400

  function backtrackGroup(depth) {
    if (depth === 4) return true
    if (searchSteps > MAX_SEARCH_STEPS) return false

    const { candidates, originalIndex } = ordered[depth]
    const groupChosen = []

    function pickMember(startIdx) {
      if (groupChosen.length === 4) {
        chosenByOriginalIndex[originalIndex] = [...groupChosen]
        return backtrackGroup(depth + 1)
      }

      if (searchSteps > MAX_SEARCH_STEPS) return false

      for (let i = startIdx; i < candidates.length; i++) {
        if (candidates.length - i < 4 - groupChosen.length) break

        const candidate = candidates[i]
        const animeKey = getAnimeFranchiseKey(candidate)
        if (usedCharIds.has(candidate.id) || usedAnimeKeys.has(animeKey)) {
          continue
        }

        searchSteps++
        usedCharIds.add(candidate.id)
        usedAnimeKeys.add(animeKey)
        groupChosen.push(candidate)

        if (pickMember(i + 1)) {
          return true
        }

        groupChosen.pop()
        usedAnimeKeys.delete(animeKey)
        usedCharIds.delete(candidate.id)
      }

      return false
    }

    return pickMember(0)
  }

  if (!backtrackGroup(0)) {
    return null
  }

  return selectedRules.map((rule, idx) => ({
    rule,
    characters: chosenByOriginalIndex[idx],
  }))
}

function pickFourUniqueFamilyRules(shuffledRules, requireAllDifficulties) {
  const chosen = []
  const usedFamilies = new Set()
  const usedDifficulties = new Set()

  for (const rule of shuffledRules) {
    if (usedFamilies.has(rule.family)) continue
    if (requireAllDifficulties && usedDifficulties.has(rule.difficulty)) {
      continue
    }

    chosen.push(rule)
    usedFamilies.add(rule.family)
    usedDifficulties.add(rule.difficulty)

    if (chosen.length === 4) {
      return chosen
    }
  }

  return null
}

export function generateConnectionsBoard(candidatesPool = []) {
  if (!Array.isArray(candidatesPool) || candidatesPool.length < 16) {
    return null
  }

  if (countDistinctAnimes(candidatesPool) < 16) {
    return null
  }

  const candidateRules = buildCandidateRules(candidatesPool)
  const ruleMatchesMap = new Map()
  const viableRules = []

  for (const rule of candidateRules) {
    const matched = candidatesPool.filter((char) => rule.match(char))
    if (countDistinctAnimes(matched) >= 4) {
      ruleMatchesMap.set(rule.id, matched)
      viableRules.push(rule)
    }
  }

  if (viableRules.length < 4) {
    return null
  }

  const MAX_ATTEMPTS = 250
  const STRICT_DIFFICULTY_ATTEMPTS = 160

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const shuffledRules = shuffleArray(viableRules)
    const requireAllDifficulties = attempt < STRICT_DIFFICULTY_ATTEMPTS

    const fourRules = pickFourUniqueFamilyRules(
      shuffledRules,
      requireAllDifficulties
    )

    if (!fourRules) continue

    const solution = pickDisjointQuartetForRules(fourRules, ruleMatchesMap)
    if (!solution) continue

    const groups = solution
      .map((entry) => ({
        id: entry.rule.id,
        family: entry.rule.family,
        difficulty: entry.rule.difficulty,
        title: entry.rule.title,
        characters: entry.characters,
        characterIds: entry.characters.map((c) => c.id),
      }))
      .sort((a, b) => a.difficulty - b.difficulty)

    const tiles = shuffleArray(
      groups.flatMap((group) =>
        group.characters.map((char) => ({
          ...char,
          groupId: group.id,
          groupDifficulty: group.difficulty,
        }))
      )
    )

    return {
      groups,
      tiles,
    }
  }

  return null
}