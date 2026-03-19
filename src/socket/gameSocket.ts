import { Server } from "socket.io";
import Room, { RoomDocument } from "../models/Room.js";
import { RoomManager } from "../classes/RoomManager.js";
import {
  ServerToClientEvents,
  ClientToServerEvents,
  CustomSocket,
  CreateRoomPayload,
  JoinRoomPayload,
  ChooseWordPayload,
  DrawPayload,
  GuessPayload
} from "../types/index.js";

export const gameSocket = (io: Server<ClientToServerEvents, ServerToClientEvents>): void => {
  const roomManager = new RoomManager(io);

  io.on("connection", (socket: CustomSocket) => {
    console.log("User Connected:", socket.id);

    // ================= CREATE ROOM =================
    socket.on("create_room", async ({ name, roomId, settings }: CreateRoomPayload) => {
      try {
        let room = await Room.findOne({ roomId }) as unknown as RoomDocument | null;

        if (!room) {
          room = new Room({
            roomId,
            host: socket.id,
            players: [],
            maxPlayers: settings?.maxPlayers || 8,
            rounds: settings?.rounds || 3,
            drawTime: settings?.drawTime || 60
          }) as unknown as RoomDocument;
        }

        const exists = room.players.find(p => p.socketId === socket.id);
        if (!exists) {
          room.players.push({
            socketId: socket.id,
            name,
            score: 0,
            isDrawer: false,
            hasGuessed: false
          });
        }

        await room.save();
        socket.join(roomId);

        io.to(roomId).emit("player_list", room.players);
        io.to(roomId).emit("player_joined", {
          player: room.players[room.players.length - 1],
          players: room.players
        });
        
        // Send room settings to all players
        io.to(roomId).emit("room_settings", {
          rounds: room.rounds,
          drawTime: room.drawTime,
          maxPlayers: room.maxPlayers
        });
      } catch (error) {
        console.error("Error creating room:", error);
        socket.emit("error", "Failed to create room");
      }
    });

    // ================= JOIN ROOM =================
    socket.on("join_room", async ({ roomId, name }: JoinRoomPayload) => {
      try {
        const room = await Room.findOne({ roomId }) as RoomDocument | null;
        if (!room) {
          socket.emit("error", "Room not found");
          return;
        }

        if (room.players.length >= room.maxPlayers) {
          socket.emit("error", "Room is full");
          return;
        }

        const exists = room.players.find(p => p.socketId === socket.id);
        if (!exists) {
          room.players.push({
            socketId: socket.id,
            name,
            score: 0,
            isDrawer: false,
            hasGuessed: false
          });
        }

        await room.save();
        socket.join(roomId);

        io.to(roomId).emit("player_list", room.players);
        io.to(roomId).emit("player_joined", {
          player: room.players[room.players.length - 1],
          players: room.players
        });
        
        // Send room settings to the joining player
        socket.emit("room_settings", {
          rounds: room.rounds,
          drawTime: room.drawTime,
          maxPlayers: room.maxPlayers
        });
      } catch (error) {
        console.error("Error joining room:", error);
        socket.emit("error", "Failed to join room");
      }
    });

    // ================= START GAME =================
    socket.on("start_game", async (roomId: string) => {
      console.log(`🎮 START GAME requested for room: ${roomId} by ${socket.id}`);
      
      try {
        const room = await Room.findOne({ roomId }) as RoomDocument | null;
        if (!room) {
          console.log(`❌ Room not found: ${roomId}`);
          return;
        }

        console.log(`✅ Room found. Host: ${room.host}, Players: ${room.players.length}`);

        if (room.host !== socket.id) {
          console.log(`❌ Not host. Socket: ${socket.id}, Host: ${room.host}`);
          socket.emit("error", "Only host can start the game");
          return;
        }

        if (room.players.length < 2) {
          console.log(`❌ Not enough players: ${room.players.length}`);
          socket.emit("error", "Need at least 2 players to start");
          return;
        }

        console.log(`✅ Starting game for room: ${roomId}`);
        const gameRoom = roomManager.getRoom(roomId);
        await gameRoom.startGame();
        console.log(`✅ Game started successfully for room: ${roomId}`);
      } catch (error) {
        console.error("Error starting game:", error);
        socket.emit("error", "Failed to start game");
      }
    });

    // ================= CHOOSE WORD =================
    socket.on("choose_word", async ({ roomId, word }: ChooseWordPayload) => {
      try {
        const room = await Room.findOne({ roomId }) as RoomDocument | null;
        if (!room || room.currentDrawer !== socket.id) return;

        const gameRoom = roomManager.getRoom(roomId);
        await gameRoom.chooseWord(word);
      } catch (error) {
        console.error("Error choosing word:", error);
      }
    });

    // ================= DRAW =================
    socket.on("draw", ({ roomId, data }: DrawPayload) => {
      socket.to(roomId).emit("draw_data", data);
    });

    // ================= CANVAS CLEAR =================
    socket.on("canvas_clear", (roomId: string) => {
      const gameRoom = roomManager.getRoom(roomId);
      gameRoom.clearCanvas();
    });

    // ================= DRAW UNDO =================
    socket.on("draw_undo", (roomId: string) => {
      const gameRoom = roomManager.getRoom(roomId);
      gameRoom.undoDraw();
    });

    // ================= GUESS WORD =================
    socket.on("guess_word", async ({ roomId, message }: GuessPayload) => {
      console.log(`📥 GUESS_WORD received - Room: ${roomId}, Player: ${socket.id}, Message: "${message}"`);
      try {
        const room = await Room.findOne({ roomId }) as RoomDocument | null;
        if (!room) {
          console.log(`❌ Room not found for guess: ${roomId}`);
          return;
        }

        const player = room.players.find(p => p.socketId === socket.id);
        if (!player) {
          console.log(`❌ Player not found in room: ${socket.id}`);
          return;
        }

        console.log(`👤 Player found: ${player.name}, Current word: "${room.currentWord}"`);

        const gameRoom = roomManager.getRoom(roomId);
        const isCorrect = await gameRoom.handleGuess(socket.id, message);

        console.log(`🎯 Guess result: ${isCorrect ? "CORRECT" : "INCORRECT"}`);

        if (!isCorrect) {
          console.log(`📤 Sending incorrect guess as chat message`);
          io.to(roomId).emit("chat_message", {
            playerId: socket.id,
            playerName: player.name,
            message,
            timestamp: Date.now()
          });
        }
      } catch (error) {
        console.error("Error handling guess:", error);
      }
    });

    // ================= CHAT =================
    socket.on("chat", async ({ roomId, text }) => {
      try {
        const room = await Room.findOne({ roomId }) as RoomDocument | null;
        if (!room) return;

        const player = room.players.find(p => p.socketId === socket.id);
        if (!player) return;

        io.to(roomId).emit("chat_message", {
          playerId: socket.id,
          playerName: player.name,
          message: text,
          timestamp: Date.now()
        });
      } catch (error) {
        console.error("Error sending chat:", error);
      }
    });

    // ================= DISCONNECT =================
    socket.on("disconnect", async () => {
      try {
        const room = await Room.findOne({ "players.socketId": socket.id }) as RoomDocument | null;
        if (!room) return;

        room.players = room.players.filter(p => p.socketId !== socket.id);

        if (room.players.length === 0) {
          await Room.deleteOne({ roomId: room.roomId });
          roomManager.removeRoom(room.roomId);
        } else {
          if (room.host === socket.id && room.players.length > 0) {
            room.host = room.players[0].socketId;
          }
          await room.save();

          io.to(room.roomId).emit("player_list", room.players);
          io.to(room.roomId).emit("player_left", {
            playerId: socket.id,
            players: room.players
          });
        }

        console.log("User Disconnected:", socket.id);
      } catch (error) {
        console.error("Error handling disconnect:", error);
      }
    });
  });
};
