import { route } from "@/server/runtime";
import { list, create } from "@/server/handlers/admin";

export const dynamic = "force-dynamic";

export const GET = route(list);
export const POST = route(create);
