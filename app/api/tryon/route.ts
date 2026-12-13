import { route } from "@/server/runtime";
import { listTryOns, createTryOn } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const GET = route(listTryOns);
export const POST = route(createTryOn);
