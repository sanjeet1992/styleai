import { route } from "@/server/runtime";
import { stylist } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const POST = route(stylist);
