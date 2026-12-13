import { route } from "@/server/runtime";
import { deleteMyPhotos } from "@/server/handlers/account";

export const dynamic = "force-dynamic";

export const DELETE = route(deleteMyPhotos);
