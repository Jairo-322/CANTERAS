import AdminOnly from "@/components/auth/AdminOnly";
import UsersContent from "./UsersContent";

export default function UsersPage() {
  return (
    <AdminOnly>
      <UsersContent />
    </AdminOnly>
  );
}
