import { route } from "@/server/runtime";
import { brands } from "@/server/handlers/catalog";

export const dynamic = "force-dynamic";

export const GET = route(brands);
