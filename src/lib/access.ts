export type Access = { isStaff: boolean; isAdmin: boolean };

/** What an account may do, from its rows in user_roles. Every new account gets a staff row at sign-up; an account with no rows (access removed) sees nothing. */
export function accessFromRoles(roles: readonly string[]): Access {
  return { isStaff: roles.includes("staff"), isAdmin: roles.includes("admin") };
}
