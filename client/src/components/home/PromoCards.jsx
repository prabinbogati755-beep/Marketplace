
import { useNavigate } from "react-router-dom";

import appliances1 from "../../assets/CategoryCards/appliances1.jpeg";
import appliances2 from "../../assets/CategoryCards/appliances2.jpeg";
import appliances3 from "../../assets/CategoryCards/appliances3.jpg";
import appliances4 from "../../assets/CategoryCards/appliances4.jpg";

import technology1 from "../../assets/CategoryCards/technology1.jpg";
import technology2 from "../../assets/CategoryCards/technology2.jpg";
import technology3 from "../../assets/CategoryCards/technology3.jpeg";

import fashion1 from "../../assets/CategoryCards/fashion1.jpeg";
import fashion2 from "../../assets/CategoryCards/fashion2.jpg";
import fashion3 from "../../assets/CategoryCards/fashion3.jpeg";
import fashion4 from "../../assets/CategoryCards/fashion4.jpeg";

import gaming1 from "../../assets/CategoryCards/gaming1.jpeg";
import gaming2 from "../../assets/CategoryCards/gaming2.jpeg";

function PromoCards() {
  const navigate = useNavigate();

  const cards = [
    { image: appliances1, category: "appliances" },
    { image: technology1, category: "technology" },
    { image: fashion1, category: "fashion" },
    { image: gaming1, category: "gaming" },

    { image: appliances2, category: "appliances" },
    { image: technology2, category: "technology" },
    { image: fashion3, category: "fashion" },
    { image: gaming2, category: "gaming" },

    //{ image: appliances4, category: "appliances" },
  ];

  return (
    <section className="bg-transparent">
      <div
        className="
          max-w-7xl
          mx-auto
          px-3
          -mt-2
          relative
          z-20
          grid
          grid-cols-2
          lg:grid-cols-4
          gap-4
        "
      >
        {cards.map((card, index) => (
          <div
            key={index}
            onClick={() => navigate(`/products/${card.category}`)}
            className="
              bg-white
              rounded-xl
              overflow-hidden
              shadow-lg
              hover:shadow-2xl
              hover:-translate-y-1
              transition-all
              duration-300
              cursor-pointer
            "
          >
            <img
              src={card.image}
              alt={card.category}
              className="w-full h-[450px] object-cover"
            />

            <div className="px-4 py-3">
              <p className="text-[#007185] hover:text-[#C7511F] font-semibold transition-colors">
                Shop now →
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default PromoCards;
