export function PlaceholderPage({ title, message }: { title: string; message: string }) {
  return (
    <main className="placeholder-page">
      <a href="/" className="placeholder-home">← Home</a>
      <div>
        <h1>{title}</h1>
        <p>{message}</p>
      </div>
    </main>
  );
}
