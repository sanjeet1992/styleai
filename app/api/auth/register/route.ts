import { route } from "@/server/runtime";
import { register } from "@/server/handlers/auth";

export const dynamic = "force-dynamic";

export const POST = route(register);
