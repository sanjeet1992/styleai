import { route } from "@/server/runtime";
import { updateProfile } from "@/server/handlers/account";

export const dynamic = "force-dynamic";

export const PUT = route(updateProfile);
