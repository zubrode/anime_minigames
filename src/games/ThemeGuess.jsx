// src/games/ThemeGuess.jsx

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'
import {
  pickPlayableThemeRound,
  prefetchThemeCandidate,
  THEME_FILTER_OPTIONS,
} from '../services/animeThemesApi'

const THEME_GUESS_STATS_KEY = 'theme_guess_stats_by_key'
const TOTAL_ROUNDS_PER_MATCH = 20
const CLIP_DURATION_SECONDS = 20
const BASE_POINTS_PER_HIT = 20

const MEDIA_ERROR_LABELS = {
  1: 'Carga cancelada (ABORTED)',
  2: 'Error de red o corte de CDN (NETWORK)',
  3: 'Error al decodificar WebM (DECODE)',
  4: 'Formato o URL no soportada / bloqueada (SRC_NOT_SUPPORTED)',
}

const DIFFICULTY_OPTIONS = [
  {
    id: 'top250',
    label: 'Fácil · Top 250',
    shortLabel: 'Top 250',
    pages: 5,
    activeClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'top500',
    label: 'Normal · Top 500',
    shortLabel: 'Top 500',
    pages: 10,
    activeClass: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'top750',
    label: 'Difícil · Top 750',
    shortLabel: 'Top 750',
    pages: 15,
    activeClass: 'bg-rose-600 text-white',
  },
]

const DEFAULT_STATS = {
  bestStreak: 0,
  bestMatchScore: 0,
  totalCorrect: 0,
  matchesCompleted: 0,
}

function getMatchMultiplier(bestMatchStreak) {
  if (bestMatchStreak >= 20) return 2
  if (bestMatchStreak >= 10) return 1.5
  return 1
}

function computeMatchScore(correctCount, bestMatchStreak) {
  if (correctCount <= 0) return 0
  return Math.round(
    correctCount * BASE_POINTS_PER_HIT * getMatchMultiplier(bestMatchStreak)
  )
}

function getAnimeDisplayName(anime) {
  return anime?.title?.english || anime?.title?.romaji || 'Anime'
}

function loadPoolBySource(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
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

function ThemeGuess({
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
  const [difficulty, setDifficulty] = useState('top250')
  const [themeFilter, setThemeFilter] = useState('ALL')
  const [clipMode, setClipMode] = useState('mixed') // 'mixed' | 'start'

  const [pool, setPool] = useState([])
  const [round, setRound] = useState(null)
  const [roundNumber, setRoundNumber] = useState(1)
  const [matchCorrect, setMatchCorrect] = useState(0)
  const [matchBestStreak, setMatchBestStreak] = useState(0)
  const [usedAnimeIds, setUsedAnimeIds] = useState([])
  const [matchFinished, setMatchFinished] = useState(false)

  const [status, setStatus] = useState('playing')
  const [selectedOptionId, setSelectedOptionId] = useState(null)

  const [timeLeft, setTimeLeft] = useState(CLIP_DURATION_SECONDS)
  const [mediaReady, setMediaReady] = useState(false)
  const [needsUserPlay, setNeedsUserPlay] = useState(false)
  const [volume, setVolume] = useState(0.5)
  const [videoVariantIndex, setVideoVariantIndex] = useState(0)
  const [videoRetryNonce, setVideoRetryNonce] = useState(0)
  const [roundWantsRandomStart, setRoundWantsRandomStart] = useState(false)
  const [seekDisabledForRound, setSeekDisabledForRound] = useState(false)
  const [useAudioFallback, setUseAudioFallback] = useState(false)
  const [videoFailInfo, setVideoFailInfo] = useState(null)
  const [autoSkipAttempts, setAutoSkipAttempts] = useState(0)
  const [mediaError, setMediaError] = useState(null)

  const [streak, setStreak] = useState(0)
  const [lastEarnedPoints, setLastEarnedPoints] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)

  const [loadingPool, setLoadingPool] = useState(true)
  const [loadingRound, setLoadingRound] = useState(false)
  const [error, setError] = useState(null)

  const [statsByKey, setStatsByKey] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_GUESS_STATS_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const mediaRef = useRef(null)
  const timerStartRef = useRef(null)
  const resolvedRef = useRef(false)
  const hasSeekedRef = useRef(false)
  const attemptedRandomSeekRef = useRef(false)
  const hasStartedPlaybackRef = useRef(false)
  const prefetchTimeoutRef = useRef(null)
  const seekTimeoutRef = useRef(null)

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[0]

  const matchMultiplier = getMatchMultiplier(matchBestStreak)
  const matchScore = computeMatchScore(matchCorrect, matchBestStreak)

  let statsKey = `global-${difficulty}-${themeFilter}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    statsKey = `multi-${pair}-${combineMode}-${themeFilter}`
  } else if (source === 'user' && singlePlayer) {
    statsKey = `user-${singlePlayer.name.toLowerCase()}-${themeFilter}`
  }

  const stats = statsByKey[statsKey] || DEFAULT_STATS
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  const clearPendingTimers = useCallback(() => {
    if (prefetchTimeoutRef.current) {
      clearTimeout(prefetchTimeoutRef.current)
      prefetchTimeoutRef.current = null
    }
    if (seekTimeoutRef.current) {
      clearTimeout(seekTimeoutRef.current)
      seekTimeoutRef.current = null
    }
  }, [])

  const resetActiveMediaElement = useCallback(() => {
    clearPendingTimers()
    hasSeekedRef.current = false
    attemptedRandomSeekRef.current = false
    hasStartedPlaybackRef.current = false
    const el = mediaRef.current
    if (!el) return
    try {
      el.pause()
      el.removeAttribute('src')
      el.load()
    } catch {
      // Ignorar al desmontar o limpiar
    }
  }, [clearPendingTimers])

  const getModeLabel = useCallback(() => {
    const filterTag = themeFilter === 'ALL' ? '' : ` · ${themeFilter}`
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'})${filterTag}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name}${filterTag}`
    }
    return `Global (${activeDifficulty.shortLabel})${filterTag}`
  }, [source, combineMode, singlePlayer, activeDifficulty.shortLabel, themeFilter])

  const saveStats = useCallback(
    (updatedStats) => {
      setStatsByKey((prev) => {
        const next = { ...prev, [statsKey]: updatedStats }
        localStorage.setItem(THEME_GUESS_STATS_KEY, JSON.stringify(next))
        return next
      })
    },
    [statsKey]
  )

  const startRoundFromPool = useCallback(
    (targetPool, currentExcludedIds, currentFilter, nextSkipCount = 0) => {
      resetActiveMediaElement()
      setLoadingRound(true)
      setError(null)
      setMediaError(null)
      setMediaReady(false)
      setNeedsUserPlay(false)
      setVideoVariantIndex(0)
      setVideoRetryNonce(0)
      setRoundWantsRandomStart(clipMode === 'mixed' && Math.random() < 0.5)
      setSeekDisabledForRound(false)
      setUseAudioFallback(false)
      setVideoFailInfo(null)
      setAutoSkipAttempts(nextSkipCount)
      setSelectedOptionId(null)
      setLastEarnedPoints(0)
      setStatus('playing')
      setTimeLeft(CLIP_DURATION_SECONDS)
      timerStartRef.current = null
      resolvedRef.current = false

      pickPlayableThemeRound({
        pool: targetPool,
        source,
        globalLimit: activeDifficulty.pages * 50,
        themeFilter: currentFilter,
        excludedAnimeIds: currentExcludedIds,
      })
        .then((nextRound) => {
          setRound(nextRound)
          setUsedAnimeIds((prev) =>
            prev.includes(nextRound.anime.id)
              ? prev
              : [...prev, nextRound.anime.id]
          )
          setLoadingRound(false)
        })
        .catch((err) => {
          setError(
            err.message ||
              'No se pudo cargar el vídeo del tema desde AnimeThemes'
          )
          setLoadingRound(false)
        })
    },
    [source, activeDifficulty.pages, clipMode, resetActiveMediaElement]
  )

  useEffect(() => {
    let isCancelled = false

    loadPoolBySource(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        if (isCancelled) return
        setPool(data)
        setRoundNumber(1)
        setMatchCorrect(0)
        setMatchBestStreak(0)
        setUsedAnimeIds([])
        setMatchFinished(false)
        setStreak(0)
        setLastEarnedPoints(0)
        setScoreRowId(null)
        setLoadingPool(false)
        startRoundFromPool(data, [], themeFilter, 0)
      })
      .catch((err) => {
        if (isCancelled) return
        setError(err.message || 'No se pudo cargar el catálogo de animes')
        setLoadingPool(false)
      })

    return () => {
      isCancelled = true
      resetActiveMediaElement()
    }
  }, [
    source,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
    themeFilter,
    startRoundFromPool,
    resetActiveMediaElement,
  ])

  const handleBreakCurrentStreak = useCallback(() => {
    setStreak(0)
    setLastEarnedPoints(0)
  }, [])

  const handleTimeout = useCallback(() => {
    if (resolvedRef.current || status !== 'playing') return
    resolvedRef.current = true
    setStatus('timeout')
    setTimeLeft(0)
    if (!versus?.enabled) {
      handleBreakCurrentStreak()
    }
  }, [status, versus?.enabled, handleBreakCurrentStreak])

  useEffect(() => {
    if (
      status !== 'playing' ||
      !mediaReady ||
      needsUserPlay ||
      loadingRound ||
      matchFinished
    ) {
      return
    }

    if (!timerStartRef.current) {
      timerStartRef.current = Date.now()
    }

    const intervalId = setInterval(() => {
      const elapsedSec = (Date.now() - timerStartRef.current) / 1000
      const remaining = Math.max(0, Math.ceil(CLIP_DURATION_SECONDS - elapsedSec))
      setTimeLeft(remaining)

      if (elapsedSec >= CLIP_DURATION_SECONDS) {
        clearInterval(intervalId)
        handleTimeout()
      }
    }, 200)

    return () => clearInterval(intervalId)
  }, [
    status,
    mediaReady,
    needsUserPlay,
    loadingRound,
    matchFinished,
    handleTimeout,
  ])

  const activeVideoUrls = round?.theme?.videoUrls?.length
    ? round.theme.videoUrls
    : round?.theme?.videoUrl
      ? [round.theme.videoUrl]
      : []

  const activeMediaUrl = useAudioFallback
    ? round?.theme?.audioUrl || null
    : activeVideoUrls[videoVariantIndex] || round?.theme?.videoUrl || null

  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.volume = volume
    }
  }, [volume, activeMediaUrl])

  const handleSelectOption = useCallback(
    async (option) => {
      if (!round || status !== 'playing' || resolvedRef.current) return
      resolvedRef.current = true
      setSelectedOptionId(option.id)

      const isCorrect = option.id === round.anime.id

      if (isCorrect) {
        setStatus('won')
        const nextMatchCorrect = matchCorrect + 1
        setMatchCorrect(nextMatchCorrect)

        if (versus?.enabled) {
          setLastEarnedPoints(BASE_POINTS_PER_HIT)
          versus.onAwardPoints(versus.currentTurn, BASE_POINTS_PER_HIT)
          return
        }

        const nextStreak = streak + 1
        const nextBestMatchStreak = Math.max(matchBestStreak, nextStreak)
        const nextMultiplier = getMatchMultiplier(nextBestMatchStreak)
        const nextMatchScore = computeMatchScore(
          nextMatchCorrect,
          nextBestMatchStreak
        )
        const gainedNow = nextMatchScore - matchScore

        setStreak(nextStreak)
        setMatchBestStreak(nextBestMatchStreak)
        setLastEarnedPoints(gainedNow)

        saveStats({
          ...stats,
          bestStreak: Math.max(stats.bestStreak || 0, nextStreak),
          bestMatchScore: Math.max(stats.bestMatchScore || 0, nextMatchScore),
          totalCorrect: (stats.totalCorrect || 0) + 1,
        })

        const newRowId = await onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'theme-guess',
          modeLabel: getModeLabel(),
          score: nextMatchScore,
          details: {
            correct: nextMatchCorrect,
            streak: nextBestMatchStreak,
            round: roundNumber,
            difficulty: source === 'global' ? difficulty : 'list',
            multiplier: nextMultiplier,
            themeFilter,
          },
        })
        if (newRowId) setScoreRowId(newRowId)
      } else {
        setStatus('lost')
        if (!versus?.enabled) {
          handleBreakCurrentStreak()
        }
      }
    },
    [
      round,
      status,
      matchCorrect,
      versus,
      streak,
      matchBestStreak,
      matchScore,
      saveStats,
      stats,
      onSaveScore,
      scoreRowId,
      getModeLabel,
      roundNumber,
      source,
      difficulty,
      themeFilter,
      handleBreakCurrentStreak,
    ]
  )

  const handleSkipRound = useCallback(() => {
    if (status !== 'playing' || resolvedRef.current) return
    resolvedRef.current = true
    setStatus('skipped')
    if (!versus?.enabled) {
      handleBreakCurrentStreak()
    }
  }, [status, versus?.enabled, handleBreakCurrentStreak])

  const handleNextRound = useCallback(() => {
    if (loadingRound) return

    if (roundNumber >= TOTAL_ROUNDS_PER_MATCH) {
      resetActiveMediaElement()
      setMatchFinished(true)
      if (!versus?.enabled) {
        saveStats({
          ...stats,
          matchesCompleted: (stats.matchesCompleted || 0) + 1,
        })
      }
      return
    }

    const nextNumber = roundNumber + 1
    setRoundNumber(nextNumber)
    if (versus?.enabled) {
      versus.onNextTurn()
    }

    const nextExcluded =
      usedAnimeIds.length >= pool.length - 4 ? [] : usedAnimeIds
    startRoundFromPool(pool, nextExcluded, themeFilter, 0)
  }, [
    loadingRound,
    roundNumber,
    resetActiveMediaElement,
    versus,
    saveStats,
    stats,
    usedAnimeIds,
    pool,
    startRoundFromPool,
    themeFilter,
  ])

  const handleStartNewMatch = useCallback(() => {
    setRoundNumber(1)
    setMatchCorrect(0)
    setMatchBestStreak(0)
    setStreak(0)
    setLastEarnedPoints(0)
    setScoreRowId(null)
    setMatchFinished(false)
    if (versus?.enabled) {
      versus.onNextTurn()
    }
    const nextExcluded =
      usedAnimeIds.length >= pool.length - 4 ? [] : usedAnimeIds
    startRoundFromPool(pool, nextExcluded, themeFilter, 0)
  }, [versus, usedAnimeIds, pool, startRoundFromPool, themeFilter])

  useEffect(() => {
    function handleKeyDown(event) {
      if (loadingPool || loadingRound || matchFinished || !round) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (status === 'playing') {
        const keyMap = { 1: 0, 2: 1, 3: 2, 4: 3 }
        if (event.key in keyMap) {
          const opt = round.options[keyMap[event.key]]
          if (opt) {
            event.preventDefault()
            handleSelectOption(opt)
          }
        }
      } else if (event.key === 'Enter') {
        event.preventDefault()
        handleNextRound()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    loadingPool,
    loadingRound,
    matchFinished,
    round,
    status,
    handleSelectOption,
    handleNextRound,
  ])

  function fallbackToZeroOnSeekFailure() {
    clearTimeout(seekTimeoutRef.current)
    seekTimeoutRef.current = null
    hasSeekedRef.current = false
    attemptedRandomSeekRef.current = false
    hasStartedPlaybackRef.current = false
    setMediaReady(false)
    setSeekDisabledForRound(true)
    setVideoRetryNonce((prev) => prev + 1)
  }

  function beginClipPlayback(media) {
    if (!media || hasStartedPlaybackRef.current) return
    clearTimeout(seekTimeoutRef.current)
    seekTimeoutRef.current = null
    hasStartedPlaybackRef.current = true
    media.volume = volume
    setMediaReady(true)

    if (source !== 'global' && round?.anime?.id) {
      clearTimeout(prefetchTimeoutRef.current)
      prefetchTimeoutRef.current = setTimeout(() => {
        prefetchThemeCandidate(pool, usedAnimeIds)
      }, 2500)
    }

    const playPromise = media.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise
        .then(() => {
          setNeedsUserPlay(false)
          if (!timerStartRef.current) {
            timerStartRef.current = Date.now()
          }
        })
        .catch(() => {
          setNeedsUserPlay(true)
        })
    }
  }

  function handleMediaCanPlay(event) {
    const media = event.currentTarget
    if (!media || status !== 'playing' || hasStartedPlaybackRef.current) return

    const shouldSeekRandom =
      clipMode === 'mixed' && roundWantsRandomStart && !seekDisabledForRound

    if (shouldSeekRandom && !hasSeekedRef.current) {
      hasSeekedRef.current = true
      const duration = Number.isFinite(media.duration) ? media.duration : 0

      if (duration > 28) {
        const minStart = 12
        const maxStart = Math.min(duration - (CLIP_DURATION_SECONDS + 2), 68)
        if (maxStart > minStart + 2) {
          const randomStart =
            minStart + Math.floor(Math.random() * (maxStart - minStart))
          attemptedRandomSeekRef.current = true

          clearTimeout(seekTimeoutRef.current)
          seekTimeoutRef.current = setTimeout(() => {
            if (!hasStartedPlaybackRef.current && !resolvedRef.current) {
              fallbackToZeroOnSeekFailure()
            }
          }, 2500)

          media.currentTime = randomStart
          return
        }
      }
    }

    beginClipPlayback(media)
  }

  function handleMediaSeeked(event) {
    const media = event.currentTarget
    if (!media || status !== 'playing') return
    if (attemptedRandomSeekRef.current && !hasStartedPlaybackRef.current) {
      beginClipPlayback(media)
    }
  }

  function handleManualPlay() {
    const media = mediaRef.current
    if (!media) return
    media.volume = volume
    media
      .play()
      .then(() => {
        setNeedsUserPlay(false)
        if (!timerStartRef.current) {
          timerStartRef.current = Date.now()
        }
      })
      .catch(() => {
        setMediaError({
          message: 'Tu navegador no pudo reproducir este tema.',
          url: activeMediaUrl || '',
        })
      })
  }

  function handleMediaError(event) {
    const code = event.currentTarget?.error?.code
    const detail = MEDIA_ERROR_LABELS[code] || 'Error desconocido de reproducción'

    if (
      !useAudioFallback &&
      attemptedRandomSeekRef.current &&
      !seekDisabledForRound
    ) {
      fallbackToZeroOnSeekFailure()
      return
    }

    if (!useAudioFallback && videoVariantIndex + 1 < activeVideoUrls.length) {
      clearPendingTimers()
      hasSeekedRef.current = false
      attemptedRandomSeekRef.current = false
      hasStartedPlaybackRef.current = false
      setMediaReady(false)
      setSeekDisabledForRound(false)
      setVideoVariantIndex((prev) => prev + 1)
      return
    }

    if (!useAudioFallback && round?.theme?.audioUrl) {
      clearPendingTimers()
      hasSeekedRef.current = false
      attemptedRandomSeekRef.current = false
      hasStartedPlaybackRef.current = false
      setVideoFailInfo({
        code,
        detail,
        url: activeMediaUrl,
      })
      setMediaReady(false)
      setUseAudioFallback(true)
      return
    }

    if (status === 'playing' && autoSkipAttempts < 3) {
      startRoundFromPool(pool, usedAnimeIds, themeFilter, autoSkipAttempts + 1)
      return
    }

    setMediaError({
      message: 'No se pudo cargar este tema desde AnimeThemes.',
      detail,
      url: activeMediaUrl || '',
    })
  }

  function handleRetryVideo() {
    resetActiveMediaElement()
    setMediaError(null)
    setVideoFailInfo(null)
    setMediaReady(false)
    setSeekDisabledForRound(false)
    setUseAudioFallback(false)
    setVideoVariantIndex(0)
    setVideoRetryNonce((prev) => prev + 1)
  }

  function handleRetry() {
    setLoadingPool(true)
    setError(null)
    loadPoolBySource(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((data) => {
        setPool(data)
        setRoundNumber(1)
        setMatchCorrect(0)
        setMatchBestStreak(0)
        setStreak(0)
        setLastEarnedPoints(0)
        setScoreRowId(null)
        setUsedAnimeIds([])
        setMatchFinished(false)
        setLoadingPool(false)
        startRoundFromPool(data, [], themeFilter, 0)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar el catálogo de animes')
        setLoadingPool(false)
      })
  }

  function handleSelectSource(newSource) {
    if (newSource === source || loadingPool) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return
    setLoadingPool(true)
    setError(null)
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || loadingPool) return
    setLoadingPool(true)
    setError(null)
    setDifficulty(newDifficulty)
  }

  function handleSelectThemeFilter(newFilter) {
    if (newFilter === themeFilter || loadingPool || loadingRound) return
    setLoadingPool(true)
    setError(null)
    setThemeFilter(newFilter)
  }

  const progressPct = Math.max(
    0,
    Math.min(100, (timeLeft / CLIP_DURATION_SECONDS) * 100)
  )

  const visibilityClass =
    status === 'playing' && !mediaReady ? 'opacity-0' : 'opacity-100'

  const videoBlurClass =
    status === 'playing'
      ? 'blur-3xl scale-125 pointer-events-none select-none'
      : 'blur-none scale-100'

  const coverBlurClass =
    status === 'playing'
      ? 'blur-3xl scale-125 opacity-60 pointer-events-none select-none'
      : 'blur-none scale-100 opacity-100'

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            onClick={() => handleSelectSource('global')}
            disabled={loadingPool}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              source === 'global'
                ? 'bg-fuchsia-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({activeDifficulty.shortLabel})
          </button>

          <button
            onClick={() => handleSelectSource('user')}
            disabled={loadingPool || !singlePlayer}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-fuchsia-600 text-white cursor-pointer'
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
              disabled={loadingPool}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'multi'
                  ? 'bg-fuchsia-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Temas:
          </span>
          {THEME_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleSelectThemeFilter(opt.id)}
              disabled={loadingPool || loadingRound}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                themeFilter === opt.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}

          <span className="text-xs text-slate-600 mx-1 hidden sm:inline">|</span>

          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Inicio:
          </span>
          <button
            type="button"
            onClick={() => setClipMode('mixed')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              clipMode === 'mixed'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🎲 Mixto (0:00 + Azar)
          </button>
          <button
            type="button"
            onClick={() => setClipMode('start')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              clipMode === 'start'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            ⏮️ Siempre 0:00
          </button>
        </div>

        {source === 'global' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Catálogo:
            </span>
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectDifficulty(opt.id)}
                disabled={loadingPool}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  difficulty === opt.id
                    ? opt.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loadingPool ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Preparando catálogo de animes...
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
      ) : matchFinished ? (
        <div className="max-w-xl mx-auto bg-slate-900 border border-fuchsia-500/40 rounded-2xl p-8 text-center shadow-2xl space-y-5">
          <div className="text-5xl">🎵</div>
          <h3 className="text-2xl font-black text-white">
            ¡Ronda de {TOTAL_ROUNDS_PER_MATCH} completada!
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] uppercase text-slate-400">Aciertos</p>
              <p className="text-xl font-black text-emerald-300">
                {matchCorrect} / {TOTAL_ROUNDS_PER_MATCH}
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] uppercase text-slate-400">
                Mejor racha
              </p>
              <p className="text-xl font-black text-amber-300">
                🔥 {matchBestStreak}
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] uppercase text-slate-400">Bonus</p>
              <p className="text-xl font-black text-fuchsia-300">
                ×{matchMultiplier}
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] uppercase text-slate-400">Puntos</p>
              <p className="text-xl font-black text-indigo-300">
                {matchScore}
              </p>
            </div>
          </div>

          {!versus?.enabled && matchScore > 0 && (
            <p className="text-xs text-indigo-300">
              🏆 Puntuación final guardada en el Ranking Global:{' '}
              <strong>{matchScore} pts</strong> ({matchCorrect} aciertos ×{' '}
              {BASE_POINTS_PER_HIT} pts × {matchMultiplier}).
            </p>
          )}

          <button
            onClick={handleStartNewMatch}
            className="px-6 py-3 rounded-xl font-bold bg-fuchsia-600 hover:bg-fuchsia-500 text-white transition cursor-pointer"
          >
            Jugar otra ronda de {TOTAL_ROUNDS_PER_MATCH} →
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-fuchsia-500/30 text-sm">
              Canción:{' '}
              <strong className="text-fuchsia-300">
                {roundNumber} / {TOTAL_ROUNDS_PER_MATCH}
              </strong>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-sm">
              Aciertos:{' '}
              <strong className="text-emerald-300">
                {matchCorrect} / {TOTAL_ROUNDS_PER_MATCH}
              </strong>
            </div>

            {!versus?.enabled && (
              <>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/30 text-sm">
                  🔥 Racha:{' '}
                  <strong className="text-amber-300">{streak}</strong>{' '}
                  <span className="text-slate-500 text-xs">
                    (Partida: {matchBestStreak} · Récord: {stats.bestStreak})
                  </span>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                  ⭐ Pts partida:{' '}
                  <strong className="text-indigo-300">{matchScore}</strong>
                  <span
                    className={`ml-1.5 text-[11px] font-bold ${
                      matchMultiplier === 2
                        ? 'text-fuchsia-300'
                        : matchMultiplier === 1.5
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  >
                    (×{matchMultiplier})
                  </span>
                </div>
              </>
            )}
          </div>

          {!versus?.enabled && (
            <p className="text-center text-[11px] text-slate-400">
              {BASE_POINTS_PER_HIT} pts/acierto · 10 seguidas en la partida ={' '}
              <strong className="text-amber-300">×1.5 total</strong> · 20/20 ={' '}
              <strong className="text-fuchsia-300">×2 total</strong> (se guarda
              en el Ranking Global)
            </p>
          )}

          {versus?.enabled && (
            <p className="text-center text-xs uppercase tracking-wider font-bold text-amber-300">
              Turno de @{activePlayer?.name} · +{BASE_POINTS_PER_HIT} pts por
              acierto
            </p>
          )}

          <div className="max-w-2xl mx-auto space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl px-4 py-2.5 text-center">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 text-[11px] font-extrabold text-fuchsia-300 mb-1">
                  {roundNumber} / {TOTAL_ROUNDS_PER_MATCH}
                </span>

                {status === 'playing' || !round ? (
                  <p className="text-2xl font-black text-slate-400">?</p>
                ) : (
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[11px] font-extrabold text-sky-300">
                        {round.theme.label}
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        {getAnimeDisplayName(round.anime)}
                      </h3>
                    </div>
                    <p className="text-sm font-bold text-amber-300">
                      🎵 {round.theme.songTitle}
                    </p>
                    <p className="text-xs text-slate-300">
                      🎤 {round.theme.artists}
                    </p>
                  </div>
                )}
              </div>

              <div className="w-full max-w-md mx-auto aspect-video relative rounded-xl overflow-hidden bg-black border border-slate-800 flex items-center justify-center">
                {loadingRound || !round ? (
                  <div className="text-sm text-slate-400 animate-pulse">
                    Buscando tema en AnimeThemes...
                  </div>
                ) : mediaError ? (
                  <div className="p-4 text-center space-y-2.5 max-w-sm">
                    <p className="text-xs sm:text-sm font-semibold text-rose-300">
                      {mediaError.message}
                    </p>
                    {mediaError.detail && (
                      <p className="text-[11px] text-slate-400">
                        {mediaError.detail}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        onClick={() =>
                          startRoundFromPool(pool, usedAnimeIds, themeFilter, 0)
                        }
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        Probar otra canción
                      </button>
                      {mediaError.url && (
                        <a
                          href={mediaError.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700"
                        >
                          Abrir vídeo directo ↗
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {useAudioFallback ? (
                      <div className="w-full h-full relative flex flex-col items-center justify-center bg-slate-950">
                        <img
                          src={round.anime.coverImage?.large}
                          alt={
                            status === 'playing'
                              ? 'Portada borrosa'
                              : getAnimeDisplayName(round.anime)
                          }
                          className={`w-full h-full object-cover transition-all duration-700 ${coverBlurClass}`}
                        />
                        <audio
                          key={`${activeMediaUrl}-${videoRetryNonce}`}
                          ref={mediaRef}
                          src={activeMediaUrl}
                          preload="auto"
                          referrerPolicy="no-referrer"
                          controls={status !== 'playing'}
                          onCanPlay={handleMediaCanPlay}
                          onSeeked={handleMediaSeeked}
                          onError={handleMediaError}
                          className={
                            status === 'playing'
                              ? 'hidden'
                              : 'absolute bottom-2 left-2 right-2 w-[calc(100%-1rem)]'
                          }
                        />
                      </div>
                    ) : (
                      <video
                        key={`${activeMediaUrl}-${videoRetryNonce}`}
                        ref={mediaRef}
                        src={activeMediaUrl}
                        preload="auto"
                        referrerPolicy="no-referrer"
                        playsInline
                        controls={status !== 'playing'}
                        onCanPlay={handleMediaCanPlay}
                        onSeeked={handleMediaSeeked}
                        onError={handleMediaError}
                        className={`w-full h-full object-contain transition-all duration-700 ${visibilityClass} ${videoBlurClass}`}
                      />
                    )}

                    {status === 'playing' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        {!mediaReady ? (
                          <span className="px-3.5 py-1.5 rounded-xl bg-slate-950/80 text-xs font-semibold text-slate-300">
                            Cargando tema...
                          </span>
                        ) : needsUserPlay ? (
                          <button
                            type="button"
                            onClick={handleManualPlay}
                            className="pointer-events-auto px-4 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-extrabold text-xs sm:text-sm shadow-xl cursor-pointer transition"
                          >
                            ▶ Pulsa para reproducir (20s)
                          </button>
                        ) : (
                          <div className="flex flex-col items-center gap-1.5">
                            <span className="text-5xl sm:text-6xl font-black text-amber-100/90 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)] tabular-nums">
                              {timeLeft}
                            </span>
                            {useAudioFallback && (
                              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-slate-950/80 border border-slate-700 text-[10px] font-bold text-sky-300">
                                  🎧 Audio respaldo
                                  {videoFailInfo?.code
                                    ? ` (err ${videoFailInfo.code})`
                                    : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleRetryVideo}
                                  className="px-2 py-0.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-amber-300 cursor-pointer"
                                >
                                  ↻ Reintentar vídeo
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {status === 'playing' && mediaReady && !needsUserPlay && (
                      <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-slate-800/80">
                        <div
                          className="h-full bg-sky-400 transition-all duration-200"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <span>🔊</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      className="w-24 accent-fuchsia-500 cursor-pointer"
                    />
                  </label>

                  {useAudioFallback && videoFailInfo?.url && (
                    <a
                      href={videoFailInfo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-slate-400 hover:text-sky-300 underline"
                    >
                      Probar vídeo ↗
                    </a>
                  )}
                </div>

                {status === 'playing' ? (
                  <button
                    type="button"
                    onClick={handleSkipRound}
                    disabled={loadingRound || !round}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50"
                  >
                    Saltar →
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-extrabold ${
                        status === 'won'
                          ? 'text-emerald-300'
                          : status === 'timeout'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {status === 'won'
                        ? `✓ ¡Acierto! (+${lastEarnedPoints} pts)`
                        : status === 'timeout'
                          ? '⏱️ ¡Tiempo agotado!'
                          : status === 'skipped'
                            ? '⏭️ Ronda saltada'
                            : '✕ ¡Incorrecto!'}
                    </span>

                    <button
                      type="button"
                      onClick={handleNextRound}
                      className="px-5 py-2 rounded-xl text-sm font-bold bg-fuchsia-600 hover:bg-fuchsia-500 text-white transition cursor-pointer"
                    >
                      {roundNumber >= TOTAL_ROUNDS_PER_MATCH
                        ? 'Ver resumen 20/20 →'
                        : versus?.enabled
                          ? `Siguiente (Turno de @${nextPlayer?.name}) →`
                          : 'Siguiente →'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {round && !loadingRound && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {round.options.map((option, idx) => {
                  const isTarget = option.id === round.anime.id
                  const isChosen = option.id === selectedOptionId

                  let cardClass =
                    'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100 cursor-pointer'

                  if (status !== 'playing') {
                    if (isTarget) {
                      cardClass =
                        'bg-emerald-950/60 border-emerald-400 text-emerald-100 shadow-lg shadow-emerald-500/15'
                    } else if (isChosen) {
                      cardClass =
                        'bg-rose-950/60 border-rose-500 text-rose-200'
                    } else {
                      cardClass =
                        'bg-slate-900/50 border-slate-800 text-slate-500 opacity-60'
                    }
                  }

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={status !== 'playing'}
                      onClick={() => handleSelectOption(option)}
                      className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition ${cardClass}`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-slate-950/80 border border-slate-700 flex items-center justify-center text-xs font-black text-amber-300 shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-sm leading-snug line-clamp-2">
                        {getAnimeDisplayName(option)}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default ThemeGuess