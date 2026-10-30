// Resolves the backend API's base URL at runtime, not at build time, so one
// built image can be deployed to any environment. Checked in order:
// 1. window.__ENV__.API_URL — written into /config.js when the container starts
// 2. import.meta.env.VITE_API_URL — a build-time override, e.g. for local dev
// 3. http://localhost:3001 — fallback for running the client outside Docker
export function getApiBaseUrl(): string {
	return (
		window.__ENV__?.API_URL ||
		import.meta.env.VITE_API_URL ||
		"http://localhost:3001"
	);
}
