export type Access = { isStaff: boolean; isAdmin: boolean };

/** What an account may do, from its rows in user_roles. An account with no rows sees nothing. */
export function accessFromRoles(roles: readonly string[]): Access {
  return { isStaff: roles.includes("staff"), isAdmin: roles.includes("admin") };
}
