export function GiftBanner({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <section className="shop-intro">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </section>
  );
}
