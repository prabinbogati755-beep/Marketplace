import { useState } from "react";
import { useLanguage } from "../../hooks/useLanguage";

function AccordionItem({ title, isOpen, onToggle, children }) {
  return (
    <div>
      <button
        type="button"
        className="pdp-acc-btn"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span className="t-label">{title}</span>
        <span className="t-body" aria-hidden="true">
          {isOpen ? "−" : "+"}
        </span>
      </button>
      {isOpen && <div className="pdp-acc-body">{children}</div>}
    </div>
  );
}

export default function ProductAccordion({ product }) {
  const { t } = useLanguage();
  const [openSections, setOpenSections] = useState({});

  if (!product) return null;

  const rawDescription = product.description
    ? Array.isArray(product.description)
      ? product.description.join("\n")
      : String(product.description)
    : "";

  const specifications = Array.isArray(product.specifications)
    ? product.specifications.filter(
        (spec) =>
          spec &&
          spec.specification_name &&
          spec.specification_value !== null &&
          spec.specification_value !== undefined &&
          String(spec.specification_value).trim() !== ""
      )
    : [];

  const normalize = (v) =>
    String(v || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const lines = rawDescription
    .split(/\r?\n|•|\|/)
    .map((line) => line.trim())
    .filter(Boolean);

  const highlights = lines
    .filter(
      (line) =>
        !(
          line === line.toUpperCase() &&
          !line.includes(":") &&
          line.length < 60
        )
    )
    .filter((line) => {
      const nl = normalize(line);
      const colon = line.indexOf(":");
      const label = colon >= 0 ? normalize(line.slice(0, colon)) : "";
      return !specifications.some((spec) => {
        const name = normalize(spec.specification_name);
        const val = normalize(spec.specification_value);
        return (
          (label && name && label === name) ||
          (val && nl.length > 8 && nl === val)
        );
      });
    })
    .filter(
      (line) => !/^(warranty|guarantee|returns?|return policy)\s*:/i.test(line)
    )
    .slice(0, 6);

  function toggleSection(key) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div>
      {(rawDescription || highlights.length > 0) && (
        <AccordionItem
          title={t("description")}
          isOpen={Boolean(openSections.description)}
          onToggle={() => toggleSection("description")}
        >
          <div className="t-body space-y-3">
            <p className="t-small">{t("descriptionDisclaimer")}</p>
            {highlights.length > 0 && (
              <ul className="space-y-2">
                {highlights.map((point, idx) => (
                  <li key={`${idx}-${point}`}>• {point}</li>
                ))}
              </ul>
            )}
          </div>
        </AccordionItem>
      )}

      {specifications.length > 0 && (
        <AccordionItem
          title={t("specifications")}
          isOpen={Boolean(openSections.specifications)}
          onToggle={() => toggleSection("specifications")}
        >
          <div className="pdp-specs">
            {specifications.slice(0, 6).map((spec, idx) => (
              <div key={`${spec.specification_name}-${idx}`}>
                <p className="t-small">{spec.specification_name}</p>
                <p className="t-num mt-1">{spec.specification_value}</p>
              </div>
            ))}
          </div>
        </AccordionItem>
      )}

      <AccordionItem
        title={`${t("warrantySupport")} & ${t("returnPolicy")}`}
        isOpen={Boolean(openSections.warranty)}
        onToggle={() => toggleSection("warranty")}
      >
        <div className="t-body space-y-2">
          <p>{t("warrantyText")}</p>
          <p>{t("returnText")}</p>
        </div>
      </AccordionItem>

      <div className="pdp-acc-end" />
    </div>
  );
}
