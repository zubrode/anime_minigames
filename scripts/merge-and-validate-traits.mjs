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
}

const master = fs.existsSync(TRAITS_PATH)
  ? JSON.parse(fs.readFileSync(TRAITS_PATH, 'utf-8'))
  : {}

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

  for (const [id, item] of Object.entries(batch)) {
    const hairColor = VALID.hairColor.has(item.hairColor) ? item.hairColor : 'unknown'
    const hairLength = VALID.hairLength.has(item.hairLength) ? item.hairLength : 'unknown'
    const eyeColor = VALID.eyeColor.has(item.eyeColor) ? item.eyeColor : 'unknown'
    const heightCategory = VALID.heightCategory.has(item.heightCategory) ? item.heightCategory : 'unknown'
    const ageGroup = VALID.ageGroup.has(item.ageGroup) ? item.ageGroup : 'teen'
    const species = VALID.species.has(item.species) ? item.species : 'human'

    const rawFeatures = Array.isArray(item.features) ? item.features : []
    const cleanFeatures = [...new Set(rawFeatures.filter((f) => VALID.features.has(f)))]

    if (
      hairColor !== item.hairColor ||
      hairLength !== item.hairLength ||
      eyeColor !== item.eyeColor ||
      heightCategory !== item.heightCategory ||
      ageGroup !== item.ageGroup ||
      species !== item.species ||
      cleanFeatures.length !== rawFeatures.length
    ) {
      normalizedCount++
    }

    master[String(id)] = {
      name: item.name || 'Unknown',
      anime: item.anime || 'Unknown',
      hairColor,
      hairLength,
      eyeColor,
      heightCategory,
      ageGroup,
      species,
      features: cleanFeatures,
    }
    processed++
  }
}

// Comprobar si quedó algún ID de los batches sin incluir
let missingIds = []
if (fs.existsSync(BATCHES_DIR)) {
  const batchFiles = fs.readdirSync(BATCHES_DIR).filter((f) => f.endsWith('.json'))
  for (const bf of batchFiles) {
    const list = JSON.parse(fs.readFileSync(path.join(BATCHES_DIR, bf), 'utf-8'))
    for (const c of list) {
      if (!master[String(c.id)]) missingIds.push(`${c.id} (${c.name})`)
    }
  }
}

// Guardar minificado (sin espacios extra) para mínimo peso en producción
fs.writeFileSync(TRAITS_PATH, JSON.stringify(master), 'utf-8')

const sizeKB = (fs.statSync(TRAITS_PATH).size / 1024).toFixed(1)
console.log(`✅ Archivos leídos: ${files.length}`)
console.log(`✅ Personajes totales en public/data/character-traits.json: ${Object.keys(master).length} (${sizeKB} KB)`)
console.log(`ℹ️  Registros con algún valor normalizado: ${normalizedCount}`)
if (missingIds.length > 0) {
  console.log(`⚠️  Faltan ${missingIds.length} personajes:`, missingIds.slice(0, 10))
} else {
  console.log(`🎉 Cobertura 100%: están todos los personajes de los batches.`)
}