export default function InfoPopup({
  info,
  onClose,
  position,
}) {
  if (!info) return null;

  let features = [];

  if (Array.isArray(info.features)) {
    features = info.features;
  } else if (typeof info.features === "string") {
    try {
      features = JSON.parse(info.features);
    } catch {
      features = info.features.split("|");
    }
  }

  return (
    <div
      className="
      fixed
      z-50
      w-[290px]
      rounded-2xl
      border
      border-white/30
      bg-white/75
      backdrop-blur-2xl
      shadow-xl
      p-5
      transition-all
      duration-300
      "
      style={{
        left: position?.x ?? 40,
        top: position?.y ?? 40,
      }}
    >
      {/* Close */}
      <button
        onClick={onClose}
        className="
        absolute
        top-4
        right-4
        text-gray-400
        hover:text-black
        transition
        "
      >
        ✕
      </button>

      {/* Icon + Title */}
      <div className="flex items-center gap-3 mb-1">
        <div className="text-2xl">
          {info.icon}
        </div>

        <h2 className="text-lg font-semibold text-gray-900">
          {info.title}
        </h2>
      </div>

      {/* Subtitle */}
      <p className="text-sm text-gray-500 mb-4">
        {info.subtitle}
      </p>

      {/* Features */}
      {features.length > 0 && (
        <div className="mb-4">
          <ul className="space-y-2">
            {features.map((feature, index) => (
              <li
                key={index}
                className="
                flex
                items-center
                gap-2
                text-sm
                text-gray-700
                "
              >
                <div className="w-1.5 h-1.5 rounded-full bg-gray-900"></div>

                {feature}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Divider */}
      <div className="border-t border-gray-200 my-4"></div>

     {/* Description */}
<p className="text-sm leading-6 text-gray-600">
  {info.description}
</p>

{info.learn_more_url && (
  <div className="mt-5 pt-4 border-t border-gray-300">

    <a
      href={info.learn_more_url}
      target="_blank"
      rel="noopener noreferrer"
      className="
        group
        flex
        items-center
        justify-center
        gap-3
        w-full
        rounded-2xl
        bg-gray-200/70
        backdrop-blur-md
        border
        border-gray-300/60
        text-gray-900
        py-3
        px-6
        font-semibold
        shadow-sm
        transition-all
        duration-300
        hover:bg-gray-300/80
        hover:scale-[1.02]
      "
    >

      <span>
        Learn More
      </span>

      <span
        className="
          flex
          items-center
          justify-center
          w-7
          h-7
          rounded-full
          bg-gary-400
          text-black
          font-bold
          transition-transform
          duration-300
          group-hover:translate-x-1
        "
      >
        →
      </span>

    </a>

  </div>
)}
    </div>
  );
}