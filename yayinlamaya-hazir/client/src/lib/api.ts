export class ApiError extends Error {
  status: number;
  field?: string;
  constructor(message: string, status: number, field?: string) { super(message); this.status = status; this.field = field; }
}

export async function api<T = any>(path: string, options: { method?: string; body?: unknown; file?: File } = {}): Promise<T> {
  const { body, file } = options;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? (body || file ? "POST" : "GET"),
      headers: file ? { "Content-Type": file.type } : body ? { "Content-Type": "application/json" } : {},
      body: file ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? "Bir şeyler ters gitti. Lütfen tekrar dene.", res.status, data?.field);
  return data as T;
}
