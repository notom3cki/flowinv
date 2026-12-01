import { describe, expect, it } from "vitest";
import { accessFromRoles } from "./access";

describe("account access", () => {
  it("gives an account whose access was removed no access", () => {
    expect(accessFromRoles([])).toEqual({ isStaff: false, isAdmin: false });
  });

  it("lets staff in without letting them manage others", () => {
    expect(accessFromRoles(["staff"])).toEqual({ isStaff: true, isAdmin: false });
  });

  it("lets an admin manage others", () => {
    expect(accessFromRoles(["staff", "admin"]).isAdmin).toBe(true);
  });
});
