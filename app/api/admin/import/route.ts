import { route } from "@/server/runtime";
import { importCsv } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const POST = route(importCsv);
