import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

// One back affordance for every sub-page, so "where am I going back to"
// always reads the same way: an arrow plus the destination's name.
export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="back-link">
      <ArrowLeft size={16} aria-hidden="true" />
      {children}
    </Link>
  );
}
