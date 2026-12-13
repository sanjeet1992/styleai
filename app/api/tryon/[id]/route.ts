import { route } from "@/server/runtime";
import { getTryOn, deleteTryOn } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const GET = route(getTryOn);
export const DELETE = route(deleteTryOn);
