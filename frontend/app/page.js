export default function Home() {
  const categories = [
    { name: "Vegetables", note: "Farm fresh, picked daily", img: "/vegetables.jpg" },
    { name: "Fruits", note: "Seasonal and sweet", img: "/fruits.jpg" },
    { name: "Seeds", note: "For your home garden", img: "/seeds.jpg" },
    { name: "Dairy", note: "Milk, curd, butter and more", img: "/dairy.jpg" },
  ];

  const plans = ["1", "2", "3", "6", "12"];

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#1E2A5E] font-serif">
      {/* Menu bar */}
      <nav className="max-w-6xl mx-auto flex items-center justify-between px-6 py-6">
        <div className="text-4xl md:text-5xl font-extrabold tracking-tight">
          Nandini <span className="text-2xl md:text-3xl font-extrabold text-[#D32F2F]">ನಂದಿನಿ</span>
        </div>
        <div className="hidden md:flex gap-10 text-xs uppercase tracking-[0.2em] text-[#1E2A5E]/70">
          <a href="/products">Shop</a>
          <a href="/subscription">Milk Plans</a>
          <a href="#contact">Contact</a><a href="/orders">Orders</a>
        </div>
        <a
          href="/login"
          className="text-xs uppercase tracking-[0.2em] border-b border-[#1E2A5E] pb-1"
        >
          Login
        </a>
      </nav>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 py-16 md:py-24 grid md:grid-cols-2 gap-12 items-center">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#6B7BB8]">
            Franchise Outlet
          </p>
          <h1 className="mt-5 text-5xl md:text-6xl leading-tight">
            Fresh and pure,
            <br />
            <span className="italic">every morning.</span>
          </h1>
          <p className="mt-6 text-[#1E2A5E]/70 max-w-md leading-relaxed">
            Groceries and daily milk, delivered to your door between 6 AM and
            12 PM.
          </p>
          <div className="mt-10 flex gap-4">
            <a
              href="/products"
              className="bg-[#1E2A5E] text-white text-xs uppercase tracking-[0.2em] px-8 py-4 rounded-full"
            >
              Shop Now
            </a>
            <a
              href="/subscription"
              className="border border-[#1E2A5E] text-xs uppercase tracking-[0.2em] px-8 py-4 rounded-full"
            >
              Milk Plans
            </a>
          </div>
        </div>

        {/* Picture block (photo comes in the next step) */}
        <div className="h-80 md:h-[480px] rounded-[2rem] bg-cover bg-center flex items-center justify-center" style={{ backgroundImage: "url('/hero.jpg')" }}>
          <span className="text-7xl text-[#D32F2F]/20">ನಂದಿನಿ</span>
        </div>
      </section>

      {/* Categories */}
      <section id="shop" className="max-w-6xl mx-auto px-6 py-20">
        <p className="text-xs uppercase tracking-[0.3em] text-[#6B7BB8]">
          Shop
        </p>
        <h2 className="mt-3 text-4xl">Fresh from our shelves</h2>

        <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-8">
          {categories.map((c) => (
            <div key={c.name} className="relative"><a href={"/products?category=" + c.name} className="absolute inset-0 z-10" aria-label={c.name}></a>
              <div className="aspect-[4/3] rounded-2xl bg-[#E9EEF9] bg-cover bg-center" style={{ backgroundImage: `url(${c.img})` }} />
              <h3 className="mt-4 text-xl">{c.name}</h3>
              <p className="text-sm text-[#1E2A5E]/60">{c.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Milk plans */}
      <section id="milk" className="bg-[#F1EBDD] py-20">
        <div className="max-w-6xl mx-auto px-6">
          <p className="text-xs uppercase tracking-[0.3em] text-[#6B7BB8]">
            Daily Milk
          </p>
          <h2 className="mt-3 text-4xl">Choose your plan</h2>
          <p className="mt-3 text-[#1E2A5E]/70">
            Pause, skip or extend whenever you like.
          </p>

          <div className="mt-12 grid grid-cols-2 md:grid-cols-5 gap-5">
            {plans.map((m) => (
              <div
                key={m}
                className="bg-[#FAF7F2] rounded-2xl p-8 text-center border border-[#1E2A5E]/10 hover:border-[#1E2A5E] transition"
              >
                <p className="text-6xl">{m}</p>
                <p className="mt-1 text-sm text-[#1E2A5E]/60">
                  {m === "1" ? "month" : "months"}
                </p>
                <a
                  href={"/subscription?plan=" + m}
                  className="inline-block mt-6 text-xs uppercase tracking-[0.2em] border-b border-[#1E2A5E] pb-1"
                >
                  Choose
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="max-w-6xl mx-auto px-6 py-14 text-center">
        <p className="text-4xl font-extrabold">Nandini <span className="text-[#D32F2F]">ನಂದಿನಿ</span></p>
        <p className="mt-2 text-sm text-[#1E2A5E]/60">
          Franchise Outlet · Call: 9008478192 / 8867335059 · Open daily 6 AM - 12 PM
        </p>
      </footer>
    </main>
  );
}