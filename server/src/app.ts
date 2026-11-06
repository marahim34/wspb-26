import cors from "cors";
import express from "express";
import { pool } from "./db/pool.js";
import { categoryRouter } from "./routes/category.js";
import { expenseRouter } from "./routes/expense.js";

// Builds the Express app but does not start listening, so it can be
// imported directly in tests (e.g. with supertest) without opening a port.
export const app = express();

// Allow the Vite dev server (a different origin) to call this API.
app.use(cors());

// Parse JSON request bodies into req.body.
app.use(express.json());

// Readiness check: confirms the process can actually reach the database,
// not just that it's running. A container can be "up" and still unable
// to serve a single real request if the DB connection is bad.
app.get("/health", async (_req, res) => {
	try {
		await pool.query("SELECT 1");
		res.json({ status: "ok" });
	} catch {
		res.status(503).json({ status: "unavailable" });
	}
});

app.use("/api/expenses", expenseRouter);
app.use("/api/categories", categoryRouter);
