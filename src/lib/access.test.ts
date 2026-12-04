import { describe, expect, it } from "vitest";
import { accessFromRoles, canAccessOwner } from "./access";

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

describe("private account access", () => {
 const basic = {isStaff:true,isAdmin:false};
 it("lets a new account access its own price list and invoices",()=>expect(canAccessOwner("new-account","new-account",basic,[])).toBe(true));
 it("hides another account's creations and prices by default",()=>expect(canAccessOwner("new-account","other-account",basic,[])).toBe(false));
 it("permits only the other account an admin grants",()=>{
   expect(canAccessOwner("new-account","owner-a",basic,["owner-a"])).toBe(true);
   expect(canAccessOwner("new-account","owner-b",basic,["owner-a"])).toBe(false);
 });
 it("revoking a grant hides the other account again",()=>expect(canAccessOwner("new-account","owner-a",basic,[])).toBe(false));
 it("allows admins to manage accounts",()=>expect(canAccessOwner("admin","owner-a",{isStaff:true,isAdmin:true},[])).toBe(true));
 it("blocks removed accounts despite an existing grant",()=>expect(canAccessOwner("new-account","owner-a",{isStaff:false,isAdmin:false},["owner-a"])).toBe(false));
});
