import { route } from "@/server/runtime";
import { removeWishlist } from "@/server/handlers/collections";

export const dynamic = "force-dynamic";

export const DELETE = route(removeWishlist);
