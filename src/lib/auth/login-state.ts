export type LoginState = {
  message: string;
};

export const initialLoginState: LoginState = { message: "" };

const privatePreviewPath =
  /^\/preview\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getSafePostLoginPath(value: unknown) {
  if (value === "/author") return value;
  if (typeof value === "string" && privatePreviewPath.test(value)) return value;
  return undefined;
}
