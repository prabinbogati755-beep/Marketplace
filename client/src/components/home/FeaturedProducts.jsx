function FeaturedProducts({ selectedCategory }) {
  return (
    <div className="max-w-7xl mx-auto p-6">
      <h2 className="text-3xl font-bold">
        {selectedCategory || "No Banner Selected"}
      </h2>
    </div>
  );
}

export default FeaturedProducts;