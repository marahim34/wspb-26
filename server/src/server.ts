import { app } from "./app.js";
import { pool } from "./db/pool.js";

// Entry point: starts the HTTP server. Kept separate from app.ts so the
// app itself can be imported without side effects.
const port = 3001;

const server = app.listen(port, () => {
	console.log(`Server listening on http://localhost:${port}`);
});

// Without this, a deploy's `docker compose up -d` sends SIGTERM straight
// to the old container and Node kills in-flight requests immediately.
// http.Server#close() stops accepting new connections but lets requests
// already in progress finish before the process exits.
function shutdown() {
	console.log("Shutting down gracefully...");
	server.close(() => {
		pool.end().finally(() => process.exit(0));
	});
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
