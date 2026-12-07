function BackToTop() {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <div
      onClick={scrollToTop}
      className="
        w-full
        bg-[#37475A]
        hover:bg-[#485769]
        text-white
        text-center
        py-3
        text-[13px]
        font-medium
        cursor-pointer
        transition-colors
        duration-300
        select-none
      "
    >
      Back to top
    </div>
  );
}

export default BackToTop;