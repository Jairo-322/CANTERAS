import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/session";
import UsersClient from "./UsersClient";

export default async function UsersContent() {
  const currentUser = await requireAdminUser();
  await connection();

  const [users, coaches] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        coach: {
          select: {
            person: { select: { firstName: true, lastName: true } },
          },
        },
      },
    }),
    prisma.coach.findMany({
      where: { active: true, user: null },
      orderBy: { person: { lastName: "asc" } },
      select: {
        id: true,
        person: {
          select: { firstName: true, lastName: true, email: true },
        },
      },
    }),
  ]);

  return (
    <UsersClient
      currentUserId={currentUser.id}
      users={users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt.toISOString(),
        coachName: user.coach
          ? `${user.coach.person.firstName} ${user.coach.person.lastName}`
          : null,
      }))}
      coaches={coaches.map((coach) => ({
        id: coach.id,
        name: `${coach.person.firstName} ${coach.person.lastName}`,
        email: coach.person.email,
      }))}
    />
  );
}
