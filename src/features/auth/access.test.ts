import { describe, expect, it, vi } from "vitest";
import { AdminAccessError, requireAdminIdentity } from "./access";

describe("requireAdminIdentity", () => {
  it("mengizinkan user yang tercatat di admins", async () => {
    await expect(requireAdminIdentity("user-admin", async () => true)).resolves.toBe("user-admin");
  });

  it("menolak sesi kosong tanpa memeriksa tabel", async () => {
    const lookup = vi.fn(async () => true);
    await expect(requireAdminIdentity(null, lookup)).rejects.toBeInstanceOf(AdminAccessError);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("menolak user terautentikasi yang tidak terdaftar sebagai admin", async () => {
    await expect(requireAdminIdentity("user-staff", async () => false)).rejects.toBeInstanceOf(AdminAccessError);
  });
});
