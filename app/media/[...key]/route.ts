import { route } from "@/server/runtime";
import { mediaRoute } from "@/server/handlers/misc";

export const dynamic = "force-dynamic";

export const GET = route(mediaRoute);
