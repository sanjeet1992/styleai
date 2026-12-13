import { route } from "@/server/runtime";
import { categories } from "@/server/handlers/catalog";

export const dynamic = "force-dynamic";

export const GET = route(categories);
