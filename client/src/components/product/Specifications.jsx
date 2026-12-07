import { useLanguage } from "../../context/LanguageContext";

function Specifications({ product }) {
  const { t } = useLanguage();

  if (!product) return null;

  const specifications = Array.isArray(product.specifications)
    ? product.specifications
        .filter(
          (spec) =>
            spec &&
            spec.specification_name &&
            spec.specification_value !== null &&
            spec.specification_value !== undefined &&
            String(spec.specification_value).trim() !== ""
        )
        .slice(0, 6)
    : [];

  if (specifications.length === 0) return null;

  const leftColumn = specifications.slice(0, 3);
  const rightColumn = specifications.slice(3, 6);

  const SpecificationItem = ({ spec }) => (
    <div className="flex min-w-0 items-start gap-3">
      {/* Icon */}
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"
          />
        </svg>
      </div>

      {/* Specification text */}
      <div className="min-w-0">
        <h3 className="text-xs font-bold uppercase leading-5 tracking-wider text-slate-500">
          {spec.specification_name}
        </h3>

        <p className="mt-1.5 break-words text-sm font-semibold leading-6 text-slate-900 sm:text-base">
          {spec.specification_value}
        </p>
      </div>
    </div>
  );

  return (
    <section className="py-2">
      <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {t("specifications")}
      </h2>

      {/* 3 downward on left + 3 downward on right */}
      <div className="mt-6 grid grid-cols-1 gap-x-16 md:grid-cols-2">
        {/* Left column */}
        <div className="space-y-7">
          {leftColumn.map((spec, index) => (
            <SpecificationItem
              key={`${spec.specification_name}-${index}`}
              spec={spec}
            />
          ))}
        </div>

        {/* Right column */}
        <div className="mt-7 space-y-7 md:mt-0">
          {rightColumn.map((spec, index) => (
            <SpecificationItem
              key={`${spec.specification_name}-${index + 3}`}
              spec={spec}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default Specifications;