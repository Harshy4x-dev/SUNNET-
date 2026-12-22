import { useEffect, useState } from "react";
import { ArrowRight, Search, ShoppingBag, Store, Megaphone, Globe2, Menu, X, Sun, Moon, ShieldCheck, Truck, Sparkles } from "lucide-react";
import { firebaseConfigured } from "./lib/firebase";

const categories = [
  ["Phones & electronics", "Devices, accessories and smart tech", "◈"],
  ["Fashion", "Style, footwear and accessories", "✳"],
  ["Home & living", "Furniture, decor and essentials", "⌂"],
  ["Vehicles", "Cars, bikes and vehicle accessories", "↗"],
  ["Computers", "Laptops, components and office tech", "▦"],
  ["Beauty & care", "Beauty, wellness and personal care", "✧"],
  ["Food & groceries", "Everyday essentials and fresh finds", "❋"],
  ["Sports & outdoors", "Fitness, recreation and adventure", "◎"]
] as const;

function App() {
  const [dark, setDark] = useState(() => localStorage.getItem("sunnet-theme") !== "light");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("sunnet-theme", dark ? "dark" : "light");
  }, [dark]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setMenuOpen(false);
  };

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#" aria-label="SUNNET home"><span className="brand-mark">S</span><span>SUNNET</span></a>
        <nav className={menuOpen ? "nav nav-open" : "nav"}>
          <button onClick={() => scrollTo("explore")}>Explore</button>
          <button onClick={() => scrollTo("how")}>How it works</button>
          <button onClick={() => scrollTo("business")}>For business</button>
          <button onClick={() => scrollTo("story")}>Our story</button>
        </nav>
        <div className="top-actions">
          <button className="icon-btn" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <a className="login-link" href="#account">Log in</a>
          <a className="button button-small" href="#account">Get started <ArrowRight size={15}/></a>
          <button className="icon-btn mobile-menu" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-grid" aria-hidden="true"/>
        <div className="hero-glow" aria-hidden="true"/>
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse"/> SYSTEM ONLINE <span className="eyebrow-sep">·</span> A MARKETPLACE WITHOUT BORDERS</div>
          <h1>Find more.<br/><span>Sell more.</span><br/>Go further.</h1>
          <p className="hero-sub">Your next find, your next customer, your next opportunity — all in one place.</p>
          <form className="searchbar" onSubmit={(e) => { e.preventDefault(); scrollTo("explore"); }}>
            <Search size={20}/>
            <input aria-label="Search products and categories" value={query} onChange={e => setQuery(e.target.value)} placeholder="What are you looking for today?"/>
            <button className="button search-submit" type="submit">Search <ArrowRight size={16}/></button>
          </form>
          <div className="quick-links"><span>Popular:</span><button onClick={() => {setQuery("Phones");scrollTo("explore")}}>Phones</button><button onClick={() => {setQuery("Fashion");scrollTo("explore")}}>Fashion</button><button onClick={() => {setQuery("Laptops");scrollTo("explore")}}>Laptops</button><button onClick={() => {setQuery("Home");scrollTo("explore")}}>Home essentials</button></div>
          <div className="hero-stats"><div><b>01</b><span>ALWAYS ON</span></div><div><b>02</b><span>LOCAL FIRST</span></div><div><b>03</b><span>BUILT TO SCALE</span></div></div>
        </div>
        <div className="hero-visual">
          <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
          <div className="visual-core"><span className="core-ring">S</span><span className="core-caption">BUY · SELL · GROW</span></div>
          <div className="float-card float-top"><Globe2/><div><b>Lagos ↔ The world</b><small>Local roots. Global reach.</small></div></div>
          <div className="float-card float-bottom"><ShoppingBag/><div><b>Your next discovery</b><small>One marketplace. More possibility.</small></div></div>
          <div className="visual-coordinate">06° 27' N&nbsp; / &nbsp;03° 23' E</div>
        </div>
      </section>

      <div className="marquee"><div className="marquee-track">{["LAGOS","NAIROBI","ACCRA","LONDON","CAPE TOWN","DUBAI","KIGALI","TORONTO","DAKAR","NEW YORK","CAIRO","PARIS"].map(city => <span key={city}>{city}<i>✳</i></span>)}</div></div>

      <section className="section" id="explore">
        <div className="section-heading"><div><div className="eyebrow">YOUR WORLD, IN ONE PLACE</div><h2>Explore what's <em>possible.</em></h2><p>From everyday essentials to your next big find, start somewhere good.</p></div><a className="text-link" href="#categories">Browse categories <ArrowRight size={16}/></a></div>
        <div className="category-grid" id="categories">{categories.map(([name,desc,symbol],i) => <a className="category-card" href="#account" key={name}><span className="category-symbol">{symbol}</span><span className="category-index">0{i+1}</span><h3>{name}</h3><p>{desc}</p><ArrowRight className="category-arrow" size={18}/></a>)}</div>
      </section>

      <section className="how-section" id="how">
        <div className="section-heading"><div><div className="eyebrow">SIMPLE BY DESIGN</div><h2>One platform.<br/><em>More ways forward.</em></h2></div><p className="heading-note">A smoother way to discover, trade and grow — built around the people who make commerce move.</p></div>
        <div className="steps-grid"><article><span>01 / DISCOVER</span><ShoppingBag/><h3>Find what moves you.</h3><p>Explore products and discover sellers across the categories that matter.</p></article><article><span>02 / SELL</span><Store/><h3>Build your business.</h3><p>Bring your products online, manage orders and reach more customers.</p></article><article><span>03 / ADVERTISE</span><Megaphone/><h3>Get seen. Grow faster.</h3><p>Put your products and business in front of people ready to discover.</p></article></div>
      </section>

      <section className="trust-strip"><div><ShieldCheck/><span><b>Built with trust in mind</b><small>Safer marketplace experiences</small></span></div><div><Truck/><span><b>Commerce that moves</b><small>Designed around local needs</small></span></div><div><Sparkles/><span><b>Smarter discovery</b><small>Technology with purpose</small></span></div></section>

      <section className="business-section" id="business"><div className="business-panel"><div className="eyebrow">FOR SELLERS & BUSINESSES</div><h2>Your ambition<br/>deserves <em>a bigger stage.</em></h2><p>Start selling, connect with customers and take your business further with SUNNET.</p><a className="button" href="#account">Start selling <ArrowRight size={17}/></a><span className="business-watermark">GROW</span></div></section>

      <section className="story-section" id="story"><div className="eyebrow">ROOTED HERE. OPEN TO EVERYWHERE.</div><h2>Commerce should<br/>move <em>everyone forward.</em></h2><p>Born with an African perspective and built for a world of possibilities. SUNNET brings buyers, sellers and businesses closer — starting in Nigeria and growing beyond borders.</p><div className="story-tag"><Globe2 size={16}/> NIGERIA FIRST · INTERNATIONAL READY</div></section>

      <section className="account-section" id="account"><div><div className="eyebrow">THE NEXT MOVE IS YOURS</div><h2>Ready to make<br/><em>something happen?</em></h2></div><a className="button" href="mailto:hello@sunnet.market">Get early access <ArrowRight size={17}/></a></section>

      <footer><div className="footer-main"><a className="brand" href="#"><span className="brand-mark">S</span><span>SUNNET</span></a><p>BUY. SELL. ADVERTISE. GROW.</p><span className="footer-note">A marketplace without borders.</span></div><div className="footer-bottom"><span>© {new Date().getFullYear()} SUNNET. All rights reserved.</span><span>Created with care by <a href="https://paxora.icu" target="_blank" rel="noreferrer">PAXORA</a>.</span><span className="system-status"><i/> {firebaseConfigured ? "FIREBASE CONFIGURED" : "FOUNDATION MODE"}</span></div></footer>
    </main>
  );
}

export default App;