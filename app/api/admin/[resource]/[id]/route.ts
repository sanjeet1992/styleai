import { route } from "@/server/runtime";
import { get, update, remove } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const GET = route(get);
export const PATCH = route(update);
export const DELETE = route(remove);
