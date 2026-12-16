// scripts/merge-and-validate-traits.mjs
import fs from 'node:fs'
import path from 'node:path'

const TRAITS_PATH = path.resolve('public/data/character-traits.json')
const RESPONSES_DIR = path.resolve('scripts/responses')
const BATCHES_DIR = path.resolve('scripts/batches')

const VALID = {
  hairColor: new Set([
    'black', 'brown', 'blonde', 'white_silver', 'red', 'pink',
    'blue', 'green', 'purple', 'orange', 'multicolor', 'bald', 'unknown',
  ]),
  hairLength: new Set(['short', 'medium', 'long', 'bald', 'unknown']),
  eyeColor: new Set([
    'black', 'brown', 'blue', 'green', 'red', 'yellow_gold',
    'purple', 'grey', 'pink', 'heterochromia', 'closed_hidden', 'unknown',
  ]),
  heightCategory: new Set(['short', 'average', 'tall', 'unknown']),
  ageGroup: new Set(['child', 'teen', 'young_adult', 'adult', 'elderly_or_immortal']),
  species: new Set(['human', 'non_human']),
  features: new Set([
    'glasses', 'scar', 'hat_headwear', 'mask_eyepatch', 'facial_hair',
    'sword_weapon', 'armor', 'school_uniform', 'suit_tie', 'wings',
    'horns_ears', 'tattoo_markings', 'cigarette_pipe',
  ]),
  occupation: new Set([
    'student', 'military_soldier', 'shinobi_assassin', 'pirate_outlaw',
    'hunter_adventurer', 'athlete', 'royalty_noble', 'scientist_doctor',
    'mage_clergy', 'artist_performer', 'merchant_worker', 'none_wanderer', 'unknown',
  ]),
  combatStyle: new Set([
    'mecha_vehicle', 'sword_melee_weapon', 'ranged_firearms_bow',
    'melee_martial_arts', 'magic_supernatural', 'intellect_strategy',
    'non_combatant', 'unknown',
  ]),
}

const master = fs.existsSync(TRAITS_PATH)
  ? JSON.parse(fs.readFileSync(TRAITS_PATH, 'utf-8'))
  : {}

// Mapa auxiliar desde batches para recuperar name/anime si entra un personaje nuevo en lote parcial
const batchMetaMap = new Map()
if (fs.existsSync(BATCHES_DIR)) {
  const batchFiles = fs.readdirSync(BATCHES_DIR).filter((f) => f.endsWith('.json'))
  for (const bf of batchFiles) {
    const list = JSON.parse(fs.readFileSync(path.join(BATCHES_DIR, bf), 'utf-8'))
    for (const c of list) {
      batchMetaMap.set(String(c.id), { name: c.name, anime: c.anime })
    }
  }
}

if (!fs.existsSync(RESPONSES_DIR)) {
  console.error('No existe la carpeta scripts/responses/')
  process.exit(1)
}

const files = fs
  .readdirSync(RESPONSES_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()

let processed = 0
let normalizedCount = 0

for (const file of files) {
  const filePath = path.join(RESPONSES_DIR, file)
  let batch
  try {
    batch = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
  } catch (err) {
    console.error(`❌ Error de sintaxis JSON en ${file}:`, err.message)
    process.exit(1)
  }

  for (const [rawId, item] of Object.entries(batch)) {
    const id = String(rawId)
    const existing = master[id] || {}
    const batchMeta = batchMetaMap.get(id) || {}
    let wasNormalized = false

    const nextRecord = {
      name: item.name || existing.name || batchMeta.name || 'Unknown',
      anime: item.anime || existing.anime || batchMeta.anime || 'Unknown',
      hairColor: existing.hairColor || 'unknown',
      hairLength: existing.hairLength || 'unknown',
      eyeColor: existing.eyeColor || 'unknown',
      heightCategory: existing.heightCategory || 'unknown',
      ageGroup: existing.ageGroup || 'teen',
      species: existing.species || 'human',
      features: Array.isArray(existing.features) ? existing.features : [],
      occupation: existing.occupation || 'unknown',
      combatStyle: existing.combatStyle || 'unknown',
    }

    if (item.hairColor !== undefined) {
      nextRecord.hairColor = VALID.hairColor.has(item.hairColor) ? item.hairColor : 'unknown'
      if (nextRecord.hairColor !== item.hairColor) wasNormalized = true
    }
    if (item.hairLength !== undefined) {
      nextRecord.hairLength = VALID.hairLength.has(item.hairLength) ? item.hairLength : 'unknown'
      if (nextRecord.hairLength !== item.hairLength) wasNormalized = true
    }
    if (item.eyeColor !== undefined) {
      nextRecord.eyeColor = VALID.eyeColor.has(item.eyeColor) ? item.eyeColor : 'unknown'
      if (nextRecord.eyeColor !== item.eyeColor) wasNormalized = true
    }
    if (item.heightCategory !== undefined) {
      nextRecord.heightCategory = VALID.heightCategory.has(item.heightCategory) ? item.heightCategory : 'unknown'
      if (nextRecord.heightCategory !== item.heightCategory) wasNormalized = true
    }
    if (item.ageGroup !== undefined) {
      nextRecord.ageGroup = VALID.ageGroup.has(item.ageGroup) ? item.ageGroup : 'teen'
      if (nextRecord.ageGroup !== item.ageGroup) wasNormalized = true
    }
    if (item.species !== undefined) {
      nextRecord.species = VALID.species.has(item.species) ? item.species : 'human'
      if (nextRecord.species !== item.species) wasNormalized = true
    }
    if (item.features !== undefined) {
      const rawFeatures = Array.isArray(item.features) ? item.features : []
      nextRecord.features = [...new Set(rawFeatures.filter((f) => VALID.features.has(f)))]
      if (nextRecord.features.length !== rawFeatures.length) wasNormalized = true
    }
    if (item.occupation !== undefined) {
      nextRecord.occupation = VALID.occupation.has(item.occupation) ? item.occupation : 'unknown'
      if (nextRecord.occupation !== item.occupation) wasNormalized = true
    }
    if (item.combatStyle !== undefined) {
      nextRecord.combatStyle = VALID.combatStyle.has(item.combatStyle) ? item.combatStyle : 'unknown'
      if (nextRecord.combatStyle !== item.combatStyle) wasNormalized = true
    }

    if (wasNormalized) normalizedCount++

    master[id] = nextRecord
    processed++
  }
}

// Comprobar si quedó algún ID de los batches sin incluir o sin enriquecer
let missingIds = []
for (const [id, meta] of batchMetaMap.entries()) {
  const rec = master[id]
  if (!rec || !rec.occupation || !rec.combatStyle) {
    missingIds.push(`${id} (${meta.name})`)
  }
}

// Guardar minificado (sin espacios extra) para mínimo peso en producción
fs.writeFileSync(TRAITS_PATH, JSON.stringify(master), 'utf-8')

const sizeKB = (fs.statSync(TRAITS_PATH).size / 1024).toFixed(1)
console.log(`✅ Archivos leídos: ${files.length} | Registros procesados: ${processed}`)
console.log(`✅ Personajes totales en public/data/character-traits.json: ${Object.keys(master).length} (${sizeKB} KB)`)
console.log(`ℹ️  Registros con algún valor normalizado: ${normalizedCount}`)
if (missingIds.length > 0) {
  console.log(`⚠️  Faltan ${missingIds.length} personajes por enriquecer:`, missingIds.slice(0, 10))
} else {
  console.log(`🎉 Cobertura 100%: todos los personajes de los batches tienen occupation y combatStyle.`)
}