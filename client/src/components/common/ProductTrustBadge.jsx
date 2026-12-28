import { BadgeCheck } from "lucide-react";

export default function ProductTrustBadge({ product, className = "" }) {
  const status = product?.verification_status;

  if (status === "fake") {
    return (
      <span
        aria-label="Fake demo product"
        title="Set by an administrator"
        className={`inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-900 ${className}`}
      >
        Fake
      </span>
    );
  }

  if (status === "verification_in_progress") {
    return (
      <span
        aria-label="Product verification in progress"
        title="An administrator is reviewing this product"
        className={`inline-flex items-center rounded-full border border-sky-300 bg-sky-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sky-800 ${className}`}
      >
        Verification in progress
      </span>
    );
  }

  if (status === "verified") {
    return (
      <span
        aria-label="Verified seller product"
        title="Verified by a BuyWise administrator"
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800 ${className}`}
      >
        <BadgeCheck size={13} aria-hidden="true" />
        Verified
      </span>
    );
  }

  return null;
}
