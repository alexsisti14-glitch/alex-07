import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

/**
 * Single shared postgres-js client. `max: 1` is appropriate for serverless
 * (one connection per isolate); raise for long-lived Node servers.
 */
const client = postgres(connectionString, { prepare: false, max: 1 });

export const db = drizzle(client, { schema });
export { schema };
