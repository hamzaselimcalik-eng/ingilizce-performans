import { randomInt } from "node:crypto";
import type { GameMode, RoomSettings } from "../../../shared/types.ts";
import { AppError } from "../errors.ts";
import { Room, type RoomQuiz, type Transport } from "./room.ts";

export const rooms = new Map<string, Room>();

export function createRoom(mode: GameMode, hostId: string, settings: RoomSettings, quiz: RoomQuiz, io: Transport) {
  const mine = [...rooms.values()].filter((r) => r.hostId === hostId);
  if (mine.length >= 3) {
    const idle = mine.find((r) => !r.conns.size || r.phase === "finished");
    if (!idle) throw new AppError("Aynı anda en fazla 3 oda açabilirsin.", 429);
    closeRoom(idle.code);
  }
  let code: string;
  do code = String(randomInt(100_000, 1_000_000)); while (rooms.has(code));
  const room = new Room(code, mode, hostId, settings, quiz, io);
  rooms.set(code, room);
  return room;
}

export function getRoom(code: string) {
  const room = rooms.get(code);
  if (!room) throw new AppError("Bu kodla açık bir oda bulunamadı.", 404);
  return room;
}

export function closeRoom(code: string, reason?: string) {
  rooms.get(code)?.destroy(reason);
  rooms.delete(code);
}

export function publicRooms() {
  return [...rooms.values()]
    .filter((r) => r.settings.isPublic && r.phase === "lobby" && r.conns.size > 0)
    .slice(0, 50)
    .map((r) => ({
      code: r.code, mode: r.mode, title: r.quiz.title, players: r.players.size,
      maxPlayers: r.settings.maxPlayers, hasPassword: !!r.settings.password,
      host: r.players.get(r.hostId)?.name ?? "Sunucu",
    }));
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    room.sweep(now);
    if (room.emptySince && now - room.emptySince > (room.phase === "finished" ? 60_000 : 5 * 60_000)) closeRoom(room.code);
  }
}, 15_000).unref();
