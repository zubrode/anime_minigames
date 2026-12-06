import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchAniCardPool,
  fetchMultiplayerAniCardPool,
  fetchUserAniCardPool,
} from '../services/anilistApi'

const ANI_PUZZLE_BEST_KEY = 'ani_puzzle_best_scores'
const MAX_PEEKS_PER_ROUND = 2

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

const GRID_OPTIONS = [
  {
    size: 3,
    label: '3×3',
    subtitle: '8 fichas',
    activeClass: 'bg-indigo-600 text-white',
  },
  {
    size: 4,
    label: '4×4',
    subtitle: '15 fichas',
    activeClass: 'bg-indigo-600 text-white',
  },
  {
    size: 5,
    label: '5×5',
    subtitle: '24 fichas',
    activeClass: 'bg-indigo-600 text-white',
  },
]

const GRID_COLS_CLASS = {
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
}

function createSolvedBoard(size) {
  const total = size * size
  return Array.from({ length: total }, (_, idx) => idx)
}

function isBoardSolved(board) {
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== i) return false
  }
  return true
}

function getNeighborIndices(emptyIdx, size) {
  const row = Math.floor(emptyIdx / size)
  const col = emptyIdx % size
  const neighbors = []
  if (row > 0) neighbors.push((row - 1) * size + col)
  if (row < size - 1) neighbors.push((row + 1) * size + col)
  if (col > 0) neighbors.push(row * size + (col - 1))
  if (col < size - 1) neighbors.push(row * size + (col + 1))
  return neighbors
}

function encodeBoard3x3(board) {
  let code = 0
  for (let i = 0; i < 9; i++) {
    code = code * 9 + board[i]
  }
  return code
}

function manhattanDistance3x3(board) {
  let dist = 0
  for (let i = 0; i < 9; i++) {
    const val = board[i]
    if (val === 8) continue
    const currR = Math.floor(i / 3)
    const currC = i % 3
    const goalR = Math.floor(val / 3)
    const goalC = val % 3
    dist += Math.abs(currR - goalR) + Math.abs(currC - goalC)
  }
  return dist
}

class MinHeap {
  constructor() {
    this.items = []
  }

  push(node) {
    this.items.push(node)
    let idx = this.items.length - 1
    while (idx > 0) {
      const parentIdx = Math.floor((idx - 1) / 2)
      if (this.items[parentIdx].f <= this.items[idx].f) break
      const tmp = this.items[parentIdx]
      this.items[parentIdx] = this.items[idx]
      this.items[idx] = tmp
      idx = parentIdx
    }
  }

  pop() {
    if (this.items.length === 0) return null
    const top = this.items[0]
    const last = this.items.pop()
    if (this.items.length > 0 && last) {
      this.items[0] = last
      let idx = 0
      const len = this.items.length
      while (true) {
        const left = idx * 2 + 1
        const right = idx * 2 + 2
        let smallest = idx
        if (left < len && this.items[left].f < this.items[smallest].f) {
          smallest = left
        }
        if (right < len && this.items[right].f < this.items[smallest].f) {
          smallest = right
        }
        if (smallest === idx) break
        const tmp = this.items[idx]
        this.items[idx] = this.items[smallest]
        this.items[smallest] = tmp
        idx = smallest
      }
    }
    return top
  }

  get size() {
    return this.items.length
  }
}

function solveOptimalMoves3x3(startBoard) {
  const goalCode = encodeBoard3x3([0, 1, 2, 3, 4, 5, 6, 7, 8])
  const startCode = encodeBoard3x3(startBoard)
  if (startCode === goalCode) return 0

  const startEmpty = startBoard.indexOf(8)
  const heap = new MinHeap()
  const bestG = new Map()
  bestG.set(startCode, 0)

  heap.push({
    code: startCode,
    board: startBoard,
    emptyIdx: startEmpty,
    g: 0,
    f: manhattanDistance3x3(startBoard),
  })

  let iterations = 0
  const maxIterations = 100000

  while (heap.size > 0 && iterations < maxIterations) {
    iterations++
    const current = heap.pop()
    if (!current) break
    if (current.code === goalCode) {
      return current.g
    }

    const recordedG = bestG.get(current.code)
    if (recordedG !== undefined && current.g > recordedG) continue

    const neighbors = getNeighborIndices(current.emptyIdx, 3)
    for (const nextEmpty of neighbors) {
      const nextBoard = [...current.board]
      nextBoard[current.emptyIdx] = nextBoard[nextEmpty]
      nextBoard[nextEmpty] = 8

      const nextCode = encodeBoard3x3(nextBoard)
      const nextG = current.g + 1
      const prevBest = bestG.get(nextCode)

      if (prevBest === undefined || nextG < prevBest) {
        bestG.set(nextCode, nextG)
        heap.push({
          code: nextCode,
          board: nextBoard,
          emptyIdx: nextEmpty,
          g: nextG,
          f: nextG + manhattanDistance3x3(nextBoard),
        })
      }
    }
  }

  return manhattanDistance3x3(startBoard)
}

function generate3x3Puzzle() {
  const board = createSolvedBoard(3)
  let emptyIdx = 8
  let prevEmpty = -1

  for (let step = 0; step < 80; step++) {
    const candidates = getNeighborIndices(emptyIdx, 3).filter(
      (idx) => idx !== prevEmpty
    )
    const nextEmpty = candidates[Math.floor(Math.random() * candidates.length)]
    board[emptyIdx] = board[nextEmpty]
    board[nextEmpty] = 8
    prevEmpty = emptyIdx
    emptyIdx = nextEmpty
  }

  if (isBoardSolved(board)) {
    const candidates = getNeighborIndices(emptyIdx, 3)
    const nextEmpty = candidates[0]
    board[emptyIdx] = board[nextEmpty]
    board[nextEmpty] = 8
  }

  const optimalMoves = Math.max(1, solveOptimalMoves3x3(board))
  return { board, optimalMoves }
}

function generateWalkPuzzle(size, targetSteps) {
  const emptyTile = size * size - 1

  for (let attempt = 0; attempt < 20; attempt++) {
    const board = createSolvedBoard(size)
    let emptyIdx = emptyTile
    const visited = new Set([board.join(',')])
    let stuck = false

    for (let step = 0; step < targetSteps; step++) {
      const neighbors = getNeighborIndices(emptyIdx, size)
      const validNext = []

      for (const nextEmpty of neighbors) {
        const candidateBoard = [...board]
        candidateBoard[emptyIdx] = candidateBoard[nextEmpty]
        candidateBoard[nextEmpty] = emptyTile
        const key = candidateBoard.join(',')
        if (!visited.has(key)) {
          validNext.push({ nextEmpty, key })
        }
      }

      if (validNext.length === 0) {
        stuck = true
        break
      }

      const pick = validNext[Math.floor(Math.random() * validNext.length)]
      board[emptyIdx] = board[pick.nextEmpty]
      board[pick.nextEmpty] = emptyTile
      emptyIdx = pick.nextEmpty
      visited.add(pick.key)
    }

    if (!stuck && !isBoardSolved(board)) {
      return { board, optimalMoves: targetSteps }
    }
  }

  // Respaldo garantizado evitando retrocesos inmediatos
  const fallbackBoard = createSolvedBoard(size)
  let emptyIdx = emptyTile
  let prevEmpty = -1
  for (let step = 0; step < targetSteps; step++) {
    const candidates = getNeighborIndices(emptyIdx, size).filter(
      (idx) => idx !== prevEmpty
    )
    const nextEmpty = candidates[Math.floor(Math.random() * candidates.length)]
    fallbackBoard[emptyIdx] = fallbackBoard[nextEmpty]
    fallbackBoard[nextEmpty] = emptyTile
    prevEmpty = emptyIdx
    emptyIdx = nextEmpty
  }

  return { board: fallbackBoard, optimalMoves: targetSteps }
}

function createPuzzleState(anime, size) {
  let generated
  if (size === 3) {
    generated = generate3x3Puzzle()
  } else if (size === 4) {
    generated = generateWalkPuzzle(4, 22)
  } else {
    generated = generateWalkPuzzle(5, 32)
  }

  return {
    anime,
    size,
    board: generated.board,
    optimalMoves: generated.optimalMoves,
    moves: 0,
    isSolved: false,
    roundPoints: 0,
    peeksLeft: MAX_PEEKS_PER_ROUND,
  }
}

function pickRandomAnime(pool, usedIds) {
  let candidates = pool.filter((item) => !usedIds.includes(item.id))
  let resetUsed = false
  if (candidates.length === 0) {
    candidates = pool
    resetUsed = true
  }
  const chosen = candidates[Math.floor(Math.random() * candidates.length)]
  return {
    chosen,
    nextUsedIds: resetUsed ? [chosen.id] : [...usedIds, chosen.id],
  }
}

function normalizePuzzlePool(rawList) {
  const uniqueMap = new Map()
  for (const item of rawList) {
    const image = item.coverImage?.extraLarge || item.coverImage?.large || item.image
    const title = item.title?.english || item.title?.romaji || item.name
    if (!item?.id || !image || !title || uniqueMap.has(item.id)) continue
    uniqueMap.set(item.id, {
      id: item.id,
      title,
      image,
      year: item.seasonYear || item.startDate?.year || null,
    })
  }
  const pool = Array.from(uniqueMap.values())
  if (pool.length === 0) {
    throw new Error('No se encontraron animes con portada en esta selección.')
  }
  return pool
}

async function loadAniPuzzlePool(
  source,
  globalPages,
  player1,
  player2,
  combineMode,
  includePlanning
) {
  let rawPool
  if (source === 'multi' && player1 && player2) {
    rawPool = await fetchMultiplayerAniCardPool(
      player1.name,
      player2.name,
      combineMode,
      includePlanning
    )
  } else {
    const singlePlayer = player1 || player2
    if (source === 'user' && singlePlayer) {
      rawPool = await fetchUserAniCardPool(singlePlayer.name, includePlanning)
    } else {
      rawPool = await fetchAniCardPool(globalPages)
    }
  }

  return normalizePuzzlePool(rawPool)
}

function AniPuzzle({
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
  const [gridSize, setGridSize] = useState(3)
  const [retryCount, setRetryCount] = useState(0)

  const [dataset, setDataset] = useState({
    signature: null,
    pool: [],
    error: null,
  })

  const [puzzle, setPuzzle] = useState(null)
  const [usedAnimeIds, setUsedAnimeIds] = useState([])
  const [showNumbers, setShowNumbers] = useState(false)
  const [isPeeking, setIsPeeking] = useState(false)

  const [totalScore, setTotalScore] = useState(0)
  const [solvedCount, setSolvedCount] = useState(0)
  const [scoreRowId, setScoreRowId] = useState(null)

  const [bestScores, setBestScores] = useState(() => {
    try {
      const saved = localStorage.getItem(ANI_PUZZLE_BEST_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const peekTimerRef = useRef(null)

  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ||
    DIFFICULTY_OPTIONS[1]

  const poolSignature = `${source}|${activeDifficulty.pages}|${player1?.name || ''}|${player2?.name || ''}|${combineMode}|${includePlanning}|${retryCount}`
  const isLoading = dataset.signature !== poolSignature

  let recordKey = `global-${difficulty}-${gridSize}`
  if (source === 'multi' && isMultiplayerReady) {
    const pair = [player1.name, player2.name].sort().join('-').toLowerCase()
    recordKey = `multi-${pair}-${combineMode}-${gridSize}`
  } else if (source === 'user' && singlePlayer) {
    recordKey = `user-${singlePlayer.name.toLowerCase()}-${gridSize}`
  }

  const currentBestScore = bestScores[recordKey] || 0
  const activePlayer =
    versus?.currentTurn === 1 ? versus?.player1 : versus?.player2
  const nextPlayer =
    versus?.currentTurn === 1 ? versus?.player2 : versus?.player1

  const clearPeekTimer = useCallback(() => {
    if (peekTimerRef.current) {
      clearTimeout(peekTimerRef.current)
      peekTimerRef.current = null
    }
  }, [])

  const getModeLabel = useCallback(() => {
    if (source === 'multi') {
      return `J1+J2 (${combineMode === 'common' ? 'En común' : 'Cualquiera'}) · ${gridSize}×${gridSize}`
    }
    if (source === 'user' && singlePlayer) {
      return `Lista @${singlePlayer.name} · ${gridSize}×${gridSize}`
    }
    return `Global (${activeDifficulty.shortLabel}) · ${gridSize}×${gridSize}`
  }, [source, activeDifficulty.shortLabel, combineMode, singlePlayer, gridSize])

  useEffect(() => {
    return () => {
      clearPeekTimer()
    }
  }, [clearPeekTimer])

  useEffect(() => {
    let isCancelled = false

    loadAniPuzzlePool(
      source,
      activeDifficulty.pages,
      player1,
      player2,
      combineMode,
      includePlanning
    )
      .then((pool) => {
        if (isCancelled) return
        clearPeekTimer()
        const firstPick = pickRandomAnime(pool, [])
        setDataset({
          signature: poolSignature,
          pool,
          error: null,
        })
        setUsedAnimeIds(firstPick.nextUsedIds)
        setPuzzle(createPuzzleState(firstPick.chosen, gridSize))
        setIsPeeking(false)
        setTotalScore(0)
        setSolvedCount(0)
        setScoreRowId(null)
      })
      .catch((err) => {
        if (isCancelled) return
        clearPeekTimer()
        setDataset({
          signature: poolSignature,
          pool: [],
          error: err.message || 'No se pudo cargar el catálogo para AniPuzzle',
        })
        setPuzzle(null)
      })

    return () => {
      isCancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    poolSignature,
    source,
    activeDifficulty.pages,
    player1,
    player2,
    combineMode,
    includePlanning,
    clearPeekTimer,
  ])

  const completeSolvedRound = useCallback(
    (finalPuzzle) => {
      const extraMoves = Math.max(
        0,
        finalPuzzle.moves - finalPuzzle.optimalMoves
      )
      const roundPoints = Math.max(10, 100 - Math.floor(extraMoves / 5) * 10)
      const nextSolvedCount = solvedCount + 1
      const nextTotalScore = totalScore + roundPoints

      setSolvedCount(nextSolvedCount)
      setTotalScore(nextTotalScore)

      if (versus?.enabled) {
        versus.onAwardPoints(versus.currentTurn, roundPoints)
      } else {
        if (nextTotalScore > currentBestScore) {
          const updatedBest = { ...bestScores, [recordKey]: nextTotalScore }
          setBestScores(updatedBest)
          localStorage.setItem(ANI_PUZZLE_BEST_KEY, JSON.stringify(updatedBest))
        }

        const savePromise = onSaveScore?.({
          rowId: scoreRowId,
          gameId: 'ani-puzzle',
          modeLabel: getModeLabel(),
          score: nextTotalScore,
          details: {
            correct: nextSolvedCount,
            total: nextSolvedCount,
            lastMoves: finalPuzzle.moves,
            lastOptimalMoves: finalPuzzle.optimalMoves,
            gridSize: finalPuzzle.size,
            difficulty: source === 'global' ? difficulty : 'list',
          },
        })

        Promise.resolve(savePromise)
          .then((savedId) => {
            if (savedId) {
              setScoreRowId(savedId)
            }
          })
          .catch(() => {})
      }

      return {
        ...finalPuzzle,
        isSolved: true,
        roundPoints,
      }
    },
    [
      solvedCount,
      totalScore,
      versus,
      currentBestScore,
      bestScores,
      recordKey,
      onSaveScore,
      scoreRowId,
      getModeLabel,
      source,
      difficulty,
    ]
  )

  const handleTileClick = useCallback(
    (clickedIdx) => {
      if (!puzzle || puzzle.isSolved || isPeeking) return

      const { board, size } = puzzle
      const emptyTile = size * size - 1
      const emptyIdx = board.indexOf(emptyTile)
      if (clickedIdx === emptyIdx) return

      const clickedRow = Math.floor(clickedIdx / size)
      const clickedCol = clickedIdx % size
      const emptyRow = Math.floor(emptyIdx / size)
      const emptyCol = emptyIdx % size

      let movedCount
      const nextBoard = [...board]

      if (clickedRow === emptyRow) {
        movedCount = Math.abs(clickedCol - emptyCol)
        const step = clickedCol > emptyCol ? 1 : -1
        for (let c = emptyCol; c !== clickedCol; c += step) {
          const targetCell = emptyRow * size + c
          const sourceCell = emptyRow * size + (c + step)
          nextBoard[targetCell] = nextBoard[sourceCell]
        }
        nextBoard[clickedIdx] = emptyTile
      } else if (clickedCol === emptyCol) {
        movedCount = Math.abs(clickedRow - emptyRow)
        const step = clickedRow > emptyRow ? 1 : -1
        for (let r = emptyRow; r !== clickedRow; r += step) {
          const targetCell = r * size + emptyCol
          const sourceCell = (r + step) * size + emptyCol
          nextBoard[targetCell] = nextBoard[sourceCell]
        }
        nextBoard[clickedIdx] = emptyTile
      } else {
        return
      }

      const nextMoves = puzzle.moves + movedCount
      const solvedNow = isBoardSolved(nextBoard)
      const updatedPuzzle = {
        ...puzzle,
        board: nextBoard,
        moves: nextMoves,
      }

      if (solvedNow) {
        clearPeekTimer()
        setPuzzle(completeSolvedRound(updatedPuzzle))
      } else {
        setPuzzle(updatedPuzzle)
      }
    },
    [puzzle, isPeeking, clearPeekTimer, completeSolvedRound]
  )

  useEffect(() => {
    if (!puzzle || puzzle.isSolved || isLoading) return

    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      const { board, size } = puzzle
      const emptyTile = size * size - 1
      const emptyIdx = board.indexOf(emptyTile)
      const emptyRow = Math.floor(emptyIdx / size)
      const emptyCol = emptyIdx % size

      let tileIdx = null
      if (event.key === 'ArrowUp' && emptyRow < size - 1) {
        tileIdx = (emptyRow + 1) * size + emptyCol
      } else if (event.key === 'ArrowDown' && emptyRow > 0) {
        tileIdx = (emptyRow - 1) * size + emptyCol
      } else if (event.key === 'ArrowLeft' && emptyCol < size - 1) {
        tileIdx = emptyRow * size + (emptyCol + 1)
      } else if (event.key === 'ArrowRight' && emptyCol > 0) {
        tileIdx = emptyRow * size + (emptyCol - 1)
      }

      if (tileIdx !== null) {
        event.preventDefault()
        handleTileClick(tileIdx)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [puzzle, isLoading, handleTileClick])

  function handleRetry() {
    clearPeekTimer()
    setDataset((prev) => ({ ...prev, signature: null, error: null }))
    setRetryCount((prev) => prev + 1)
  }

  function handleSelectSource(newSource) {
    if (newSource === source || isLoading) return
    if (newSource === 'user' && !singlePlayer) return
    if (newSource === 'multi' && !isMultiplayerReady) return

    clearPeekTimer()
    setSource(newSource)
  }

  function handleSelectDifficulty(newDifficulty) {
    if (newDifficulty === difficulty || isLoading) return

    clearPeekTimer()
    setDifficulty(newDifficulty)
  }

  function handleSelectGridSize(newSize) {
    if (newSize === gridSize || isLoading || dataset.pool.length === 0) return

    clearPeekTimer()
    setGridSize(newSize)
    setIsPeeking(false)

    if (!puzzle || puzzle.isSolved) {
      const nextPick = pickRandomAnime(dataset.pool, usedAnimeIds)
      setUsedAnimeIds(nextPick.nextUsedIds)
      setPuzzle(createPuzzleState(nextPick.chosen, newSize))
    } else {
      setPuzzle(createPuzzleState(puzzle.anime, newSize))
    }
  }

  function handlePeek() {
    if (!puzzle || puzzle.isSolved || puzzle.peeksLeft <= 0 || isPeeking) {
      return
    }

    clearPeekTimer()
    setIsPeeking(true)
    setPuzzle((prev) =>
      prev ? { ...prev, peeksLeft: prev.peeksLeft - 1 } : prev
    )

    peekTimerRef.current = setTimeout(() => {
      setIsPeeking(false)
      peekTimerRef.current = null
    }, 2000)
  }

  function handleNextPuzzle() {
    if (dataset.pool.length === 0) return
    clearPeekTimer()
    setIsPeeking(false)

    const nextPick = pickRandomAnime(dataset.pool, usedAnimeIds)
    setUsedAnimeIds(nextPick.nextUsedIds)
    setPuzzle(createPuzzleState(nextPick.chosen, gridSize))

    if (versus?.enabled) {
      versus.onNextTurn()
    }
  }

  const gridColsClass = puzzle ? GRID_COLS_CLASS[puzzle.size] : 'grid-cols-3'
  const emptyTileValue = puzzle ? puzzle.size * puzzle.size - 1 : 8
  const currentPotentialPoints = puzzle
    ? Math.max(
        10,
        100 - Math.floor(Math.max(0, puzzle.moves - puzzle.optimalMoves) / 5) * 10
      )
    : 100

  return (
    <div className="space-y-6">
      {/* Selector de origen, catálogo y cuadrícula */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
            Origen:
          </span>
          <button
            type="button"
            onClick={() => handleSelectSource('global')}
            disabled={isLoading}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              source === 'global'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            🌍 Global ({activeDifficulty.shortLabel})
          </button>

          <button
            type="button"
            onClick={() => handleSelectSource('user')}
            disabled={isLoading || !singlePlayer}
            title={
              singlePlayer
                ? `Jugar con portadas de ${singlePlayer.name}`
                : 'Conecta un usuario de AniList arriba primero'
            }
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
              !singlePlayer
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : source === 'user'
                  ? 'bg-indigo-600 text-white cursor-pointer'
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
              disabled={isLoading}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                source === 'multi'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              👥 J1 + J2 ({combineMode === 'common' ? 'En común' : 'Cualquiera'})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-3 border-t border-slate-800/80">
          {source === 'global' && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
                Catálogo:
              </span>
              {DIFFICULTY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectDifficulty(opt.id)}
                  disabled={isLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    difficulty === opt.id
                      ? opt.activeClass
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider mr-1">
              Tamaño:
            </span>
            {GRID_OPTIONS.map((opt) => (
              <button
                key={opt.size}
                type="button"
                onClick={() => handleSelectGridSize(opt.size)}
                disabled={isLoading}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  gridSize === opt.size
                    ? opt.activeClass
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}{' '}
                <span className="opacity-80">({opt.subtitle})</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-300">
          Preparando portadas para AniPuzzle...
        </div>
      ) : dataset.error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center text-red-300">
          <p className="mb-4">{dataset.error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : (
        puzzle && (
          <div className="space-y-5">
            {/* Barra de estadísticas */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {versus?.enabled && (
                <div className="px-4 py-2 rounded-xl bg-indigo-500/15 border border-indigo-400/40 text-sm text-indigo-200 font-bold">
                  Turno de @{activePlayer?.name}
                </div>
              )}

              <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                Movimientos:{' '}
                <strong
                  className={
                    puzzle.moves <= puzzle.optimalMoves
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  {puzzle.moves}
                </strong>
              </div>

              <div className="px-4 py-2 rounded-xl bg-slate-900 border border-indigo-500/30 text-sm">
                Objetivo par:{' '}
                <strong className="text-indigo-300">
                  {puzzle.optimalMoves}
                </strong>
              </div>

              {!puzzle.isSolved && (
                <div className="px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-sm">
                  Premio actual:{' '}
                  <strong className="text-emerald-300">
                    +{currentPotentialPoints} pts
                  </strong>
                </div>
              )}

              {!versus?.enabled && (
                <>
                  <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                    🧩 Resueltos:{' '}
                    <strong className="text-sky-300">{solvedCount}</strong>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/30 text-sm">
                    Acumulado:{' '}
                    <strong className="text-amber-300">{totalScore} pts</strong>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm">
                    🏆 Récord:{' '}
                    <strong className="text-amber-400">
                      {currentBestScore} pts
                    </strong>
                  </div>
                </>
              )}
            </div>

            {/* Ayudas */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowNumbers((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  showNumbers
                    ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                🔢 {showNumbers ? 'Ocultar números' : 'Mostrar números'}
              </button>

              <button
                type="button"
                onClick={handlePeek}
                disabled={
                  puzzle.isSolved || puzzle.peeksLeft <= 0 || isPeeking
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  puzzle.isSolved || puzzle.peeksLeft <= 0 || isPeeking
                    ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-slate-900 border-amber-500/40 text-amber-300 hover:bg-slate-800 cursor-pointer'
                }`}
              >
                👁️ Vistazo (2s) · {puzzle.peeksLeft} rest.
              </button>
            </div>

            {/* Tablero 2:3 */}
            <div className="max-w-xs sm:max-w-sm mx-auto bg-slate-900 border-2 border-slate-800 rounded-2xl p-2.5 shadow-2xl">
              <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-slate-950">
                {puzzle.isSolved || isPeeking ? (
                  <div className="relative w-full h-full">
                    <img
                      src={puzzle.anime.image}
                      alt={puzzle.anime.title}
                      draggable={false}
                      className="w-full h-full object-cover select-none"
                    />
                    {isPeeking && !puzzle.isSolved && (
                      <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-slate-950/85 border border-amber-400/50 text-xs font-extrabold text-amber-300">
                        👁️ Vistazo...
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={`grid ${gridColsClass} gap-1 w-full h-full p-0.5 bg-slate-950`}
                  >
                    {puzzle.board.map((tileId, cellIdx) => {
                      const isEmpty = tileId === emptyTileValue
                      if (isEmpty) {
                        return (
                          <div
                            key={`empty-${cellIdx}`}
                            className="w-full h-full rounded-md bg-slate-900/50 border border-dashed border-slate-800"
                          />
                        )
                      }

                      const origRow = Math.floor(tileId / puzzle.size)
                      const origCol = tileId % puzzle.size
                      const posX = (origCol / (puzzle.size - 1)) * 100
                      const posY = (origRow / (puzzle.size - 1)) * 100
                      const isCorrectSpot = tileId === cellIdx

                      return (
                        <button
                          key={`tile-${tileId}`}
                          type="button"
                          onClick={() => handleTileClick(cellIdx)}
                          aria-label={`Ficha ${tileId + 1}`}
                          className={`relative w-full h-full rounded-md overflow-hidden border transition-transform active:scale-95 cursor-pointer ${
                            isCorrectSpot
                              ? 'border-emerald-400/40'
                              : 'border-slate-700/70 hover:border-indigo-400'
                          }`}
                          style={{
                            backgroundImage: `url("${puzzle.anime.image}")`,
                            backgroundSize: `${puzzle.size * 100}% ${puzzle.size * 100}%`,
                            backgroundPosition: `${posX}% ${posY}%`,
                            backgroundRepeat: 'no-repeat',
                          }}
                        >
                          {showNumbers && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-[10px] font-extrabold text-white leading-none">
                              {tileId + 1}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {!puzzle.isSolved ? (
              <p className="text-center text-xs text-slate-400">
                Pulsa una ficha (o toda su fila/columna) o usa las flechas{' '}
                <strong className="text-slate-200">↑ ↓ ← →</strong> para
                deslizar hacia el hueco.
              </p>
            ) : (
              <div className="max-w-lg mx-auto bg-emerald-500/10 border border-emerald-500/40 rounded-2xl p-5 text-center space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    🧩 ¡Puzzle completado! +{puzzle.roundPoints} pts
                  </p>
                  <h3 className="text-xl font-extrabold text-white">
                    {puzzle.anime.title}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Resuelto en <strong>{puzzle.moves}</strong> movimientos
                    (objetivo par: <strong>{puzzle.optimalMoves}</strong>
                    {puzzle.moves > puzzle.optimalMoves
                      ? ` · +${puzzle.moves - puzzle.optimalMoves} extra`
                      : ' · ¡Par perfecto!'}
                    )
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleNextPuzzle}
                  className="px-6 py-2.5 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer"
                >
                  {versus?.enabled
                    ? `Siguiente Puzzle (Turno de @${nextPlayer?.name}) →`
                    : 'Siguiente Puzzle →'}
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  )
}

export default AniPuzzle