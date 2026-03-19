import { Server } from "socket.io";
import Room, { RoomDocument } from "../models/Room.js";
import { Player, ServerToClientEvents, ClientToServerEvents } from "../types/index.js";
import { wordService } from "../utils/words.js";

/**
 * GameRoom class manages individual game room logic
 * Handles rounds, timers, word selection, and player guesses
 */
export class GameRoom {
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private roomId: string;
  private timer: NodeJS.Timeout | null = null;
  private timeLeft: number = 60;

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>, roomId: string) {
    this.io = io;
    this.roomId = roomId;
  }

  /**
   * Get room data from database
   */
  async getRoom(): Promise<RoomDocument | null> {
    return await Room.findOne({ roomId: this.roomId });
  }

  /**
   * Start the game - initialize first round
   */
  async startGame(): Promise<void> {
    const room = await this.getRoom();
    if (!room || room.players.length === 0) return;

    room.gameStarted = true;
    room.currentRound = 1;
    room.currentDrawerIndex = 0;
    await room.save();

    await this.startRound();
  }

  /**
   * Start a new round - select drawer and send word options
   */
  async startRound(): Promise<void> {
    const room = await this.getRoom();
    if (!room || room.players.length === 0) return;

    // Reset player guess status
    room.players.forEach(player => {
      player.hasGuessed = false;
    });

    // Select drawer
    const index = room.currentDrawerIndex % room.players.length;
    room.currentDrawerIndex = index;
    const drawer = room.players[index];
    if (!drawer) return;

    room.currentDrawer = drawer.socketId;
    room.currentWord = "";

    // Generate word options
    const wordOptions = wordService.getRandomWords(3);
    await room.save();

    // Send word options to all players
    this.io.to(this.roomId).emit("word_options", wordOptions);

    // Notify about new round
    this.io.to(this.roomId).emit("round_start", {
      drawerId: drawer.socketId,
      drawerName: drawer.name,
      round: room.currentRound
    });

    this.io.to(this.roomId).emit("new_round", {
      drawer: drawer.name,
      drawerId: drawer.socketId,
      round: room.currentRound
    });
  }

  /**
   * Handle word selection by drawer
   */
  async chooseWord(word: string): Promise<void> {
    const room = await this.getRoom();
    if (!room) return;

    room.currentWord = word;
    const hiddenWord = wordService.hideWord(word);
    await room.save();

    this.io.to(this.roomId).emit("word_selected", hiddenWord);
    this.startTimer(room.drawTime);
  }

  /**
   * Start countdown timer
   */
  startTimer(duration: number): void {
    if (this.timer) {
      clearInterval(this.timer);
    }

    this.timeLeft = duration;

    this.timer = setInterval(async () => {
      this.timeLeft--;
      this.io.to(this.roomId).emit("timer", this.timeLeft);

      if (this.timeLeft <= 0) {
        await this.endRound();
      }
    }, 1000);
  }

  /**
   * Stop the timer
   */
  stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * End current round and move to next
   */
  async endRound(): Promise<void> {
    this.stopTimer();

    const room = await this.getRoom();
    if (!room) return;

    const word = room.currentWord;

    // Notify time over
    this.io.to(this.roomId).emit("time_over", {
      word,
      message: "⏰ Time Over!"
    });

    // Show round end after delay
    setTimeout(() => {
      this.io.to(this.roomId).emit("round_end", {
        word,
        scores: room.players,
        nextDrawer: ""
      });
    }, 2000);

    // Check if game is over
    const isLastDrawer = room.currentDrawerIndex >= room.players.length - 1;
    const isLastRound = room.currentRound >= room.rounds;

    if (isLastRound && isLastDrawer) {
      setTimeout(() => this.endGame(), 5000);
    } else {
      // Move to next turn
      room.currentDrawerIndex++;
      if (room.currentDrawerIndex >= room.players.length) {
        room.currentDrawerIndex = 0;
        room.currentRound++;
      }
      await room.save();

      setTimeout(() => this.startRound(), 5000);
    }
  }

  /**
   * End game and show final results
   */
  async endGame(): Promise<void> {
    const room = await this.getRoom();
    if (!room) return;

    const leaderboard = [...room.players].sort((a, b) => b.score - a.score);
    const winner = leaderboard[0];

    this.io.to(this.roomId).emit("game_over", {
      winner,
      leaderboard
    });

    // Reset game state
    room.gameStarted = false;
    room.currentRound = 1;
    room.currentDrawerIndex = 0;
    room.currentWord = "";
    room.currentDrawer = null;
    
    room.players.forEach(player => {
      player.score = 0;
      player.hasGuessed = false;
      player.isDrawer = false;
    });
    
    await room.save();
  }

  /**
   * Handle player guess - check if correct and award points
   */
  async handleGuess(playerId: string, message: string): Promise<boolean> {
    const room = await this.getRoom();
    if (!room) return false;

    const player = room.players.find(p => p.socketId === playerId);
    if (!player || player.hasGuessed || player.socketId === room.currentDrawer) {
      return false;
    }

    const isCorrect = wordService.checkGuess(message, room.currentWord);

    if (isCorrect) {
      player.score += 10;
      player.hasGuessed = true;
      await room.save();

      // Notify correct guess
      this.io.to(this.roomId).emit("correct_guess", {
        playerId: player.socketId,
        playerName: player.name,
        players: room.players
      });

      this.io.to(this.roomId).emit("guess_result", {
        correct: true,
        playerId: player.socketId,
        playerName: player.name,
        points: 10
      });

      // Declare winner
      this.io.to(this.roomId).emit("winner_declared", {
        winnerId: player.socketId,
        winnerName: player.name,
        word: room.currentWord,
        score: player.score
      });

      // Check if all players guessed
      const allGuessed = room.players.every(p => 
        p.socketId === room.currentDrawer || p.hasGuessed
      );

      if (allGuessed) {
        await this.endRound();
      }

      return true;
    }

    return false;
  }

  /**
   * Add player to room
   */
  async addPlayer(socketId: string, name: string): Promise<void> {
    const room = await this.getRoom();
    if (!room) return;

    const exists = room.players.find(p => p.socketId === socketId);
    if (!exists) {
      room.players.push({
        socketId,
        name,
        score: 0,
        isDrawer: false,
        hasGuessed: false
      });
      await room.save();
    }

    this.io.to(this.roomId).emit("player_list", room.players);
  }

  /**
   * Remove player from room
   */
  async removePlayer(socketId: string): Promise<void> {
    const room = await this.getRoom();
    if (!room) return;

    room.players = room.players.filter(p => p.socketId !== socketId);
    await room.save();

    this.io.to(this.roomId).emit("player_list", room.players);
    this.io.to(this.roomId).emit("player_left", {
      playerId: socketId,
      players: room.players
    });
  }

  /**
   * Broadcast drawing data to all players
   */
  broadcastDraw(data: any): void {
    this.io.to(this.roomId).emit("draw_data", data);
  }

  /**
   * Clear canvas for all players
   */
  clearCanvas(): void {
    this.io.to(this.roomId).emit("canvas_clear");
  }

  /**
   * Undo last drawing action
   */
  undoDraw(): void {
    this.io.to(this.roomId).emit("draw_undo");
  }
}
