import { useEffect, useState } from "react";
import { useTheme, type Theme } from "../lib/useTheme";

const OPTIONS: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  // The landing page is prerendered at build time, where the saved choice
  // is unknown. Show no active option until mounted so the server HTML and
  // the first client render match, then show the real one.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const active = mounted ? theme : null;
  return (
    <div className="theme-toggle" role="group" aria-label="Theme">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === active ? "theme-toggle-active" : undefined}
          aria-pressed={option.value === active}
          onClick={() => setTheme(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
