import { cookies, headers } from "next/headers";
import { getGlobalSettings } from "./casino-engine";
import { safeEqualString, verifyToken } from "./security";

export async function isAdminAuthorized(): Promise<boolean> {
  const settings = await getGlobalSettings();
  const hdrs = await headers();
  const cookieStore = await cookies();

  const pinHeader = hdrs.get("x-admin-pin");
  if (pinHeader && safeEqualString(pinHeader, settings.adminPin)) {
    return true;
  }

  const tokenHeader = hdrs.get("x-admin-token");
  const cookieToken = cookieStore.get("casino_admin_session")?.value;
  const candidateToken = tokenHeader || cookieToken;

  const parsed = verifyToken<{ role: string; pinVer: string }>(candidateToken);
  if (
    parsed &&
    parsed.role === "admin" &&
    safeEqualString(parsed.pinVer, settings.adminPin)
  ) {
    return true;
  }

  return false;
}
