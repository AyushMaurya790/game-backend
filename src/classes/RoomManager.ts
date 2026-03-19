import { Server } from "socket.io";
import { GameRoom } from "./GameRoom.js";
import { ServerToClientEvents, ClientToServerEvents } from "../types/index.js";

export class RoomManager {
  private rooms: Map<string, GameRoom>;
  private io: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.rooms = new Map();
    this.io = io;
  }

  getRoom(roomId: string): GameRoom {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new GameRoom(this.io, roomId));
    }
    return this.rooms.get(roomId)!;
  }

  removeRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (room) {
      room.stopTimer();
      this.rooms.delete(roomId);
    }
  }

  hasRoom(roomId: string): boolean {
    return this.rooms.has(roomId);
  }
}
