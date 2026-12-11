// Legacy unscoped data belongs to local mode. Never infer an owner at sign-in.
export function accountKey(key: string, userId?: string) {
  return userId ? "cv-spruce-account-" + userId + ":" + key : key;
}
