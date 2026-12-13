import { route } from "@/server/runtime";
import { tryOnResult } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const GET = route(tryOnResult);
