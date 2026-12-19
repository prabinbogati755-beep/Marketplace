import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  FaLaptop,
  FaTshirt,
  FaGamepad,
  FaBlender,
} from "react-icons/fa";
import {
  FaInstagram,
  FaFacebookF,
  FaGithub,
} from "react-icons/fa";
import laptop from "../../assets/prem/laptop.png";
import sneaker from "../../assets/prem/sneaker.png";
import gaming from "../../assets/prem/gaming.png";
import blender from "../../assets/prem/blender.png";

function PremiumHero() {
    const [productImage, setProductImage] = useState(laptop);
    const images = useMemo(() => [laptop, gaming, sneaker, blender], []);
    useEffect(() => {
  let current = 0;

  const interval = setInterval(() => {
    current = (current + 1) % images.length;
    setProductImage(images[current]);
  }, 6000);

  return () => clearInterval(interval);
}, [images]);
  return (
    <section
      className="
      relative
      h-screen
      overflow-hidden
      bg-gradient-to-br
      from-[#8f0f3d]
      via-[#c91857]
      to-[#ff4f73]
      "
    >
      {/* NAVBAR */}
      <div className="relative z-20 max-w-7xl mx-auto px-10 pt-8 flex justify-between items-center">

        {/* Logo */}
        <h1 className="text-white text-3xl font-black">
          BuyWise
        </h1>

        {/* Menu */}
        <div className="flex gap-14 text-white font-medium">

          <Link to="/home">Home</Link>

          <Link to="/products/technology">Products</Link>
          <a href="#contact">
            Contact
          </a>

        </div>

        {/* Order Button */}
        <Link
  to="/home"
  className="
    bg-white
    text-black
    rounded-full
    px-6
    py-3
    font-semibold
    shadow-lg
    hover:scale-105
    duration-300
  "
>
  Order →
</Link>

      </div>

      {/* CONTENT */}
      <div
        className="
        relative
        z-20
        max-w-7xl
        mx-auto
        h-[calc(100vh-120px)]
        px-10

        grid
        grid-cols-[1fr_1.5fr]
        items-center
        "
      >

        {/* LEFT */}
        <div>

          <h3
            className="
            text-white
            text-[38px]
            font-black
            leading-none
            "
          >
            SHOP AT
          </h3>

          <h2
            className="
            text-white
            text-[100px]
            font-black
            leading-[0.9]
            "
          >
            BUYWISE
          </h2>

          <p
            className="
            mt-8
            text-white/80
            text-lg
            leading-8
            max-w-sm
            "
          >
            Find your favourite products at unbeatable prices.
            Explore technology,fashion, electronics
            and much more.
          </p>

        </div>

        {/* RIGHT */}
        <div className="relative flex items-center justify-center h-full">

          {/* Huge Word */}
          <h1
            className="
            absolute
            right-0
            text-[230px]
            font-black
            text-white/10
            tracking-[-10px]
            leading-none
            select-none
            "
          >
            DISCOVER
          </h1>

          {/* Product Placeholder */}
          <div className="relative z-20 flex items-center gap-20 -ml-18">
           <img
  src={productImage}
  alt="Product"
  className="w-[420px] object-contain drop-shadow-2xl"
/>
          
          </div>

        </div>

      </div>
         <div className="absolute right-8 top-1/2 -translate-y-1/2 flex flex-col gap-10 z-30">

  <Link to="/products/technology">
    <FaLaptop className="text-white text-4xl hover:scale-125 hover:text-yellow-300 transition-all duration-300 cursor-pointer" />
  </Link>

  <Link to="/products/fashion">
    <FaTshirt className="text-white text-4xl hover:scale-125 hover:text-pink-300 transition-all duration-300 cursor-pointer" />
  </Link>

  <Link to="/products/gaming">
    <FaGamepad className="text-white text-4xl hover:scale-125 hover:text-blue-300 transition-all duration-300 cursor-pointer" />
  </Link>

  <Link to="/products/appliances">
    <FaBlender className="text-white text-4xl hover:scale-125 hover:text-green-300 transition-all duration-300 cursor-pointer" />
  </Link>

</div>
      {/* Bottom */}
      <div
        className="
        absolute
        bottom-10
        left-10
        right-10

        flex
        justify-between
        items-center
        "
      >

        <div className="flex gap-6 text-white text-2xl">

          <FaInstagram className="cursor-pointer hover:scale-110 duration-300" />

          <FaFacebookF className="cursor-pointer hover:scale-110 duration-300" />

          <FaGithub className="cursor-pointer hover:scale-110 duration-300" />

        </div>
        
        <Link
  to="/products/technology"
  className="
    bg-white
    text-black
    rounded-full
    px-7
    py-4
    font-semibold
    shadow-lg
    hover:scale-105
    duration-300
  "
>
  See All Products →
</Link>
      </div>

    </section>
  );
}

export default PremiumHero;