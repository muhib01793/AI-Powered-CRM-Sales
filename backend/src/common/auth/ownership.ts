import { Role } from '@prisma/client';
import { AuthenticatedUser } from './auth.types';

/**
 * Ownership scope for record queries.
 * Admins see every record. Sales reps are limited to records they own
 * (leads, deals) or are assigned to (tasks). Enforced in the service layer,
 * so the rule holds regardless of which controller calls it.
 *
 * Inaccessible records are reported as "not found" rather than "forbidden"
 * so that the API does not reveal which IDs exist for other users.
 */
export function ownerScope(user: AuthenticatedUser): { ownerId?: string } {
  return user.role === Role.ADMIN ? {} : { ownerId: user.id };
}

export function assigneeScope(user: AuthenticatedUser): { assigneeId?: string } {
  return user.role === Role.ADMIN ? {} : { assigneeId: user.id };
}

export function isAdmin(user: AuthenticatedUser): boolean {
  return user.role === Role.ADMIN;
}
