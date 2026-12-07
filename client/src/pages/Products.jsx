import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

function Products() {
  const { category } = useParams();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await axios.get(
          `http://localhost:5000/api/products/category/${category}`
        );

        setProducts(res.data);
      } catch (err) {
        console.error(err);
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
          {products.map((product) => (
            <div
              key={product.id}
              onClick={() => navigate(`/product/${product.id}`)}
              className="bg-white rounded-xl shadow hover:shadow-xl transition cursor-pointer overflow-hidden"
            >
              <img
  src={`/src/assets/products/${category.toLowerCase()}/${product.image_folder}/${product.image}`}
  alt={product.name}
  className="w-full h-64 object-contain p-4"
/>

              <div className="p-4">
                <p className="text-gray-500 text-sm">{product.brand}</p>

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
  Rs. {product.price.toLocaleString()}
</p>

                <p className="text-gray-600 text-sm mt-3 line-clamp-2">
                  {product.short_description}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Products;