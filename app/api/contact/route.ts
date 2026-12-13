import { route } from "@/server/runtime";
import { contact } from "@/server/handlers/misc";

export const dynamic = "force-dynamic";

export const POST = route(contact);
