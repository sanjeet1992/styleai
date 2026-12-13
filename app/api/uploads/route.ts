import { route } from "@/server/runtime";
import { uploadPhoto } from "@/server/handlers/ai";

export const dynamic = "force-dynamic";

export const POST = route(uploadPhoto);
