export type Access = { isStaff: boolean; isAdmin: boolean };

/** What an account may do, from its rows in user_roles. Every new account gets a staff row at sign-up; an account with no rows (access removed) sees nothing. */
export function accessFromRoles(roles: readonly string[]): Access {
  return { isStaff: roles.includes("staff"), isAdmin: roles.includes("admin") };
}

/** Matches account access rules; the database independently enforces every read and write. */
export function canAccessOwner(viewerId: string, ownerId: string, access: Access, grantedOwners: readonly string[]): boolean {
  return access.isStaff && (viewerId === ownerId || access.isAdmin || grantedOwners.includes(ownerId));
}
