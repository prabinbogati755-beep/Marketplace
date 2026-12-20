import { Link } from "react-router-dom";

export function SectionHeader({ title, viewAllHref, viewAllLabel = "View all" }) {
  return (
    <div className="mb-8 flex items-baseline justify-between gap-4">
      <h2 className="t-h2">{title}</h2>
      {viewAllHref && (
        <Link to={viewAllHref} className="t-label hover:opacity-70">
          {viewAllLabel}
        </Link>
      )}
    </div>
  );
}

export default SectionHeader;
