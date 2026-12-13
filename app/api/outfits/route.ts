import { route } from "@/server/runtime";
import { listOutfits, createOutfit } from "@/server/handlers/collections";

export const dynamic = "force-dynamic";

export const GET = route(listOutfits);
export const POST = route(createOutfit);
