import { route } from "@/server/runtime";
import { runFeedNow } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const POST = route(runFeedNow);
