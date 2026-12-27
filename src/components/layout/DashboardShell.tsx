"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export default function DashboardShell({
  children,
  user,
  paymentReviewCounts,
}: {
  children: React.ReactNode;
  user: {
    name: string;
    email: string;
    role: "ADMIN" | "DOCENTE";
  };
  paymentReviewCounts: {
    overdueCount: number;
    dueSoonCount: number;
    pendingCount: number;
  };
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        userRole={user.role}
        paymentReviewCounts={paymentReviewCounts}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar onMenuClick={() => setIsSidebarOpen(true)} user={user} />
        {children}
      </div>
    </div>
  );
}
