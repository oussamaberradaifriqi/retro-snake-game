import { useState, useEffect, useCallback, useRef } from 'react';

// Types
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type Position = { x: number; y: number };
type Difficulty = 'easy' | 'normal' | 'hard';
type GameState = 'idle' | 'playing' | 'paused' | 'gameover';

// Constants
const GRID_SIZE = 20;
const SPEEDS: Record<Difficulty, number> = {
  easy: 150,
  normal: 100,
  hard: 60,
};

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
};

// Helper functions
const getRandomPosition = (snake: Position[]): Position => {
  let pos: Position;
  do {
    pos = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (snake.some(seg => seg.x === pos.x && seg.y === pos.y));
  return pos;
};

const getInitialSnake = (): Position[] => [
  { x: 10, y: 10 },
  { x: 9, y: 10 },
  { x: 8, y: 10 },
];

export default function App() {
  const [gameState, setGameState] = useState<GameState>('idle');
  const [snake, setSnake] = useState<Position[]>(getInitialSnake());
  const [food, setFood] = useState<Position>({ x: 15, y: 10 });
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
  const [foodPulse, setFoodPulse] = useState(false);
  const [eatAnimation, setEatAnimation] = useState(false);

  const directionRef = useRef<Direction>('RIGHT');
  const gameLoopRef = useRef<number | null>(null);
  const lastDirectionRef = useRef<Direction>('RIGHT');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Save high scores to localStorage
  useEffect(() => {
    localStorage.setItem('snake-highscores', JSON.stringify(highScores));
  }, [highScores]);

  // Food pulse animation
  useEffect(() => {
    const interval = setInterval(() => {
      setFoodPulse(prev => !prev);
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Draw game on canvas
  const drawGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Guard: skip drawing if canvas has no valid dimensions
    if (canvas.width <= 0 || canvas.height <= 0) return;

    const cellSize = canvas.width / GRID_SIZE;
    if (cellSize <= 0) return;

    // Clear canvas
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid lines (subtle)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cellSize, 0);
      ctx.lineTo(i * cellSize, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cellSize);
      ctx.lineTo(canvas.width, i * cellSize);
      ctx.stroke();
    }

    // Draw food with glow effect
    const foodX = food.x * cellSize + cellSize / 2;
    const foodY = food.y * cellSize + cellSize / 2;
    // Clamp foodRadius to always be positive (minimum 1px)
    const foodRadius = Math.max(1, (cellSize / 2 - 2) * (foodPulse ? 1.1 : 0.9));

    // Food glow
    const gradient = ctx.createRadialGradient(foodX, foodY, 0, foodX, foodY, cellSize);
    gradient.addColorStop(0, 'rgba(255, 82, 82, 0.4)');
    gradient.addColorStop(1, 'rgba(255, 82, 82, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(food.x * cellSize - cellSize / 2, food.y * cellSize - cellSize / 2, cellSize * 2, cellSize * 2);

    // Food body
    ctx.beginPath();
    ctx.arc(foodX, foodY, foodRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5252';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(foodX - foodRadius * 0.3, foodY - foodRadius * 0.3, Math.max(0.5, foodRadius * 0.3), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fill();

    // Draw snake
    snake.forEach((segment, index) => {
      const x = segment.x * cellSize;
      const y = segment.y * cellSize;
      const padding = 1;
      // Ensure segment dimensions are positive
      const segSize = Math.max(1, cellSize - padding * 2);

      if (index === 0) {
        // Head - brighter
        const headGradient = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        headGradient.addColorStop(0, '#4ade80');
        headGradient.addColorStop(1, '#22c55e');
        ctx.fillStyle = headGradient;
        ctx.beginPath();
        ctx.roundRect(x + padding, y + padding, segSize, segSize, Math.min(5, segSize / 2));
        ctx.fill();

        // Eyes
        const eyeSize = Math.max(0.5, cellSize * 0.15);
        ctx.fillStyle = '#1a1a2e';
        let eye1X: number, eye1Y: number, eye2X: number, eye2Y: number;
        const dir = directionRef.current;
        if (dir === 'RIGHT') {
          eye1X = x + cellSize * 0.7; eye1Y = y + cellSize * 0.3;
          eye2X = x + cellSize * 0.7; eye2Y = y + cellSize * 0.7;
        } else if (dir === 'LEFT') {
          eye1X = x + cellSize * 0.3; eye1Y = y + cellSize * 0.3;
          eye2X = x + cellSize * 0.3; eye2Y = y + cellSize * 0.7;
        } else if (dir === 'UP') {
          eye1X = x + cellSize * 0.3; eye1Y = y + cellSize * 0.3;
          eye2X = x + cellSize * 0.7; eye2Y = y + cellSize * 0.3;
        } else {
          eye1X = x + cellSize * 0.3; eye1Y = y + cellSize * 0.7;
          eye2X = x + cellSize * 0.7; eye2Y = y + cellSize * 0.7;
        }
        ctx.beginPath();
        ctx.arc(eye1X, eye1Y, eyeSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eye2X, eye2Y, eyeSize, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Body segments with gradient fade
        const alpha = 1 - (index / snake.length) * 0.4;
        const green = Math.floor(180 + (index / snake.length) * 40);
        ctx.fillStyle = `rgba(34, ${green}, 80, ${alpha})`;
        ctx.beginPath();
        ctx.roundRect(x + padding, y + padding, segSize, segSize, Math.min(4, segSize / 2));
        ctx.fill();
      }
    });

    // Eat animation effect
    if (eatAnimation) {
      const lastFood = food;
      ctx.beginPath();
      ctx.arc(
        lastFood.x * cellSize + cellSize / 2,
        lastFood.y * cellSize + cellSize / 2,
        cellSize * 1.5,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = 'rgba(74, 222, 128, 0.2)';
      ctx.fill();
    }
  }, [snake, food, foodPulse, directionRef, eatAnimation]);

  // Game loop
  const gameLoop = useCallback(() => {
    if (gameState !== 'playing') return;

    setSnake(prevSnake => {
      const head = { ...prevSnake[0] };
      const dir = directionRef.current;

      switch (dir) {
        case 'UP': head.y -= 1; break;
        case 'DOWN': head.y += 1; break;
        case 'LEFT': head.x -= 1; break;
        case 'RIGHT': head.x += 1; break;
      }

      // Wall collision
      if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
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
      if (head.x === food.x && head.y === food.y) {
        setScore(prev => prev + (difficulty === 'easy' ? 5 : difficulty === 'normal' ? 10 : 20));
        setFood(getRandomPosition(newSnake));
        setEatAnimation(true);
        setTimeout(() => setEatAnimation(false), 200);
      } else {
        newSnake.pop();
      }

      lastDirectionRef.current = dir;
      return newSnake;
    });
  }, [gameState, food, difficulty]);

  // Game interval
  useEffect(() => {
    if (gameState === 'playing') {
      gameLoopRef.current = window.setInterval(gameLoop, SPEEDS[difficulty]);
    }
    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
    };
  }, [gameState, gameLoop, difficulty]);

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
    setFood(getRandomPosition(initialSnake));
    setScore(0);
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
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-gray-900 text-white flex flex-col items-center justify-center p-4 select-none overflow-hidden">
      {/* Header */}
      <div className="w-full max-w-lg mb-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-green-400 to-emerald-500 bg-clip-text text-transparent">
            🐍 Snake
          </h1>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-all duration-200"
            aria-label="Settings"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>

        {/* Score bar */}
        <div className="flex items-center justify-between mt-3 bg-white/5 rounded-xl px-4 py-2 backdrop-blur-sm border border-white/10">
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-wider">Score</div>
            <div className="text-xl font-bold text-green-400 transition-all duration-200">{score}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-wider">Best</div>
            <div className="text-xl font-bold text-yellow-400">{highScores[difficulty]}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-wider">Length</div>
            <div className="text-xl font-bold text-blue-400">{snake.length}</div>
          </div>
        </div>
      </div>

      {/* Settings panel */}
      {showSettings && (
        <div className="w-full max-w-lg mb-4 bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 animate-fadeIn">
          <h3 className="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wider">Difficulty</h3>
          <div className="flex gap-2">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map(d => (
              <button
                key={d}
                onClick={() => setDifficulty(d)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                  difficulty === d
                    ? d === 'easy' ? 'bg-green-500/30 text-green-300 border border-green-500/50'
                      : d === 'normal' ? 'bg-yellow-500/30 text-yellow-300 border border-yellow-500/50'
                      : 'bg-red-500/30 text-red-300 border border-red-500/50'
                    : 'bg-white/5 text-gray-400 border border-white/10 hover:bg-white/10'
                }`}
              >
                {DIFFICULTY_LABELS[d]}
              </button>
            ))}
          </div>
          <div className="mt-3 text-xs text-gray-500">
            Speed: {SPEEDS[difficulty]}ms | Points: {difficulty === 'easy' ? 5 : difficulty === 'normal' ? 10 : 20} per food
          </div>
        </div>
      )}

      {/* Game area */}
      <div
        className="relative w-full max-w-lg aspect-square rounded-2xl overflow-hidden border-2 border-white/10 shadow-2xl shadow-green-500/10"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full"
        />

        {/* Overlay screens */}
        {gameState === 'idle' && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center animate-fadeIn">
            <div className="text-6xl mb-4">🐍</div>
            <h2 className="text-2xl font-bold mb-2">Snake Game</h2>
            <p className="text-gray-400 text-sm mb-6 text-center px-4">
              Use arrow keys, WASD, or swipe to control
            </p>
            <button
              onClick={startGame}
              className="px-8 py-3 bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl font-bold text-lg hover:scale-105 transition-transform duration-200 shadow-lg shadow-green-500/30"
            >
              Play Game
            </button>
            <p className="text-gray-500 text-xs mt-4">or press Enter</p>
          </div>
        )}

        {gameState === 'paused' && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center animate-fadeIn">
            <div className="text-5xl mb-4">⏸️</div>
            <h2 className="text-2xl font-bold mb-4">Paused</h2>
            <button
              onClick={togglePause}
              className="px-8 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl font-bold hover:scale-105 transition-transform duration-200"
            >
              Resume
            </button>
            <p className="text-gray-500 text-xs mt-3">Press Space to resume</p>
          </div>
        )}

        {gameState === 'gameover' && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center animate-fadeIn">
            <div className="text-5xl mb-4">💀</div>
            <h2 className="text-2xl font-bold mb-1">Game Over</h2>
            <p className="text-3xl font-bold text-green-400 mb-1">{score}</p>
            <p className="text-gray-400 text-sm mb-1">points</p>
            {score >= highScores[difficulty] && score > 0 && (
              <p className="text-yellow-400 text-sm font-semibold mb-3 animate-bounce">🏆 New High Score!</p>
            )}
            <div className="flex gap-3 mt-3">
              <button
                onClick={startGame}
                className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl font-bold hover:scale-105 transition-transform duration-200 shadow-lg shadow-green-500/30"
              >
                Play Again
              </button>
            </div>
            <p className="text-gray-500 text-xs mt-3">or press Enter</p>
          </div>
        )}
      </div>

      {/* Mobile controls */}
      <div className="w-full max-w-lg mt-4 md:hidden">
        {/* Action buttons */}
        <div className="flex justify-center gap-3 mb-3">
          {gameState === 'playing' && (
            <button
              onClick={togglePause}
              className="px-4 py-2 bg-white/10 rounded-lg text-sm font-medium hover:bg-white/20 transition-all"
            >
              ⏸ Pause
            </button>
          )}
          {gameState === 'playing' && (
            <button
              onClick={() => { setGameState('gameover'); setScore(prev => { setHighScores(hs => ({ ...hs, [difficulty]: Math.max(hs[difficulty], prev) })); return prev; }); }}
              className="px-4 py-2 bg-white/10 rounded-lg text-sm font-medium hover:bg-white/20 transition-all"
            >
              🔄 Restart
            </button>
          )}
        </div>

        {/* D-Pad */}
        <div className="flex justify-center">
          <div className="grid grid-cols-3 gap-1 w-40">
            <div />
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('UP'); }}
              className="aspect-square bg-white/10 rounded-lg flex items-center justify-center active:bg-white/30 transition-all text-xl"
            >
              ↑
            </button>
            <div />
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('LEFT'); }}
              className="aspect-square bg-white/10 rounded-lg flex items-center justify-center active:bg-white/30 transition-all text-xl"
            >
              ←
            </button>
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('DOWN'); }}
              className="aspect-square bg-white/10 rounded-lg flex items-center justify-center active:bg-white/30 transition-all text-xl"
            >
              ↓
            </button>
            <button
              onTouchStart={(e) => { e.preventDefault(); handleDirectionButton('RIGHT'); }}
              className="aspect-square bg-white/10 rounded-lg flex items-center justify-center active:bg-white/30 transition-all text-xl"
            >
              →
            </button>
          </div>
        </div>
      </div>

      {/* Desktop controls hint */}
      <div className="hidden md:flex items-center gap-4 mt-4 text-xs text-gray-500">
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[10px]">↑↓←→</kbd> Move
        </span>
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[10px]">Space</kbd> Pause
        </span>
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[10px]">Enter</kbd> Start
        </span>
      </div>
    </div>
  );
}
