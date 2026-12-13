import { route } from "@/server/runtime";
import { getWishlist, addWishlist } from "@/server/handlers/collections";

export const dynamic = "force-dynamic";

export const GET = route(getWishlist);
export const POST = route(addWishlist);
