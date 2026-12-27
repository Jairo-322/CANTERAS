"use client";

import { useEffect, useState } from "react";
import { Toaster } from "sonner";

export default function ThemeToaster() {
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    function syncTheme() {
      setTheme(
        document.documentElement.classList.contains("dark") ? "dark" : "light",
      );
    }

    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  return <Toaster theme={theme} richColors position="bottom-right" />;
}
