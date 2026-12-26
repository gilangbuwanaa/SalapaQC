export class AdminAccessError extends Error {
  constructor() {
    super("Akses admin diperlukan.");
    this.name = "AdminAccessError";
  }
}

export async function requireAdminIdentity(
  userId: string | null,
  lookupAdmin: (id: string) => Promise<boolean>,
): Promise<string> {
  if (!userId) throw new AdminAccessError();
  if (!(await lookupAdmin(userId))) throw new AdminAccessError();
  return userId;
}
