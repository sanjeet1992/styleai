import { route } from "@/server/runtime";
import { imageProxy } from "@/server/handlers/misc";

export const dynamic = "force-dynamic";

export const GET = route(imageProxy);
