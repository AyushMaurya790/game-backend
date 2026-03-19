import { Socket } from "socket.io";

export interface Player {
  socketId: string;
  name: string;
  score: number;
  isDrawer: boolean;
  hasGuessed?: boolean;
}

export interface RoomSettings {
  maxPlayers: number;
  rounds: number;
  drawTime: number;
  wordCount: number;
  hints: number;
}

export interface IRoom {
  roomId: string;
  host: string;
  players: Player[];
  maxPlayers: number;
  rounds: number;
  drawTime: number;
  currentRound: number;
  currentDrawer: string | null;
  currentWord: string;
  currentDrawerIndex: number;
  gameStarted: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DrawData {
  x: number;
  y: number;
  color?: string;
  size?: number;
  type: "start" | "move" | "end";
}

export interface ChatMessage {
  playerId: string;
  playerName: string;
  message: string;
  timestamp: number;
}

export interface GameState {
  phase: "lobby" | "choosing" | "drawing" | "roundEnd" | "gameOver";
  round: number;
  drawerId: string | null;
  word: string;
  hints: string;
  timeLeft: number;
}

export interface CreateRoomPayload {
  name: string;
  roomId: string;
  settings?: Partial<RoomSettings>;
}

export interface JoinRoomPayload {
  roomId: string;
  name: string;
}

export interface GuessPayload {
  roomId: string;
  message: string;
}

export interface ChooseWordPayload {
  roomId: string;
  word: string;
}

export interface DrawPayload {
  roomId: string;
  data: DrawData;
}

export interface ServerToClientEvents {
  player_list: (players: Player[]) => void;
  player_joined: (data: { player: Player; players: Player[] }) => void;
  player_left: (data: { playerId: string; players: Player[] }) => void;
  game_state: (state: GameState) => void;
  room_settings: (data: { rounds: number; drawTime: number; maxPlayers: number }) => void;
  round_start: (data: { drawerId: string; drawerName: string; round: number }) => void;
  word_options: (words: string[]) => void;
  word_selected: (hiddenWord: string) => void;
  time_over: (data: { word: string; message: string }) => void;
  round_end: (data: { word: string; scores: Player[]; nextDrawer: string }) => void;
  game_over: (data: { winner: Player; leaderboard: Player[] }) => void;
  draw_data: (data: DrawData) => void;
  canvas_clear: () => void;
  draw_undo: () => void;
  guess_result: (data: { correct: boolean; playerId: string; playerName: string; points: number }) => void;
  chat_message: (data: ChatMessage) => void;
  correct_guess: (data: { playerId: string; playerName: string; players: Player[] }) => void;
  winner_declared: (data: { winnerId: string; winnerName: string; word: string; score: number }) => void;
  timer: (timeLeft: number) => void;
  error: (message: string) => void;
  new_round: (data: { drawer: string; drawerId: string; round: number }) => void;
}

export interface ClientToServerEvents {
  create_room: (data: CreateRoomPayload) => void;
  join_room: (data: JoinRoomPayload) => void;
  start_game: (roomId: string) => void;
  choose_word: (data: ChooseWordPayload) => void;
  draw: (data: DrawPayload) => void;
  canvas_clear: (roomId: string) => void;
  draw_undo: (roomId: string) => void;
  guess_word: (data: GuessPayload) => void;
  chat: (data: { roomId: string; text: string }) => void;
}

export type CustomSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
