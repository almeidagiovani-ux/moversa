import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

export const settings = z
  .object({
    CONTAINER: z.enum(["yes", "no"]).default("no"),
    PORT: z.coerce.number().int().positive().max(65535).default(4310),
    DATABASE_URL: z.string().url().default("postgres://conversa:conversa@127.0.0.1:5457/conversa"),
    TYPESAFE_API_KEY: z.string().trim().default(""),
    TYPESAFE_MODEL: z.string().min(1).default("jev-latest"),
    OPENROUTER_API_KEY: z.string().trim().default(""),
    OPENROUTER_MODEL: z.string().min(1).default("deepseek/deepseek-v4.1-flash-1214"),
  })
  .parse(process.env);
