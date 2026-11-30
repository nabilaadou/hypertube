import { Noise } from "./noise";

export function PlaceholderPage({ title, message }: { title: string; message: string }) {
  return (
    <main className="placeholder-page">
      <Noise animated={false} />
      <a href="/" className="placeholder-home">← Home</a>
      <div className="placeholder-content">
        <h1>{title}</h1>
        <p>{message}</p>
      </div>
    </main>
  );
}
