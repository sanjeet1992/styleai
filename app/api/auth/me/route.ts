import { route } from "@/server/runtime";
import { me } from "@/server/handlers/auth";

export const dynamic = "force-dynamic";

export const GET = route(me);
