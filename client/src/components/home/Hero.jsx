import { useRef } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

import "swiper/css";
import "swiper/css/pagination";

import banner1 from "../../assets/banners/banner1.jpeg";
import banner2 from "../../assets/banners/banner2.jpeg";
import banner3 from "../../assets/banners/banner3.jpeg";
import banner4 from "../../assets/banners/banner4.jpeg";

const banners = [
  {
    image: banner1,
    category: "Appliances",
  },
  {
    image: banner2,
    category: "Technology",
  },
  {
    image: banner3,
    category: "Fashion",
  },
  {
    image: banner4,
    category: "Gaming",
  },
];

function Hero() {
  const swiperRef = useRef(null);
  const navigate = useNavigate();

  return (
    <section className="relative bg-[#EAEDED]">

      <Swiper
        onSwiper={(swiper) => (swiperRef.current = swiper)}
        modules={[Autoplay, Pagination]}
        pagination={{ clickable: true }}
        autoplay={{
          delay: 4000,
          disableOnInteraction: false,
        }}
        loop={true}
      >
        {banners.map((banner, index) => (
          <SwiperSlide key={index}>
            <img
                 src={banner.image}
                 alt={`Banner ${index + 1}`}
                className="w-full h-[200px] sm:h-[260px] md:h-[320px] lg:h-[360px] object-cover"
                onClick={() => navigate(`/products/${banner.category}`)}
                 />
          </SwiperSlide>
        ))}
      </Swiper>

      {/* Previous */}
      <button
        onClick={() => swiperRef.current?.slidePrev()}
        className="absolute left-4 top-1/2 -translate-y-1/2 z-20
        bg-yellow-400 hover:bg-yellow-500
        w-10 h-10
        rounded-full
        flex items-center justify-center
        shadow-lg
        transition-all duration-300"
      >
        <ChevronLeft size={20} color="white" />
      </button>

      {/* Next */}
      <button
        onClick={() => swiperRef.current?.slideNext()}
        className="absolute right-4 top-1/2 -translate-y-1/2 z-20
        bg-yellow-400 hover:bg-yellow-500
        w-10 h-10
        rounded-full
        flex items-center justify-center
        shadow-lg
        transition-all duration-300"
      >
        <ChevronRight size={20} color="white" />
      </button>

    </section>
  );
}

export default Hero;