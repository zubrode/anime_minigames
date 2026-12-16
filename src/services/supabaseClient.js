// src/services/supabaseClient.js

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey)
  : null

export const GAMES_CATALOG = [
  { id: 'higher-or-lower', name: 'Higher or Lower', emoji: '⚖️' },
  { id: 'anicard', name: 'AniCard', emoji: '🃏' },
  { id: 'hangman', name: 'Ahorcado Anime', emoji: '🪢' },
  { id: 'seiyuu', name: 'Seiyuu Connection', emoji: '🎙️' },
  { id: 'zoom-out', name: 'Zoom Out', emoji: '🔍' },
  { id: 'time-attack', name: 'Time Attack', emoji: '⚡' },
  { id: 'synopsis', name: 'Sinopsis', emoji: '📖' },
  { id: 'anime-chain', name: 'Anime Chain', emoji: '🔗' },
  { id: 'aniwordle', name: 'AniWordle', emoji: '🟩' },
  { id: 'anime-timeline', name: 'Anime Timeline', emoji: '⏳' },
  { id: 'the-impostor', name: 'El Impostor', emoji: '🕵️' },
  { id: 'tag-guess', name: 'Tag Guess', emoji: '🏷️' },
  { id: 'theme-guess', name: 'OP / ED Quiz', emoji: '🎵' },
  { id: 'who-said-it', name: 'Who Said It?', emoji: '💬' },
  { id: 'aniframed', name: 'AniFramed', emoji: '🎬' },
  { id: 'list-detective', name: 'List Detective', emoji: '🧐' },
  { id: 'slot-machine', name: 'Slot Machine', emoji: '🎰' },
  { id: 'ani-puzzle', name: 'AniPuzzle', emoji: '🧩' },
  { id: 'ani-who', name: 'AniWho?', emoji: '🎭' },
  { id: 'ani-connections', name: 'AniConnections', emoji: '🗂️' },
]

function normalizeUsername(username) {
  return username.trim()
}

function usernameToInternalEmail(username) {
  const slug = normalizeUsername(username).toLowerCase()
  return `${slug}@animeminigames.app`
}

export function validateUsernameFormat(username) {
  const clean = normalizeUsername(username)
  if (!/^[a-zA-Z0-9._-]{3,20}$/.test(clean)) {
    return 'El usuario debe tener entre 3 y 20 caracteres (solo letras, números, ".", "_" o "-")'
  }
  return null
}

function translateAuthError(message = '') {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return 'Usuario o contraseña incorrectos'
  }
  if (lower.includes('user already registered')) {
    return 'Ese nombre de usuario ya está registrado'
  }
  if (lower.includes('código secreto inválido')) {
    return 'El código secreto de invitación es incorrecto'
  }
  if (lower.includes('duplicate key') || lower.includes('unique constraint')) {
    return 'Ese nombre de usuario ya existe'
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres'
  }
  return message || 'Error de autenticación'
}

export async function registerWithInvite({ username, password, inviteCode }) {
  if (!supabase) throw new Error('Supabase no está configurado')

  const usernameError = validateUsernameFormat(username)
  if (usernameError) {
    throw new Error(usernameError)
  }

  if (password.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres')
  }

  const cleanCode = inviteCode.trim()
  if (cleanCode !== '@AniMinigames_8') {
    throw new Error('El código secreto de invitación es incorrecto')
  }

  const cleanUsername = normalizeUsername(username)
  const email = usernameToInternalEmail(cleanUsername)

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: cleanUsername,
        invite_code: cleanCode,
      },
    },
  })

  if (error) {
    throw new Error(translateAuthError(error.message))
  }

  if (data.user && !data.session) {
    throw new Error(
      'Cuenta creada, pero falta desactivar "Confirm email" en Supabase Authentication -> Providers -> Email.'
    )
  }

  return data
}

export async function loginWithUsername({ username, password }) {
  if (!supabase) throw new Error('Supabase no está configurado')

  const usernameError = validateUsernameFormat(username)
  if (usernameError) {
    throw new Error(usernameError)
  }

  const email = usernameToInternalEmail(username)

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    throw new Error(translateAuthError(error.message))
  }

  return data
}

export async function logoutAccount() {
  if (!supabase) return
  await supabase.auth.signOut()
}

export async function fetchMyProfile(userId) {
  if (!supabase || !userId) return null

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, anilist_username, created_at')
    .eq('id', userId)
    .single()

  if (error) {
    throw new Error(`No se pudo cargar tu perfil (${error.message})`)
  }

  return data
}

export async function saveGameScore({
  rowId = null,
  userId,
  gameId,
  modeLabel = 'Global',
  score,
  details = {},
}) {
  if (!supabase || !userId || !gameId || !score || score <= 0) return null

  const roundedScore = Math.round(score)

  if (rowId) {
    const { data, error } = await supabase
      .from('game_scores')
      .update({
        mode_label: modeLabel,
        score: roundedScore,
        details,
      })
      .eq('id', rowId)
      .eq('user_id', userId)
      .select('id')
      .single()

    if (error) {
      throw new Error(error.message)
    }
    return data?.id || rowId
  }

  const { data, error } = await supabase
    .from('game_scores')
    .insert([
      {
        user_id: userId,
        game_id: gameId,
        mode_label: modeLabel,
        score: roundedScore,
        details,
      },
    ])
    .select('id')
    .single()

  if (error) {
    throw new Error(error.message)
  }

  return data?.id || null
}

export async function fetchLeaderboardData() {
  if (!supabase) throw new Error('Supabase no está configurado')

  const [profilesRes, scoresRes] = await Promise.all([
    supabase.from('profiles').select('id, username, created_at'),
    supabase
      .from('game_scores')
      .select('id, user_id, game_id, mode_label, score, details, created_at')
      .order('created_at', { ascending: false })
      .limit(1000),
  ])

  if (profilesRes.error) {
    throw new Error(
      `No se pudieron cargar los perfiles (${profilesRes.error.message})`
    )
  }
  if (scoresRes.error) {
    throw new Error(
      `No se pudieron cargar las puntuaciones (${scoresRes.error.message})`
    )
  }

  return {
    profiles: profilesRes.data || [],
    scores: scoresRes.data || [],
  }
}

const LOCAL_REPORTS_KEY = 'ani_trait_reports_fallback'

export async function submitTraitReport({
  gameId,
  entityType = 'character',
  entityId,
  entityName,
  field,
  currentValue = '',
  suggestedValue = '',
  notes = '',
}) {
  const payload = {
    game_id: String(gameId || 'unknown'),
    entity_type: String(entityType || 'character'),
    entity_id: String(entityId),
    entity_name: String(entityName || 'Unknown'),
    field: String(field),
    current_value: String(currentValue ?? ''),
    suggested_value: String(suggestedValue ?? ''),
    notes: String(notes ?? '').trim(),
  }

  if (!supabase) {
    const prev = JSON.parse(localStorage.getItem(LOCAL_REPORTS_KEY) || '[]')
    prev.push({ ...payload, created_at: new Date().toISOString() })
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(prev))
    return { ok: true, local: true }
  }

  const { data: authData } = await supabase.auth.getUser()
  const userId = authData?.user?.id || null

  const { error } = await supabase
    .from('trait_reports')
    .insert([{ ...payload, user_id: userId }])

  if (error) {
    throw new Error(`No se pudo enviar el reporte (${error.message})`)
  }

  return { ok: true, local: false }
}