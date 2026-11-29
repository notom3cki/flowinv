import { describe, expect, it } from "vitest";
import { accessFromRoles } from "./access";

describe("account access", () => {
  it("gives a newly created account no access until it is approved", () => {
    expect(accessFromRoles([])).toEqual({ isStaff: false, isAdmin: false });
  });

  it("lets approved staff in without letting them approve others", () => {
    expect(accessFromRoles(["staff"])).toEqual({ isStaff: true, isAdmin: false });
  });

  it("lets an admin approve others", () => {
    expect(accessFromRoles(["staff", "admin"]).isAdmin).toBe(true);
  });
});
