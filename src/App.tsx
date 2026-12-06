import { useState, useEffect, useCallback, useRef } from 'react';

// Types
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type Position = { x: number; y: number };
type Difficulty = 'easy' | 'normal' | 'hard';
type GameState = 'idle' | 'playing' | 'paused' | 'gameover';

type FoodType = 'normal' | 'bonus' | 'speed' | 'mega';

interface FoodItem {
  pos: Position;
  type: FoodType;
  timer: number; // ticks remaining before disappearing
}

// Constants
const GRID_SIZE = 20;
const SPEEDS: Record<Difficulty, number> = {
  easy: 180,
  normal: 120,
  hard: 75,
};

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'I',
  normal: 'II',
  hard: 'III',
};

// Food type definitions
const FOOD_CONFIG: Record<FoodType, { color: string; points: number; lifetime: number; chance: number }> = {
  normal: { color: '#00ff41', points: 10, lifetime: 999, chance: 0.7 },
  bonus:  { color: '#ffdd00', points: 30, lifetime: 40, chance: 0.15 },
  speed:  { color: '#00e5ff', points: 20, lifetime: 30, chance: 0.1 },
  mega:   { color: '#ff00ff', points: 50, lifetime: 20, chance: 0.05 },
};

// Telejeux retro colors
const COLORS = {
  bg: '#0a0a1a',
  grid: '#0d1530',
  snakeHead: '#00ff41',
  snakeBody: '#00cc33',
  snakeTail: '#009922',
  border: '#00ff41',
  text: '#00ff41',
  textDim: '#007722',
  accent: '#ffdd00',
  panel: '#0d1530',
  panelBorder: '#00ff41',
  scanline: 'rgba(0, 0, 0, 0.15)',
};

// Helper functions
const getRandomPosition = (occupied: Position[]): Position => {
  let pos: Position;
  do {
    pos = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (occupied.some(seg => seg.x === pos.x && seg.y === pos.y));
  return pos;
};

const getRandomFoodType = (): FoodType => {
  const r = Math.random();
  if (r < FOOD_CONFIG.mega.chance) return 'mega';
  if (r < FOOD_CONFIG.mega.chance + FOOD_CONFIG.speed.chance) return 'speed';
  if (r < FOOD_CONFIG.mega.chance + FOOD_CONFIG.speed.chance + FOOD_CONFIG.bonus.chance) return 'bonus';
  return 'normal';
};

const getInitialSnake = (): Position[] => [
  { x: 10, y: 10 },
  { x: 9, y: 10 },
  { x: 8, y: 10 },
];

export default function App() {
  const [gameState, setGameState] = useState<GameState>('idle');
  const [snake, setSnake] = useState<Position[]>(getInitialSnake());
  const [foods, setFoods] = useState<FoodItem[]>([{ pos: { x: 15, y: 10 }, type: 'normal', timer: 999 }]);
  const [direction, setDirection] = useState<Direction>('RIGHT');
  const [score, setScore] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [highScores, setHighScores] = useState<Record<Difficulty, number>>(() => {
    try {
      const saved = localStorage.getItem('snake-highscores');
      return saved ? JSON.parse(saved) : { easy: 0, normal: 0, hard: 0 };
    } catch {
      return { easy: 0, normal: 0, hard: 0 };
    }
  });
  const [showSettings, setShowSettings] = useState(false);
  const [speedBoost, setSpeedBoost] = useState(0);
  const [tick, setTick] = useState(0);

  const directionRef = useRef<Direction>('RIGHT');
  const gameLoopRef = useRef<number | null>(null);
  const lastDirectionRef = useRef<Direction>('RIGHT');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const foodsRef = useRef<FoodItem[]>(foods);
  const speedBoostRef = useRef(0);

  // Keep refs in sync
  useEffect(() => { foodsRef.current = foods; }, [foods]);
  useEffect(() => { speedBoostRef.current = speedBoost; }, [speedBoost]);

  // Save high scores to localStorage
  useEffect(() => {
    localStorage.setItem('snake-highscores', JSON.stringify(highScores));
  }, [highScores]);

  // Draw game on canvas - Retro Telejeux style
  const drawGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width <= 0 || canvas.height <= 0) return;

    const cellSize = canvas.width / GRID_SIZE;
    if (cellSize <= 0) return;

    // Disable anti-aliasing for pixel-perfect retro look
    ctx.imageSmoothingEnabled = false;

    // Clear with dark background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid (subtle dots at intersections for retro feel)
    ctx.fillStyle = COLORS.grid;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let y = 0; y < GRID_SIZE; y++) {
        // Checkerboard subtle pattern
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
      }
    }

    // Draw foods (blocky pixel style)
    foods.forEach(food => {
      const fx = food.pos.x * cellSize;
      const fy = food.pos.y * cellSize;
      const config = FOOD_CONFIG[food.type];
      const blink = food.timer < 10 && tick % 2 === 0;

      if (!blink) {
        // Pixel art style food - draw as blocky shapes
        const s = cellSize;
        const p = Math.max(1, s * 0.1); // pixel size

        if (food.type === 'normal') {
          // Green square with inner pattern
          ctx.fillStyle = config.color;
          ctx.fillRect(fx + p, fy + p, s - p * 2, s - p * 2);
          ctx.fillStyle = '#009922';
          ctx.fillRect(fx + p * 2, fy + p * 2, s - p * 4, s - p * 4);
          ctx.fillStyle = config.color;
          ctx.fillRect(fx + p * 3, fy + p * 3, s - p * 6, s - p * 6);
        } else if (food.type === 'bonus') {
          // Gold diamond shape
          ctx.fillStyle = config.color;
          const cx = fx + s / 2;
          const cy = fy + s / 2;
          const r = s * 0.4;
          ctx.beginPath();
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx + r, cy);
          ctx.lineTo(cx, cy + r);
          ctx.lineTo(cx - r, cy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffaa00';
          ctx.fillRect(cx - p, cy - p, p * 2, p * 2);
        } else if (food.type === 'speed') {
          // Cyan lightning bolt shape
          ctx.fillStyle = config.color;
          ctx.fillRect(fx + s * 0.3, fy + p, s * 0.4, s * 0.35);
          ctx.fillRect(fx + p, fy + s * 0.35, s * 0.6, s * 0.3);
          ctx.fillRect(fx + s * 0.3, fy + s * 0.55, s * 0.4, s * 0.35);
        } else if (food.type === 'mega') {
          // Magenta star/cross shape
          ctx.fillStyle = config.color;
          const cx = fx + s / 2;
          const cy = fy + s / 2;
          // Cross
          ctx.fillRect(cx - s * 0.15, fy + p, s * 0.3, s - p * 2);
          ctx.fillRect(fx + p, cy - s * 0.15, s - p * 2, s * 0.3);
          // Center glow
          ctx.fillStyle = '#ff88ff';
          ctx.fillRect(cx - p * 2, cy - p * 2, p * 4, p * 4);
        }
      }
    });

    // Draw snake (blocky pixel segments)
    snake.forEach((segment, index) => {
      const x = segment.x * cellSize;
      const y = segment.y * cellSize;
      const s = cellSize;
      const gap = Math.max(1, s * 0.08);

      if (index === 0) {
        // Head - bright green with eyes
        ctx.fillStyle = COLORS.snakeHead;
        ctx.fillRect(x + gap, y + gap, s - gap * 2, s - gap * 2);

        // Darker inner
        ctx.fillStyle = '#00dd38';
        ctx.fillRect(x + gap * 2, y + gap * 2, s - gap * 4, s - gap * 4);
        ctx.fillStyle = COLORS.snakeHead;
        ctx.fillRect(x + gap * 2.5, y + gap * 2.5, s - gap * 5, s - gap * 5);

        // Eyes (pixel style)
        const eyeSize = Math.max(2, s * 0.18);
        ctx.fillStyle = COLORS.bg;
        const dir = directionRef.current;
        let e1x: number, e1y: number, e2x: number, e2y: number;
        if (dir === 'RIGHT') {
          e1x = x + s * 0.65; e1y = y + s * 0.25;
          e2x = x + s * 0.65; e2y = y + s * 0.6;
        } else if (dir === 'LEFT') {
          e1x = x + s * 0.2; e1y = y + s * 0.25;
          e2x = x + s * 0.2; e2y = y + s * 0.6;
        } else if (dir === 'UP') {
          e1x = x + s * 0.25; e1y = y + s * 0.2;
          e2x = x + s * 0.6; e2y = y + s * 0.2;
        } else {
          e1x = x + s * 0.25; e1y = y + s * 0.65;
          e2x = x + s * 0.6; e2y = y + s * 0.65;
        }
        ctx.fillRect(e1x, e1y, eyeSize, eyeSize);
        ctx.fillRect(e2x, e2y, eyeSize, eyeSize);
      } else {
        // Body - alternating shades for retro feel
        const shade = index % 2 === 0 ? COLORS.snakeBody : COLORS.snakeTail;
        ctx.fillStyle = shade;
        ctx.fillRect(x + gap, y + gap, s - gap * 2, s - gap * 2);

        // Inner highlight
        ctx.fillStyle = index % 2 === 0 ? '#00aa28' : '#007718';
        ctx.fillRect(x + gap * 2, y + gap * 2, s - gap * 4, s - gap * 4);
      }
    });

    // Speed boost indicator on snake
    if (speedBoostRef.current > 0) {
      const head = snake[0];
      const hx = head.x * cellSize;
      const hy = head.y * cellSize;
      ctx.fillStyle = tick % 4 < 2 ? '#00e5ff' : 'transparent';
      ctx.fillRect(hx, hy, cellSize, cellSize);
    }

    // Scanline effect overlay
    ctx.fillStyle = COLORS.scanline;
    for (let y = 0; y < canvas.height; y += 3) {
      ctx.fillRect(0, y, canvas.width, 1);
    }
  }, [snake, foods, tick, speedBoostRef, directionRef]);

  // Game loop
  const gameLoop = useCallback(() => {
    if (gameState !== 'playing') return;

    setTick(t => t + 1);

    setSnake(prevSnake => {
      const head = { ...prevSnake[0] };
      const dir = directionRef.current;

      switch (dir) {
        case 'UP': head.y -= 1; break;
        case 'DOWN': head.y += 1; break;
        case 'LEFT': head.x -= 1; break;
        case 'RIGHT': head.x += 1; break;
      }

      // Wall wrapping (penetrable walls)
      if (head.x < 0) head.x = GRID_SIZE - 1;
      if (head.x >= GRID_SIZE) head.x = 0;
      if (head.y < 0) head.y = GRID_SIZE - 1;
      if (head.y >= GRID_SIZE) head.y = 0;

      // Self collision
      if (prevSnake.some(seg => seg.x === head.x && seg.y === head.y)) {
        setGameState('gameover');
        setScore(prev => {
          const finalScore = prev;
          setHighScores(hs => ({
            ...hs,
            [difficulty]: Math.max(hs[difficulty], finalScore),
          }));
          return prev;
        });
        return prevSnake;
      }

      const newSnake = [head, ...prevSnake];

      // Food collision
      const currentFoods = foodsRef.current;
      const eatenIndex = currentFoods.findIndex(f => f.pos.x === head.x && f.pos.y === head.y);

      if (eatenIndex !== -1) {
        const eatenFood = currentFoods[eatenIndex];
        const basePoints = FOOD_CONFIG[eatenFood.type].points;
        const multiplier = difficulty === 'easy' ? 1 : difficulty === 'normal' ? 2 : 3;
        setScore(prev => prev + basePoints * multiplier);

        // Food effects
        if (eatenFood.type === 'speed') {
          setSpeedBoost(30); // 30 ticks of speed boost
        }

        // Remove eaten food and spawn new
        const remaining = currentFoods.filter((_, i) => i !== eatenIndex);
        const occupied = [...newSnake, ...remaining.map(f => f.pos)];
        const newType = getRandomFoodType();
        const newFood: FoodItem = {
          pos: getRandomPosition(occupied),
          type: newType,
          timer: FOOD_CONFIG[newType].lifetime,
        };
        setFoods([...remaining, newFood]);
      } else {
        newSnake.pop();

        // Decay food timers and respawn expired food
        setFoods(prev => {
          const updated = prev.map(f => ({ ...f, timer: f.timer - 1 })).filter(f => f.timer > 0);
          // Ensure at least one normal food exists
          if (!updated.some(f => f.type === 'normal')) {
            const occupied = [...newSnake, ...updated.map(f => f.pos)];
            updated.push({
              pos: getRandomPosition(occupied),
              type: 'normal',
              timer: 999,
            });
          }
          // Chance to spawn extra food
          if (Math.random() < 0.03 && updated.length < 4) {
            const occupied = [...newSnake, ...updated.map(f => f.pos)];
            const type = getRandomFoodType();
            updated.push({
              pos: getRandomPosition(occupied),
              type,
              timer: FOOD_CONFIG[type].lifetime,
            });
          }
          return updated;
        });
      }

      // Decay speed boost
      if (speedBoostRef.current > 0) {
        setSpeedBoost(prev => Math.max(0, prev - 1));
      }

      lastDirectionRef.current = dir;
      return newSnake;
    });
  }, [gameState, difficulty]);

  // Game interval (with speed boost)
  useEffect(() => {
    if (gameState === 'playing') {
      const baseSpeed = SPEEDS[difficulty];
      const speed = speedBoost > 0 ? baseSpeed * 0.6 : baseSpeed;
      gameLoopRef.current = window.setInterval(gameLoop, speed);
    }
    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
    };
  }, [gameState, gameLoop, difficulty, speedBoost]);

  // Draw on every state change
  useEffect(() => {
    drawGame();
  }, [drawGame]);

  // Resize canvas
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const container = canvas.parentElement;
      if (!container) return;
      const size = Math.max(GRID_SIZE * 2, Math.min(container.clientWidth, container.clientHeight, 500));
      canvas.width = size;
      canvas.height = size;
      drawGame();
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [drawGame]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;

      if (key === ' ' || key === 'Escape') {
        e.preventDefault();
        if (gameState === 'playing') {
          setGameState('paused');
        } else if (gameState === 'paused') {
          setGameState('playing');
        }
        return;
      }

      if (key === 'Enter' && (gameState === 'idle' || gameState === 'gameover')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (gameState !== 'playing') return;

      const lastDir = lastDirectionRef.current;
      let newDir: Direction | null = null;

      switch (key) {
        case 'ArrowUp': case 'w': case 'W':
          if (lastDir !== 'DOWN') newDir = 'UP';
          break;
        case 'ArrowDown': case 's': case 'S':
          if (lastDir !== 'UP') newDir = 'DOWN';
          break;
        case 'ArrowLeft': case 'a': case 'A':
          if (lastDir !== 'RIGHT') newDir = 'LEFT';
          break;
        case 'ArrowRight': case 'd': case 'D':
          if (lastDir !== 'LEFT') newDir = 'RIGHT';
          break;
      }

      if (newDir) {
        e.preventDefault();
        directionRef.current = newDir;
        setDirection(newDir);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState]);

  // Touch controls
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const minSwipe = 30;

    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    const lastDir = lastDirectionRef.current;
    let newDir: Direction | null = null;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0 && lastDir !== 'LEFT') newDir = 'RIGHT';
      else if (dx < 0 && lastDir !== 'RIGHT') newDir = 'LEFT';
    } else {
      if (dy > 0 && lastDir !== 'UP') newDir = 'DOWN';
      else if (dy < 0 && lastDir !== 'DOWN') newDir = 'UP';
    }

    if (newDir && gameState === 'playing') {
      directionRef.current = newDir;
      setDirection(newDir);
    }

    touchStartRef.current = null;
  };

  // D-pad controls for mobile
  const handleDirectionButton = (dir: Direction) => {
    if (gameState !== 'playing') return;
    const lastDir = lastDirectionRef.current;
    if (
      (dir === 'UP' && lastDir !== 'DOWN') ||
      (dir === 'DOWN' && lastDir !== 'UP') ||
      (dir === 'LEFT' && lastDir !== 'RIGHT') ||
      (dir === 'RIGHT' && lastDir !== 'LEFT')
    ) {
      directionRef.current = dir;
      setDirection(dir);
    }
  };

  // Start/Restart game
  const startGame = () => {
    const initialSnake = getInitialSnake();
    setSnake(initialSnake);
    setFoods([{
      pos: getRandomPosition(initialSnake),
      type: 'normal',
      timer: 999,
    }]);
    setScore(0);
    setSpeedBoost(0);
    setTick(0);
    setDirection('RIGHT');
    directionRef.current = 'RIGHT';
    lastDirectionRef.current = 'RIGHT';
    setGameState('playing');
    setShowSettings(false);
  };

  const togglePause = () => {
    if (gameState === 'playing') setGameState('paused');
    else if (gameState === 'paused') setGameState('playing');
  };

  return (
    <div className="min-h-screen bg-[#050510] text-[#00ff41] flex flex-col items-center justify-center p-3 select-none overflow-hidden font-mono"
      style={{ fontFamily: "'Courier New', 'Lucida Console', monospace" }}
    >
      {/* CRT screen container */}
      <div className="w-full max-w-lg relative">
        {/* Header - Retro TV style */}
        <div className="border-2 border-[#00ff41] bg-[#0a0a1a] p-3 mb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-[#00ff41] animate-pulse" />
              <h1 className="text-lg md:text-xl font-bold tracking-[0.3em] uppercase text-[#00ff41]">
                TELE-SNAKE
              </h1>
              <div className="w-3 h-3 bg-[#00ff41] animate-pulse" />
            </div>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="px-2 py-1 border border-[#00ff41] text-[#00ff41] text-xs hover:bg-[#00ff41] hover:text-[#0a0a1a] transition-colors"
            >
              [SET]
            </button>
          </div>

          {/* Score display - retro LED style */}
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#003300]">
            <div className="text-center">
              <div className="text-[9px] text-[#007722] tracking-widest uppercase">Score</div>
              <div className="text-lg font-bold text-[#00ff41] tabular-nums">{String(score).padStart(4, '0')}</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-[#007722] tracking-widest uppercase">Best</div>
              <div className="text-lg font-bold text-[#ffdd00] tabular-nums">{String(highScores[difficulty]).padStart(4, '0')}</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-[#007722] tracking-widest uppercase">Len</div>
              <div className="text-lg font-bold text-[#00e5ff] tabular-nums">{String(snake.length).padStart(2, '0')}</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-[#007722] tracking-widest uppercase">Lvl</div>
              <div className="text-lg font-bold text-[#ff00ff]">{DIFFICULTY_LABELS[difficulty]}</div>
            </div>
          </div>

          {/* Speed boost indicator */}
          {speedBoost > 0 && (
            <div className="mt-1 text-center text-[10px] text-[#00e5ff] animate-pulse tracking-widest">
              ►► SPEED BOOST ◄◄
            </div>
          )}
        </div>

        {/* Settings panel */}
        {showSettings && (
          <div className="border-2 border-[#00ff41] bg-[#0a0a1a] p-3 mb-2">
            <div className="text-[10px] text-[#007722] tracking-widest mb-2">─── DIFFICULTY ───</div>
            <div className="flex gap-2">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map(d => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`flex-1 py-2 px-2 text-xs font-bold border transition-colors ${
                    difficulty === d
                      ? 'border-[#00ff41] bg-[#00ff41] text-[#0a0a1a]'
                      : 'border-[#003300] text-[#007722] hover:border-[#00ff41] hover:text-[#00ff41]'
                  }`}
                >
                  {DIFFICULTY_LABELS[d]}
                </button>
              ))}
            </div>
            <div className="mt-2 text-[9px] text-[#003300] tracking-wider">
              FOOD TYPES: ■NORMAL ★BONUS ⚡SPEED ✦MEGA
            </div>
          </div>
        )}

        {/* Game area - CRT TV frame */}
        <div
          className="relative border-4 border-[#00ff41] bg-[#0a0a1a] overflow-hidden"
          style={{
            boxShadow: '0 0 20px rgba(0, 255, 65, 0.3), inset 0 0 60px rgba(0, 0, 0, 0.5)',
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <canvas
            ref={canvasRef}
            className="w-full aspect-square block"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Overlay screens */}
          {gameState === 'idle' && (
            <div className="absolute inset-0 bg-[#0a0a1a]/90 flex flex-col items-center justify-center">
              <div className="text-[#00ff41] text-center">
                <pre className="text-[8px] md:text-[10px] leading-tight mb-4 text-[#00cc33]">
{`
 ███████╗███╗   ██╗ █████╗ ██╗  ██╗███████╗
 ██╔════╝████╗  ██║██╔══██╗██║ ██╔╝██╔════╝
 ███████╗██╔██╗ ██║███████║█████╔╝ █████╗  
 ╚════██║██║╚██╗██║██╔══██║██╔═██╗ ██╔══╝  
 ███████║██║ ╚████║██║  ██║██║  ██╗███████╗
 ╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝
`}
                </pre>
                <div className="text-xs text-[#007722] mb-6 tracking-widest">
                  ─── WALLS ARE PENETRABLE ───
                </div>
                <div className="text-[10px] text-[#00cc33] mb-4 space-y-1">
                  <div><span className="text-[#00ff41]">■</span> NORMAL +10pts</div>
                  <div><span className="text-[#ffdd00]">★</span> BONUS +30pts</div>
                  <div><span className="text-[#00e5ff]">⚡</span> SPEED +20pts</div>
                  <div><span className="text-[#ff00ff]">✦</span> MEGA +50pts</div>
                </div>
                <button
                  onClick={startGame}
                  className="px-6 py-2 border-2 border-[#00ff41] text-[#00ff41] text-sm font-bold tracking-widest hover:bg-[#00ff41] hover:text-[#0a0a1a] transition-colors animate-pulse"
                >
                  [ START ]
                </button>
                <div className="text-[9px] text-[#003300] mt-3 tracking-wider">PRESS ENTER</div>
              </div>
            </div>
          )}

          {gameState === 'paused' && (
            <div className="absolute inset-0 bg-[#0a0a1a]/90 flex flex-col items-center justify-center">
              <div className="text-[#ffdd00] text-center">
                <div className="text-2xl font-bold tracking-[0.5em] mb-4 animate-pulse">
                  ║║ PAUSED ║║
                </div>
                <button
                  onClick={togglePause}
                  className="px-6 py-2 border-2 border-[#ffdd00] text-[#ffdd00] text-sm font-bold tracking-widest hover:bg-[#ffdd00] hover:text-[#0a0a1a] transition-colors"
                >
                  [ RESUME ]
                </button>
                <div className="text-[9px] text-[#003300] mt-3 tracking-wider">PRESS SPACE</div>
              </div>
            </div>
          )}

          {gameState === 'gameover' && (
            <div className="absolute inset-0 bg-[#0a0a1a]/90 flex flex-col items-center justify-center">
              <div className="text-center">
                <div className="text-[#ff4444] text-xl font-bold tracking-[0.3em] mb-2">
                  ╔═══════════╗
                </div>
                <div className="text-[#ff4444] text-lg font-bold tracking-[0.3em] mb-1">
                  GAME OVER
                </div>
                <div className="text-[#ff4444] text-xl font-bold tracking-[0.3em] mb-3">
                  ╚═══════════╝
                </div>
                <div className="text-[#00ff41] text-2xl font-bold mb-1 tabular-nums">
                  {String(score).padStart(4, '0')}
                </div>
                <div className="text-[9px] text-[#007722] tracking-widest mb-2">POINTS</div>
                {score >= highScores[difficulty] && score > 0 && (
                  <div className="text-[#ffdd00] text-xs font-bold mb-3 animate-pulse tracking-widest">
                    ★ NEW HIGH SCORE ★
                  </div>
                )}
                <button
                  onClick={startGame}
                  className="px-6 py-2 border-2 border-[#00ff41] text-[#00ff41] text-sm font-bold tracking-widest hover:bg-[#00ff41] hover:text-[#0a0a1a] transition-colors"
                >
                  [ RETRY ]
                </button>
                <div className="text-[9px] text-[#003300] mt-3 tracking-wider">PRESS ENTER</div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom info bar */}
        <div className="border-2 border-[#003300] bg-[#0a0a1a] p-2 mt-2">
          <div className="flex justify-between text-[9px] text-[#003300] tracking-wider">
            <span>CH-{difficulty === 'easy' ? '01' : difficulty === 'normal' ? '02' : '03'}</span>
            <span>{gameState === 'playing' ? '▶ PLAY' : gameState === 'paused' ? '║║ PAUSE' : '■ STOP'}</span>
            <span>MEM:{highScores[difficulty]}</span>
          </div>
        </div>
      </div>

      {/* Mobile controls */}
      <div className="w-full max-w-lg mt-3 md:hidden">
        {/* Action buttons */}
        <div className="flex justify-center gap-2 mb-2">
          {gameState === 'playing' && (
            <>
              <button
                onClick={togglePause}
                className="px-3 py-1.5 border border-[#00ff41] text-[#00ff41] text-[10px] font-bold tracking-wider hover:bg-[#00ff41] hover:text-[#0a0a1a] transition-colors"
              >
                [PAUSE]
              </button>
              <button
                onClick={() => { setGameState('gameover'); setScore(prev => { setHighScores(hs => ({ ...hs, [difficulty]: Math.max(hs[difficulty], prev) })); return prev; }); }}
                className="px-3 py-1.5 border border-[#ff4444] text-[#ff4444] text-[10px] font-bold tracking-wider hover:bg-[#ff4444] hover:text-[#0a0a1a] transition-colors"
              >
                [RESET]
              </button>
            </>
          )}
        </div>

        {/* D-Pad */}
        <div className="flex justify-center">
          <div className="grid grid-cols-3 gap-1 w-36">
            <div />
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('UP'); }}
              className="aspect-square border-2 border-[#00ff41] flex items-center justify-center active:bg-[#00ff41] active:text-[#0a0a1a] transition-colors text-lg text-[#00ff41]"
            >
              ▲
            </button>
            <div />
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('LEFT'); }}
              className="aspect-square border-2 border-[#00ff41] flex items-center justify-center active:bg-[#00ff41] active:text-[#0a0a1a] transition-colors text-lg text-[#00ff41]"
            >
              ◄
            </button>
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('DOWN'); }}
              className="aspect-square border-2 border-[#00ff41] flex items-center justify-center active:bg-[#00ff41] active:text-[#0a0a1a] transition-colors text-lg text-[#00ff41]"
            >
              ▼
            </button>
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('RIGHT'); }}
              className="aspect-square border-2 border-[#00ff41] flex items-center justify-center active:bg-[#00ff41] active:text-[#0a0a1a] transition-colors text-lg text-[#00ff41]"
            >
              ►
            </button>
          </div>
        </div>
      </div>

      {/* Desktop controls hint */}
      <div className="hidden md:flex items-center gap-4 mt-3 text-[9px] text-[#003300] tracking-wider">
        <span>[↑↓←→] MOVE</span>
        <span>[SPACE] PAUSE</span>
        <span>[ENTER] START</span>
      </div>
    </div>
  );
}
