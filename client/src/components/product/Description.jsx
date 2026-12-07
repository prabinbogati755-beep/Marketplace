import { Check } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

function Description({ product }) {
  const { t } = useLanguage();

  if (!product || !product.description) return null;

  const rawDescription = Array.isArray(product.description)
    ? product.description.join("\n")
    : String(product.description);

  const specifications = Array.isArray(product.specifications)
    ? product.specifications
    : [];

  const normalize = (value) =>
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const isDuplicate = (line) => {
    const normalizedLine = normalize(line);
    const colonIndex = line.indexOf(":");

    const label =
      colonIndex >= 0 ? normalize(line.slice(0, colonIndex)) : "";

    return specifications.some((spec) => {
      const name = normalize(spec.specification_name);
      const value = normalize(spec.specification_value);

      if (label && name && label === name) return true;

      if (
        value &&
        normalizedLine.length > 8 &&
        normalizedLine === value
      ) {
        return true;
      }

      return false;
    });
  };

  const lines = rawDescription
    .split(/\r?\n|•|\|/)
    .map((line) => line.trim())
    .filter(Boolean);

  const productPoints = lines
    .filter(
      (line) =>
        !(
          line === line.toUpperCase() &&
          !line.includes(":") &&
          line.length < 60
        )
    )
    .filter((line) => !isDuplicate(line))
    .filter(
      (line) =>
        !/^(warranty|guarantee|returns?|return policy)\s*:/i.test(line)
    )
    .slice(0, 6);

  const warrantyAlreadyExists = /warranty|guarantee/i.test(rawDescription);
  const returnAlreadyExists =
    /return policy|returns accepted|15[- ]day/i.test(rawDescription);

  return (
    <section className="py-2">
      {/* Section heading */}
      <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {t("description")}
      </h2>

      {/* Disclaimer */}
      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs leading-5 text-slate-600 sm:text-sm">
          {t("descriptionDisclaimer")}
        </p>
      </div>

      {/* Product features */}
      {productPoints.length > 0 && (
        <ul className="mt-5 space-y-3">
          {productPoints.map((point, index) => (
            <li
              key={`${index}-${point}`}
              className="flex items-start gap-3"
            >
              <Check
                size={18}
                strokeWidth={2}
                className="mt-1 shrink-0 text-amber-600"
                aria-hidden="true"
              />

              <span className="text-sm leading-6 text-slate-700 sm:text-base">
                {point}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Warranty and returns */}
      <div className="mt-5 space-y-4 border-t border-slate-200 pt-4">
        {!warrantyAlreadyExists && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t("warrantySupport")}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t("warrantyText")}
            </p>
          </div>
        )}

        {!returnAlreadyExists && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t("returnPolicy")}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t("returnText")}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default Description;