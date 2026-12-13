import { route } from "@/server/runtime";
import { product } from "@/server/handlers/catalog";

export const dynamic = "force-dynamic";

export const GET = route(product);
