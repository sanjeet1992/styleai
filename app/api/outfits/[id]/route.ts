import { route } from "@/server/runtime";
import { deleteOutfit } from "@/server/handlers/collections";

export const dynamic = "force-dynamic";

export const DELETE = route(deleteOutfit);
