import { route } from "@/server/runtime";
import { overview } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const GET = route(overview);
