import { route } from "@/server/runtime";
import { setRole } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const POST = route(setRole);
