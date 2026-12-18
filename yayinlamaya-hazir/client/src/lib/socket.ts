import { io, type Socket } from "socket.io-client";

export const createSocket = (): Socket => io({ transports: ["websocket", "polling"] });

export async function emit<T = any>(socket: Socket, event: string, data: unknown = {}): Promise<T> {
  let res: any;
  try { res = await socket.timeout(7000).emitWithAck(event, data); }
  catch { throw Object.assign(new Error("Sunucu yanıt vermedi. Bağlantını kontrol et."), { status: 0 }); }
  if (!res.ok) throw Object.assign(new Error(res.error), { status: res.status });
  return res as T;
}
