import { config } from "./config.ts";
import { migrate, pool, q } from "./db/pool.ts";
import { seed } from "./db/seed.ts";
import { createApp } from "./app.ts";

await migrate();
await seed();
await q("DELETE FROM sessions WHERE expires_at < now()");

const { server, io } = createApp();
server.listen(config.port, () => console.log(`İngilizce Performans hazır: http://localhost:${config.port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void io.close();
    server.close(() => void pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
