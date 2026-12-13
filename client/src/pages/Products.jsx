
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

// Register product images with Vite for production builds.
const productImageFiles = import.meta.glob(
  "../assets/products/**/*.{png,jpg,jpeg,webp,avif}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

// Find the correct image URL from Vite's generated assets.
function getProductImage(product, category) {
  const filename = product.image;
  const imageFolder = product.image_folder;

  if (!filename || !imageFolder) return "";

  // Support externally hosted images too.
  if (/^https?:\/\//i.test(filename)) {
    return filename;
  }

  const categoryFolders = [
    category?.trim().toLowerCase(),
    product.category?.trim().toLowerCase(),
  ].filter(Boolean);

  for (const folder of [...new Set(categoryFolders)]) {
    const imagePath =
      `../assets/products/${folder}/${imageFolder}/${filename}`;

    if (productImageFiles[imagePath]) {
      return productImageFiles[imagePath];
    }
  }

  console.warn("Product image not found:", {
    category,
    imageFolder,
    filename,
  });

  return "";
}

function Products() {
  const { category } = useParams();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);

      try {
        const res = await axios.get(
          `/api/products/category/${encodeURIComponent(category)}`
        );

        setProducts(res.data);
      } catch (err) {
        console.error("Failed to fetch category products:", err);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [category]);

  if (loading) {
    return (
      <div className="min-h-screen flex justify-center items-center text-xl">
        Loading Products...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EAEDED] px-8 py-8">
      <h1 className="text-3xl font-bold mb-8 capitalize">
        {category} Products
      </h1>

      {products.length === 0 ? (
        <h2 className="text-xl">No products found.</h2>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {products.map((product) => {
            const imageUrl = getProductImage(product, category);

            return (
              <div
                key={product.id}
                onClick={() => navigate(`/product/${product.id}`)}
                className="bg-white rounded-xl shadow hover:shadow-xl transition cursor-pointer overflow-hidden"
              >
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={product.name}
                    loading="lazy"
                    className="w-full h-64 object-contain p-4"
                  />
                ) : (
                  <div className="w-full h-64 flex items-center justify-center bg-gray-100 text-gray-400">
                    Image unavailable
                  </div>
                )}

                <div className="p-4">
                  <p className="text-gray-500 text-sm">
                    {product.brand}
                  </p>

                  <h2 className="font-semibold text-lg mt-1">
                    {product.name}
                  </h2>

                  <div className="flex items-center mt-2">
                    ⭐ {product.rating}
                    <span className="ml-2 text-gray-500">
                      ({product.reviews})
                    </span>
                  </div>

                  <p className="text-2xl font-bold mt-3">
                    Rs. {Number(product.price).toLocaleString()}
                  </p>

                  <p className="text-gray-600 text-sm mt-3 line-clamp-2">
                    {product.short_description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Products;
