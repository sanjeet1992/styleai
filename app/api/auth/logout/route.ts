import { route } from "@/server/runtime";
import { logout } from "@/server/handlers/auth";

export const dynamic = "force-dynamic";

export const POST = route(logout);
