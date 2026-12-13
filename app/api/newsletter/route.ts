import { route } from "@/server/runtime";
import { newsletter } from "@/server/handlers/misc";

export const dynamic = "force-dynamic";

export const POST = route(newsletter);
