// scripts/export-pending-traits.mjs
import fs from 'node:fs'
import path from 'node:path'

const CHARS_PATH = path.resolve('public/data/global-characters.json')
const TRAITS_PATH = path.resolve('public/data/character-traits.json')
const OUT_DIR = path.resolve('scripts/batches')

const ENRICH_MODE = process.argv.includes('--enrich')
const BATCH_SIZE = ENRICH_MODE ? 150 : 80

// 👇 USERNAMES DE ANILIST:
const USERS = ['bluefox284', 'mzubiriar']

const ANILIST_URL = 'https://graphql.anilist.co'

const USER_LIST_QUERY = `
query ($userName: String) {
  MediaListCollection(userName: $userName, type: ANIME, status_in: [COMPLETED, CURRENT, PAUSED, REPEATING]) {
    lists {
      entries {
        media {
          title { romaji }
          characters(sort: [ROLE, FAVOURITES_DESC], perPage: 10) {
            nodes {
              id
              name { full }
            }
          }
        }
      }
    }
  }
}
`

async function fetchUserCharacters(userName) {
  if (!userName || userName.startsWith('TU_') || userName.startsWith('USUARIO_')) return []
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: USER_LIST_QUERY, variables: { userName } }),
  })
  const json = await res.json()
  const lists = json?.data?.MediaListCollection?.lists || []
  const chars = []

  for (const list of lists) {
    for (const entry of list.entries || []) {
      const animeTitle = entry.media?.title?.romaji || 'Unknown'
      for (const ch of entry.media?.characters?.nodes || []) {
        chars.push({
          id: String(ch.id),
          name: ch.name?.full || 'Unknown',
          anime: animeTitle,
        })
      }
    }
  }
  return chars
}

function needsEnrichment(traitEntry) {
  if (!traitEntry) return true
  return !traitEntry.occupation || !traitEntry.combatStyle
}

async function main() {
  // 1. Cargar Top global
  const rawGlobal = JSON.parse(fs.readFileSync(CHARS_PATH, 'utf-8'))
  const allCandidates = rawGlobal.map((c) => ({
    id: String(c.id),
    name: c.name?.full || 'Unknown',
    anime: c.media?.nodes?.[0]?.title?.romaji || 'Unknown',
  }))

  // 2. Añadir personajes de vuestras listas de AniList
  for (const user of USERS) {
    console.log(`Consultando lista de AniList para: ${user}...`)
    const userChars = await fetchUserCharacters(user)
    console.log(` -> ${userChars.length} apariciones encontradas para ${user}`)
    allCandidates.push(...userChars)
  }

  // 3. Cargar los ya etiquetados y deduplicar por ID
  const existingTraits = fs.existsSync(TRAITS_PATH)
    ? JSON.parse(fs.readFileSync(TRAITS_PATH, 'utf-8'))
    : {}

  const seen = new Set()
  const pending = []

  for (const c of allCandidates) {
    if (seen.has(c.id)) continue
    seen.add(c.id)

    const current = existingTraits[c.id]
    if (!current) {
      pending.push(c)
    } else if (ENRICH_MODE && needsEnrichment(current)) {
      pending.push(c)
    }
  }

  // Limpiar lotes antiguos antes de escribir los nuevos
  fs.rmSync(OUT_DIR, { recursive: true, force: true })
  fs.mkdirSync(OUT_DIR, { recursive: true })

  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const chunk = pending.slice(i, i + BATCH_SIZE)
    const batchNum = String(Math.floor(i / BATCH_SIZE) + 1).padStart(2, '0')
    fs.writeFileSync(
      path.join(OUT_DIR, `batch_${batchNum}.json`),
      JSON.stringify(chunk, null, 2),
      'utf-8'
    )
  }

  console.log(
    `\nModo: ${ENRICH_MODE ? 'ENRIQUECIMIENTO (--enrich)' : 'SOLO NUEVOS'} | Total únicos: ${seen.size} | Pendientes: ${pending.length} | Lotes creados: ${Math.ceil(pending.length / BATCH_SIZE)}`
  )
}

main()