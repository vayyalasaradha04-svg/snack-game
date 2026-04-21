import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, Gamepad2, Trophy, Music, Power } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- CONFIG ---
const CANVAS_SIZE = 600;
const GRID_SIZE = 20; // 30x30 grid
const INITIAL_SNAKE = [
  { x: 10, y: 15 },
  { x: 9, y: 15 },
  { x: 8, y: 15 },
];
const INITIAL_DIRECTION = { x: 1, y: 0 };
const GAME_SPEED_MS = 100;

const TRACKS = [
  { id: 1, title: 'NEURAL_OVERDRIVE.exe', artist: 'AI Core // 01', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
  { id: 2, title: 'CYBER_SYNTH.sys', artist: 'AI Core // 02', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3' },
  { id: 3, title: 'QUANTUM_LOOP.bin', artist: 'AI Core // 03', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3' }
];

export default function App() {
  // --- STATE & REFS ---
  // Game
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [snake, setSnake] = useState(INITIAL_SNAKE);
  const [food, setFood] = useState({ x: 20, y: 15 });
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [isGameRunning, setIsGameRunning] = useState(false);

  // Audio
  const audioRef = useRef<HTMLAudioElement>(null);
  const [currentTrack, setCurrentTrack] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.5);

  // Mutable game state separated to avoid closure staleness and double-execution React 18 bugs
  const gameState = useRef({
    snake: INITIAL_SNAKE,
    food: { x: 20, y: 15 },
    score: 0,
    direction: INITIAL_DIRECTION,
    lastDirection: INITIAL_DIRECTION,
    isGameRunning: false,
    gameOver: false
  });

  // Sync internal refs with state for the UI, or just read refs directly inside loops
  useEffect(() => {
    gameState.current.snake = snake;
    gameState.current.food = food;
    gameState.current.score = score;
    gameState.current.isGameRunning = isGameRunning;
    gameState.current.gameOver = gameOver;
  }, [snake, food, score, isGameRunning, gameOver]);

  // --- AUDIO LOGIC ---
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(e => {
          console.error("Autoplay blocked:", e);
          setIsPlaying(false);
        });
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, currentTrack]);

  const togglePlay = () => setIsPlaying(!isPlaying);
  const skipTrack = (dir: number) => {
    setCurrentTrack((prev) => (prev + dir + TRACKS.length) % TRACKS.length);
    setIsPlaying(true);
  };
  const handleTrackEnd = () => skipTrack(1);

  // --- GAME LOGIC ---
  const spawnFood = useCallback((currentSnake: {x: number, y: number}[]) => {
    let newFood;
    while (true) {
      newFood = {
        x: Math.floor(Math.random() * (CANVAS_SIZE / GRID_SIZE)),
        y: Math.floor(Math.random() * (CANVAS_SIZE / GRID_SIZE))
      };
      // Ensure food doesn't spawn on snake
      // eslint-disable-next-line no-loop-func
      if (!currentSnake.some(segment => segment.x === newFood.x && segment.y === newFood.y)) {
        break;
      }
    }
    return newFood;
  }, []);

  const resetGame = () => {
    const newFood = spawnFood(INITIAL_SNAKE);
    
    // Update Refs
    gameState.current.direction = INITIAL_DIRECTION;
    gameState.current.lastDirection = INITIAL_DIRECTION;
    gameState.current.snake = INITIAL_SNAKE;
    gameState.current.food = newFood;
    gameState.current.score = 0;
    gameState.current.isGameRunning = true;
    gameState.current.gameOver = false;
    
    // Update UI State
    setSnake(INITIAL_SNAKE);
    setScore(0);
    setGameOver(false);
    setFood(newFood);
    setIsGameRunning(true);
  };

  const handleGameOver = () => {
    gameState.current.isGameRunning = false;
    gameState.current.gameOver = true;
    setIsGameRunning(false);
    setGameOver(true);
    setHighScore(prev => Math.max(prev, gameState.current.score));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling selectively for snake keys
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'w', 'a', 's', 'd'].includes(e.key)) {
        e.preventDefault();
      }

      if (!gameState.current.isGameRunning && e.key === ' ' && gameState.current.gameOver) {
        resetGame();
        return;
      }
      
      if (!gameState.current.isGameRunning) return;

      const key = e.key.toLowerCase();
      const lastDir = gameState.current.lastDirection;
      const newDir = { ...gameState.current.direction };

      // Prevent instant self-collision (180 degree turns) using last recorded movement
      if ((key === 'arrowup' || key === 'w') && lastDir.y !== 1) {
        newDir.x = 0; newDir.y = -1;
      } else if ((key === 'arrowdown' || key === 's') && lastDir.y !== -1) {
        newDir.x = 0; newDir.y = 1;
      } else if ((key === 'arrowleft' || key === 'a') && lastDir.x !== 1) {
        newDir.x = -1; newDir.y = 0;
      } else if ((key === 'arrowright' || key === 'd') && lastDir.x !== -1) {
        newDir.x = 1; newDir.y = 0;
      }
      
      gameState.current.direction = newDir;
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!isGameRunning || gameOver) return;

    const gameTick = () => {
      const state = gameState.current;
      const head = state.snake[0];
      const dir = state.direction;
      
      // Lock in the direction for the next keypress check
      state.lastDirection = dir;

      const newHead = {
        x: head.x + dir.x,
        y: head.y + dir.y
      };

      // Collision detection (walls)
      if (
        newHead.x < 0 ||
        newHead.x >= CANVAS_SIZE / GRID_SIZE ||
        newHead.y < 0 ||
        newHead.y >= CANVAS_SIZE / GRID_SIZE
      ) {
        handleGameOver();
        return;
      }

      // Collision detection (self)
      if (state.snake.some(segment => segment.x === newHead.x && segment.y === newHead.y)) {
        handleGameOver();
        return;
      }

      const newSnake = [newHead, ...state.snake];
      let newFood = state.food;
      let newScore = state.score;

      // Eat food
      if (newHead.x === newFood.x && newHead.y === newFood.y) {
        newScore += 10;
        newFood = spawnFood(newSnake);
        
        // Update states explicitly since we ate
        state.score = newScore;
        state.food = newFood;
        setScore(newScore);
        setFood(newFood);
      } else {
        newSnake.pop(); // Remove tail if no food eaten
      }

      // Finalize snake position
      state.snake = newSnake;
      setSnake(newSnake);
    };

    const intervalId = setInterval(gameTick, GAME_SPEED_MS);
    return () => clearInterval(intervalId);
  }, [isGameRunning, gameOver, spawnFood]);

  // --- RENDERING GAME ---
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    // Clear board (make transparent so CSS grid shows through)
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Draw snake glow
    ctx.shadowBlur = 8;
    ctx.shadowColor = 'rgba(0, 243, 255, 0.6)';

    // Draw Food
    ctx.fillStyle = '#ec4899'; // pink-500 equivalent
    ctx.shadowColor = 'rgba(236, 72, 153, 0.8)';
    ctx.fillRect(food.x * GRID_SIZE + 1, food.y * GRID_SIZE + 1, GRID_SIZE - 2, GRID_SIZE - 2);

    // Draw Snake
    snake.forEach((segment, index) => {
      ctx.fillStyle = index === 0 ? '#ffffff' : '#22d3ee'; // cyan-400
      ctx.shadowColor = index === 0 ? '#ffffff' : 'rgba(34, 211, 238, 0.8)';
      ctx.fillRect(segment.x * GRID_SIZE + 1, segment.y * GRID_SIZE + 1, GRID_SIZE - 2, GRID_SIZE - 2);
    });

  }, [snake, food]);


  return (
    <div className="min-h-screen relative isolation-auto flex flex-col items-center select-none bg-[#050505] text-[#e5e5e5] font-['Inter',_'Helvetica_Neue',_Arial,_sans-serif] overflow-hidden">
      {/* Invisible Audio Element */}
      <audio
        ref={audioRef}
        src={TRACKS[currentTrack].url}
        onEnded={handleTrackEnd}
        preload="auto"
      />

      <div className="flex flex-col h-screen w-full p-6 space-y-4 max-w-7xl">
        <header className="flex items-center justify-between px-4 py-2 border-b border-white/10 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-cyan-500 rounded flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-black" />
            </div>
            <h1 className="text-xl font-bold tracking-tighter text-white uppercase">
              Synth<span className="text-cyan-400">Snake</span>
            </h1>
          </div>
          
          <div className="flex items-center space-x-8">
             <div className="text-center">
                <div className="text-[10px] uppercase tracking-widest text-white/40">Score</div>
                <div className="text-2xl font-mono text-cyan-400 font-bold">{score.toString().padStart(4, '0')}</div>
             </div>
             <div className="text-center">
                <div className="text-[10px] uppercase tracking-widest text-white/40">Best</div>
                <div className="text-2xl font-mono text-white/80 font-bold">{highScore.toString().padStart(4, '0')}</div>
             </div>
          </div>

          <div className="flex items-center space-x-4">
             <button className="glass px-4 py-1.5 rounded text-xs font-semibold hover:bg-white/10 transition-colors uppercase">
               Controls
             </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col lg:flex-row space-y-4 lg:space-y-0 lg:space-x-4 overflow-hidden">
          
          {/* Game Area */}
          <div className="flex-1 glass rounded-2xl relative flex items-center justify-center snake-grid overflow-hidden group p-4 min-h-[400px]">
             {/* Subtle background glow */}
            <div className="absolute inset-0 bg-cyan-500/5 z-0" />
            <canvas 
               ref={canvasRef} 
               width={CANVAS_SIZE} 
               height={CANVAS_SIZE} 
               className="block bg-transparent z-10 w-full max-w-[600px] aspect-square object-contain border border-white/5 rounded shadow-lg"
            />

            {/* Overlays */}
            <AnimatePresence>
              {(!isGameRunning || gameOver) && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="absolute inset-4 z-20 flex flex-col items-center justify-center bg-black/60 backdrop-blur-md rounded-xl border border-white/5 m-4"
                >
                  {gameOver ? (
                    <>
                      <motion.h2 
                        initial={{ y: -20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl font-black text-pink-500 mb-2 neon-text uppercase tracking-widest"
                      >
                        SYSTEM_FAILURE
                      </motion.h2>
                      <motion.p 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="text-white/50 mb-8 uppercase tracking-widest text-sm"
                      >
                        Final Score: {score}
                      </motion.p>
                      <motion.button 
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3 }}
                        onClick={resetGame}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="bg-cyan-500 text-black px-6 py-2 rounded text-sm font-bold hover:bg-cyan-400 transition-colors shadow-[0_0_15px_rgba(34,211,238,0.4)] hover:shadow-[0_0_25px_rgba(34,211,238,0.8)] flex items-center gap-2"
                      >
                        <Power className="w-4 h-4" /> REBOOT
                      </motion.button>
                    </>
                  ) : (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                      >
                        <Gamepad2 className="w-16 h-16 text-cyan-500 mb-6 neon-text" />
                      </motion.div>
                      <motion.button 
                        onClick={resetGame}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="bg-cyan-500 text-black px-6 py-2 rounded text-sm font-bold hover:bg-cyan-400 transition-colors shadow-[0_0_15px_rgba(34,211,238,0.4)] hover:shadow-[0_0_25px_rgba(34,211,238,0.8)] flex items-center gap-2"
                      >
                        INITIALIZE
                      </motion.button>
                      <p className="mt-8 text-[10px] text-white/40 uppercase tracking-widest">Use WASD or Arrows to maneuver</p>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sidebar */}
          <aside className="w-full lg:w-64 flex flex-col space-y-4 shrink-0 h-full">
            {/* Music Widget */}
            <div className="glass rounded-2xl p-4 flex-1 flex flex-col items-center justify-center text-center max-h-[50%]">
              <div className="relative w-40 h-40 rounded-lg bg-gradient-to-br from-cyan-900 to-purple-900 neon-border mb-4 flex items-center justify-center overflow-hidden">
                <Music className="w-16 h-16 text-white/20 relative z-10" />
                <div className="absolute inset-0 flex items-end gap-[2px] opacity-30 pointer-events-none px-2 pb-2">
                  {Array.from({length: 16}).map((_, i) => (
                    <div key={i} className={`flex-1 bg-cyan-400 transition-all duration-100 ${isPlaying ? 'animate-[musicBars_1s_ease-in-out_infinite_alternate]' : 'h-1'}`} style={{ animationDelay: `${i * 0.1}s`, height: isPlaying ? `${Math.random() * 100}%` : '4px' }} />
                  ))}
                </div>
              </div>
              
              <h2 className="text-white font-medium truncate w-full px-2 text-sm">{TRACKS[currentTrack].title}</h2>
              <p className="text-[10px] text-white/50 mb-4 uppercase tracking-widest">{TRACKS[currentTrack].artist}</p>
              
              <div className="w-full flex items-center justify-center space-x-6 text-cyan-400">
                <button onClick={() => skipTrack(-1)} className="hover:scale-110 transition-transform">
                  <SkipBack className="w-4 h-4" fill="currentColor" />
                </button>
                <button onClick={togglePlay} className="w-10 h-10 rounded-full bg-cyan-500 text-black flex items-center justify-center shadow-lg shadow-cyan-500/20 hover:scale-105 transition-transform">
                  {isPlaying ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
                </button>
                <button onClick={() => skipTrack(1)} className="hover:scale-110 transition-transform">
                  <SkipForward className="w-4 h-4" fill="currentColor" />
                </button>
              </div>

              <div className="mt-6 flex w-full items-center gap-3 opacity-70 hover:opacity-100 transition-opacity">
                <Volume2 className="w-3 h-3 text-cyan-500 shrink-0" />
                <input 
                  type="range" 
                  min="0" max="1" step="0.01" 
                  value={volume} 
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="flex-1 h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                />
              </div>
            </div>

            {/* Stats Widget */}
            <div className="glass rounded-2xl p-4 overflow-y-auto flex-1">
              <h3 className="text-[10px] uppercase tracking-widest text-white/40 mb-4">Stats_Log</h3>
              <div className="space-y-2">
                 <div className="flex items-center p-2 rounded-lg bg-white/5 border border-white/5">
                    <div className="w-10 h-10 rounded bg-cyan-800 flex-shrink-0 flex items-center justify-center">
                        <Gamepad2 className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div className="ml-3 flex-1 overflow-hidden">
                       <div className="text-xs text-white truncate flex justify-between pr-2">
                          <span>Eaten</span>
                          <span className="font-mono">{score / 10}</span>
                       </div>
                       <div className="text-[10px] text-white/40 uppercase">Blocks</div>
                    </div>
                 </div>
                 
                 <div className="flex items-center p-2 rounded-lg hover:bg-white/5 transition-colors">
                    <div className="w-10 h-10 rounded bg-purple-900 flex-shrink-0 flex items-center justify-center">
                         <Trophy className="w-5 h-5 text-purple-400" />
                    </div>
                    <div className="ml-3 flex-1 overflow-hidden">
                       <div className="text-xs text-white/80 truncate flex justify-between pr-2">
                          <span>Length</span>
                          <span className="font-mono">{snake.length}</span>
                       </div>
                       <div className="text-[10px] text-white/40 uppercase">Segments</div>
                    </div>
                 </div>
            
                 <div className="flex items-center p-2 rounded-lg hover:bg-white/5 transition-colors">
                    <div className="w-10 h-10 rounded bg-emerald-900 flex-shrink-0 flex items-center justify-center">
                         <Power className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div className="ml-3 flex-1 overflow-hidden">
                       <div className="text-xs text-white/80 truncate flex justify-between pr-2">
                          <span>Status</span>
                       </div>
                       <div className={`text-[10px] uppercase ${gameOver ? "text-pink-500 font-bold tracking-widest" : isGameRunning ? "text-cyan-400 animate-pulse tracking-widest" : "text-white/40 tracking-widest"}`}>
                         {gameOver ? 'OFFLINE' : isGameRunning ? 'ACTIVE' : 'STANDBY'}
                       </div>
                    </div>
                 </div>
              </div>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}

