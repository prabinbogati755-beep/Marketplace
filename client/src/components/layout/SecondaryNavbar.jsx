import {
  Menu,
  Bot,
  Scale,
  Store,
  Headphones,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

function SecondaryNavbar() {
  const { requireAuth } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="bg-[#232F3E] border-t border-gray-700 shadow-md">
      <div className="max-w-7xl mx-auto flex items-center gap-4 px-6 py-3 overflow-x-auto">

        <NavItem icon={<Menu size={18} />} text={t("browse")} />

        <NavItem
          icon={<Bot size={18} />}
          text={t("aiAdvisor")}
          active
        />

        <NavItem icon={<Scale size={18} />} text={t("compare")} />

        <NavItem
          icon={<Store size={18} />}
          text={t("becomeSeller")}
          onClick={() =>
            requireAuth(
              () => alert(t("sellerSoon")),
              t("sellerLoginMessage")
            )
          }
        />

        <NavItem icon={<Headphones size={18} />} text={t("support")} />

      </div>
    </div>
  );
}

function NavItem({ icon, text, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        flex items-center gap-2
        px-4 py-2
        rounded-full
        whitespace-nowrap
        transition-all
        duration-300
        hover:bg-orange-400
        hover:text-black
        hover:-translate-y-1
        ${
          active
            ? "bg-blue-600 text-white font-semibold"
            : "text-white"
        }
      `}
    >
      {icon}
      {text}
    </button>
  );
}

export default SecondaryNavbar;