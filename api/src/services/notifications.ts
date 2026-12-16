import type { Department } from '@prisma/client';
import type { Db } from '../db/client';

export interface NotificationInput {
  title: string;
  message: string;
  link?: string;
}

type Tx = Pick<Db, 'user' | 'notification'>;

/** Notifies every user whose role matches one of the departments. Returns the number created. */
export async function notifyDepartments(db: Tx, departments: Department[], input: NotificationInput): Promise<number> {
  const unique = [...new Set(departments)];
  const users = await db.user.findMany({ where: { role: { in: unique } } });
  if (users.length === 0) return 0;
  await db.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      department: unique.find((dep) => dep === u.role) ?? null,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
    })),
  });
  return users.length;
}
