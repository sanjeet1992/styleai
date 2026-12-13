import { route } from "@/server/runtime";
import { size } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const POST = route(size);
