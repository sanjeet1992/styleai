import { route } from "@/server/runtime";
import { brand } from "@/server/handlers/catalog";

export const dynamic = "force-dynamic";

export const GET = route(brand);
