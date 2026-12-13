import { route } from "@/server/runtime";
import { go } from "@/server/handlers/misc";

export const dynamic = "force-dynamic";

export const GET = route(go);
