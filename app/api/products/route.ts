import { route } from "@/server/runtime";
import { products } from "@/server/handlers/catalog";

export const dynamic = "force-dynamic";

export const GET = route(products);
