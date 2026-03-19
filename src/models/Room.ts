import mongoose, { Schema, Document } from "mongoose";
import { IRoom, Player } from "../types/index.js";

// Define RoomDocument interface first
export interface RoomDocument extends IRoom, Document {}

const playerSchema = new Schema<Player>({
  socketId: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  score: {
    type: Number,
    default: 0,
  },
  isDrawer: {
    type: Boolean,
    default: false,
  },
  hasGuessed: {
    type: Boolean,
    default: false,
  }
});

const roomSchema = new Schema<RoomDocument>(
  {
    roomId: {
      type: String,
      required: true,
      unique: true,
    },
    host: {
      type: String,
      required: true,
    },
    players: [playerSchema],
    maxPlayers: {
      type: Number,
      default: 8,
    },
    rounds: {
      type: Number,
      default: 3,
    },
    drawTime: {
      type: Number,
      default: 60,
    },
    currentRound: {
      type: Number,
      default: 1,
    },
    currentDrawer: {
      type: String,
      default: null,
    },
    currentWord: {
      type: String,
      default: "",
    },
    currentDrawerIndex: {
      type: Number,
      default: 0,
    },
    gameStarted: {
      type: Boolean,
      default: false,
    }
  },
  { timestamps: true }
);

const Room = mongoose.model<RoomDocument>("Room", roomSchema);

export default Room;
