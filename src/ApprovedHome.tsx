import { useState } from 'react';
import { ArrowRight, Gift, ShoppingBag, UserRound } from 'lucide-react';

type Props = {
  count: number;
  onCart: () => void;
  onAccount: () => void;
  onShop: (category: string, query: string) => void;
  onFinder: (query: string) => void;
};

const occasions = [
  ['Birthday', 'birthday'],
  ['Anniversary', 'anniversary'],
  ['Thank you', 'thank you'],
  ['Just because', 'friend'],
];

export default function ApprovedHome({ count, onCart, onAccount, onShop, onFinder }: Props) {
  const [query, setQuery] = useState('');
  return (
    <>
      <header className="store-head">
        <a className="logo" href="/"><Gift size={24} /> GiftCart</a>
        <nav aria-label="Main navigation">
          <a href="/shop" onClick={event => { event.preventDefault(); onShop('All', ''); }}>Shop gifts</a>
        </nav>
        <div className="nav-icons">
          <button type="button" aria-label="Account and orders" onClick={onAccount}><UserRound /></button>
          <button type="button" className="bag" aria-label={'Gift bag, ' + count + ' items'} onClick={onCart}><ShoppingBag /><b>{count}</b></button>
        </div>
      </header>
      <main id="main-content">
        <section className="home-hero">
          <h1>Good gifts.<br />Great feelings.</h1>
          <p>Find a gift for the occasion, or make it personal.</p>
          <a className="primary" href="/shop" onClick={event => { event.preventDefault(); onShop('All', ''); }}>
            Browse gifts <ArrowRight size={18} />
          </a>
        </section>
        <section className="section">
          <h2>Shop by occasion</h2>
          <div className="occasion-grid">
            {occasions.map(([label, term]) => (
              <button key={term} type="button" onClick={() => onShop('All', term)}>{label}<ArrowRight size={18} /></button>
            ))}
          </div>
        </section>
        <section className="finder-banner">
          <h2>Find their gift</h2>
          <form className="home-finder" onSubmit={event => { event.preventDefault(); onFinder(query); }}>
            <label>Who are you shopping for?<input value={query} maxLength={150} onChange={event => setQuery(event.target.value)} /></label>
            <button className="primary">Get suggestions</button>
          </form>
        </section>
      </main>
    </>
  );
}
